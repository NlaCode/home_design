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
  constructor(colors, textures = {}, presets = {}) {
    this.colors = colors;
    this.textures = textures;
    this.presets = presets; // {slot: {map, rough}} texturas predefinidas (o.mats)
    this.g = new THREE.Group();
    this.mats = {};
  }
  mat(slot, extra = {}) {
    const key = slot + JSON.stringify(extra);
    if (this.mats[key]) return this.mats[key];
    if (['glass', 'metal', 'chrome', 'black', 'dark', 'white', 'ceramic', 'screen', 'mirror', 'water', 'leaf', 'leaf2', 'trunk', 'soil', 'fire', 'rubber'].includes(slot)) return F(slot);
    const m = new THREE.MeshStandardMaterial({ color: this.colors[slot] || '#cccccc', roughness: 0.7, ...extra });
    if (this.textures[slot]) { m.map = this.textures[slot]; }
    else if (this.presets[slot]) { m.map = this.presets[slot].map; m.roughness = this.presets[slot].rough ?? m.roughness; }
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

// ---------- Escadas: degraus calculados pela altura e pela profundidade ----------
// O número de degraus sai da altura (espelho de ~18 cm); a profundidade vira o piso de cada degrau.
export function stairPlan(H, D) {
  const n = Math.max(2, Math.round(H / 0.18));
  const rise = H / n, run = D / n;
  const blondel = 2 * rise + run; // regra do passo: 60 a 66 cm é confortável
  let status = 'ok', msg = 'confortável';
  if (rise > 0.2 || run < 0.24) { status = 'warn'; msg = 'íngreme: aumente a profundidade'; }
  else if (run > 0.36 || blondel > 0.68) { status = 'warn'; msg = 'muito comprida: pode diminuir a profundidade'; }
  return { n, rise, run, status, msg };
}
// profundidade que dá um piso confortável (~28 cm) para a altura dada
export function stairIdealDepth(H) {
  const n = Math.max(2, Math.round(H / 0.18));
  const rise = H / n;
  return n * Math.min(0.32, Math.max(0.26, 0.63 - 2 * rise));
}

// ---------- construtores ----------
// pernas finas afunilando para baixo
function taperLegs(k, w, d, h, slot, inset = 0.08, y = 0, rTop = 0.026, rBot = 0.013) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(rTop, rBot, h, slot, sx * (w / 2 - inset), y, sz * (d / 2 - inset), 12);
}

function sofa(k, w, d, seats) {
  const legH = 0.12;
  taperLegs(k, w, d, legH, 'b', 0.1);
  k.rbox(w, 0.2, d, 0.05, 'a', 0, legH, 0); // base
  for (const s of [-1, 1]) k.rbox(0.2, 0.52, d, 0.09, 'a', s * (w / 2 - 0.1), legH, 0); // braços
  k.rbox(w - 0.02, 0.5, 0.2, 0.08, 'a', 0, legH + 0.2, -d / 2 + 0.1); // encosto
  const sw = (w - 0.4) / seats;
  const seamM = k.mat('dark', {});
  for (let i = 0; i < seats; i++) {
    const cx = -w / 2 + 0.2 + sw * (i + 0.5);
    k.rbox(sw - 0.014, 0.15, d - 0.3, 0.06, 'a', cx, legH + 0.2, 0.09); // almofada do assento
    k.rbox(sw - 0.04, 0.4, 0.15, 0.07, 'a', cx, legH + 0.3, -d / 2 + 0.28).rotation.x = -0.17; // almofada do encosto
  }
  for (let i = 1; i < seats; i++) k.box(0.004, 0.012, d - 0.32, seamM, -w / 2 + 0.2 + sw * i, legH + 0.2 + 0.006, 0.09); // costura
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

// caixa definida por limites (x0..x1, z0..z1), base em y e altura hh
function bbox(k, x0, x1, z0, z1, y, hh, mat) { return k.box(x1 - x0, hh, z1 - z0, mat, (x0 + x1) / 2, y, (z0 + z1) / 2); }
// cilindro deitado ao longo de X
function xcyl(k, r, len, mat, x, y, z, seg = 12) { const m = k.cyl(r, r, len, mat, x, y - len / 2, z, seg); m.rotation.z = Math.PI / 2; return m; }
// agrupa as peças criadas em fn() num grupo posicionado (para inclinar/girar conjuntos)
function subGroup(k, x, y, z, fn) {
  const before = k.g.children.length;
  fn();
  const made = k.g.children.slice(before);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  made.forEach((m) => g.add(m));
  k.g.add(g);
  return g;
}
// puxador fino de barra preso à frente (zf = face da porta). Vertical por padrão.
function barHandle(k, mat, x, yc, L, zf, t = 0.01, horizontal = false) {
  const p = t * 1.5;
  if (horizontal) {
    k.box(L, t, t * 1.2, mat, x, yc - t / 2, zf + p + t * 0.6);
    for (const s of [-1, 1]) k.box(t * 0.8, t * 0.8, p, mat, x + s * (L / 2 - t), yc - t * 0.4, zf + p / 2);
  } else {
    k.box(t, L, t * 1.2, mat, x, yc - L / 2, zf + p + t * 0.6);
    for (const s of [-1, 1]) k.box(t * 0.8, t * 0.8, p, mat, x, yc + s * (L / 2 - t) - t * 0.4, zf + p / 2);
  }
}
// frente de porta/gaveta estilo shaker: placa recuada + moldura em relevo
function shakerFront(k, ww, dh, cx, yd, fz, slot) {
  k.box(ww, dh, 0.012, slot, cx, yd, fz + 0.006);
  if (dh > 0.2 && ww > 0.2) {
    const fw = Math.min(0.055, ww * 0.16, dh * 0.16), zc = fz + 0.012;
    k.box(ww, fw, 0.012, slot, cx, yd + dh - fw, zc);
    k.box(ww, fw, 0.012, slot, cx, yd, zc);
    for (const s of [-1, 1]) k.box(fw, dh - 2 * fw, 0.012, slot, cx + s * (ww / 2 - fw / 2), yd + fw, zc);
  }
}
// o.toe: altura do rodapé recuado (padrão: 9 cm se começa no chão e tem ≥ 75 cm) · o.handle: 'top' | 'mid' | 'bottom'
// o.glass: portas de vidro com caixa aberta e prateleiras · o.shelves: nº de prateleiras (vidro) · o.hole: {x,z,w,d,depth} rebaixo para cuba
function cabinet(k, w, h, d, doors, slotBody = 'a', slotHandle = 'metal', y = 0, o = {}) {
  const toe = o.toe ?? (y < 0.01 && h >= 0.75 ? 0.09 : 0);
  const hb = h - toe, y0 = y + toe, gap = 0.006, fz = d / 2 - 0.012;
  if (toe) k.box(w - 0.04, toe, d - 0.1, 'dark', 0, y, -0.02);
  if (o.glass) {
    const t = 0.016, sd = d - 0.012;
    k.box(w, hb, 0.01, slotBody, 0, y0, -d / 2 + 0.005);
    for (const s of [-1, 1]) k.box(t, hb, sd, slotBody, s * (w / 2 - t / 2), y0, -0.006);
    k.box(w - 2 * t, t, sd, slotBody, 0, y0, -0.006);
    k.box(w - 2 * t, t, sd, slotBody, 0, y0 + hb - t, -0.006);
    const n = o.shelves ?? 2;
    for (let i = 1; i <= n; i++) k.box(w - 2 * t, 0.012, d - 0.05, 'glass', 0, y0 + (hb * i) / (n + 1), -0.016);
  } else if (o.hole) {
    const { x: hx, z: hz, w: hw, d: hd, depth } = o.hole;
    k.box(w, hb - depth, d - 0.012, slotBody, 0, y0, -0.006);
    const yt = y0 + hb - depth, z0 = -d / 2, z1 = d / 2 - 0.012;
    bbox(k, -w / 2, hx - hw / 2, z0, z1, yt, depth, slotBody);
    bbox(k, hx + hw / 2, w / 2, z0, z1, yt, depth, slotBody);
    bbox(k, hx - hw / 2, hx + hw / 2, z0, hz - hd / 2, yt, depth, slotBody);
    bbox(k, hx - hw / 2, hx + hw / 2, hz + hd / 2, z1, yt, depth, slotBody);
  } else k.box(w, hb, d - 0.012, slotBody, 0, y0, -0.006);
  const dw = w / doors, ww = dw - gap, dh = hb - gap, yd = y0 + gap / 2;
  const lineM = k.mat('black');
  const mode = o.handle || (hb > 1.4 ? 'mid' : 'top');
  const L = Math.min(hb > 1.4 ? 0.3 : 0.2, hb * 0.4);
  for (let i = 0; i < doors; i++) {
    const cx = -w / 2 + dw * (i + 0.5);
    if (i > 0 && !o.glass) k.box(gap + 0.002, dh, 0.002, lineM, cx - dw / 2, yd, fz + 0.001);
    if (o.glass) {
      const fw = Math.min(0.045, ww * 0.14, dh * 0.14), zc = fz + 0.006;
      k.box(ww, dh, 0.004, 'glass', cx, yd, zc);
      k.box(ww, fw, 0.012, slotBody, cx, yd + dh - fw, zc);
      k.box(ww, fw, 0.012, slotBody, cx, yd, zc);
      for (const s of [-1, 1]) k.box(fw, dh - 2 * fw, 0.012, slotBody, cx + s * (ww / 2 - fw / 2), yd + fw, zc);
    } else shakerFront(k, ww, dh, cx, yd, fz, slotBody);
    const hx = cx + (i % 2 ? -1 : 1) * (ww / 2 - 0.03);
    const yc = mode === 'mid' ? y0 + hb * 0.5 : mode === 'bottom' ? y0 + 0.07 + L / 2 : y0 + hb - 0.07 - L / 2;
    barHandle(k, slotHandle, hx, yc, L, d / 2 + 0.006);
  }
}

// parede curva feita de blocos em volta de (cx, cz); θ=0 aponta para +Z, θ=π é o fundo. 'half' = meia abertura (rad)
function arcWall(k, r, cx, cz, half, y, hmin, hmax, th, slot, r2 = 0.02, step = 0.2) {
  const n = Math.max(2, Math.round((2 * half) / step));
  for (let i = 0; i <= n; i++) {
    const u = -1 + (2 * i) / n, a = Math.PI + u * half;
    const hh = hmin + (hmax - hmin) * Math.pow(Math.max(0, Math.cos((u * Math.PI) / 2)), 1.4);
    const m = k.rbox(r * ((2 * half) / n) * 1.18, hh, th, r2, slot, cx + r * Math.sin(a), y, cz + r * Math.cos(a));
    m.rotation.y = a;
  }
}
// tronco de pirâmide (base aberta) com topo deslocado em z; material com DoubleSide
function frustum(k, wB, dB, wT, dT, h, mat, x, y, z, zT = 0) {
  const B = [[-wB / 2, 0, -dB / 2], [wB / 2, 0, -dB / 2], [wB / 2, 0, dB / 2], [-wB / 2, 0, dB / 2]];
  const T = [[-wT / 2, h, -dT / 2 + zT], [wT / 2, h, -dT / 2 + zT], [wT / 2, h, dT / 2 + zT], [-wT / 2, h, dT / 2 + zT]];
  const pos = [];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; pos.push(...B[i], ...B[j], ...T[j], ...B[i], ...T[j], ...T[i]); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? k.mat(mat, { side: THREE.DoubleSide }) : mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  k.g.add(m);
  return m;
}
// cuia/tigela aberta (cone sem tampa, dupla face)
function openCone(k, rt, rb, h, slot, x, y, z, seg = 24, extra = {}) {
  return k._add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, true), k.mat(slot, { side: THREE.DoubleSide, ...extra }), x, y + h / 2, z);
}

// Material trançado (ex.: palhinha) com a trama na escala real do painel, não esticada pelo tamanho da peça
function woven(k, slot, w, h, cell = 0.11) {
  const base = k.mat(slot);
  if (!base.map) return base;
  const key = `woven|${slot}|${w.toFixed(3)}|${h.toFixed(3)}`;
  if (k.mats[key]) return k.mats[key];
  const m = base.clone();
  m.map = base.map.clone(); m.map.needsUpdate = true;
  m.map.repeat.set(Math.max(1, w / cell), Math.max(1, h / cell));
  return (k.mats[key] = m);
}

// Mesa com tampo de vidro (slot a, borda esverdeada) sobre base retangular de aço (slot b)
function glassTable(k, W, D, H = 0.76) {
  const glass = k.mat('a', { transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0.1, depthWrite: false });
  const edge = k.mat('a', { transparent: true, opacity: 0.75, roughness: 0.1, metalness: 0.1 });
  const t = 0.012, y = H - t;
  k.box(W - 0.008, t, D - 0.008, glass, 0, y, 0);
  for (const s of [-1, 1]) { k.box(W, t, 0.004, edge, 0, y, s * (D / 2 - 0.002)); k.box(0.004, t, D, edge, s * (W / 2 - 0.002), y, 0); }
  const steel = k.mat('b', { metalness: 0.8, roughness: 0.32 });
  const ix = W / 2 - 0.16, iz = D / 2 - 0.13, tb = 0.04, ya = y - 0.045;
  for (const s of [-1, 1]) { k.box(2 * ix, 0.04, tb, steel, 0, ya, s * iz); k.box(tb, 0.04, 2 * iz, steel, s * ix, ya, 0); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.box(0.045, ya, 0.045, steel, sx * ix, 0, sz * iz);
    k.cyl(0.026, 0.026, 0.008, 'rubber', sx * ix, 0, sz * iz, 12); // sapata
    k.cyl(0.012, 0.012, 0.006, 'rubber', sx * ix, y - 0.006, sz * iz, 10); // ventosa sob o vidro
  }
}

