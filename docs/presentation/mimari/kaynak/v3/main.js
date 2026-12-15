import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import GRAPH from './graph.json';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SIDES = {
  m: { key: 'moodle', x: -10, color: '#f7941d', name: 'Moodle 5.3.1', sub: 'PHP · bir dosya = bir node' },
  f: { key: 'fig', x: 10, color: '#2cc8b4', name: 'Fig LMS', sub: 'Java · bir sınıf = bir node' },
};
const LAYERS = [
  { name: 'HTTP request', m: 'URL', f: 'endpoint' },
  { name: 'Entry point', m: 'page script', f: '@RestController' },
  { name: 'Business logic', m: 'lib · classes', f: 'service · api' },
  { name: 'Data access', m: '$DB (lib/dml)', f: '@Repository' },
  { name: 'Tables', m: 'mdl_*', f: 'idn_ · crs_ · …' },
];
const MOD = {
  identity: '#7c9cff', course: '#f2b84b', advising: '#c38bff', assignment: '#ff8a65', grading: '#4fd1a5',
  files: '#6ec6ff', planning: '#f472b6', core: '#8a93a3',
};
const MOD_NAME = { identity: 'identity', course: 'course', advising: 'advising', assignment: 'assignment',
  grading: 'grading', files: 'files', planning: 'planning', core: 'Moodle core' };
const W = 12.4, D = 5.4, GAP = 2.3, TOP = 4 * GAP;
const layerY = (l) => TOP - l * GAP;
const C_EDGE = new THREE.Color('#c9d3df'), C_SKIP = new THREE.Color('#f2c14e'), C_CYCLE = new THREE.Color('#ff6b6b');

