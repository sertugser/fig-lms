module.exports = function measure() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = (css) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
  const over = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a),
    g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a),
    a: 1,
  });
  const luminance = ({ r, g, b }) => {
    const channel = (v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const backgroundOf = (element) => {
    const layers = [];
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      const color = rgba(style.backgroundColor);
      if (color.a > 0) layers.push(color);
      if (color.a >= 1) break;
    }
    let result = { r: 255, g: 255, b: 255, a: 1 };
    for (const layer of layers.reverse()) result = over(layer, result);
    return result;
  };
  const shown = (element) => {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) return false;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || +style.opacity === 0) return false;
      if (style.clip === 'rect(0px, 0px, 0px, 0px)') return false;
    }
    return true;
  };
  const describe = (element) => {
    const name = element.tagName.toLowerCase();
    const cls = typeof element.className === 'string' && element.className ? '.' + element.className.trim().split(/\s+/).join('.') : '';
    const text = (element.innerText || element.getAttribute('aria-label') || element.value || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `${name}${cls} "${text}"`;
  };

  const contrast = [];
  const sizes = {};
  const radii = {};
  const shadows = {};
  for (const element of document.body.querySelectorAll('*')) {
    if (!shown(element)) continue;
    const style = getComputedStyle(element);
    if (style.borderRadius !== '0px') radii[style.borderRadius] = (radii[style.borderRadius] || 0) + 1;
    if (style.boxShadow !== 'none') shadows[style.boxShadow] = (shadows[style.boxShadow] || 0) + 1;
    const own = [...element.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const isField = element.matches('input:not([type=checkbox]):not([type=radio]), textarea, select');
    if (!own && !isField) continue;
    sizes[style.fontSize] = (sizes[style.fontSize] || 0) + 1;
    if (element.closest(':disabled') || element.closest('option')) continue;
    const background = backgroundOf(element);
    let opacity = 1;
    for (let node = element; node; node = node.parentElement) opacity *= +getComputedStyle(node).opacity;
    const color = rgba(style.color);
    const foreground = over({ ...color, a: color.a * opacity }, background);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700);
    const got = ratio(foreground, background);
    if (got < (large ? 3 : 4.5)) contrast.push({ element: describe(element), ratio: +got.toFixed(2), need: large ? 3 : 4.5 });
  }

  const targets = [];
  const unnamed = [];
  for (const element of document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')) {
    if (!shown(element)) continue;
    const labelled =
      element.getAttribute('aria-label') ||
      element.getAttribute('aria-labelledby') ||
      (element.labels && element.labels.length) ||
      (element.matches('a, button, summary, [tabindex="0"]') && element.textContent.trim()) ||
      element.querySelector('img[alt]:not([alt=""])');
    if (!labelled) unnamed.push(describe(element));
    if (element.matches('.stretched')) continue;
    if (element.matches('a') && getComputedStyle(element).display === 'inline' && element.closest('p, dd')) continue;
    const box = element.matches('input[type=checkbox], input[type=radio]') && element.closest('label') ? element.closest('label') : element;
    const rect = box.getBoundingClientRect();
    if (rect.height < 43.5 || rect.width < 43.5)
      targets.push({ element: describe(element), width: Math.round(rect.width), height: Math.round(rect.height) });
  }

  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(shown).map((h) => +h.tagName[1]);
  const skipped = headings.filter((level, i) => i > 0 && level > headings[i - 1] + 1).length;
  return {
    title: document.title,
    lang: document.documentElement.lang,
    overflow: document.documentElement.scrollWidth - innerWidth,
    h1: headings.filter((l) => l === 1).length,
    headings: headings.join(''),
    skippedHeadings: skipped,
    mainLandmarks: document.querySelectorAll('main').length,
    contrast,
    targets,
    unnamed,
    sizes,
    radii,
    shadows,
  };
};
