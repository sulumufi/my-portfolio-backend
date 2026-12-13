import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// ?still → no intro / frozen train (used for screenshots)
const STILL = new URLSearchParams(location.search).has('still');
const CHAT_W = 408; // chat panel width + margin, used to re-centre the scene

// ---------------------------------------------------------------- data
// Map coordinates come straight from the 2D mockup (metro-mockup.svg).
const S = 38;
const W = (x, y, h = 0) => new THREE.Vector3((x - 760) / S, h, (y - 880) / S);
const TRACK_H = 0.35;
const AI_H = 1.9;

const LINES = {
  instinct: { color: '#1FA463', name: 'Instinct Line', pts: [[240, 700], [240, 600], [300, 540], [1220, 540]] },
  syscloud: { color: '#2F6FED', name: 'SysCloud Line', pts: [[300, 1080], [1250, 1080], [1310, 1020], [1310, 860], [1250, 800], [300, 800], [240, 740], [240, 700]] },
  ai:       { color: '#8B5CF6', name: 'AI Express', pts: [[1150, 800, TRACK_H], [1030, 680, AI_H], [660, 680, AI_H], [520, 540, TRACK_H]] },
  campus:   { color: '#F28C28', name: 'Campus Line', pts: [[100, 1220], [160, 1220], [300, 1080]] },
};

const SC_SE = 'SysCloud · Software Engineer';
const SC_SR = 'SysCloud · Senior Software Engineer';
const ID = 'Instinct Digital · Senior Backend Engineer';

