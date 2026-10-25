// Processamento de imagem: remoção de fundo, cores dominantes, contorno e mapas de altura
import { rgbToHex } from './util.js';

export function toCanvas(img, max = 1024) {
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * s));
  c.height = Math.max(1, Math.round(img.height * s));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export function cloneCanvas(src, max) {
  const s = max ? Math.min(1, max / Math.max(src.width, src.height)) : 1;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * s));
  c.height = Math.max(1, Math.round(src.height * s));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}

function kmeans(samples, k, iters = 10) {
  if (!samples.length) return [];
  const cents = [];
  for (let i = 0; i < k; i++) cents.push(samples[Math.floor((i + 0.5) * samples.length / k)].slice());
  const assign = new Array(samples.length).fill(0);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < samples.length; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) {
        const d = (samples[i][0] - cents[c][0]) ** 2 + (samples[i][1] - cents[c][1]) ** 2 + (samples[i][2] - cents[c][2]) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      assign[i] = best;
    }
    const sum = cents.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) { const s = sum[assign[i]]; s[0] += samples[i][0]; s[1] += samples[i][1]; s[2] += samples[i][2]; s[3]++; }
    sum.forEach((s, c) => { if (s[3]) cents[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  const counts = cents.map(() => 0);
  assign.forEach((a) => counts[a]++);
  return cents.map((c, i) => ({ c, n: counts[i] })).sort((a, b) => b.n - a.n);
}

// Cores dominantes (ignora transparência)
export function dominantColors(canvas, k = 3) {
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const samples = [];
  const step = Math.max(1, Math.floor((canvas.width * canvas.height) / 6000));
  for (let i = 0; i < canvas.width * canvas.height; i += step) {
    if (data[i * 4 + 3] < 128) continue;
    samples.push([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
  }
  const res = kmeans(samples, k, 12);
  const out = res.map((r) => rgbToHex(r.c[0], r.c[1], r.c[2]));
  while (out.length < k) out.push(out[0] || '#cccccc');
  return out;
}

// Remoção de fundo automática: cores das bordas + preenchimento por inundação
export function removeBackgroundAuto(src, tol = 40, clean = true) {
  const c = cloneCanvas(src);
  const ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const border = [];
  for (let x = 0; x < W; x++) { border.push(x, x + (H - 1) * W); }
  for (let y = 0; y < H; y++) { border.push(y * W, W - 1 + y * W); }
  const samples = border.filter((_, i) => i % 3 === 0).map((p) => [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]]);
  const cents = kmeans(samples, 4, 8).filter((x) => x.n > samples.length * 0.04).map((x) => x.c);
  const distC = (p) => {
    let best = Infinity;
    for (const ct of cents) { const v = Math.hypot(d[p * 4] - ct[0], d[p * 4 + 1] - ct[1], d[p * 4 + 2] - ct[2]); if (v < best) best = v; }
    return best;
  };
  const bg = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  for (const p of border) if (!bg[p] && distC(p) < tol) { bg[p] = 1; q[qt++] = p; }
  while (qh < qt) {
    const p = q[qh++];
    const x = p % W, y = (p / W) | 0;
    const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
    for (const n of nb) {
      if (n < 0 || bg[n]) continue;
      const dc = distC(n);
      const local = Math.hypot(d[n * 4] - d[p * 4], d[n * 4 + 1] - d[p * 4 + 1], d[n * 4 + 2] - d[p * 4 + 2]);
      if (dc < tol || (local < tol * 0.3 && dc < tol * 1.8)) { bg[n] = 1; q[qt++] = n; }
    }
  }
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) fg[i] = bg[i] ? 0 : 1;
  if (clean) keepMainComponents(fg, W, H);
  for (let i = 0; i < W * H; i++) {
    if (!fg[i]) d[i * 4 + 3] = 0;
    else {
      const x = i % W, y = (i / W) | 0;
      const edge = (x > 0 && !fg[i - 1]) || (x < W - 1 && !fg[i + 1]) || (y > 0 && !fg[i - W]) || (y < H - 1 && !fg[i + W]);
      if (edge) d[i * 4 + 3] = 150;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cropToContent(c);
}

function keepMainComponents(fg, W, H) {
  const lab = new Int32Array(W * H);
  const sizes = [0];
  const q = new Int32Array(W * H);
  let id = 0;
  for (let i = 0; i < W * H; i++) {
    if (!fg[i] || lab[i]) continue;
    id++;
    let qh = 0, qt = 0, n = 0;
    q[qt++] = i; lab[i] = id;
    while (qh < qt) {
      const p = q[qh++]; n++;
      const x = p % W, y = (p / W) | 0;
      if (x > 0 && fg[p - 1] && !lab[p - 1]) { lab[p - 1] = id; q[qt++] = p - 1; }
      if (x < W - 1 && fg[p + 1] && !lab[p + 1]) { lab[p + 1] = id; q[qt++] = p + 1; }
      if (y > 0 && fg[p - W] && !lab[p - W]) { lab[p - W] = id; q[qt++] = p - W; }
      if (y < H - 1 && fg[p + W] && !lab[p + W]) { lab[p + W] = id; q[qt++] = p + W; }
    }
    sizes.push(n);
  }
  const max = Math.max(...sizes);
  for (let i = 0; i < W * H; i++) if (fg[i] && sizes[lab[i]] < max * 0.12) fg[i] = 0;
}

export function cropToContent(c, margin = 2) {
  const ctx = c.getContext('2d');
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    if (data[(y * c.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return c;
  x0 = Math.max(0, x0 - margin); y0 = Math.max(0, y0 - margin);
  x1 = Math.min(c.width - 1, x1 + margin); y1 = Math.min(c.height - 1, y1 + margin);
  const o = document.createElement('canvas');
  o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

export function hasAlpha(c) {
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < data.length; i += 16) if (data[i] < 200) return true;
  return false;
}

// Máscara binária reduzida (para contorno e relevo)
function maskOf(c, maxDim) {
  const s = Math.min(1, maxDim / Math.max(c.width, c.height));
  const w = Math.max(4, Math.round(c.width * s)), hh = Math.max(4, Math.round(c.height * s));
  const t = document.createElement('canvas');
  t.width = w; t.height = hh;
  const ctx = t.getContext('2d');
  ctx.drawImage(c, 0, 0, w, hh);
  const { data } = ctx.getImageData(0, 0, w, hh);
  const m = new Uint8Array(w * hh);
  for (let i = 0; i < w * hh; i++) m[i] = data[i * 4 + 3] > 110 ? 1 : 0;
  return { m, w, h: hh, data };
}

// Contorno externo da maior região (Moore-neighbor) -> polígono normalizado [[u,v]]
export function traceContour(c, maxDim = 180) {
  const { m, w, h } = maskOf(c, maxDim);
  // padding
  const W = w + 2, H = h + 2;
  const g = new Uint8Array(W * H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[(y + 1) * W + x + 1] = m[y * w + x];
  keepLargest(g, W, H);
  let start = -1;
  for (let i = 0; i < W * H; i++) if (g[i]) { start = i; break; }
  if (start < 0) return [[0, 0], [1, 0], [1, 1], [0, 1]];
  const dirs = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
  const pts = [];
  let cx = start % W, cy = (start / W) | 0;
  let bx = cx - 1, by = cy;
  const sx = cx, sy = cy;
  let guard = 0;
  do {
    pts.push([cx, cy]);
    let di = dirs.findIndex(([dx, dy]) => cx + dx === bx && cy + dy === by);
    let found = false;
    for (let k = 1; k <= 8; k++) {
      const ni = (di + k) % 8;
      const nx = cx + dirs[ni][0], ny = cy + dirs[ni][1];
      if (g[ny * W + nx]) {
        const pi = (di + k - 1) % 8;
        bx = cx + dirs[pi][0]; by = cy + dirs[pi][1];
        cx = nx; cy = ny; found = true; break;
      }
    }
    if (!found) break;
  } while ((cx !== sx || cy !== sy) && ++guard < 20000);
  const simp = rdp(pts, 0.9);
  const poly = (simp.length >= 3 ? simp : pts).map(([x, y]) => [(x - 1 + 0.5) / w, (y - 1 + 0.5) / h]);
  // garante orientação anti-horária no espaço (u, 1-v)
  let area = 0;
  for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; area += x1 * (1 - y2) - x2 * (1 - y1); }
  if (area < 0) poly.reverse();
  return poly;
}

function keepLargest(g, W, H) {
  const lab = new Int32Array(W * H);
  const q = new Int32Array(W * H);
  let id = 0, best = 0, bestN = 0;
  for (let i = 0; i < W * H; i++) {
    if (!g[i] || lab[i]) continue;
    id++;
    let qh = 0, qt = 0;
    q[qt++] = i; lab[i] = id;
    while (qh < qt) {
      const p = q[qh++];
      for (const n of [p - 1, p + 1, p - W, p + W, p - W - 1, p - W + 1, p + W - 1, p + W + 1]) {
        if (n >= 0 && n < W * H && g[n] && !lab[n]) { lab[n] = id; q[qt++] = n; }
      }
    }
    if (qt > bestN) { bestN = qt; best = id; }
  }
  for (let i = 0; i < W * H; i++) if (lab[i] !== best) g[i] = 0;
}

function rdp(pts, eps) {
  if (pts.length < 4) return pts;
  // fecha o polígono: divide em duas metades
  const half = Math.floor(pts.length / 2);
  const a = rdpOpen(pts.slice(0, half + 1), eps);
  const b = rdpOpen(pts.slice(half).concat([pts[0]]), eps);
  return a.slice(0, -1).concat(b.slice(0, -1));
}
function rdpOpen(pts, eps) {
  if (pts.length < 3) return pts;
  const [x1, y1] = pts[0], [x2, y2] = pts[pts.length - 1];
  let idx = 0, md = 0;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((y2 - y1) * pts[i][0] - (x2 - x1) * pts[i][1] + x2 * y1 - y2 * x1) / L;
    if (d > md) { md = d; idx = i; }
  }
  if (md > eps) {
    const l = rdpOpen(pts.slice(0, idx + 1), eps), r = rdpOpen(pts.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  }
  return [pts[0], pts[pts.length - 1]];
}

// Mapa de altura: 'inflate' (silhueta arredondada), 'lum' (luminosidade), ou depth externo
export function heightMap(c, mode = 'inflate', N = 110, depthFn = null) {
  const { m, w, h, data } = maskOf(c, N);
  const dist = new Float32Array(w * h);
  const INF = 1e9;
  for (let i = 0; i < w * h; i++) dist[i] = m[i] ? INF : 0;
  // transformada de distância (chamfer 3-4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!dist[i]) continue;
    let v = dist[i];
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) v = Math.min(v, 3);
    if (x > 0) v = Math.min(v, dist[i - 1] + 3);
    if (y > 0) v = Math.min(v, dist[i - w] + 3);
    if (x > 0 && y > 0) v = Math.min(v, dist[i - w - 1] + 4);
    if (x < w - 1 && y > 0) v = Math.min(v, dist[i - w + 1] + 4);
    dist[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (!dist[i]) continue;
    let v = dist[i];
    if (x < w - 1) v = Math.min(v, dist[i + 1] + 3);
    if (y < h - 1) v = Math.min(v, dist[i + w] + 3);
    if (x < w - 1 && y < h - 1) v = Math.min(v, dist[i + w + 1] + 4);
    if (x > 0 && y < h - 1) v = Math.min(v, dist[i + w - 1] + 4);
    dist[i] = v;
  }
  let dmax = 1;
  for (let i = 0; i < w * h; i++) if (dist[i] > dmax) dmax = dist[i];
  const out = new Uint8Array(w * h);
  let lmin = 255, lmax = 0;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    if (m[i]) { lmin = Math.min(lmin, lum[i]); lmax = Math.max(lmax, lum[i]); }
  }
  for (let i = 0; i < w * h; i++) {
    if (!m[i]) continue;
    const t = dist[i] / dmax;
    const infl = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
    let v;
    if (mode === 'lum') v = 0.35 * infl + 0.65 * ((lum[i] - lmin) / (lmax - lmin || 1));
    else if (mode === 'depth' && depthFn) v = 0.25 * infl + 0.75 * depthFn((i % w) / (w - 1), ((i / w) | 0) / (h - 1));
    else v = infl;
    out[i] = Math.max(1, Math.min(255, Math.round(v * 255)));
  }
  let s = '';
  for (let i = 0; i < out.length; i++) s += String.fromCharCode(out[i]);
  return { w, h, data: btoa(s) };
}

export function canvasToDataURL(c, max = 768) {
  const cc = cloneCanvas(c, max);
  return hasAlpha(cc) ? cc.toDataURL('image/png') : cc.toDataURL('image/jpeg', 0.86);
}

// recorte quadrado central (para textura de tecido)
export function centerSquare(c, frac = 0.5) {
  const s = Math.floor(Math.min(c.width, c.height) * frac);
  const o = document.createElement('canvas');
  o.width = o.height = Math.min(512, s);
  o.getContext('2d').drawImage(c, (c.width - s) / 2, (c.height - s) / 2, s, s, 0, 0, o.width, o.height);
  return o;
}

export async function aiRemoveBackground(dataURL, onProgress) {
  if (window.CASASIM_ONLINE) throw new Error('A remoção de fundo com IA só funciona no arquivo CasaSim.html no seu computador.');
  const url = 'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm';
  const mod = await import(/* @vite-ignore */ url);
  const fn = mod.removeBackground || mod.default;
  const blob = await fn(dataURL, {
    progress: (key, cur, total) => onProgress && onProgress(key.includes('fetch') ? `Baixando modelo de IA… ${Math.round((cur / (total || 1)) * 100)}%` : 'Processando…'),
  });
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d').drawImage(bmp, 0, 0);
  return cropToContent(c);
}

let depthPipe = null;
export async function aiDepth(dataURL, onProgress) {
  if (window.CASASIM_ONLINE) throw new Error('A IA de profundidade só funciona no arquivo CasaSim.html no seu computador.');
  if (!depthPipe) {
    const url = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
    const T = await import(/* @vite-ignore */ url);
    onProgress && onProgress('Baixando modelo de profundidade (~25 MB, só na primeira vez)…');
    depthPipe = await T.pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
      progress_callback: (p) => { if (p.status === 'progress' && onProgress) onProgress(`Baixando modelo… ${Math.round(p.progress || 0)}%`); },
    });
  }
  onProgress && onProgress('Calculando profundidade…');
  const out = await depthPipe(dataURL);
  const dimg = out.depth;
  const dw = dimg.width, dh = dimg.height, dd = dimg.data, ch = dimg.channels || 1;
  let mn = 255, mx = 0;
  for (let i = 0; i < dw * dh; i++) { const v = dd[i * ch]; if (v < mn) mn = v; if (v > mx) mx = v; }
  return (u, v) => {
    const x = Math.min(dw - 1, Math.max(0, Math.round(u * (dw - 1))));
    const y = Math.min(dh - 1, Math.max(0, Math.round(v * (dh - 1))));
    return (dd[(y * dw + x) * ch] - mn) / (mx - mn || 1);
  };
}

/**
 * Mede a máscara (canal alfa) de um recorte: parcela de pixels opacos e quanto da área opaca
 * está na maior região conectada. Serve para avisar quando o recorte não deu certo
 * (foto de ambiente inteiro, fundo comido, farelos soltos).
 * Retorna { opaque, biggest, blobs, bad, why } — opaque/biggest em 0..1; why: 'vazio' | 'quase tudo' | 'picotado'.
 */
export function maskStats(c, maxDim = 160) {
  const { m, w, h } = maskOf(c, maxDim);
  const n = w * h;
  let count = 0;
  for (let i = 0; i < n; i++) count += m[i];
  const lab = new Int32Array(n);
  let blobs = 0, biggest = 0;
  const stack = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    if (!m[i] || lab[i]) continue;
    blobs++;
    let sp = 0, size = 0;
    stack[sp++] = i; lab[i] = blobs;
    while (sp) {
      const p = stack[--sp];
      size++;
      const x = p % w, y = (p / w) | 0;
      if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = blobs; stack[sp++] = p - 1; }
      if (x < w - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = blobs; stack[sp++] = p + 1; }
      if (y > 0 && m[p - w] && !lab[p - w]) { lab[p - w] = blobs; stack[sp++] = p - w; }
      if (y < h - 1 && m[p + w] && !lab[p + w]) { lab[p + w] = blobs; stack[sp++] = p + w; }
    }
    if (size > biggest) biggest = size;
  }
  const opaque = count / n;
  const share = count ? biggest / count : 0;
  let why = '';
  if (opaque < 0.04) why = 'vazio';
  else if (opaque > 0.97) why = 'quase tudo';
  else if (share < 0.35) why = 'picotado';
  return { opaque, biggest: share, blobs, bad: !!why, why };
}
