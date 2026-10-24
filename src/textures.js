// Texturas procedurais (desenhadas em canvas, em tons de cinza e tingidas pela cor escolhida)
import * as THREE from 'three';
import { S } from './state.js';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const g = (v) => `rgb(${v},${v},${v})`;

function noise(c, S, amt, r, count = 4000, size = 2) {
  for (let i = 0; i < count; i++) {
    const v = Math.floor(200 + (r() - 0.5) * amt);
    c.fillStyle = g(v);
    c.globalAlpha = 0.35;
    c.fillRect(r() * S, r() * S, size, size);
  }
  c.globalAlpha = 1;
}

function grain(c, x, y, w, h, r, dir = 'h', base = 225) {
  c.fillStyle = g(base);
  c.fillRect(x, y, w, h);
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  const n = dir === 'h' ? h / 2 : w / 2;
  for (let i = 0; i < n; i++) {
    c.strokeStyle = g(Math.floor(base - 15 - r() * 35));
    c.globalAlpha = 0.25 + r() * 0.3;
    c.lineWidth = 0.6 + r() * 1.2;
    c.beginPath();
    if (dir === 'h') {
      const yy = y + r() * h; c.moveTo(x, yy);
      for (let k = 0; k <= 6; k++) c.lineTo(x + (w * k) / 6, yy + Math.sin(k + r() * 3) * 1.5);
    } else {
      const xx = x + r() * w; c.moveTo(xx, y);
      for (let k = 0; k <= 6; k++) c.lineTo(xx + Math.sin(k + r() * 3) * 1.5, y + (h * k) / 6);
    }
    c.stroke();
  }
  c.restore();
  c.globalAlpha = 1;
}