const STATIONS = [
  // campus
  { id: 'mysore', x: 100, y: 1220, line: 'campus', side: 'down', h: 1.4, name: 'Mysore', sub: 'BCA · 2016–19', co: 'University of Mysore', big: '8.0', ml: 'CGPA · Bachelor of Computer Applications', desc: 'Where the journey started.', stack: ['BCA'] },
  { id: 'pondy', x: 230, y: 1150, line: 'campus', side: 'right', h: 1.9, name: 'Pondicherry', sub: 'MCA · 2019–21', co: 'Pondicherry Central University', big: '9.2', ml: 'CGPA · Master of Computer Applications', desc: 'Postgraduate studies before boarding the SysCloud Line.', stack: ['MCA'] },
  { id: 'start', x: 300, y: 1080, line: 'syscloud', inter: true, name: 'Career Start', sub: 'Sep 2021' },

  // SysCloud SE
  { id: 'onboard', x: 410, y: 1080, line: 'syscloud', side: 'down', h: 4.2, name: 'Onboarding Pipeline', sub: '2,500+ tenants', co: SC_SE, big: '2,500+', ml: 'tenants onboarded', desc: 'Owned customer onboarding end to end, from userId creation through database provisioning.', stack: ['AWS Lambda', 'PostgreSQL'] },
  { id: 'msync', x: 530, y: 1080, line: 'syscloud', side: 'up', h: 3.8, name: 'Metrics Sync', sub: '2M rows/day', co: SC_SE, big: '2M', ml: 'rows synced per day', desc: 'Scalable ECS service syncing metrics from tenant DBs to the master DB via SQS and triggers.', stack: ['ECS', 'SQS', 'PostgreSQL'] },
  { id: 'multicloud', x: 650, y: 1080, line: 'syscloud', side: 'down', h: 3.0, name: 'Multicloud Restore', sub: '−70% duplication', co: SC_SE, big: '−70%', ml: 'code duplication', desc: 'Unified multicloud restore and export logic through config tables.', stack: ['PostgreSQL', 'Config-driven'] },
  { id: 'deletion', x: 770, y: 1080, line: 'syscloud', side: 'up', h: 2.6, name: 'Business Deletion', sub: '20+ resources · <10 min', co: SC_SE, big: '<10 min', ml: 'full tenant teardown', desc: 'Workflow that tears down 20+ AWS resources per tenant and purges metadata.', stack: ['AWS', 'Lambda'] },
  { id: 'partner', x: 890, y: 1080, line: 'syscloud', side: 'down', h: 2.2, name: 'Partner Portal', sub: '5-min onboarding', co: SC_SE, big: '5 min', ml: 'for partners to onboard a customer', desc: 'Designed the MSP Partner Portal schema and Lambda backend.', stack: ['Lambda', 'PostgreSQL'] },
  { id: 'drift', x: 1010, y: 1080, line: 'syscloud', side: 'up', h: 3.0, name: 'Schema Drift Guard', sub: '20+ incidents/yr', co: SC_SE, big: '20+', ml: 'production incidents prevented / yr', desc: 'AWS CodePipeline + Liquibase diff that flags schema drift before it ships.', stack: ['Liquibase', 'CodePipeline'] },
  { id: 'trial', x: 1130, y: 1080, line: 'syscloud', side: 'down', h: 2.0, name: 'Trial Expiry', sub: '−25% unpaid usage', co: SC_SE, big: '−25%', ml: 'unpaid usage', desc: 'Trial-expiry notifications (SES) and an automated soft-delete Lambda.', stack: ['SES', 'Lambda'] },
  { id: 'promoted', x: 1310, y: 940, line: 'syscloud', inter: true, name: 'Promoted', sub: 'Senior · May 2025' },

  // SysCloud Senior
  { id: 'role', x: 1150, y: 800, line: 'syscloud', also: ['ai'], side: 'down', h: 2.8, name: 'Role Mgmt', sub: 'Postgres RLS · AI agents', co: SC_SR, big: 'RLS', ml: 'secure, large-scale authorization', desc: 'Owned enterprise role management: AI agents plus Postgres RLS to redesign functions and materialized views.', stack: ['PostgreSQL RLS', 'AI agents'] },
  { id: 'ransom', x: 1010, y: 800, line: 'syscloud', side: 'up', h: 3.0, name: 'Ransomware Recovery', sub: 'snapshot restore', co: SC_SR, big: 'Restore', ml: 'from archived snapshots', desc: 'Ransomware recovery system enabling safe file restoration for customers.', stack: ['PostgreSQL', 'S3'] },
  { id: 'cred', x: 870, y: 800, line: 'syscloud', side: 'down', h: 3.6, name: 'Credential Rotation', sub: '2,500+ schemas · 100%', co: SC_SR, big: '100%', ml: 'compliance across 2,500+ schemas', desc: 'Dynamic database credential rotation framework for every customer schema.', stack: ['PostgreSQL', 'AWS'] },
  { id: 's3', x: 730, y: 800, line: 'syscloud', side: 'up', h: 3.4, name: 'S3 Lifecycle Engine', sub: '−40% storage cost', co: SC_SR, big: '−40%', ml: 'storage cost', desc: 'Lambda engine that auto-moves objects to S3 Deep Archive.', stack: ['S3', 'Lambda'] },
  { id: 'cloudcfg', x: 590, y: 800, line: 'syscloud', side: 'down', h: 2.4, name: 'Cloud Config Model', sub: 'new clouds, zero code', co: SC_SR, big: '0', ml: 'code changes to add a new cloud', desc: 'Converted cloud-specific action flows into a config model with unlimited cloud support.', stack: ['Config-driven', 'PostgreSQL'] },
  { id: 'transfer', x: 240, y: 700, line: 'instinct', inter: true, name: 'Transfer', sub: 'Feb 2026' },

  // AI Express (elevated)
  { id: 'aiagents', x: 845, y: 680, line: 'ai', elevated: true, name: 'AI Agents', sub: 'since 2025', co: 'AI Express', big: '2', ml: 'AI systems shipped', desc: 'From AI agents for role management to an MCP framework that writes ETL mappings.', stack: ['AI agents', 'MCP'] },

  // Instinct Digital
  { id: 'scaffold', x: 380, y: 540, line: 'instinct', side: 'up', h: 2.2, name: 'ETL Scaffolding', sub: 'one-command onboarding', co: ID, big: '1', ml: 'command to scaffold a client', desc: 'Generates S3 adapters, Temporal workflow orchestration and validation configs.', stack: ['Bash', 'TypeScript', 'Temporal'] },
  { id: 'mcp', x: 520, y: 540, line: 'instinct', also: ['ai'], side: 'up', h: 3.2, name: 'MCP ETL Framework ✦', sub: 'AI mapping + validation', co: ID, big: 'AI', ml: 'generated ETL mappings', desc: 'AI-powered MCP framework that generates, merges and validates ETL mappings for faster provider onboarding.', stack: ['MCP', 'AI agents', 'TypeScript'] },
  { id: 'monitor', x: 660, y: 540, line: 'instinct', side: 'down', h: 2.4, name: 'ETL Monitoring', sub: 'DynamoDB · SQS · SNS', co: ID, big: 'Live', ml: 'batch & step-level visibility', desc: 'Failure detection, crash recovery and automated reports for every ETL batch.', stack: ['DynamoDB', 'Lambda', 'SQS', 'SNS'] },
  { id: 'svc', x: 800, y: 540, line: 'instinct', side: 'up', h: 2.6, name: 'Service Metrics', sub: 'Glue · Parquet · QuickSight', co: ID, big: 'Parquet', ml: 'partitioned analytics datasets', desc: 'Cross-client pipeline turning upload events into QuickSight analytics.', stack: ['EventBridge', 'Glue', 'PySpark'] },
  { id: 'dws', x: 940, y: 540, line: 'instinct', side: 'down', h: 2.8, name: 'Morningstar DWS API', sub: '16 operations', co: ID, big: '16', ml: 'versioned API operations', desc: 'Async jobs, batching, concurrency control, retries and result aggregation, with legacy compatibility.', stack: ['TypeScript', 'Node.js'] },
  { id: 'fe', x: 1080, y: 540, line: 'instinct', side: 'down', h: 4.6, name: 'FE Price Ingestion', sub: '−77% ingestion time', co: ID, big: '−77%', ml: 'ingestion time', desc: 'Parallel Temporal workflows and API batching for Financial Express prices.', stack: ['Temporal', 'TypeScript', 'AWS'] },
  { id: 'payload', x: 1220, y: 540, line: 'instinct', side: 'up', h: 2.4, here: true, name: 'Payload Partitioning', sub: 'less memory, no timeouts', co: ID, big: '↓ mem', ml: 'and fewer timeouts', desc: 'Backward-compatible partitioning with record-aware batching and dependency-preserving fund grouping.', stack: ['TypeScript', 'ETL'] },
];
const byId = Object.fromEntries(STATIONS.map((s) => [s.id, s]));
const onLine = (s, line) => s.line === line || (s.also || []).includes(line);

