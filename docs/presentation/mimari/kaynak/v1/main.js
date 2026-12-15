import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LAYERS, FLOWS, SUMMARY, FULL } from './data.js';
import { TECH } from './tech.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SIDES = {
  m: { x: -7, color: new THREE.Color('#f7941d'), name: 'Moodle 5.3.1', sub: 'PHP monolit · Apache · PostgreSQL' },
  f: { x: 7, color: new THREE.Color('#2cc8b4'), name: 'Fig LMS', sub: 'Java 21 modüler monolit · React SPA' },
};
const N = LAYERS.length, GAP = 1.75, PW = 8.4, PD = 5.6, PT = 0.16, OPEN = 0.95;
const baseY = (i) => (N - 1 - i) * GAP;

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
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
const VIEW_DIR = new THREE.Vector3(0.1, 0.36, 1).normalize();
camera.position.copy(VIEW_DIR).multiplyScalar(36).add(new THREE.Vector3(0, 5.2, 0));
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 5.2, 0);
controls.enableDamping = true;
controls.minDistance = 12;
controls.maxDistance = 60;
controls.maxPolarAngle = 1.5;
controls.enablePan = false;

scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x0b0e13, 1.0));
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(-10, 24, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 });
sun.shadow.bias = -0.0004;
scene.add(sun);
const rim = new THREE.DirectionalLight(0x8fb0ff, 0.5);
rim.position.set(8, 6, -18);
scene.add(rim);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.ShadowMaterial({ opacity: 0.32 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -1.1;
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(80, 80, 0x1d2532, 0x151b24);
grid.position.y = -1.09;
scene.add(grid);


// ---------- painted labels on block tops ----------
const SUB = {
  'b-must': 'sunucuda HTML şablonu', 'b-boost': 'Bootstrap 5 tema', 'b-amd': 'RequireJS modülleri',
  'b-react': 'React 18 · TypeScript', 'b-router': '25 client route', 'b-apits': 'fetch + X-XSRF-TOKEN',
  'b-apache': 'mod_php · prefork', 'b-php': 'her URL bir betik', 'b-ws': 'web servis · token',
  'b-nginx': 'statik + /api/ proxy', 'b-disp': 'Spring MVC routing', 'b-rest': '@RestController · JSON',
  'b-auth': '10 auth plugin', 'b-sesskey': 'CSRF anahtarı', 'b-accesslib': 'has_capability()',
  'b-chain': 'Spring Security', 'b-throttle': '5 hata → 15 dk lockout', 'b-acl': 'ders bazlı yetki',
  'm-identity': 'giriş · rol · yetki', 'm-course': 'ders · 13 kayıt yöntemi', 'm-advising': 'koşul · tamamlama',
  'm-assignment': 'ödev · teslim', 'm-grading': 'not defteri', 'm-files': 'dosya API · 23 depo', 'm-other': 'forum, sınav, mesaj…',
  'f-identity': 'giriş · rol · yetki', 'f-course': 'ders · kayıt · grup', 'f-advising': 'ön koşul · onay',
  'f-assignment': 'ödev · teslim', 'f-grading': 'not · ağırlık', 'f-files': 'SHA-256 depo', 'm-planning': 'Timefold · yeni',
  'b-dml': '$DB->get_records()', 'b-muc': 'cache katmanı', 'b-xmldb': 'şema · upgrade.php',
  'b-jdbc': 'elle yazılmış SQL', 'b-flyway': 'V1–V12 migration', 'b-hikari': 'connection pool',
  'b-mdl': 'PostgreSQL 17', 'b-filedir': 'moodledata', 'b-figdb': 'PostgreSQL 17', 'b-figfiles': 'ContentStore',
  'b-c-moodle': 'PHP 8.3 + Apache', 'b-c-cron': 'scheduled task’lar', 'b-c-mdb': 'PostgreSQL 17',
  'b-c-ffront': 'nginx + SPA', 'b-c-fback': 'Spring Boot 3.5', 'b-c-fdb': 'PostgreSQL 17',
};

// ---------- stacks ----------
const pickables = [];
const keyMesh = {};
const plates = { m: [], f: [] }; // per layer: { group, plate, edge, blocks: [{mesh, label, key}] }
const byKey = { m: {}, f: {} };
const allLabels = [];

function css2d(el, pos, parent) {
  const o = new CSS2DObject(el);
  o.position.copy(pos);
  parent.add(o);
  return o;
}
function div(cls, html) {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  return d;
}

for (const s of ['m', 'f']) {
  const side = SIDES[s];
  LAYERS.forEach((layer, i) => {
    const group = new THREE.Group();
    group.position.set(side.x, baseY(i), 0);
    scene.add(group);
    const mat = new THREE.MeshStandardMaterial({
      color: side.color.clone().multiplyScalar(0.24), emissive: side.color, emissiveIntensity: 0.05,
      roughness: 0.55, metalness: 0.05,
    });
    const plate = new THREE.Mesh(new RoundedBoxGeometry(PW, PT, PD, 4, 0.12), mat);
    plate.castShadow = plate.receiveShadow = true;
    plate.userData = { layer: i, side: s };
    mat.userData.base = mat.color.clone();
    group.add(plate);
    pickables.push(plate);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(PW, PT, PD)),
      new THREE.LineBasicMaterial({ color: side.color, transparent: true, opacity: 0.5 }));
    group.add(edge);

    const list = layer.blocks[s === 'm' ? 'moodle' : 'fig'];
    const cols = list.length <= 3 ? list.length : list.length === 4 ? 2 : 4;
    const rows = Math.ceil(list.length / cols);
    const m = 0.45, g = 0.3;
    const cw = (PW - 2 * m - g * (cols - 1)) / cols, cd = (PD - 2 * m - g * (rows - 1)) / rows;
    const h = layer.id === 'app' ? 0.62 : 0.44;
    const blocks = list.map(([label, key], k) => {
      const c = k % cols, r = Math.floor(k / cols);
      const other = key === 'm-other';
      const shade = 0.7 + 0.3 * ((k * 37) % 5) / 4;
      const bm = new THREE.MeshStandardMaterial({
        color: other ? new THREE.Color('#6b7484') : side.color.clone().multiplyScalar(shade),
        roughness: 0.42, metalness: 0.04, emissive: side.color, emissiveIntensity: 0,
      });
      bm.userData.base = bm.color.clone();
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(cw, h, cd, 3, 0.08), bm);
      mesh.position.set(-PW / 2 + m + cw / 2 + c * (cw + g), PT / 2 + h / 2, -PD / 2 + m + cd / 2 + r * (cd + g));
      mesh.castShadow = true;
      mesh.userData = { layer: i, side: s, block: label, key };
      group.add(mesh);
      pickables.push(mesh);
      const lab = css2d(div(`block-label ${s}${list.length > 4 ? ' compact' : ''}`, `<b>${label}</b>${SUB[key] && list.length <= 4 ? `<span>${SUB[key]}</span>` : ''}`), new THREE.Vector3(0, h / 2, 0), mesh);
      const b = { mesh, label: lab, key, base: mesh.position.y };
      keyMesh[key] = { mesh, side: s, layer: i };
      byKey[s][key.slice(2)] = { ...b, layer: i };
      return b;
    });
    plates[s][i] = { group, plate, edge, blocks, dim: 0 };
  });
  const head = div(`side-label ${s}`, `<b>${side.name}</b><span>${side.sub}</span>`);
  css2d(head, new THREE.Vector3(0, 1.7, 0), plates[s][0].group);
}

