// Motor 3D: cena, câmeras, luz/céu, sincronização do estado -> malhas, visibilidade e seleção
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { S } from './state.js';
import { floorY, wallBaseY, LEVEL_H, BASE, clamp, lerp, wallLen, fmtM } from './util.js';
import { buildWall, buildFloors, buildRoof, roofBaseY, openingDef } from './build.js';
import { ITEM_MAP } from './catalog.js';
import { buildObject, objectDef } from './objects.js';
import { getTexture } from './textures.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const lsGet = (k) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* sem armazenamento */ } };

export const W = {
  wallMode: 'cut',     // up | cut | down
  roofMode: 'auto',    // auto | on | off
  viewAll: false,
  lightsOn: lsGet('casasim.lightsOn'),   // luzes da casa acesas também de dia
  realista: lsGet('casasim.realista'),   // oclusão ambiente (sombras de contato)
  planMode: false,
  showGrid: true,
  preview: null,       // {wallId, op}
  previewWalls: [],
  selection: null,
  levels: [],
  walls: new Map(),
  objs: new Map(),
  roofs: new Map(),
  floors: new Map(),
  lampLights: [],
  keys: new Set(),
  onFrame: [],
  gridStep: 0.25, // tamanho do quadrado da grade (m); a escolha fica salva no navegador
};
try { const g = parseFloat(localStorage.getItem('casasim.grid')); if ([1, 0.5, 0.25, 0.1].includes(g)) W.gridStep = g; } catch { /* sem armazenamento */ }

const tmpV = new THREE.Vector3();