// id: {name, kind, size (m por repetição), color padrão, rough, draw}
export const TEX = {
  liso: { name: 'Liso', kind: 'any', size: 1, color: '#f4efe6', rough: 0.9 },
  tijolo: {
    name: 'Tijolo', kind: 'wall', size: 1, color: '#b8643d', rough: 0.95,
    draw(c, S, r) {
      c.fillStyle = g(150); c.fillRect(0, 0, S, S);
      const rows = 14, bh = S / rows, bw = S / 4;
      for (let y = 0; y < rows; y++) for (let x = -1; x < 5; x++) {
        const off = y % 2 ? bw / 2 : 0;
        c.fillStyle = g(Math.floor(205 + (r() - 0.5) * 50));
        c.fillRect(x * bw + off + 3, y * bh + 3, bw - 6, bh - 6);
      }
      noise(c, S, 80, r, 6000);
    },
  },
  pedra: {
    name: 'Pedra', kind: 'any', size: 1.6, color: '#b5ab9c', rough: 1,
    draw(c, S, r) {
      c.fillStyle = g(120); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 70; i++) {
        const x = r() * S, y = r() * S, rx = 25 + r() * 45, ry = 18 + r() * 30;
        for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
          c.fillStyle = g(Math.floor(185 + (r() - 0.5) * 70));
          c.beginPath(); c.ellipse(x + dx, y + dy, rx, ry, r() * 3, 0, Math.PI * 2); c.fill();
        }
      }
      noise(c, S, 90, r, 8000);
    },
  },
  azulejo: {
    name: 'Azulejo', kind: 'wall', size: 1, color: '#ffffff', rough: 0.3,
    draw(c, S, r) {
      c.fillStyle = g(175); c.fillRect(0, 0, S, S);
      const n = 6, t = S / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        c.fillStyle = g(Math.floor(242 + r() * 10));
        c.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
      }
    },
  },
  metro: {
    name: 'Metrô', kind: 'wall', size: 0.6, color: '#ffffff', rough: 0.25,
    draw(c, S, r) {
      c.fillStyle = g(170); c.fillRect(0, 0, S, S);
      const rows = 8, bh = S / rows, bw = S / 2;
      for (let y = 0; y < rows; y++) for (let x = -1; x < 3; x++) {
        const off = y % 2 ? bw / 2 : 0;
        const grd = c.createLinearGradient(0, y * bh, 0, y * bh + bh);
        grd.addColorStop(0, g(255)); grd.addColorStop(1, g(230));
        c.fillStyle = grd;
        c.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
      }
    },
  },
  madeira: {
    name: 'Lambri', kind: 'wall', size: 1, color: '#c08a55', rough: 0.7,
    draw(c, S, r) {
      const n = 8, w = S / n;
      for (let i = 0; i < n; i++) grain(c, i * w, 0, w, S, r, 'v', 215 + Math.floor(r() * 25));
      c.fillStyle = g(120);
      for (let i = 0; i < n; i++) c.fillRect(i * w, 0, 2, S);
    },
  },
  ripado: {
    name: 'Ripado', kind: 'wall', size: 1, color: '#9c6b3f', rough: 0.7,
    draw(c, S, r) {
      c.fillStyle = g(50); c.fillRect(0, 0, S, S);
      const n = 12, w = S / n;
      for (let i = 0; i < n; i++) grain(c, i * w + 5, 0, w - 10, S, r, 'v', 220);
    },
  },
  listras: {
    name: 'Listras', kind: 'wall', size: 1, color: '#d9e6f2', rough: 0.9,
    draw(c, S) {
      const n = 10, w = S / n;
      for (let i = 0; i < n; i++) { c.fillStyle = g(i % 2 ? 255 : 215); c.fillRect(i * w, 0, w, S); }
      c.fillStyle = g(190);
      for (let i = 0; i < n; i++) c.fillRect(i * w + w / 2 - 1, 0, 2, S);
    },
  },
  floral: {
    name: 'Papel floral', kind: 'wall', size: 0.6, color: '#f2d7d9', rough: 0.9,
    draw(c, S, r) {
      c.fillStyle = g(250); c.fillRect(0, 0, S, S);
      const pts = [[0.25, 0.25], [0.75, 0.75], [0.75, 0.25], [0.25, 0.75]];
      pts.forEach(([px, py], k) => {
        const x = px * S, y = py * S, s = k < 2 ? 40 : 18;
        c.fillStyle = g(k < 2 ? 175 : 205);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          c.beginPath(); c.ellipse(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6, s * 0.45, s * 0.25, a, 0, Math.PI * 2); c.fill();
        }
        c.fillStyle = g(140); c.beginPath(); c.arc(x, y, s * 0.25, 0, Math.PI * 2); c.fill();
      });
    },
  },
  geometrico: {
    name: 'Geométrico', kind: 'wall', size: 0.5, color: '#e3d5b8', rough: 0.9,
    draw(c, S) {
      c.fillStyle = g(245); c.fillRect(0, 0, S, S);
      c.strokeStyle = g(170); c.lineWidth = 6;
      for (let i = -1; i <= 2; i++) {
        c.beginPath(); c.moveTo(0, i * S / 2); c.lineTo(S / 2, i * S / 2 + S / 4); c.lineTo(S, i * S / 2); c.stroke();
      }
    },
  },
  concreto: {
    name: 'Concreto', kind: 'any', size: 2, color: '#a9a9a6', rough: 0.95,
    draw(c, S, r) {
      c.fillStyle = g(200); c.fillRect(0, 0, S, S);
      noise(c, S, 70, r, 20000, 2);
      noise(c, S, 120, r, 600, 4);
    },
  },
  marmore: {
    name: 'Mármore', kind: 'any', size: 2, color: '#f3f1ec', rough: 0.15,
    draw(c, S, r) {
      c.fillStyle = g(245); c.fillRect(0, 0, S, S);
      for (let k = 0; k < 14; k++) {
        c.strokeStyle = g(Math.floor(150 + r() * 60));
        c.globalAlpha = 0.25 + r() * 0.4; c.lineWidth = 0.5 + r() * 2.5;
        let x = r() * S, y = 0;
        c.beginPath(); c.moveTo(x, y);
        while (y < S) { x += (r() - 0.5) * 40; y += 10 + r() * 20; c.lineTo(x, y); }
        c.stroke();
      }
      c.globalAlpha = 1;
    },
  },
  assoalho: {
    name: 'Assoalho', kind: 'floor', size: 2, color: '#b07d4f', rough: 0.55,
    draw(c, S, r) {
      const rows = 10, h = S / rows;
      for (let y = 0; y < rows; y++) {
        let x = -r() * S * 0.5;
        while (x < S) {
          const w = S * (0.35 + r() * 0.5);
          grain(c, x, y * h, w, h, r, 'h', 205 + Math.floor(r() * 45));
          c.fillStyle = g(110); c.fillRect(x, y * h, 2, h);
          x += w;
        }
        c.fillStyle = g(110); c.fillRect(0, y * h, S, 2);
      }
    },
  },
  taco: {
    name: 'Taco', kind: 'floor', size: 0.8, color: '#a8703f', rough: 0.55,
    draw(c, S, r) {
      const n = 4, t = S / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const v = (x + y) % 2 === 0;
        for (let k = 0; k < 3; k++) {
          if (v) grain(c, x * t + (k * t) / 3, y * t, t / 3, t, r, 'v', 200 + Math.floor(r() * 50));
          else grain(c, x * t, y * t + (k * t) / 3, t, t / 3, r, 'h', 200 + Math.floor(r() * 50));
        }
        c.strokeStyle = g(120); c.lineWidth = 2; c.strokeRect(x * t, y * t, t, t);
      }
    },
  },
  porcelanato: {
    name: 'Porcelanato', kind: 'floor', size: 1.2, color: '#e6e1d8', rough: 0.2,
    draw(c, S, r) {
      c.fillStyle = g(205); c.fillRect(0, 0, S, S);
      const t = S / 2;
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        c.fillStyle = g(Math.floor(240 + r() * 12));
        c.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
      }
      noise(c, S, 30, r, 5000);
    },
  },
  xadrez: {
    name: 'Xadrez', kind: 'floor', size: 0.8, color: '#ffffff', rough: 0.3,
    draw(c, S) {
      const n = 4, t = S / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        c.fillStyle = g((x + y) % 2 ? 60 : 245); c.fillRect(x * t, y * t, t, t);
      }
    },
  },
  hidraulico: {
    name: 'Ladrilho hidráulico', kind: 'floor', size: 0.4, color: '#7fa6c9', rough: 0.4,
    draw(c, S) {
      const t = S / 2;
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        const ox = x * t, oy = y * t;
        c.fillStyle = g(245); c.fillRect(ox, oy, t, t);
        c.fillStyle = g(150);
        c.beginPath(); c.moveTo(ox + t / 2, oy + 8); c.lineTo(ox + t - 8, oy + t / 2); c.lineTo(ox + t / 2, oy + t - 8); c.lineTo(ox + 8, oy + t / 2); c.closePath(); c.fill();
        c.fillStyle = g(245); c.beginPath(); c.arc(ox + t / 2, oy + t / 2, t * 0.2, 0, Math.PI * 2); c.fill();
        c.fillStyle = g(110);
        for (const [cx, cy] of [[0, 0], [t, 0], [0, t], [t, t]]) { c.beginPath(); c.arc(ox + cx, oy + cy, t * 0.18, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = g(150); c.beginPath(); c.arc(ox + t / 2, oy + t / 2, t * 0.08, 0, Math.PI * 2); c.fill();
      }
    },
  },
  carpete: {
    name: 'Carpete', kind: 'floor', size: 1, color: '#9aa7b8', rough: 1,
    draw(c, S, r) { c.fillStyle = g(215); c.fillRect(0, 0, S, S); noise(c, S, 90, r, 40000, 2); },
  },
  grama: {
    name: 'Grama', kind: 'floor', size: 2, color: '#6aa84f', rough: 1,
    draw(c, S, r) {
      c.fillStyle = g(190); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) {
        c.strokeStyle = g(Math.floor(140 + r() * 115)); c.globalAlpha = 0.6;
        const x = r() * S, y = r() * S;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 4, y - 4 - r() * 6); c.stroke();
      }
      c.globalAlpha = 1;
    },
  },
  deck: {
    name: 'Deck', kind: 'floor', size: 1.5, color: '#8f6a48', rough: 0.8,
    draw(c, S, r) {
      c.fillStyle = g(60); c.fillRect(0, 0, S, S);
      const n = 8, h = S / n;
      for (let i = 0; i < n; i++) grain(c, 0, i * h + 3, S, h - 6, r, 'h', 205 + Math.floor(r() * 40));
    },
  },
  cascalho: {
    name: 'Cascalho', kind: 'floor', size: 1, color: '#bdb5a6', rough: 1,
    draw(c, S, r) {
      c.fillStyle = g(140); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 2500; i++) {
        c.fillStyle = g(Math.floor(160 + r() * 95));
        c.beginPath(); c.ellipse(r() * S, r() * S, 3 + r() * 5, 2 + r() * 4, r() * 3, 0, Math.PI * 2); c.fill();
      }
    },
  },
  telha: {
    name: 'Telha cerâmica', kind: 'roof', size: 1, color: '#b5532e', rough: 0.85,
    draw(c, S, r) {
      const rows = 6, h = S / rows, cols = 6, w = S / cols;
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const grd = c.createLinearGradient(x * w, 0, x * w + w, 0);
        const b = 200 + Math.floor(r() * 40);
        grd.addColorStop(0, g(b - 70)); grd.addColorStop(0.5, g(b)); grd.addColorStop(1, g(b - 70));
        c.fillStyle = grd; c.fillRect(x * w, y * h, w, h);
        c.fillStyle = g(90); c.fillRect(x * w, y * h + h - 4, w, 4);
      }
    },
  },
  ardosia: {
    name: 'Ardósia', kind: 'roof', size: 1, color: '#5d6670', rough: 0.7,
    draw(c, S, r) {
      const rows = 8, h = S / rows, w = S / 5;
      for (let y = 0; y < rows; y++) for (let x = -1; x < 6; x++) {
        const off = y % 2 ? w / 2 : 0;
        c.fillStyle = g(Math.floor(180 + r() * 60));
        c.fillRect(x * w + off + 2, y * h + 2, w - 4, h - 3);
      }
    },
  },
  metal: {
    name: 'Telha metálica', kind: 'roof', size: 1, color: '#8c99a6', rough: 0.4,
    draw(c, S) {
      const n = 6, w = S / n;
      for (let i = 0; i < n; i++) {
        const grd = c.createLinearGradient(i * w, 0, i * w + w, 0);
        grd.addColorStop(0, g(170)); grd.addColorStop(0.1, g(250)); grd.addColorStop(0.2, g(200)); grd.addColorStop(1, g(215));
        c.fillStyle = grd; c.fillRect(i * w, 0, w, S);
      }
    },
  },
  tecido: {
    name: 'Tecido', kind: 'fabric', size: 0.3, color: '#ffffff', rough: 1,
    draw(c, S, r) {
      c.fillStyle = g(225); c.fillRect(0, 0, S, S);
      for (let i = 0; i < S; i += 4) { c.fillStyle = g(205); c.fillRect(i, 0, 1, S); c.fillRect(0, i, S, 1); }
      noise(c, S, 40, r, 6000);
    },
  },
};

