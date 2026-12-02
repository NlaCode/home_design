// Modo Passear: caminhar pela casa em primeira pessoa
import * as THREE from 'three';
import { S } from './state.js';
import { W, updateVisibility, updateCutaway, setPlanMode, planePoint, ndcFromEvent } from './world.js';
import { objectDef } from './objects.js';
import { openingDef } from './build.js';
import { floorY, LEVEL_H, pointSeg, wallLen, clamp } from './util.js';
import { h, toast } from './dom.js';
import { icon } from './icons.js';
import { roomRegion } from './tools.js';
import { bus } from './bus.js';

const EYE = 1.62, R = 0.25;
let st = null;

// Antes de passear, o usuário clica no chão onde quer começar (botão direito e roda continuam mexendo a câmera).
let picking = null;
export function cancelWalkPick() { picking?.(); }
export function pickWalkStart() {
  if (W.walking || picking) return;
  const hud = h('div', { id: 'walkhud' },
    h('div', {}, h('b', {}, 'Passeio'), ' · clique no chão onde o passeio deve começar · Esc cancela'),
    h('button', { class: 'btn', onclick: () => cancelWalkPick() }, 'Cancelar'));
  document.body.appendChild(hud);
  document.body.classList.add('walk-pick');
  const onDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopImmediatePropagation(); // o clique não seleciona nem gira nada
    const cam = W.planMode ? W.ortho : W.camera;
    const p = planePoint(ndcFromEvent(e), floorY(S.level));
    if (!p) return;
    // olha na mesma direção em que a câmera olhava
    const yaw = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
    cancelWalkPick();
    startWalk({ x: p.x, z: p.z, yaw: Math.hypot(cam.position.x - p.x, cam.position.z - p.z) > 0.3 ? yaw : undefined });
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); cancelWalkPick(); } };
  W.canvas.addEventListener('pointerdown', onDown, true);
  window.addEventListener('keydown', onKey, true);
  picking = () => {
    W.canvas.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('keydown', onKey, true);
    hud.remove(); document.body.classList.remove('walk-pick');
    picking = null;
  };
}

export function startWalk(at) {
  if (W.walking) return;
  cancelWalkPick();
  if (W.planMode) setPlanMode(false);
  const c = W.controls;
  st = {
    saved: { pos: W.camera.position.clone(), target: c.target.clone(), fov: W.camera.fov },
    pos: at ? new THREE.Vector3(at.x, 0, at.z) : new THREE.Vector3(c.target.x, 0, c.target.z),
    level: S.level, y: floorY(S.level), yaw: at?.yaw ?? Math.atan2(W.camera.position.x - c.target.x, W.camera.position.z - c.target.z), pitch: 0,
    dragging: false,
  };
  // o ponto de partida (clicado, ou para onde a câmera olhava) pode cair em cima de uma parede: procura o lugar livre mais perto
  if (blocked(st.pos.x, st.pos.z, st.level)) {
    search: for (let r = 0.15; r <= 3; r += 0.15) {
      for (let a = 0; a < 16; a++) {
        const x = st.pos.x + Math.cos((a / 16) * Math.PI * 2) * r, z = st.pos.z + Math.sin((a / 16) * Math.PI * 2) * r;
        if (!blocked(x, z, st.level)) { st.pos.set(x, 0, z); break search; }
      }
    }
  }
  W.walking = true;
  W.camera.fov = 70;
  W.camera.updateProjectionMatrix();
  updateVisibility();
  updateCutaway(true);
  const hud = h('div', { id: 'walkhud' });
  document.body.appendChild(hud);
  document.body.classList.add('walking');
  st.hud = hud;
  manualHud();
  st.onMove = (e) => {
    if (document.pointerLockElement === W.canvas || st.dragging) {
      st.yaw -= e.movementX * 0.0025;
      st.pitch = clamp(st.pitch - e.movementY * 0.0025, -1.3, 1.3);
    }
  };
  // Mesmo comando do modo Construir: segurar o botão direito e mover o mouse vira o olhar
  st.onDown = (e) => {
    if (e.button !== 2) return;
    e.preventDefault();
    st.dragging = true;
    document.body.classList.add('cam-looking');
    try { const r = W.canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* trava do cursor indisponível */ }
  };
  st.onUp = (e) => {
    if (e && e.type === 'pointerup' && e.button !== 2) return;
    st.dragging = false;
    document.body.classList.remove('cam-looking');
    if (document.pointerLockElement === W.canvas) document.exitPointerLock();
  };
  st.onKey = (e) => {
    if (e.key === 'Escape' && !document.pointerLockElement) stopWalk();
    else if (e.key === ' ' && st.tour) { e.preventDefault(); toggleTourPause(); }
  };
  W.canvas.addEventListener('pointermove', st.onMove);
  W.canvas.addEventListener('pointerdown', st.onDown);
  window.addEventListener('pointerup', st.onUp);
  window.addEventListener('blur', st.onUp);
  window.addEventListener('keydown', st.onKey);
  W.controls.enabled = false; // o OrbitControls não mexe na câmera durante o passeio
  st.frame = (dt) => step(dt);
  W.onFrame.push(st.frame);
  bus.emit('walk', true);
}