export function initWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  container.appendChild(renderer.domElement);
  W.renderer = renderer;
  W.canvas = renderer.domElement;

  const scene = new THREE.Scene();
  W.scene = scene;
  W.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  W.camera.position.set(16, 17, 22);
  W.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
  W.ortho.position.set(0, 120, 0.001);

  const c = new OrbitControls(W.camera, W.canvas);
  c.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
  c.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
  c.screenSpacePanning = false;
  c.maxPolarAngle = 1.48;
  c.minDistance = 2;
  c.maxDistance = 160;
  c.enableDamping = true;
  c.dampingFactor = 0.12;
  c.target.set(0, 0, 0);
  W.controls = c;

  const co = new OrbitControls(W.ortho, W.canvas);
  co.enableRotate = false;
  co.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
  co.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN };
  co.screenSpacePanning = true;
  co.enabled = false;
  co.minZoom = 0.2; co.maxZoom = 12;
  W.controlsO = co;

  // Céu (esfera com gradiente)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color('#5aa0e6') }, bottom: { value: new THREE.Color('#d6ecfa') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.05,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,0.7)),1.0); }',
  });
  W.sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), skyMat);
  scene.add(W.sky);
  scene.fog = new THREE.Fog('#d6ecfa', 120, 420);

  W.hemi = new THREE.HemisphereLight('#dfefff', '#6f7d5a', 0.9);
  scene.add(W.hemi);
  // Reflexos suaves (PBR): ambiente de estúdio, só para iluminar/refletir; o céu continua sendo o fundo
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();
  W.sun = new THREE.DirectionalLight('#fff3df', 2.2);
  W.sun.castShadow = true;
  W.sun.shadow.mapSize.set(2048, 2048);
  const sc = W.sun.shadow.camera;
  sc.left = -32; sc.right = 32; sc.top = 32; sc.bottom = -32; sc.near = 1; sc.far = 160;
  W.sun.shadow.radius = 4;
  W.sun.shadow.blurSamples = 12;
  W.sun.shadow.bias = -0.0003;
  W.sun.shadow.normalBias = 0.025;
  scene.add(W.sun);
  scene.add(W.sun.target);

  for (let i = 0; i < 12; i++) {
    const l = new THREE.PointLight('#ffd9a0', 0, 8, 1.6);
    l.castShadow = false;
    scene.add(l);
    W.lampLights.push(l);
  }

  // Chão
  const grass = getTexture('grama').clone();
  grass.repeat.set(200, 200);
  grass.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshStandardMaterial({ color: '#7fb35a', map: grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.005;
  ground.receiveShadow = true;
  ground.userData = { kind: 'ground' };
  scene.add(ground);
  W.ground = ground;

  W.lotLine = new THREE.Group();
  scene.add(W.lotLine);
  W.grid = new THREE.Group();
  scene.add(W.grid);
  W.helpers = new THREE.Group();
  scene.add(W.helpers);
  W.underlay = new THREE.Group();
  scene.add(W.underlay);

  W.selBox = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#2f7cf6'));
  W.selBox.visible = false;
  W.selBox.material.depthTest = false;
  W.selBox.renderOrder = 10;
  scene.add(W.selBox);

  W.raycaster = new THREE.Raycaster();
  W.clipPlanes = [];
  for (let L = 0; L < 6; L++) W.clipPlanes.push(new THREE.Plane(new THREE.Vector3(0, -1, 0), floorY(L) + 0.35));

  W.labels = document.getElementById('labels');
  // o tamanho na tela vem do CSS (100%); aqui só o tamanho do desenho
  W.resizeTo = (w, h) => {
    renderer.setSize(w, h, false);
    if (W.composer) { W.composer.setPixelRatio(renderer.getPixelRatio()); W.composer.setSize(w, h); }
    W.camera.aspect = w / h;
    W.camera.updateProjectionMatrix();
    const fh = 30;
    W.ortho.left = (-fh * w) / h / 2; W.ortho.right = (fh * w) / h / 2; W.ortho.top = fh / 2; W.ortho.bottom = -fh / 2;
    W.ortho.updateProjectionMatrix();
  };
  const resize = () => W.resizeTo(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
  new ResizeObserver(resize).observe(container);
  resize();
  buildLot();
  setTime(S.data.time ?? 13);

  let last = performance.now(), lightT = 0, cutT = 0;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    keyboardCamera(dt);
    W.onFrame.forEach((f) => f(dt));
    for (const r of W.objs.values()) if (r.spins) for (const sg of r.spins) sg.rotation[sg.userData.spin] += dt * (sg.userData.spinSpeed || 14);
    if (!W.walking) (W.planMode ? W.controlsO : W.controls).update();
    keepAboveFloor();
    if ((lightT += dt) > 0.4) { lightT = 0; updateLights(); }
    if ((cutT += dt) > 0.1) { cutT = 0; updateCutaway(); }
    if (W.selection && W.selBox.visible) refreshSelBox();
    if (W.selection?.kind === 'group') syncGroupBoxes();
    renderFrame();
    updateLabels();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ---------- Visual realista (oclusão ambiente) ----------
function ensureComposer() {
  if (W.composer) return W.composer;
  const r = W.renderer;
  const size = r.getSize(new THREE.Vector2());
  const comp = new EffectComposer(r);
  comp.setPixelRatio(r.getPixelRatio());
  comp.setSize(size.x, size.y);
  const rp = new RenderPass(W.scene, W.camera);
  const ao = new GTAOPass(W.scene, W.camera, size.x, size.y);
  ao.output = GTAOPass.OUTPUT.Default;
  ao.blendIntensity = 1;
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.2, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
  // o passe de normais não respeita recortes por parede: esconde paredes recortadas e o céu nele
  const ov = ao._overrideVisibility.bind(ao), rs = ao._restoreVisibility.bind(ao);
  let hidden = [];
  ao._overrideVisibility = () => {
    ov();
    hidden = [W.sky, ...[...W.walls.values()].filter((w) => w.cut).map((w) => w.group)].filter((o) => o && o.visible);
    hidden.forEach((o) => { o.visible = false; });
  };
  ao._restoreVisibility = () => { hidden.forEach((o) => { o.visible = true; }); hidden = []; rs(); };
  comp.addPass(rp); comp.addPass(ao); comp.addPass(new OutputPass());
  W.composer = comp; W.aoPass = ao; W.renderPass = rp;
  return comp;
}

function renderWithAO() {
  const comp = ensureComposer();
  const cam = activeCamera();
  W.renderPass.camera = cam;
  W.aoPass.camera = cam;
  comp.render();
}

function renderFrame() {
  if (W.realista && !(W.planMode && !W.walking)) renderWithAO();
  else W.renderer.render(W.scene, activeCamera());
}

export function setLightsOn(on) {
  W.lightsOn = !!on;
  lsSet('casasim.lightsOn', W.lightsOn);
  updateLights();
}

export function setRealista(on) {
  W.realista = !!on;
  lsSet('casasim.realista', W.realista);
}

export const activeCamera = () => (W.planMode && !W.walking ? W.ortho : W.camera);

export function buildLot() {
  W.lotLine.clear();
  const { w, d } = S.data.lot;
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]].map(([x, z]) => new THREE.Vector3(x, 0.02, z));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#ffffff', dashSize: 0.6, gapSize: 0.4, transparent: true, opacity: 0.8 }));
  line.computeLineDistances();
  W.lotLine.add(line);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: '#8cc063', roughness: 1, transparent: true, opacity: 0.35 }));
  lot.rotation.x = -Math.PI / 2; lot.position.y = 0.001; lot.receiveShadow = true;
  lot.userData = { kind: 'ground' };
  W.lotLine.add(lot);
  if (planSaved) { lot.visible = false; line.material.color.set('#8a99ab'); } // terreno recriado durante a planta 2D
  rebuildGrid();
}

export function setGridStep(step) {
  W.gridStep = step;
  try { localStorage.setItem('casasim.grid', String(step)); } catch { /* sem armazenamento */ }
  rebuildGrid();
}

export function rebuildGrid() {
  W.grid.clear();
  const { w, d } = S.data.lot;
  // linhas de metro mais fortes; linhas finas no tamanho escolhido (50, 25 ou 10 cm)
  const step = W.gridStep || 1, n = Math.round(1 / step);
  const major = [], minor = [];
  const lines = (len, other, horiz) => {
    for (let i = 0; i <= Math.round(len / step); i++) {
      const v = -len / 2 + i * step, arr = i % n === 0 ? major : minor;
      if (horiz) arr.push(-other / 2, 0, v, other / 2, 0, v); else arr.push(v, 0, -other / 2, v, 0, other / 2);
    }
  };
  lines(w, d, false); lines(d, w, true);
  const add = (pts, opacity) => {
    if (!pts.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    W.grid.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: W.planMode ? '#6f8299' : '#ffffff', transparent: true, opacity, depthWrite: false })));
  };
  // na planta 2D (fundo claro) a grade é cinza-azulada, como papel milimetrado
  add(minor, W.planMode ? (step < 0.2 ? 0.1 : 0.16) : step < 0.2 ? 0.08 : 0.12);
  add(major, W.planMode ? 0.34 : 0.3);
  W.grid.position.y = floorY(S.level) + 0.012;
}

