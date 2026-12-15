import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import CITY from './city.json';
import TRACE from './trace.json';
import GRAPH from './modulith.json';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- modules ----------
const MODULES = {
  identity: { name: 'Kimlik ve yetki', color: '#7c9cff' },
  course: { name: 'Ders ve kayıt', color: '#f2b84b' },
  advising: { name: 'Danışmanlık', color: '#c38bff' },
  assignment: { name: 'Ödev', color: '#ff8a65' },
  grading: { name: 'Not', color: '#4fd1a5' },
  files: { name: 'Dosya', color: '#6ec6ff' },
  planning: { name: 'Çalışma planı (yeni)', color: '#f472b6' },
  ui: { name: 'Arayüz (React)', color: '#a7afbd' },
  shared: { name: 'Ortak', color: '#7d8696' },
};
const MOODLE_MAP = [
  ['identity', /^(auth\/|login\/|admin\/roles\/|user\/|lib\/accesslib\.php|lib\/authlib\.php|lib\/classes\/(access|context))/],
  ['course', /^(course\/|enrol\/|lib\/enrollib\.php|lib\/modinfolib\.php)/],
  ['advising', /^(availability\/|completion\/|lib\/completionlib\.php)/],
  ['assignment', /^mod\/assign\//],
  ['grading', /^(grade\/|lib\/grade\/|lib\/gradelib\.php)/],
  ['files', /^(lib\/filelib\.php|lib\/filestorage\/|repository\/)/],
];
function moduleOf(sys, path) {
  if (sys === 'moodle') return (MOODLE_MAP.find(([, re]) => re.test(path)) || ['shared'])[0];
  const m = path.match(/^backend\/com\/figlms\/([a-z]+)\//);
  if (m) return m[1];
  return path.startsWith('frontend/') ? 'ui' : 'shared';
}

// ---------- tree + squarified treemap ----------
function buildTree(sys) {
  const root = { name: sys, children: new Map(), size: 0 };
  for (const row of CITY[sys]) {
    const [path, rloc] = row;
    const mod = moduleOf(sys, path);
    const parts = [mod, ...path.split('/')];
    let node = root;
    const w = Math.max(rloc, 4);
    node.size += w;
    parts.forEach((p, i) => {
      if (i === parts.length - 1) {
        node.children.set(p + '#' + node.children.size, { name: p, file: { sys, path, mod, rloc, cx: row[2], fns: row[3], max: row[4], mean: row[5] }, size: w });
      } else {
        if (!node.children.has(p)) node.children.set(p, { name: p, children: new Map(), size: 0, mod });
        node = node.children.get(p);
        node.size += w;
      }
    });
  }
  return root;
}
function worst(row, w) {
  const s = row.reduce((a, n) => a + n.area, 0);
  let mx = 0, mn = Infinity;
  for (const n of row) { mx = Math.max(mx, n.area); mn = Math.min(mn, n.area); }
  return Math.max((w * w * mx) / (s * s), (s * s) / (w * w * mn));
}
function squarify(items, x, y, w, h, out) {
  items = items.slice();
  while (items.length) {
    const short = Math.min(w, h);
    const row = [items.shift()];
    while (items.length && worst([...row, items[0]], short) <= worst(row, short)) row.push(items.shift());
    const s = row.reduce((a, n) => a + n.area, 0);
    if (w >= h) {
      const cw = s / h;
      let cy = y;
      for (const n of row) { const ch = n.area / cw; out.push([n, x, cy, cw, ch]); cy += ch; }
      x += cw; w -= cw;
    } else {
      const ch = s / w;
      let cx = x;
      for (const n of row) { const cw2 = n.area / ch; out.push([n, cx, y, cw2, ch]); cx += cw2; }
      y += ch; h -= ch;
    }
  }
}
const UNIT = 40; // rloc per square unit, same for both cities
function layout(node, x, y, w, h, depth, acc) {
  const pad = depth === 0 ? 0 : depth === 1 ? 1.1 : 0.22;
  if (node.children) {
    acc.districts.push({ x, y, w, h, depth, node });
    const ix = x + pad, iy = y + pad, iw = Math.max(0.01, w - 2 * pad), ih = Math.max(0.01, h - 2 * pad);
    const kids = [...node.children.values()].sort((a, b) => b.size - a.size);
    const total = kids.reduce((a, n) => a + n.size, 0);
    const items = kids.map((n) => ({ n, area: (n.size / total) * iw * ih }));
    const out = [];
    squarify(items, ix, iy, iw, ih, out);
    for (const [it, cx, cy, cw, ch] of out) layout(it.n, cx, cy, cw, ch, depth + 1, acc);
  } else {
    const g = Math.min(0.12, w * 0.15, h * 0.15);
    acc.buildings.push({ x: x + g, y: y + g, w: Math.max(0.05, w - 2 * g), h: Math.max(0.05, h - 2 * g), f: node.file });
  }
}
const cities = {};
for (const sys of ['moodle', 'fig']) {
  const tree = buildTree(sys);
  const side = Math.sqrt(tree.size / UNIT) * 1.18;
  const acc = { districts: [], buildings: [] };
  layout(tree, 0, 0, side, side, 0, acc);
  cities[sys] = { tree, side, ...acc };
}

// ---------- scene ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
const labels = new CSS2DRenderer();
labels.domElement.className = 'labels';
stage.appendChild(labels.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 1200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = 1.42;
controls.screenSpacePanning = false;

scene.add(new THREE.HemisphereLight(0xe4ecff, 0x0b0e13, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(-60, 120, 80);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 400 });
sun.shadow.bias = -0.0005;
scene.add(sun);

const GAP = 14;
const M = cities.moodle, F = cities.fig;
M.ox = -M.side - GAP / 2;
F.ox = GAP / 2;
M.oz = -M.side / 2;
F.oz = -F.side / 2;
const SPAN = M.side + GAP + F.side;
const centerX = (M.ox + F.ox + F.side) / 2;

const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShadowMaterial({ opacity: 0.35 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.02;
ground.receiveShadow = true;
scene.add(ground);

// districts (folders): thin slabs, darker the deeper
const dCount = M.districts.length + F.districts.length;
const dMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), dCount);
dMesh.receiveShadow = true;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
let di = 0;
for (const c of [M, F]) {
  for (const d of c.districts) {
    const th = 0.12;
    const y = d.depth * th;
    m4.compose(v.set(c.ox + d.x + d.w / 2, y + th / 2, c.oz + d.y + d.h / 2), q, sc.set(d.w, th, d.h));
    dMesh.setMatrixAt(di, m4);
    const base = d.depth === 0 ? '#1a2029' : d.node.mod ? MODULES[d.node.mod].color : '#222a35';
    col.set(base);
    if (d.depth >= 1) col.multiplyScalar(d.depth === 1 ? 0.22 : 0.14 + 0.03 * Math.min(d.depth, 4));
    dMesh.setColorAt(di, col);
    di++;
  }
}
scene.add(dMesh);

// buildings
const all = [...M.buildings.map((b) => ({ ...b, c: M })), ...F.buildings.map((b) => ({ ...b, c: F }))];
const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }), all.length);
bMesh.castShadow = true;
bMesh.receiveShadow = true;
scene.add(bMesh);