export function stopWalk() {
  if (!W.walking) return;
  document.exitPointerLock?.();
  W.walking = false;
  W.camera.fov = st.saved.fov;
  W.camera.updateProjectionMatrix();
  W.camera.position.copy(st.saved.pos);
  W.controls.target.copy(st.saved.target);
  W.canvas.removeEventListener('pointermove', st.onMove);
  W.canvas.removeEventListener('pointerdown', st.onDown);
  window.removeEventListener('pointerup', st.onUp);
  window.removeEventListener('blur', st.onUp);
  window.removeEventListener('keydown', st.onKey);
  document.body.classList.remove('cam-looking');
  W.controls.enabled = !W.planMode;
  W.onFrame.splice(W.onFrame.indexOf(st.frame), 1);
  st.hud.remove();
  document.body.classList.remove('walking');
  st = null;
  updateVisibility();
  updateCutaway(true);
  bus.emit('walk', false);
}

// fx/fz: posição atual. Quem já está encostado (ou dentro) de uma parede sempre pode se afastar dela.
function blocked(x, z, L, fx, fz) {
  const lev = S.data.levels[L];
  if (!lev) return false;
  for (const w of lev.walls) {
    const ps = pointSeg(x, z, w.x1, w.z1, w.x2, w.z2);
    const lim = (w.t || 0.15) / 2 + R;
    if (ps.d >= lim) continue;
    if (fx !== undefined && ps.d > pointSeg(fx, fz, w.x1, w.z1, w.x2, w.z2).d + 1e-6) continue;
    if ((w.h || 3) < 0.5) continue;
    const t = ps.t * ps.len;
    const door = (w.openings || []).some((o) => {
      const def = openingDef(o.type);
      return (def?.kind === 'door' || (o.sill || 0) < 0.3) && Math.abs(t - o.t) < o.w / 2 - 0.12 && o.h > 1.8;
    });
    if (!door) return true;
  }
  return false;
}

// Altura sobre escadas (andar L e L-1)
function stairHeight(x, z, L) {
  for (const Ls of [L, L - 1]) {
    for (const o of S.data.objects) {
      if (o.level !== Ls) continue;
      const def = objectDef(o);
      if (!def?.stairs) continue;
      const s = o.s || [1, 1, 1];
      const dx = x - o.x, dz = z - o.z;
      const c = Math.cos(-(o.rot || 0)), sn = Math.sin(-(o.rot || 0));
      const lx = dx * c + dz * sn, lz = -dx * sn + dz * c;
      const hw = (def.w * s[0]) / 2, hd = (def.d * s[2]) / 2;
      if (Math.abs(lx) > hw || Math.abs(lz) > hd) continue;
      let p;
      if (def.stairs === 'caracol') { let a = Math.atan2(lz, lx); if (a < 0) a += Math.PI * 2; p = clamp(a / (Math.PI * 2 * 0.95), 0, 1); }
      else p = clamp((hd - lz) / (2 * hd), 0, 1);
      const Hs = def.h * s[1];
      return { y: floorY(Ls) + p * Hs, base: Ls, p, partial: Hs < LEVEL_H * 0.8 };
    }
  }
  return null;
}