// ---------- Tempo / iluminação ----------
const C = (h) => new THREE.Color(h);
export function setTime(t) {
  W.time = t;
  const el = Math.sin(((t - 6) / 12) * Math.PI); // -1..1
  const az = ((t - 6) / 12) * Math.PI;
  const r = 60;
  W.sun.position.set(Math.cos(az) * r * 0.8, Math.max(el, 0.05) * r + 2, -Math.sin(az) * r * 0.35 + 25);
  W.sun.target.position.set(0, 0, 0);
  const day = clamp(el * 2.5, 0, 1);
  const dusk = clamp(1 - Math.abs(el) * 4, 0, 1) * (el > -0.2 ? 1 : 0);
  W.night = clamp(-el * 4 + 0.35, 0, 1);
  const topDay = C('#4f97e3'), botDay = C('#d6ecfa');
  const topDusk = C('#5e6fa8'), botDusk = C('#f5b07a');
  const topN = C('#070b1c'), botN = C('#18213f');
  const top = topN.clone().lerp(topDusk, clamp(dusk + day, 0, 1)).lerp(topDay, day);
  const bot = botN.clone().lerp(botDusk, clamp(dusk + day, 0, 1)).lerp(botDay, day * (1 - dusk * 0.7));
  W.sky.material.uniforms.top.value.copy(top);
  W.sky.material.uniforms.bottom.value.copy(bot);
  (W.scene.fog || planSaved?.fog)?.color.copy(bot); // na planta 2D a névoa fica guardada
  W.sun.intensity = lerp(0, 2.4, day) + dusk * 0.6;
  W.sun.color.set(dusk > 0.4 ? '#ffc58a' : '#fff3df');
  W.hemi.intensity = lerp(0.1, 0.6, clamp(day + dusk * 0.4, 0, 1));
  W.scene.environmentIntensity = lerp(0.12, 0.5, clamp(day + dusk * 0.4, 0, 1));
  W.hemi.color.set(W.night > 0.5 ? '#6f86c9' : '#dfefff');
  W.renderer.toneMappingExposure = lerp(1.25, 1.05, day);
  updateLights();
}

function updateLights() {
  const nf = Math.max(W.night || 0, W.lightsOn ? 0.85 : 0);
  const target = W.walking ? W.camera.position : (W.planMode ? W.controlsO.target : W.controls.target);
  const cands = [];
  for (const [id, rec] of W.objs) {
    const g = rec.group;
    const vis = g.visible && g.parent && g.parent.visible && g.parent.parent?.visible !== false;
    for (const m of rec.bulbs) {
      m.emissiveIntensity = m.userData.shade ? 0.05 + nf * 0.5 : 0.15 + nf * 2.8;
    }
    if (rec.light && vis && nf > 0.05) {
      g.getWorldPosition(tmpV);
      tmpV.y += rec.light.y * (rec.scaleY || 1);
      cands.push({ p: tmpV.clone(), l: rec.light, d: tmpV.distanceTo(target) });
    }
  }
  cands.sort((a, b) => a.d - b.d);
  W.lampLights.forEach((L, i) => {
    const c = cands[i];
    if (c) { L.position.copy(c.p); L.color.set(c.l.color); L.intensity = c.l.intensity * nf; L.distance = c.l.dist; }
    else L.intensity = 0;
  });
}

// ---------- Sincronização estado -> cena ----------
function levelRec(L) {
  while (W.levels.length <= L) {
    const root = new THREE.Group();
    const rec = { root, walls: new THREE.Group(), floors: new THREE.Group(), objects: new THREE.Group() };
    root.add(rec.walls, rec.floors, rec.objects);
    W.scene.add(root);
    W.levels.push(rec);
  }
  return W.levels[L];
}

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose && m.dispose());
  });
  g.removeFromParent();
}

export function stairsHoles(L) {
  // telhas do andar L cortadas por escadas do andar L-1
  const holes = new Set();
  for (const o of S.data.objects) {
    if (o.level !== L - 1) continue;
    const def = objectDef(o);
    if (!def?.stairs) continue;
    if ((o.s?.[1] || 1) * def.h < LEVEL_H * 0.8) continue; // escada baixa não chega ao andar de cima
    const sx = (o.s?.[0] || 1) * def.w, sz = (o.s?.[2] || 1) * def.d;
    const cos = Math.cos(o.rot || 0), sin = Math.sin(o.rot || 0);
    const minx = Math.floor(o.x - Math.max(sx, sz)), maxx = Math.ceil(o.x + Math.max(sx, sz));
    const minz = Math.floor(o.z - Math.max(sx, sz)), maxz = Math.ceil(o.z + Math.max(sx, sz));
    for (let i = minx; i <= maxx; i++) for (let j = minz; j <= maxz; j++) {
      const px = i + 0.5 - o.x, pz = j + 0.5 - o.z;
      const lx = px * cos - pz * sin, lz = px * sin + pz * cos;
      if (Math.abs(lx) < sx / 2 + 0.05 && Math.abs(lz) < sz / 2 + 0.05) holes.add(i + ',' + j);
    }
  }
  return holes;
}

