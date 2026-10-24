// Catálogo de objetos 3D procedurais (origem no centro do chão do objeto, frente = +Z)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LEVEL_H } from './util.js';

const fixed = {};
function F(name) {
  if (fixed[name]) return fixed[name];
  const P = {
    glass: { color: '#cfe8f5', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false },
    metal: { color: '#b9bec4', roughness: 0.3, metalness: 0.85 },
    chrome: { color: '#e4e8ec', roughness: 0.12, metalness: 1 },
    black: { color: '#1a1a1a', roughness: 0.5 },
    dark: { color: '#333333', roughness: 0.6 },
    white: { color: '#f6f6f4', roughness: 0.35 },
    ceramic: { color: '#fbfbfb', roughness: 0.15 },
    screen: { color: '#0b0f14', roughness: 0.15, metalness: 0.3, emissive: '#16304a', emissiveIntensity: 0.4 },
    mirror: { color: '#dfe9ef', roughness: 0.02, metalness: 1 },
    water: { color: '#39a9d8', roughness: 0.05, transparent: true, opacity: 0.75 },
    leaf: { color: '#3f7f34', roughness: 0.9 },
    leaf2: { color: '#5c9a3a', roughness: 0.9 },
    trunk: { color: '#6b4a2f', roughness: 1 },
    soil: { color: '#4a3424', roughness: 1 },
    fire: { color: '#ff9a3c', emissive: '#ff6a00', emissiveIntensity: 2 },
    rubber: { color: '#202020', roughness: 0.9 },
  };
  const m = new THREE.MeshStandardMaterial(P[name] || { color: '#ff00ff' });
  return (fixed[name] = m);
}

class K {
  constructor(colors, textures = {}) {
    this.colors = colors;
    this.textures = textures;
    this.g = new THREE.Group();
    this.mats = {};
  }
  mat(slot, extra = {}) {
    const key = slot + JSON.stringify(extra);
    if (this.mats[key]) return this.mats[key];
    if (['glass', 'metal', 'chrome', 'black', 'dark', 'white', 'ceramic', 'screen', 'mirror', 'water', 'leaf', 'leaf2', 'trunk', 'soil', 'fire', 'rubber'].includes(slot)) return F(slot);
    const m = new THREE.MeshStandardMaterial({ color: this.colors[slot] || '#cccccc', roughness: 0.7, ...extra });
    if (this.textures[slot]) { m.map = this.textures[slot]; }
    m.userData.slot = slot;
    return (this.mats[key] = m);
  }
  bulb() {
    const m = new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffd27a', emissiveIntensity: 0.15, roughness: 0.4 });
    m.userData.bulb = true;
    return m;
  }
  _add(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, typeof mat === 'string' ? this.mat(mat) : mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    this.g.add(m);
    return m;
  }
  // y = base do objeto
  box(w, h, d, mat, x = 0, y = 0, z = 0) { return this._add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z); }
  rbox(w, h, d, r, mat, x = 0, y = 0, z = 0) {
    r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    return this._add(new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y + h / 2, z);
  }
  cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 20) { return this._add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y + h / 2, z); }
  sph(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    const m = this._add(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  }
  cone(r, h, mat, x = 0, y = 0, z = 0, seg = 16) { return this._add(new THREE.ConeGeometry(r, h, seg), mat, x, y + h / 2, z); }
  torus(r, t, mat, x, y, z, arc = Math.PI * 2) { return this._add(new THREE.TorusGeometry(r, t, 10, 28, arc), mat, x, y, z); }
  legs(w, d, h, r, mat, inset = 0.05, y = 0) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cyl(r, r * 0.8, h, mat, sx * (w / 2 - inset), y, sz * (d / 2 - inset), 10);
  }
  sqlegs(w, d, h, s, mat, inset = 0.03, y = 0) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(s, h, s, mat, sx * (w / 2 - inset - s / 2), y, sz * (d / 2 - inset - s / 2));
  }
}

// ---------- construtores ----------
function sofa(k, w, d, seats) {
  const legH = 0.1;
  k.legs(w - 0.1, d - 0.1, legH, 0.025, 'b', 0.05);
  k.rbox(w, 0.22, d, 0.04, 'a', 0, legH, 0);
  k.rbox(0.18, 0.62, d, 0.06, 'a', -w / 2 + 0.09, legH, 0);
  k.rbox(0.18, 0.62, d, 0.06, 'a', w / 2 - 0.09, legH, 0);
  k.rbox(w - 0.02, 0.55, 0.22, 0.07, 'a', 0, legH + 0.2, -d / 2 + 0.11);
  const sw = (w - 0.36) / seats;
  for (let i = 0; i < seats; i++) {
    k.rbox(sw - 0.02, 0.16, d - 0.28, 0.06, 'a', -w / 2 + 0.18 + sw * (i + 0.5), legH + 0.22, 0.1);
    k.rbox(sw - 0.06, 0.4, 0.14, 0.06, 'a', -w / 2 + 0.18 + sw * (i + 0.5), legH + 0.36, -d / 2 + 0.28).rotation.x = -0.15;
  }
  const p1 = k.rbox(0.38, 0.38, 0.12, 0.05, 'c', -w / 2 + 0.38, legH + 0.36, -d / 2 + 0.38); p1.rotation.set(-0.3, 0.3, 0);
  const p2 = k.rbox(0.38, 0.38, 0.12, 0.05, 'c', w / 2 - 0.38, legH + 0.36, -d / 2 + 0.38); p2.rotation.set(-0.3, -0.3, 0);
}

function bookRow(k, w, y, z, d, seed = 1) {
  let x = -w / 2 + 0.03;
  let s = seed;
  const cols = ['#a33', '#36a', '#3a6', '#c93', '#666', '#839', '#eee', '#234'];
  while (x < w / 2 - 0.06) {
    s = (s * 9301 + 49297) % 233280;
    const bw = 0.025 + (s % 30) / 1000, bh = 0.18 + (s % 70) / 1000;
    const m = new THREE.MeshStandardMaterial({ color: cols[s % cols.length], roughness: 0.8 });
    k.box(bw, bh, d, m, x + bw / 2, y, z);
    x += bw + 0.004;
    if (s % 11 === 0) x += 0.08;
  }
}

function cabinet(k, w, h, d, doors, slotBody = 'a', slotHandle = 'metal', y = 0) {
  k.box(w, h, d, slotBody, 0, y, 0);
  const dw = w / doors;
  const lineM = new THREE.MeshStandardMaterial({ color: '#000', transparent: true, opacity: 0.25 });
  for (let i = 1; i < doors; i++) k.box(0.006, h - 0.04, 0.004, lineM, -w / 2 + dw * i, y + 0.02, d / 2 + 0.001);
  for (let i = 0; i < doors; i++) {
    const hx = -w / 2 + dw * i + (i % 2 ? 0.06 : dw - 0.06);
    k.box(0.015, Math.min(0.18, h * 0.4), 0.02, slotHandle, hx, y + h * 0.45, d / 2 + 0.01);
  }
}

function chair(k, w = 0.45, d = 0.48) {
  k.sqlegs(w, d, 0.45, 0.035, 'b');
  k.box(w, 0.05, d, 'b', 0, 0.45, 0);
  k.rbox(w - 0.04, 0.05, d - 0.06, 0.02, 'a', 0, 0.5, 0.01);
  k.box(0.035, 0.45, 0.035, 'b', -w / 2 + 0.05, 0.5, -d / 2 + 0.03);
  k.box(0.035, 0.45, 0.035, 'b', w / 2 - 0.05, 0.5, -d / 2 + 0.03);
  k.rbox(w - 0.06, 0.25, 0.04, 0.015, 'a', 0, 0.68, -d / 2 + 0.03);
}

function tree(k, h, crown, type = 'round') {
  k.cyl(0.08 * h / 5, 0.14 * h / 5, h * 0.55, 'trunk');
  if (type === 'round') {
    k.sph(crown * 0.55, 'leaf', 0, h * 0.62, 0, 1, 0.85, 1);
    k.sph(crown * 0.4, 'leaf2', crown * 0.3, h * 0.72, 0.1, 1, 0.9, 1);
    k.sph(crown * 0.38, 'leaf', -crown * 0.28, h * 0.7, -0.15, 1, 0.9, 1);
    k.sph(crown * 0.35, 'leaf2', 0, h * 0.85, crown * 0.2, 1, 0.8, 1);
  } else if (type === 'pine') {
    for (let i = 0; i < 4; i++) k.cone(crown * 0.5 * (1 - i * 0.2), h * 0.32, i % 2 ? 'leaf2' : 'leaf', 0, h * 0.25 + i * h * 0.17, 0);
  }
}

function palm(k, h) {
  const trunkM = k.mat('trunk');
  for (let i = 0; i < 8; i++) {
    const m = k.cyl(0.12 - i * 0.008, 0.14 - i * 0.008, h / 8, trunkM, Math.sin(i * 0.3) * 0.1, (i * h) / 8, 0, 10);
    m.rotation.z = 0.03;
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const leaf = k.box(0.25, 0.02, 1.6, i % 2 ? 'leaf' : 'leaf2', 0, h, 0);
    leaf.geometry.translate(0, 0, 0.8);
    leaf.position.set(0, h, 0);
    leaf.rotation.set(0.5, a, 0, 'YXZ');
  }
}

function plant(k, h, potR, slot = 'a') {
  k.cyl(potR, potR * 0.75, h * 0.3, slot);
  k.cyl(potR * 0.92, potR * 0.92, 0.02, 'soil', 0, h * 0.29, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = potR * 0.6;
    k.sph(h * 0.18, i % 2 ? 'leaf' : 'leaf2', Math.cos(a) * r, h * (0.5 + (i % 3) * 0.12), Math.sin(a) * r, 0.8, 1.4, 0.8);
  }
  k.sph(h * 0.2, 'leaf', 0, h * 0.85, 0, 0.9, 1.2, 0.9);
}

function lampShade(k, y, r1, r2, h, slot = 'a') {
  const sh = k.cyl(r1, r2, h, new THREE.MeshStandardMaterial({ color: k.colors[slot], roughness: 0.9, side: THREE.DoubleSide, emissive: k.colors[slot], emissiveIntensity: 0.05 }), 0, y, 0);
  sh.geometry = new THREE.CylinderGeometry(r1, r2, h, 24, 1, true);
  sh.material.userData.bulb = true;
  sh.material.userData.shade = true;
  k.sph(Math.min(r1, r2) * 0.45, k.bulb(), 0, y + h * 0.4, 0);
}

// ---------- tomadas e interruptores (padrão brasileiro, espelho 4×2 em pé) ----------
function plate(k) { k.rbox(0.072, 0.118, 0.008, 0.004, 'a', 0, 0, -0.002); }
// cilindro deitado, apontando para a frente (+Z), centrado em (x, y, z)
function zcyl(k, r, len, mat, x, y, z, seg = 20) { const m = k.cyl(r, r, len, mat, x, y - len / 2, z, seg); m.rotation.x = Math.PI / 2; return m; }
function socket(k, x, y) {
  zcyl(k, 0.02, 0.006, 'b', x, y, 0.004, 24);
  zcyl(k, 0.0165, 0.004, k.mat('b', { roughness: 0.95 }), x, y, 0.0055, 24);
  for (const [hx, hy] of [[-0.0095, 0.003], [0.0095, 0.003], [0, -0.007]]) zcyl(k, 0.0024, 0.004, 'black', x + hx, y + hy, 0.007, 10);
}
function rocker(k, y, hh) {
  k.rbox(0.034, hh, 0.008, 0.003, 'b', 0, y - hh / 2, 0.004);
  k.box(0.02, 0.002, 0.002, 'dark', 0, y - 0.001, 0.0085);
}