const state = { height: 'max', color: 'module', focus: null, hover: -1 };
const heights = new Float32Array(all.length), targets = new Float32Array(all.length);
function heightOf(f) {
  if (state.height === 'max') return 0.3 + f.max * 0.14;
  if (state.height === 'cx') return 0.3 + Math.sqrt(f.cx) * 0.9;
  return 0.3 + Math.sqrt(f.rloc) * 0.55;
}
const RISK = (m) => (m > 20 ? '#ff5c5c' : m > 10 ? '#f2b84b' : '#5d6878');
function colorOf(f) { return state.color === 'module' ? MODULES[f.mod].color : RISK(f.max); }
function depthBase(b) {
  return 0.12 * (b.f.path.split('/').length + 1);
}
function applyColors() {
  all.forEach((b, i) => {
    col.set(colorOf(b.f));
    if (state.focus && b.f.mod !== state.focus) col.lerp(new THREE.Color('#151a22'), 0.85);
    if (i === state.hover) col.set('#ffffff');
    bMesh.setColorAt(i, col);
  });
  bMesh.instanceColor.needsUpdate = true;
}
function applyHeights() { all.forEach((b, i) => (targets[i] = heightOf(b.f))); }
function writeMatrices() {
  all.forEach((b, i) => {
    const h = heights[i];
    m4.compose(v.set(b.c.ox + b.x + b.w / 2, depthBase(b) + h / 2, b.c.oz + b.y + b.h / 2), q, sc.set(b.w, h, b.h));
    bMesh.setMatrixAt(i, m4);
  });
  bMesh.instanceMatrix.needsUpdate = true;
  bMesh.computeBoundingSphere();
}
applyHeights();
heights.set(targets);
writeMatrices();
applyColors();