export function sync() {
  const d = S.data;
  // paredes e pisos
  const seenW = new Set();
  d.levels.forEach((lev, L) => {
    const rec = levelRec(L);
    for (const w of lev.walls) {
      seenW.add(w.id);
      const pv = W.preview && W.preview.wallId === w.id ? W.preview.op : null;
      const hash = L + JSON.stringify(w) + (pv ? JSON.stringify(pv) : '');
      const cur = W.walls.get(w.id);
      if (cur && cur.hash === hash) continue;
      if (cur) disposeGroup(cur.group);
      const g = buildWall(w, L, pv);
      rec.walls.add(g);
      W.walls.set(w.id, { hash, group: g, level: L, wall: w, cut: false });
    }
    const holes = stairsHoles(L);
    const fh = JSON.stringify(lev.floors) + [...holes].join(';');
    const cf = W.floors.get(L);
    if (!cf || cf.hash !== fh) {
      if (cf) disposeGroup(cf.group);
      const g = buildFloors(lev.floors, L, holes);
      rec.floors.add(g);
      W.floors.set(L, { hash: fh, group: g });
    }
  });
  for (const [id, r] of W.walls) if (!seenW.has(id)) { disposeGroup(r.group); W.walls.delete(id); }
  for (const [L, r] of W.floors) if (L >= d.levels.length) { disposeGroup(r.group); W.floors.delete(L); }

  // objetos
  const seenO = new Set();
  for (const o of d.objects) {
    seenO.add(o.id);
    const cdef = o.type.startsWith('c:') ? d.custom[o.type.slice(2)] : null;
    const hash = JSON.stringify(o) + (cdef ? JSON.stringify(cdef) : '');
    const cur = W.objs.get(o.id);
    if (cur && cur.hash === hash) continue;
    if (cur) disposeGroup(cur.group);
    const rec = makeObjectRecord(o);
    if (!rec) continue;
    levelRec(o.level).objects.add(rec.group);
    rec.hash = hash;
    W.objs.set(o.id, rec);
  }
  for (const [id, r] of W.objs) if (!seenO.has(id)) { disposeGroup(r.group); W.objs.delete(id); }

  // telhados
  const seenR = new Set();
  for (const r of d.roofs) {
    seenR.add(r.id);
    const hash = JSON.stringify(r) + '@' + roofBaseY(r); // muda a altura das paredes → refaz o telhado
    const cur = W.roofs.get(r.id);
    if (cur && cur.hash === hash) continue;
    if (cur) disposeGroup(cur.group);
    const g = buildRoof(r);
    W.scene.add(g);
    W.roofs.set(r.id, { hash, group: g, roof: r });
  }
  for (const [id, r] of W.roofs) if (!seenR.has(id)) { disposeGroup(r.group); W.roofs.delete(id); }

  syncUnderlay();
  syncPlanCaps();
  updateVisibility();
  updateCutaway(true);
  updateLights();
  if (W.selection) setSelection(W.selection);
}

export function makeObjectRecord(o, ghost = false) {
  const def = objectDef(o);
  if (!def) return null;
  const inner = buildObject(o);
  if (!inner) return null;
  const s = o.s || [1, 1, 1];
  // escadas recalculam os degraus pelas medidas reais, então não são esticadas
  // flip = espelhado na largura (o three.js inverte as faces sozinho com escala negativa)
  if (def.stairs) inner.scale.set(1, 1, 1); else inner.scale.set(s[0] * (o.flip ? -1 : 1), s[1], s[2]);
  const g = new THREE.Group();
  g.add(inner);
  g.position.set(o.x, floorY(o.level) + (o.y || 0), o.z);
  g.rotation.y = o.rot || 0;
  const bulbs = [];
  g.traverse((m) => {
    if (m.isMesh) {
      m.userData = { ...m.userData, kind: 'object', id: o.id };
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mm) => { if (mm.userData?.bulb && !bulbs.includes(mm)) bulbs.push(mm); });
      if (ghost) {
        m.castShadow = false;
        m.material = mats.map((mm) => { const c = mm.clone(); c.transparent = true; c.opacity = Math.min(c.opacity, 0.7); c.depthWrite = false; return c; });
        if (m.material.length === 1) m.material = m.material[0];
      }
    }
  });
  g.userData = { kind: 'object', id: o.id };
  // hélices e pás que giram (ventiladores)
  const spins = [];
  inner.traverse((c) => { if (!c.isMesh && c.userData?.spin) spins.push(c); });
  return { group: g, bulbs, light: def.light, scaleY: s[1], def, spins: spins.length ? spins : null };
}

