// Constantes e utilidades compartilhadas
export const LEVEL_H = 3.0;      // altura de cada andar (m)
export const WALL_H = 2.5;       // altura visível padrão de parede nova (m)
export const BASE = 0.12;        // altura da fundação / topo do piso térreo
export const SLAB = 0.2;         // espessura da laje
export const WALL_T = 0.15;      // espessura padrão de parede
export const MAX_LEVELS = 5;

export const floorY = (L) => L * LEVEL_H + BASE;          // topo do piso do andar L
export const wallBaseY = (L) => L * LEVEL_H;               // base da parede do andar L
export const LEVEL_NAMES = ['Térreo', '1º andar', '2º andar', '3º andar', '4º andar'];

export const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const snap = (v, s) => Math.round(v / s) * s;
export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;
export const fmtM = (v) => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',') + ' m';

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// Distância de ponto (px,pz) ao segmento (x1,z1)-(x2,z2); devolve {d, t(0..1), len}
export function pointSeg(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const len2 = dx * dx + dz * dz || 1e-9;
  let t = ((px - x1) * dx + (pz - z1) * dz) / len2;
  t = clamp(t, 0, 1);
  const cx = x1 + dx * t, cz = z1 + dz * t;
  return { d: Math.hypot(px - cx, pz - cz), t, len: Math.sqrt(len2), cx, cz };
}

export function wallLen(w) { return Math.hypot(w.x2 - w.x1, w.z2 - w.z1); }
export function wallDir(w) {
  const L = wallLen(w) || 1;
  return { dx: (w.x2 - w.x1) / L, dz: (w.z2 - w.z1) / L, L };
}
// normal do lado A (lado +Z local da parede)
export function wallNormalA(w) { const { dx, dz } = wallDir(w); return { nx: -dz, nz: dx }; }

export function hexToRgb(h) {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
export function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  return f >= 0 ? rgbToHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f) : rgbToHex(r * (1 + f), g * (1 + f), b * (1 + f));
}

export const ONLINE = typeof window !== 'undefined' && !!window.CASASIM_ONLINE;
export const ONLINE_MSG = 'Na versão online isso não é permitido. Abra o arquivo CasaSim.html no seu computador para usar.';
export function downloadBlob(blob, name) {
  if (ONLINE) { window.dispatchEvent(new CustomEvent('casasim-blocked')); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

export function readFileAsDataURL(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

// Paleta estilo The Sims para os seletores de cor
export const PALETTE = [
  '#ffffff', '#f4efe6', '#e8dcc8', '#d9c3a0', '#b8956a', '#8a6340', '#5c3d24', '#3a2616',
  '#f2f2f2', '#c8c8c8', '#9a9a9a', '#6b6b6b', '#444444', '#222222', '#111111', '#000000',
  '#ffe3e3', '#ffb3b3', '#f07070', '#d43d3d', '#a32020', '#ffd9b3', '#f5a35c', '#e07b28',
  '#fff6c2', '#ffe680', '#f5cc30', '#c9a227', '#e6f5d0', '#b5e08a', '#7cbf4f', '#4a8f2a',
  '#2e5e1e', '#d3f2ee', '#8fdcd0', '#3fb8a8', '#1f7a6e', '#dbeafe', '#93c5fd', '#4a90d9',
  '#2563b0', '#1e3a6e', '#ede0fb', '#c4a8f0', '#8b5fd1', '#5b2fa0', '#fde0ef', '#f59ac5',
];
