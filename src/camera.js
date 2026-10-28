// Controles extras de câmera: painel na tela (bússola + botões), Espaço + arrastar,
// Shift + setas e deslizar na horizontal no touchpad. Tudo gira em volta do ponto que a câmera olha.
import * as THREE from 'three';
import { W, focusOn } from './world.js';
import { S } from './state.js';
import { h } from './dom.js';
import { icon } from './icons.js';
import { clamp, floorY } from './util.js';

const UP = new THREE.Vector3(0, 1, 0);
const MIN_PHI = 0.12;
const ORBIT_MAX = 1.48; // modo órbita: a câmera não desce abaixo do ponto que olha
const FPS_MAX = Math.PI - 0.05; // modo jogo: pode olhar para cima
const STEP = Math.PI / 4; // um clique nos botões de girar = 45°
const anim = { az: 0, pol: 0, zoom: 1 };
const hold = { az: 0, pol: 0, zoom: 0 };
let spaceDown = false;
// Botão direito: 'fps' = olhar em volta parado no lugar (como nos jogos); 'orbit' = girar em volta do ponto
let camMode = 'fps';
try { if (localStorage.getItem('casasim.cammode') === 'orbit') camMode = 'orbit'; } catch { /* sem armazenamento */ }

const canOrbit = () => !W.walking && !W.planMode;

/** Gira a câmera: dAz em volta do eixo vertical, dPol inclina (para cima/baixo). */
export function orbit(dAz, dPol = 0) {
  if (!canOrbit()) return;
  const c = W.controls, cam = W.camera;
  const off = cam.position.clone().sub(c.target);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta += dAz;
  // não puxa a câmera se ela já estiver olhando para cima (modo jogo); só impede de descer mais
  sph.phi = clamp(sph.phi + dPol, MIN_PHI, Math.max(ORBIT_MAX, sph.phi));
  off.setFromSpherical(sph);
  cam.position.copy(c.target).add(off);
}

/** Estilo FPS: vira o olhar (dYaw para os lados, dPitch para cima/baixo) sem sair do lugar. */
export function lookAround(dYaw, dPitch = 0) {
  if (!canOrbit()) return;
  const c = W.controls, cam = W.camera;
  const dir = c.target.clone().sub(cam.position);
  const dist = Math.max(2, dir.length());
  let yaw = Math.atan2(dir.x, dir.z), pitch = Math.asin(clamp(dir.y / dist, -1, 1));
  yaw += dYaw;
  // olha de quase reto para baixo até quase reto para cima (o OrbitControls fica com FPS_MAX no modo jogo)
  pitch = clamp(pitch + dPitch, -1.45, 1.45);
  dir.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)).multiplyScalar(dist);
  c.target.copy(cam.position).add(dir);
}

/** Depois de olhar em volta, leva o ponto de giro/zoom para onde o olhar encontra o piso. */
function settleTarget() {
  const c = W.controls, cam = W.camera;
  const dir = c.target.clone().sub(cam.position).normalize();
  if (dir.y > -0.05) return;
  const t = (floorY(S.level) - cam.position.y) / dir.y;
  if (t > c.minDistance && t < c.maxDistance) c.target.copy(cam.position).addScaledVector(dir, t);
}

/** Antes de voltar ao modo órbita: se o olhar está no horizonte ou para cima, leva o ponto de giro para o piso à frente. */
function groundTarget() {
  const c = W.controls, cam = W.camera;
  const dir = c.target.clone().sub(cam.position);
  if (dir.y / Math.max(1e-6, dir.length()) < -0.12) return;
  const hz = new THREE.Vector3(dir.x, 0, dir.z);
  if (hz.lengthSq() < 1e-6) hz.set(0, 0, -1);
  hz.normalize();
  const d = Math.max(4, (cam.position.y - floorY(S.level)) * 1.3);
  c.target.set(cam.position.x + hz.x * d, floorY(S.level), cam.position.z + hz.z * d);
}