function syncUnderlay() {
  const u = S.data.underlay;
  const key = u ? JSON.stringify(u) : '';
  if (W._ulKey === key) return;
  W._ulKey = key;
  W.underlay.clear();
  if (!u || !S.assets[u.asset]) return;
  const tex = new THREE.TextureLoader().load(S.assets[u.asset]);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(u.w, u.h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: u.opacity ?? 0.6, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = u.rot || 0;
  m.position.set(u.x || 0, floorY(u.level || 0) + 0.02, u.z || 0);
  m.renderOrder = 2;
  W.underlay.add(m);
}

export function updateVisibility() {
  const cur = S.level;
  W.levels.forEach((rec, L) => { rec.root.visible = W.viewAll || W.walking || L <= cur; });
  for (const [, r] of W.roofs) {
    const L = r.roof.level;
    r.group.visible = W.roofMode === 'off' ? false : W.viewAll || W.walking ? true : W.roofMode === 'on' ? L <= cur : L < cur;
  }
  W.grid.visible = W.showGrid && !W.viewAll && !W.walking;
  W.grid.position.y = floorY(cur) + 0.012;
  W.underlay.visible = !W.viewAll && !W.walking && (!S.data.underlay || (S.data.underlay.level || 0) === cur);
}

let lastCutKey = '';
export function updateCutaway(force) {
  const cur = S.level;
  const cam = activeCamera();
  const target = W.planMode ? W.controlsO.target : W.controls.target;
  const vx = cam.position.x - target.x, vz = cam.position.z - target.z;
  const vl = Math.hypot(vx, vz) || 1;
  // centroide das paredes do andar atual
  let cx = 0, cz = 0, n = 0;
  for (const [, r] of W.walls) if (r.level === cur) { cx += (r.wall.x1 + r.wall.x2) / 2; cz += (r.wall.z1 + r.wall.z2) / 2; n++; }
  if (n) { cx /= n; cz /= n; }
  const mode = W.walking || W.viewAll || W.planMode ? 'up' : W.wallMode;
  const key = mode + cur + Math.round(Math.atan2(vz, vx) * 12) + n;
  if (!force && key === lastCutKey) return;
  lastCutKey = key;
  for (const [, r] of W.walls) {
    let cut = false;
    if (r.level === cur && mode === 'down') cut = true;
    else if (r.level === cur && mode === 'cut') {
      const mx = (r.wall.x1 + r.wall.x2) / 2 - cx, mz = (r.wall.z1 + r.wall.z2) / 2 - cz;
      const dot = (mx * vx + mz * vz) / vl;
      cut = dot > 0.6;
    }
    const style = r.wall.style || 'parede';
    if (style === 'cerca' || style === 'guarda') cut = false;
    if (cut !== r.cut) {
      r.cut = cut;
      r.group.traverse((m) => {
        if (!m.isMesh) return;
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((mm) => {
          mm.clippingPlanes = cut ? [W.clipPlanes[r.level]] : null;
          mm.clipShadows = true;
          if (!mm.transparent) mm.side = cut ? THREE.DoubleSide : THREE.FrontSide;
          mm.needsUpdate = true;
        });
      });
    }
  }
}

// ---------- Seleção ----------
export function findGroup(sel) {
  if (!sel) return null;
  if (sel.kind === 'object') return W.objs.get(sel.id)?.group;
  if (sel.kind === 'wall') return W.walls.get(sel.id)?.group;
  if (sel.kind === 'roof') return W.roofs.get(sel.id)?.group;
  if (sel.kind === 'opening') {
    const g = W.walls.get(sel.id)?.group;
    let found = null;
    g?.traverse((m) => { if (!found && m.userData?.oid === sel.oid) found = m.parent; });
    return found;
  }
  return null;
}

let tintMats = [];
// Seleção de vários objetos ({ kind: 'group', ids }): um contorno verde em cada um
let groupBoxes = [];
function syncGroupBoxes() {
  const ids = W.selection?.kind === 'group' ? W.selection.ids.filter((id) => W.objs.has(id)) : [];
  while (groupBoxes.length > ids.length) W.scene.remove(groupBoxes.pop());
  while (groupBoxes.length < ids.length) {
    const b = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#2f7cf6'));
    b.material.depthTest = false; b.renderOrder = 10;
    W.scene.add(b); groupBoxes.push(b);
  }
  ids.forEach((id, i) => groupBoxes[i].box.setFromObject(W.objs.get(id).group));
}

export function setSelection(sel) {
  tintMats.forEach((m) => { if (m.emissive) m.emissive.set('#000000'); });
  tintMats = [];
  if (sel?.kind === 'group' && sel.ids.length === 1) sel = { kind: 'object', id: sel.ids[0] };
  W.selection = sel;
  syncGroupBoxes();
  if (sel?.kind === 'group') { W.selBox.visible = false; return; }
  const g = findGroup(sel);
  if (!g) { W.selBox.visible = false; return; }
  W.selBox.visible = true;
  refreshSelBox();
  if (sel.kind === 'wall' || sel.kind === 'roof') {
    g.traverse((m) => {
      if (!m.isMesh) return;
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((mm) => { if (mm.emissive && !mm.userData.bulb) { mm.emissive.set('#1d3b52'); tintMats.push(mm); } });
    });
  }
}
function refreshSelBox() {
  const g = findGroup(W.selection);
  if (!g) { W.selBox.visible = false; return; }
  W.selBox.box.setFromObject(g);
}

// ---------- Picking ----------
export function ndcFromEvent(e) {
  const r = W.canvas.getBoundingClientRect();
  return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}

export function rayAt(ndc) {
  W.raycaster.setFromCamera(ndc, activeCamera());
  return W.raycaster.ray;
}

export function planePoint(ndc, y) {
  const ray = rayAt(ndc);
  const p = new THREE.Vector3();
  const hit = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p);
  return hit ? p : null;
}