// labels
function label(html, cls, pos) {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  const o = new CSS2DObject(d);
  o.position.copy(pos);
  scene.add(o);
  return d;
}
const fmt = (n) => Math.round(n).toLocaleString('tr-TR');
const SRC = {
  moodle: { identity: 'auth/ · login/ · user/ · admin/roles/', course: 'course/ · enrol/', advising: 'availability/ · completion/', assignment: 'mod/assign/', grading: 'grade/ · lib/grade/', files: 'lib/filestorage/ · repository/', shared: 'lib/ ortak dosyalar' },
  fig: { identity: 'com.figlms.identity', course: 'com.figlms.course', advising: 'com.figlms.advising', assignment: 'com.figlms.assignment', grading: 'com.figlms.grading', files: 'com.figlms.files', planning: 'com.figlms.planning', ui: 'frontend/src (React)', shared: 'uygulama girişi, ortak' },
};
const kfmt = (n) => (n >= 1000 ? (n / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' bin' : String(n));
const placed = []; // { el, prio, landmark? }
for (const [c, sys, name] of [[M, 'moodle', 'Moodle 5.3.1'], [F, 'fig', 'Fig LMS']]) {
  const rows = CITY[sys];
  const rloc = rows.reduce((a, r) => a + r[1], 0);
  placed.push({ el: label(`<b>${name}</b><span>${fmt(rows.length)} dosya · ${fmt(rloc)} satır</span>`, `city-label ${sys === 'moodle' ? 'm' : 'f'}`, new THREE.Vector3(c.ox + c.side / 2, 0.5, c.oz + c.side + 3.5)), prio: 0 });
  for (const d of c.districts.filter((d) => d.depth === 1)) {
    const mod = d.node.mod;
    const lines = Math.round(d.node.size);
    const el = label(`<i style="background:${MODULES[mod].color}"></i><b>${MODULES[mod].name}</b><span>${SRC[sys][mod] || ''} · ${kfmt(lines)} satır</span>`, 'district-label', new THREE.Vector3(c.ox + d.x + d.w / 2, 0.6, c.oz + d.y + d.h / 2));
    placed.push({ el, prio: 1 + 1 / (1 + d.node.size), shrink: true });
  }
  // big folders inside a module
  const folders = sys === 'moodle'
    ? c.districts.filter((d) => d.depth === 2 && d.node.size > 0.035 * c.tree.size)
    : c.districts.filter((d) => d.depth === 3 && d.node.mod === 'ui' && d.node.size > 0.035 * c.tree.size);
  for (const d of folders) {
    const el = label(`${d.node.name}/`, 'folder-label', new THREE.Vector3(c.ox + d.x + d.w / 2, 0.5, c.oz + d.y + 0.5));
    placed.push({ el, prio: 3 + 1 / (1 + d.node.size) });
  }
}
// landmarks: the three files with the most complex function in each city
const landmarks = [];
for (const sys of ['moodle', 'fig']) {
  all.map((b, i) => [b, i]).filter(([b]) => b.f.sys === sys).sort((x, y) => y[0].f.max - x[0].f.max).slice(0, 3).forEach(([b, i], k) => {
    const el = label(`<b>${b.f.path.split('/').pop()}</b><span>en karmaşık fonksiyon ${b.f.max} · ${fmt(b.f.rloc)} satır</span>`, 'landmark-label', new THREE.Vector3());
    landmarks.push({ el, i, b });
    placed.push({ el, prio: 2 + k / 10 });
  });
}
placed.sort((x, y) => x.prio - y.prio);
const lmObjs = new Map();
scene.traverse((o) => { if (o.isCSS2DObject) lmObjs.set(o.element, o); });
function placeLandmarks() {
  for (const l of landmarks) lmObjs.get(l.el).position.set(l.b.c.ox + l.b.x + l.b.w / 2, depthBase(l.b) + heights[l.i] + 0.3, l.b.c.oz + l.b.y + l.b.h / 2);
}
placeLandmarks();
function declutter() {
  const taken = [];
  for (const p of placed) {
    const obj = lmObjs.get(p.el);
    if (!obj.visible) continue;
    const clash = (r) => taken.some((t) => r.left < t.right + 4 && r.right > t.left - 4 && r.top < t.bottom + 3 && r.bottom > t.top - 3);
    if (p.shrink) p.el.classList.remove('compact');
    let r = p.el.getBoundingClientRect();
    if (!r.width) continue;
    let hit = clash(r);
    if (hit && p.shrink) {
      p.el.classList.add('compact');
      r = p.el.getBoundingClientRect();
      hit = clash(r);
    }
    p.el.classList.toggle('hidden', hit);
    if (!hit) taken.push(r);
  }
}

// always-on legend
const legend = document.createElement('div');
legend.className = 'stage-legend';
stage.appendChild(legend);
function renderLegend() {
  if (state.color === 'risk') {
    legend.innerHTML = `<b>Renk: dosyadaki en karmaşık fonksiyon (CCN)</b><span><i style="background:#5d6878"></i>≤ 10 · sorunsuz</span><span><i style="background:#f2b84b"></i>11–20 · dikkat</span><span><i style="background:#ff5c5c"></i>> 20 · riskli</span>`;
    return;
  }
  legend.innerHTML = `<b>Renk: modül</b>` + Object.entries(MODULES).filter(([k]) => k !== 'shared')
    .map(([k, m]) => `<span><i style="background:${m.color}"></i>${m.name}</span>`).join('') + `<b class="sub">Yükseklik: ${{ max: 'en karmaşık fonksiyon', cx: 'toplam complexity', rloc: 'satır sayısı' }[state.height]}</b>`;
}
renderLegend();

// ---------- interaction ----------
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
const tip = document.getElementById('tip');
renderer.domElement.addEventListener('pointermove', (e) => {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const h = ray.intersectObject(bMesh, false)[0];
  const id = h ? h.instanceId : -1;
  if (id !== state.hover) { state.hover = id; applyColors(); }
  if (id >= 0) {
    const f = all[id].f;
    tip.innerHTML = `<b>${f.path}</b><span>${f.sys === 'moodle' ? 'Moodle' : 'Fig LMS'} · ${MODULES[f.mod].name}</span>
      <table><tr><td>Satır (rloc)</td><td>${fmt(f.rloc)}</td></tr><tr><td>Fonksiyon</td><td>${f.fns}</td></tr>
      <tr><td>Toplam complexity</td><td>${f.cx}</td></tr><tr><td>En karmaşık fonksiyon</td><td>${f.max}</td></tr><tr><td>Ortalama / fonksiyon</td><td>${f.mean}</td></tr></table>`;
    tip.style.left = Math.min(e.clientX + 14, innerWidth - 360) + 'px';
    tip.style.top = Math.min(e.clientY + 16, innerHeight - 200) + 'px';
    tip.classList.add('show');
    renderer.domElement.style.cursor = 'pointer';
  } else {
    tip.classList.remove('show');
    renderer.domElement.style.cursor = 'grab';
  }
});
renderer.domElement.addEventListener('pointerleave', () => { tip.classList.remove('show'); state.hover = -1; applyColors(); });

function frameAll() {
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max((SPAN * 0.56) / (t * camera.aspect), (M.side * 0.62) / t);
  controls.target.set(centerX, 2, 0);
  camera.position.set(centerX + dist * 0.05, dist * 0.62, dist * 0.78);
  controls.maxDistance = dist * 2;
  controls.minDistance = 6;
}
function frameCity(c) {
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = (c.side * 0.9) / Math.min(t, t * camera.aspect);
  controls.target.set(c.ox + c.side / 2, 1, 0);
  camera.position.set(c.ox + c.side / 2 + dist * 0.1, dist * 0.6, dist * 0.8);
}

// ---------- panel ----------
const body = document.getElementById('panel-body');
const head = document.getElementById('panel-head');
let tab = 'city';
head.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  head.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  render();
}));