// ---------------------------------------------------------------- renderer / scene
const host = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = 'fixed';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
host.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#EEE9DE', 70, 120);

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 300);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.44;
controls.minDistance = 12;
controls.maxDistance = 80;

scene.add(new THREE.HemisphereLight('#FFFFFF', '#D9D2C2', 1.6));
const sun = new THREE.DirectionalLight('#FFF6E8', 2.2);
sun.position.set(-18, 34, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 1, far: 90 });
sun.shadow.bias = -0.0005;
scene.add(sun);

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });

// ---------------------------------------------------------------- the board (diorama base)
const BOARD_W = 38, BOARD_D = 26;
const board = new THREE.Mesh(new THREE.BoxGeometry(BOARD_W, 0.9, BOARD_D), mat('#F6F3EC'));
board.position.set(-0.6, -0.45, 0.4);
board.receiveShadow = true;
scene.add(board);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.12 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.9;
floor.receiveShadow = true;
scene.add(floor);

// street grid on the board
{
  const pts = [];
  const x0 = board.position.x - BOARD_W / 2, z0 = board.position.z - BOARD_D / 2;
  for (let x = 1; x < BOARD_W; x += 1.05) pts.push(x0 + x, 0.005, z0, x0 + x, 0.005, z0 + BOARD_D);
  for (let z = 1; z < BOARD_D; z += 1.05) pts.push(x0, 0.005, z0 + z, x0 + BOARD_W, 0.005, z0 + z);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#E7E1D4' })));
}