// kinds: lista de tipos aceitos; opts.level limita ao andar; opts.exclude id de objeto
export function pick(ndc, kinds, opts = {}) {
  W.raycaster.setFromCamera(ndc, activeCamera());
  const roots = [];
  W.levels.forEach((r) => { if (r.root.visible) roots.push(r.root); });
  for (const [, r] of W.roofs) if (r.group.visible) roots.push(r.group);
  const hits = W.raycaster.intersectObjects(roots, true);
  for (const h of hits) {
    let o = h.object;
    if (!o.visible) continue;
    let vis = true;
    for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
    if (!vis) continue;
    const ud = o.userData || {};
    if (!kinds.includes(ud.kind)) {
      if (opts.blockers && opts.blockers.includes(ud.kind)) return null;
      continue;
    }
    if (opts.level !== undefined && ud.level !== undefined && ud.level !== opts.level) continue;
    if (opts.exclude && ud.id === opts.exclude) continue;
    if (ud.kind === 'wall' || ud.kind === 'opening') {
      const r = W.walls.get(ud.id);
      if (r?.cut && h.point.y > W.clipPlanes[r.level].constant + 0.01) continue;
    }
    if (ud.kind === 'object') {
      const rec = W.objs.get(ud.id);
      const lv = S.data.objects.find((x) => x.id === ud.id)?.level;
      if (opts.level !== undefined && lv !== opts.level) continue;
      if (!rec) continue;
    }
    return { ...h, ud };
  }
  return null;
}

// ---------- Câmera ----------
// A roda do mouse e o giro podem levar a câmera para baixo do piso (o ponto de mira fica sob o chão
// quando se desce olhando para baixo). Ergue câmera e mira juntas até o limite, sem mudar o ângulo.
function keepAboveFloor() {
  if (W.walking || W.planMode) return;
  const minY = floorY(S.level) + 0.5, cam = W.camera;
  const dy = minY - cam.position.y;
  if (dy > 1e-4) { cam.position.y += dy; W.controls.target.y += dy; }
}

