// Pisos em grade de 1 m, com suporte a ladrilhos parciais para medidas quebradas (ex.: cômodo de 3,45 m).
// Um ladrilho é { t, c } (inteiro) ou { parts: [{ r: [u0, v0, u1, v1], t, c }] } com r em frações de 0 a 1.

const EPS = 1e-4;
const FULL = [0, 0, 1, 1];

export function floorParts(f) {
  if (!f) return [];
  if (f.parts) return f.parts;
  return [{ r: FULL, t: f.t, c: f.c }];
}

const specOf = (p) => ({ t: p.t, c: p.c });
const isFull = (r) => r[0] < EPS && r[1] < EPS && r[2] > 1 - EPS && r[3] > 1 - EPS;
const area = (r) => (r[2] - r[0]) * (r[3] - r[1]);

// retângulo a menos retângulo b = até 4 retângulos
function subtract(a, b) {
  const ix0 = Math.max(a[0], b[0]), iz0 = Math.max(a[1], b[1]), ix1 = Math.min(a[2], b[2]), iz1 = Math.min(a[3], b[3]);
  if (ix1 - ix0 < EPS || iz1 - iz0 < EPS) return [a];
  const out = [];
  if (iz0 - a[1] > EPS) out.push([a[0], a[1], a[2], iz0]);
  if (a[3] - iz1 > EPS) out.push([a[0], iz1, a[2], a[3]]);
  if (ix0 - a[0] > EPS) out.push([a[0], iz0, ix0, iz1]);
  if (a[2] - ix1 > EPS) out.push([ix1, iz0, a[2], iz1]);
  return out.filter((r) => area(r) > EPS * EPS);
}

function store(lev, key, parts) {
  if (!parts.length) { delete lev.floors[key]; return; }
  if (parts.length === 1 && isFull(parts[0].r)) { lev.floors[key] = specOf(parts[0]); return; }
  const s = parts[parts.length - 1];
  lev.floors[key] = { t: s.t, c: s.c, parts };
}

// cobre o retângulo (em metros) com o piso, recortando os ladrilhos das bordas
export function floorAddRect(lev, x0, z0, x1, z1, spec) {
  for (let i = Math.floor(x0 + EPS); i < x1 - EPS; i++) {
    for (let j = Math.floor(z0 + EPS); j < z1 - EPS; j++) {
      const r = [Math.max(0, x0 - i), Math.max(0, z0 - j), Math.min(1, x1 - i), Math.min(1, z1 - j)];
      const key = i + ',' + j;
      if (isFull(r)) { lev.floors[key] = { t: spec.t, c: spec.c }; continue; }
      const parts = floorParts(lev.floors[key]).flatMap((p) => subtract(p.r, r).map((rr) => ({ ...p, r: rr })));
      parts.push({ r, t: spec.t, c: spec.c });
      store(lev, key, parts);
    }
  }
}

// tira o piso do retângulo (em metros), recortando os ladrilhos das bordas
export function floorRemoveRect(lev, x0, z0, x1, z1) {
  for (let i = Math.floor(x0 + EPS); i < x1 - EPS; i++) {
    for (let j = Math.floor(z0 + EPS); j < z1 - EPS; j++) {
      const key = i + ',' + j;
      if (!lev.floors[key]) continue;
      const r = [Math.max(0, x0 - i), Math.max(0, z0 - j), Math.min(1, x1 - i), Math.min(1, z1 - j)];
      if (isFull(r)) { delete lev.floors[key]; continue; }
      store(lev, key, floorParts(lev.floors[key]).flatMap((p) => subtract(p.r, r).map((rr) => ({ ...p, r: rr }))));
    }
  }
}

// troca o material de um ladrilho inteiro, mantendo o formato (pedaços)
export function floorRepaint(lev, key, spec) {
  const f = lev.floors[key];
  if (!f) return;
  store(lev, key, floorParts(f).map((p) => ({ ...p, t: spec.t, c: spec.c })));
}

// pinta só o pedaço que está sob o ponto (x, z)
export function floorPaintAt(lev, x, z, spec) {
  const i = Math.floor(x + EPS), j = Math.floor(z + EPS), key = i + ',' + j;
  const f = lev.floors[key];
  if (!f) return;
  const u = x - i, v = z - j;
  store(lev, key, floorParts(f).map((p) => (u >= p.r[0] - EPS && u <= p.r[2] + EPS && v >= p.r[1] - EPS && v <= p.r[3] + EPS ? { ...p, t: spec.t, c: spec.c } : p)));
}

export function floorSpecAt(lev, x, z) {
  const i = Math.floor(x + EPS), j = Math.floor(z + EPS);
  const parts = floorParts(lev.floors[i + ',' + j]);
  const u = x - i, v = z - j;
  const p = parts.find((q) => u >= q.r[0] - EPS && u <= q.r[2] + EPS && v >= q.r[1] - EPS && v <= q.r[3] + EPS) || parts[0];
  return p ? specOf(p) : null;
}

// o ponto (u, v) local de um ladrilho está coberto por algum pedaço?
export function partCovers(parts, u, v) {
  return parts.some((p) => u > p.r[0] && u < p.r[2] && v > p.r[1] && v < p.r[3]);
}