function applyCamMode() {
  if (camMode === 'orbit') groundTarget();
  W.controls.maxPolarAngle = camMode === 'fps' ? FPS_MAX : ORBIT_MAX;
}

function setCamMode(m) {
  camMode = m;
  applyCamMode();
  try { localStorage.setItem('casasim.cammode', m); } catch { /* sem armazenamento */ }
  updateModeBtn();
}

function dolly(f) {
  if (W.planMode) { W.ortho.zoom = clamp(W.ortho.zoom / f, 0.2, 12); W.ortho.updateProjectionMatrix(); return; }
  const c = W.controls, cam = W.camera;
  const off = cam.position.clone().sub(c.target);
  const len = clamp(off.length() * f, c.minDistance, c.maxDistance);
  cam.position.copy(c.target).add(off.setLength(len));
}

function centerHouse() {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  const levels = S.data.levels || [];
  const own = levels[S.level]?.walls?.length ? [levels[S.level]] : levels;
  for (const lv of own) {
    for (const w of lv.walls || []) {
      x0 = Math.min(x0, w.x1, w.x2); x1 = Math.max(x1, w.x1, w.x2);
      z0 = Math.min(z0, w.z1, w.z2); z1 = Math.max(z1, w.z1, w.z2);
    }
  }
  const has = isFinite(x0);
  const size = has ? Math.max(x1 - x0, z1 - z0) : 10;
  focusOn(has ? (x0 + x1) / 2 : 0, has ? (z0 + z1) / 2 : 0, clamp(size * 1.9, 10, 60));
}

function resetAngle() {
  if (!canOrbit()) return;
  const c = W.controls, cam = W.camera;
  const off = cam.position.clone().sub(c.target);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta = Math.atan2(16, 22);
  sph.phi = 0.95;
  off.setFromSpherical(sph);
  cam.position.copy(c.target).add(off);
}

function azimuth() {
  const off = W.camera.position.clone().sub(W.controls.target);
  return Math.atan2(off.x, off.z);
}

function tick(dt) {
  const k = W.keys;
  if (canOrbit()) {
    // Shift + setas: ← → giram, ↑ ↓ inclinam
    if (k.has('shift')) {
      if (k.has('arrowleft')) orbit(dt * 1.6);
      if (k.has('arrowright')) orbit(-dt * 1.6);
      if (k.has('arrowup')) orbit(0, -dt * 1.0);
      if (k.has('arrowdown')) orbit(0, dt * 1.0);
    }
    if (hold.az || hold.pol) orbit(hold.az * dt, hold.pol * dt);
    // animação suave dos cliques
    const f = 1 - Math.exp(-dt * 12);
    if (Math.abs(anim.az) > 1e-4 || Math.abs(anim.pol) > 1e-4) {
      const da = Math.abs(anim.az) < 0.002 ? anim.az : anim.az * f;
      const dp = Math.abs(anim.pol) < 0.002 ? anim.pol : anim.pol * f;
      orbit(da, dp);
      anim.az -= da; anim.pol -= dp;
    }
  } else { anim.az = anim.pol = 0; }
  if (hold.zoom) dolly(Math.exp(hold.zoom * dt));
  if (Math.abs(anim.zoom - 1) > 1e-3) {
    const s = Math.pow(anim.zoom, Math.min(1, dt * 12));
    dolly(s); anim.zoom /= s;
  }
  updateWidget();
}

// ---------- Painel na tela ----------
let el, needle, pad, modeBtn;

function updateModeBtn() {
  if (!modeBtn) return;
  const fps = camMode === 'fps';
  const t = fps ? 'Botão direito: olhar em volta, estilo jogo (clique para girar em volta de um ponto)' : 'Botão direito: girar em volta de um ponto (clique para olhar em volta, estilo jogo)';
  modeBtn.title = t; modeBtn.setAttribute('aria-label', t);
  modeBtn.setAttribute('aria-pressed', fps ? 'true' : 'false');
  modeBtn.replaceChildren(icon(fps ? 'eye' : 'orbit', 16));
}