// ---------- scene ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.appendChild(renderer.domElement);
const css = new CSS2DRenderer();
css.domElement.className = 'labels';
stage.appendChild(css.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 300);
const TARGET = new THREE.Vector3(0, TOP / 2 - 0.4, 0);
camera.position.set(0, TARGET.y + 13, 40);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(TARGET);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 14;
controls.maxDistance = 80;
scene.add(new THREE.HemisphereLight(0xe4ecff, 0x0b0e13, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(-8, 30, 18);
scene.add(sun);

const css2d = (el, pos, parent = scene) => {
  const o = new CSS2DObject(el);
  o.position.copy(pos);
  parent.add(o);
  return o;
};
const el = (cls, html) => {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  return d;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const short = (id) => (id.length > 34 ? '…' + id.slice(-33) : id);
const display = (n) => (n.layer === 0 ? n.id.replace(' /api/', ' /') : n.layer === 1 || n.layer === 3 ? n.id.split('/').slice(-2).join('/') : short(n.id));

// ---------- graph model ----------
const G = {};
for (const s of ['m', 'f']) {
  const g = GRAPH[SIDES[s].key];
  const nodes = new Map(g.nodes.map((n) => [n.id, { ...n, side: s, out: [], in: [] }]));
  const pairs = new Set(g.edges.map((e) => `${e.from}\u0000${e.to}`));
  const edges = g.edges.map((e) => {
    const a = nodes.get(e.from), b = nodes.get(e.to);
    const kind = pairs.has(`${e.to}\u0000${e.from}`) ? 'c' : b.layer - a.layer > 1 ? 's' : 'n';
    const edge = { ...e, a, b, kind, side: s };
    a.out.push(edge);
    b.in.push(edge);
    return edge;
  });
  const cyclePairs = new Set(edges.filter((e) => e.kind === 'c').map((e) => [e.from, e.to].sort().join('\u0000')));
  const sqlWriters = [...nodes.values()].filter((n) => n.layer >= 1 && n.layer <= 3 && n.kind !== 'dml' && n.out.some((e) => e.b.layer === 4));
  G[s] = { nodes, edges, stats: { ...g.stats, cycles: cyclePairs.size, sql: sqlWriters.length, logic: [...nodes.values()].filter((n) => n.layer >= 1 && n.layer <= 3 && n.kind !== 'dml').length } };
}

// ---------- layout ----------
const pickables = [];
const nodeMat = new Map();
for (const s of ['m', 'f']) {
  const side = SIDES[s];
  const head = css2d(el(`side-label ${s}`, `<b>${side.name}</b><span>${side.sub}</span>`), new THREE.Vector3(side.x, TOP + 2.7, 0));
  head.center.set(0.5, 1);
  for (let l = 0; l < 5; l++) {
    const y = layerY(l);
    const plate = new THREE.Mesh(
      new RoundedBoxGeometry(W + 0.8, 0.08, D + 0.8, 3, 0.18),
      new THREE.MeshStandardMaterial({ color: side.color, transparent: true, opacity: 0.07, roughness: 0.9, depthWrite: false }));
    plate.position.set(side.x, y - 0.2, 0);
    scene.add(plate);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(plate.geometry), new THREE.LineBasicMaterial({ color: side.color, transparent: true, opacity: 0.28 }));
    edge.position.copy(plate.position);
    scene.add(edge);
    const list = [...G[s].nodes.values()].filter((n) => n.layer === l);
    const order = Object.keys(MOD);
    list.sort((a, b) => order.indexOf(a.module || 'core') - order.indexOf(b.module || 'core') || a.id.localeCompare(b.id));
    const cols = Math.max(1, Math.min(list.length, Math.ceil(Math.sqrt(list.length * W / D))));
    const rows = Math.ceil(list.length / cols);
    const dx = W / cols, dz = Math.min(D / rows, 1.6);
    const size = Math.min(dx, dz, 1.1) * 0.58;
    list.forEach((n, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const rowCount = Math.min(cols, list.length - r * cols);
      n.pos = new THREE.Vector3(side.x + (c - (rowCount - 1) / 2) * dx, y, (r - (rows - 1) / 2) * dz);
      const big = n.kind === 'dml';
      const h = l === 4 ? size * 0.35 : size * 0.6;
      const geo = big ? new RoundedBoxGeometry(3.2, 0.5, 1.2, 3, 0.12) : new RoundedBoxGeometry(size, h, size, 2, Math.min(0.08, size / 4));
      const color = new THREE.Color(l === 0 ? '#e9edf3' : MOD[n.module] || MOD.core);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 1, emissive: color, emissiveIntensity: 0.12 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(n.pos).add(new THREE.Vector3(0, (big ? 0.25 : h / 2), 0));
      mesh.userData.node = n;
      scene.add(mesh);
      pickables.push(mesh);
      n.mesh = mesh;
      n.top = n.pos.y + (big ? 0.5 : h);
      n.label = css2d(el(`node-label ${s} hide`, esc(display(n))), new THREE.Vector3(0, big ? 0.55 : h + 0.05, 0), mesh);
      n.label.center.set(0.5, 1);
      nodeMat.set(n, { o: 1 });
    });
    LAYERS[l][`n${s}`] = list.length;
  }
}

// layer names on the spine between the two graphs
LAYERS.forEach((L, l) => {
  const o = css2d(el('plane-label', `<b>${L.name}</b><span><i class="m">${L.m} · ${L.nm}</i><i class="f">${L.f} · ${L.nf}</i></span>`), new THREE.Vector3(0, layerY(l), D / 2 + 0.4));
  o.center.set(0.5, 0.5);
});

// edges: quadratic curves, down from the bottom of a node to the top of the next one; same-layer edges arc up
const edgeObjs = [];
for (const s of ['m', 'f']) {
  for (const e of G[s].edges) {
    const a = e.a.pos.clone(), b = e.b.pos.clone();
    let mid;
    if (e.a.layer === e.b.layer) {
      a.y = e.a.top; b.y = e.b.top;
      mid = a.clone().lerp(b, 0.5);
      mid.y += 0.6 + a.distanceTo(b) * 0.18;
    } else {
      b.y = e.b.top;
      mid = a.clone().lerp(b, 0.5);
      mid.z += (e.kind === 's' ? 1 : 0.3) * (e.a.layer % 2 ? 1 : -1);
    }
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
    const color = e.kind === 'c' ? C_CYCLE : e.kind === 's' ? C_SKIP : C_EDGE;
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    line.renderOrder = e.kind === 'c' ? 3 : e.kind === 's' ? 2 : 1;
    scene.add(line);
    e.line = line;
    edgeObjs.push(e);
  }
}

// ---------- state ----------
let flow = null, sel = null, hover = null;
const inFlow = (x) => !flow || x.flows.includes(flow);
const neighbours = (n) => new Set([n, ...n.out.map((e) => e.b), ...n.in.map((e) => e.a)]);

function edgeTarget(e) {
  if (sel) {
    if (e.a === sel || e.b === sel) return 0.95;
    return 0.03;
  }
  if (!inFlow(e)) return 0.025;
  const base = e.kind === 'c' ? 0.85 : e.kind === 's' ? 0.42 : 0.32;
  return flow ? Math.min(1, base + 0.3) : base;
}
function nodeTarget(n) {
  if (sel) return neighbours(sel).has(n) ? 1 : 0.12;
  return inFlow(n) ? 1 : 0.12;
}
function labelVisible(n) {
  if (hover === n) return true;
  if (sel) {
    const nb = neighbours(sel);
    return n === sel || (nb.has(n) && (nb.size <= 11 || n.layer === 0 || n.layer === 1 || n.layer === 3));
  }
  if (!flow) return n.layer === 1 || n.kind === 'dml';
  if (!inFlow(n)) return false;
  const sameLayer = [...G[n.side].nodes.values()].filter((x) => x.layer === n.layer && inFlow(x)).length;
  return n.layer !== 4 && n.layer !== 2 ? true : sameLayer <= 12;
}

function refreshLabels() {
  for (const s of ['m', 'f']) {
    for (const n of G[s].nodes.values()) {
      n.label.element.classList.toggle('hide', !labelVisible(n));
      n.label.element.classList.toggle('sel', n === sel);
    }
  }
}

// ---------- panel ----------
const body = document.getElementById('panel-body');
const LNAME = (s, l) => `${LAYERS[l].name} · ${LAYERS[l][s]}`;

function statsHtml() {
  const m = G.m.stats, f = G.f.stats;
  const row = (label, note, a, b) => `<tr><td>${label}<small>${note}</small></td><td>${a}</td><td>${b}</td></tr>`;
  return `<table class="stats"><thead><tr><th></th><th>Moodle</th><th>Fig</th></tr></thead><tbody>
    ${row('Node', 'dosya / sınıf, endpoint ve tablo', m.nodes, f.nodes)}
    ${row('Bağlantı', 'çağrı, sınıf kullanımı, require, SQL', m.edges, f.edges)}
    ${row('SQL yazan node', 'tablo adını kendisi yazan dosya / sınıf', `${m.sql} / ${m.logic}`, `${f.sql} / ${f.logic}`)}
    ${row('Katman atlayan', 'ör. page script tabloyu kendisi sorguluyor', m.layer_skips, f.layer_skips)}
    ${row('Cyclic dependency', 'birbirini kullanan dosya / sınıf çifti', m.cycles, f.cycles)}
  </tbody></table>`;
}

function overview() {
  body.innerHTML = `
    <h2 class="h2">Katmanlı backend grafı</h2>
    <p class="lead">Her node gerçek koddan: Moodle'da bir PHP dosyası, Fig'de bir Java sınıfı. Ok "kullanıyor" demek. Üstteki ekranlardan birini seçin, request yukarıdan aşağı izlensin.</p>
    <div class="legend">
      <div><i class="n"></i>bir alttaki katmana iniyor</div>
      <div><i class="s"></i>katman atlıyor: SQL'i data access dışında biri yazıyor</div>
      <div><i class="c"></i>cyclic dependency: iki node birbirini kullanıyor</div>
    </div>
    <div class="mods">${Object.entries(MOD).map(([k, c]) => `<span><i style="background:${c}"></i>${MOD_NAME[k]}</span>`).join('')}</div>
    ${statsHtml()}
    <p class="note">Moodle'da page script'ten yalnız bir adım ileri gidildi, yani Moodle sayıları alt sınırdır. Fig'de controller metodundan başlayıp ulaşılan bütün bean'ler izlendi. Kaynak: Moodle ${esc(GRAPH.source.moodle)}, Fig <code>${esc(GRAPH.source.fig)}</code>, request’ler <code>${esc(GRAPH.source.requests)}</code>.</p>`;
}

function flowPanel() {
  const col = (s) => {
    const nodes = [...G[s].nodes.values()].filter(inFlow);
    const lays = [0, 1, 2, 3, 4].map((l) => {
      const list = nodes.filter((n) => n.layer === l);
      if (!list.length) return '';
      const max = l === 4 || l === 2 ? 10 : 99;
      const chips = list.slice(0, max).map((n) => `<button class="chip" data-id="${esc(n.id)}" data-s="${s}" title="${esc(n.id)}">${esc(display(n))}</button>`).join('');
      const more = list.length > max ? `<span class="chip more">+${list.length - max}</span>` : '';
      return `<div class="lay"><em>${LAYERS[l].name} · ${list.length}</em><div class="chips">${chips}${more}</div></div>`;
    }).join('');
    const edges = G[s].edges.filter(inFlow);
    const sk = edges.filter((e) => e.kind === 's').length, cy = new Set(edges.filter((e) => e.kind === 'c').map((e) => [e.from, e.to].sort().join())).size;
    return `<div class="col ${s}"><h3>${SIDES[s].name}<small>${nodes.length} node · ${edges.length} ok</small></h3>
      <div class="kv"><span>katman atlayan ${sk}</span><span>cyclic ${cy}</span></div>${lays}</div>`;
  };
  body.innerHTML = `<h2 class="h2">${esc(GRAPH.flows[flow])}</h2>
    <p class="lead">Bu ekranı açan request’ler ve backend'de dokunduğu her şey. Bir node’a tıklayınca neyi kullandığı ve kimin onu kullandığı görünür.</p>
    <div class="cols">${col('m')}${col('f')}</div>`;
}

function nodePanel(n) {
  const row = (e, other) => `<button class="erow ${e.kind}" data-id="${esc(other.id)}" data-s="${n.side}"><b>${esc(other.id)}</b><span>${esc(e.via[0] || LAYERS[other.layer].name)}</span></button>`;
  const outs = n.out.filter((e) => !flow || inFlow(e)), ins = n.in.filter((e) => !flow || inFlow(e));
  body.innerHTML = `<button class="btn back" id="back">← ${flow ? esc(GRAPH.flows[flow]) : 'Genel görünüm'}</button>
    <div class="nid">${esc(n.id)}</div>
    <div class="kv"><span>${SIDES[n.side].name}</span><span>${LNAME(n.side, n.layer)}</span><span>modül: ${esc(MOD_NAME[n.module] || n.module || '—')}</span></div>
    <div class="sec"><em>Kullandıkları · ${outs.length}</em><div class="elist">${outs.map((e) => row(e, e.b)).join('') || '<span class="note">—</span>'}</div></div>
    <div class="sec"><em>Onu kullananlar · ${ins.length}</em><div class="elist">${ins.map((e) => row(e, e.a)).join('') || '<span class="note">—</span>'}</div></div>`;
  document.getElementById('back').addEventListener('click', () => select(null));
}

function renderPanel() {
  if (sel) nodePanel(sel);
  else if (flow) flowPanel();
  else overview();
}
body.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-id]');
  if (t) select(G[t.dataset.s].nodes.get(t.dataset.id));
});