function manualHud() {
  st.hud.replaceChildren(
    h('div', {}, h('b', {}, 'Passeio'), ' · W A S D andar · segure o botão direito e mova o mouse para olhar · Shift correr · Esc sair'),
    h('button', { class: 'btn', onclick: stopWalk }, 'Sair do passeio'));
}

function step(dt) {
  const k = W.keys;
  if (st.tour) {
    // qualquer tecla de andar assume o controle: o passeio automático vira passeio livre
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].some((x) => k.has(x))) endTour();
    else { tourStep(dt); return; }
  }
  const sp = (k.has('shift') ? 5 : 2.4) * dt;
  const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw);
  let mx = 0, mz = 0;
  if (k.has('w') || k.has('arrowup')) { mx += fx; mz += fz; }
  if (k.has('s') || k.has('arrowdown')) { mx -= fx; mz -= fz; }
  if (k.has('a') || k.has('arrowleft')) { mx += fz; mz -= fx; }
  if (k.has('d') || k.has('arrowright')) { mx -= fz; mz += fx; }
  const len = Math.hypot(mx, mz);
  if (len) {
    mx = (mx / len) * sp; mz = (mz / len) * sp;
    const L = st.level;
    if (!blocked(st.pos.x + mx, st.pos.z, L, st.pos.x, st.pos.z)) st.pos.x += mx;
    if (!blocked(st.pos.x, st.pos.z + mz, L, st.pos.x, st.pos.z)) st.pos.z += mz;
  }
  const sh = stairHeight(st.pos.x, st.pos.z, st.level);
  let ty;
  if (sh) {
    ty = sh.y;
    st.onStairs = sh;
  } else {
    if (st.onStairs) {
      // saiu da escada: decide o andar pela altura
      const top = st.onStairs.p > 0.5 && !st.onStairs.partial;
      st.level = clamp(st.onStairs.base + (top ? 1 : 0), 0, S.data.levels.length - 1);
      st.onStairs = null;
    }
    ty = floorY(st.level);
  }
  st.y += (ty - st.y) * Math.min(1, dt * 12);
  applyCam();
}

function applyCam() {
  W.camera.position.set(st.pos.x, st.y + EYE, st.pos.z);
  const look = new THREE.Vector3(st.pos.x - Math.sin(st.yaw) * Math.cos(st.pitch), st.y + EYE + Math.sin(st.pitch), st.pos.z - Math.cos(st.yaw) * Math.cos(st.pitch));
  W.camera.lookAt(look);
}

// ---------- Passeio automático por cômodos ----------
// Os cômodos são as regiões fechadas por paredes do andar (o mesmo preenchimento da ferramenta de piso).
// O trajeto é calculado numa grade fina (A*), passa pelas portas, foge de móveis e fica longe das paredes;
// depois é encurtado em linha reta onde dá e suavizado numa curva.
const CELL = 0.2;
const TIGHT = 4, NEAR = 1.5, FURN = 25;

function wallBounds(L) {
  const ws = S.data.levels[L]?.walls || [];
  if (!ws.length) return null;
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const w of ws) {
    b.x0 = Math.min(b.x0, w.x1, w.x2); b.x1 = Math.max(b.x1, w.x1, w.x2);
    b.z0 = Math.min(b.z0, w.z1, w.z2); b.z1 = Math.max(b.z1, w.z1, w.z2);
  }
  return b;
}