function keyboardCamera(dt) {
  if (W.walking || !W.keys.size) return;
  const c = W.planMode ? W.controlsO : W.controls;
  const cam = activeCamera();
  const fwd = new THREE.Vector3(c.target.x - cam.position.x, 0, c.target.z - cam.position.z);
  if (W.planMode) fwd.set(0, 0, -1);
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
  // Velocidade pela altura da câmera (não pela distância até o ponto que ela olha): assim subir e descer
  // têm a mesma velocidade na mesma altura, e perto do chão ela fica mais lenta e precisa.
  const dist = W.planMode ? 30 / W.ortho.zoom : Math.max(0, cam.position.y - floorY(S.level)) * 1.6;
  const sp = Math.max(3, dist * 0.9) * dt;
  const mv = new THREE.Vector3();
  const k = W.keys;
  // Shift + setas gira/inclina (camera.js); sem Shift, as setas andam.
  const arrows = !k.has('shift') || W.planMode;
  // Frente/trás seguem o olhar inteiro (estilo FPS voando): olhando para baixo, W desce e S sobe.
  // A / D andam de lado, sempre na horizontal. Na planta 2D tudo continua plano.
  const look = new THREE.Vector3().subVectors(c.target, cam.position);
  const fwd3 = !W.planMode && look.lengthSq() > 1e-6 ? look.clone().normalize() : fwd;
  if (k.has('w') || (arrows && k.has('arrowup'))) mv.add(fwd3);
  if (k.has('s') || (arrows && k.has('arrowdown'))) mv.sub(fwd3);
  if (k.has('d') || (arrows && k.has('arrowright'))) mv.add(right);
  if (k.has('a') || (arrows && k.has('arrowleft'))) mv.sub(right);
  if (mv.lengthSq()) {
    // Shift + W A S D corre (como nos jogos); Shift + setas continua girando
    const run = k.has('shift') && ['w', 'a', 's', 'd'].some((x) => k.has(x)) ? 2.5 : 1;
    mv.normalize().multiplyScalar(sp * run);
    if (!W.planMode) {
      // não atravessa o piso do andar atual
      const minY = floorY(S.level) + 0.5;
      // só freia a descida; subir é sempre permitido (senão quem já está abaixo do limite fica preso)
      if (mv.y < 0 && cam.position.y + mv.y < minY) mv.y = Math.min(0, minY - cam.position.y);
      const maxY = floorY(0) + 150; // nem sobe para o espaço
      if (cam.position.y + mv.y > maxY) mv.y = Math.max(0, maxY - cam.position.y);
    }
    c.target.add(mv); cam.position.add(mv);
    if (!W.planMode && mv.y) {
      // depois de subir/descer, o ponto de giro/zoom volta para onde o olhar encontra o piso
      const dir = look.normalize();
      if (dir.y < -0.05) {
        const t = (floorY(S.level) - cam.position.y) / dir.y;
        if (t > c.minDistance && t < c.maxDistance) c.target.copy(cam.position).addScaledVector(dir, t);
      }
    }
  }
  if (!W.planMode && (k.has('q') || k.has('e'))) {
    const ang = (k.has('q') ? 1 : -1) * dt * 1.6;
    const off = cam.position.clone().sub(c.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
    cam.position.copy(c.target).add(off);
  }
  if (k.has('z') || k.has('x') || k.has('+') || k.has('-') || k.has('=')) {
    const f = k.has('z') || k.has('+') || k.has('=') ? 1 - dt * 1.5 : 1 + dt * 1.5;
    if (W.planMode) { W.ortho.zoom = clamp(W.ortho.zoom / f, 0.2, 12); W.ortho.updateProjectionMatrix(); }
    else {
      const off = cam.position.clone().sub(c.target).multiplyScalar(f);
      if (off.length() > 2 && off.length() < 160) cam.position.copy(c.target).add(off);
    }
  }
}

export function setLevelCamera(L) {
  const y = floorY(L);
  const c = W.controls;
  const dy = y - c.target.y;
  c.target.y += dy;
  W.camera.position.y += dy;
  W.controlsO.target.y = y;
  W.ortho.position.y = y + 120;
}

export function setPlanMode(on) {
  W.planMode = on;
  W.controls.enabled = !on;
  W.controlsO.enabled = on;
  if (on) {
    const t = W.controls.target;
    W.controlsO.target.set(t.x, floorY(S.level), t.z);
    W.ortho.position.set(t.x, floorY(S.level) + 120, t.z + 0.001);
    W.ortho.lookAt(W.controlsO.target);
  } else {
    const t = W.controlsO.target;
    const off = W.camera.position.clone().sub(W.controls.target);
    W.controls.target.set(t.x, floorY(S.level), t.z);
    W.camera.position.copy(W.controls.target).add(off);
  }
  applyPlanLook(on);
  updateCutaway(true);
}

// ---------- Planta 2D com cara de programa de projeto ----------
// fundo claro sem céu nem grama, grade cinza, paredes em faixa escura, janelas em azul e portas com arco de abertura
const PLAN_BG = '#f3f5f8';
let planSaved = null;
function applyPlanLook(on) {
  const lotFill = W.lotLine.children[1], lotEdge = W.lotLine.children[0];
  if (on && !planSaved) {
    planSaved = { fog: W.scene.fog, gmat: W.ground.material, edge: lotEdge?.material.color.getHex() };
    W.scene.fog = null;
    W.sky.visible = false;
    W.scene.background = new THREE.Color(PLAN_BG);
    W.ground.material = W._planGround || (W._planGround = new THREE.MeshBasicMaterial({ color: PLAN_BG }));
    if (lotFill) lotFill.visible = false;
    if (lotEdge) lotEdge.material.color.set('#8a99ab');
  } else if (!on && planSaved) {
    W.scene.fog = planSaved.fog;
    W.sky.visible = true;
    W.scene.background = null;
    W.ground.material = planSaved.gmat;
    if (lotFill) lotFill.visible = true;
    if (lotEdge && planSaved.edge !== undefined) lotEdge.material.color.setHex(planSaved.edge);
    planSaved = null;
  }
  rebuildGrid();
  syncPlanCaps();
}

const capMats = {};
const capMat = (c) => capMats[c] || (capMats[c] = new THREE.MeshBasicMaterial({ color: c, depthTest: false }));
const swingMat = new THREE.LineBasicMaterial({ color: '#3d4754', depthTest: false });
export function syncPlanCaps() {
  if (!W.planCaps) { W.planCaps = new THREE.Group(); W.planCaps.renderOrder = 6; W.scene.add(W.planCaps); }
  W.planCaps.traverse((m) => { if (m.geometry) m.geometry.dispose(); });
  W.planCaps.clear();
  if (!W.planMode) return;
  const L = S.level;
  for (const [, r] of W.walls) {
    if (r.level !== L) continue;
    const w = r.wall, len = wallLen(w);
    if (len < 0.01) continue;
    const t = w.t || 0.15, st = w.style || 'parede';
    const color = st === 'vidro' ? '#9cc9ec' : st === 'cerca' || st === 'guarda' ? '#8d97a5' : (w.h || 3) < 2 ? '#5d6775' : '#2b3340';
    const g = new THREE.Group();
    g.position.set(w.x1, wallBaseY(L) + LEVEL_H + BASE + 0.05, w.z1);
    g.rotation.y = -Math.atan2(w.z2 - w.z1, w.x2 - w.x1);
    // trechos cheios entre as aberturas (a faixa passa t/2 das pontas para fechar os cantos)
    const ops = (w.openings || []).map((o) => ({ o, u0: o.t - o.w / 2, u1: o.t + o.w / 2, def: openingDef(o.type) })).sort((a, b) => a.u0 - b.u0);
    const bar = (u0, u1, c, th = t) => {
      if (u1 - u0 < 0.005) return;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(u1 - u0, th), capMat(c));
      m.rotation.x = -Math.PI / 2;
      m.position.set((u0 + u1) / 2, 0, 0);
      m.renderOrder = 6;
      g.add(m);
    };
    let u = -t / 2;
    for (const p of ops) {
      bar(u, p.u0, color);
      if (p.def?.kind === 'window') { bar(p.u0, p.u1, '#9cc9ec'); bar(p.u0, p.u1, '#4f84b8', Math.min(0.03, t / 3)); }
      else if (p.def && !p.def.empty) {
        // porta: folha + arco de 90° para o lado A
        const pts = [new THREE.Vector3(p.u0, 0, 0), new THREE.Vector3(p.u0, 0, p.o.w)];
        for (let i = 0; i <= 18; i++) { const a = (Math.PI / 2) * (1 - i / 18); pts.push(new THREE.Vector3(p.u0 + Math.cos(a) * p.o.w, 0, Math.sin(a) * p.o.w)); }
        const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), swingMat);
        ln.renderOrder = 6;
        g.add(ln);
      }
      u = Math.max(u, p.u1);
    }
    bar(u, len + t / 2, color);
    W.planCaps.add(g);
  }
}