// lake + park + trees
function blob(x, y, rx, rz, color) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat(color, { roughness: 0.4 }));
  m.rotation.x = -Math.PI / 2;
  m.scale.set(rx, rz, 1);
  m.position.copy(W(x, y, 0.02));
  m.receiveShadow = true;
  scene.add(m);
}
blob(420, 940, 2.5, 1.15, '#CFE0EA');
blob(930, 940, 2.3, 1.3, '#DCE8D2');
const treeMat = mat('#86BE83'), trunkMat = mat('#B59A7A');
function tree(x, y, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3), trunkMat);
  trunk.position.y = 0.15;
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 7), treeMat);
  top.position.y = 0.65;
  [trunk, top].forEach((m) => { m.castShadow = true; g.add(m); });
  g.position.copy(W(x, y));
  g.scale.setScalar(s);
  scene.add(g);
}
[[880, 925], [915, 960], [960, 920], [985, 955], [940, 900, 0.8], [150, 950], [185, 990, 0.8], [130, 1020, 0.9],
 [1380, 700], [1400, 760, 0.8], [700, 950, 0.8], [740, 925, 0.7], [1180, 940, 0.8], [1210, 980, 0.7], [350, 640, 0.8], [420, 660, 0.7]]
  .forEach(([x, y, s]) => tree(x, y, s));

// ---------------------------------------------------------------- lines
const lineMeshes = {};
const linePaths = {};
for (const [id, L] of Object.entries(LINES)) {
  const path = new THREE.CurvePath();
  const v = L.pts.map(([x, y, h]) => W(x, y, h ?? TRACK_H));
  for (let i = 0; i < v.length - 1; i++) path.add(new THREE.LineCurve3(v[i], v[i + 1]));
  linePaths[id] = path;
  const material = mat(L.color, { roughness: 0.45, transparent: true });
  const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 400, 0.17, 12, false), material);
  tube.castShadow = true;
  const group = new THREE.Group();
  group.add(tube);
  // rounded caps at the ends
  for (const p of [v[0], v[v.length - 1]]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), material);
    cap.position.copy(p);
    group.add(cap);
  }
  // pillars under the elevated AI Express
  if (id === 'ai') {
    const len = path.getLength();
    for (let d = 0.6; d < len; d += 1.3) {
      const p = path.getPointAt(d / len);
      if (p.y < 0.7) continue;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, p.y), mat('#D8D0F5', { transparent: true }));
      pillar.position.set(p.x, p.y / 2, p.z);
      pillar.castShadow = true;
      group.add(pillar);
    }
  }
  scene.add(group);
  lineMeshes[id] = group;
}

// ---------------------------------------------------------------- stations & buildings
const pickables = [];
const stationObjs = {};
const OFF = 1.15;
const offset = { up: [0, -OFF], down: [0, OFF], left: [-OFF, 0], right: [OFF, 0] };

for (const s of STATIONS) {
  const L = LINES[s.line];
  const g = new THREE.Group();
  const base = W(s.x, s.y);
  const trackY = s.elevated ? AI_H : TRACK_H;
  let labelPos, labelClass = 'label';

  if (s.inter) {
    // interchange pavilion: white drum with a black ring
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.75, 32), mat('#FFFFFF'));
    drum.position.copy(base).setY(0.375);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 12, 40), mat('#1B1B1F'));
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(base).setY(0.76);
    [drum, ring].forEach((m) => { m.castShadow = true; g.add(m); });
    labelPos = base.clone().setY(1.25);
    labelClass += ' inter';
  } else {
    // station disc on the track
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 24), mat('#FFFFFF'));
    disc.position.copy(base).setY(trackY + 0.16);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 10, 28), mat(L.color));
    rim.rotation.x = Math.PI / 2;
    rim.position.copy(disc.position).setY(trackY + 0.22);
    g.add(disc, rim);
    labelPos = base.clone().setY(trackY + 0.9);

    if (s.h) {
      // building beside the track: height = impact
      const [ox, oz] = offset[s.side];
      const b = new THREE.Group();
      b.position.set(base.x + ox, 0, base.z + oz);
      const bodyMat = mat('#FFFDF7', { transparent: true });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, s.h, 1.05), bodyMat);
      body.position.y = s.h / 2;
      body.castShadow = body.receiveShadow = true;
      b.add(body);
      for (let y = 0.55; y < s.h - 0.3; y += 0.5) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.07, 1.08), mat('#E4DED1', { transparent: true }));
        band.position.y = y;
        b.add(band);
      }
      const roofMat = mat(L.color, { transparent: true, emissive: L.color, emissiveIntensity: 0 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.18, 1.14), roofMat);
      roof.position.y = s.h + 0.09;
      roof.castShadow = true;
      b.add(roof);
      // walkway to the track
      const walk = new THREE.Mesh(new THREE.BoxGeometry(ox ? OFF : 0.28, 0.06, oz ? OFF : 0.28), mat('#E9E3D6'));
      walk.position.set(-ox / 2, 0.03, -oz / 2);
      b.add(walk);
      body.userData.station = s.id;
      roof.userData.station = s.id;
      pickables.push(body, roof);
      g.add(b);
      s._roof = roof;
      labelPos = new THREE.Vector3(base.x + ox, s.h + 0.45, base.z + oz);
    }
  }

  // HTML label
  const el = document.createElement('div');
  el.className = labelClass + (s.here ? ' here' : '');
  el.innerHTML = `<b>${s.name}</b><span>${s.sub}</span>`;
  if (!s.inter) el.addEventListener('click', () => select(s.id, true));
  const label = new CSS2DObject(el);
  label.position.copy(labelPos);
  label.center.set(0.5, 1);
  g.add(label);

  scene.add(g);
  stationObjs[s.id] = { group: g, el };
}