/** Botão que gira um passo ao clicar e gira sem parar enquanto está pressionado. */
function holdBtn(label, title, onStep, onHold) {
  const b = h('button', { class: 'cam-btn', title, 'aria-label': title, type: 'button' }, label);
  let timer = null, holding = false;
  const stop = () => {
    clearTimeout(timer); timer = null;
    if (holding) onHold(false);
    holding = false;
  };
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    holding = false;
    timer = setTimeout(() => { holding = true; onHold(true); }, 260);
  });
  b.addEventListener('pointerup', (e) => {
    if (e.button !== 0) return;
    const wasHolding = holding;
    stop();
    if (!wasHolding) onStep();
  });
  b.addEventListener('pointercancel', stop);
  b.addEventListener('lostpointercapture', stop);
  b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onStep(); } });
  return b;
}

function buildWidget(stage) {
  needle = h('div', { class: 'cam-needle' }, h('span', {}, 'N'));
  pad = h('div', { class: 'cam-pad', title: 'Arraste para girar e inclinar a câmera. Dois cliques: ângulo inicial.' }, needle, h('div', { class: 'cam-dot' }));
  let last = null;
  pad.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { pad.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    last = [e.clientX, e.clientY];
    pad.classList.add('drag');
  });
  pad.addEventListener('pointermove', (e) => {
    if (!last) return;
    orbit(-(e.clientX - last[0]) * 0.014, -(e.clientY - last[1]) * 0.01);
    last = [e.clientX, e.clientY];
  });
  const end = () => { last = null; pad.classList.remove('drag'); };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  pad.addEventListener('dblclick', resetAngle);

  const rotL = holdBtn(icon('rotL', 18), 'Girar para a esquerda (Q)', () => { anim.az += STEP; }, (on) => { hold.az = on ? 1.5 : 0; });
  const rotR = holdBtn(icon('rotR', 18), 'Girar para a direita (E)', () => { anim.az -= STEP; }, (on) => { hold.az = on ? -1.5 : 0; });
  const up = holdBtn(icon('up', 16), 'Inclinar: ver mais de cima (Shift+↑)', () => { anim.pol -= 0.2; }, (on) => { hold.pol = on ? -0.9 : 0; });
  const down = holdBtn(icon('down', 16), 'Inclinar: ver mais de lado (Shift+↓)', () => { anim.pol += 0.2; }, (on) => { hold.pol = on ? 0.9 : 0; });
  const zin = holdBtn(icon('plus', 16), 'Aproximar (Z)', () => { anim.zoom *= 0.75; }, (on) => { hold.zoom = on ? -1.2 : 0; });
  const zout = holdBtn(icon('minus', 16), 'Afastar (X)', () => { anim.zoom /= 0.75; }, (on) => { hold.zoom = on ? 1.2 : 0; });
  const center = h('button', { class: 'cam-btn', type: 'button', title: 'Centralizar na casa', 'aria-label': 'Centralizar na casa', onclick: centerHouse }, icon('center', 16));
  modeBtn = h('button', { class: 'cam-btn', type: 'button', onclick: () => setCamMode(camMode === 'fps' ? 'orbit' : 'fps') });
  updateModeBtn();

  el = h('div', { id: 'camctl', role: 'group', 'aria-label': 'Câmera' },
    h('div', { class: 'cam-row' }, rotL, pad, rotR),
    h('div', { class: 'cam-row small' }, up, down, zin, zout, center, modeBtn));
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.appendChild(el);
}

let lastAz = null, lastPlan = null;
function updateWidget() {
  if (!el) return;
  if (lastPlan !== W.planMode) { lastPlan = W.planMode; el.classList.toggle('plan', W.planMode); }
  if (W.planMode) return;
  const az = azimuth();
  if (lastAz !== null && Math.abs(az - lastAz) < 1e-4) return;
  lastAz = az;
  // A agulha aponta para o "norte" do terreno (−Z) visto da câmera.
  needle.style.transform = `rotate(${(az * 180) / Math.PI}deg)`;
}