const pills = LAYERS.map((layer, i) => {
  const el = div('layer-pill', `<i>${String(i + 1).padStart(2, '0')}</i>${layer.name}`);
  el.addEventListener('click', () => (mode === 'flows' ? null : selectLayer(selected === i ? null : i)));
  const o = css2d(el, new THREE.Vector3(0, baseY(i), 0), scene);
  return { el, o };
});

// arc between counterpart blocks
let arc = null;
function arcBetween(ma, mb) {
  if (arc) { scene.remove(arc); arc.geometry.dispose(); arc = null; }
  if (!ma || !mb) return;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  ma.getWorldPosition(a); mb.getWorldPosition(b);
  a.y += 0.35; b.y += 0.35;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y += 2.6 + Math.abs(a.y - b.y) * 0.3;
  arc = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 64, 0.045, 8, false),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
  scene.add(arc);
}
function showArc(key) {
  if (arc) { scene.remove(arc); arc.geometry.dispose(); arc = null; }
  if (!key || !byKey.m[key] || !byKey.f[key]) return;
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  byKey.m[key].mesh.getWorldPosition(a);
  byKey.f[key].mesh.getWorldPosition(b);
  a.y += 0.35; b.y += 0.35;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y += 2.6;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  arc = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.045, 8, false),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
  scene.add(arc);
}

