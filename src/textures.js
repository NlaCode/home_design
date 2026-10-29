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

// Desenha fn(x, y) na posição e nas cópias deslocadas (±S) para a textura emendar sem costura
function wrapAt(S, x, y, rad, fn) {
  const xs = [x], ys = [y];
  if (x < rad) xs.push(x + S);
  if (x > S - rad) xs.push(x - S);
  if (y < rad) ys.push(y + S);
  if (y > S - rad) ys.push(y - S);
  for (const xx of xs) for (const yy of ys) fn(xx, yy);
}
function wrapRect(c, S, x, y, w, h, fn, setGap) {
  for (const dx of [-S, 0, S]) {
    const xx = x + dx;
    if (xx > S || xx + w < 0) continue;
    if (setGap) setGap();
    c.fillRect(xx, y, w, h);
    fn(xx, y);
  }
}
// Piso em espinha de peixe: período de n unidades; tábuas de 4×1 (n = 8)
function herringbone(c, S, r, n, base = 222) {
  const u = S / n;
  c.fillStyle = g(95); c.fillRect(0, 0, S, S);
  const put = (x, y, w, h, dir) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const xx = x + dx, yy = y + dy;
      if (xx >= S || yy >= S || xx + w <= 0 || yy + h <= 0) continue;
      grain(c, xx + 1.5, yy + 1.5, w - 3, h - 3, r, dir, base - 18 + Math.floor(r() * 36));
    }
  };
  for (let t = 0; t < n; t++) {
    put(t * u, t * u, 4 * u, u, 'h');
    put((t + 4) * u, (t - 3) * u, u, 4 * u, 'v');
  }
}
// Veios de madeira que emendam (frequências inteiras)
function woodGrain(c, S, r, base, dark, count, streaky = false) {
  c.fillStyle = g(base); c.fillRect(0, 0, S, S);
  for (let i = 0; i < count * 3; i++) {
    const y0 = r() * S, a = 2 + r() * 8, f = 1 + Math.floor(r() * 3), ph = r() * 6.28;
    c.strokeStyle = g(Math.floor(base - dark * (0.3 + r() * 0.7)));
    c.globalAlpha = (streaky ? 0.18 : 0.12) + r() * 0.25;
    c.lineWidth = 0.6 + r() * (streaky ? 3 : 1.6);
    for (const dy of [-S, 0, S]) {
      c.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const y = y0 + dy + a * Math.sin((x / S) * f * 6.2832 + ph);
        if (x) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
    }
  }
  c.globalAlpha = 1;
  const kn = streaky ? 0 : 3;
  for (let k = 0; k < kn; k++) {
    wrapAt(S, r() * S, r() * S, 40, (cx, cy) => {
      c.strokeStyle = g(base - dark); c.globalAlpha = 0.35;
      for (let q = 1; q < 5; q++) { c.lineWidth = 1; c.beginPath(); c.ellipse(cx, cy, 6 * q, 2.5 * q, 0, 0, 6.28); c.stroke(); }
    });
  }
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
  // ---- Pisos de madeira (estilo Planner 5D) ----
  espinha: {
    name: 'Madeira espinha de peixe', kind: 'floor', size: 1.2, color: '#8a5c3a', rough: 0.45,
    draw(c, S, r) { herringbone(c, S, r, 8); },
  },
  espinhaclara: {
    name: 'Espinha de peixe clara', kind: 'floor', size: 1.2, color: '#dcc196', rough: 0.5,
    draw(c, S, r) { herringbone(c, S, r, 8, 232); },
  },
  vinilico: {
    name: 'Vinílico amadeirado', kind: 'floor', size: 2, color: '#d8bf98', rough: 0.55,
    draw(c, S, r) {
      const rows = 8, h = S / rows;
      for (let y = 0; y < rows; y++) {
        const cut = [r() * 0.3 + 0.05, r() * 0.3 + 0.4, r() * 0.25 + 0.75].map((v) => v * S);
        const xs = [cut[0], cut[1], cut[2], cut[0] + S];
        for (let i = 0; i < 3; i++) {
          const x0 = xs[i], x1 = xs[i + 1];
          wrapRect(c, S, x0, y * h, x1 - x0, h, (cx, cy) => {
            grain(c, cx + 1, cy + 1, x1 - x0 - 2, h - 2, r, 'h', 218 + Math.floor(r() * 30));
          }, () => { c.fillStyle = g(120); });
        }
      }
    },
  },
  // ---- Paredes ----
  portugues: {
    name: 'Azulejo português', kind: 'wall', size: 0.6, color: '#ffffff', rough: 0.2,
    draw(c, S) {
      const n = 4, t = S / n;
      c.fillStyle = '#e9edf2'; c.fillRect(0, 0, S, S);
      const blue = '#2b5aa8', lite = '#7f9fd1';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const ox = x * t, oy = y * t, m = t / 2;
        c.fillStyle = '#fbfcfd'; c.fillRect(ox + 2, oy + 2, t - 4, t - 4);
        c.save(); c.beginPath(); c.rect(ox + 2, oy + 2, t - 4, t - 4); c.clip();
        c.translate(ox + m, oy + m);
        c.fillStyle = blue;
        for (let k = 0; k < 4; k++) {
          c.save(); c.rotate((k * Math.PI) / 2);
          c.fillStyle = blue;
          c.beginPath(); c.moveTo(0, -m * 0.18); c.quadraticCurveTo(m * 0.55, -m * 0.5, 0, -m * 0.95); c.quadraticCurveTo(-m * 0.55, -m * 0.5, 0, -m * 0.18); c.fill();
          c.fillStyle = lite; c.beginPath(); c.arc(0, -m * 0.95, m * 0.1, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        c.fillStyle = blue; c.beginPath(); c.arc(0, 0, m * 0.2, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fbfcfd'; c.beginPath(); c.arc(0, 0, m * 0.09, 0, Math.PI * 2); c.fill();
        c.restore();
        c.save(); c.beginPath(); c.rect(ox + 2, oy + 2, t - 4, t - 4); c.clip();
        c.fillStyle = lite;
        for (const [cx, cy] of [[0, 0], [t, 0], [0, t], [t, t]]) { c.beginPath(); c.arc(ox + cx, oy + cy, m * 0.42, 0, Math.PI * 2); c.fill(); }
        c.restore();
        c.strokeStyle = blue; c.lineWidth = 2; c.strokeRect(ox + 6, oy + 6, t - 12, t - 12);
      }
    },
  },
  tijolinho: {
    name: 'Tijolinho branco', kind: 'wall', size: 0.5, color: '#f2efe9', rough: 0.7,
    draw(c, S, r) {
      c.fillStyle = g(150); c.fillRect(0, 0, S, S);
      const rows = 8, bh = S / rows, bw = S / 2;
      for (let y = 0; y < rows; y++) for (let x = -1; x < 3; x++) {
        const off = y % 2 ? bw / 2 : 0;
        c.fillStyle = g(Math.floor(238 + (r() - 0.5) * 24));
        const bx = x * bw + off + 3, by = y * bh + 3;
        c.fillRect(bx, by, bw - 6, bh - 6);
        c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(bx, by, bw - 6, 3);
        c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(bx, by + bh - 9, bw - 6, 3);
      }
      noise(c, S, 40, r, 5000, 2);
    },
  },
  // ---- Pedras e madeiras (qualquer superfície) ----
  terrazzo: {
    name: 'Terrazzo', kind: 'any', size: 1, color: '#ffffff', rough: 0.3,
    draw(c, S, r) {
      c.fillStyle = '#ece6dc'; c.fillRect(0, 0, S, S);
      const cols = ['#c9bfae', '#8f8577', '#d9a79a', '#7d8f8a', '#b5a38a', '#3f3b38', '#e2c7a0'];
      for (let i = 0; i < 260; i++) {
        const x = r() * S, y = r() * S, s = 3 + r() * 11, col = cols[Math.floor(r() * cols.length)], rot = r() * 6.28, k = 5 + Math.floor(r() * 3);
        const rr = []; for (let j = 0; j < k; j++) rr.push(s * (0.6 + r() * 0.5));
        wrapAt(S, x, y, s * 1.5, (cx, cy) => {
          c.fillStyle = col; c.beginPath();
          for (let j = 0; j < k; j++) { const a = rot + (j / k) * 6.28; c.lineTo(cx + Math.cos(a) * rr[j], cy + Math.sin(a) * rr[j] * 0.8); }
          c.closePath(); c.fill();
        });
      }
    },
  },
  calacatta: {
    name: 'Mármore calacatta', kind: 'any', size: 2, color: '#ffffff', rough: 0.12,
    draw(c, S, r) {
      c.fillStyle = '#f6f4f0'; c.fillRect(0, 0, S, S);
      for (let i = 0; i < 90; i++) {
        const rad = 40 + r() * 40;
        wrapAt(S, r() * S, r() * S, 90, (cx, cy) => {
          const gr = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
          gr.addColorStop(0, 'rgba(200,198,196,0.10)'); gr.addColorStop(1, 'rgba(200,198,196,0)');
          c.fillStyle = gr; c.fillRect(cx - 90, cy - 90, 180, 180);
        });
      }
      const vein = (w, col, alpha, n) => {
        const x0 = r() * S; let x = x0;
        const pts = [];
        for (let i = 0; i <= n; i++) { pts.push([x, (i / n) * S]); x += (r() - 0.5) * 70 + Math.sin(i * 0.8) * 12; }
        const dx = x0 - pts[n][0];
        pts.forEach((p, i) => { p[0] += dx * (i / n); });
        for (const ox of [-S, 0, S]) {
          c.strokeStyle = col; c.globalAlpha = alpha; c.lineWidth = w; c.lineJoin = 'round';
          c.beginPath(); pts.forEach((p, i) => { if (i) c.lineTo(p[0] + ox, p[1]); else c.moveTo(p[0] + ox, p[1]); }); c.stroke();
        }
        c.globalAlpha = 1;
      };
      for (let k = 0; k < 4; k++) vein(5 + r() * 5, '#b9b4ae', 0.22, 26);
      for (let k = 0; k < 6; k++) vein(1 + r() * 2, '#8d8883', 0.55, 40);
      for (let k = 0; k < 3; k++) vein(1.2, '#c4a574', 0.6, 34);
    },
  },
  granito: {
    name: 'Granito preto', kind: 'any', size: 0.8, color: '#ffffff', rough: 0.22,
    draw(c, S, r) {
      c.fillStyle = '#25262a'; c.fillRect(0, 0, S, S);
      const cols = ['#4b4d55', '#15161a', '#6b6e76', '#8a8d95', '#33343a'];
      for (let i = 0; i < 5000; i++) {
        c.fillStyle = cols[Math.floor(r() * cols.length)]; c.globalAlpha = 0.5 + r() * 0.5;
        const s = 1 + r() * 3;
        wrapAt(S, r() * S, r() * S, 4, (cx, cy) => c.fillRect(cx, cy, s, s));
      }
      c.globalAlpha = 1;
    },
  },
  granitomarrom: {
    name: 'Granito marrom', kind: 'any', size: 0.8, color: '#ffffff', rough: 0.2,
    draw(c, S, r) {
      c.fillStyle = '#5a4535'; c.fillRect(0, 0, S, S);
      const cols = ['#1a1411', '#2c211a', '#8d6a49', '#c9a77c', '#6e4c34', '#a6845f', '#3b2c22'];
      for (let i = 0; i < 6000; i++) {
        c.fillStyle = cols[Math.floor(r() * cols.length)]; c.globalAlpha = 0.55 + r() * 0.45;
        const s = 1 + r() * 4, s2 = s * (0.6 + r() * 0.8);
        wrapAt(S, r() * S, r() * S, 5, (cx, cy) => c.fillRect(cx, cy, s, s2));
      }
      c.globalAlpha = 1;
    },
  },
  nogueira: {
    name: 'Madeira nogueira', kind: 'any', size: 1.5, color: '#6d4a32', rough: 0.45,
    draw(c, S, r) { woodGrain(c, S, r, 205, 90, 70); },
  },
  carvalho: {
    name: 'Madeira carvalho', kind: 'any', size: 1.5, color: '#d2ac78', rough: 0.5,
    draw(c, S, r) { woodGrain(c, S, r, 240, 60, 50); },
  },
  freijo: {
    name: 'Madeira freijó', kind: 'any', size: 1.5, color: '#caa469', rough: 0.5,
    draw(c, S, r) { woodGrain(c, S, r, 235, 45, 90, true); },
  },
  // ---- Tecidos ----
  linho: {
    name: 'Linho', kind: 'fabric', size: 0.3, color: '#e3d9c6', rough: 1,
    draw(c, S, r) {
      c.fillStyle = g(228); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 260; i++) {
        c.fillStyle = g(Math.floor(195 + r() * 55)); c.globalAlpha = 0.5;
        const l = 20 + r() * 90, h = 1 + r() * 2;
        wrapAt(S, r() * S, r() * S, l, (cx, cy) => c.fillRect(cx, cy, l, h));
        wrapAt(S, r() * S, r() * S, l, (cx, cy) => c.fillRect(cx, cy, h, l));
      }
      c.globalAlpha = 1;
      for (let i = 0; i < S; i += 4) { c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(i, 0, 1, S); c.fillRect(0, i, S, 1); }
    },
  },
  veludo: {
    name: 'Veludo', kind: 'fabric', size: 0.4, color: '#2f5d62', rough: 0.85,
    draw(c, S, r) {
      c.fillStyle = g(215); c.fillRect(0, 0, S, S);
      c.globalAlpha = 0.25;
      for (let i = 0; i < 9000; i++) { c.fillStyle = g(Math.floor(190 + r() * 65)); wrapAt(S, r() * S, r() * S, 4, (cx, cy) => c.fillRect(cx, cy, 3, 3)); }
      c.globalAlpha = 1;
      for (let i = 0; i < 40; i++) {
        const light = r() > 0.5;
        wrapAt(S, r() * S, r() * S, 70, (cx, cy) => {
          const gr = c.createRadialGradient(cx, cy, 0, cx, cy, 60);
          gr.addColorStop(0, light ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr; c.fillRect(cx - 70, cy - 70, 140, 140);
        });
      }
    },
  },
  boucle: {
    name: 'Bouclê', kind: 'fabric', size: 0.35, color: '#f1ebe0', rough: 1,
    draw(c, S, r) {
      c.fillStyle = g(205); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 2600; i++) {
        const rad = 3 + r() * 4, a0 = r() * 6.28, v = Math.floor(225 + r() * 30);
        wrapAt(S, r() * S, r() * S, 12, (cx, cy) => {
          c.strokeStyle = g(150); c.lineWidth = 1; c.globalAlpha = 0.35;
          c.beginPath(); c.arc(cx + 1, cy + 1.5, rad, a0, a0 + 3.8); c.stroke();
          c.strokeStyle = g(v); c.lineWidth = 2.2; c.globalAlpha = 0.9;
          c.beginPath(); c.arc(cx, cy, rad, a0, a0 + 3.8); c.stroke();
        });
      }
      c.globalAlpha = 1;
    },
  },
  couro: {
    name: 'Couro', kind: 'fabric', size: 0.4, color: '#7a4a2c', rough: 0.55,
    draw(c, S, r) {
      c.fillStyle = g(150); c.fillRect(0, 0, S, S);
      for (let i = 0; i < 900; i++) {
        const rad = 5 + r() * 5, v = Math.floor(235 + r() * 20);
        wrapAt(S, r() * S, r() * S, rad, (cx, cy) => {
          const gr = c.createRadialGradient(cx - 1, cy - 1, 0, cx, cy, rad);
          gr.addColorStop(0, g(v)); gr.addColorStop(1, g(190));
          c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, rad, 0, 6.28); c.fill();
        });
      }
      noise(c, S, 40, r, 3000, 1);
    },
  },
  palhinha: {
    name: 'Palhinha', kind: 'fabric', size: 0.3, color: '#d9b982', rough: 0.8,
    draw(c, S, r) {
      c.fillStyle = g(235); c.fillRect(0, 0, S, S);
      const n = 8, t = S / n;
      // tiras trançadas na horizontal e vertical + furos octogonais
      for (let i = 0; i < n; i++) {
        c.fillStyle = g(Math.floor(200 + r() * 40)); c.fillRect(0, i * t + t * 0.38, S, t * 0.24);
        c.fillStyle = g(Math.floor(215 + r() * 40)); c.fillRect(i * t + t * 0.38, 0, t * 0.24, S);
      }
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
        const cx = x * t, cy = y * t, rr = t * 0.3;
        c.fillStyle = g(70); c.beginPath();
        for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.28 + 0.39; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
        c.closePath(); c.fill();
        c.strokeStyle = g(250); c.lineWidth = 2; c.stroke();
      }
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