// "you are here" pulse + selection ring
const pulse = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 40), new THREE.MeshBasicMaterial({ color: '#1FA463', transparent: true, side: THREE.DoubleSide }));
pulse.rotation.x = -Math.PI / 2;
pulse.position.copy(W(1220, 540, 0.03));
scene.add(pulse);

const selRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.1, 48), new THREE.MeshBasicMaterial({ color: '#1B1B1F', transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
selRing.rotation.x = -Math.PI / 2;
selRing.visible = false;
scene.add(selRing);

// ---------------------------------------------------------------- train on the Instinct Line
const train = new THREE.Group();
for (let i = 0; i < 2; i++) {
  const car = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.46), mat('#FFFFFF'));
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.08, 0.48), mat('#1FA463'));
  stripe.position.y = -0.04;
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.47), mat('#2A2F36'));
  win.position.y = 0.1;
  [body, stripe, win].forEach((m) => { m.castShadow = true; car.add(m); });
  car.position.x = -i * 1.05;
  train.add(car);
}
scene.add(train);
const trainPath = linePaths.instinct;
let trainT = 0.62;

// ---------------------------------------------------------------- focus / selection
let focusLine = null;
function setFocus(line) {
  focusLine = line;
  for (const [id, g] of Object.entries(lineMeshes)) {
    const on = !line || id === line;
    g.traverse((o) => { if (o.material) o.material.opacity = on ? 1 : 0.18; });
  }
  for (const s of STATIONS) {
    const on = !line || onLine(s, line);
    stationObjs[s.id].el.classList.toggle('dim', !on);
    stationObjs[s.id].group.traverse((o) => {
      if (o.material && o.material.transparent && !o.isCSS2DObject) o.material.opacity = on ? 1 : 0.28;
    });
    if (s._roof) s._roof.material.emissiveIntensity = line && on ? 0.35 : 0;
  }
  document.querySelectorAll('.legend button').forEach((b) => b.classList.toggle('active', b.dataset.line === (line || 'all')));
}

const ticket = document.getElementById('ticket');
let selected = null;
function select(id, fly = false) {
  if (selected) stationObjs[selected].el.classList.remove('sel');
  selected = id;
  if (!id) { ticket.classList.add('hidden'); selRing.visible = false; return; }
  const s = byId[id];
  stationObjs[id].el.classList.add('sel');
  const L = LINES[s.line];
  const stop = STATIONS.filter((x) => x.line === s.line && !x.inter).indexOf(s) + 1;
  const tint = L.color + '1A';
  ticket.innerHTML = `
    <div class="band" style="background:${L.color}"><span>${L.name.toUpperCase()} · STOP ${String(stop).padStart(2, '0')}</span><span>ADMIT ONE</span></div>
    <div class="bd">
      <h3>${s.name}</h3>
      <div class="co">${s.co}</div>
      <div class="metric"><div class="big" style="color:${L.color}">${s.big}</div><div class="ml">${s.ml}</div></div>
      <div class="desc">${s.desc}</div>
      <div class="perf"></div>
      <div class="stack">${s.stack.map((t) => `<span class="chip" style="background:${tint};color:${L.color}">${t}</span>`).join('')}</div>
    </div>`;
  ticket.classList.remove('hidden');
  const [ox, oz] = s.side ? offset[s.side] : [0, 0];
  const p = W(s.x, s.y);
  selRing.position.set(p.x + ox, 0.03, p.z + oz);
  selRing.visible = true;
  if (fly) flyTo(new THREE.Vector3(p.x + ox, 1.5, p.z + oz), 22);
}