function select(n) {
  sel = n || null;
  renderPanel();
  refreshLabels();
}
function setFlow(f) {
  flow = f;
  sel = null;
  flowsEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.f || null) === (f || null) || (!f && !b.dataset.f))));
  renderPanel();
  refreshLabels();
}

const flowsEl = document.getElementById('flows');
flowsEl.innerHTML = `<button data-f="" aria-pressed="true">Hepsi</button>` +
  Object.entries(GRAPH.flows).map(([k, v]) => `<button data-f="${k}" aria-pressed="false">${esc(v)}</button>`).join('');
flowsEl.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (b) setFlow(b.dataset.f || null);
});
addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (sel) select(null);
    else if (flow) setFlow(null);
  }
});

// ---------- picking ----------
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
const tip = document.getElementById('tip');
let down = null;
function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects(pickables, false).find((h) => h.object.material.opacity > 0.3);
  return hit ? hit.object.userData.node : null;
}
renderer.domElement.addEventListener('pointermove', (ev) => {
  const n = pick(ev);
  if (n !== hover) {
    hover = n;
    refreshLabels();
  }
  renderer.domElement.style.cursor = n ? 'pointer' : 'grab';
  if (n) {
    tip.innerHTML = `<b>${esc(n.id)}</b><span>${LNAME(n.side, n.layer)} · ${n.out.length} çıkan, ${n.in.length} gelen ok</span>`;
    tip.style.left = Math.min(innerWidth - 390, ev.clientX + 14) + 'px';
    tip.style.top = ev.clientY + 14 + 'px';
    tip.classList.add('show');
  } else tip.classList.remove('show');
});
renderer.domElement.addEventListener('pointerleave', () => { hover = null; tip.classList.remove('show'); refreshLabels(); });
renderer.domElement.addEventListener('pointerdown', (ev) => { down = [ev.clientX, ev.clientY]; });
renderer.domElement.addEventListener('pointerup', (ev) => {
  if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) return;
  const n = pick(ev);
  if (n || sel) select(n);
});