function stats(sys, mod) {
  const rows = CITY[sys].filter((r) => !mod || moduleOf(sys, r[0]) === mod);
  const fns = rows.reduce((a, r) => a + r[3], 0);
  const cx = rows.reduce((a, r) => a + r[2], 0);
  return {
    files: rows.length, rloc: rows.reduce((a, r) => a + r[1], 0), fns, cx,
    max: rows.reduce((a, r) => Math.max(a, r[4]), 0),
    over10: rows.filter((r) => r[4] > 10).length,
    perFn: fns ? cx / fns : 0,
  };
}
function compareTable(mod) {
  const a = stats('moodle', mod), b = stats('fig', mod);
  const row = (t, x, y) => `<tr><td>${t}</td><td>${x}</td><td>${y}</td></tr>`;
  return `<table class="mtable"><tr><th></th><th>Moodle</th><th>Fig LMS</th></tr>
    ${row('Dosya', fmt(a.files), fmt(b.files))}${row('Satır (rloc)', fmt(a.rloc), fmt(b.rloc))}${row('Fonksiyon', fmt(a.fns), fmt(b.fns))}
    ${row('Complexity / fonksiyon', a.perFn.toFixed(2), b.perFn.toFixed(2))}${row('En karmaşık fonksiyon', a.max, b.max)}
    ${row('En karmaşık fonksiyonu > 10 olan dosya', `${a.over10} (%${a.files ? ((100 * a.over10) / a.files).toFixed(1) : 0})`, `${b.over10} (%${b.files ? ((100 * b.over10) / b.files).toFixed(1) : 0})`)}</table>`;
}
function top(sys, n) {
  return CITY[sys].slice().sort((x, y) => y[4] - x[4]).slice(0, n)
    .map((r) => `<li><code>${r[0]}</code><b>${r[4]}</b></li>`).join('');
}