export function findRooms(L) {
  const b = wallBounds(L);
  if (!b) return [];
  const seen = new Set(), rooms = [];
  for (let i = Math.floor(b.x0); i < Math.ceil(b.x1); i++) {
    for (let j = Math.floor(b.z0); j < Math.ceil(b.z1); j++) {
      if (seen.has(i + ',' + j)) continue;
      const reg = roomRegion(L, i, j);
      reg.tiles.forEach((k) => seen.add(k));
      if (reg.outside || reg.tiles.size < 2) continue;
      let sx = 0, sz = 0;
      for (const k of reg.tiles) { const [a, c] = k.split(',').map(Number); sx += a + 0.5; sz += c + 0.5; }
      rooms.push({ tiles: reg.tiles, cx: sx / reg.tiles.size, cz: sz / reg.tiles.size, area: reg.tiles.size });
    }
  }
  return rooms;
}

function buildNav(L, b) {
  const ox = b.x0 - 1, oz = b.z0 - 1;
  const nx = Math.ceil((b.x1 + 1 - ox) / CELL), nz = Math.ceil((b.z1 + 1 - oz) / CELL);
  const N = nx * nz, free = new Uint8Array(N), cost = new Float32Array(N).fill(1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[i + j * nx] = blocked(ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL, L) ? 0 : 1;
  // perto de parede custa mais: o caminho passa pelo meio das portas e dos corredores
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const c = i + j * nx;
      if (!free[c]) continue;
      let near = 0;
      for (let dj = -2; dj <= 2 && near < 2; dj++) {
        for (let di = -2; di <= 2; di++) {
          const x = i + di, z = j + dj;
          if (x < 0 || z < 0 || x >= nx || z >= nz || free[x + z * nx]) continue;
          near = Math.max(near, Math.max(Math.abs(di), Math.abs(dj)) === 1 ? 2 : 1);
        }
      }
      cost[c] += near === 2 ? TIGHT : near === 1 ? NEAR : 0;
    }
  }
  // móveis e escadas no chão: o passeio contorna (tapetes, quadros e itens de parede não contam)
  for (const o of S.data.objects) {
    if (o.level !== L) continue;
    const def = objectDef(o);
    if (!def || def.rug || def.wall || (o.y || 0) > 1.2) continue; // escada também: o passeio automático não troca de andar
    const s = o.s || [1, 1, 1];
    if ((def.h || 0) * s[1] < 0.15) continue;
    const hw = ((def.w || 0) * s[0]) / 2 + 0.15, hd = ((def.d || 0) * s[2]) / 2 + 0.15;
    const r = Math.hypot(hw, hd), c = Math.cos(-(o.rot || 0)), sn = Math.sin(-(o.rot || 0));
    const i0 = Math.max(0, Math.floor((o.x - r - ox) / CELL)), i1 = Math.min(nx - 1, Math.floor((o.x + r - ox) / CELL));
    const j0 = Math.max(0, Math.floor((o.z - r - oz) / CELL)), j1 = Math.min(nz - 1, Math.floor((o.z + r - oz) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = ox + (i + 0.5) * CELL - o.x, dz = oz + (j + 0.5) * CELL - o.z;
        const lx = dx * c + dz * sn, lz = -dx * sn + dz * c;
        if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) cost[i + j * nx] += FURN;
      }
    }
  }
  return { ox, oz, nx, nz, free, cost };
}

const cellOf = (nav, x, z) => {
  const i = Math.floor((x - nav.ox) / CELL), j = Math.floor((z - nav.oz) / CELL);
  return i < 0 || j < 0 || i >= nav.nx || j >= nav.nz ? -1 : i + j * nav.nx;
};
const cellPos = (nav, c) => ({ x: nav.ox + ((c % nav.nx) + 0.5) * CELL, z: nav.oz + (Math.floor(c / nav.nx) + 0.5) * CELL });