// labels that touch on screen: the later one moves up just enough to clear it
function unstack() {
  const els = [];
  for (const s of ['m', 'f']) for (const n of G[s].nodes.values()) if (!n.label.element.classList.contains('hide')) els.push(n.label.element);
  els.forEach((e) => { e.style.marginTop = ''; });
  const items = els.map((e) => ({ e, r: e.getBoundingClientRect(), dy: 0 })).sort((a, b) => b.r.top - a.r.top || a.r.left - b.r.left);
  const placed = [];
  for (const it of items) {
    for (let moved = true, guard = 0; moved && guard < 40; guard++) {
      moved = false;
      for (const p of placed) {
        const top = it.r.top + it.dy, pt = p.r.top + p.dy;
        if (it.r.left < p.r.right && p.r.left < it.r.right && top < pt + p.r.height && pt < top + it.r.height) {
          it.dy = pt - it.r.height - 2 - it.r.top;
          moved = true;
        }
      }
    }
    placed.push(it);
    if (it.dy) it.e.style.marginTop = `${it.dy}px`;
  }
}

// ---------- loop ----------
function resize() {
  const r = stage.getBoundingClientRect();
  renderer.setSize(r.width, r.height);
  css.setSize(r.width, r.height);
  camera.aspect = r.width / r.height;
  // fit both graphs and their layer names: horizontally (half width ~19 units) and vertically (half height ~7.5)
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fit = Math.max(17 / (t * camera.aspect), 7.8 / t) + D / 2;
  const elev = Math.min(0.62, Math.max(0.3, 0.3 + (1.5 - camera.aspect) * 0.6)); // tall stages look more from above
  camera.position.copy(TARGET).add(new THREE.Vector3(0, elev, 1).normalize().multiplyScalar(fit));
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const k = reduce ? 1 : 1 - Math.exp(-dt * 10);
  for (const e of edgeObjs) e.line.material.opacity += (edgeTarget(e) - e.line.material.opacity) * k;
  for (const s of ['m', 'f']) {
    for (const n of G[s].nodes.values()) {
      const m = n.mesh.material;
      m.opacity += (nodeTarget(n) - m.opacity) * k;
      m.emissiveIntensity += ((n === sel || n === hover ? 0.6 : 0.12) - m.emissiveIntensity) * k;
    }
  }
  controls.update();
  renderer.render(scene, camera);
  css.render(scene, camera);
  unstack();
  requestAnimationFrame(frame);
}
renderPanel();
refreshLabels();
requestAnimationFrame(frame);

// for the tests and for debugging
window.__graph = {
  setFlow, select: (s, id) => select(G[s].nodes.get(id)), stats: () => ({ m: G.m.stats, f: G.f.stats }),
  visibleLabels: () => [...document.querySelectorAll('.node-label:not(.hide)')].map((e) => e.textContent),
  opacity: (s, id) => G[s].nodes.get(id).mesh.material.opacity,
  state: () => ({ flow, sel: sel && sel.id }),
};