function renderCity() {
  const mods = Object.entries(MODULES).filter(([k]) => k !== 'shared');
  body.innerHTML = `
    <div class="group"><h3>Şehri okumak</h3>
      <p class="lead">Her bina bir kaynak dosyası. <b>Taban alanı</b> satır sayısıyla orantılı ve iki şehirde aynı ölçekte (${UNIT} satır = 1 birim²). <b>Yükseklik</b> ve <b>renk</b> aşağıdan seçilir. Mahalleler modüller, iç adalar klasörler.</p>
      <div class="ctrl"><span>Yükseklik</span><div class="seg" id="h">
        <button data-v="max" aria-pressed="${state.height === 'max'}">En karmaşık fonksiyon</button>
        <button data-v="cx" aria-pressed="${state.height === 'cx'}">Toplam complexity</button>
        <button data-v="rloc" aria-pressed="${state.height === 'rloc'}">Satır</button></div></div>
      <div class="ctrl"><span>Renk</span><div class="seg" id="c">
        <button data-v="module" aria-pressed="${state.color === 'module'}">Modül</button>
        <button data-v="risk" aria-pressed="${state.color === 'risk'}">Risk (CCN)</button></div></div>
      ${state.color === 'risk' ? `<div class="legend"><span><i style="background:#5d6878"></i>≤ 10</span><span><i style="background:#f2b84b"></i>11–20</span><span><i style="background:#ff5c5c"></i>> 20</span><span class="note">dosyadaki en karmaşık fonksiyon</span></div>` : ''}
      <div class="ctrl"><span>Kamera</span><div class="seg" id="cam"><button data-v="all">İkisi</button><button data-v="moodle">Moodle</button><button data-v="fig">Fig LMS</button></div></div>
    </div>
    <div class="group"><h3>Modüle odaklan</h3><p class="note">Bir modül seçin: iki şehirde de yalnız o modülün binaları yanar, tablo o modüle göre değişir.</p>
      <div class="mods">${mods.map(([k, m]) => `<button class="mod ${state.focus === k ? 'on' : ''}" data-m="${k}"><i style="background:${m.color}"></i>${m.name}</button>`).join('')}</div>
    </div>
    <div class="group"><h3>${state.focus ? MODULES[state.focus].name : 'Kapsamdaki kodun tamamı'}</h3>${compareTable(state.focus)}
      <p class="note">${state.focus === 'planning' ? 'Moodle’da karşılığı yok.' : state.focus === 'ui' ? 'Moodle’da arayüz kodu her alanın içinde (renderer, Mustache); ayrı sayılamıyor.' : 'Moodle: kapsamdaki 6 alanın PHP ve JS kodu (testler hariç). Fig: backend + frontend üretim kodu (testler hariç).'}</p></div>
    <div class="group two">
      <div><h3>En karmaşık 5 · Moodle</h3><ol class="top">${top('moodle', 5)}</ol></div>
      <div><h3>En karmaşık 5 · Fig LMS</h3><ol class="top">${top('fig', 5)}</ol></div>
    </div>`;
  body.querySelectorAll('#h button').forEach((b) => b.addEventListener('click', () => { state.height = b.dataset.v; applyHeights(); renderLegend(); render(); }));
  body.querySelectorAll('#c button').forEach((b) => b.addEventListener('click', () => { state.color = b.dataset.v; applyColors(); renderLegend(); render(); }));
  body.querySelectorAll('#cam button').forEach((b) => b.addEventListener('click', () => (b.dataset.v === 'all' ? frameAll() : frameCity(b.dataset.v === 'moodle' ? M : F))));
  body.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
    state.focus = state.focus === b.dataset.m ? null : b.dataset.m;
    applyColors();
    render();
  }));
}