function astar(nav, a, b) {
  const { nx, nz, free, cost } = nav, N = nx * nz;
  const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const bx = b % nx, bz = Math.floor(b / nx);
  const heap = []; // [f, célula], heap binário
  const push = (f, c) => {
    heap.push([f, c]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top[1];
  };
  g[a] = 0; push(0, a);
  while (heap.length) {
    const c = pop();
    if (closed[c]) continue;
    closed[c] = 1;
    if (c === b) break;
    const cx = c % nx, cz = Math.floor(c / nx);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
        const n = x + z * nx;
        if (!free[n] || closed[n]) continue;
        if (dx && dz && (!free[x + cz * nx] || !free[cx + z * nx])) continue; // não corta quina de parede
        const ng = g[c] + (dx && dz ? Math.SQRT2 : 1) * (cost[c] + cost[n]) / 2;
        if (ng < g[n]) { g[n] = ng; from[n] = c; push(ng + Math.hypot(x - bx, z - bz), n); }
      }
    }
  }
  if (!isFinite(g[b])) return null;
  const cells = [];
  for (let c = b; c !== -1; c = from[c]) cells.push(c);
  return { cells: cells.reverse(), cost: g[b] };
}

// trecho reto liberado: só células livres, longe de quinas e fora de móveis
function clearLine(nav, p, q) {
  const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (CELL / 2));
  for (let k = 1; k < n; k++) {
    const c = cellOf(nav, p.x + ((q.x - p.x) * k) / n, p.z + ((q.z - p.z) * k) / n);
    if (c < 0 || !nav.free[c] || nav.cost[c] >= 1 + TIGHT) return false;
  }
  return true;
}

function simplify(nav, cells) {
  const pts = cells.map((c) => cellPos(nav, c));
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clearLine(nav, pts[i], pts[j])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

// ponto de parada do cômodo: livre, perto do centro e fora de móveis
function roomSpot(nav, room) {
  let best = -1, bestD = Infinity, fallback = -1, fbD = Infinity;
  for (const k of room.tiles) {
    const [a, b] = k.split(',').map(Number);
    for (let u = 0; u < 5; u++) {
      for (let v = 0; v < 5; v++) {
        const c = cellOf(nav, a + (u + 0.5) * CELL, b + (v + 0.5) * CELL);
        if (c < 0 || !nav.free[c]) continue;
        const p = cellPos(nav, c), d = Math.hypot(p.x - room.cx, p.z - room.cz);
        if (nav.cost[c] <= 1 && d < bestD) { best = c; bestD = d; }
        if (d < fbD) { fallback = c; fbD = d; }
      }
    }
  }
  return best >= 0 ? best : fallback;
}

export function planTour(L, from) {
  const b = wallBounds(L);
  const rooms = findRooms(L);
  if (!b || !rooms.length) return { ok: false, msg: 'Não encontrei cômodos fechados neste andar. Feche os cômodos com paredes (portas e vãos podem ficar) e tente de novo.' };
  const nav = buildNav(L, b);
  rooms.forEach((r) => { r.spot = roomSpot(nav, r); });
  const valid = rooms.filter((r) => r.spot >= 0);
  if (!valid.length) return { ok: false, msg: 'Os cômodos deste andar estão ocupados demais para passear.' };
  // começa no cômodo mais perto de onde a câmera olha e segue sempre para o vizinho mais perto pelo caminho
  const near = (r) => Math.hypot(r.cx - from.x, r.cz - from.z);
  let cur = valid.reduce((a, r) => (near(r) < near(a) ? r : a));
  const order = [cur], legs = [], left = new Set(valid.filter((r) => r !== cur));
  while (left.size) {
    let best = null;
    for (const r of left) {
      const p = astar(nav, cur.spot, r.spot);
      if (p && (!best || p.cost < best.p.cost)) best = { r, p };
    }
    if (!best) break; // o resto não tem porta que chegue até lá
    const pts = simplify(nav, best.p.cells);
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q.x, 0, q.z)), false, 'centripetal');
    legs.push({ curve, len: Math.max(0.01, curve.getLength()) });
    left.delete(best.r); order.push(best.r); cur = best.r;
  }
  const start = cellPos(nav, order[0].spot);
  let yaw;
  if (legs.length) { const q = legs[0].curve.getPointAt(Math.min(1, 1 / legs[0].len)); yaw = Math.atan2(start.x - q.x, start.z - q.z); }
  return { ok: true, start, yaw, rooms: order, legs, skipped: valid.length - order.length };
}