// Grupo que gira (hélices e pás). world.js procura userData.spin ('y' ou 'z') e gira a cada quadro.
function spinGroup(k, x, y, z, axis, fn) {
  const before = k.g.children.length;
  fn();
  const made = k.g.children.slice(before);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.userData.spin = axis;
  made.forEach((m) => g.add(m));
  k.g.add(g);
  return g;
}

function fanHead(k, x, y, z, R, blades) {
  // grade: aros e raios
  const ringM = k.mat('a', { metalness: 0.4, roughness: 0.4 });
  for (const [r, dz] of [[R, 0], [R * 0.72, 0.035], [R * 0.45, 0.05], [R, -0.06]]) k.torus(r, 0.0035, ringM, x, y, z + dz);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const s = k.box(0.004, R, 0.004, ringM, x + (Math.cos(a) * R) / 2, y - R / 2, z + 0.03);
    s.position.y = y + (Math.sin(a) * R) / 2;
    s.rotation.z = a - Math.PI / 2;
  }
  zcyl(k, 0.035, 0.012, 'c', x, y, z + 0.058);
  spinGroup(k, x, y, z - 0.02, 'z', () => {
    zcyl(k, 0.03, 0.04, 'b', 0, 0, 0);
    const bm = k.mat('b', { transparent: true, opacity: 0.82, side: THREE.DoubleSide });
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2;
      const b = k.sph(R * 0.48, bm, Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, 0, 1, 0.5, 0.06);
      b.rotation.set(0.35, 0, a, 'ZXY');
    }
  });
}

// ---------- cortinas ----------
function drape(k, w, h, mat, x, y, z, folds, amp) {
  const geo = new THREE.PlaneGeometry(w, h, Math.max(8, folds * 8), 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, amp * Math.sin((p.getX(i) / w + 0.5) * folds * Math.PI * 2));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = !mat.transparent;
  m.receiveShadow = true;
  k.g.add(m);
  return m;
}

// o.closed: fechada (cobre toda a largura) ou aberta (panos juntos nas laterais)
function curtain(k, o, { W, H, sheer = false, blackout = false, z = 0, slot = 'a', noRod = false, lining = true }) {
  const closed = !!o.closed;
  if (!noRod) {
    if (blackout) {
      k.box(W + 0.1, 0.035, 0.05, 'b', 0, H - 0.04, z);
    } else {
      const rod = k.cyl(0.013, 0.013, W + 0.2, 'b', 0, 0, z, 12);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, H - 0.05, z);
      for (const s of [-1, 1]) k.sph(0.028, 'b', s * (W / 2 + 0.1), H - 0.05, z);
    }
  }
  const fabric = sheer
    ? k.mat(slot, { transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, roughness: 0.9 })
    : k.mat(slot, { side: THREE.DoubleSide, roughness: 0.95 });
  const ph = H - 0.09;
  const pw = closed ? W / 2 + 0.03 : W * 0.2;
  const folds = Math.max(3, Math.round(pw / (closed ? 0.13 : 0.05)));
  const amp = closed ? 0.025 : 0.04;
  for (const s of [-1, 1]) {
    const cx = s * (closed ? W / 4 : W / 2 - pw / 2);
    drape(k, pw, ph, fabric, cx, 0.02, z, folds, amp);
    if (blackout && lining) drape(k, pw - 0.01, ph - 0.02, k.mat('c', { side: THREE.DoubleSide, roughness: 1 }), cx, 0.03, z - 0.03, folds, amp * 0.8);
  }
}

// ---------- rede de deitar ----------
function rope(k, a, b, r, mat) {
  const d = b.clone().sub(a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), typeof mat === 'string' ? k.mat(mat) : mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true;
  k.g.add(m);
  return m;
}