// Cadeira de jantar com capa de tecido (encosto alto) e pés de madeira com travessa em H
function coverChair(k, cover, legs) {
  const w = 0.46, d = 0.48;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.04, 0.4, 0.04, legs, sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04));
  for (const sx of [-1, 1]) k.box(0.022, 0.03, d - 0.1, legs, sx * (w / 2 - 0.04), 0.12, 0);
  k.box(w - 0.1, 0.03, 0.022, legs, 0, 0.12, 0);
  // assento estofado com a saia da capa
  k.rbox(w + 0.02, 0.12, d + 0.02, 0.035, cover, 0, 0.36, 0.01);
  k.box(w - 0.04, 0.004, 0.004, 'dark', 0, 0.395, d / 2 + 0.021);
  // encosto alto, com a capa caindo atrás até a altura do assento
  const back = k.rbox(w, 0.6, 0.07, 0.03, cover, 0, 0.38, -d / 2 + 0.02); back.rotation.x = -0.08;
  k.rbox(w + 0.015, 0.2, 0.085, 0.02, cover, 0, 0.3, -d / 2 + 0.015);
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

// o.len: distância entre os ganchos (de parede a parede) · o.hy: altura dos ganchos · o.wd: largura do pano · o.free: com suporte de madeira
const clampW = (v) => Math.min(1.6, Math.max(0.4, v));
function hammock(k, o) {
  const L = o.len || 3.0;
  const hy = o.hy || 1.75;
  const ropeL = Math.min(0.9, Math.max(0.35, L * 0.2));
  const B = Math.max(0.8, L - 2 * ropeL); // comprimento do pano
  const yEnd = hy - Math.min(0.45, ropeL * 0.6);
  const sag = Math.max(0.05, Math.min(yEnd - 0.4, B * 0.28));
  const Wd = clampW(o.wd || 0.95); // largura do pano (o.wd), ajustável no painel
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

// ---------- ferro forjado: curvas feitas de hastes curtas ----------
// polilinha suave (Catmull-Rom) de hastes finas passando pelos pontos [x,y,z]
function ironCurve(k, mat, pts, r, n = 12) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const q = c.getPoints(n);
  for (let i = 0; i < q.length - 1; i++) rope(k, q[i], q[i + 1], r, mat);
}
// curva de Bézier quadrática de hastes
function ironBez(k, mat, p0, c, p1, r, n = 10) {
  const q = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...p0), new THREE.Vector3(...c), new THREE.Vector3(...p1)).getPoints(n);
  for (let i = 0; i < q.length - 1; i++) rope(k, q[i], q[i + 1], r, mat);
}
// voluta: arco de toro (poucos segmentos) no plano XY; sx = -1 espelha em X
function scrollCurl(k, mat, x, y, z, r, t, a0, arc, sx = 1) {
  const m = k._add(new THREE.TorusGeometry(r, t, 5, 16, arc), mat, x, y, z);
  m.rotation.z = a0;
  m.scale.x = sx;
  return m;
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
      const g0 = k.g; const sub = new K(k.colors, k.textures, k.presets); sofa(sub, 2.6, 0.95, 3); sub.g.position.z = -1.7 / 2 + 0.475; g0.add(sub.g);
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
    build(k) {
      k.rbox(2, 0.012, 1.4, 0.005, 'b'); k.rbox(1.84, 0.014, 1.24, 0.005, 'a');
      for (const s of [-1, 1]) { k.box(1.72, 0.0145, 0.014, 'b', 0, 0, s * 0.57); k.box(0.014, 0.0145, 1.12, 'b', s * 0.85, 0, 0); }
    },
  },
  {
    id: 'taperedondo', name: 'Tapete redondo', cat: 'sala', w: 1.8, d: 1.8, h: 0.015, colors: { a: '#d8cbb6', b: '#5b6f63', c: '#ffffff' }, slots: ['Centro', 'Borda'], rug: true,
    build(k) {
      k.cyl(0.9, 0.9, 0.01, 'b', 0, 0, 0, 40); k.torus(0.895, 0.006, 'b', 0, 0.006, 0).rotation.x = Math.PI / 2;
      k.cyl(0.79, 0.79, 0.013, 'a', 0, 0, 0, 40); k.torus(0.74, 0.0035, 'b', 0, 0.0132, 0).rotation.x = Math.PI / 2;
    },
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
      const steel = k.mat('a', { metalness: 0.55, roughness: 0.35 });
      k.box(0.7, 0.05, 0.6, 'dark', 0, 0, -0.02);
      k.rbox(0.75, 1.8, 0.66, 0.015, 'a', 0, 0.05, -0.02);
      k.rbox(0.74, 0.58, 0.04, 0.014, steel, 0, 1.27, 0.34); // porta do freezer
      k.rbox(0.74, 1.17, 0.04, 0.014, steel, 0, 0.07, 0.34); // porta da geladeira
      k.box(0.7, 0.025, 0.002, 'dark', 0, 0.0, 0.31); // grade inferior
      barHandle(k, 'b', -0.3, 1.5, 0.34, 0.36, 0.022);
      barHandle(k, 'b', -0.3, 0.78, 0.6, 0.36, 0.022);
    },
  },
  {
    id: 'fogao', name: 'Fogão', cat: 'cozinha', w: 0.76, d: 0.65, h: 0.92, colors: { a: '#d9dcdf', b: '#1a1a1a', c: '#ffffff' }, slots: ['Corpo', 'Mesa'],
    build(k) {
      const steel = k.mat('a', { metalness: 0.7, roughness: 0.3 });
      k.box(0.76, 0.04, 0.6, 'dark', 0, 0, -0.01);
      k.box(0.76, 0.84, 0.63, steel, 0, 0.04, 0);
      k.rbox(0.76, 0.025, 0.63, 0.006, 'b', 0, 0.88, 0); // mesa de vidro
      k.box(0.76, 0.12, 0.03, steel, 0, 0.9, -0.3);
      for (const [x, z] of [[-0.18, -0.13], [0.18, -0.13], [-0.18, 0.14], [0.18, 0.14]]) {
        k.cyl(0.062, 0.062, 0.012, 'dark', x, 0.905, z, 20); k.cyl(0.035, 0.04, 0.014, 'metal', x, 0.912, z, 16);
        k.box(0.2, 0.012, 0.012, 'black', x, 0.918, z); k.box(0.012, 0.012, 0.2, 'black', x, 0.918, z);
      }
      k.box(0.7, 0.07, 0.025, 'black', 0, 0.75, 0.31); // painel de comandos
      for (let i = 0; i < 5; i++) { zcyl(k, 0.019, 0.03, 'black', -0.24 + i * 0.12, 0.785, 0.335); zcyl(k, 0.012, 0.006, 'chrome', -0.24 + i * 0.12, 0.785, 0.351); }
      k.box(0.64, 0.5, 0.012, 'black', 0, 0.12, 0.318); // porta do forno
      k.box(0.5, 0.3, 0.004, 'glass', 0, 0.2, 0.326);
      xcyl(k, 0.011, 0.56, 'chrome', 0, 0.66, 0.368, 10);
      for (const s of [-1, 1]) k.box(0.014, 0.014, 0.04, 'chrome', s * 0.26, 0.653, 0.342);
    },
  },
  {
    id: 'pia', name: 'Bancada com pia', cat: 'cozinha', w: 1.2, d: 0.6, h: 0.92, colors: { a: '#f2efe9', b: '#3b3b3b', c: '#b9bec4' }, slots: ['Armário', 'Bancada', 'Metais'], surface: true,
    build(k) {
      const hx = 0.2, hz = -0.01, hw = 0.5, hd = 0.36, dep = 0.2;
      k.box(1.16, 0.1, 0.52, 'dark', 0, 0, -0.02);
      cabinet(k, 1.2, 0.78, 0.58, 2, 'a', 'c', 0.1, { hole: { x: hx, z: hz, w: hw, d: hd, depth: dep } });
      // bancada com abertura para a cuba
      bbox(k, -0.6, hx - hw / 2, -0.3, 0.3, 0.88, 0.04, 'b'); bbox(k, hx + hw / 2, 0.6, -0.3, 0.3, 0.88, 0.04, 'b');
      bbox(k, hx - hw / 2, hx + hw / 2, -0.3, hz - hd / 2, 0.88, 0.04, 'b'); bbox(k, hx - hw / 2, hx + hw / 2, hz + hd / 2, 0.3, 0.88, 0.04, 'b');
      const steel = k.mat('c', { metalness: 0.9, roughness: 0.28 });
      // cuba de inox
      const yb = 0.88 - dep + 0.004;
      k.box(hw - 0.016, 0.006, hd - 0.016, steel, hx, yb, hz);
      k.box(hw - 0.016, dep + 0.04 - 0.004, 0.006, steel, hx, yb, hz - hd / 2 + 0.003); k.box(hw - 0.016, dep + 0.04 - 0.004, 0.006, steel, hx, yb, hz + hd / 2 - 0.003);
      k.box(0.006, dep + 0.04 - 0.004, hd - 0.016, steel, hx - hw / 2 + 0.003, yb, hz); k.box(0.006, dep + 0.04 - 0.004, hd - 0.016, steel, hx + hw / 2 - 0.003, yb, hz);
      k.cyl(0.028, 0.028, 0.003, 'dark', hx, yb + 0.006, hz, 16);
      for (const s of [-1, 1]) { k.box(hw + 0.03, 0.005, 0.016, steel, hx, 0.92, hz + s * (hd / 2 + 0.003)); k.box(0.016, 0.005, hd + 0.03, steel, hx + s * (hw / 2 + 0.003), 0.92, hz); }
      // torneira gooseneck
      const fz = -0.24, r = 0.09, top = 1.26;
      k.cyl(0.026, 0.03, 0.04, steel, hx, 0.92, fz, 16); k.cyl(0.012, 0.014, top - 0.96, steel, hx, 0.96, fz, 12);
      const arc = k.torus(r, 0.011, steel, hx, top, fz + r, Math.PI); arc.rotation.y = -Math.PI / 2;
      k.cyl(0.011, 0.009, 0.08, steel, hx, top - 0.08, fz + 2 * r, 12); k.cyl(0.013, 0.013, 0.015, 'dark', hx, top - 0.095, fz + 2 * r, 12);
      k.box(0.07, 0.014, 0.014, steel, hx + 0.05, 1.0, fz).rotation.z = 0.2;
    },
  },
  {
    id: 'bancada', name: 'Bancada (armário)', cat: 'cozinha', w: 0.8, d: 0.6, h: 0.92, colors: { a: '#f2efe9', b: '#3b3b3b', c: '#b9bec4' }, slots: ['Armário', 'Bancada', 'Puxadores'], surface: true,
    build(k) { k.box(0.76, 0.1, 0.52, 'dark', 0, 0, -0.02); cabinet(k, 0.8, 0.78, 0.58, 2, 'a', 'c', 0.1); k.box(0.8, 0.04, 0.6, 'b', 0, 0.88, 0); },
  },
  {
    id: 'aereo', name: 'Armário aéreo', cat: 'cozinha', w: 1.0, d: 0.35, h: 0.7, wall: true, elev: 1.5, colors: { a: '#f2efe9', b: '#b9bec4', c: '#ffffff' }, slots: ['Armário', 'Puxadores'], surface: true,
    toggles: [{ key: 'led', label: 'LED embaixo' }],
    build(k, o) { cabinet(k, 1.0, 0.7, 0.35, 2, 'a', 'b', 0, { handle: 'bottom' }); if (o.led) k.box(0.94, 0.008, 0.02, k.bulb(), 0, -0.008, 0.1); },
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
        const s = new K(k.colors, k.textures, k.presets); chair(s); s.g.position.set(x, 0, z); s.g.rotation.y = r; k.g.add(s.g);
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
    build(k, o) {
      // medidas reais (a escada não é esticada: os degraus são recalculados)
      const sc = (o && o.s) || [1, 1, 1];
      const W = 1.0 * sc[0], H = LEVEL_H * sc[1], D = 4.2 * sc[2];
      const { n, rise, run } = stairPlan(H, D);
      for (let i = 0; i < n; i++) {
        const z0 = D / 2 - i * run;
        k.box(W, 0.04, run + 0.02, 'a', 0, (i + 1) * rise - 0.04, z0 - run / 2);
        k.box(W - 0.04, (i + 1) * rise - 0.04, run, 'c', 0, 0, z0 - run / 2);
      }
      const gap = Math.max(1, Math.round(0.6 / run));
      const rx = W / 2 - 0.03;
      for (let i = 0; i < n; i += gap) k.cyl(0.015, 0.015, 0.9, 'b', rx, (i + 1) * rise, D / 2 - i * run - run / 2);
      // corrimão inclinado, do primeiro ao último degrau
      const za = D / 2 - run / 2, zb = D / 2 - (n - 1) * run - run / 2;
      const ya = rise + 0.9, yb = n * rise + 0.9;
      const Lr = Math.hypot(za - zb, yb - ya);
      const rail = k.cyl(0.025, 0.025, Lr, 'b', 0, 0, 0);
      rail.position.set(rx, (ya + yb) / 2, (za + zb) / 2);
      rail.rotation.x = Math.atan2(zb - za, yb - ya);
    },
  },
  {
    id: 'escadacaracol', name: 'Escada caracol', cat: 'estrutura', w: 2.0, d: 2.0, h: LEVEL_H, stairs: 'caracol', colors: { a: '#2a2a2a', b: '#2a2a2a', c: '#b07d4f' }, slots: ['Estrutura', 'Corrimão', 'Degraus'],
    build(k, o) {
      const sc = (o && o.s) || [1, 1, 1];
      const W = 2.0 * sc[0], H = LEVEL_H * sc[1], D = 2.0 * sc[2];
      const R = Math.min(W, D) / 2;
      const n = Math.max(6, Math.round(H / 0.18));
      const turn = Math.PI * 2 * 0.95;
      const tw = Math.min(0.5, Math.max(0.2, (turn / n) * R * 0.95)); // largura do degrau acompanha o ângulo
      k.cyl(0.07, 0.07, H + 0.9, 'a');
      for (let i = 0; i < n; i++) {
        const a = (i / n) * turn;
        const y = ((i + 1) * H) / n;
        const st = k.box(R * 0.92, 0.04, tw, 'c', 0, y - 0.04, 0);
        st.geometry.translate(R * 0.5, 0, 0);
        st.position.set(0, y - 0.02, 0);
        st.rotation.y = -a;
        k.cyl(0.012, 0.012, 0.9, 'b', Math.cos(a) * R * 0.95, y, Math.sin(a) * R * 0.95);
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
        const s = new K(k.colors, k.textures, k.presets); chair(s); s.g.position.set(x, 0, z); s.g.rotation.y = r; k.g.add(s.g);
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
  // ================= Novos itens (referência: interiores do Planner 5D) =================
  // ---- COZINHA ----
  {
    id: 'aereovidro', name: 'Armário aéreo com vidro', cat: 'cozinha', w: 0.9, d: 0.35, h: 0.7, wall: true, elev: 1.5,
    colors: { a: '#f2efe9', b: '#b9bec4', c: '#f4f1ea' }, slots: ['Armário', 'Metal', 'Louças'], toggles: [{ key: 'led', label: 'LED embaixo' }],
    build(k, o) {
      cabinet(k, 0.9, 0.7, 0.35, 2, 'a', 'b', 0, { glass: true, shelves: 2, handle: 'bottom', toe: 0 });
      const s1 = 0.7 / 3 + 0.006, s2 = (0.7 * 2) / 3 + 0.006, z = -0.02;
      for (let i = 0; i < 6; i++) k.cyl(0.095, 0.08, 0.011, 'c', -0.25, 0.016 + i * 0.011, z, 20); // pilha de pratos
      for (const x of [0.02, 0.12, 0.22, 0.32]) { k.cyl(0.032, 0.026, 0.07, 'c', x, 0.016, z, 14); }
      for (let i = 0; i < 2; i++) k.cyl(0.08, 0.045, 0.07, 'c', -0.25, s1 + i * 0.05, z, 18); // tigelas empilhadas
      for (const x of [0.0, 0.1, 0.2, 0.3]) k.cyl(0.03, 0.026, 0.12, 'glass', x, s1, z, 12); // copos
      for (const x of [-0.3, -0.12, 0.06]) k.cyl(0.07, 0.04, 0.06, 'c', x, s2, z, 18);
      k.cyl(0.045, 0.045, 0.16, 'c', 0.26, s2, z, 14); k.sph(0.05, 'c', 0.26, s2 + 0.2, z);
      if (o.led) k.box(0.84, 0.008, 0.02, k.bulb(), 0, -0.008, 0.1);
    },
  },
  {
    id: 'coifa', name: 'Coifa de parede (inox)', cat: 'cozinha', w: 0.9, d: 0.5, h: 1.1, wall: true, elev: 1.5,
    colors: { a: '#c4c9ce', b: '#2a2a2a', c: '#ffffff' }, slots: ['Inox', 'Detalhes'],
    build(k) {
      const steel = k.mat('a', { metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide });
      frustum(k, 0.9, 0.5, 0.32, 0.3, 0.32, steel, 0, 0, 0, -0.1);
      k.box(0.32, 0.78, 0.3, steel, 0, 0.32, -0.1);
      k.box(0.8, 0.012, 0.42, 'b', 0, 0, -0.01); // filtro
      for (const x of [-0.25, 0.25]) k.cyl(0.028, 0.028, 0.006, k.bulb(), x, -0.004, 0.1, 16);
      k.box(0.12, 0.012, 0.012, 'b', 0, 0.1, 0.168).rotation.x = -0.55; // botões
    },
  },
  {
    id: 'torrequente', name: 'Torre quente (forno + micro-ondas)', cat: 'cozinha', w: 0.6, d: 0.6, h: 2.2,
    colors: { a: '#f2efe9', b: '#b9bec4', c: '#1a1a1a' }, slots: ['Armário', 'Inox', 'Painel e vidro'],
    build(k) {
      const W = 0.6, D = 0.6, H = 2.2, fz = D / 2 - 0.012;
      const steel = k.mat('b', { metalness: 0.85, roughness: 0.3 });
      const gl = k.mat('c', { roughness: 0.08, metalness: 0.3 });
      k.box(0.56, 0.08, 0.5, 'dark', 0, 0, -0.03);
      k.box(W, H - 0.08, D - 0.012, 'a', 0, 0.08, -0.006);
      shakerFront(k, W - 0.006, 0.46, 0, 0.083, fz, 'a'); barHandle(k, steel, 0, 0.5, 0.3, D / 2 + 0.006, 0.01, true);
      // forno
      k.box(0.594, 0.6, 0.025, steel, 0, 0.57, fz + 0.0125);
      k.box(0.46, 0.34, 0.006, gl, 0, 0.62, fz + 0.026);
      barHandle(k, steel, 0, 0.99, 0.42, fz + 0.025, 0.014, true);
      k.box(0.1, 0.03, 0.004, 'screen', 0, 1.09, fz + 0.026);
      for (const x of [-0.2, -0.13, 0.13, 0.2]) zcyl(k, 0.015, 0.02, 'dark', x, 1.09, fz + 0.035);
      // micro-ondas
      k.box(0.594, 0.4, 0.025, steel, 0, 1.2, fz + 0.0125);
      k.box(0.34, 0.28, 0.006, gl, -0.08, 1.26, fz + 0.026);
      barHandle(k, steel, 0.125, 1.4, 0.26, fz + 0.025, 0.012);
      k.box(0.08, 0.03, 0.004, 'screen', 0.22, 1.5, fz + 0.026);
      for (let i = 0; i < 3; i++) zcyl(k, 0.012, 0.01, 'dark', 0.22, 1.43 - i * 0.05, fz + 0.03);
      // porta superior
      shakerFront(k, W - 0.006, 0.567, 0, 1.632, fz, 'a'); barHandle(k, steel, 0.22, 1.632 + 0.07 + 0.1, 0.2, D / 2 + 0.006);
    },
  },
  {
    id: 'geladeiraduplex', name: 'Geladeira duplex inox', cat: 'cozinha', w: 0.9, d: 0.75, h: 1.8, colors: { a: '#b7bcc2', b: '#8f959b', c: '#1a1a1a' }, slots: ['Inox', 'Puxadores', 'Painel'],
    build(k) {
      const steel = k.mat('a', { metalness: 0.65, roughness: 0.32 });
      k.box(0.84, 0.05, 0.62, 'dark', 0, 0, -0.03);
      k.rbox(0.9, 1.75, 0.69, 0.015, 'a', 0, 0.05, -0.03);
      k.rbox(0.396, 1.7, 0.04, 0.012, steel, -0.25, 0.07, 0.34);
      k.rbox(0.496, 1.7, 0.04, 0.012, steel, 0.2, 0.07, 0.34);
      barHandle(k, 'b', -0.09, 1.1, 0.8, 0.36, 0.022); barHandle(k, 'b', -0.005, 1.1, 0.8, 0.36, 0.022);
      k.box(0.2, 0.3, 0.006, 'c', -0.26, 1.04, 0.36); // painel do dispenser
      k.box(0.12, 0.04, 0.004, 'screen', -0.26, 1.28, 0.366);
      k.box(0.12, 0.1, 0.006, 'black', -0.26, 1.08, 0.366);
      k.box(0.78, 0.025, 0.002, 'dark', 0, 0.0, 0.31);
    },
  },
  {
    id: 'nichocozinha', name: 'Prateleira aberta com potes', cat: 'cozinha', w: 0.9, d: 0.22, h: 0.62, wall: true, elev: 1.4, surface: true,
    colors: { a: '#a47a52', b: '#2a2a2a', c: '#d9b36a' }, slots: ['Madeira', 'Tampas', 'Conteúdo'],
    build(k) {
      const jar = (x, y, r, hh, z = 0) => {
        k.cyl(r, r, hh, 'glass', x, y, z, 16); k.cyl(r * 0.9, r * 0.9, hh * 0.72, 'c', x, y + 0.003, z, 16); k.cyl(r * 1.04, r * 1.04, 0.016, 'b', x, y + hh, z, 16);
      };
      for (const y of [0.1, 0.42]) {
        k.box(0.9, 0.03, 0.22, 'a', 0, y, 0);
        for (const s of [-1, 1]) { k.box(0.016, y > 0.2 ? 0.1 : 0.1, 0.012, 'b', s * 0.36, y - 0.1, -0.1); k.box(0.016, 0.012, 0.19, 'b', s * 0.36, y - 0.012, -0.005); }
      }
      jar(-0.34, 0.13, 0.04, 0.12); jar(-0.25, 0.13, 0.045, 0.15); jar(-0.15, 0.13, 0.04, 0.1);
      for (let i = 0; i < 3; i++) k.cyl(0.08 - i * 0.006, 0.045, 0.045, 'white', 0.08, 0.13 + i * 0.04, 0, 18);
      k.cyl(0.032, 0.03, 0.08, 'white', 0.3, 0.13, 0.03, 14); k.cyl(0.032, 0.03, 0.08, 'white', 0.37, 0.13, -0.02, 14);
      k.box(0.12, 0.2, 0.012, 'a', 0.22, 0.13, -0.07).rotation.x = -0.12;
      jar(-0.35, 0.45, 0.05, 0.17); jar(-0.25, 0.45, 0.045, 0.13); jar(-0.15, 0.45, 0.05, 0.19); jar(-0.04, 0.45, 0.04, 0.11);
      k.cyl(0.05, 0.04, 0.07, 'white', 0.22, 0.45, 0, 16); for (let i = 0; i < 4; i++) k.sph(0.04, i % 2 ? 'leaf' : 'leaf2', 0.22 + Math.cos(i * 1.6) * 0.03, 0.56 + (i % 2) * 0.03, Math.sin(i * 1.6) * 0.03, 1, 1.2, 1);
      k.cyl(0.035, 0.03, 0.1, 'white', 0.35, 0.45, 0.02, 14);
    },
  },
  {
    id: 'cooktop', name: 'Bancada com cooktop', cat: 'cozinha', w: 0.9, d: 0.6, h: 0.92, surface: true,
    colors: { a: '#f2efe9', b: '#3b3b3b', c: '#111111' }, slots: ['Armário', 'Bancada', 'Vidro do cooktop'],
    build(k) {
      k.box(0.86, 0.1, 0.52, 'dark', 0, 0, -0.02);
      cabinet(k, 0.9, 0.78, 0.58, 2, 'a', 'metal', 0.1);
      k.box(0.9, 0.04, 0.6, 'b', 0, 0.88, 0);
      k.rbox(0.6, 0.012, 0.52, 0.004, k.mat('c', { roughness: 0.06, metalness: 0.4 }), 0, 0.92, 0);
      for (const s of [-1, 1]) { k.box(0.612, 0.004, 0.008, 'metal', 0, 0.92, s * 0.264); k.box(0.008, 0.004, 0.52, 'metal', s * 0.304, 0.92, 0); }
      for (const [x, z, r] of [[-0.15, -0.1, 0.07], [0.15, -0.1, 0.055], [-0.15, 0.1, 0.05], [0.15, 0.1, 0.075]]) {
        k.torus(r, 0.0025, 'metal', x, 0.9335, z).rotation.x = Math.PI / 2;
        k.torus(r * 0.55, 0.002, 'metal', x, 0.9335, z).rotation.x = Math.PI / 2;
      }
      for (let i = 0; i < 6; i++) k.cyl(0.007, 0.007, 0.001, 'metal', -0.15 + i * 0.06, 0.9335, 0.225, 10);
    },
  },
  {
    id: 'barrafacas', name: 'Barra de facas', cat: 'cozinha', w: 0.45, d: 0.05, h: 0.3, wall: true, elev: 1.3,
    colors: { a: '#a47a52', b: '#c8ccd0', c: '#222222' }, slots: ['Madeira', 'Lâminas', 'Cabos'],
    build(k) {
      k.rbox(0.45, 0.04, 0.025, 0.008, 'a', 0, 0.26, -0.01);
      const blade = k.mat('b', { metalness: 0.9, roughness: 0.25 });
      [[-0.15, 0.17, 0.045], [-0.05, 0.14, 0.03], [0.05, 0.19, 0.04], [0.15, 0.12, 0.03]].forEach(([x, bl, bw]) => {
        k.box(bw, bl, 0.003, blade, x, 0.26 - bl + 0.01, 0.006);
        k.rbox(0.02, 0.095, 0.016, 0.006, 'c', x, 0.26 - bl - 0.085, 0.006);
      });
    },
  },
  // ---- JANTAR ----
  {
    id: 'cadeiraveludo', name: 'Cadeira de jantar em veludo', cat: 'jantar', w: 0.55, d: 0.58, h: 0.85, colors: { a: '#2f6f6a', b: '#1a1a1a', c: '#c9a227' }, slots: ['Estofado', 'Pés', 'Ponteiras'],
    build(k) {
      const velvet = k.mat('a', { roughness: 0.95 });
      const blk = k.mat('b', { metalness: 0.6, roughness: 0.4 });
      const gold = k.mat('c', { metalness: 0.9, roughness: 0.25 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const bot = new THREE.Vector3(sx * 0.225, 0, sz * 0.22), top = new THREE.Vector3(sx * 0.19, 0.4, sz * 0.19);
        const mid = bot.clone().lerp(top, 0.14);
        rope(k, bot, mid, 0.0115, gold); rope(k, mid, top, 0.0095, blk);
      }
      k.rbox(0.46, 0.04, 0.46, 0.015, blk, 0, 0.36, 0.02);
      k.rbox(0.45, 0.11, 0.5, 0.045, velvet, 0, 0.39, 0.02); // assento grosso
      arcWall(k, 0.25, 0, -0.02, 2.0, 0.42, 0.14, 0.43, 0.05, velvet, 0.02, 0.2); // concha: encosto que abraça e vira braços
    },
  },
  {
    id: 'mesamacica', name: 'Mesa de madeira maciça', cat: 'jantar', w: 2.0, d: 0.95, h: 0.76, surface: true, colors: { a: '#9a6b43', b: '#7a5232', c: '#ffffff' }, slots: ['Tampo', 'Pés'],
    build(k) {
      k.rbox(2.0, 0.07, 0.95, 0.012, 'a', 0, 0.69, 0);
      for (const z of [-0.158, 0.158]) k.box(1.96, 0.002, 0.003, 'dark', 0, 0.759, z);
      for (const s of [-1, 1]) { k.box(1.7, 0.1, 0.03, 'b', 0, 0.59, s * 0.37); k.box(0.03, 0.1, 0.7, 'b', s * 0.84, 0.59, 0); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.1, 0.69, 0.1, 'b', sx * 0.86, 0, sz * 0.36);
      k.box(1.62, 0.05, 0.07, 'b', 0, 0.22, 0);
    },
  },
  // ---- ILUMINAÇÃO ----
  {
    id: 'spot', name: 'Spot embutido', cat: 'luz', w: 0.1, d: 0.1, h: 0.03, ceiling: true, colors: { a: '#f6f6f4', b: '#ffffff', c: '#ffffff' }, slots: ['Aro'], light: { y: 0, color: '#fff2dd', intensity: 4, dist: 6 },
    build(k) { k.cyl(0.05, 0.05, 0.012, 'a', 0, 0.018, 0, 24); k.cyl(0.036, 0.036, 0.004, k.bulb(), 0, 0.014, 0, 24); },
  },
  {
    id: 'pendenteanel', name: 'Pendente anel LED', cat: 'luz', w: 0.8, d: 0.8, h: 1.1, ceiling: true, colors: { a: '#1f1f1f', b: '#1f1f1f', c: '#ffffff' }, slots: ['Anel', 'Cabos'], light: { y: 0.08, color: '#ffe2b0', intensity: 7, dist: 9 },
    build(k) {
      k.torus(0.35, 0.022, 'a', 0, 0.14, 0).rotation.x = Math.PI / 2;
      k.torus(0.35, 0.015, k.bulb(), 0, 0.118, 0).rotation.x = Math.PI / 2;
      k.cyl(0.07, 0.07, 0.025, 'b', 0, 1.075, 0);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + 0.4;
        rope(k, new THREE.Vector3(Math.cos(a) * 0.35, 0.16, Math.sin(a) * 0.35), new THREE.Vector3(Math.cos(a) * 0.04, 1.075, Math.sin(a) * 0.04), 0.003, 'b');
      }
    },
  },
  {
    id: 'pendentelinear', name: 'Pendente linear', cat: 'luz', w: 1.4, d: 0.12, h: 1.0, ceiling: true, colors: { a: '#1f1f1f', b: '#1f1f1f', c: '#ffffff' }, slots: ['Barra', 'Cabos'], light: { y: 0.15, color: '#ffe2b0', intensity: 7, dist: 8 },
    build(k) {
      k.rbox(1.4, 0.05, 0.07, 0.015, 'a', 0, 0.2, 0);
      k.box(1.34, 0.006, 0.05, k.bulb(), 0, 0.196, 0);
      for (const x of [-0.5, 0.5]) { k.cyl(0.035, 0.035, 0.02, 'b', x, 0.98, 0, 14); rope(k, new THREE.Vector3(x, 0.25, 0), new THREE.Vector3(x, 0.98, 0), 0.003, 'b'); }
    },
  },
  {
    id: 'trilho', name: 'Trilho com spots', cat: 'luz', w: 1.2, d: 0.12, h: 0.3, ceiling: true, colors: { a: '#1f1f1f', b: '#ffffff', c: '#ffffff' }, slots: ['Metal'], light: { y: 0.1, color: '#fff2dd', intensity: 5, dist: 7 },
    build(k) {
      k.box(1.2, 0.025, 0.03, 'a', 0, 0.275, 0);
      [[-0.4, 0.55, 0.15], [0, 0.5, -0.1], [0.4, 0.6, 0.12]].forEach(([x, tx, tz]) => {
        const g = subGroup(k, x, 0.265, 0, () => {
          k.box(0.016, 0.04, 0.016, 'a', 0, -0.035, 0);
          k.cyl(0.032, 0.038, 0.1, 'a', 0, -0.145, 0, 16);
          k.cyl(0.028, 0.028, 0.004, k.bulb(), 0, -0.147, 0, 16);
        });
        g.rotation.set(tx, 0, tz);
      });
    },
  },
  // ---- SALA ----
  {
    id: 'sofacanto', name: 'Sofá de canto modular', cat: 'sala', w: 2.9, d: 1.8, h: 0.86, colors: { a: '#8b9a8a', b: '#2a2a2a', c: '#e9e1d2' }, slots: ['Tecido', 'Pés', 'Almofadas'],
    build(k) {
      const W = 2.9, lh = 0.12;
      for (const [x, z] of [[-1.35, -0.8], [-1.35, -0.05], [0, -0.8], [0, -0.05], [1.35, -0.8], [1.35, 0.8], [0.6, 0.8], [0.6, -0.05]]) k.cyl(0.026, 0.013, lh, 'b', x, 0, z, 12);
      k.rbox(W, 0.2, 0.95, 0.05, 'a', 0, lh, -0.425);
      k.rbox(0.95, 0.2, 0.85, 0.05, 'a', W / 2 - 0.475, lh, 0.475);
      k.rbox(0.2, 0.52, 0.95, 0.09, 'a', -W / 2 + 0.1, lh, -0.425);
      k.rbox(0.2, 0.52, 1.8, 0.09, 'a', W / 2 - 0.1, lh, 0);
      k.rbox(W - 0.02, 0.5, 0.2, 0.08, 'a', 0, lh + 0.2, -0.8);
      for (let i = 0; i < 2; i++) k.rbox(0.861, 0.15, 0.68, 0.06, 'a', -1.25 + 0.4375 + 0.875 * i, lh + 0.2, -0.31);
      k.rbox(0.73, 0.15, 1.53, 0.06, 'a', 0.875, lh + 0.2, 0.115);
      for (const x of [-0.375, 0.505]) k.box(0.004, 0.012, 0.68, 'dark', x, lh + 0.206, -0.31);
      for (let i = 0; i < 3; i++) k.rbox(0.8, 0.4, 0.15, 0.07, 'a', -1.25 + 0.4167 + 0.8333 * i, lh + 0.3, -0.62).rotation.x = -0.17;
      k.rbox(0.4, 0.4, 0.12, 0.05, 'c', -1.0, lh + 0.36, -0.5).rotation.set(-0.3, 0.3, 0);
      k.rbox(0.4, 0.4, 0.12, 0.05, 'c', 1.0, lh + 0.36, -0.5).rotation.set(-0.3, -0.3, 0);
    },
  },
  {
    id: 'poltronaboucle', name: 'Poltrona bouclê', cat: 'sala', w: 0.8, d: 0.78, h: 0.78, colors: { a: '#efe9dd', b: '#6b4a2f', c: '#ffffff' }, slots: ['Bouclê', 'Pés'],
    build(k) {
      const bou = k.mat('a', { roughness: 1 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rope(k, new THREE.Vector3(sx * 0.3, 0, sz * 0.27), new THREE.Vector3(sx * 0.22, 0.16, sz * 0.2), 0.017, 'b');
      k.rbox(0.62, 0.17, 0.64, 0.07, bou, 0, 0.13, 0);
      arcWall(k, 0.3, 0, -0.02, 1.9, 0.18, 0.26, 0.6, 0.17, bou, 0.07, 0.12);
      k.rbox(0.56, 0.15, 0.5, 0.07, bou, 0, 0.27, 0.05);
    },
  },
  {
    id: 'estantevazada', name: 'Estante vazada divisória', cat: 'sala', w: 1.2, d: 0.35, h: 1.9, colors: { a: '#a47a52', b: '#2a2a2a', c: '#e9e4da' }, slots: ['Madeira', 'Ripas', 'Objetos'],
    build(k) {
      const W = 1.2, D = 0.35, H = 1.9;
      for (const x of [-0.585, -0.195, 0.195, 0.585]) k.box(0.03, H, D, 'a', x, 0, 0);
      for (const y of [0, 0.38, 0.76, 1.14, 1.52, H - 0.03]) k.box(W, 0.03, D, 'a', 0, y, 0);
      for (const [cx, y0, hh] of [[0, 0.03, 0.35], [-0.39, 1.55, 0.32], [0.39, 1.55, 0.32]]) for (let i = 0; i < 7; i++) k.box(0.012, hh, 0.014, 'b', cx - 0.15 + i * 0.05, y0, D / 2 - 0.03);
      subGroup(k, -0.39, 0, 0, () => bookRow(k, 0.34, 0.41, 0, 0.22, 3));
      k.sph(0.08, 'c', 0, 0.51, 0, 1, 1.2, 1); k.cyl(0.03, 0.04, 0.08, 'c', 0, 0.59, 0, 14);
      k.box(0.24, 0.04, 0.2, 'c', 0.39, 0.41, 0); k.box(0.2, 0.04, 0.18, 'b', 0.39, 0.45, 0); k.sph(0.045, 'a', 0.39, 0.53, 0);
      k.cyl(0.04, 0.05, 0.28, 'c', -0.39, 0.79, 0, 16);
      k.box(0.24, 0.05, 0.2, 'b', 0, 0.79, 0); k.box(0.22, 0.04, 0.18, 'c', 0, 0.84, 0); k.cyl(0.04, 0.04, 0.12, 'a', 0, 0.88, 0, 14);
      subGroup(k, 0.39, 0, 0, () => bookRow(k, 0.34, 0.79, 0, 0.22, 5));
      subGroup(k, -0.39, 0, 0, () => bookRow(k, 0.34, 1.17, 0, 0.22, 8));
      subGroup(k, 0, 1.17, 0, () => plant(k, 0.3, 0.06, 'c'));
      k.cyl(0.05, 0.035, 0.1, 'c', 0.39, 1.17, 0, 16); k.sph(0.06, 'c', 0.39, 1.4, 0, 1, 0.9, 1);
      k.sph(0.07, 'c', 0, 1.62, 0, 1, 1.15, 1);
    },
  },
  {
    id: 'tapetepeludo', name: 'Tapete redondo felpudo', cat: 'sala', w: 1.6, d: 1.6, h: 0.025, colors: { a: '#efe9dd', b: '#ffffff', c: '#ffffff' }, slots: ['Felpudo'], rug: true,
    build(k) {
      k.cyl(0.79, 0.79, 0.014, 'a', 0, 0, 0, 36);
      for (let r = 0.77, i = 0; r > 0.05; r -= 0.07, i++) { const t = k.torus(r, 0.022, 'a', 0, 0.012, 0); t.rotation.x = Math.PI / 2; t.scale.z = 0.55; }
      k.cyl(0.07, 0.07, 0.02, 'a', 0, 0.005, 0, 14);
    },
  },
  // ---- DECORAÇÃO ----
  {
    id: 'vasogalhos', name: 'Vaso com galhos secos', cat: 'decor', w: 0.4, d: 0.4, h: 1.0, colors: { a: '#e9e1d3', b: '#6b5646', c: '#d9c3a0' }, slots: ['Vaso', 'Galhos', 'Folhas secas'],
    build(k) {
      k.cyl(0.07, 0.09, 0.04, 'a', 0, 0, 0, 20); k.sph(0.12, 'a', 0, 0.17, 0, 1, 1.25, 1); k.cyl(0.045, 0.07, 0.1, 'a', 0, 0.26, 0, 18);
      k.cyl(0.04, 0.04, 0.004, 'dark', 0, 0.357, 0, 14);
      const p0 = new THREE.Vector3(0, 0.34, 0);
      for (let i = 0; i < 8; i++) {
        const f = i * 2.4, al = 0.12 + 0.34 * (((i * 37) % 10) / 10), L = 0.5 + 0.14 * (((i * 53) % 10) / 10);
        const dir = new THREE.Vector3(Math.sin(al) * Math.cos(f), Math.cos(al), Math.sin(al) * Math.sin(f));
        const end = p0.clone().addScaledVector(dir, L);
        rope(k, p0, end, 0.0045, 'b');
        for (const t of [0.55, 0.8]) {
          const q = p0.clone().addScaledVector(dir, L * t);
          const d2 = dir.clone().add(new THREE.Vector3(Math.sin(f + 1.3 + t * 3) * 0.7, 0.15, Math.cos(f + 1.3 + t * 3) * 0.7)).normalize();
          const e2 = q.clone().addScaledVector(d2, 0.2);
          rope(k, q, e2, 0.003, 'b'); k.sph(0.012, 'c', e2.x, e2.y, e2.z, 1, 1.6, 1);
        }
        k.sph(0.014, 'c', end.x, end.y, end.z, 1, 1.8, 1);
      }
    },
  },
  {
    id: 'fruteira', name: 'Fruteira com frutas', cat: 'decor', w: 0.36, d: 0.36, h: 0.2, colors: { a: '#c9a27a', b: '#c0392b', c: '#f08a24' }, slots: ['Fruteira', 'Maçãs', 'Laranjas'],
    build(k) {
      k.cyl(0.08, 0.08, 0.012, 'a', 0, 0, 0, 20);
      openCone(k, 0.17, 0.08, 0.09, 'a', 0, 0, 0, 24); k.torus(0.17, 0.006, 'a', 0, 0.09, 0).rotation.x = Math.PI / 2;
      k.cyl(0.15, 0.15, 0.004, 'dark', 0, 0.075, 0, 20);
      const F2 = [[0, 0.12, 0, 'b'], [0.09, 0.115, 0.04, 'c'], [-0.08, 0.115, 0.05, 'c'], [-0.03, 0.115, -0.09, 'b'], [0.07, 0.115, -0.07, 'leaf2'], [0.0, 0.18, 0.0, 'c'], [-0.06, 0.17, -0.03, 'b']];
      for (const [x, y, z, m] of F2) k.sph(0.045, m, x, y, z, 1, 0.92, 1);
      k.cyl(0.003, 0.003, 0.02, 'trunk', 0, 0.215, 0, 6);
    },
  },
  {
    id: 'potes', name: 'Conjunto de potes', cat: 'decor', w: 0.4, d: 0.2, h: 0.22, colors: { a: '#a47a52', b: '#d9b36a', c: '#ffffff' }, slots: ['Madeira', 'Conteúdo'],
    build(k) {
      k.rbox(0.4, 0.015, 0.2, 0.005, 'a');
      [[-0.14, 0.065, 0.2], [-0.04, 0.05, 0.14], [0.06, 0.055, 0.17], [0.15, 0.04, 0.11]].forEach(([x, r, hh]) => {
        k.cyl(r, r, hh, 'glass', x, 0.015, 0, 18); k.cyl(r * 0.88, r * 0.88, hh * 0.7, 'b', x, 0.018, 0, 18);
        k.cyl(r * 1.04, r * 1.04, 0.02, 'a', x, 0.015 + hh, 0, 18);
      });
    },
  },
  {
    id: 'plantapendente', name: 'Planta pendente', cat: 'decor', w: 0.5, d: 0.5, h: 1.2, ceiling: true, colors: { a: '#e8dcc8', b: '#a47a52', c: '#ffffff' }, slots: ['Vaso', 'Cordas'],
    build(k) {
      const hook = new THREE.Vector3(0, 1.2, 0);
      k.cyl(0.02, 0.02, 0.015, 'b', 0, 1.185, 0, 10);
      for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; rope(k, new THREE.Vector3(Math.cos(a) * 0.14, 0.92, Math.sin(a) * 0.14), hook, 0.003, 'b'); }
      k.cyl(0.14, 0.09, 0.15, 'a', 0, 0.78, 0, 24); k.cyl(0.125, 0.125, 0.01, 'soil', 0, 0.925, 0, 20);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.sph(0.09, i % 2 ? 'leaf' : 'leaf2', Math.cos(a) * 0.08, 1.0, Math.sin(a) * 0.08, 1, 0.7, 1); }
      for (let s = 0; s < 7; s++) {
        const a = s * 0.9 + 0.2, n = 3 + (s % 4);
        for (let j = 0; j < n; j++) k.sph(0.032, (s + j) % 2 ? 'leaf' : 'leaf2', Math.cos(a) * (0.16 + 0.015 * Math.sin(j)), 0.84 - j * 0.1, Math.sin(a) * (0.16 + 0.015 * Math.sin(j)), 1, 1.6, 0.7);
      }
    },
  },
  {
    id: 'quadroabstrato', name: 'Quadro abstrato grande', cat: 'decor', w: 1.2, d: 0.04, h: 0.9, wall: true, elev: 1.2, colors: { a: '#d9774a', b: '#2f5d62', c: '#1f1f1f' }, slots: ['Cor 1', 'Cor 2', 'Moldura'],
    build(k) {
      k.box(1.2, 0.9, 0.035, 'c');
      k.box(1.16, 0.86, 0.006, 'white', 0, 0.02, 0.019);
      zcyl(k, 0.27, 0.004, 'a', -0.22, 0.5, 0.024, 32);
      zcyl(k, 0.18, 0.004, 'b', 0.26, 0.36, 0.026, 28);
      zcyl(k, 0.1, 0.004, 'white', 0.1, 0.62, 0.028, 24);
      k.box(0.6, 0.07, 0.004, 'c', 0.15, 0.24, 0.03).rotation.z = 0.3;
      k.box(0.5, 0.02, 0.004, 'a', 0.28, 0.63, 0.027).rotation.z = -0.15;
      k.box(0.03, 0.5, 0.004, 'b', -0.5, 0.22, 0.027);
    },
  },
  {
    id: 'espelhoredondo', name: 'Espelho redondo com moldura', cat: 'decor', w: 0.8, d: 0.04, h: 0.8, wall: true, elev: 1.0, colors: { a: '#b8924a', b: '#ffffff', c: '#ffffff' }, slots: ['Moldura'],
    build(k) {
      zcyl(k, 0.37, 0.012, 'mirror', 0, 0.4, 0.014, 40);
      zcyl(k, 0.38, 0.016, 'dark', 0, 0.4, 0.004, 40);
      k.torus(0.385, 0.017, k.mat('a', { metalness: 0.8, roughness: 0.3 }), 0, 0.4, 0.02);
    },
  },
  // ---- QUARTO ----
  {
    id: 'camaestofada', name: 'Cama casal com cabeceira estofada', cat: 'quarto', w: 1.8, d: 2.15, h: 1.35, colors: { a: '#c8b8a6', b: '#f1ede6', c: '#8a9a8f' }, slots: ['Cabeceira', 'Roupa de cama', 'Manta e almofadas'],
    build(k) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.04, 0.025, 0.1, 'black', sx * 0.82, 0, sz * 0.9 + 0.04, 10);
      k.rbox(1.8, 0.22, 2.0, 0.03, 'trunk', 0, 0.1, 0.04);
      k.rbox(1.72, 0.24, 1.92, 0.06, 'white', 0, 0.3, 0.07);
      k.rbox(1.78, 0.1, 1.5, 0.045, 'b', 0, 0.5, 0.27);
      for (const s of [-1, 1]) k.rbox(0.05, 0.3, 1.5, 0.025, 'b', s * 0.89, 0.25, 0.27);
      k.rbox(1.74, 0.07, 0.28, 0.03, 'white', 0, 0.58, -0.38);
      k.rbox(1.76, 0.06, 0.42, 0.025, 'c', 0, 0.595, 0.72);
      k.rbox(1.74, 0.3, 0.05, 0.025, 'c', 0, 0.3, 1.0);
      // cabeceira estofada com canais
      k.rbox(1.8, 1.25, 0.1, 0.05, 'a', 0, 0.1, -1.025);
      const n = Math.floor((1.8 - 0.1) / 0.15);
      for (let i = 0; i < n; i++) k.rbox(0.13, 1.1, 0.05, 0.022, 'a', -0.85 + 0.075 + i * (1.7 / n), 0.17, -0.97);
      for (const x of [-0.45, 0.45]) k.rbox(0.62, 0.15, 0.38, 0.07, 'white', x, 0.62, -0.72).rotation.x = -0.25;
      for (const x of [-0.3, 0.3]) k.rbox(0.45, 0.13, 0.3, 0.06, 'c', x, 0.7, -0.52).rotation.x = -0.3;
      k.rbox(0.5, 0.12, 0.22, 0.05, 'a', 0, 0.74, -0.42).rotation.x = -0.35;
    },
  },
  // ---- BANHEIRO ----
  {
    id: 'cubaapoio', name: 'Bancada com cuba de apoio', cat: 'banheiro', w: 0.9, d: 0.48, h: 0.8, wall: true, elev: 0.45, surface: true, colors: { a: '#6b4a2f', b: '#fbfbfb', c: '#e4e8ec' }, slots: ['Gabinete', 'Cuba', 'Metais'],
    build(k) {
      const steel = k.mat('c', { metalness: 0.9, roughness: 0.25 });
      cabinet(k, 0.9, 0.42, 0.48, 2, 'a', 'c', 0, { toe: 0, handle: 'top' });
      k.rbox(0.92, 0.04, 0.5, 0.008, 'b', 0, 0.42, 0);
      // cuba de apoio
      openCone(k, 0.19, 0.14, 0.13, 'b', 0, 0.46, 0.02, 32, { roughness: 0.12 }); k.cyl(0.14, 0.14, 0.008, 'b', 0, 0.46, 0.02, 32);
      k.torus(0.19, 0.008, k.mat('b', { roughness: 0.12 }), 0, 0.59, 0.02).rotation.x = Math.PI / 2;
      k.cyl(0.026, 0.026, 0.004, steel, 0, 0.467, 0.02, 16);
      // torneira alta
      k.cyl(0.02, 0.024, 0.03, steel, 0, 0.46, -0.17, 16); k.cyl(0.011, 0.011, 0.3, steel, 0, 0.49, -0.17, 12);
      const arc = k.torus(0.05, 0.01, steel, 0, 0.79, -0.12, Math.PI); arc.rotation.y = -Math.PI / 2;
      k.cyl(0.01, 0.008, 0.06, steel, 0, 0.73, -0.07, 12);
      k.cyl(0.008, 0.008, 0.045, steel, 0.03, 0.62, -0.17, 10).rotation.z = Math.PI / 2.6;
    },
  },
  {
    id: 'rackbranco', name: 'Rack branco com pés de madeira', cat: 'sala', w: 1.8, d: 0.4, h: 0.46, colors: { a: '#f7f5f1', b: '#a9774a', c: '#ffffff' }, slots: ['Corpo', 'Pés', 'Tampo'], surface: true,
    build(k) {
      const yb = 0.17, hb = 0.26, W = 1.74, zb = 0.185;
      // pés de madeira levemente abertos para fora
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const lg = frustum(k, 0.028, 0.028, 0.05, 0.05, 0.17, 'b', 0, 0, 0);
        const ax = 0.13, az = 0.1;
        lg.rotation.set(sz * az, 0, -sx * ax);
        lg.position.set(sx * 0.79 + sx * 0.17 * Math.sin(ax), 0, sz * 0.12 + sz * 0.17 * Math.sin(az));
      }
      // friso de madeira na base do corpo
      k.box(W - 0.1, 0.05, 0.02, 'b', 0, 0.12, zb - 0.045); k.box(W - 0.1, 0.05, 0.02, 'b', 0, 0.12, -zb + 0.045);
      for (const s of [-1, 1]) k.box(0.02, 0.05, 2 * zb - 0.1, 'b', s * (W / 2 - 0.05), 0.12, 0);
      // corpo laqueado
      k.box(W, hb, 0.012, 'a', 0, yb, -zb + 0.006);
      k.box(W, 0.016, 2 * zb, 'a', 0, yb, 0);
      k.box(W, 0.016, 2 * zb, 'a', 0, yb + hb - 0.016, 0);
      for (const s of [-1, 1]) k.box(0.02, hb, 2 * zb, 'a', s * (W / 2 - 0.01), yb, 0);
      for (const s of [-1, 1]) k.box(0.02, hb, 2 * zb, 'a', s * 0.19, yb, 0);
      // nicho central com prateleira
      k.box(0.36, 0.016, 0.33, 'a', 0, yb + 0.115, -0.01);
      // gavetas (blocos + frentes sem puxador)
      for (const s of [-1, 1]) {
        k.box(0.64, hb - 0.032, 0.34, 'a', s * 0.53, yb + 0.016, 0);
        k.box(0.66, hb - 0.012, 0.016, 'a', s * 0.525, yb + 0.006, zb - 0.002);
        k.box(0.003, hb - 0.012, 0.002, 'dark', s * 0.195, yb + 0.006, zb + 0.0065);
      }
      k.box(W - 0.02, 0.003, 0.002, 'dark', 0, yb + hb - 0.007, zb + 0.0065);
      // tampo mais claro e brilhante, com beiral
      k.rbox(1.8, 0.03, 0.4, 0.006, k.mat('c', { roughness: 0.12 }), 0, yb + hb, 0);
    },
  },
  {
    id: 'aparadorferro', name: 'Aparador de ferro com tampo de vidro', cat: 'sala', w: 1.0, d: 0.38, h: 0.78, colors: { a: '#f2efe9', b: '#cfe8f5', c: '#f2efe9' }, slots: ['Ferro', 'Tampo', 'Detalhes'], surface: true,
    build(k) {
      const W = 1.0, D = 0.38, xl = 0.47, zl = 0.16;
      const glass = k.mat('b', { transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.1, depthWrite: false });
      // tampo de vidro com moldura de cantoneira
      k.box(W - 0.02, 0.008, D - 0.02, glass, 0, 0.752, 0);
      k.box(W, 0.016, 0.014, 'a', 0, 0.744, D / 2 - 0.007); k.box(W, 0.016, 0.014, 'a', 0, 0.744, -D / 2 + 0.007);
      for (const s of [-1, 1]) k.box(0.014, 0.016, D, 'a', s * (W / 2 - 0.007), 0.744, 0);
      // avental em grade: barras horizontais e verticais
      const yT = 0.715, yB = 0.665;
      for (const sz of [-1, 1]) {
        k.box(W - 0.02, 0.014, 0.012, 'a', 0, yT, sz * (D / 2 - 0.02)); k.box(W - 0.02, 0.012, 0.012, 'a', 0, yB, sz * (D / 2 - 0.02));
        for (let i = 0; i <= 14; i++) k.box(0.008, yT - yB, 0.008, 'a', -0.46 + i * (0.92 / 14), yB, sz * (D / 2 - 0.02));
      }
      for (const sx of [-1, 1]) {
        k.box(0.012, 0.014, D - 0.04, 'a', sx * (W / 2 - 0.02), yT, 0); k.box(0.012, 0.012, D - 0.04, 'a', sx * (W / 2 - 0.02), yB, 0);
        for (let i = 1; i <= 4; i++) k.box(0.008, yT - yB, 0.008, 'a', sx * (W / 2 - 0.02), yB, -0.14 + i * (0.28 / 5));
      }
      // pernas em S (duas hastes cada) + voluta
      const prof = [[0, 0.66], [0.06, 0.58], [0.07, 0.48], [0.03, 0.38], [-0.015, 0.28], [-0.005, 0.17], [0.04, 0.08], [0.095, 0]];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const ox = sx * 0.9, oz = sz * 0.4, ol = Math.hypot(ox, oz), ux = ox / ol, uz = oz / ol;
        for (const off of [-0.012, 0.012]) {
          const pts = prof.map(([u, y]) => [sx * xl + ux * u - uz * off, y, sz * zl + uz * u + ux * off]);
          ironCurve(k, 'a', pts, 0.0065, 14);
        }
        // volutas sob o avental, na face frontal
        const cx = sx * (xl + 0.05), cz = sz * (zl + 0.02);
        scrollCurl(k, 'c', cx, 0.6, cz, 0.04, 0.0045, -0.6, Math.PI * 1.55, sx);
        scrollCurl(k, 'c', cx - sx * 0.006, 0.6, cz, 0.022, 0.0045, 0.3, Math.PI * 1.5, sx);
      }
      // voluta em cada extremo do avental
      for (const sx of [-1, 1]) {
        scrollCurl(k, 'c', sx * 0.41, 0.69, D / 2 - 0.02, 0.026, 0.004, 0.2, Math.PI * 1.5, sx);
        scrollCurl(k, 'c', sx * 0.41, 0.69, -D / 2 + 0.02, 0.026, 0.004, 0.2, Math.PI * 1.5, sx);
      }
      // travessas curvas perto do chão: cada perna sobe até um nó central
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        ironBez(k, 'a', [sx * (xl + 0.015), 0.08, sz * zl], [sx * 0.15, 0.04, sz * 0.05], [0, 0.17, 0], 0.0055, 10);
      }
    },
  },
  {
    id: 'mesacentromadeira', name: 'Mesa de centro de madeira e vidro', cat: 'sala', w: 1.1, d: 0.6, h: 0.42, colors: { a: '#5b3118', b: '#cfe3da', c: '#8a8d90' }, slots: ['Madeira', 'Vidro', 'Ferragens'], surface: true,
    build(k) {
      const W = 1.1, D = 0.6, t = 0.03;
      const clear = k.mat('b', { transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false });
      const frost = k.mat('b', { transparent: true, opacity: 0.7, roughness: 0.55, metalness: 0.05 });
      // laterais de madeira (funcionam como pés)
      for (const s of [-1, 1]) k.box(t, 0.42, D, 'a', s * (W / 2 - t / 2), 0, 0);
      const iw = W - 2 * t;
      // tampo de vidro na moldura fina de alumínio
      k.box(iw - 0.004, 0.008, D - 0.04, clear, 0, 0.372, 0);
      for (const s of [-1, 1]) {
        k.box(iw - 0.004, 0.04, 0.012, 'c', 0, 0.364, s * (D / 2 - 0.026));
        k.box(iw - 0.004, 0.012, 0.03, 'c', 0, 0.364, s * (D / 2 - 0.045));
      }
      // prateleira inferior de vidro fosco, com moldura
      k.box(iw - 0.004, 0.008, D - 0.06, frost, 0, 0.13, 0);
      for (const s of [-1, 1]) k.box(iw - 0.004, 0.03, 0.01, 'c', 0, 0.12, s * (D / 2 - 0.03));
      // ferragens nas laterais
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.37, 0.13]) k.cyl(0.005, 0.005, 0.004, 'c', sx * (W / 2 - t - 0.002), y, sz * (D / 2 - 0.03), 8).rotation.z = Math.PI / 2;
    },
  },
  {
    id: 'sofadiva', name: 'Sofá diva (um braço)', cat: 'sala', w: 2.0, d: 0.88, h: 0.78, colors: { a: '#cfc6b8', b: '#4a3526', c: '#c7bdae' }, slots: ['Estofado', 'Pés', 'Almofadas'],
    toggles: [{ key: 'espelhado', label: 'Braço do outro lado' }],
    build(k, o = {}) {
      const W = 2.0, D = 0.88, m = o.espelhado ? -1 : 1; // m = lado do braço (+X normal, -X espelhado)
      const lh = 0.13, seatTop = 0.42, bt = 0.16, at = 0.18;
      // pés finos, afunilados e levemente abertos
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const l = k.cyl(0.022, 0.012, lh, 'b', sx * (W / 2 - 0.12), 0, sz * (D / 2 - 0.1), 12);
        l.rotation.set(-sz * 0.12, 0, sx * 0.12);
      }
      k.rbox(W - 0.02, 0.13, D, 0.04, 'a', -m * 0.01, lh, 0); // base
      k.rbox(W, 0.62, bt, 0.05, 'a', 0, lh, -D / 2 + bt / 2); // encosto
      k.rbox(at, 0.42, D, 0.06, 'a', m * (W / 2 - at / 2), lh, 0); // braço (topo 0,55)
      // assento: uma almofada longa, com leve beiral no lado aberto
      const sx0 = -m * (W / 2 + 0.02), sx1 = m * (W / 2 - at), seatW = Math.abs(sx1 - sx0), seatD = D - bt + 0.01;
      k.rbox(seatW, 0.16, seatD, 0.055, 'a', (sx0 + sx1) / 2, seatTop - 0.16, -D / 2 + bt + seatD / 2 - 0.0);
      const cx = (sx0 + sx1) / 2;
      // costura do assento
      k.box(seatW - 0.12, 0.004, 0.004, 'dark', cx, seatTop - 0.075, D / 2 + 0.0055);
      // almofadas do encosto
      for (const s of [-1, 1]) {
        const c = k.rbox(0.5, 0.44, 0.14, 0.055, 'c', cx + s * 0.28, seatTop - 0.01, -D / 2 + bt + 0.1);
        c.rotation.x = -0.2; c.rotation.y = s * m * 0.04;
      }
      // rolo: cilindro deitado junto ao braço, com pontas arredondadas
      const bx = m * (W / 2 - at - 0.085), by = seatTop + 0.075, bz = 0.04, bm = k.mat('c');
      const cy = k.cyl(0.075, 0.075, 0.5, bm, bx, by - 0.25, bz, 24); cy.rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) k.sph(0.075, bm, bx, by, bz + s * 0.25, 1, 1, 0.4);
    },
  },
  {
    id: 'armariopalhinha', name: 'Armário de madeira com palhinha', cat: 'jantar', w: 1.0, d: 0.55, h: 1.55,
    colors: { a: '#6e3a1c', b: '#c08a50', c: '#5d5a52' }, slots: ['Madeira', 'Palhinha', 'Puxadores'], mats: { b: 'palhinha' }, surface: true,
    toggles: [{ key: 'aberta', label: 'Portas de cima abertas' }],
    build(k, o = {}) {
      const W = 1.0, D = 0.55, H = 1.55, st = 0.035, zf = D / 2 - 0.02;
      // base (rodapé) um pouco mais larga, laterais e fundo
      k.box(W + 0.02, 0.07, D + 0.01, 'a', 0, 0, -0.005);
      for (const s of [-1, 1]) {
        k.box(st, H - 0.11, D - 0.02, 'a', s * (W / 2 - st / 2), 0.07, -0.01);
        // almofada rebaixada na lateral
        k.box(0.004, H - 0.3, D - 0.14, 'a', s * (W / 2 + 0.001), 0.17, -0.01);
      }
      k.box(W - 2 * st, H - 0.11, 0.015, 'a', 0, 0.07, -D / 2 + 0.0075);
      // frisos horizontais do quadro frontal
      for (const y of [0.07, 0.335, 0.51, H - 0.065]) k.box(W - 2 * st, 0.018, 0.03, 'a', 0, y, zf);
      // tampo com beiral arredondado
      k.rbox(W + 0.05, 0.035, D + 0.03, 0.014, 'a', 0, H - 0.04, 0.005);
      k.box(W + 0.01, 0.012, D + 0.005, 'a', 0, H - 0.05, 0);
      const knob = (x, y, z) => { k.cyl(0.006, 0.006, 0.02, 'c', x, y, z, 10).rotation.x = Math.PI / 2; k.sph(0.016, 'c', x, y, z + 0.022, 1, 1, 0.7); };
      // porta/gaveta: moldura de madeira com palhinha rebaixada
      const panel = (x, y, w, h, z, rail = 0.06) => {
        k.box(w, rail, 0.022, 'a', x, y, z); k.box(w, rail, 0.022, 'a', x, y + h - rail, z);
        for (const s of [-1, 1]) k.box(rail, h - 2 * rail, 0.022, 'a', x + s * (w / 2 - rail / 2), y + rail, z);
        k.box(w - 2 * rail + 0.01, h - 2 * rail + 0.01, 0.006, woven(k, 'b', w - 2 * rail, h - 2 * rail), x, y + rail - 0.005, z - 0.004);
        // filete interno da moldura
        k.box(w - 2 * rail, 0.008, 0.008, 'a', x, y + h - rail - 0.008, z + 0.008); k.box(w - 2 * rail, 0.008, 0.008, 'a', x, y + rail, z + 0.008);
      };
      const iw = W - 2 * st, dw = iw / 2 - 0.004, zd = zf + 0.022;
      // portas de baixo
      for (const s of [-1, 1]) { panel(s * (dw / 2 + 0.002), 0.09, dw, 0.24, zd, 0.045); knob(s * 0.035, 0.27, zd + 0.011); }
      // gaveta com faixa de palhinha
      panel(0, 0.35, iw - 0.06, 0.155, zd + 0.01, 0.04);
      for (const s of [-1, 1]) knob(s * 0.3, 0.43, zd + 0.021);
      // interior (aparece com as portas abertas): fundo claro e prateleira
      const yU = 0.53, hU = H - 0.07 - yU;
      k.box(iw, 0.018, D - 0.06, 'a', 0, yU + hU * 0.45, 0);
      k.box(iw - 0.01, hU, 0.004, k.mat('a', { color: '#4a2812' }), 0, yU, -D / 2 + 0.017);
      if (!o.aberta) {
        for (const s of [-1, 1]) { panel(s * (dw / 2 + 0.002), yU, dw, hU, zd, 0.065); knob(s * 0.035, yU + hU * 0.48, zd + 0.011); }
      } else {
        // portas embutidas: giram 90° e entram pelas laterais do armário
        for (const s of [-1, 1]) {
          const g = new K(k.colors, k.textures, k.presets); g.mats = k.mats;
          const kk = g; const p = (x, y, w, h, z, r) => {
            kk.box(w, r, 0.022, 'a', x, y, z); kk.box(w, r, 0.022, 'a', x, y + h - r, z);
            for (const t of [-1, 1]) kk.box(r, h - 2 * r, 0.022, 'a', x + t * (w / 2 - r / 2), y + r, z);
            kk.box(w - 2 * r + 0.01, h - 2 * r + 0.01, 0.006, woven(kk, 'b', w - 2 * r, h - 2 * r), x, y + r - 0.005, z - 0.004);
          };
          p(0, yU, Math.min(dw, D - 0.08), hU, 0, 0.065);
          g.g.rotation.y = s * Math.PI / 2;
          g.g.position.set(s * (iw / 2 - 0.02), 0, zf - Math.min(dw, D - 0.08) / 2 + 0.03);
          k.g.add(g.g);
        }
      }
    },
  },
  {
    id: 'mesavidroaco', name: 'Mesa de vidro com base de aço', cat: 'jantar', w: 1.9, d: 1.0, h: 0.76, colors: { a: '#cfe6df', b: '#8f9399', c: '#ffffff' }, slots: ['Vidro', 'Base'], surface: true,
    build(k) { glassTable(k, 1.9, 1.0); },
  },
  {
    id: 'cadeiracapa', name: 'Cadeira com capa', cat: 'jantar', w: 0.48, d: 0.54, h: 1.0, colors: { a: '#1f3f7a', b: '#3b2416', c: '#ffffff' }, slots: ['Capa', 'Pés'],
    build(k) { coverChair(k, 'a', 'b'); },
  },
  {
    id: 'conjvidro8', name: 'Mesa de vidro com 8 cadeiras', cat: 'jantar', w: 2.62, d: 1.74, h: 1.0,
    colors: { a: '#a19c95', b: '#1f3f7a', c: '#b8262d' }, slots: ['Capas cinza', 'Capas azuis', 'Capas vermelhas'], surface: true,
    build(k) {
      const W = 1.9, D = 1.0;
      const kt = new K({ a: '#cfe6df', b: '#8f9399' }); glassTable(kt, W, D); k.g.add(kt.g);
      const legs = k.mat('madeira', { color: '#3b2416', roughness: 0.6 });
      // mesma disposição da foto: laterais cinza/azul, cabeceiras vermelhas
      const seats = [
        [-0.62, -1, 'a'], [0, -1, 'a'], [0.62, -1, 'b'],
        [-0.62, 1, 'a'], [0, 1, 'b'], [0.62, 1, 'a'],
      ];
      const put = (x, z, ry, slot) => { const s = new K(k.colors, k.textures, k.presets); s.mats = k.mats; coverChair(s, slot, legs); s.g.position.set(x, 0, z); s.g.rotation.y = ry; k.g.add(s.g); };
      for (const [x, sz, slot] of seats) put(x, sz * (D / 2 + 0.11), sz > 0 ? Math.PI : 0, slot);
      put(W / 2 + 0.11, 0, -Math.PI / 2, 'c'); put(-W / 2 - 0.11, 0, Math.PI / 2, 'c');
    },
  },
  {
    id: 'armariocozinha', name: 'Armário de cozinha (torre, balcão e aéreo)', cat: 'cozinha', w: 1.6, d: 0.5, h: 2.1,
    colors: { a: '#b47a45', b: '#e4ded0', c: '#5d564c' }, slots: ['Madeira', 'Frentes', 'Puxadores'], mats: { a: 'freijo' },
    build(k) {
      const D = 0.5, t = 0.018, zf = D / 2;
      const handle = (x, y, z, w = 0.16) => { k.box(w, 0.016, 0.012, 'c', x, y, z + 0.006); k.box(w, 0.004, 0.02, 'c', x, y + 0.012, z + 0.01); };
      const front = (x, y0, y1, w, top = true) => {
        k.box(w - 0.006, y1 - y0 - 0.006, 0.018, 'b', x, y0 + 0.003, zf + 0.009);
        handle(x, top ? y1 - 0.05 : y0 + 0.03, zf + 0.018);
      };
      // ---- torre (60 cm): 3 gavetas, nicho aberto e 2 portas basculantes
      const xt = -0.5, tw = 0.6, H = 2.1;
      for (const s of [-1, 1]) k.box(t, H, D, 'a', xt + s * (tw / 2 - t / 2), 0, 0);
      k.box(tw, t, D, 'a', xt, H - t, 0);
      k.box(tw - 2 * t, 0.05, D - 0.02, 'a', xt, 0, -0.01);
      k.box(tw - 2 * t, H, 0.01, 'a', xt, 0, -D / 2 + 0.005);
      for (const y of [0.78, 1.2]) k.box(tw - 2 * t, t, D - 0.02, 'a', xt, y, -0.01);
      const iw = tw - 2 * t;
      front(xt, 0.05, 0.36, iw); front(xt, 0.36, 0.62, iw); front(xt, 0.62, 0.78, iw);
      front(xt, 1.22, 1.65, iw, false); front(xt, 1.65, H - t, iw, false);
      // ---- balcão (1 m) sobre pés de metal: 2 gavetas à esquerda, 3 à direita
      const xb = 0.3, bw = 1.0, y0 = 0.1, yt = 0.82;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.035, y0, 0.035, 'metal', xb + sx * (bw / 2 - 0.04), 0, sz * (D / 2 - 0.05));
      for (const s of [-1, 1]) k.box(t, yt - y0, D, 'a', xb + s * (bw / 2 - t / 2), y0, 0);
      k.box(bw - 2 * t, t, D, 'a', xb, y0, 0);
      k.box(bw - 2 * t, yt - y0, 0.01, 'a', xb, y0, -D / 2 + 0.005);
      const xd = 0.26;
      k.box(t, yt - y0, D, 'a', xd, y0, 0);
      k.box(bw + 0.01, 0.03, D + 0.01, 'a', xb, yt, 0.002);
      const lx0 = xb - bw / 2 + t, rx1 = xb + bw / 2 - t;
      const lw = xd - t / 2 - lx0, rw = rx1 - (xd + t / 2);
      front(lx0 + lw / 2, y0 + 0.015, 0.465, lw); front(lx0 + lw / 2, 0.465, yt - 0.005, lw);
      const rcx = xd + t / 2 + rw / 2;
      front(rcx, y0 + 0.015, 0.345, rw); front(rcx, 0.345, 0.575, rw); front(rcx, 0.575, yt - 0.005, rw);
      // ---- aéreo (1 m): nichos de copos, vão das taças e porta basculante ripada
      const ya = 1.42, ha = H - ya, da = 0.35, za = -D / 2 + da / 2, xa0 = xb - bw / 2, aw = bw;
      for (const s of [-1, 1]) k.box(t, ha, da, 'a', xb + s * (aw / 2 - t / 2), ya, za);
      k.box(aw, t, da, 'a', xb, H - t, za); k.box(aw - 2 * t, t, da, 'a', xb, ya, za);
      k.box(aw - 2 * t, ha, 0.01, k.mat('a', { color: '#5a3a20' }), xb, ya, -D / 2 + 0.005);
      const yc = 1.92, yg = 1.76;
      k.box(aw - 2 * t, t, da - 0.01, 'a', xb, yc - t, za); k.box(aw - 2 * t, t, da - 0.01, 'a', xb, yg - t, za);
      const n = 9, cw = (aw - 2 * t) / n;
      const blue = k.mat('copoazul', { color: '#1f2c6e', transparent: true, opacity: 0.85, roughness: 0.15 });
      for (let i = 0; i < n; i++) {
        const cx = xa0 + t + cw * (i + 0.5);
        if (i > 0) k.box(0.012, H - t - yc, da - 0.01, 'a', xa0 + t + cw * i, yc, za);
        k.cyl(0.028, 0.025, 0.11, i > 6 ? 'black' : blue, cx, yc, za, 12);
      }
      k.box(t, yc - t - yg, da - 0.01, 'a', xa0 + 0.45, yg, za);
      for (let i = 0; i < 12; i++) { // taças
        const gx = xa0 + 0.06 + i * 0.075, gz = za + (i % 2 ? 0.05 : -0.04);
        k.cyl(0.026, 0.026, 0.004, 'glass', gx, yg, gz, 10); k.cyl(0.004, 0.004, 0.07, 'glass', gx, yg, gz, 6); k.cyl(0.032, 0.012, 0.06, 'glass', gx, yg + 0.07, gz, 12);
      }
      // porta ripada
      const pz = za + da / 2;
      k.box(aw - 0.01, yg - t - ya - 0.004, 0.016, 'a', xb, ya + 0.002, pz + 0.008);
      const slats = Math.round((aw - 0.08) / 0.038);
      for (let i = 0; i < slats; i++) k.box(0.024, yg - t - ya - 0.05, 0.012, 'a', xa0 + 0.04 + (i + 0.5) * ((aw - 0.08) / slats), ya + 0.025, pz + 0.022);
    },
  },
  {
    id: 'fogao5preto', name: 'Fogão 5 bocas preto (mesa de vidro)', cat: 'cozinha', w: 0.76, d: 0.64, h: 0.92,
    colors: { a: '#16171a', b: '#0a0b0d', c: '#c9ccd0' }, slots: ['Corpo', 'Vidro', 'Metais'],
    toggles: [{ key: 'panelas', label: 'Com panelas' }],
    build(k, o = {}) {
      const W = 0.76, D = 0.62, zf = D / 2;
      const glass = k.mat('b', { roughness: 0.06, metalness: 0.35 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.07, 0.05, 0.05, 'a', sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.05));
      k.box(W, 0.83, D, 'a', 0, 0.05, 0);
      // gaveta, porta do forno com visor, faixa do painel e puxador
      k.box(W - 0.02, 0.15, 0.012, glass, 0, 0.07, zf + 0.006);
      k.box(W - 0.02, 0.53, 0.012, glass, 0, 0.23, zf + 0.006);
      k.box(0.5, 0.26, 0.003, k.mat('visor', { color: '#030304', roughness: 0.02, metalness: 0.5 }), 0, 0.32, zf + 0.013);
      k.box(W - 0.02, 0.1, 0.012, glass, 0, 0.77, zf + 0.006);
      xcyl(k, 0.011, W - 0.12, 'c', 0, 0.72, zf + 0.05);
      for (const s of [-1, 1]) zcyl(k, 0.008, 0.045, 'c', s * (W / 2 - 0.08), 0.72, zf + 0.03);
      // mesa de vidro
      k.box(W, 0.012, D + 0.012, glass, 0, 0.88, 0.006);
      // botões na frente da mesa
      for (const x of [-0.3, -0.22, -0.06, 0.06, 0.22, 0.3]) { k.cyl(0.019, 0.019, 0.004, 'c', x, 0.892, zf - 0.04, 16); k.cyl(0.016, 0.017, 0.022, 'a', x, 0.896, zf - 0.04, 16); }
      // bocas: 4 nos cantos e a tripla chama no meio
      const burners = [[-0.22, -0.16, 0.045], [0.22, -0.16, 0.045], [-0.22, 0.08, 0.04], [0.22, 0.08, 0.04], [0, -0.04, 0.06]];
      for (const [x, z, r] of burners) { k.cyl(r + 0.012, r + 0.012, 0.008, 'c', x, 0.892, z, 20); k.cyl(r * 0.75, r * 0.75, 0.014, 'black', x, 0.9, z, 20); }
      // grades de ferro: esquerda, centro e direita
      const grate = (x0, x1, z0, z1) => {
        const y = 0.892, hb = 0.026, b = 0.012;
        for (const z of [z0, z1]) k.box(x1 - x0, hb, b, 'black', (x0 + x1) / 2, y, z);
        for (const x of [x0, x1]) k.box(b, hb, z1 - z0, 'black', x, y, (z0 + z1) / 2);
        k.box(x1 - x0, hb, b, 'black', (x0 + x1) / 2, y, (z0 + z1) / 2);
      };
      grate(-0.36, -0.1, -0.27, 0.19); grate(-0.09, 0.09, -0.27, 0.19); grate(0.1, 0.36, -0.27, 0.19);
      if (o.panelas) {
        k.cyl(0.12, 0.11, 0.04, 'black', -0.22, 0.92, 0.08, 24); k.box(0.2, 0.015, 0.03, 'black', -0.42, 0.945, 0.12).rotation.y = 0.3;
        k.cyl(0.09, 0.09, 0.12, 'chrome', -0.22, 0.92, -0.16, 24); k.cyl(0.092, 0.092, 0.01, 'chrome', -0.22, 1.04, -0.16, 24); k.sph(0.014, 'black', -0.22, 1.055, -0.16);
        k.cyl(0.11, 0.09, 0.05, 'chrome', 0.22, 0.92, 0.08, 24);
      }
    },
  },
  {
    id: 'mesabebedouro', name: 'Mesinha de madeira com bebedouro', cat: 'cozinha', w: 0.62, d: 0.42, h: 1.43,
    colors: { a: '#7a4a28', b: '#f4f5f7', c: '#8dbbe8' }, slots: ['Madeira', 'Bebedouro', 'Galão'],
    toggles: [{ key: 'sembebedouro', label: 'Sem o bebedouro (só a mesa)' }],
    build(k, o = {}) {
      const W = 0.62, D = 0.42, yt = 0.52;
      k.rbox(W, 0.03, D, 0.006, 'a', 0, yt, 0);
      for (const s of [-1, 1]) { k.box(W - 0.1, 0.05, 0.02, 'a', 0, yt - 0.05, s * (D / 2 - 0.04)); k.box(0.02, 0.05, D - 0.1, 'a', s * (W / 2 - 0.05), yt - 0.05, 0); }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, yt, 0.06, 'a', sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.05));
      for (const s of [-1, 1]) k.box(0.03, 0.04, D - 0.12, 'a', s * (W / 2 - 0.05), 0.08, 0);
      k.box(W - 0.12, 0.07, 0.02, 'a', 0, 0.05, D / 2 - 0.05);
      k.box(W - 0.12, 0.02, D - 0.14, 'a', 0, 0.1, 0);
      if (o.sembebedouro) return;
      // bebedouro de galão (refrigerado por compressor)
      const y0 = yt + 0.03, zf = 0.16;
      k.rbox(0.3, 0.47, 0.32, 0.02, 'b', 0, y0, 0);
      k.box(0.26, 0.2, 0.004, k.mat('painel', { color: '#c9ced4', roughness: 0.4 }), 0, y0 + 0.1, zf + 0.001);
      k.box(0.16, 0.035, 0.004, 'screen', 0, y0 + 0.39, zf + 0.002);
      for (const [c, x] of [['#d9473f', -0.07], ['#d4d7db', 0], ['#d4d7db', 0.07]]) k.box(0.05, 0.02, 0.01, k.mat('bt' + c, { color: c }), x, y0 + 0.33, zf + 0.004);
      k.box(0.22, 0.03, 0.08, 'b', 0, y0 + 0.03, zf);
      for (const s of [-1, 1]) k.cyl(0.012, 0.012, 0.03, k.mat('torneira', { color: '#dfe3e8' }), s * 0.05, y0 + 0.16, zf - 0.01, 10);
      k.cyl(0.07, 0.08, 0.03, 'b', 0, y0 + 0.47, 0, 20);
      // galão de 20 L
      const gal = k.mat('c', { transparent: true, opacity: 0.62, roughness: 0.08, depthWrite: false });
      k.cyl(0.03, 0.03, 0.05, gal, 0, y0 + 0.48, 0, 14);
      k.cone(0.135, 0.06, gal, 0, y0 + 0.53, 0, 28).rotation.x = Math.PI;
      k.cyl(0.135, 0.135, 0.3, gal, 0, y0 + 0.53, 0, 28);
      for (const y of [0.6, 0.7, 0.78]) k.torus(0.136, 0.006, gal, 0, y0 + y, 0).rotation.x = Math.PI / 2;
      k.sph(0.135, gal, 0, y0 + 0.83, 0, 1, 0.25, 1);
      k.box(0.08, 0.06, 0.004, 'white', 0.08, y0 + 0.72, 0.112).rotation.y = 0.55;
    },
  },
  {
    id: 'piagranito', name: 'Gabinete de pia com tampo de granito', cat: 'cozinha', w: 2.1, d: 0.6, h: 0.92, surface: true,
    colors: { a: '#c8955c', b: '#ffffff', c: '#4a3b2c' }, slots: ['Madeira', 'Granito', 'Puxadores'], mats: { a: 'carvalho', b: 'granitomarrom' },
    build(k) {
      const D = 0.56, zf = D / 2 - 0.02, y0 = 0.1, yt = 0.86, t = 0.018;
      const x0 = -1.05;
      // pés de metal
      for (const x of [x0 + 0.05, -0.55, 0.05, 0.58, 0.62, 0.98]) for (const sz of [-1, 1]) k.box(0.04, y0, 0.04, 'metal', x, 0, sz * (D / 2 - 0.08) - 0.02);
      // perfil de puxador (cava escura no alto de cada frente)
      const pull = (x, y, w) => { k.box(w - 0.02, 0.022, 0.02, 'c', x, y, zf + 0.012); k.box(w - 0.02, 0.006, 0.026, 'c', x, y + 0.022, zf + 0.013); };
      const frontP = (x, ya, yb, w) => { k.box(w - 0.006, yb - ya - 0.006, 0.018, 'a', x, ya + 0.003, zf + 0.009); pull(x, yb - 0.045, w); };
      // corpo dos módulos
      for (const [a, b] of [[x0, -0.55], [-0.55, 0.03], [0.03, 0.6]]) k.box(b - a - 0.004, yt - y0, D - 0.02, 'a', (a + b) / 2, y0, -0.02);
      // módulo 1: 3 gavetas · módulo 2: porta da cuba · módulo 3: 2 gavetões
      const c1 = (x0 - 0.55) / 2, w1 = -0.55 - x0;
      frontP(c1, y0 + 0.02, 0.36, w1); frontP(c1, 0.36, 0.6, w1); frontP(c1, 0.6, yt - 0.005, w1);
      frontP((-0.55 + 0.03) / 2, y0 + 0.02, yt - 0.005, 0.58);
      frontP((0.03 + 0.6) / 2, y0 + 0.02, 0.5, 0.57); frontP((0.03 + 0.6) / 2, 0.5, yt - 0.005, 0.57);
      // módulo 4, mais baixo e separado: nicho aberto em cima, gaveta embaixo
      const m4a = 0.6, m4b = 1.0, c4 = (m4a + m4b) / 2, w4 = m4b - m4a, y4 = 0.12, yt4 = 0.82;
      for (const s of [-1, 1]) k.box(t, yt4 - y4, D - 0.04, 'a', c4 + s * (w4 / 2 - t / 2), y4, -0.03);
      k.box(w4 - 2 * t, t, D - 0.04, 'a', c4, y4, -0.03); k.box(w4 - 2 * t, t, D - 0.04, 'a', c4, yt4 - t, -0.03);
      k.box(w4 - 2 * t, yt4 - y4, 0.01, 'a', c4, y4, -D / 2 - 0.02);
      k.box(w4 - 2 * t, t, D - 0.06, 'a', c4, 0.44, -0.03);
      frontP(c4, y4 + 0.01, 0.44, w4);
      // potes no nicho
      const rice = k.mat('arroz', { color: '#efe8d8' });
      for (const [x, r] of [[0.66, 0.05], [0.77, 0.05], [0.9, 0.045]]) { k.cyl(r, r, 0.14, 'glass', x, 0.46, -0.02, 16); k.cyl(r * 0.92, r * 0.92, 0.09, rice, x, 0.465, -0.02, 14); k.cyl(r + 0.004, r + 0.004, 0.025, 'white', x, 0.6, -0.02, 16); }
      // tampo de granito com a ponta direita arredondada na frente
      const top = 'b', th = 0.03, ty = yt + 0.005, TD = 0.6;
      const xr = 0.79, R = TD / 2;
      k.box(xr - (x0 - 0.02), th, TD, top, (xr + x0 - 0.02) / 2, ty, 0);
      k.box(R, th, R, top, xr + R / 2, ty, -R / 2);
      k.cyl(R, R, th, top, xr, ty, 0, 40);
      k.box(xr - (x0 - 0.02), 0.035, 0.012, top, (xr + x0 - 0.02) / 2, ty - 0.035, TD / 2 - 0.006); // saia frontal
      // cuba de inox
      const sx = -0.28, sw = 0.52, sd = 0.36, sy = ty + th;
      k.box(sw, 0.004, sd, 'chrome', sx, sy, -0.02);
      k.box(sw - 0.04, 0.005, sd - 0.04, k.mat('cuba', { color: '#7d8186', roughness: 0.25, metalness: 0.9 }), sx, sy + 0.001, -0.02);
      k.cyl(0.02, 0.02, 0.006, 'dark', sx, sy + 0.002, -0.02, 14);
      // torneira de parede (branca)
      const tw = k.mat('torneirab', { color: '#f2f2f0', roughness: 0.3 });
      k.box(0.05, 0.08, 0.06, tw, sx, ty + 0.27, -TD / 2 + 0.03);
      const spout = k.cyl(0.014, 0.012, 0.22, tw, sx, ty + 0.2, -TD / 2 + 0.12, 12); spout.rotation.x = 1.2;
      k.cyl(0.016, 0.014, 0.06, tw, sx, ty + 0.17, -TD / 2 + 0.24, 12);
    },
  },
  {
    id: 'prateleirascozinha', name: 'Prateleiras de cozinha com nicho', cat: 'cozinha', w: 2.7, d: 0.25, h: 1.12, wall: true, elev: 1.35,
    colors: { a: '#a8743f', b: '#d9dcdf', c: '#ffffff' }, slots: ['Madeira', 'Mãos-francesas', 'Louças'],
    toggles: [{ key: 'loucas', label: 'Com louças e potes' }],
    build(k, o = {}) {
      const D = 0.25, zw = -D / 2, th = 0.022, chrome = k.mat('b', { metalness: 0.9, roughness: 0.2 });
      const shelf = (xa, xb, y) => k.box(xb - xa, th, D, 'a', (xa + xb) / 2, y, 0);
      // mão-francesa: chapa na parede + braço curvo
      const bracket = (x, y) => {
        k.box(0.02, 0.12, 0.006, chrome, x, y - 0.12, zw + 0.003);
        const arm = k.torus(0.11, 0.006, chrome, x, y - 0.11, zw + 0.11, Math.PI / 2); arm.rotation.y = Math.PI / 2;
        k.box(0.02, 0.006, 0.13, chrome, x, y - 0.006, zw + 0.065);
      };
      const yL = 0.22, yM = 0.62, yT = 1.08;
      shelf(-1.35, 1.35, yT); for (const x of [-0.8, -0.13, 0.75]) bracket(x, yT);
      shelf(-1.35, 0.5, yM); for (const x of [-0.8, -0.15]) bracket(x, yM);
      shelf(-1.32, 0.08, yL); shelf(0.56, 1.28, yL); for (const x of [-1.0, -0.4, 0.75, 1.1]) bracket(x, yL);
      // nicho trapezoidal pendurado entre as prateleiras de baixo
      const bx0 = 0.1, bx1 = 0.54, bt = 0.022;
      k.box(bx1 - bx0 + 0.04, bt, D, 'a', (bx0 + bx1) / 2 + 0.01, 0, 0); // fundo
      k.box(bt, yM, D, 'a', bx0 - 0.005, 0, 0);
      const ang = 0.12, hR = yM / Math.cos(ang);
      const sideR = k.box(bt, hR, D, 'a', bx1 + 0.045 - Math.sin(ang) * hR / 2, (yM - hR) / 2 + 0.002, 0); sideR.rotation.z = ang; // topo inclinado para dentro (mais estreito em cima, como na foto)
      k.box(bx1 - bx0 - 0.02, 0.03, 0.02, 'a', (bx0 + bx1) / 2, yM - 0.09, D / 2 - 0.01); // travessa da frente
      k.box(bx1 - bx0, 0.022, 0.02, 'a', (bx0 + bx1) / 2, 0.035, D / 2 - 0.01); // borda baixa
      if (o.loucas) {
        const cup = k.mat('c', { roughness: 0.25 });
        for (const x of [-1.25, -1.13, -0.98, -0.82, -0.6, -0.42, -0.15, -0.02]) k.cyl(0.04, 0.035, 0.08, cup, x, yM + th, 0, 16);
        const bottle = k.mat('garrafa', { color: '#c0532c', transparent: true, opacity: 0.85 });
        for (const x of [0.2, 0.3, 0.4]) k.cyl(0.022, 0.026, 0.3, bottle, x, yM + th, -0.02, 12);
        const pot = k.mat('pote', { color: '#e9e2d6', transparent: true, opacity: 0.8 });
        for (const x of [0.62, 0.8, 0.98, 1.15]) k.box(0.13, 0.1, 0.13, pot, x, yL + th, 0);
        k.cyl(0.08, 0.06, 0.13, 'chrome', -1.1, yL + th, 0, 20);
        k.box(0.36, 0.025, 0.24, k.mat('tabua', { color: '#c8975e' }), -0.72, yL + th, 0);
        k.cyl(0.06, 0.06, 0.16, 'glass', 0.36, bt, 0, 16);
      }
    },
  },
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map((d) => [d.id, d]));

export function buildItem(def, colors, textures, o, presets) {
  const k = new K({ ...def.colors, ...(colors || {}) }, textures, presets || {});
  def.build(k, o || {});
  return k.g;
}

export { K };