export function startTour({ speed = 1.2, look = true } = {}) {
  if (W.walking) stopWalk();
  const c = W.controls.target;
  const plan = planTour(S.level, { x: c.x, z: c.z });
  if (!plan.ok) return plan;
  startWalk({ x: plan.start.x, z: plan.start.z, yaw: plan.yaw });
  st.pos.set(plan.start.x, 0, plan.start.z);
  st.pitch = -0.06;
  st.tour = { legs: plan.legs, n: plan.rooms.length, i: 0, cur: 0, s: 0, speed, look, paused: false, phase: look ? 'look' : 'move', t: 0, baseYaw: st.yaw };
  if (!look && !plan.legs.length) st.tour.phase = 'look';
  tourHud();
  return plan;
}

function tourHud() {
  const T = st.tour;
  st.hud.replaceChildren(
    h('div', {}, h('b', {}, 'Passeio automático'), ` · cômodo ${T.cur + 1} de ${T.n} · Espaço pausa · W A S D assume o controle · Esc sai`),
    h('button', { class: 'btn', onclick: toggleTourPause }, icon(T.paused ? 'play' : 'pause', 16), T.paused ? 'Continuar' : 'Pausar'),
    h('button', { class: 'btn', onclick: stopWalk }, 'Sair'));
}

function toggleTourPause() {
  if (!st?.tour) return;
  st.tour.paused = !st.tour.paused;
  tourHud();
}

function endTour(done) {
  st.tour = null;
  manualHud();
  if (done) toast('Fim do passeio. Continue andando com W A S D ou aperte Esc para sair.', 'ok');
}

const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const LOOK_T = 5;

function tourStep(dt) {
  const T = st.tour;
  st.y = floorY(st.level);
  if (T.paused) { applyCam(); return; }
  if (T.phase === 'look') {
    // olha para um lado e para o outro do cômodo
    T.t += dt;
    st.yaw = T.baseYaw + Math.sin((Math.min(T.t, LOOK_T) / LOOK_T) * Math.PI * 2) * 0.9;
    if (T.t >= LOOK_T || !T.look) {
      st.yaw = T.baseYaw;
      if (T.i >= T.legs.length) { endTour(true); applyCam(); return; }
      T.phase = 'move'; T.s = 0;
    }
  } else {
    const leg = T.legs[T.i];
    // acelera na saída e freia na chegada
    const ease = clamp(Math.min(T.s, leg.len - T.s) / 0.8 + 0.25, 0.25, 1);
    T.s = Math.min(leg.len, T.s + T.speed * ease * dt);
    const p = leg.curve.getPointAt(T.s / leg.len);
    st.pos.set(p.x, 0, p.z);
    const q = leg.curve.getPointAt(Math.min(1, (T.s + 1.2) / leg.len));
    if (Math.hypot(q.x - p.x, q.z - p.z) > 0.05) st.yaw = angLerp(st.yaw, Math.atan2(p.x - q.x, p.z - q.z), Math.min(1, dt * 3));
    if (T.s >= leg.len) {
      T.i++; T.cur++;
      tourHud();
      if (T.look) { T.phase = 'look'; T.t = 0; T.baseYaw = st.yaw; }
      else if (T.i >= T.legs.length) { endTour(true); applyCam(); return; }
      else T.s = 0;
    }
  }
  st.pitch += (-0.06 - st.pitch) * Math.min(1, dt * 2);
  applyCam();
}

export { wallLen };