// o.len: distância entre os ganchos (de parede a parede) · o.hy: altura dos ganchos · o.free: com suporte de madeira
function hammock(k, o) {
  const L = o.len || 3.0;
  const hy = o.hy || 1.75;
  const ropeL = Math.min(0.9, Math.max(0.35, L * 0.2));
  const B = Math.max(0.8, L - 2 * ropeL); // comprimento do pano
  const yEnd = hy - Math.min(0.45, ropeL * 0.6);
  const sag = Math.max(0.05, Math.min(yEnd - 0.4, B * 0.28));
  const Wd = 0.95;
  // pano listrado: textura feita na hora com as cores escolhidas
  const cv = document.createElement('canvas');
  cv.width = 8; cv.height = 64;
  const cx = cv.getContext('2d');
  cx.fillStyle = k.colors.a; cx.fillRect(0, 0, 8, 64);
  cx.fillStyle = k.colors.c; for (const y of [6, 20, 40, 54]) cx.fillRect(0, y, 8, 4);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const cloth = new THREE.MeshStandardMaterial({ color: '#ffffff', map: tex, side: THREE.DoubleSide, roughness: 0.95 });
  cloth.userData.slot = 'a';
  const NU = 28, NV = 12, pos = [], uv = [], idx = [];
  const P = (u, v) => {
    const x = -B / 2 + u * B;
    const s = Math.sin(Math.PI * u);
    const width = 0.12 + (Wd - 0.12) * Math.pow(s, 0.7);
    const yc = yEnd - sag * (1 - (2 * u - 1) ** 2);
    return [x, yc + 0.16 * s * (2 * v - 1) ** 2, (v - 0.5) * width]; // bordas sobem (forma de U)
  };
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { pos.push(...P(i / NU, j / NV)); uv.push(i / NU, j / NV); }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i; idx.push(a, a + 1, a + NU + 1, a + 1, a + NU + 2, a + NU + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, cloth);
  m.castShadow = true; m.receiveShadow = true;
  k.g.add(m);
  // varanda (franja) nas duas bordas
  for (const v of [0, 1]) {
    const fp = [], fi = [];
    for (let i = 0; i <= NU; i++) {
      const [x, y, zz] = P(i / NU, v);
      const out = (v ? 1 : -1) * 0.02;
      fp.push(x, y, zz, x, y - 0.13 * Math.sin((Math.PI * i) / NU), zz + out);
      if (i < NU) { const a = i * 2; fi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.setIndex(fi);
    fg.computeVertexNormals();
    k.g.add(new THREE.Mesh(fg, k.mat('b', { side: THREE.DoubleSide })));
  }
  // cordas em leque, do gancho até a ponta do pano
  for (const s of [-1, 1]) {
    const hook = new THREE.Vector3((s * L) / 2, hy, 0);
    const knot = hook.clone().lerp(new THREE.Vector3((s * B) / 2, yEnd, 0), 0.3);
    rope(k, hook, knot, 0.012, 'b');
    for (let n = 0; n < 7; n++) {
      const [x, y, zz] = P(s < 0 ? 0 : 1, n / 6);
      const end = new THREE.Vector3(x, y, zz);
      end.z = (n / 6 - 0.5) * 0.12;
      rope(k, knot, end, 0.004, 'b');
    }
    if (o.free) {
      // suporte de madeira quando não há duas paredes
      const foot = new THREE.Vector3(s * (L / 2 - 0.55), 0.06, 0);
      rope(k, foot, new THREE.Vector3((s * L) / 2, hy + 0.08, 0), 0.04, 'trunk');
      k.box(0.12, 0.08, 0.7, 'trunk', foot.x, 0, 0);
    } else {
      // gancho chumbado na parede
      k.box(0.02, 0.08, 0.03, 'metal', s * (L / 2 - 0.01), hy - 0.04, 0);
      const t = k.torus(0.025, 0.005, 'metal', s * (L / 2 - 0.035), hy - 0.02, 0);
      t.rotation.y = Math.PI / 2;
    }
  }
  if (o.free) k.box(L - 1.1, 0.08, 0.1, 'trunk', 0, 0.02, 0);
}

// ---------- definições ----------
// wall: fixado na parede | ceiling: preso ao teto | elev: altura padrão do chão
// light: {y, color, intensity, dist} | stairs: corta o piso do andar de cima
export const CATS = [
  { id: 'sala', name: 'Sala', icon: '🛋️' },
  { id: 'cozinha', name: 'Cozinha', icon: '🍳' },
  { id: 'quarto', name: 'Quarto', icon: '🛏️' },
  { id: 'banheiro', name: 'Banheiro', icon: '🛁' },
  { id: 'escritorio', name: 'Escritório', icon: '💻' },
  { id: 'decor', name: 'Decoração', icon: '🖼️' },
  { id: 'luz', name: 'Iluminação', icon: '💡' },
  { id: 'externo', name: 'Externo', icon: '🌳' },
  { id: 'jantar', name: 'Jantar', icon: '🍽️' },
  { id: 'eletrica', name: 'Elétrica', icon: '🔌' },
  { id: 'estrutura', name: 'Estrutura', icon: '🪜' },
  { id: 'meus', name: 'Meus objetos', icon: '📷' },
];

export const ITEMS = [
  // ---- SALA ----
  { id: 'sofa3', name: 'Sofá 3 lugares', cat: 'sala', w: 2.2, d: 0.95, h: 0.85, colors: { a: '#7d8fa6', b: '#4a3222', c: '#efe3cf' }, slots: ['Estofado', 'Pés', 'Almofadas'], build: (k) => sofa(k, 2.2, 0.95, 3) },
  { id: 'sofa2', name: 'Sofá 2 lugares', cat: 'sala', w: 1.65, d: 0.92, h: 0.85, colors: { a: '#b6a48a', b: '#2a2a2a', c: '#d46a4c' }, slots: ['Estofado', 'Pés', 'Almofadas'], build: (k) => sofa(k, 1.65, 0.92, 2) },
  {
    id: 'sofaL', name: 'Sofá de canto (L)', cat: 'sala', w: 2.6, d: 1.7, h: 0.85, colors: { a: '#5f6b73', b: '#2a2a2a', c: '#e9c46a' }, slots: ['Estofado', 'Pés', 'Almofadas'],
    build(k) {
      const g0 = k.g; const sub = new K(k.colors); sofa(sub, 2.6, 0.95, 3); sub.g.position.z = -1.7 / 2 + 0.475; g0.add(sub.g);
      k.rbox(0.95, 0.32, 0.8, 0.04, 'a', 2.6 / 2 - 0.475, 0, 0.45);
      k.rbox(0.9, 0.16, 0.78, 0.06, 'a', 2.6 / 2 - 0.475, 0.32, 0.45);
      k.rbox(0.18, 0.72, 0.8, 0.06, 'a', 2.6 / 2 - 0.09, 0, 0.45);
    },
  },
  {
    id: 'poltrona', name: 'Poltrona', cat: 'sala', w: 0.85, d: 0.85, h: 0.9, colors: { a: '#c0603f', b: '#4a3222', c: '#efe3cf' }, slots: ['Estofado', 'Pés', 'Almofada'],
    build(k) {
      k.legs(0.75, 0.75, 0.15, 0.022, 'b', 0.04);
      k.rbox(0.85, 0.2, 0.85, 0.05, 'a', 0, 0.15, 0);
      k.rbox(0.14, 0.45, 0.85, 0.06, 'a', -0.355, 0.15, 0); k.rbox(0.14, 0.45, 0.85, 0.06, 'a', 0.355, 0.15, 0);
      k.rbox(0.85, 0.75, 0.16, 0.07, 'a', 0, 0.15, -0.345);
      k.rbox(0.56, 0.14, 0.66, 0.06, 'c', 0, 0.35, 0.07);
    },
  },
  { id: 'pufe', name: 'Pufe', cat: 'sala', w: 0.5, d: 0.5, h: 0.42, colors: { a: '#e9c46a', b: '#333333', c: '#ffffff' }, slots: ['Tecido'], build: (k) => { k.cyl(0.25, 0.25, 0.4, 'a', 0, 0, 0, 28); k.torus(0.22, 0.04, 'a', 0, 0.4, 0).rotation.x = Math.PI / 2; } },
  {
    id: 'mesacentro', name: 'Mesa de centro', cat: 'sala', w: 1.1, d: 0.6, h: 0.42, colors: { a: '#8a6340', b: '#222222', c: '#ffffff' }, slots: ['Tampo', 'Pés'], surface: true,
    build(k) { k.rbox(1.1, 0.05, 0.6, 0.01, 'a', 0, 0.37, 0); k.sqlegs(1.0, 0.5, 0.37, 0.04, 'b'); k.box(0.95, 0.02, 0.45, 'a', 0, 0.1, 0); },
  },
  {
    id: 'rack', name: 'Rack de TV', cat: 'sala', w: 1.8, d: 0.45, h: 0.5, colors: { a: '#f2efe9', b: '#9c6b3f', c: '#222222' }, slots: ['Corpo', 'Tampo', 'Puxadores'], surface: true,
    build(k) { k.sqlegs(1.7, 0.4, 0.1, 0.04, 'c'); cabinet(k, 1.8, 0.37, 0.45, 3, 'a', 'c', 0.1); k.box(1.8, 0.03, 0.45, 'b', 0, 0.47, 0); },
  },
  {
    id: 'tv', name: 'TV 55"', cat: 'sala', w: 1.25, d: 0.25, h: 0.78, colors: { a: '#1a1a1a', b: '#333333', c: '#ffffff' }, slots: ['Moldura', 'Base'],
    build(k) { k.box(0.4, 0.02, 0.22, 'b'); k.box(0.06, 0.06, 0.04, 'b', 0, 0.02, -0.02); k.box(1.25, 0.72, 0.05, 'a', 0, 0.06, 0); k.box(1.2, 0.67, 0.005, 'screen', 0, 0.085, 0.026); },
  },
  {
    id: 'tvparede', name: 'TV de parede', cat: 'sala', w: 1.45, d: 0.06, h: 0.84, wall: true, elev: 1.0, colors: { a: '#1a1a1a', b: '#333333', c: '#ffffff' }, slots: ['Moldura'],
    build(k) { k.box(1.45, 0.84, 0.05, 'a'); k.box(1.4, 0.79, 0.005, 'screen', 0, 0.025, 0.026); },
  },
  {
    id: 'estante', name: 'Estante de livros', cat: 'sala', w: 1.0, d: 0.35, h: 2.0, colors: { a: '#8a6340', b: '#8a6340', c: '#ffffff' }, slots: ['Estrutura', 'Prateleiras'],
    build(k) {
      k.box(0.03, 2, 0.35, 'a', -0.485, 0, 0); k.box(0.03, 2, 0.35, 'a', 0.485, 0, 0); k.box(1, 0.03, 0.35, 'a', 0, 1.97, 0); k.box(1, 0.01, 0.35, 'a', 0, 0, -0.17);
      k.box(0.94, 1.97, 0.01, 'a', 0, 0, -0.17);
      for (let i = 0; i < 5; i++) { k.box(0.94, 0.025, 0.33, 'b', 0, i * 0.4, 0); if (i < 5) bookRow(k, 0.94, i * 0.4 + 0.025, 0.02, 0.22, i + 3); }
    },
  },
  {
    id: 'tapete', name: 'Tapete retangular', cat: 'sala', w: 2.0, d: 1.4, h: 0.015, colors: { a: '#c9b79c', b: '#7a5c45', c: '#ffffff' }, slots: ['Centro', 'Borda'], rug: true,
    build(k) { k.box(2, 0.01, 1.4, 'b'); k.box(1.8, 0.012, 1.2, 'a'); },
  },
  {
    id: 'taperedondo', name: 'Tapete redondo', cat: 'sala', w: 1.8, d: 1.8, h: 0.015, colors: { a: '#d8cbb6', b: '#5b6f63', c: '#ffffff' }, slots: ['Centro', 'Borda'], rug: true,
    build(k) { k.cyl(0.9, 0.9, 0.01, 'b', 0, 0, 0, 40); k.cyl(0.78, 0.78, 0.012, 'a', 0, 0, 0, 40); },
  },
  {
    id: 'lareira', name: 'Lareira', cat: 'sala', w: 1.4, d: 0.5, h: 1.15, colors: { a: '#d8d2c8', b: '#2b2b2b', c: '#ffffff' }, slots: ['Revestimento', 'Interior'], light: { y: 0.4, color: '#ff8a3c', intensity: 6, dist: 6 },
    build(k) {
      k.box(1.4, 1.1, 0.5, 'a'); k.box(1.55, 0.06, 0.58, 'a', 0, 1.1, 0);
      k.box(0.8, 0.6, 0.05, 'b', 0, 0.15, 0.23);
      for (let i = 0; i < 3; i++) k.cone(0.09, 0.28 - i * 0.05, 'fire', -0.15 + i * 0.15, 0.17, 0.2);
      const glow = k.sph(0.05, k.bulb(), 0, 0.3, 0.2); glow.visible = false;
    },
  },
  {
    id: 'aparador', name: 'Aparador', cat: 'sala', w: 1.4, d: 0.4, h: 0.8, colors: { a: '#5c3d24', b: '#c9a227', c: '#ffffff' }, slots: ['Madeira', 'Puxadores'], surface: true,
    build(k) { k.sqlegs(1.3, 0.35, 0.15, 0.035, 'a'); cabinet(k, 1.4, 0.65, 0.4, 2, 'a', 'b', 0.15); },
  },
  // ---- COZINHA ----
  {
    id: 'geladeira', name: 'Geladeira', cat: 'cozinha', w: 0.75, d: 0.72, h: 1.85, colors: { a: '#e9ecef', b: '#9aa0a6', c: '#ffffff' }, slots: ['Corpo', 'Puxadores'],
    build(k) {
      k.rbox(0.75, 1.85, 0.7, 0.02, 'a');
      k.box(0.74, 0.008, 0.01, 'dark', 0, 1.25, 0.351);
      k.box(0.025, 0.4, 0.04, 'b', -0.3, 1.32, 0.37); k.box(0.025, 0.6, 0.04, 'b', -0.3, 0.5, 0.37);
    },
  },
  {
    id: 'fogao', name: 'Fogão', cat: 'cozinha', w: 0.76, d: 0.65, h: 0.92, colors: { a: '#d9dcdf', b: '#1a1a1a', c: '#ffffff' }, slots: ['Corpo', 'Mesa'],
    build(k) {
      k.box(0.76, 0.88, 0.63, 'a'); k.box(0.76, 0.02, 0.63, 'b', 0, 0.88, 0);
      for (const [x, z] of [[-0.18, -0.15], [0.18, -0.15], [-0.18, 0.13], [0.18, 0.13]]) k.cyl(0.07, 0.07, 0.02, 'dark', x, 0.9, z);
      k.box(0.6, 0.4, 0.01, 'glass', 0, 0.2, 0.316); k.box(0.55, 0.025, 0.03, 'metal', 0, 0.64, 0.33);
      for (let i = 0; i < 5; i++) k.cyl(0.02, 0.02, 0.03, 'black', -0.24 + i * 0.12, 0.74, 0.32).rotation.x = Math.PI / 2;
      k.box(0.76, 0.12, 0.03, 'a', 0, 0.9, -0.3);
    },
  },
  {
    id: 'pia', name: 'Bancada com pia', cat: 'cozinha', w: 1.2, d: 0.6, h: 0.92, colors: { a: '#f2efe9', b: '#3b3b3b', c: '#b9bec4' }, slots: ['Armário', 'Bancada', 'Metais'], surface: true,
    build(k) {
      k.box(1.16, 0.1, 0.52, 'dark', 0, 0, -0.02); cabinet(k, 1.2, 0.78, 0.58, 2, 'a', 'c', 0.1);
      k.box(1.2, 0.04, 0.6, 'b', 0, 0.88, 0);
      k.box(0.55, 0.005, 0.38, 'chrome', 0.15, 0.921, 0.02);
      k.box(0.5, 0.02, 0.33, 'dark', 0.15, 0.9, 0.02);
      k.cyl(0.015, 0.015, 0.3, 'chrome', 0.15, 0.92, -0.22); k.box(0.03, 0.03, 0.18, 'chrome', 0.15, 1.2, -0.14);
    },
  },
  {
    id: 'bancada', name: 'Bancada (armário)', cat: 'cozinha', w: 0.8, d: 0.6, h: 0.92, colors: { a: '#f2efe9', b: '#3b3b3b', c: '#b9bec4' }, slots: ['Armário', 'Bancada', 'Puxadores'], surface: true,
    build(k) { k.box(0.76, 0.1, 0.52, 'dark', 0, 0, -0.02); cabinet(k, 0.8, 0.78, 0.58, 2, 'a', 'c', 0.1); k.box(0.8, 0.04, 0.6, 'b', 0, 0.88, 0); },
  },
  {
    id: 'aereo', name: 'Armário aéreo', cat: 'cozinha', w: 1.0, d: 0.35, h: 0.7, wall: true, elev: 1.5, colors: { a: '#f2efe9', b: '#b9bec4', c: '#ffffff' }, slots: ['Armário', 'Puxadores'], surface: true,
    build(k) { cabinet(k, 1.0, 0.7, 0.35, 2, 'a', 'b'); },
  },
  {
    id: 'ilha', name: 'Ilha de cozinha', cat: 'cozinha', w: 1.8, d: 0.95, h: 0.92, colors: { a: '#2f4f4f', b: '#efefef', c: '#c9a227' }, slots: ['Armário', 'Tampo', 'Puxadores'], surface: true,
    build(k) { cabinet(k, 1.6, 0.86, 0.6, 3, 'a', 'c'); k.box(1.8, 0.05, 0.95, 'b', 0, 0.87, 0.1); },
  },
  {
    id: 'microondas', name: 'Micro-ondas', cat: 'cozinha', w: 0.5, d: 0.38, h: 0.3, colors: { a: '#e9ecef', b: '#1a1a1a', c: '#ffffff' }, slots: ['Corpo', 'Porta'],
    build(k) { k.rbox(0.5, 0.3, 0.38, 0.01, 'a'); k.box(0.34, 0.24, 0.005, 'b', -0.06, 0.03, 0.19); k.box(0.08, 0.22, 0.005, 'dark', 0.19, 0.04, 0.19); },
  },
  {
    id: 'banqueta', name: 'Banqueta alta', cat: 'cozinha', w: 0.4, d: 0.4, h: 0.75, colors: { a: '#c0603f', b: '#222222', c: '#ffffff' }, slots: ['Assento', 'Estrutura'],
    build(k) { k.cyl(0.02, 0.02, 0.7, 'b'); k.cyl(0.2, 0.22, 0.02, 'b'); k.torus(0.15, 0.012, 'b', 0, 0.28, 0).rotation.x = Math.PI / 2; k.cyl(0.19, 0.19, 0.06, 'a', 0, 0.7, 0, 24); },
  },
  {
    id: 'mesajantar', name: 'Mesa de jantar 6 lugares', cat: 'jantar', w: 1.6, d: 0.9, h: 0.76, colors: { a: '#8a6340', b: '#5c3d24', c: '#ffffff' }, slots: ['Tampo', 'Pés'], surface: true,
    build(k) { k.rbox(1.6, 0.05, 0.9, 0.01, 'a', 0, 0.71, 0); k.sqlegs(1.5, 0.8, 0.71, 0.06, 'b'); },
  },
  {
    id: 'conjjantar', name: 'Conjunto jantar (6 lugares)', cat: 'jantar', w: 2.0, d: 1.9, h: 0.9, colors: { a: '#d8cbb6', b: '#5c3d24', c: '#ffffff' }, slots: ['Assentos', 'Madeira'], surface: true,
    build(k) {
      k.rbox(1.8, 0.05, 0.95, 0.01, 'b', 0, 0.71, 0); k.sqlegs(1.7, 0.85, 0.71, 0.06, 'b');
      for (const [x, z, r] of [[-0.55, 0.62, Math.PI], [0, 0.62, Math.PI], [0.55, 0.62, Math.PI], [-0.55, -0.62, 0], [0, -0.62, 0], [0.55, -0.62, 0]]) {
        const s = new K(k.colors); chair(s); s.g.position.set(x, 0, z); s.g.rotation.y = r; k.g.add(s.g);
      }
    },
  },
  {
    id: 'mesaredonda', name: 'Mesa redonda', cat: 'jantar', w: 1.1, d: 1.1, h: 0.76, colors: { a: '#f2efe9', b: '#222222', c: '#ffffff' }, slots: ['Tampo', 'Base'], surface: true,
    build(k) { k.cyl(0.55, 0.55, 0.04, 'a', 0, 0.72, 0, 36); k.cyl(0.04, 0.05, 0.72, 'b'); k.cyl(0.3, 0.32, 0.03, 'b'); },
  },
  { id: 'cadeira', name: 'Cadeira simples', cat: 'jantar', w: 0.45, d: 0.5, h: 0.95, colors: { a: '#d8cbb6', b: '#5c3d24', c: '#ffffff' }, slots: ['Assento', 'Madeira'], build: (k) => chair(k) },
  {
    id: 'lavar', name: 'Máquina de lavar', cat: 'cozinha', w: 0.6, d: 0.62, h: 0.85, colors: { a: '#f4f4f4', b: '#9aa0a6', c: '#ffffff' }, slots: ['Corpo', 'Detalhes'],
    build(k) { k.rbox(0.6, 0.85, 0.6, 0.015, 'a'); k.torus(0.17, 0.03, 'b', 0, 0.4, 0.3); k.cyl(0.16, 0.16, 0.01, 'glass', 0, 0.4, 0.3).rotation.x = Math.PI / 2; k.box(0.5, 0.06, 0.01, 'dark', 0, 0.74, 0.3); },
  },
  // ---- QUARTO ----
  {
    id: 'camacasal', name: 'Cama de casal', cat: 'quarto', w: 1.65, d: 2.1, h: 1.05, colors: { a: '#e7edf3', b: '#6b4a2f', c: '#ffffff' }, slots: ['Colcha', 'Cabeceira', 'Travesseiros'],
    build(k) {
      k.box(1.65, 0.3, 2.05, 'b', 0, 0.05, 0.02); k.sqlegs(1.6, 2.0, 0.05, 0.06, 'b');
      k.rbox(1.6, 0.25, 1.98, 0.05, 'white', 0, 0.33, 0.04);
      k.rbox(1.66, 0.08, 1.5, 0.04, 'a', 0, 0.55, 0.3);
      k.rbox(1.62, 0.06, 0.25, 0.03, 'a', 0, 0.53, 1.0);
      k.rbox(1.65, 1.05, 0.08, 0.02, 'b', 0, 0, -1.02);
      k.rbox(0.62, 0.14, 0.38, 0.06, 'c', -0.38, 0.6, -0.72).rotation.x = -0.2; k.rbox(0.62, 0.14, 0.38, 0.06, 'c', 0.38, 0.6, -0.72).rotation.x = -0.2;
    },
  },
  {
    id: 'camasolteiro', name: 'Cama de solteiro', cat: 'quarto', w: 0.95, d: 2.0, h: 0.9, colors: { a: '#9fc5e8', b: '#f2efe9', c: '#ffffff' }, slots: ['Colcha', 'Estrutura', 'Travesseiro'],
    build(k) {
      k.box(0.95, 0.28, 1.95, 'b', 0, 0.05, 0.02); k.sqlegs(0.9, 1.9, 0.05, 0.05, 'b');
      k.rbox(0.9, 0.22, 1.9, 0.05, 'white', 0, 0.3, 0.04);
      k.rbox(0.96, 0.08, 1.45, 0.04, 'a', 0, 0.5, 0.28);
      k.rbox(0.95, 0.9, 0.06, 0.02, 'b', 0, 0, -0.97);
      k.rbox(0.6, 0.13, 0.36, 0.06, 'c', 0, 0.54, -0.7).rotation.x = -0.2;
    },
  },
  {
    id: 'beliche', name: 'Beliche', cat: 'quarto', w: 1.0, d: 2.0, h: 1.7, colors: { a: '#f4a261', b: '#f2efe9', c: '#2a9d8f' }, slots: ['Colcha baixo', 'Estrutura', 'Colcha cima'],
    build(k) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.06, 1.7, 0.06, 'b', sx * 0.47, 0, sz * 0.97);
      k.box(1.0, 0.08, 2.0, 'b', 0, 0.2, 0); k.rbox(0.92, 0.16, 1.92, 0.04, 'a', 0, 0.28, 0);
      k.box(1.0, 0.08, 2.0, 'b', 0, 1.1, 0); k.rbox(0.92, 0.16, 1.92, 0.04, 'c', 0, 1.18, 0);
      k.box(1.0, 0.18, 0.04, 'b', 0, 1.42, 0.97); k.box(1.0, 0.18, 0.04, 'b', 0, 1.42, -0.97);
      for (let i = 0; i < 4; i++) k.box(0.4, 0.03, 0.03, 'b', 0.25, 0.35 + i * 0.25, 1.0);
    },
  },
  {
    id: 'criado', name: 'Criado-mudo', cat: 'quarto', w: 0.5, d: 0.4, h: 0.55, colors: { a: '#6b4a2f', b: '#c9a227', c: '#ffffff' }, slots: ['Madeira', 'Puxador'], surface: true,
    build(k) { k.sqlegs(0.46, 0.36, 0.12, 0.03, 'a'); k.box(0.5, 0.43, 0.4, 'a', 0, 0.12, 0); k.box(0.48, 0.005, 0.01, 'dark', 0, 0.34, 0.2); k.box(0.12, 0.015, 0.02, 'b', 0, 0.25, 0.21); k.box(0.12, 0.015, 0.02, 'b', 0, 0.45, 0.21); },
  },
  {
    id: 'guardaroupa', name: 'Guarda-roupa', cat: 'quarto', w: 1.8, d: 0.6, h: 2.2, colors: { a: '#f2efe9', b: '#9aa0a6', c: '#ffffff' }, slots: ['Corpo', 'Puxadores'],
    build(k) { k.box(1.76, 0.08, 0.56, 'dark'); cabinet(k, 1.8, 2.12, 0.6, 3, 'a', 'b', 0.08); },
  },
  {
    id: 'comoda', name: 'Cômoda', cat: 'quarto', w: 1.0, d: 0.5, h: 0.88, colors: { a: '#e9e4da', b: '#5c3d24', c: '#ffffff' }, slots: ['Corpo', 'Puxadores'], surface: true,
    build(k) {
      k.sqlegs(0.95, 0.45, 0.12, 0.035, 'b'); k.box(1, 0.76, 0.5, 'a', 0, 0.12, 0);
      for (let i = 0; i < 4; i++) { k.box(0.98, 0.006, 0.01, 'dark', 0, 0.12 + i * 0.19, 0.25); k.box(0.2, 0.02, 0.02, 'b', 0, 0.22 + i * 0.19, 0.26); }
    },
  },
  {
    id: 'berco', name: 'Berço', cat: 'quarto', w: 0.72, d: 1.3, h: 0.95, colors: { a: '#ffffff', b: '#f7d6e0', c: '#ffffff' }, slots: ['Estrutura', 'Colchão'],
    build(k) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, 0.95, 0.05, 'a', sx * 0.335, 0, sz * 0.625);
      k.box(0.7, 0.04, 1.28, 'a', 0, 0.3, 0); k.rbox(0.64, 0.1, 1.22, 0.03, 'b', 0, 0.34, 0);
      for (const sx of [-1, 1]) { k.box(0.03, 0.03, 1.25, 'a', sx * 0.335, 0.9, 0); for (let i = 0; i < 12; i++) k.box(0.02, 0.55, 0.02, 'a', sx * 0.335, 0.34, -0.55 + i * 0.1); }
      for (const sz of [-1, 1]) k.box(0.7, 0.6, 0.03, 'a', 0, 0.34, sz * 0.625);
    },
  },
  {
    id: 'penteadeira', name: 'Penteadeira', cat: 'quarto', w: 1.0, d: 0.45, h: 1.5, colors: { a: '#ffffff', b: '#c9a227', c: '#ffffff' }, slots: ['Corpo', 'Detalhes'],
    build(k) { k.sqlegs(1.0, 0.45, 0.72, 0.04, 'a'); k.box(1.0, 0.06, 0.45, 'a', 0, 0.72, 0); k.box(0.6, 0.6, 0.02, 'b', 0, 0.8, -0.2); k.box(0.55, 0.55, 0.005, 'mirror', 0, 0.825, -0.188); },
  },
  // ---- BANHEIRO ----
  {
    id: 'vaso', name: 'Vaso sanitário', cat: 'banheiro', w: 0.4, d: 0.68, h: 0.78, colors: { a: '#fbfbfb', b: '#fbfbfb', c: '#ffffff' }, slots: ['Louça', 'Assento'],
    build(k) {
      k.cyl(0.13, 0.11, 0.38, 'a', 0, 0, 0.05); k.sph(0.19, 'a', 0, 0.38, 0.07, 1, 0.35, 1.25);
      k.cyl(0.2, 0.2, 0.03, 'b', 0, 0.4, 0.07).scale.z = 1.25;
      k.rbox(0.38, 0.38, 0.17, 0.03, 'a', 0, 0.38, -0.25);
    },
  },
  {
    id: 'piabanho', name: 'Pia com gabinete', cat: 'banheiro', w: 0.8, d: 0.48, h: 0.88, colors: { a: '#6b4a2f', b: '#fbfbfb', c: '#e4e8ec' }, slots: ['Gabinete', 'Cuba', 'Metais'],
    build(k) {
      cabinet(k, 0.8, 0.7, 0.46, 2, 'a', 'c', 0.12); k.box(0.8, 0.04, 0.48, 'b', 0, 0.82, 0);
      k.cyl(0.18, 0.15, 0.1, 'b', 0, 0.86, 0.02, 28); k.cyl(0.16, 0.16, 0.002, 'white', 0, 0.96, 0.02);
      k.cyl(0.012, 0.012, 0.22, 'c', 0, 0.86, -0.17); k.box(0.02, 0.02, 0.1, 'c', 0, 1.06, -0.13);
    },
  },
  {
    id: 'box', name: 'Box com chuveiro', cat: 'banheiro', w: 0.95, d: 0.95, h: 2.05, colors: { a: '#e4e8ec', b: '#f2f2f2', c: '#ffffff' }, slots: ['Metais', 'Piso'],
    build(k) {
      k.box(0.95, 0.05, 0.95, 'b'); k.box(0.94, 1.9, 0.01, 'glass', 0, 0.05, 0.47); k.box(0.01, 1.9, 0.94, 'glass', 0.47, 0.05, 0);
      k.box(0.95, 0.02, 0.02, 'a', 0, 1.95, 0.47); k.box(0.02, 0.02, 0.95, 'a', 0.47, 1.95, 0);
      k.cyl(0.012, 0.012, 0.35, 'a', -0.4, 1.7, -0.4); k.cyl(0.1, 0.1, 0.02, 'a', -0.32, 2.03, -0.32);
      k.box(0.02, 0.02, 0.13, 'a', -0.38, 2.04, -0.38).rotation.y = Math.PI / 4;
    },
  },
  {
    id: 'banheira', name: 'Banheira', cat: 'banheiro', w: 1.7, d: 0.8, h: 0.58, colors: { a: '#fbfbfb', b: '#e4e8ec', c: '#ffffff' }, slots: ['Louça', 'Metais'],
    build(k) {
      k.rbox(1.7, 0.55, 0.8, 0.08, 'a'); k.rbox(1.5, 0.05, 0.6, 0.05, 'water', 0, 0.42, 0);
      k.cyl(0.012, 0.012, 0.2, 'b', -0.78, 0.55, 0); k.box(0.1, 0.02, 0.02, 'b', -0.73, 0.74, 0);
    },
  },
  {
    id: 'espelho', name: 'Espelho', cat: 'banheiro', w: 0.65, d: 0.03, h: 0.85, wall: true, elev: 1.15, colors: { a: '#c9a227', b: '#ffffff', c: '#ffffff' }, slots: ['Moldura'],
    build(k) { k.box(0.65, 0.85, 0.02, 'a'); k.box(0.58, 0.78, 0.005, 'mirror', 0, 0.035, 0.012); },
  },
  {
    id: 'toalheiro', name: 'Toalheiro com toalha', cat: 'banheiro', w: 0.6, d: 0.1, h: 0.6, wall: true, elev: 1.0, colors: { a: '#e4e8ec', b: '#8fdcd0', c: '#ffffff' }, slots: ['Barra', 'Toalha'],
    build(k) { k.cyl(0.012, 0.012, 0.6, 'a', 0, 0.5, 0.06).rotation.z = Math.PI / 2; k.g.children[0].position.set(0, 0.55, 0.06); k.box(0.42, 0.5, 0.03, 'b', 0, 0.06, 0.06); },
  },
  // ---- ESCRITÓRIO ----
  {
    id: 'escrivaninha', name: 'Escrivaninha', cat: 'escritorio', w: 1.2, d: 0.6, h: 0.75, colors: { a: '#f2efe9', b: '#222222', c: '#ffffff' }, slots: ['Tampo', 'Pés'], surface: true,
    build(k) { k.box(1.2, 0.03, 0.6, 'a', 0, 0.72, 0); k.sqlegs(1.15, 0.55, 0.72, 0.04, 'b'); k.box(0.4, 0.45, 0.55, 'a', 0.38, 0.27, 0); },
  },
  {
    id: 'cadeiraesc', name: 'Cadeira de escritório', cat: 'escritorio', w: 0.62, d: 0.62, h: 1.05, colors: { a: '#2b2b2b', b: '#555555', c: '#ffffff' }, slots: ['Estofado', 'Base'],
    build(k) {
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const leg = k.box(0.3, 0.03, 0.04, 'b', Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15); leg.rotation.y = -a; k.sph(0.03, 'black', Math.cos(a) * 0.29, 0.03, Math.sin(a) * 0.29); }
      k.cyl(0.025, 0.025, 0.38, 'b', 0, 0.08, 0); k.rbox(0.52, 0.08, 0.5, 0.03, 'a', 0, 0.45, 0.02);
      k.rbox(0.48, 0.55, 0.06, 0.03, 'a', 0, 0.52, -0.25).rotation.x = -0.12;
    },
  },
  {
    id: 'notebook', name: 'Notebook', cat: 'escritorio', w: 0.34, d: 0.25, h: 0.23, colors: { a: '#9aa0a6', b: '#222222', c: '#ffffff' }, slots: ['Carcaça'],
    build(k) { k.box(0.34, 0.015, 0.24, 'a'); const s = k.box(0.34, 0.22, 0.008, 'a', 0, 0.015, -0.12); s.rotation.x = -0.25; const sc = k.box(0.31, 0.19, 0.002, 'screen', 0, 0.03, -0.112); sc.rotation.x = -0.25; },
  },
  {
    id: 'computador', name: 'Monitor + teclado', cat: 'escritorio', w: 0.6, d: 0.3, h: 0.45, colors: { a: '#1a1a1a', b: '#e4e8ec', c: '#ffffff' }, slots: ['Monitor', 'Teclado'],
    build(k) { k.box(0.2, 0.01, 0.16, 'a', 0, 0, -0.08); k.box(0.04, 0.12, 0.03, 'a', 0, 0.01, -0.1); k.box(0.6, 0.34, 0.03, 'a', 0, 0.11, -0.1); k.box(0.57, 0.31, 0.002, 'screen', 0, 0.125, -0.084); k.box(0.42, 0.015, 0.13, 'b', 0, 0, 0.08); },
  },
  {
    id: 'arquivo', name: 'Gaveteiro', cat: 'escritorio', w: 0.42, d: 0.5, h: 0.62, colors: { a: '#5f6b73', b: '#e4e8ec', c: '#ffffff' }, slots: ['Corpo', 'Puxadores'], surface: true,
    build(k) { k.box(0.42, 0.6, 0.5, 'a', 0, 0.02, 0); for (let i = 0; i < 3; i++) { k.box(0.4, 0.005, 0.01, 'dark', 0, 0.22 + i * 0.19, 0.25); k.box(0.12, 0.015, 0.02, 'b', 0, 0.14 + i * 0.19, 0.26); } k.legs(0.36, 0.42, 0.02, 0.02, 'black'); },
  },
  // ---- DECORAÇÃO ----
  {
    id: 'quadro', name: 'Quadro', cat: 'decor', w: 0.9, d: 0.04, h: 0.65, wall: true, elev: 1.35, colors: { a: '#e76f51', b: '#264653', c: '#2a2a2a' }, slots: ['Cor 1', 'Cor 2', 'Moldura'],
    build(k) {
      k.box(0.9, 0.65, 0.03, 'c'); k.box(0.84, 0.59, 0.005, 'white', 0, 0.03, 0.016);
      k.box(0.42, 0.59, 0.006, 'a', -0.21, 0.03, 0.017); k.cyl(0.13, 0.13, 0.007, 'b', 0.14, 0.38, 0.017).rotation.x = Math.PI / 2;
    },
  },
  {
    id: 'relogio', name: 'Relógio de parede', cat: 'decor', w: 0.4, d: 0.05, h: 0.4, wall: true, elev: 1.9, colors: { a: '#2a2a2a', b: '#ffffff', c: '#ffffff' }, slots: ['Aro', 'Fundo'],
    build(k) {
      const r = k.cyl(0.2, 0.2, 0.04, 'a', 0, 0.2, 0, 32); r.rotation.x = Math.PI / 2; r.position.set(0, 0.2, 0);
      const f = k.cyl(0.18, 0.18, 0.042, 'b', 0, 0.2, 0, 32); f.rotation.x = Math.PI / 2; f.position.set(0, 0.2, 0.002);
      k.box(0.01, 0.13, 0.005, 'black', 0, 0.2, 0.025).rotation.z = 0.6; k.box(0.012, 0.09, 0.005, 'black', 0, 0.2, 0.026).rotation.z = -1.4;
    },
  },
  {
    id: 'prateleira', name: 'Prateleira com objetos', cat: 'decor', w: 1.0, d: 0.25, h: 0.35, wall: true, elev: 1.5, colors: { a: '#8a6340', b: '#3fb8a8', c: '#ffffff' }, slots: ['Madeira', 'Vaso'], surface: true,
    build(k) { k.box(1.0, 0.03, 0.25, 'a'); bookRow(k, 0.45, 0.03, 0, 0.18, 7); k.g.children.slice(1).forEach((m) => (m.position.x -= 0.25)); k.cyl(0.05, 0.04, 0.16, 'b', 0.3, 0.03, 0); },
  },
  { id: 'vasodecor', name: 'Vaso decorativo', cat: 'decor', w: 0.25, d: 0.25, h: 0.4, colors: { a: '#3fb8a8', b: '#ffffff', c: '#ffffff' }, slots: ['Vaso'], build: (k) => { k.cyl(0.07, 0.06, 0.05, 'a'); k.sph(0.11, 'a', 0, 0.16, 0, 1, 1.1, 1); k.cyl(0.04, 0.06, 0.14, 'a', 0, 0.26, 0); } },
  { id: 'planta', name: 'Planta grande', cat: 'decor', w: 0.6, d: 0.6, h: 1.4, colors: { a: '#e8dcc8', b: '#ffffff', c: '#ffffff' }, slots: ['Vaso'], build: (k) => plant(k, 1.4, 0.24) },
  { id: 'plantap', name: 'Planta pequena', cat: 'decor', w: 0.3, d: 0.3, h: 0.45, colors: { a: '#c0603f', b: '#ffffff', c: '#ffffff' }, slots: ['Vaso'], build: (k) => plant(k, 0.45, 0.11) },
  {
    id: 'cortina', name: 'Cortina de tecido', cat: 'decor', w: 1.8, d: 0.14, h: 2.5, wall: true, elev: 0.02, colors: { a: '#e9e4da', b: '#2a2a2a', c: '#ffffff' }, slots: ['Tecido', 'Varão'],
    build(k) {
      const rod = k.cyl(0.015, 0.015, 1.9, 'b'); rod.rotation.z = Math.PI / 2; rod.position.set(0, 2.45, 0.05);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.cyl(0.05, 0.06, 2.4, 'a', s * (0.62 + i * 0.06) - s * 0.25, 0, 0.05 + (i % 2) * 0.03, 10);
    },
  },
  {
    id: 'livros', name: 'Pilha de livros', cat: 'decor', w: 0.3, d: 0.22, h: 0.15, colors: { a: '#a33333', b: '#3366aa', c: '#e9c46a' }, slots: ['Livro 1', 'Livro 2', 'Livro 3'],
    build(k) { k.box(0.28, 0.05, 0.2, 'a'); k.box(0.25, 0.04, 0.18, 'b', 0.01, 0.05, 0).rotation.y = 0.2; k.box(0.24, 0.05, 0.19, 'c', -0.01, 0.09, 0).rotation.y = -0.1; },
  },
  // ---- ILUMINAÇÃO ----
  {
    id: 'luminariape', name: 'Luminária de pé', cat: 'luz', w: 0.42, d: 0.42, h: 1.7, colors: { a: '#f4efe6', b: '#2a2a2a', c: '#ffffff' }, slots: ['Cúpula', 'Haste'], light: { y: 1.45, color: '#ffd9a0', intensity: 5, dist: 7 },
    build(k) { k.cyl(0.16, 0.18, 0.03, 'b'); k.cyl(0.015, 0.015, 1.4, 'b', 0, 0.03, 0); lampShade(k, 1.3, 0.13, 0.21, 0.32); },
  },
  {
    id: 'abajur', name: 'Abajur', cat: 'luz', w: 0.3, d: 0.3, h: 0.5, colors: { a: '#f4efe6', b: '#c9a227', c: '#ffffff' }, slots: ['Cúpula', 'Base'], light: { y: 0.38, color: '#ffd9a0', intensity: 3, dist: 5 },
    build(k) { k.sph(0.09, 'b', 0, 0.1, 0, 1, 1.1, 1); k.cyl(0.01, 0.01, 0.14, 'b', 0, 0.18, 0); lampShade(k, 0.28, 0.09, 0.15, 0.2); },
  },
  {
    id: 'pendente', name: 'Pendente', cat: 'luz', w: 0.4, d: 0.4, h: 0.8, ceiling: true, colors: { a: '#2a2a2a', b: '#2a2a2a', c: '#ffffff' }, slots: ['Cúpula', 'Fio'], light: { y: 0.1, color: '#ffe2b0', intensity: 6, dist: 8 },
    build(k) {
      k.cyl(0.004, 0.004, 0.55, 'b', 0, 0.25, 0); k.cyl(0.05, 0.05, 0.02, 'b', 0, 0.78, 0);
      const s = k.cone(0.2, 0.22, new THREE.MeshStandardMaterial({ color: k.colors.a, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }), 0, 0.04, 0, 28);
      s.geometry = new THREE.ConeGeometry(0.2, 0.22, 28, 1, true);
      k.sph(0.06, k.bulb(), 0, 0.12, 0);
    },
  },
  {
    id: 'lustre', name: 'Lustre', cat: 'luz', w: 0.8, d: 0.8, h: 0.7, ceiling: true, colors: { a: '#c9a227', b: '#ffffff', c: '#ffffff' }, slots: ['Metal', 'Cúpulas'], light: { y: 0.2, color: '#ffe2b0', intensity: 8, dist: 9 },
    build(k) {
      k.cyl(0.006, 0.006, 0.4, 'a', 0, 0.3, 0); k.torus(0.32, 0.012, 'a', 0, 0.3, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.cyl(0.006, 0.006, 0.08, 'a', Math.cos(a) * 0.32, 0.3, Math.sin(a) * 0.32);
        k.sph(0.045, k.bulb(), Math.cos(a) * 0.32, 0.42, Math.sin(a) * 0.32, 1, 1.4, 1);
      }
      k.sph(0.06, 'a', 0, 0.3, 0);
    },
  },
  {
    id: 'plafon', name: 'Plafon (luz de teto)', cat: 'luz', w: 0.45, d: 0.45, h: 0.1, ceiling: true, colors: { a: '#ffffff', b: '#ffffff', c: '#ffffff' }, slots: ['Corpo'], light: { y: 0.0, color: '#fff2dd', intensity: 7, dist: 9 },
    build(k) { k.cyl(0.22, 0.2, 0.06, 'a', 0, 0.04, 0, 32); k.sph(0.19, k.bulb(), 0, 0.04, 0, 1, 0.18, 1); },
  },
  {
    id: 'arandela', name: 'Arandela', cat: 'luz', w: 0.2, d: 0.15, h: 0.3, wall: true, elev: 1.8, colors: { a: '#2a2a2a', b: '#ffffff', c: '#ffffff' }, slots: ['Corpo'], light: { y: 0.15, color: '#ffd9a0', intensity: 3, dist: 5 },
    build(k) { k.box(0.1, 0.2, 0.02, 'a', 0, 0.05, -0.065); k.cyl(0.06, 0.05, 0.22, 'a', 0, 0.04, 0.0, 20); k.sph(0.045, k.bulb(), 0, 0.27, 0); },
  },
  {
    id: 'poste', name: 'Poste de jardim', cat: 'luz', w: 0.3, d: 0.3, h: 3.0, colors: { a: '#2a2a2a', b: '#ffffff', c: '#ffffff' }, slots: ['Metal'], light: { y: 2.8, color: '#ffe6b8', intensity: 10, dist: 12 },
    build(k) { k.cyl(0.1, 0.12, 0.2, 'a'); k.cyl(0.04, 0.05, 2.6, 'a', 0, 0.2, 0); k.cyl(0.14, 0.1, 0.35, k.bulb(), 0, 2.6, 0, 8); k.cone(0.2, 0.15, 'a', 0, 2.95, 0, 8); },
  },
  // ---- EXTERNO ----
  { id: 'arvore', name: 'Árvore', cat: 'externo', w: 3, d: 3, h: 5.5, colors: { a: '#3f7f34', b: '#6b4a2f', c: '#ffffff' }, slots: [], build: (k) => tree(k, 5.5, 3.2) },
  { id: 'pinheiro', name: 'Pinheiro', cat: 'externo', w: 2.2, d: 2.2, h: 6, colors: { a: '#3f7f34', b: '#6b4a2f', c: '#ffffff' }, slots: [], build: (k) => tree(k, 6, 2.4, 'pine') },
  { id: 'palmeira', name: 'Palmeira', cat: 'externo', w: 3, d: 3, h: 5.5, colors: { a: '#3f7f34', b: '#6b4a2f', c: '#ffffff' }, slots: [], build: (k) => palm(k, 5) },
  {
    id: 'arbusto', name: 'Arbusto', cat: 'externo', w: 1.0, d: 1.0, h: 0.9, colors: { a: '#3f7f34', b: '#ffffff', c: '#ffffff' }, slots: [],
    build(k) { k.sph(0.45, 'leaf', 0, 0.4, 0, 1, 0.85, 1); k.sph(0.32, 'leaf2', 0.2, 0.55, 0.1); k.sph(0.3, 'leaf', -0.2, 0.5, -0.1); },
  },
  {
    id: 'canteiro', name: 'Canteiro de flores', cat: 'externo', w: 1.2, d: 0.45, h: 0.45, colors: { a: '#9a9a9a', b: '#e63973', c: '#f5cc30' }, slots: ['Floreira', 'Flores 1', 'Flores 2'],
    build(k) {
      k.box(1.2, 0.25, 0.45, 'a'); k.box(1.12, 0.02, 0.37, 'soil', 0, 0.24, 0);
      for (let i = 0; i < 9; i++) { k.sph(0.07, 'leaf', -0.48 + i * 0.12, 0.3, (i % 2) * 0.1 - 0.05); k.sph(0.04, i % 2 ? 'b' : 'c', -0.48 + i * 0.12, 0.38, (i % 2) * 0.1 - 0.05); }
    },
  },
  {
    id: 'bancojardim', name: 'Banco de jardim', cat: 'externo', w: 1.5, d: 0.62, h: 0.85, colors: { a: '#9c6b3f', b: '#2a2a2a', c: '#ffffff' }, slots: ['Madeira', 'Ferro'],
    build(k) {
      for (const sx of [-1, 1]) { k.box(0.05, 0.45, 0.55, 'b', sx * 0.68, 0, 0); k.box(0.05, 0.45, 0.05, 'b', sx * 0.68, 0.42, -0.25); }
      for (let i = 0; i < 4; i++) k.box(1.5, 0.03, 0.11, 'a', 0, 0.44, -0.2 + i * 0.13);
      for (let i = 0; i < 3; i++) k.box(1.5, 0.1, 0.03, 'a', 0, 0.55 + i * 0.12, -0.27);
    },
  },
  {
    id: 'espreguicadeira', name: 'Espreguiçadeira', cat: 'externo', w: 0.7, d: 1.95, h: 0.8, colors: { a: '#f4f4f4', b: '#2a9d8f', c: '#ffffff' }, slots: ['Estrutura', 'Almofada'],
    build(k) {
      k.sqlegs(0.65, 1.8, 0.25, 0.04, 'a'); k.box(0.7, 0.05, 1.3, 'a', 0, 0.25, 0.3); k.rbox(0.64, 0.07, 1.25, 0.03, 'b', 0, 0.3, 0.3);
      const back = k.box(0.7, 0.05, 0.7, 'a', 0, 0.25, -0.62); back.geometry.translate(0, 0, -0.3); back.position.z = -0.35; back.rotation.x = 0.7;
      const bc = k.rbox(0.64, 0.07, 0.62, 0.03, 'b', 0, 0.3, -0.35); bc.geometry.translate(0, 0, -0.3); bc.position.set(0, 0.32, -0.35); bc.rotation.x = 0.7;
    },
  },
  {
    id: 'piscina', name: 'Piscina', cat: 'externo', w: 4.0, d: 8.0, h: 0.5, colors: { a: '#e8dcc8', b: '#3fb8d8', c: '#ffffff' }, slots: ['Borda', 'Azulejo'],
    build(k) {
      k.box(4.0, 0.45, 0.4, 'a', 0, 0, 3.8); k.box(4.0, 0.45, 0.4, 'a', 0, 0, -3.8); k.box(0.4, 0.45, 7.2, 'a', 1.8, 0, 0); k.box(0.4, 0.45, 7.2, 'a', -1.8, 0, 0);
      k.box(3.2, 0.02, 7.2, 'b', 0, 0, 0); k.box(3.2, 0.35, 7.2, 'water', 0, 0.02, 0);
      for (let i = 0; i < 3; i++) k.box(0.6, 0.04, 0.2, 'chrome', -1.2, 0.1 + i * 0.12, 3.5 - i * 0.05);
    },
  },
  {
    id: 'churrasqueira', name: 'Churrasqueira', cat: 'externo', w: 1.3, d: 0.65, h: 2.4, colors: { a: '#b8643d', b: '#3b3b3b', c: '#ffffff' }, slots: ['Tijolo', 'Bancada'],
    build(k) {
      k.box(1.3, 0.9, 0.65, 'a'); k.box(1.35, 0.05, 0.7, 'b', 0, 0.9, 0);
      k.box(0.1, 0.65, 0.65, 'a', -0.6, 0.95, 0); k.box(0.1, 0.65, 0.65, 'a', 0.6, 0.95, 0); k.box(1.3, 0.65, 0.1, 'a', 0, 0.95, -0.28);
      k.box(1.1, 0.02, 0.5, 'dark', 0, 1.1, 0); k.box(1.3, 0.25, 0.65, 'a', 0, 1.6, 0);
      k.box(0.5, 0.55, 0.5, 'a', 0, 1.85, -0.05);
    },
  },
  {
    id: 'carro', name: 'Carro', cat: 'externo', w: 1.85, d: 4.4, h: 1.45, colors: { a: '#c0392b', b: '#1a1a1a', c: '#ffffff' }, slots: ['Lataria', 'Detalhes'],
    build(k) {
      k.rbox(1.8, 0.6, 4.3, 0.18, 'a', 0, 0.28, 0);
      k.rbox(1.6, 0.55, 2.2, 0.2, 'a', 0, 0.78, -0.25);
      k.box(1.55, 0.42, 0.02, 'glass', 0, 0.84, 0.86).rotation.x = -0.5; k.box(1.62, 0.4, 2.0, 'glass', 0, 0.85, -0.25);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = k.cyl(0.34, 0.34, 0.24, 'rubber', sx * 0.8, 0.34, sz * 1.35, 20); w.rotation.z = Math.PI / 2; w.position.y = 0.34; }
      k.box(0.3, 0.1, 0.02, k.bulb(), -0.6, 0.65, 2.15); k.box(0.3, 0.1, 0.02, k.bulb(), 0.6, 0.65, 2.15);
      k.box(1.7, 0.15, 0.05, 'b', 0, 0.3, 2.15); k.box(1.7, 0.15, 0.05, 'b', 0, 0.3, -2.15);
    },
  },
  {
    id: 'guardasol', name: 'Mesa com guarda-sol', cat: 'externo', w: 2.4, d: 2.4, h: 2.4, colors: { a: '#f4f4f4', b: '#e76f51', c: '#ffffff' }, slots: ['Mesa', 'Guarda-sol'], surface: false,
    build(k) {
      k.cyl(0.5, 0.5, 0.04, 'a', 0, 0.72, 0, 28); k.cyl(0.03, 0.03, 0.72, 'a'); k.cyl(0.25, 0.28, 0.03, 'a');
      k.cyl(0.02, 0.02, 1.6, 'dark', 0, 0.76, 0); k.cone(1.2, 0.4, new THREE.MeshStandardMaterial({ color: k.colors.b, side: THREE.DoubleSide }), 0, 2.0, 0, 8);
    },
  },
  {
    id: 'caixadagua', name: 'Vaso de jardim', cat: 'externo', w: 0.7, d: 0.7, h: 1.6, colors: { a: '#7a5c45', b: '#ffffff', c: '#ffffff' }, slots: ['Vaso'],
    build(k) { k.cyl(0.35, 0.28, 0.6, 'a'); k.cyl(0.32, 0.32, 0.02, 'soil', 0, 0.58, 0); k.sph(0.45, 'leaf', 0, 1.05, 0, 1, 1.2, 1); k.sph(0.3, 'leaf2', 0.15, 1.35, 0.1); },
  },
  // ---- ESTRUTURA ----
  {
    id: 'escada', name: 'Escada reta', cat: 'estrutura', w: 1.0, d: 4.2, h: LEVEL_H, stairs: 'reta', colors: { a: '#b07d4f', b: '#2a2a2a', c: '#e8e8e8' }, slots: ['Degraus', 'Corrimão', 'Estrutura'],
    build(k) {
      const n = 15, rise = LEVEL_H / n, run = 4.2 / n;
      for (let i = 0; i < n; i++) {
        const z0 = 2.1 - i * run;
        k.box(1.0, 0.04, run + 0.02, 'a', 0, (i + 1) * rise - 0.04, z0 - run / 2);
        k.box(0.96, (i + 1) * rise - 0.04, run, 'c', 0, 0, z0 - run / 2);
      }
      for (let i = 0; i <= n; i += 3) k.cyl(0.015, 0.015, 0.9, 'b', 0.47, (i + 1) * rise, 2.1 - i * run - run / 2);
      const rail = k.cyl(0.025, 0.025, Math.hypot(4.2, LEVEL_H), 'b', 0.47, 0, 0);
      rail.rotation.x = Math.atan2(4.2, LEVEL_H); rail.position.set(0.47, LEVEL_H / 2 + 0.95, 0);
    },
  },
  {
    id: 'escadacaracol', name: 'Escada caracol', cat: 'estrutura', w: 2.0, d: 2.0, h: LEVEL_H, stairs: 'caracol', colors: { a: '#2a2a2a', b: '#2a2a2a', c: '#b07d4f' }, slots: ['Estrutura', 'Corrimão', 'Degraus'],
    build(k) {
      const n = 16;
      k.cyl(0.07, 0.07, LEVEL_H + 0.9, 'a');
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 * 0.95;
        const st = k.box(0.92, 0.04, 0.3, 'c', 0, ((i + 1) * LEVEL_H) / n - 0.04, 0);
        st.geometry.translate(0.5, 0, 0);
        st.position.set(0, ((i + 1) * LEVEL_H) / n - 0.02, 0);
        st.rotation.y = -a;
        k.cyl(0.012, 0.012, 0.9, 'b', Math.cos(a) * 0.95, ((i + 1) * LEVEL_H) / n, Math.sin(a) * 0.95);
      }
    },
  },
  { id: 'coluna', name: 'Coluna redonda', cat: 'estrutura', w: 0.3, d: 0.3, h: LEVEL_H, colors: { a: '#f4efe6', b: '#ffffff', c: '#ffffff' }, slots: ['Coluna'], build: (k) => { k.cyl(0.15, 0.15, LEVEL_H + 0.12, 'a', 0, 0, 0, 24); } },
  { id: 'pilar', name: 'Pilar quadrado', cat: 'estrutura', w: 0.3, d: 0.3, h: LEVEL_H, colors: { a: '#f4efe6', b: '#ffffff', c: '#ffffff' }, slots: ['Pilar'], build: (k) => { k.box(0.3, LEVEL_H + 0.12, 0.3, 'a'); } },
  {
    id: 'plataforma', name: 'Plataforma / degrau', cat: 'estrutura', w: 2.0, d: 1.0, h: 0.18, colors: { a: '#d8d2c8', b: '#ffffff', c: '#ffffff' }, slots: ['Piso'], surface: true,
    build(k) { k.box(2.0, 0.18, 1.0, 'a'); },
  },
  {
    id: 'muro', name: 'Portão de garagem', cat: 'estrutura', w: 3.0, d: 0.1, h: 2.3, colors: { a: '#e4e8ec', b: '#9aa0a6', c: '#ffffff' }, slots: ['Painel', 'Frisos'],
    build(k) { k.box(3.0, 2.3, 0.06, 'a'); for (let i = 1; i < 8; i++) k.box(2.96, 0.02, 0.01, 'b', 0, i * 0.28, 0.035); },
  },
  // ---------- Jantar ----------
  {
    id: 'mesajantar4', name: 'Mesa de jantar 4 lugares', cat: 'jantar', w: 1.2, d: 0.8, h: 0.76, colors: { a: '#b07d4f', b: '#5c3d24', c: '#ffffff' }, slots: ['Tampo', 'Pés'], surface: true,
    build(k) { k.rbox(1.2, 0.04, 0.8, 0.01, 'a', 0, 0.72, 0); k.box(1.06, 0.08, 0.66, 'b', 0, 0.64, 0); k.sqlegs(1.12, 0.72, 0.72, 0.05, 'b'); },
  },
  {
    id: 'mesajantar8', name: 'Mesa de jantar 8 lugares', cat: 'jantar', w: 2.2, d: 1.0, h: 0.76, colors: { a: '#7a5233', b: '#2a2a2a', c: '#ffffff' }, slots: ['Tampo', 'Base'], surface: true,
    build(k) {
      k.rbox(2.2, 0.05, 1.0, 0.012, 'a', 0, 0.71, 0);
      for (const sx of [-1, 1]) { k.box(0.06, 0.66, 0.06, 'b', sx * 0.75, 0.05, 0); k.box(0.08, 0.05, 0.8, 'b', sx * 0.75, 0, 0); k.box(0.08, 0.05, 0.8, 'b', sx * 0.75, 0.66, 0); }
      k.box(1.5, 0.05, 0.05, 'b', 0, 0.3, 0);
    },
  },
  {
    id: 'mesavidro', name: 'Mesa com tampo de vidro', cat: 'jantar', w: 1.4, d: 0.85, h: 0.76, colors: { a: '#2a2a2a', b: '#cfe8f5', c: '#ffffff' }, slots: ['Estrutura'], surface: true,
    build(k) { k.box(1.4, 0.012, 0.85, 'glass', 0, 0.745, 0); k.box(1.3, 0.03, 0.75, 'a', 0, 0.715, 0); k.sqlegs(1.3, 0.75, 0.715, 0.035, 'a'); },
  },
  {
    id: 'conjjantar4', name: 'Conjunto jantar (4 lugares)', cat: 'jantar', w: 1.5, d: 1.5, h: 0.9, colors: { a: '#e9e4da', b: '#8a6340', c: '#ffffff' }, slots: ['Assentos', 'Madeira'], surface: true,
    build(k) {
      k.rbox(0.9, 0.04, 0.9, 0.01, 'b', 0, 0.72, 0); k.sqlegs(0.84, 0.84, 0.72, 0.05, 'b');
      for (const [x, z, r] of [[0, 0.55, Math.PI], [0, -0.55, 0], [0.55, 0, -Math.PI / 2], [-0.55, 0, Math.PI / 2]]) {
        const s = new K(k.colors); chair(s); s.g.position.set(x, 0, z); s.g.rotation.y = r; k.g.add(s.g);
      }
    },
  },
  {
    id: 'cadeiraestofada', name: 'Cadeira estofada', cat: 'jantar', w: 0.48, d: 0.56, h: 1.02, colors: { a: '#c9b79c', b: '#3b2a1c', c: '#ffffff' }, slots: ['Estofado', 'Pés'],
    build(k) {
      k.sqlegs(0.46, 0.5, 0.46, 0.035, 'b');
      k.rbox(0.48, 0.09, 0.52, 0.03, 'a', 0, 0.44, 0.02);
      const back = k.rbox(0.46, 0.55, 0.08, 0.03, 'a', 0, 0.48, -0.23); back.rotation.x = -0.08;
    },
  },
  {
    id: 'cadeiraripada', name: 'Cadeira de madeira ripada', cat: 'jantar', w: 0.44, d: 0.5, h: 0.9, colors: { a: '#b07d4f', b: '#8a6340', c: '#ffffff' }, slots: ['Assento', 'Estrutura'],
    build(k) {
      k.sqlegs(0.44, 0.48, 0.45, 0.035, 'b');
      k.rbox(0.44, 0.035, 0.46, 0.01, 'a', 0, 0.45, 0.01);
      for (const sx of [-1, 1]) k.box(0.035, 0.45, 0.035, 'b', sx * 0.19, 0.45, -0.205);
      for (let i = 0; i < 4; i++) k.box(0.35, 0.045, 0.02, 'a', 0, 0.56 + i * 0.09, -0.205);
    },
  },
  {
    id: 'cadeiraconcha', name: 'Cadeira concha', cat: 'jantar', w: 0.47, d: 0.53, h: 0.82, colors: { a: '#f4f4f4', b: '#c9a27a', c: '#2a2a2a' }, slots: ['Concha', 'Pés de madeira', 'Hastes'],
    build(k) {
      const shell = k.sph(0.25, 'a', 0, 0.62, 0, 0.95, 0.75, 1.05);
      shell.geometry = new THREE.SphereGeometry(0.25, 24, 14, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6);
      shell.rotation.x = -0.35; shell.material = k.mat('a', { side: THREE.DoubleSide });
      for (const [x, z] of [[-0.17, 0.17], [0.17, 0.17], [-0.17, -0.17], [0.17, -0.17]]) {
        const l = k.cyl(0.014, 0.014, 0.46, 'b', x, 0, z, 8); l.rotation.set(-Math.sign(z) * 0.12, 0, Math.sign(x) * 0.12);
      }
      k.box(0.3, 0.01, 0.01, 'c', 0, 0.3, 0.12); k.box(0.3, 0.01, 0.01, 'c', 0, 0.3, -0.12);
    },
  },
  {
    id: 'bancojantar', name: 'Banco para mesa', cat: 'jantar', w: 1.4, d: 0.35, h: 0.45, colors: { a: '#8a6340', b: '#5c3d24', c: '#ffffff' }, slots: ['Assento', 'Pés'], surface: true,
    build(k) { k.rbox(1.4, 0.04, 0.35, 0.01, 'a', 0, 0.41, 0); k.sqlegs(1.3, 0.3, 0.41, 0.045, 'b'); },
  },
  {
    id: 'buffet', name: 'Buffet', cat: 'jantar', w: 1.6, d: 0.45, h: 0.85, colors: { a: '#5c3d24', b: '#c9a227', c: '#ffffff' }, slots: ['Madeira', 'Puxadores'], surface: true,
    build(k) { k.sqlegs(1.5, 0.4, 0.15, 0.04, 'a'); cabinet(k, 1.6, 0.7, 0.45, 4, 'a', 'b', 0.15); },
  },
  // ---------- Elétrica e ventilação ----------
  { id: 'tomada', name: 'Tomada simples', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 0.3, colors: { a: '#f6f6f4', b: '#ececea', c: '#ffffff' }, slots: ['Espelho', 'Tomada'], build: (k) => { plate(k); socket(k, 0, 0.059); } },
  { id: 'tomadadupla', name: 'Tomada dupla', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 0.3, colors: { a: '#f6f6f4', b: '#ececea', c: '#ffffff' }, slots: ['Espelho', 'Tomadas'], build: (k) => { plate(k); socket(k, 0, 0.087); socket(k, 0, 0.031); } },
  { id: 'tomadaalta', name: 'Tomada alta (bancada)', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 1.1, colors: { a: '#f6f6f4', b: '#ececea', c: '#ffffff' }, slots: ['Espelho', 'Tomadas'], build: (k) => { plate(k); socket(k, 0, 0.087); socket(k, 0, 0.031); } },
  { id: 'tomada20a', name: 'Tomada 20 A (vermelha)', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 0.3, colors: { a: '#f6f6f4', b: '#d9443a', c: '#ffffff' }, slots: ['Espelho', 'Tomada'], build: (k) => { plate(k); socket(k, 0, 0.059); } },
  { id: 'tomadaar', name: 'Tomada do ar-condicionado', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 2.2, colors: { a: '#f6f6f4', b: '#d9443a', c: '#ffffff' }, slots: ['Espelho', 'Tomada'], build: (k) => { plate(k); socket(k, 0, 0.059); } },
  { id: 'interruptor', name: 'Interruptor', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 1.1, colors: { a: '#f6f6f4', b: '#ececea', c: '#ffffff' }, slots: ['Espelho', 'Tecla'], build: (k) => { plate(k); rocker(k, 0.059, 0.05); } },
  { id: 'interruptor2', name: 'Interruptor duplo', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 1.1, colors: { a: '#f6f6f4', b: '#ececea', c: '#ffffff' }, slots: ['Espelho', 'Teclas'], build: (k) => { plate(k); rocker(k, 0.08, 0.036); rocker(k, 0.038, 0.036); } },
  { id: 'interruptortomada', name: 'Interruptor + tomada', cat: 'eletrica', w: 0.072, d: 0.012, h: 0.118, wall: true, elev: 1.1, colors: { a: '#f6f6f4', b: '#ececea', c: '#ffffff' }, slots: ['Espelho', 'Tecla e tomada'], build: (k) => { plate(k); rocker(k, 0.09, 0.034); socket(k, 0, 0.035); } },
  {
    id: 'ventcoluna', name: 'Ventilador de coluna', cat: 'eletrica', w: 0.46, d: 0.42, h: 1.35, colors: { a: '#f2f2f0', b: '#9fc5e8', c: '#2a2a2a' }, slots: ['Corpo', 'Hélice', 'Botões'],
    build(k) {
      k.cyl(0.2, 0.22, 0.035, 'a', 0, 0, 0, 28);
      k.cyl(0.02, 0.022, 0.75, 'a', 0, 0.035, 0, 12);
      k.cyl(0.014, 0.014, 0.34, 'chrome', 0, 0.78, 0, 10);
      k.box(0.06, 0.05, 0.04, 'c', 0, 0.62, 0.02);
      k.sph(0.075, 'a', 0, 1.13, -0.07, 1, 1, 1.35);
      fanHead(k, 0, 1.13, 0.05, 0.215, 5);
    },
  },
  {
    id: 'ventmesa', name: 'Ventilador de mesa', cat: 'eletrica', w: 0.36, d: 0.26, h: 0.5, colors: { a: '#f2f2f0', b: '#9fc5e8', c: '#2a2a2a' }, slots: ['Corpo', 'Hélice', 'Botões'],
    build(k) {
      k.rbox(0.22, 0.04, 0.2, 0.02, 'a', 0, 0, 0);
      k.cyl(0.018, 0.02, 0.15, 'a', 0, 0.04, 0, 10);
      k.sph(0.06, 'a', 0, 0.3, -0.06, 1, 1, 1.3);
      fanHead(k, 0, 0.3, 0.04, 0.165, 5);
    },
  },
  {
    id: 'ventteto', name: 'Ventilador de teto', cat: 'eletrica', w: 1.3, d: 1.3, h: 0.45, ceiling: true, colors: { a: '#f2f2f0', b: '#b07d4f', c: '#ffffff' }, slots: ['Corpo', 'Pás'],
    build(k) {
      k.cyl(0.07, 0.07, 0.04, 'a', 0, 0.41, 0);
      k.cyl(0.014, 0.014, 0.25, 'a', 0, 0.16, 0, 8);
      k.cyl(0.11, 0.09, 0.1, 'a', 0, 0.08, 0);
      const g = spinGroup(k, 0, 0.12, 0, 'y', () => {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const b = k.box(0.5, 0.012, 0.13, 'b', Math.cos(a) * 0.38, 0, -Math.sin(a) * 0.38);
          b.rotation.set(0.12, a, 0, 'YXZ');
        }
      });
      g.userData.spinSpeed = 4;
    },
  },
  // ---------- Cortinas ----------
  {
    id: 'cortinablackout', name: 'Cortina blackout', cat: 'decor', w: 2.0, d: 0.16, h: 2.6, wall: true, elev: 0.02, toggles: [{ key: 'closed', label: 'Fechada' }],
    colors: { a: '#3b4a5c', b: '#9aa0a6', c: '#e9e4da' }, slots: ['Tecido', 'Trilho', 'Forro (blackout)'],
    build(k, o) { curtain(k, o, { W: 2.0, H: 2.6, blackout: true }); },
  },
  {
    id: 'cortinavoil', name: 'Cortina voil (sem blackout)', cat: 'decor', w: 2.0, d: 0.16, h: 2.6, wall: true, elev: 0.02, toggles: [{ key: 'closed', label: 'Fechada' }],
    colors: { a: '#fbfaf6', b: '#c9a227', c: '#ffffff' }, slots: ['Tecido', 'Varão'],
    build(k, o) { curtain(k, o, { W: 2.0, H: 2.6, sheer: true }); },
  },
  {
    id: 'cortinadupla', name: 'Cortina dupla (voil + blackout)', cat: 'decor', w: 2.2, d: 0.22, h: 2.6, wall: true, elev: 0.02, toggles: [{ key: 'closed', label: 'Blackout fechado' }],
    colors: { a: '#7d8fa6', b: '#2a2a2a', c: '#fbfaf6' }, slots: ['Blackout', 'Trilho', 'Voil'],
    build(k, o) {
      curtain(k, o, { W: 2.2, H: 2.6, blackout: true, z: -0.04, lining: false });
      curtain(k, { closed: true }, { W: 2.2, H: 2.6, sheer: true, z: 0.06, slot: 'c', noRod: true });
    },
  },
  {
    id: 'persiana', name: 'Persiana rolô blackout', cat: 'decor', w: 1.4, d: 0.09, h: 1.6, wall: true, elev: 0.85, toggles: [{ key: 'closed', label: 'Abaixada' }],
    colors: { a: '#d8d2c8', b: '#f4f4f4', c: '#ffffff' }, slots: ['Tecido', 'Caixa e barra'],
    build(k, o) {
      const H = 1.6, W = 1.4;
      k.rbox(W, 0.09, 0.09, 0.02, 'b', 0, H - 0.09, 0);
      const drop = o.closed ? H - 0.12 : 0.35;
      k.box(W - 0.04, drop, 0.006, k.mat('a', { roughness: 0.95 }), 0, H - 0.09 - drop, 0.02);
      k.box(W - 0.02, 0.025, 0.02, 'b', 0, H - 0.09 - drop - 0.02, 0.02);
    },
  },
  // ---------- Rede de deitar (estica entre duas paredes) ----------
  {
    id: 'rede', name: 'Rede de deitar', cat: 'sala', w: 3.0, d: 0.95, h: 1.75, span: true,
    colors: { a: '#d9534f', b: '#f4e1c1', c: '#f0c040' }, slots: ['Tecido', 'Cordas e varanda', 'Listras'],
    build(k, o) { hammock(k, o); },
  },
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map((d) => [d.id, d]));

export function buildItem(def, colors, textures, o) {
  const k = new K({ ...def.colors, ...(colors || {}) }, textures);
  def.build(k, o || {});
  return k.g;
}

export { K };