function renderGraph() {
  const LEVEL = { identity: 0, files: 0, course: 1, grading: 2, advising: 3, assignment: 4, planning: 4 };
  const X = { identity: 0.36, files: 0.78, course: 0.36, grading: 0.36, advising: 0.36, assignment: 0.62, planning: 0.14 };
  const W = 460, H = 400;
  const pos = (m) => [X[m] * W, H - 40 - LEVEL[m] * 80];
  const edges = GRAPH.uses.map(([a, b]) => {
    const [x1, y1] = pos(a), [x2, y2] = pos(b);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    const sx = x1 + (dx / L) * 30, sy = y1 + (dy / L) * 22, ex = x2 - (dx / L) * 34, ey = y2 - (dy / L) * 24;
    const bend = Math.abs(dx) < 4 ? 46 * (LEVEL[a] - LEVEL[b] > 1 ? 1 : 0) : 0;
    const mx = (sx + ex) / 2 + bend, my = (sy + ey) / 2;
    return `<path d="M${sx},${sy} Q${mx},${my} ${ex},${ey}" class="edge" data-a="${a}" data-b="${b}"/>`;
  }).join('');
  const nodes = GRAPH.modules.map((m) => {
    const [x, y] = pos(m);
    return `<g class="node" data-m="${m}"><rect x="${x - 52}" y="${y - 17}" width="104" height="34" rx="17" style="--c:${MODULES[m].color}"/><text x="${x}" y="${y + 5}">${m}</text></g>`;
  }).join('');
  body.innerHTML = `<div class="group"><h3>Fig LMS modül dependency’leri</h3>
      <p class="lead">Bu çizim elle yapılmadı: Spring Modulith, derlenmiş koddan modülleri ve aralarındaki çağrıları çıkarır (<code>${GRAPH.tool}</code>). Ok, "bu modül şunun <code>api</code> paketini kullanıyor" demek. ${GRAPH.uses.length} dependency, cycle yok.</p>
      <svg viewBox="0 0 ${W} ${H}" class="graph" role="img" aria-label="Modül dependency grafiği"><defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8f9bb0"/></marker></defs>${edges}${nodes}</svg>
      <p class="note">Bir modülün üstüne gelin: kullandığı modüller vurgulanır. Aynı kural CI’da <code>ModularityTest</code> ile denetlenir: başka modülün <code>internal</code> paketine erişim ya da cycle build’i kırar.</p></div>
    <div class="group"><h3>Moodle tarafı</h3><p class="lead">Moodle için aynı grafiği çıkaracak bir modül tanımı yok. <code>core_component</code> 63 plugin türünü listeler, ama plugin’ler birbirini global fonksiyonlarla (<code>grade_update()</code>, <code>is_enrolled()</code>, <code>has_capability()</code>) çağırır ve bu çağrıları sınırlayan bir denetim yoktur. Bu yüzden Moodle’ın sınırları yukarıdaki şehirde klasör olarak görünür, dependency olarak değil.</p></div>`;
  body.querySelectorAll('.node').forEach((n) => {
    n.addEventListener('mouseenter', () => body.querySelectorAll('.edge').forEach((e) => e.classList.toggle('on', e.dataset.a === n.dataset.m)));
    n.addEventListener('mouseleave', () => body.querySelectorAll('.edge').forEach((e) => e.classList.remove('on')));
  });
}

