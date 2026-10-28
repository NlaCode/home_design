// Colisão de móveis com paredes (retângulos orientados, teste de eixos separadores).
import { S } from './state.js';
import { objectDef } from './objects.js';

const WALL_T = 0.15;

// Os quatro vértices de um retângulo w×d girado por rot (convenção do three: rotation.y)
function corners(cx, cz, hw, hd, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const u = [c, -s], v = [s, c];
  const out = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    out.push([cx + u[0] * hw * a + v[0] * hd * b, cz + u[1] * hw * a + v[1] * hd * b]);
  }
  return out;
}

function overlap(A, B) {
  for (const P of [A, B]) {
    for (let i = 0; i < 2; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[i + 1];
      const nx = z1 - z0, nz = -(x1 - x0);
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of A) { const p = x * nx + z * nz; if (p < a0) a0 = p; if (p > a1) a1 = p; }
      for (const [x, z] of B) { const p = x * nx + z * nz; if (p < b0) b0 = p; if (p > b1) b1 = p; }
      if (a1 <= b0 || b1 <= a0) return false; // eixo separador
    }
  }
  return true;
}

function wallRect(w) {
  const dx = w.x2 - w.x1, dz = w.z2 - w.z1;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return null;
  const t = w.t || WALL_T;
  const ux = dx / len, uz = dz / len;
  const hl = len / 2 + t / 2, ht = t / 2; // pontas prolongadas para fechar os cantos
  const cx = (w.x1 + w.x2) / 2, cz = (w.z1 + w.z2) / 2;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + ux * hl * a - uz * ht * b, cz + uz * hl * a + ux * ht * b]);
}

/** true se o retângulo w×d (girado por rot, centro x,z) toca alguma parede do andar. `margin` encolhe o móvel de cada lado. */
export function wallHit(x, z, w, d, rot, level, margin = 0.02, walls) {
  const ws = walls || S.data.levels[level]?.walls || [];
  if (!ws.length || !(w > 0) || !(d > 0)) return false;
  const A = corners(x, z, Math.max(0.005, w / 2 - margin), Math.max(0.005, d / 2 - margin), rot || 0);
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  for (const [px, pz] of A) { minx = Math.min(minx, px); maxx = Math.max(maxx, px); minz = Math.min(minz, pz); maxz = Math.max(maxz, pz); }
  for (const wl of ws) {
    const pad = (wl.t || WALL_T) + 0.01;
    if (Math.max(wl.x1, wl.x2) + pad < minx || Math.min(wl.x1, wl.x2) - pad > maxx || Math.max(wl.z1, wl.z2) + pad < minz || Math.min(wl.z1, wl.z2) - pad > maxz) continue;
    const B = wallRect(wl);
    if (B && overlap(A, B)) return true;
  }
  return false;
}

/** Objetos que não colidem com paredes por natureza (vivem na parede, no teto ou esticam entre paredes). */
export function collisionExempt(def) { return !def || !!(def.wall || def.ceiling || def.span); }

/** O objeto `o` (com possíveis sobreposições x,z,rot,level) bate numa parede? */
export function objectHitsWall(o, over = {}, margin = 0.02, walls) {
  const def = objectDef(o);
  if (collisionExempt(def)) return false;
  const s = o.s || [1, 1, 1];
  const level = over.level ?? o.level;
  return wallHit(over.x ?? o.x, over.z ?? o.z, def.w * s[0], def.d * s[2], over.rot ?? o.rot ?? 0, level, margin, walls);
}
