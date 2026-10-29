// Modo Passear: caminhar pela casa em primeira pessoa
import * as THREE from 'three';
import { S } from './state.js';
import { W, updateVisibility, updateCutaway, setPlanMode, planePoint, ndcFromEvent } from './world.js';
import { objectDef } from './objects.js';
import { openingDef } from './build.js';
import { floorY, LEVEL_H, pointSeg, wallLen, clamp } from './util.js';
import { h } from './dom.js';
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
  const hud = h('div', { id: 'walkhud' },
    h('div', {}, h('b', {}, '🚶 Passeio'), ' · W A S D andar · segure o botão direito e mova o mouse para olhar · Shift correr · Esc sair'),
    h('button', { class: 'btn', onclick: stopWalk }, 'Sair do passeio'));
  document.body.appendChild(hud);
  document.body.classList.add('walking');
  st.hud = hud;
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
  st.onKey = (e) => { if (e.key === 'Escape' && !document.pointerLockElement) stopWalk(); };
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

function step(dt) {
  const k = W.keys;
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
  W.camera.position.set(st.pos.x, st.y + EYE, st.pos.z);
  const look = new THREE.Vector3(st.pos.x - Math.sin(st.yaw) * Math.cos(st.pitch), st.y + EYE + Math.sin(st.pitch), st.pos.z - Math.cos(st.yaw) * Math.cos(st.pitch));
  W.camera.lookAt(look);
}

export { wallLen };