const FLOW_NAMES = { login: 'Giriş', course: 'Ders sayfası', assignment: 'Ödev sayfası', grader: 'Not defteri (öğretmen)' };
function renderTrace() {
  const flows = Object.keys(FLOW_NAMES);
  const sum = (s, k) => s.requests.reduce((a, r) => a + r[k], 0);
  const maxB = Math.max(...flows.flatMap((f) => ['moodle', 'fig'].map((s) => sum(TRACE[f][s], 'bytes'))));
  const maxQ = Math.max(...flows.flatMap((f) => ['moodle', 'fig'].map((s) => TRACE[f][s].sql_data)));
  const bar = (v, max, cls, txt) => `<div class="hbar ${cls}"><div style="width:${Math.max(1.5, (100 * v) / max)}%"></div><b>${txt}</b></div>`;
  body.innerHTML = `<div class="group"><h3>Request trace: bir ekranı açınca arka planda ne oluyor?</h3>
    <p class="lead">Aynı ekranı iki sistemde açıp arka planda olan her şeyi kaydettik. Her ekranın iki çubuğu var. <b>Byte:</b> sunucunun tarayıcıya gönderdiği toplam veri (response body). <b>SQL:</b> o ekranı göstermek için veritabanına giden SQL statement sayısı. Altındaki "request" satırına tıklayınca ekranı açan her HTTP request tek tek görünür: method ve adres, HTTP status, boyut, sunucu süresi.</p>
    <p class="note">Nasıl ölçüldü: <code>trace.py</code> ekranı açan request’leri tarayıcının gönderdiği sırayla gönderdi. PostgreSQL'de <code>log_statement = all</code> açıldı; her request’ten önce ve sonra birer marker query atıldı, ikisinin arasındaki statement’lar o request’e yazıldı. Her ekran iki kez açıldı, ikincisi kaydedildi (cache’ler ısınmış). Tek örnek (${TRACE._meta.date}).</p></div>
    ${flows.map((f) => {
      const m = TRACE[f].moodle, g = TRACE[f].fig;
      const reqs = (s, cls) => s.requests.map((r) => `<tr class="${cls}"><td><code>${r.method} ${r.path}</code></td><td>${r.status}</td><td>${fmt(r.bytes)} B</td><td>${r.server_ms} ms</td></tr>`).join('');
      return `<div class="group"><h3>${FLOW_NAMES[f]}</h3>
        <div class="pair"><span class="tag m">Moodle</span>${bar(sum(m, 'bytes'), maxB, 'm', fmt(sum(m, 'bytes')) + ' B')}${bar(m.sql_data, maxQ, 'm q', m.sql_data + ' SQL')}</div>
        <div class="pair"><span class="tag f">Fig</span>${bar(sum(g, 'bytes'), maxB, 'f', fmt(sum(g, 'bytes')) + ' B')}${bar(g.sql_data, maxQ, 'f q', g.sql_data + ' SQL')}</div>
        <details><summary>${m.requests.length + g.requests.length} request</summary><table class="reqs">${reqs(m, 'm')}${reqs(g, 'f')}</table></details></div>`;
    }).join('')}
    <div class="group"><h3>Okuma notu</h3><p class="lead">Moodle her ekranda tam HTML gönderiyor (146–221 KB), Fig yalnız JSON (0,9–2,1 KB). SQL tarafında durum ters: Fig ekran başına daha çok sorgu atıyor. Sebebi koddan bulundu, bir N+1 query: <code>GET /api/course/courses/{c}/access</code> 25 yetkinin her biri için kullanıcıyı, kaydı ve rolü ayrı ayrı soruyor. Moodle ise kullanıcının yetkilerini request başına bir kez yükleyip bellekte tutuyor (accesslib, MUC). Buna rağmen Fig’in sunucu süresi daha kısa; düzeltilirse fark büyür.</p></div>`;
}