// ---------------------------------------------------------------- camera
const OVERVIEW = { target: new THREE.Vector3(-2.2, 0, -3.2), pos: new THREE.Vector3(4.8, 37, 32) };
let fly = null;
function flyTo(target, dist = 26, dir = new THREE.Vector3(0.22, 0.95, 0.85)) {
  const pos = target.clone().add(dir.clone().normalize().multiplyScalar(dist));
  fly = { t: 0, dur: 1.6, fromT: controls.target.clone(), fromP: camera.position.clone(), toT: target, toP: pos };
  if (STILL) { controls.target.copy(target); camera.position.copy(pos); fly = null; }
}
function lineCenter(line) {
  const box = new THREE.Box3();
  for (const s of STATIONS) if (onLine(s, line)) box.expandByPoint(W(s.x, s.y));
  // aim a little north-west so the focused line sits clear of the hero text
  return box.getCenter(new THREE.Vector3()).add(new THREE.Vector3(-1.5, 0, -2.5));
}

if (STILL) {
  controls.target.copy(OVERVIEW.target);
  camera.position.copy(OVERVIEW.pos);
} else {
  // intro: start top-down (looks like the 2D map), then tilt into the city
  controls.target.copy(OVERVIEW.target);
  camera.position.set(OVERVIEW.target.x, 52, OVERVIEW.target.z + 0.01);
  fly = { t: -0.4, dur: 2.6, fromT: OVERVIEW.target.clone(), fromP: camera.position.clone(), toT: OVERVIEW.target.clone(), toP: OVERVIEW.pos.clone() };
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
  camera.aspect = w / h;
  // shift the view left so the map is centred in the space beside the chat panel
  camera.setViewOffset(w, h, CHAT_W / 2, 0, w, h);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// picking
const ray = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(pickables)[0];
  if (hit) select(hit.object.userData.station, true);
});

// ---------------------------------------------------------------- legend
const legend = document.getElementById('legend');
legend.innerHTML = `<button data-line="all">All lines</button>` +
  Object.entries(LINES).map(([id, L]) => `<button data-line="${id}"><i style="background:${L.color}"></i>${L.name}</button>`).join('');
legend.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const line = b.dataset.line === 'all' ? null : b.dataset.line;
  setFocus(line);
  if (line) flyTo(lineCenter(line), 36); else flyTo(OVERVIEW.target, OVERVIEW.pos.distanceTo(OVERVIEW.target));
});

// ---------------------------------------------------------------- Station Master (scripted demo)
// In the real site these answers stream from Claude, and the map moves via tool calls
// (fly_to_station / highlight_line / show_ticket). Here they are canned.
const QA = [
  {
    q: "What's his AI experience?", board: 'Now arriving · AI Express', focus: 'ai', station: 'mcp',
    a: 'Sulaiman has ridden the AI Express since 2025. At SysCloud he used AI agents to redesign enterprise role management on Postgres RLS. At Instinct Digital he built an AI-powered MCP framework that generates, merges and validates ETL mappings, so new data providers onboard faster.',
    act: 'Map → AI Express · 3 stations', next: 'MCP ETL Framework',
  },
  {
    q: 'Biggest performance win?', board: 'Now arriving · Instinct Line', focus: 'instinct', station: 'fe',
    a: 'Cutting Financial Express price ingestion time by 77%, using parallel Temporal workflows and API batching. A close second: syncing 2M rows a day from tenant databases at SysCloud.',
    act: 'Map → FE Price Ingestion', next: 'FE Price Ingestion',
  },
  {
    q: 'Has he used Temporal?', board: 'Now arriving · Instinct Line', focus: 'instinct', station: 'scaffold',
    a: 'Yes, a lot. His one-command ETL scaffolding generates Temporal workflow orchestration for each new client, and the 77% ingestion speed-up came from running Temporal workflows in parallel.',
    act: 'Map → ETL Scaffolding', next: 'ETL Scaffolding',
  },
  {
    q: 'Why hire him?', board: 'All lines · good service', focus: null, station: null,
    a: '5+ years shipping backend systems that run at scale: 2,500+ tenants onboarded, 40% lower storage costs, 20+ incidents prevented a year, and AI tooling that speeds up onboarding. He owns systems end to end.',
    act: 'Map → network overview', next: 'your team',
  },
];