// flow packets
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const glow = glowTexture();
const packets = {};
for (const s of ['m', 'f']) {
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: SIDES[s].color, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.scale.set(2.2, 2.2, 1);
  grp.add(sp);
  grp.visible = false;
  scene.add(grp);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 400), 3));
  trailGeo.setDrawRange(0, 0);
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: SIDES[s].color, transparent: true, opacity: 0.9 }));
  trail.frustumCulled = false;
  scene.add(trail);
  packets[s] = { grp, trail, n: 0, target: new THREE.Vector3() };
}

// ---------- state ----------
let mode = 'layers';
let selected = null;
let flow = FLOWS[0];
let phase = -1;
let playing = null;
let hoverKey = null;
let selBlock = null;
function selectBlock(key) {
  const km = keyMesh[key];
  if (!km) return;
  if (mode !== 'layers') setMode('layers');
  selectLayer(km.layer);
  selBlock = key;
  renderPanel();
}

function layerYOffset(i) {
  if (selected === null) return 0;
  if (i < selected) return OPEN;
  if (i > selected) return -OPEN;
  return 0;
}

function selectLayer(i) {
  selected = i;
  selBlock = null;
  pills.forEach((p, k) => {
    p.el.classList.toggle('on', k === i);
    p.el.classList.toggle('dim', i !== null && k !== i);
  });
  for (const s of ['m', 'f']) plates[s].forEach((p, k) => p.blocks.forEach((b) => b.label.element.classList.toggle('dim', i !== null && k !== i)));
  if (mode === 'layers') renderPanel();
}