// ---------- Imagem em alta resolução (Renderizar) ----------
export function renderImage(w, h, { ao = true, type = 'image/jpeg', quality = 0.92 } = {}) {
  const r = W.renderer, cont = W.canvas.parentElement;
  const pr = r.getPixelRatio();
  W.selBox.visible = false; W.grid.visible = false; W.helpers.visible = false;
  groupBoxes.forEach((b) => { b.visible = false; });
  r.setPixelRatio(1);
  W.resizeTo(w, h);
  if (ao && !(W.planMode && !W.walking)) renderWithAO(); else r.render(W.scene, activeCamera());
  const url = W.canvas.toDataURL(type, quality);
  r.setPixelRatio(pr);
  W.resizeTo(Math.max(1, cont.clientWidth), Math.max(1, cont.clientHeight));
  W.helpers.visible = true;
  groupBoxes.forEach((b) => { b.visible = true; });
  updateVisibility();
  if (W.selection) setSelection(W.selection);
  renderFrame();
  return url;
}

// Retângulo da seleção na tela (px dentro do palco), para a barra de ações flutuante
const selCorners = Array.from({ length: 8 }, () => new THREE.Vector3());
const selBoxTmp = new THREE.Box3();
export function selectionScreenRect() {
  let box = null;
  if (W.selection?.kind === 'group') {
    selBoxTmp.makeEmpty();
    groupBoxes.forEach((b) => selBoxTmp.union(b.box));
    box = selBoxTmp;
  } else if (W.selBox.visible) box = W.selBox.box;
  if (!box || box.isEmpty()) return null;
  const cam = activeCamera();
  const rect = W.canvas.getBoundingClientRect();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = 0;
  for (let i = 0; i < 8; i++) {
    const v = selCorners[i].set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
    if (v.z > 1) behind++;
    const sx = ((v.x + 1) / 2) * rect.width, sy = ((1 - v.y) / 2) * rect.height;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  if (behind === 8) return null;
  return { x0, y0, x1, y1, w: rect.width, h: rect.height };
}

export function focusOn(x, z, dist = 26) {
  const c = W.controls;
  const off = W.camera.position.clone().sub(c.target).normalize().multiplyScalar(dist);
  c.target.set(x, floorY(S.level), z);
  W.camera.position.copy(c.target).add(off);
  W.controlsO.target.set(x, floorY(S.level), z);
  W.ortho.position.set(x, floorY(S.level) + 120, z + 0.001);
}

// ---------- Rótulos de medidas (modo planta) ----------
const labelPool = [];
function updateLabels() {
  if (!W.labels) return;
  const show = W.planMode && !W.walking && W.showDims !== false;
  let n = 0;
  if (show) {
    const cam = activeCamera();
    const rect = W.canvas.getBoundingClientRect();
    for (const [, r] of W.walls) {
      if (r.level !== S.level) continue;
      const w = r.wall;
      const len = wallLen(w);
      if (len < 0.5) continue;
      tmpV.set((w.x1 + w.x2) / 2, floorY(S.level) + 3, (w.z1 + w.z2) / 2).project(cam);
      if (tmpV.x < -1 || tmpV.x > 1 || tmpV.y < -1 || tmpV.y > 1) continue;
      let el = labelPool[n];
      if (!el) { el = document.createElement('div'); el.className = 'dim'; W.labels.appendChild(el); labelPool.push(el); }
      el.style.display = 'block';
      el.textContent = fmtM(len);
      el.style.transform = `translate(${((tmpV.x + 1) / 2) * rect.width}px, ${((1 - tmpV.y) / 2) * rect.height}px) translate(-50%,-50%)`;
      n++;
    }
  }
  for (let i = n; i < labelPool.length; i++) labelPool[i].style.display = 'none';
}

export function screenshot() {
  W.selBox.visible = false;
  W.grid.visible = false;
  if (!W.planMode || W.walking) renderWithAO(); else W.renderer.render(W.scene, activeCamera());
  const url = W.canvas.toDataURL('image/png');
  updateVisibility();
  if (W.selection) setSelection(W.selection);
  return url;
}

export function itemDefFor(type) { return ITEM_MAP[type]; }
export { LEVEL_H, BASE };