const chatBody = document.getElementById('chatBody');
const sugg = document.getElementById('suggestions');

function renderSuggestions(exclude) {
  sugg.innerHTML = QA.filter((x) => x !== exclude).slice(0, 3).map((x) => `<button>🎫 ${x.q}</button>`).join('');
  sugg.querySelectorAll('button').forEach((b, i) => {
    const item = QA.filter((x) => x !== exclude)[i];
    b.onclick = () => ask(item);
  });
}

function ask(item, instant = false) {
  const u = document.createElement('div');
  u.className = 'msg-user';
  u.textContent = item.q;
  chatBody.appendChild(u);

  const m = document.createElement('div');
  m.className = 'msg-bot';
  m.innerHTML = `<div class="board">▸ ${item.board}<span class="blink"> _</span></div><div class="txt"></div>`;
  chatBody.appendChild(m);
  const txt = m.querySelector('.txt');

  const finish = () => {
    txt.textContent = item.a;
    m.insertAdjacentHTML('beforeend', `<div class="act">🚇 ${item.act}</div><div class="signoff">Next station: ${item.next}. Please mind the gap.</div>`);
    chatBody.scrollTop = chatBody.scrollHeight;
  };

  // the map reacts as the answer arrives
  setFocus(item.focus);
  select(item.station);
  if (item.focus) flyTo(lineCenter(item.focus), 36);
  else flyTo(OVERVIEW.target, OVERVIEW.pos.distanceTo(OVERVIEW.target));

  if (instant) return finish();
  let i = 0;
  const words = item.a.split(' ');
  const timer = setInterval(() => {
    txt.textContent = words.slice(0, ++i).join(' ');
    chatBody.scrollTop = chatBody.scrollHeight;
    if (i >= words.length) { clearInterval(timer); finish(); }
  }, 35);
  renderSuggestions(item);
}

document.getElementById('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const q = input.value.trim();
  if (!q) return;
  input.value = '';
  const match = QA.find((x) => x.q.toLowerCase().split(/\W+/).some((w) => w.length > 4 && q.toLowerCase().includes(w)));
  ask(match ? { ...match, q } : {
    q, board: 'Service announcement', focus: null, station: null,
    a: 'In the live site Claude answers any question about his work from the resume. This prototype only knows the suggested questions below.',
    act: 'Map → network overview', next: 'the suggested questions',
  });
});

// initial state: the AI question already asked
const intro = fly;
const first = QA[Number(new URLSearchParams(location.search).get('q') || 0)] || QA[0];
ask(first, true);
renderSuggestions(first);
if (!STILL) { // let the intro play first, then follow the answer
  fly = intro;
  setTimeout(() => flyTo(lineCenter('ai'), 36), 2700);
}

// ---------------------------------------------------------------- loop
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clock = new THREE.Clock();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const el = clock.elapsedTime;

  if (fly) {
    fly.t += dt / fly.dur;
    const k = ease(THREE.MathUtils.clamp(fly.t, 0, 1));
    controls.target.lerpVectors(fly.fromT, fly.toT, k);
    camera.position.lerpVectors(fly.fromP, fly.toP, k);
    if (fly.t >= 1) fly = null;
  }

  if (!STILL) trainT = (trainT + dt * 0.035) % 1;
  const len = trainPath.getLength();
  train.children.forEach((car, i) => {
    const t = Math.max(0.001, trainT - (i * 1.05) / len);
    const p = trainPath.getPointAt(t);
    const ahead = trainPath.getPointAt(Math.min(0.999, t + 0.002));
    car.position.set(p.x, p.y + 0.38, p.z);
    car.lookAt(ahead.x, p.y + 0.38, ahead.z);
    car.rotateY(-Math.PI / 2);
  });

  const s = 1 + ((el * 0.8) % 1) * 1.6;
  pulse.scale.set(s, s, 1);
  pulse.material.opacity = 0.6 * (1 - ((el * 0.8) % 1));

  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();