// ---------- interaction ----------
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
const tip = document.getElementById('tip');
let down = null;
function hit(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  return ray.intersectObjects(pickables, false)[0];
}
renderer.domElement.addEventListener('pointermove', (e) => {
  const h = hit(e);
  renderer.domElement.style.cursor = h ? 'pointer' : 'grab';
  const key = h && h.object.userData.key && LAYERS[h.object.userData.layer].id === 'app' ? h.object.userData.key.slice(2) : null;
  if (key !== hoverKey) {
    hoverKey = key;
    showArc(key);
  }
  if (h) {
    const u = h.object.userData;
    const L = LAYERS[u.layer];
    const who = u.side === 'm' ? 'Moodle' : 'Fig LMS';
    let extra = '';
    if (u.key === 'm-other') extra = 'Kapsam dışı: forum, sınav, mesajlaşma, rozet, …';
    else if (u.key === 'm-planning') extra = 'Moodle’da karşılığı yok; Timefold ile dönem planı.';
    else if (key) extra = 'Karşılığı diğer yapıda yay ile gösteriliyor.';
    if (u.key && TECH[u.key]) extra += (extra ? '<br>' : '') + '<i>Tıkla: teknoloji kartı</i>';
    tip.innerHTML = `<b>${(u.key && FULL[u.key]) || u.block || L.name}</b>${u.key && SUB[u.key] ? SUB[u.key] + '<br>' : ''}${who} · ${L.name}${extra ? '<br>' + extra : ''}`;
    tip.style.left = Math.min(e.clientX + 14, innerWidth - 340) + 'px';
    tip.style.top = e.clientY + 16 + 'px';
    tip.classList.add('show');
  } else tip.classList.remove('show');
});
renderer.domElement.addEventListener('pointerleave', () => {
  tip.classList.remove('show');
  hoverKey = null;
  showArc(null);
});
renderer.domElement.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  down = null;
  if (mode === 'flows') return;
  const h = hit(e);
  if (mode !== 'layers') setMode('layers');
  const key = h && h.object.userData.key;
  if (key && TECH[key]) selectBlock(key);
  else selectLayer(h ? h.object.userData.layer : null);
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (mode === 'layers' && selBlock) { const l = selected; selectLayer(l); return; }
    if (mode === 'flows') stopPlay();
    selectLayer(null);
    if (mode === 'flows') { phase = -1; resetPackets(); renderPanel(); }
    return;
  }
  const next = e.key === 'ArrowRight' || e.key === 'ArrowDown';
  const prev = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
  if (!next && !prev) {
    if (e.key === ' ' && mode === 'flows') { e.preventDefault(); togglePlay(); }
    return;
  }
  e.preventDefault();
  if (mode === 'flows') step(next ? 1 : -1);
  else {
    if (mode !== 'layers') setMode('layers');
    const i = selected === null ? (next ? 0 : N - 1) : (selected + (next ? 1 : -1) + N) % N;
    selectLayer(i);
  }
});

// ---------- flows ----------
function resetPackets() {
  for (const s of ['m', 'f']) {
    packets[s].grp.visible = false;
    packets[s].n = 0;
    packets[s].trail.geometry.setDrawRange(0, 0);
  }
}
function packetTarget(s, i) {
  return new THREE.Vector3(SIDES[s].x + (s === 'm' ? 1 : -1) * (PW / 2 - 0.6), baseY(i) + layerYOffset(i) + 1.0, PD / 2 - 0.4);
}
function goPhase(p) {
  phase = p;
  const ph = flow.phases[p];
  const i = LAYERS.findIndex((l) => l.id === ph.layer);
  selectLayer(i);
  for (const s of ['m', 'f']) {
    const pk = packets[s];
    if (!pk.grp.visible) {
      pk.grp.visible = true;
      pk.grp.position.copy(packetTarget(s, i)).add(new THREE.Vector3(0, 2.5, 0));
    }
  }
  renderPanel();
}
function step(d) {
  const p = Math.max(0, Math.min(flow.phases.length - 1, phase + d));
  if (p !== phase) goPhase(p);
}
function stopPlay() {
  clearInterval(playing);
  playing = null;
  const b = document.getElementById('play');
  if (b) b.textContent = 'Oynat';
}
function togglePlay() {
  if (playing) return stopPlay();
  if (phase >= flow.phases.length - 1) { phase = -1; resetPackets(); }
  step(1);
  playing = setInterval(() => (phase >= flow.phases.length - 1 ? stopPlay() : step(1)), 2600);
  const b = document.getElementById('play');
  if (b) b.textContent = 'Durdur';
}

// ---------- panel ----------
const head = document.getElementById('panel-head');
const body = document.getElementById('panel-body');
const fmt = (n) => n.toLocaleString('tr-TR');

function setMode(m) {
  stopPlay();
  mode = m;
  head.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  if (m === 'flows') { phase = -1; resetPackets(); selectLayer(null); }
  else { resetPackets(); if (m === 'summary') selectLayer(null); }
  renderPanel();
}
head.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