// ---------- Mouse e touchpad no 3D ----------
function canvasHooks() {
  const cv = W.canvas;
  let drag = null;
  // Espaço + arrastar com o botão esquerdo gira (bom para touchpad, sem botão direito)
  cv.addEventListener('pointerdown', (e) => {
    if (!spaceDown || e.button !== 0 || !canOrbit()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    try { cv.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    drag = [e.clientX, e.clientY];
    document.body.classList.add('cam-grabbing');
  }, { capture: true });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    e.stopImmediatePropagation();
    orbit(-(e.clientX - drag[0]) * 0.008, -(e.clientY - drag[1]) * 0.006);
    drag = [e.clientX, e.clientY];
  }, { capture: true });
  const end = (e) => {
    if (!drag) return;
    e.stopImmediatePropagation();
    drag = null;
    document.body.classList.remove('cam-grabbing');
  };
  cv.addEventListener('pointerup', end, { capture: true });
  cv.addEventListener('pointercancel', end, { capture: true });

  // Estilo FPS: segurar o botão direito e mover o mouse vira o olhar (W A S D andam para onde se olha).
  // Shift/Ctrl + direito continuam com o OrbitControls (mover a câmera).
  let look = null;
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 2 || camMode !== 'fps' || !canOrbit() || e.shiftKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { cv.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    try { const r = cv.requestPointerLock?.(); r?.catch?.(() => {}); } catch { /* trava do cursor indisponível (ex.: dentro de iframe) */ }
    document.body.classList.add('cam-looking');
  }, { capture: true });
  cv.addEventListener('pointermove', (e) => {
    if (!look) return;
    e.stopImmediatePropagation();
    const locked = document.pointerLockElement === cv;
    const dx = locked ? e.movementX : e.clientX - look.x, dy = locked ? e.movementY : e.clientY - look.y;
    look.x = e.clientX; look.y = e.clientY;
    lookAround(-dx * 0.0035, -dy * 0.0035);
  }, { capture: true });
  const endLook = (e) => {
    if (!look || (e.type === 'pointerup' && e.button !== 2)) return;
    e.stopImmediatePropagation?.();
    look = null;
    if (document.pointerLockElement === cv) document.exitPointerLock();
    document.body.classList.remove('cam-looking');
    settleTarget();
  };
  cv.addEventListener('pointerup', endLook, { capture: true });
  cv.addEventListener('pointercancel', endLook, { capture: true });
  window.addEventListener('blur', endLook);

  // Touchpad: deslizar dois dedos para os lados gira (para cima/baixo continua sendo zoom).
  // Shift + roda do mouse também chega aqui como deslize lateral.
  cv.addEventListener('wheel', (e) => {
    if (!canOrbit() || e.ctrlKey) return;
    const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0);
    if (Math.abs(dx) <= Math.abs(e.shiftKey ? 0 : e.deltaY) * 1.2 || !dx) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const px = e.deltaMode === 1 ? dx * 16 : dx;
    orbit(-px * 0.004);
  }, { capture: true, passive: false });

  const typing = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || typing(e.target) || W.walking) return;
    if (e.target.tagName === 'BUTTON') return; // Espaço num botão continua clicando nele
    e.preventDefault();
    if (!spaceDown) { spaceDown = true; document.body.classList.add('cam-grab'); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Space') return;
    spaceDown = false;
    document.body.classList.remove('cam-grab');
  });
  window.addEventListener('blur', () => { spaceDown = false; document.body.classList.remove('cam-grab', 'cam-grabbing'); });
}

export function initCamera(stage) {
  buildWidget(stage);
  canvasHooks();
  applyCamMode();
  W.onFrame.push(tick);
}