const texCache = {};
export function getTexture(id) {
  if (texCache[id]) return texCache[id];
  const def = TEX[id];
  if (def && def.draw) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    def.draw(cv.getContext('2d'), 512, rng(id.length * 7919 + id.charCodeAt(0)));
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.repeat.set(1 / def.size, 1 / def.size);
    return (texCache[id] = t);
  }
  // textura personalizada (de foto)
  const ct = S.data.textures[id];
  if (ct && S.assets[ct.asset]) {
    const t = new THREE.TextureLoader().load(S.assets[ct.asset]);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.repeat.set(1 / (ct.size || 1), 1 / (ct.size || 1));
    return (texCache[id] = t);
  }
  return null;
}

export function texInfo(id) {
  return TEX[id] || S.data.textures[id] || TEX.liso;
}

const matCache = {};
// spec = {t: idTextura, c: '#cor'}
export function surfaceMat(spec, opts = {}) {
  const t = spec?.t || 'liso';
  const c = spec?.c || texInfo(t).color || '#ffffff';
  const key = t + '|' + c + '|' + (opts.side || 0) + '|' + (opts.tag || '');
  if (matCache[key]) return matCache[key];
  const info = texInfo(t);
  const m = new THREE.MeshStandardMaterial({
    color: c,
    map: t === 'liso' ? null : getTexture(t),
    roughness: info.rough ?? 0.8,
    metalness: t === 'metal' ? 0.4 : 0,
    side: opts.side ?? THREE.FrontSide,
  });
  return (matCache[key] = m);
}

// Gera miniatura (dataURL) de uma textura para os seletores
const thumbCache = {};
export function texThumb(id) {
  if (thumbCache[id]) return thumbCache[id];
  const def = TEX[id];
  if (def && def.draw) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    def.draw(cv.getContext('2d'), 512, rng(id.length * 7919 + id.charCodeAt(0)));
    const s = document.createElement('canvas');
    s.width = s.height = 64;
    s.getContext('2d').drawImage(cv, 0, 0, 512 * Math.min(1, def.size), 512 * Math.min(1, def.size), 0, 0, 64, 64);
    return (thumbCache[id] = s.toDataURL());
  }
  const ct = S.data.textures[id];
  if (ct) return S.assets[ct.asset];
  return '';
}

export function invalidateTexture(id) { delete texCache[id]; }