function bars(metric) {
  const max = Math.max(metric.moodle, metric.fig);
  const w = (v) => Math.max(2, (100 * v) / max).toFixed(1);
  return `<div class="bar m"><span class="tag m">Moodle</span><div class="track"><div class="fill" style="width:${w(metric.moodle)}%"></div></div><b>${fmt(metric.moodle)} ${metric.unit}</b></div>
    <div class="bar f"><span class="tag f">Fig</span><div class="track"><div class="fill" style="width:${w(metric.fig)}%"></div></div><b>${fmt(metric.fig)} ${metric.unit}</b></div>`;
}
function metricHtml(metric) {
  if (!metric) return '';
  const inner = metric.rows
    ? `<table class="mtable"><tr><th></th><th>Moodle</th><th>Fig LMS</th></tr>${metric.rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table>`
    : bars(metric);
  return `<div class="metric"><h4>${metric.label}</h4>${inner}${metric.note ? `<div class="note">${metric.note}</div>` : ''}</div>`;
}

function renderBlock() {
  const T = TECH[selBlock];
  const km = keyMesh[selBlock];
  const L = LAYERS[km.layer];
  const s = km.side;
  const fld = (label, text, cls = '') => (text && text !== '—' ? `<div class="fld ${cls}"><em>${label}</em><div>${text}</div></div>` : '');
  const body1 = s === 'm'
    ? fld('Nedir', T.what) + fld('Ne işe yarıyor', T.role) + fld('Sorun', T.issue, 'issue')
    : fld('Nedir', T.what) + fld('Neden kullandık', T.why, 'why') + fld('Sisteme katkısı', T.gain, 'gain') + fld('Bedeli', T.cost, 'cost');
  const P = T.pair && TECH[T.pair];
  const ps = T.pair && keyMesh[T.pair] ? keyMesh[T.pair].side : null;
  const pair = P
    ? `<button class="pairbtn ${ps}" data-k="${T.pair}"><span class="tag ${ps}">${ps === 'm' ? 'Moodle 5.3.1' : 'Fig LMS'}</span><b>${P.name}</b><span class="t">${P.what.split('. ')[0]}.</span><i aria-hidden="true">→</i></button>`
    : `<p class="hint">${s === 'f' ? 'Moodle’da doğrudan karşılığı yok.' : 'Fig LMS’te doğrudan karşılığı yok.'}</p>`;
  const others = (side) => L.blocks[side === 'm' ? 'moodle' : 'fig'].filter(([, k]) => TECH[k])
    .map(([n, k]) => `<button class="chipbtn ${side} ${k === selBlock ? 'on' : ''}" data-k="${k}">${n}</button>`).join('');
  body.innerHTML = `<div class="lhead"><div class="crumb"><button class="btn" id="back">← ${L.name}</button><span class="hint">teknoloji kartı</span></div>
      <h2>${T.name}</h2><p><span class="tag ${s}">${s === 'm' ? 'Moodle 5.3.1' : 'Fig LMS'}</span></p></div>
    <div class="tcard ${s}">${body1}${T.src ? `<div class="src">${T.src}</div>` : ''}</div>
    <h4 class="sect">Öteki sistemdeki karşılığı</h4>${pair}
    <h4 class="sect">Bu katmandaki diğer teknolojiler</h4>
    <div class="chiprow"><span class="tag m">Moodle</span>${others('m')}</div>
    <div class="chiprow"><span class="tag f">Fig</span>${others('f')}</div>`;
  body.querySelector('#back').addEventListener('click', () => selectLayer(km.layer));
  body.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => selectBlock(b.dataset.k)));
  body.scrollTop = 0;
}