function renderMethod() {
  body.innerHTML = `<div class="group"><h3>Bu sayfa nasıl üretildi</h3><p class="lead">Sayfadaki her sayı bir araç çıktısından geliyor; elle girilmiş metrik yok. Aynı komutlar tekrar çalıştırılabilir.</p></div>
    <div class="group"><h3>1 · Kod metrikleri: CodeCharta</h3>
      <pre>ccsh unifiedparser src/moodle -o moodle.cc.json
ccsh unifiedparser src/fig    -o fig.cc.json</pre>
      <p class="note">CodeCharta 2.4.0 (MaibornWolff), Java 25 konteynerinde. Moodle kaynağı çalışan konteynerden kopyalandı: kapsamdaki 6 alan (auth, login, admin/roles, user, course, enrol, availability, completion, mod/assign, grade, filestorage, repository ve ilgili lib/ dosyaları), <code>tests/</code> ve derlenmiş JS hariç. Fig: <code>backend/src/main/java</code> ve <code>frontend/src</code>, test dosyaları hariç. Satır = rloc (yorum ve boş satır hariç).</p></div>
    <div class="group"><h3>2 · Modül grafiği: Spring Modulith</h3>
      <pre>new Documenter(ApplicationModules.of(FigLmsApplication.class))
    .writeModulesAsPlantUml();</pre>
      <p class="note">Repodaki backend’in bir kopyasında geçici bir test olarak çalıştırıldı; repoya bir şey eklenmedi. Çıktı C4 component diagram (PlantUML).</p></div>
    <div class="group"><h3>3 · Request trace: trace.py</h3>
      <p class="note">Python + requests. İki veritabanında <code>log_statement = all</code> geçici açıldı, ölçüm bitince sıfırlandı; ölçüm süresince <code>moodle-cron</code> durduruldu ki sorguları karışmasın. Her ekran iki kez açıldı, ikincisi kaydedildi (cache’ler ısınmış).</p></div>
    <div class="group"><h3>Sınırlar</h3><ul class="limits">
      <li>CodeCharta’nın complexity sayımı projenin KPI’larında kullanılan lizard’dan farklı (ör. JSX içindeki koşullar ve <code>&&</code> da sayılıyor). Bu yüzden buradaki en yüksek değer Fig için 28, lizard’da 14 (backend) ve 11 (frontend). İki sistem aynı araçla ölçüldüğü için karşılaştırma geçerli; tek başına KPI değeri değil.</li>
      <li>Fig LMS Moodle’ın yalnız 6 alt sistemini yeniden yazıyor; daha az kod kısmen daha az özellik demek (ör. Moodle 13 kayıt yöntemi, Fig 1).</li>
      <li>Request trace tek örnek; yük altındaki ölçüm için 2026-12-08 k6 ve JMeter sonuçlarına bakın.</li>
      <li>Tek makine: Windows 11, Docker Desktop, PostgreSQL 17.12 her iki tarafta.</li></ul></div>`;
}
function render() {
  if (tab === 'city') renderCity();
  else if (tab === 'graph') renderGraph();
  else if (tab === 'trace') renderTrace();
  else renderMethod();
  body.scrollTop = 0;
}

// ---------- loop ----------
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  labels.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(() => resize()).observe(stage);
resize();
frameAll();
render();

let last = performance.now();
function frame(now = performance.now()) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  const k = reduce ? 1 : 1 - Math.exp(-dt * 6);
  let moving = false;
  for (let i = 0; i < heights.length; i++) {
    const d = targets[i] - heights[i];
    if (Math.abs(d) > 0.001) { heights[i] += d * k; moving = true; }
  }
  if (moving) { writeMatrices(); placeLandmarks(); }
  controls.update();
  renderer.render(scene, camera);
  labels.render(scene, camera);
  declutter();
  requestAnimationFrame(frame);
}
frame();