function renderPanel() {
  if (mode === 'summary') return renderSummary();
  if (mode === 'flows') return renderFlows();
  if (selBlock && selected !== null) return renderBlock();
  if (selected === null) {
    body.innerHTML = `<p class="hint" style="margin:0 0 12px">${SUMMARY.scope}</p><div class="list">${LAYERS.map((l, i) => `
      <button class="row" data-i="${i}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span><b>${l.name}</b><span>${l.q}</span></span></button>`).join('')}</div>
      <p class="hint" style="margin-top:14px">Bir katmana ya da bloğa tıklayın. <span class="kbd">↑</span> <span class="kbd">↓</span> katmanlar arasında gezinir, <span class="kbd">Esc</span> geri döner.</p>`;
    body.querySelectorAll('.row').forEach((r) => r.addEventListener('click', () => selectLayer(+r.dataset.i)));
    return;
  }
  const L = LAYERS[selected];
  const col = (s) => {
    const d = L[s === 'm' ? 'moodle' : 'fig'];
    return `<div class="col ${s}">
      <h3><span class="tag ${s}">${s === 'm' ? 'Moodle 5.3.1' : 'Fig LMS'}</span></h3>
      <div class="chips">${d.tech.map((t) => `<span class="chip">${t}</span>`).join('')}</div>
      <div class="fld"><em>Nasıl çalışır</em><div>${d.how}</div></div>
      ${d.issue ? `<div class="fld issue"><em>Sorun</em><div>${d.issue}</div></div>` : ''}
      ${d.why ? `<div class="fld why"><em>Neden bu seçim</em><div>${d.why}</div></div>` : ''}
      ${d.cost ? `<div class="fld cost"><em>Bedeli</em><div>${d.cost}</div></div>` : ''}
      <div class="src">${d.src}</div></div>`;
  };
  body.innerHTML = `<div class="lhead"><div class="crumb"><button class="btn" id="back">← Tüm katmanlar</button><span class="hint">${selected + 1} / ${N}</span></div>
      <h2>${L.name}</h2><p>${L.q}</p></div>
    <div class="techpick"><h4>Teknolojiler <span class="hint">· birine tıklayın</span></h4>
      <div class="chiprow"><span class="tag m">Moodle</span>${L.blocks.moodle.filter(([, k]) => TECH[k]).map(([n, k]) => `<button class="chipbtn m" data-k="${k}">${n}</button>`).join('')}</div>
      <div class="chiprow"><span class="tag f">Fig</span>${L.blocks.fig.filter(([, k]) => TECH[k]).map(([n, k]) => `<button class="chipbtn f" data-k="${k}">${n}</button>`).join('')}</div></div>
    ${L.fixes ? `<div class="fixes"><h4>Eskide sorun neydi, yenide nasıl çözdük</h4>${L.fixes.map(([p, f, src, st]) => `
      <div class="fix ${st === 'open' ? 'open' : ''}"><div class="fp"><em>Moodle 5.3.1</em>${p}</div><div class="arrow" aria-hidden="true">→</div>
      <div class="ff"><em>${st === 'open' ? 'Fig · açık konu' : 'Fig LMS'}</em>${f}<small>${src}</small></div></div>`).join('')}</div>` : ''}
    <h4 class="sect">Teknoloji ayrıntısı</h4>
    <div class="cmp">${col('m')}${col('f')}</div>${metricHtml(L.metric)}`;
  body.querySelector('#back').addEventListener('click', () => selectLayer(null));
  body.querySelectorAll('.techpick [data-k]').forEach((b) => b.addEventListener('click', () => selectBlock(b.dataset.k)));
  body.scrollTop = 0;
}

function renderFlows() {
  const r = flow.result;
  const res = r ? `<div class="metric"><h4>Ölçülen sonuç (tek örnek, ısınmış ikinci çalıştırma)</h4>
      <table class="mtable"><tr><th></th><th>Moodle</th><th>Fig LMS</th></tr>
      <tr><td>HTTP request</td><td>${r.moodle.req}</td><td>${r.fig.req}</td></tr>
      <tr><td>Response body</td><td>${fmt(r.moodle.bytes)} B</td><td>${fmt(r.fig.bytes)} B</td></tr>
      <tr><td>Sunucu süresi (toplam)</td><td>${fmt(r.moodle.ms)} ms</td><td>${fmt(r.fig.ms)} ms</td></tr>
      <tr><td>SQL statement</td><td>${r.moodle.sql}</td><td>${r.fig.sql}</td></tr></table>
      <div class="note">trace.py, 2026-12-14, aynı makine. Sunucu süresi request başına ölçülüp toplandı; paralel çağrılar çakışabilir. Yük altındaki ölçüm Özet sekmesinde.</div></div>`
    : `<div class="metric"><h4>Bu akış ölçülmedi</h4><div class="note">Adımlar koddan okundu (SubmissionService, ContentStore; Moodle mod/assign). Ödev ekranının okunması ölçüldü: Moodle 100 SQL, Fig 111 SQL.</div></div>`;
  body.innerHTML = `<div class="flowtabs">${FLOWS.map((f) => `<button class="btn" data-f="${f.id}" aria-pressed="${f === flow}">${f.name}</button>`).join('')}</div>
    <div class="controls"><button class="btn" id="prev">◀</button><button class="btn" id="play">${playing ? 'Durdur' : 'Oynat'}</button><button class="btn" id="next">▶</button>
      <span class="badge ${flow.measured ? 'ok' : 'code'}">${flow.measured ? 'ölçüldü' : 'koddan'}</span><span class="hint">Adım ${Math.max(phase + 1, 0)} / ${flow.phases.length}</span></div>
    <div class="phases">${flow.phases.map((p, k) => {
      const L = LAYERS.find((l) => l.id === p.layer);
      return `<div class="phase ${k === phase ? 'on' : k < phase ? 'past' : ''}" data-k="${k}"><div class="ph"><i>${k + 1}</i>${L.name}</div>
        <div class="two"><div class="pm">${p.moodle}</div><div class="pf">${p.fig}</div></div></div>`;
    }).join('')}</div>${res}`;
  body.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
    stopPlay();
    flow = FLOWS.find((f) => f.id === b.dataset.f);
    phase = -1;
    resetPackets();
    selectLayer(null);
    renderPanel();
  }));
  body.querySelector('#prev').addEventListener('click', () => step(-1));
  body.querySelector('#next').addEventListener('click', () => step(1));
  body.querySelector('#play').addEventListener('click', togglePlay);
  body.querySelectorAll('.phase').forEach((el) => el.addEventListener('click', () => goPhase(+el.dataset.k)));
  const on = body.querySelector('.phase.on');
  if (on) on.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
}

function renderSummary() {
  body.innerHTML = `<div class="prose"><h2 style="font-size:24px;margin-bottom:8px">${SUMMARY.title}</h2><p>${SUMMARY.scope}</p></div>
    <div class="facts">${SUMMARY.facts.map(([n, t]) => `<div class="fact"><b>${n}</b><span>${t}</span></div>`).join('')}</div>
    <div class="metric"><h4>Yük altında</h4><div>${SUMMARY.perf}</div><div class="note">docs/kpi/performance/side-by-side-2026-12-08 · tek çalıştırma, aynı makine</div></div>
    <div class="metric"><h4>Bu sayfadaki sayıların kaynağı</h4><div class="note" style="font-size:13.5px;color:#c9d1dc">
      Sürümler ve yapılandırma: repodaki dosyalar (yolları her kartta).<br>
      Tablo, yetki ve hash türü: iki veritabanına doğrudan sorgu (2026-12-14).<br>
      Request, response body, sunucu süresi ve SQL sayısı: iki sistemde aynı ekranlar için request trace; PostgreSQL log_statement = all ile, ısınmış ikinci çalıştırma, tek örnek.<br>
      Kalite ve güvenlik: docs/kpi/maintainability.md, docs/kpi/security.md.</div></div>
    <div class="metric"><h4>Kullanım</h4><div class="note" style="font-size:13.5px;color:#c9d1dc">
      Sürükle: döndür · Tekerlek: yakınlaştır · Katmana tıkla: karşılaştır · Uygulama katmanında bloğun üstüne gel: karşılığı bağlanır.<br>
      <span class="kbd">↑</span> <span class="kbd">↓</span> katman / adım · <span class="kbd">Boşluk</span> akışı oynat · <span class="kbd">Esc</span> geri</div></div>`;
}

// ---------- loop ----------
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  labels.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // fit both stacks: 12 units either side of the centre, 8 above and below
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(8.4 / t, 12.6 / (t * camera.aspect));
  const off = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(off.lengthSq() ? off : VIEW_DIR, dist);
  controls.maxDistance = dist * 1.8;
}
new ResizeObserver(resize).observe(stage);
resize();

const tmp = new THREE.Vector3();
const DARK = new THREE.Color('#161b23');
let last = performance.now(), k = 1;
function frame(now = performance.now()) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  k = reduce ? 1 : 1 - Math.exp(-dt * 9);
  // open the stack around the selected layer, dim the rest
  for (const s of ['m', 'f']) {
    plates[s].forEach((p, i) => {
      const want = baseY(i) + layerYOffset(i);
      p.group.position.y += (want - p.group.position.y) * k;
      p.dim += ((selected !== null && i !== selected ? 1 : 0) - p.dim) * k;
      const dim = p.dim;
      p.plate.material.color.copy(p.plate.material.userData.base).lerp(DARK, dim * 0.75);
      p.plate.material.emissiveIntensity += ((i === selected ? 0.22 : 0.05 * (1 - dim)) - p.plate.material.emissiveIntensity) * k;
      p.edge.material.opacity = 0.5 - 0.38 * dim + (i === selected ? 0.45 : 0);
      p.blocks.forEach((b) => {
        const lit = (hoverKey && b.key.slice(2) === hoverKey) || (selBlock && (b.key === selBlock || b.key === (TECH[selBlock] || {}).pair));
        b.mesh.material.color.copy(b.mesh.material.userData.base).lerp(DARK, dim * 0.82);
        b.mesh.material.emissiveIntensity += ((lit ? 0.55 : 0) - b.mesh.material.emissiveIntensity) * k;
        const lift = lit ? 0.25 : 0;
        b.mesh.position.y += (b.base + lift - b.mesh.position.y) * k;
      });
    });
  }
  pills.forEach((p, i) => p.o.position.y += (baseY(i) + layerYOffset(i) - p.o.position.y) * k);
  if (hoverKey) showArc(hoverKey);
  else if (selBlock && TECH[selBlock].pair && keyMesh[TECH[selBlock].pair]) arcBetween(keyMesh[selBlock].mesh, keyMesh[TECH[selBlock].pair].mesh);
  else if (arc) arcBetween(null, null);

  // camera follows the selected layer
  const ty = selected === null ? 5.2 : 5.2 + (baseY(selected) + 0.3 - 5.2) * 0.15;
  const dy = (ty - controls.target.y) * (reduce ? 1 : 1 - Math.exp(-dt * 4));
  controls.target.y += dy;
  camera.position.y += dy;

  // packets
  if (mode === 'flows' && phase >= 0) {
    const i = LAYERS.findIndex((l) => l.id === flow.phases[phase].layer);
    for (const s of ['m', 'f']) {
      const pk = packets[s];
      tmp.copy(packetTarget(s, i));
      pk.grp.position.lerp(tmp, reduce ? 1 : 1 - Math.exp(-dt * 5));
      const pos = pk.trail.geometry.attributes.position;
      const last = pk.n ? tmp.set(pos.getX(pk.n - 1), pos.getY(pk.n - 1), pos.getZ(pk.n - 1)).distanceTo(pk.grp.position) : 1;
      if (pk.n < 400 && last > 0.04) {
        pos.setXYZ(pk.n++, pk.grp.position.x, pk.grp.position.y, pk.grp.position.z);
        pos.needsUpdate = true;
        pk.trail.geometry.setDrawRange(0, pk.n);
      }
    }
  }
  controls.update();
  renderer.render(scene, camera);
  labels.render(scene, camera);
  requestAnimationFrame(frame);
}
renderPanel();
frame();

window.__arch = { selectBlock, selectLayer, layerIndex: (id) => LAYERS.findIndex((l) => l.id === id) };
