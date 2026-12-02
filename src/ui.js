// Interface no padrão dos editores de projeto (estilo Planner 5D):
// barra superior (projeto, andar, 2D/3D, ações) · trilho de ícones à esquerda que abre a gaveta do catálogo ·
// inspetor à direita com abas Estilo/Tamanho · barra de ações flutuando sobre a seleção ·
// desfazer/refazer e área no canto inferior esquerdo · tela "Meus projetos" e janela "Renderizar".
import * as THREE from 'three';
import { S, edit, undo, redo, replaceProject, newProject, exportProject, addAsset, findObj, findWall, findRoof, getLevel, idbGet, idbSet, saveNow, onSaveState } from './state.js';
import { W, setLightsOn, setRealista, sync, setSelection, setTime, updateVisibility, updateCutaway, setLevelCamera, setPlanMode, rebuildGrid, focusOn, setGridStep, renderImage, selectionScreenRect } from './world.js';
import { T, setTool, autoRoof, deleteThing, defaultVisibleH, wallVisibleH, heightToWallH, openingSize, rotateObject, rotateGroup } from './tools.js';
import { CATS, ITEMS, stairPlan, stairIdealDepth } from './catalog.js';
import { objectDef, buildObject } from './objects.js';
import { OPENINGS, openingDef, ROOF_STYLES } from './build.js';
import { TEX, texThumb, texInfo } from './textures.js';
import { floorParts } from './floors.js';
import { h, $, $$, toast, modal, confirmBox } from './dom.js';
import { icon } from './icons.js';
import { bus } from './bus.js';
import { openPhotoModal, openPlanModal } from './photo.js';
import { pickWalkStart, cancelWalkPick, startTour, findRooms } from './walk.js';
import { loadDemo } from './demo.js';
import { PALETTE, LEVEL_NAMES, MAX_LEVELS, LEVEL_H, WALL_H, BASE, fmtM, wallLen, downloadBlob, readFileAsDataURL, uid, deg, rad, clamp } from './util.js';

const U = { mode: 'build', section: 'build', drawer: true, cat: null, search: '', buildTool: 'select', propsTab: 'style', lockProp: false };
const OPEN_ICON = { porta: 'door', portadupla: 'doorClosed', portafrancesa: 'doorClosed', portaveneziana: 'door', portabalcao: 'doorClosed', portagaragem: 'garage', arco: 'room', redonda: 'circle' };
const lsGet = (k, def) => { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch { return def; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };

// ---------- Miniaturas 3D do catálogo ----------
let thumbR = null, thumbScene, thumbCam;
const thumbCache = new Map();
const thumbQueue = [];
function thumbRenderer() {
  if (thumbR) return;
  thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  thumbR.setSize(160, 160);
  thumbR.toneMapping = THREE.ACESFilmicToneMapping;
  thumbScene = new THREE.Scene();
  thumbScene.add(new THREE.HemisphereLight('#ffffff', '#9a8f80', 1.6));
  const d = new THREE.DirectionalLight('#ffffff', 2.2);
  d.position.set(2, 4, 3);
  thumbScene.add(d);
  thumbCam = new THREE.PerspectiveCamera(30, 1, 0.01, 200);
}
function renderThumb(type, colors) {
  thumbRenderer();
  const g = buildObject({ type, colors });
  if (!g) return '';
  thumbScene.add(g);
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(size.x, size.y, size.z);
  thumbCam.position.set(c.x + r * 1.25, c.y + r * 0.9, c.z + r * 1.9);
  thumbCam.lookAt(c);
  thumbR.render(thumbScene, thumbCam);
  const url = thumbR.domElement.toDataURL();
  g.removeFromParent();
  g.traverse((m) => { if (m.geometry) m.geometry.dispose(); });
  return url;
}
function thumbFor(type, img) {
  const def = objectDef(type);
  const key = type + (type.startsWith('c:') ? JSON.stringify(S.data.custom[type.slice(2)]?.colors) + (S.data.custom[type.slice(2)]?.w) : '');
  if (thumbCache.has(key)) { img.src = thumbCache.get(key); return; }
  thumbQueue.push(() => { const u = renderThumb(type, def?.colors); thumbCache.set(key, u); img.src = u; });
  pumpThumbs();
}
let pumping = false;
function pumpThumbs() {
  if (pumping) return;
  pumping = true;
  const step = () => {
    const f = thumbQueue.shift();
    if (!f) { pumping = false; return; }
    try { f(); } catch (e) { console.warn(e); }
    setTimeout(step, 8);
  };
  setTimeout(step, 30);
}

// ---------- Favoritos (estrela no catálogo e na barra de ações) ----------
const FAV_KEY = 'casasim.favoritos';
const favs = () => new Set(lsGet(FAV_KEY, []));
const isFav = (type) => favs().has(type);
function toggleFav(type) {
  const f = favs();
  if (f.has(type)) { f.delete(type); toast('Removido dos favoritos'); } else { f.add(type); toast('Adicionado aos favoritos', 'ok'); }
  lsSet(FAV_KEY, [...f]);
}

// ---------- Estrutura ----------
export function initUI() {
  buildTopbar();
  buildRail();
  buildDrawer();
  buildCorner();
  buildSelbar();
  setSection('build');
  bus.on('select', (sel) => { renderProps(sel); refreshSelbar(); });
  bus.on('tool-opts', () => { if (U.section === 'build') renderPanel(); });
  bus.on('tool', (name) => {
    $$('#drawer .tooltile').forEach((b) => b.classList.toggle('on', b.dataset.tool === toolKeyFor(name)));
    if (U.section === 'build') renderPanel();
    refreshSelbar();
  });
  bus.on('eyedrop', (spec) => { T.opts.paint = { ...spec }; toast('Cor/textura copiada!'); renderPanel(); });
  bus.on('custom-created', (id) => { setSection('mine'); setTool('place', { type: 'c:' + id }); });
  bus.on('texture-created', (id, kind) => {
    const spec = { t: id, c: '#ffffff' };
    if (kind === 'floor') { T.opts.floorSpec = spec; setSection('build'); pickBuildTool('floor'); }
    else if (kind === 'roof') { T.opts.roof.mat = spec; setSection('build'); pickBuildTool('roof'); }
    else { T.opts.paint = spec; setSection('paint'); }
  });
  bus.on('build-tool', (id) => { setSection('build'); pickBuildTool(id); });
  bus.on('mode', (m) => setMode(m));
  bus.on('changed', () => { refreshTop(); refreshCorner(); if (W.selection) renderProps(W.selection); refreshSelbar(); });
  onSaveState(refreshCloud);
  W.onFrame.push(placeSelbar);
  refreshTop();
  refreshCorner();
}

function toolKeyFor(name) {
  if (name === 'opening') return T.opts.opening && (OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening])?.kind === 'window' ? 'window' : 'door';
  if (name === 'place') return U.buildTool === 'stairs' ? 'stairs' : 'none';
  return name;
}

// ---------- Popover (menus suspensos da barra superior) ----------
let pop = null;
export function closePop() {
  if (!pop) return;
  pop.el.remove();
  pop.anchor.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', pop.onDoc, true);
  document.removeEventListener('keydown', pop.onKey, true);
  pop = null;
}
function popover(anchor, content, { align = 'left', cls = '' } = {}) {
  const same = pop?.anchor === anchor;
  closePop();
  if (same) return null; // segundo clique no mesmo botão fecha
  const el = h('div', { class: 'pop ' + cls, role: 'menu' }, content);
  document.body.append(el);
  const r = anchor.getBoundingClientRect();
  el.style.top = r.bottom + 8 + 'px';
  const w = el.offsetWidth;
  let left = align === 'right' ? r.right - w : align === 'center' ? r.left + r.width / 2 - w / 2 : r.left;
  el.style.left = clamp(left, 8, innerWidth - w - 8) + 'px';
  el.style.maxHeight = innerHeight - r.bottom - 20 + 'px';
  anchor.setAttribute('aria-expanded', 'true');
  const onDoc = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) closePop(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePop(); anchor.focus(); } };
  document.addEventListener('pointerdown', onDoc, true);
  document.addEventListener('keydown', onKey, true);
  pop = { el, anchor, onDoc, onKey };
  el.querySelector('button, input')?.focus({ preventScroll: true });
  return pop;
}
const mitem = (ic, label, fn, { sub, danger, checked, disabled } = {}) => h('button', {
  class: 'mitem' + (danger ? ' danger' : '') + (checked ? ' on' : ''), role: checked === undefined ? 'menuitem' : 'menuitemradio', 'aria-checked': checked === undefined ? undefined : String(!!checked), disabled: disabled || undefined,
  onclick: () => { closePop(); fn(); },
}, h('span', { class: 'mic' }, icon(ic, 17)), h('span', { class: 'mtx' }, h('span', {}, label), sub ? h('small', {}, sub) : ''), checked ? h('span', { class: 'mck' }, icon('check', 16)) : '');
const msep = () => h('div', { class: 'msep', role: 'separator' });
const mhead = (t) => h('div', { class: 'mhead' }, t);
// interruptor liga/desliga (role=switch)
function switchRow(label, on, fn, sub) {
  const b = h('button', { class: 'swrow', role: 'switch', 'aria-checked': String(!!on), onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); fn(v); } },
    h('span', { class: 'mtx' }, h('span', {}, label), sub ? h('small', {}, sub) : ''), h('span', { class: 'sw-track', 'aria-hidden': 'true' }, h('span', { class: 'sw-knob' })));
  return b;
}

// ---------- Barra superior ----------
// logotipo: casa num quadrado azul + nome
const brandMark = () => h('div', { class: 'brand', title: 'CasaSim' }, h('span', { class: 'logo' }, icon('house', 18)), h('span', { class: 'brand-t' }, 'CasaSim'));
function buildTopbar() {
  const top = $('#topbar');
  top.innerHTML = '';
  const ib = (ic, label, onclick, extra = {}) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, onclick, ...extra }, icon(ic));
  const nameBtn = h('button', { class: 'tb-name', id: 'projname', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'Menu do projeto', onclick: (e) => projectMenu(e.currentTarget) },
    h('span', { id: 'projname-t' }, ''), icon('down', 16));
  const floorBtn = h('button', { class: 'tb-pill', id: 'floorbtn', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'Andares (Page Up / Page Down)', onclick: (e) => floorMenu(e.currentTarget) },
    icon('layers', 16), h('span', { id: 'levelname' }, ''), icon('down', 14));
  const seg = h('div', { class: 'viewseg', role: 'radiogroup', 'aria-label': 'Vista' },
    h('button', { 'data-v': '2d', role: 'radio', title: 'Planta 2D: desenhe vendo de cima, com medidas', onclick: () => setView('2d') }, '2D'),
    h('button', { 'data-v': '3d', role: 'radio', title: 'Vista 3D', onclick: () => setView('3d') }, '3D'));
  top.append(
    h('div', { class: 'tb-left' },
      brandMark(),
      ib('back', 'Meus projetos', () => openHome(), { class: 'icon-btn tb-back' }),
      h('span', { class: 'cloud', id: 'cloud', role: 'status', title: 'Salvo neste navegador' }, icon('cloudOk', 18)),
      nameBtn,
      floorBtn),
    h('div', { class: 'tb-center' }, seg),
    h('div', { class: 'tb-right' },
      h('button', { class: 'tb-pill', title: 'Passear pela casa em primeira pessoa', onclick: () => setMode('walk') }, icon('walk', 17), h('span', { class: 'lbl' }, 'Passear')),
      ib('sun', 'Hora do dia', (e) => timeMenu(e.currentTarget), { id: 'timebtn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }),
      ib('settings', 'Ajustes de exibição', (e) => settingsMenu(e.currentTarget), { 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }),
      ib('help', 'Ajuda e atalhos (H)', () => showHelp()),
      h('button', { class: 'btn tb-render', title: 'Renderizar: imagem em alta resolução', onclick: () => openRender() }, icon('render', 17), h('span', { class: 'lbl' }, 'Renderizar')),
      h('button', { class: 'btn primary tb-share', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'Salvar e exportar', onclick: (e) => shareMenu(e.currentTarget) }, icon('share', 17), h('span', { class: 'lbl' }, 'Compartilhar'))),
  );
}

function setView(v) {
  const plan = v === '2d';
  if (plan !== W.planMode) setPlanMode(plan);
  refreshTop();
}

export function doUndo() { if (undo()) toast('Desfeito'); }
export function doRedo() { if (redo()) toast('Refeito'); }

function refreshTop() {
  const nt = $('#projname-t');
  if (nt && nt.textContent !== S.data.name) nt.textContent = S.data.name || 'Sem nome';
  const ln = $('#levelname');
  if (ln) ln.textContent = LEVEL_NAMES[S.level] || `${S.level}º andar`;
  $$('#topbar .viewseg button').forEach((b) => { const on = (b.dataset.v === '2d') === !!W.planMode; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  const t = S.data.time ?? 13;
  const tk = t < 5.5 || t > 19 ? 'moon' : t < 7.5 || t > 17.5 ? 'sunrise' : 'sun';
  const tb = $('#timebtn');
  if (tb && tb.dataset.k !== tk) { tb.dataset.k = tk; tb.replaceChildren(icon(tk)); }
  document.body.classList.toggle('plan', !!W.planMode);
}

function refreshCloud(st) {
  const c = $('#cloud');
  if (!c) return;
  const saving = st === 'saving';
  c.classList.toggle('saving', saving);
  c.title = saving ? 'Salvando…' : 'Salvo neste navegador';
  c.replaceChildren(icon(saving ? 'cloud' : 'cloudOk', 18));
}

function projectMenu(anchor) {
  const nameIn = h('input', { class: 'pop-input', value: S.data.name, 'aria-label': 'Nome do projeto', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') { rename(); closePop(); } }, onchange: () => rename() });
  const rename = () => { const v = nameIn.value.trim() || 'Minha Casa'; if (v !== S.data.name) edit((d) => { d.name = v; }); };
  popover(anchor, h('div', {},
    h('label', { class: 'pop-field' }, h('span', {}, 'Nome do projeto'), nameIn),
    msep(),
    mitem('projects', 'Meus projetos', () => openHome(), { sub: 'Todos os seus projetos' }),
    mitem('newFile', 'Novo projeto', () => newBlank()),
    mitem('copy', 'Duplicar projeto', () => duplicateCurrent()),
    msep(),
    mitem('open', 'Abrir arquivo…', () => openFile(), { sub: '.casa.json' }),
    mitem('save', 'Salvar arquivo', () => saveFile(), { sub: 'Baixa um .casa.json com tudo' }),
    mitem('render', 'Mídia do projeto', () => openRender(), { sub: 'Renderizações salvas' }),
    msep(),
    mitem('plan', 'Planta baixa', () => openPlanModal(), { sub: 'Decalque de imagem ou IA' }),
    mitem('lot', 'Tamanho do terreno', () => lotDialog(), { sub: `${S.data.lot.w} × ${S.data.lot.d} m` }),
    mitem('keyboard', 'Ajuda e atalhos', () => showHelp())), { cls: 'menu-pop' });
}

function floorMenu(anchor) {
  const n = Math.max(S.data.levels.length, S.level + 1);
  const items = [];
  for (let L = n - 1; L >= 0; L--) items.push(mitem('layers', LEVEL_NAMES[L] || `${L}º andar`, () => setLevel(L), { checked: L === S.level, sub: levelSummary(L) }));
  popover(anchor, h('div', {},
    mhead('Andares'),
    ...items,
    msep(),
    n < MAX_LEVELS ? mitem('plus', 'Adicionar andar', () => setLevel(n), { sub: 'Coloque uma escada no andar de baixo' }) : h('div', { class: 'muted small mnote' }, `Máximo de ${MAX_LEVELS} andares`),
    switchRow('Ver todos os andares', W.viewAll, (v) => { W.viewAll = v; updateVisibility(); updateCutaway(true); })), { cls: 'menu-pop' });
}
function levelSummary(L) {
  const lv = S.data.levels[L];
  if (!lv) return 'vazio';
  const a = floorArea(L);
  const nw = lv.walls?.length || 0;
  return nw || a ? `${nw} paredes · ${fmtArea(a)}` : 'vazio';
}

function timeMenu(anchor) {
  const t0 = S.data.time ?? 13;
  const out = h('b', { class: 'time-out' }, fmtHour(t0));
  const rng = h('input', { type: 'range', min: 0, max: 24, step: 0.25, value: t0, 'aria-label': 'Hora do dia', oninput: (e) => { applyHour(+e.target.value); out.textContent = fmtHour(+e.target.value); } });
  const quick = [['sunrise', 'Manhã', 8], ['sun', 'Meio-dia', 12], ['sunrise', 'Tarde', 17.5], ['moon', 'Noite', 21]];
  popover(anchor, h('div', { class: 'time-pop' },
    h('div', { class: 'row between' }, h('span', { class: 'mhead' }, 'Hora do dia'), out),
    rng,
    h('div', { class: 'quick-row' }, ...quick.map(([ic, l, v]) => h('button', { class: 'chip', onclick: () => { applyHour(v); rng.value = v; out.textContent = fmtHour(v); } }, icon(ic, 15), l))),
    switchRow('Acender luzes da casa', W.lightsOn, (v) => setLightsOn(v), 'Também de dia')), { align: 'right' });
}
const fmtHour = (t) => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.round((t % 1) * 60)).padStart(2, '0')}`;
function applyHour(v) { setTime(v); S.data.time = v; refreshTop(); }

function settingsMenu(anchor) {
  const segOf = (opts, cur, fn) => h('div', { class: 'seg full' }, ...opts.map(([v, l]) => h('button', { class: cur === v ? 'on' : '', 'aria-pressed': String(cur === v), onclick: (e) => { fn(v); [...e.currentTarget.parentNode.children].forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); } }, l)));
  popover(anchor, h('div', { class: 'settings-pop' },
    mhead('Paredes no 3D'),
    segOf([['up', 'Inteiras'], ['cut', 'Recortadas'], ['down', 'Baixas']], W.wallMode, (v) => { W.wallMode = v; updateCutaway(true); }),
    mhead('Telhado'),
    segOf([['auto', 'Automático'], ['on', 'Sempre'], ['off', 'Oculto']], W.roofMode, (v) => { W.roofMode = v; updateVisibility(); }),
    mhead('Grade (encaixe)'),
    segOf(GRID_STEPS.map(([v, s]) => [v, s]), W.gridStep, (v) => { setGridStep(v); if (U.section === 'build') renderPanel(); }),
    msep(),
    switchRow('Mostrar grade', W.showGrid, (v) => { W.showGrid = v; updateVisibility(); refreshCorner(); }),
    switchRow('Medidas na planta 2D', W.showDims !== false, (v) => { W.showDims = v; }),
    switchRow('Visual realista', W.realista, (v) => setRealista(v), 'Sombras de contato (mais pesado)')), { align: 'right', cls: 'wide' });
}

function shareMenu(anchor) {
  popover(anchor, h('div', {},
    mhead('Salvar e exportar'),
    mitem('save', 'Salvar arquivo do projeto', () => saveFile(), { sub: '.casa.json — abre em outro computador' }),
    mitem('imageDown', 'Imagem da vista (PNG)', () => savePhoto(), { sub: 'Do jeito que está na tela' }),
    mitem('render', 'Renderizar em alta resolução', () => openRender(), { sub: 'HD, Full HD ou 4K' }),
    mitem('box', 'Modelo 3D (.glb)', () => exportGLB(), { sub: 'Para Blender, SketchUp e visualizadores' })), { align: 'right', cls: 'menu-pop' });
}

// ---------- Andares ----------
export function changeLevel(d) { setLevel(S.level + d); }
function setLevel(L) {
  L = clamp(L, 0, MAX_LEVELS - 1);
  if (L === S.level) return;
  S.level = L;
  getLevel(L);
  setLevelCamera(L);
  rebuildGrid();
  sync();
  refreshTop();
  refreshCorner();
  setSelection(null);
  renderProps(null);
  refreshSelbar();
  toast(LEVEL_NAMES[L]);
}

// ---------- Trilho lateral + gaveta ----------
const RAIL = [
  ['search', 'search', 'Buscar'],
  ['build', 'build', 'Construir'],
  ['interior', 'interior', 'Interior'],
  ['exterior', 'exterior', 'Exterior'],
  ['paint', 'paint', 'Pintar'],
  ['favorites', 'star', 'Favoritos'],
  ['mine', 'meus', 'Meus itens'],
  ['import', 'upload', 'Importar'],
];
const SECTION_TITLE = { search: 'Buscar', build: 'Construir', interior: 'Interior', exterior: 'Exterior', paint: 'Pintar', favorites: 'Favoritos', mine: 'Meus itens', import: 'Importar' };
function buildRail() {
  const r = $('#rail');
  r.innerHTML = '';
  r.setAttribute('aria-label', 'Catálogo');
  for (const [id, ic, label] of RAIL) {
    r.append(h('button', { class: 'rail-btn', 'data-sec': id, 'aria-label': label, title: label, onclick: () => {
      if (U.section === id && U.drawer) { U.drawer = false; refreshRail(); return; }
      setSection(id);
    } }, icon(ic, 22), h('span', {}, label)));
  }
}
function refreshRail() {
  $$('#rail .rail-btn').forEach((b) => { const on = b.dataset.sec === U.section; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on && U.drawer)); });
  $('#stage').classList.toggle('drawer-open', U.drawer);
  $('#drawer').classList.toggle('open', U.drawer);
}
function buildDrawer() {
  const d = $('#drawer');
  d.innerHTML = '';
  d.append(
    h('div', { class: 'drawer-head' },
      h('button', { class: 'icon-btn drawer-back', id: 'drawerback', 'aria-label': 'Voltar às categorias', title: 'Voltar', onclick: () => { U.cat = null; U.search = ''; renderPanel(); } }, icon('back', 18)),
      h('h2', { id: 'drawertitle' }, ''),
      h('button', { class: 'icon-btn', 'aria-label': 'Recolher painel', title: 'Recolher painel', onclick: () => { U.drawer = false; refreshRail(); } }, icon('collapse', 18))),
    h('div', { class: 'drawer-body', id: 'panel' }));
}

export function setSection(sec) {
  U.section = sec;
  U.drawer = true;
  const mode = sec === 'build' ? 'build' : sec === 'paint' ? 'paint' : 'buy';
  cancelWalkPick();
  U.mode = mode;
  document.body.dataset.mode = mode;
  if (mode === 'build') { pickBuildTool(U.buildTool === 'stairs' ? 'select' : U.buildTool); }
  else if (mode === 'paint') setTool('paint');
  else if (T.name !== 'select' && T.name !== 'place') setTool('select');
  if (sec === 'interior' && U.cat && !interiorCats().some((c) => c.id === U.cat)) U.cat = null;
  renderPanel();
  refreshRail();
  refreshTop();
}

// compatível com os atalhos 1/2/3/4 e com os outros módulos
export function setMode(m) {
  if (m === 'photo') { openPhotoModal(); return; }
  if (m === 'walk') { pickWalkStart(); return; }
  setSection(m === 'buy' ? (['interior', 'exterior', 'search', 'favorites', 'mine'].includes(U.section) ? U.section : 'interior') : m);
}

// ---------- Ferramentas de construção ----------
const BUILD_TOOLS = [
  ['select', 'select', 'Selecionar', 'Selecionar e mover', 'V'],
  ['room', 'room', 'Cômodo', 'Cômodo: paredes e piso de uma vez', 'C'],
  ['wall', 'pencil', 'Parede', 'Desenhar paredes', 'P'],
  ['floor', 'floor', 'Piso', 'Piso', 'F'],
  ['door', 'door', 'Portas', 'Portas e vãos', 'O'],
  ['window', 'window', 'Janelas', 'Janelas', 'J'],
  ['stairs', 'stairs', 'Escadas', 'Escadas', ''],
  ['roof', 'roof', 'Telhado', 'Telhado', 'T'],
  ['erase', 'erase', 'Demolir', 'Marreta: demolir', ''],
];
const ROOM_PRESETS = [
  ['Quadrado', 300, 300, 'square'],
  ['Retangular', 400, 300, 'rect'],
  ['Sala ampla', 500, 400, 'rect'],
  ['Corredor', 120, 400, 'rect'],
];

export function pickBuildTool(id) {
  U.buildTool = id;
  if (id === 'door') { if ((OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening])?.kind !== 'door') T.opts.opening = 'porta'; setTool('opening'); }
  else if (id === 'window') { if ((OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening])?.kind !== 'window') T.opts.opening = 'janela'; setTool('opening'); }
  else if (id === 'stairs') { setTool('select'); }
  else setTool(id);
  renderPanel();
}

// ---------- Conteúdo da gaveta ----------
function renderPanel() {
  const p = $('#panel');
  if (!p) return;
  const keepScroll = p.dataset.sec === U.section + (U.cat || '') ? p.scrollTop : 0;
  p.innerHTML = '';
  p.dataset.sec = U.section + (U.cat || '');
  const back = $('#drawerback');
  const title = $('#drawertitle');
  const showBack = U.section === 'interior' && (U.cat || U.search);
  if (back) back.hidden = !showBack;
  if (title) title.textContent = showBack && U.cat && !U.search ? CATS.find((c) => c.id === U.cat)?.name || '' : SECTION_TITLE[U.section];
  const s = U.section;
  if (s === 'build') renderBuild(p);
  else if (s === 'paint') renderPaint(p);
  else if (s === 'import') renderImport(p);
  else renderCatalog(p, s);
  p.scrollTop = keepScroll;
}

const dsec = (t, extra) => h('div', { class: 'dsec' }, h('span', {}, t), extra || '');
const dnote = (t) => h('p', { class: 'dnote' }, t);

function renderBuild(p) {
  p.append(h('div', { class: 'tools-grid', role: 'toolbar', 'aria-label': 'Ferramentas de construção' },
    ...BUILD_TOOLS.map(([id, ic, label, desc, k]) => h('button', {
      class: 'tooltile' + (U.buildTool === id ? ' on' : '') + (id === 'erase' ? ' danger' : ''), 'data-tool': id, title: desc + (k ? ` (${k})` : ''), 'aria-label': desc, 'aria-pressed': String(U.buildTool === id), 'aria-keyshortcuts': k || undefined,
      onclick: () => pickBuildTool(id),
    }, icon(ic, 22), h('span', {}, label)))));
  const t = U.buildTool;
  if (t === 'select' || t === 'room') {
    p.append(dsec('Cômodos prontos'), h('div', { class: 'presets' },
      ...ROOM_PRESETS.map(([n, w, d, ic]) => {
        const on = t === 'room' && T.opts.roomWCm === w && T.opts.roomDCm === d;
        return h('button', { class: 'preset' + (on ? ' on' : ''), 'aria-pressed': String(on), title: `${n}: ${w} × ${d} cm — clique no terreno para colocar`, onclick: () => { T.opts.roomWCm = w; T.opts.roomDCm = d; pickBuildTool('room'); } },
          h('span', { class: 'pv-shape', style: { aspectRatio: `${w} / ${d}` } }), h('b', {}, n), h('small', {}, `${(w / 100).toFixed(1).replace('.', ',')} × ${(d / 100).toFixed(1).replace('.', ',')} m`));
      }),
      h('button', { class: 'preset' + (t === 'room' && !(T.opts.roomWCm > 0) ? ' on' : ''), title: 'Desenhar arrastando um retângulo', onclick: () => { T.opts.roomWCm = T.opts.roomDCm = 0; pickBuildTool('room'); } },
        h('span', { class: 'pv-draw' }, icon('pencil', 20)), h('b', {}, 'Desenhar'), h('small', {}, 'arrastando'))));
  }
  if (t === 'select') {
    p.append(dnote('Clique em paredes, portas, telhados ou móveis para editar. Arraste no vazio para selecionar vários.'),
      dsec('Atalhos'),
      h('div', { class: 'stack' },
        h('button', { class: 'btn', onclick: () => setSection('interior') }, icon('interior', 16), 'Catálogo de móveis'),
        h('button', { class: 'btn', onclick: () => openPhotoModal() }, icon('photo', 16), 'Criar objeto com foto'),
        h('button', { class: 'btn', onclick: () => openPlanModal() }, icon('plan', 16), 'Planta baixa (decalque / IA)')));
  } else if (t === 'wall' || t === 'room') {
    p.append(dnote(t === 'wall' ? 'Clique e arraste no chão para desenhar. Encaixa na grade e em ângulos de 45°. Alt = livre.' : 'Arraste um retângulo para criar paredes e piso, ou escolha um cômodo pronto e clique no terreno.'));
    const styles = [['parede', 'Parede'], ['meia', 'Meia parede'], ['mureta', 'Mureta'], ['vidro', 'Vidro'], ['cerca', 'Cerca'], ['guarda', 'Guarda-corpo']];
    p.append(dsec('Tipo'), h('div', { class: 'seg wrapseg' }, ...styles.map(([v, s]) => h('button', { class: T.opts.wallStyle === v ? 'on' : '', onclick: () => { T.opts.wallStyle = v; T.opts.wallHCm = 0; renderPanel(); } }, s))));
    const changed = () => bus.emit('tool-opts');
    const defH = Math.round(defaultVisibleH(T.opts.wallStyle) * 100);
    const meas = h('div', { class: 'measures' });
    if (t === 'wall') {
      const dirs = [[0, '→'], [90, '↓'], [180, '←'], [270, '↑'], [45, '↘'], [135, '↙'], [225, '↖'], [315, '↗']];
      meas.append(cmField('Comprimento', T.opts.wallLenCm, (v) => { T.opts.wallLenCm = v; changed(); }, 'livre'));
      if (T.opts.wallLenCm > 0) meas.append(h('div', { class: 'field wide' }, h('span', {}, 'Direção (R gira)'), h('div', { class: 'seg small' }, ...dirs.map(([d, a]) => h('button', { class: T.opts.wallDir === d ? 'on' : '', title: d + '°', onclick: () => { T.opts.wallDir = d; changed(); } }, a)))));
    } else {
      meas.append(
        cmField('Largura', T.opts.roomWCm, (v) => { T.opts.roomWCm = v; changed(); }, 'livre'),
        cmField('Profundidade', T.opts.roomDCm, (v) => { T.opts.roomDCm = v; changed(); }, 'livre'));
      if (T.opts.roomWCm > 0 && T.opts.roomDCm > 0) meas.append(h('span', { class: 'pval area' }, fmtArea((T.opts.roomWCm * T.opts.roomDCm) / 10000)));
    }
    meas.append(
      cmField('Altura', T.opts.wallHCm, (v) => { T.opts.wallHCm = Math.min(v, 300); if (v > 300) toast('Altura máxima por andar: 300 cm (pé-direito). Para mais, use dois andares.', 'warn'); changed(); }, String(defH)),
      cmField('Espessura', T.opts.wallTCm, (v) => { T.opts.wallTCm = v || 15; changed(); }, '15'));
    const exact = t === 'wall' ? T.opts.wallLenCm > 0 : T.opts.roomWCm > 0 && T.opts.roomDCm > 0;
    if (exact || T.opts.wallHCm > 0) meas.append(h('button', { class: 'btn mini', onclick: () => { T.opts.wallLenCm = T.opts.roomWCm = T.opts.roomDCm = T.opts.wallHCm = 0; T.opts.wallTCm = 15; changed(); } }, 'Limpar medidas'));
    meas.append(h('span', { class: 'muted small mhint' }, exact ? 'Clique no terreno para colocar com essas medidas.' : 'Deixe em branco para desenhar arrastando.'));
    p.append(dsec('Medidas exatas'), meas, dsec('Grade'), gridSeg());
    p.append(dsec('Revestimento das paredes'), matPicker(['wall', 'any'], () => T.opts.wallSpec, (s) => { T.opts.wallSpec = s; renderPanel(); }));
    if (t === 'room') p.append(dsec('Piso do cômodo'), matPicker(['floor', 'any'], () => T.opts.roomFloor, (s) => { T.opts.roomFloor = s; renderPanel(); }));
  } else if (t === 'floor') {
    const brush = T.opts.floorMode !== 'retangulo';
    p.append(dnote(brush ? 'Segure o botão e passe o mouse para colocar piso em quadradinhos da grade. Shift+clique preenche o cômodo inteiro.' : 'Arraste para cobrir uma área. Shift+clique preenche o cômodo inteiro. Também serve para calçadas e quintal.'),
      dsec('Modo'),
      h('div', { class: 'seg full' },
        h('button', { class: brush ? 'on' : '', title: 'Pinta por onde o mouse passa (botão apertado)', onclick: () => { T.opts.floorMode = 'pincel'; renderPanel(); } }, 'Pincel'),
        h('button', { class: !brush ? 'on' : '', title: 'Arraste para cobrir um retângulo', onclick: () => { T.opts.floorMode = 'retangulo'; renderPanel(); } }, 'Retângulo')),
      h('div', { class: 'seg full' },
        h('button', { class: !T.opts.floorErase ? 'on' : '', onclick: () => { T.opts.floorErase = false; renderPanel(); } }, 'Aplicar'),
        h('button', { class: T.opts.floorErase ? 'on' : '', onclick: () => { T.opts.floorErase = true; renderPanel(); } }, 'Apagar')),
      dsec('Grade'), gridSeg(),
      dsec('Material'), matPicker(['floor', 'any'], () => T.opts.floorSpec, (s) => { T.opts.floorSpec = s; T.opts.floorErase = false; renderPanel(); }));
  } else if (t === 'door' || t === 'window') {
    const kind = t === 'door' ? 'door' : 'window';
    p.append(dnote('Passe o mouse sobre uma parede e clique. Depois clique na abertura para mudar medidas e cores.'));
    const openCard = (id, d, custom) => {
      const sz = openingSize(id);
      const del = custom ? h('span', { class: 'idel', role: 'button', tabindex: 0, title: 'Apagar', 'aria-label': 'Apagar', onclick: async (e) => {
        e.stopPropagation();
        if (!(await confirmBox(kind === 'door' ? 'Apagar esta porta? As que já estão na casa continuam.' : 'Apagar esta janela? As que já estão na casa continuam.'))) return;
        // as já colocadas viram porta/janela comum do mesmo tamanho (também evita que um id reaproveitado as troque)
        edit((dd) => {
          if (dd.opendefs) delete dd.opendefs[id];
          for (const lv of dd.levels) for (const w of lv.walls) for (const o of w.openings || []) if (o.type === id) { o.type = kind === 'door' ? 'porta' : 'janela'; o.colors = { a: o.colors?.a || '#f4f4f4', b: o.colors?.b || '#8a6340' }; }
        });
        if (T.opts.opening === id) T.opts.opening = kind === 'door' ? 'porta' : 'janela';
        renderPanel();
      } }, icon('trash', 12)) : null;
      return h('button', { class: 'item' + (T.opts.opening === id ? ' on' : ''), title: d.name, onclick: () => { T.opts.opening = id; setTool('opening'); renderPanel(); } },
        h('div', { class: 'ithumb emoji' }, icon(OPEN_ICON[id] || (d.kind === 'window' ? 'window' : 'door'), 34)), h('div', { class: 'iname' }, d.name), h('div', { class: 'isize' }, `${Math.round(sz.w * 100)} × ${Math.round(sz.h * 100)} cm`), del);
    };
    p.append(h('div', { class: 'items' }, ...Object.entries(OPENINGS).filter(([, d]) => d.kind === kind).map(([id, d]) => openCard(id, d, false))));
    const mine = Object.entries(S.data.opendefs || {}).filter(([, d]) => d.kind === kind);
    if (mine.length) p.append(dsec(kind === 'door' ? 'Minhas portas' : 'Minhas janelas'), h('div', { class: 'items' }, ...mine.map(([id, d]) => openCard(id, d, true))));
    // medidas antes de colocar (valem para o tipo escolhido)
    const cur = (OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening]);
    if (cur?.kind === kind) {
      const type = T.opts.opening;
      const custom = T.opts.openSize[type] || {};
      const setSz = (k, v) => { const o = { ...(T.opts.openSize[type] || {}) }; if (v !== null && (v > 0 || k === 'sill')) o[k] = v; else delete o[k]; T.opts.openSize[type] = o; renderPanel(); };
      const meas = h('div', { class: 'measures' },
        cmField('Largura', custom.w ? Math.round(custom.w * 100) : 0, (v) => setSz('w', v / 100), String(Math.round(cur.w * 100))),
        cmField('Altura', custom.h ? Math.round(custom.h * 100) : 0, (v) => setSz('h', v / 100), String(Math.round(cur.h * 100))));
      if (kind === 'window') meas.append(cmField('Peitoril', custom.sill !== undefined ? Math.round(custom.sill * 100) : null, (v) => setSz('sill', v === null ? null : v / 100), String(Math.round((cur.sill || 0) * 100)), true));
      if (Object.keys(custom).length) meas.append(h('button', { class: 'btn mini', onclick: () => { delete T.opts.openSize[type]; renderPanel(); } }, 'Medida padrão'));
      meas.append(h('span', { class: 'muted small mhint' }, cur.empty ? 'O vão livre pode ir até o teto. Depois de colocado, clique nele para ajustar.' : 'Vale para as próximas que você colocar.'));
      p.append(dsec('Medidas de ' + cur.name.toLowerCase()), meas);
    }
  } else if (t === 'stairs') {
    p.append(dnote('Coloque no andar de baixo: o piso de cima é aberto automaticamente. Depois troque de andar no topo.'),
      h('div', { class: 'items' }, ...ITEMS.filter((i) => i.cat === 'estrutura').map((d) => itemButton(d))));
  } else if (t === 'roof') {
    const r = T.opts.roof;
    p.append(dnote('Arraste sobre a casa no andar mais alto, ou use o telhado automático.'),
      h('button', { class: 'btn primary wide', onclick: () => { if (autoRoof()) { W.roofMode = 'on'; updateVisibility(); toast('Telhado criado! Em Ajustes você mostra ou oculta o telhado.', 'ok'); } else toast('Não há paredes para cobrir.', 'warn'); } }, icon('sparkles', 16), 'Telhado automático'),
      dsec('Formato'),
      h('div', { class: 'seg wrapseg' }, ...Object.entries(ROOF_STYLES).map(([v, s]) => h('button', { class: r.style === v ? 'on' : '', onclick: () => { r.style = v; renderPanel(); } }, s))),
      h('label', { class: 'field wide' }, h('span', {}, `Inclinação ${r.pitch}°`), h('input', { type: 'range', min: 10, max: 55, value: r.pitch, oninput: (e) => { r.pitch = +e.target.value; e.target.previousSibling.textContent = `Inclinação ${r.pitch}°`; } })),
      h('label', { class: 'field wide' }, h('span', {}, `Beiral ${Math.round(r.o * 100)} cm`), h('input', { type: 'range', min: 0, max: 1.2, step: 0.05, value: r.o, oninput: (e) => { r.o = +e.target.value; e.target.previousSibling.textContent = `Beiral ${Math.round(r.o * 100)} cm`; } })),
      dsec('Material'), matPicker(['roof'], () => r.mat, (s) => { r.mat = s; renderPanel(); }));
  } else if (t === 'erase') {
    p.append(dnote('Clique em algo para demolir, ou arraste um retângulo para limpar uma área inteira do andar atual.'));
  }
}

// cartão de item do catálogo: clique = modo colocar; arrastar até a planta = solta no lugar
function itemButton(d) {
  const img = h('img', { alt: '', draggable: 'false' });
  thumbFor(d.id, img);
  const del = d.custom ? h('span', { class: 'idel', role: 'button', tabindex: 0, title: 'Excluir do catálogo', 'aria-label': 'Excluir do catálogo', onclick: async (e) => {
    e.stopPropagation();
    const id = d.id.slice(2);
    const used = S.data.objects.filter((o) => o.type === d.id).length;
    if (!(await confirmBox(`Excluir "${d.name}" do catálogo${used ? ` e ${used} cópia(s) na casa` : ''}?`))) return;
    edit((dd) => { delete dd.custom[id]; dd.objects = dd.objects.filter((o) => o.type !== d.id); });
    renderPanel();
  } }, icon('close', 12)) : null;
  const fav = isFav(d.id);
  const star = h('span', { class: 'ifav' + (fav ? ' on' : ''), role: 'button', tabindex: 0, title: fav ? 'Tirar dos favoritos' : 'Adicionar aos favoritos', 'aria-label': fav ? 'Tirar dos favoritos' : 'Adicionar aos favoritos', 'aria-pressed': String(fav),
    onpointerdown: (e) => e.stopPropagation(),
    onclick: (e) => { e.stopPropagation(); toggleFav(d.id); renderPanel(); } }, icon('star', 14));
  const b = h('button', { class: 'item', title: `${d.name} — clique ou arraste para a planta`,
    onclick: (e) => { if (e.detail === 0) setTool('place', { type: d.id }); }, // teclado (Enter/Espaço)
    onpointerdown: (e) => dragPlace(e, d.id),
  }, h('div', { class: 'ithumb' }, img), h('div', { class: 'iname' }, d.name), h('div', { class: 'isize' }, `${Math.round(d.w * 100)} × ${Math.round(d.d * 100)} × ${Math.round(d.h * 100)}`), star, del);
  return b;
}

function dragPlace(e, type) {
  if (e.button !== 0) return;
  const card = e.currentTarget;
  const x0 = e.clientX, y0 = e.clientY;
  let dragging = false;
  try { card.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
  const overCanvas = (ev) => document.elementFromPoint(ev.clientX, ev.clientY) === W.canvas;
  const move = (ev) => {
    if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 6) {
      dragging = true;
      setTool('place', { type });
      document.body.classList.add('dragging-item');
    }
    if (dragging && T.name === 'place') {
      if (overCanvas(ev)) T.current.move(ev);
      else if (T.current.ghost) T.current.ghost.visible = false;
    }
  };
  const done = (ev, cancel) => {
    card.removeEventListener('pointermove', move);
    card.removeEventListener('pointerup', up);
    card.removeEventListener('pointercancel', cc);
    document.body.classList.remove('dragging-item');
    if (cancel) return;
    if (!dragging) { setTool('place', { type }); return; } // clique: segue o mouse até clicar na planta
    if (T.name === 'place' && overCanvas(ev)) { T.current.move(ev); T.current.down(ev); if (T.name === 'place') setTool('select'); }
    else setTool('select');
  };
  const up = (ev) => done(ev, false);
  const cc = (ev) => done(ev, true);
  card.addEventListener('pointermove', move);
  card.addEventListener('pointerup', up);
  card.addEventListener('pointercancel', cc);
}

const interiorCats = () => CATS.filter((c) => !['externo', 'estrutura', 'meus'].includes(c.id));
function renderCatalog(p, s) {
  const customs = Object.values(S.data.custom).map((c) => objectDef('c:' + c.id)).filter(Boolean);
  const all = [...ITEMS.filter((i) => i.cat !== 'estrutura'), ...customs];
  const search = h('input', { class: 'search', placeholder: s === 'search' ? 'Buscar por nome: sofá, mesa, luminária…' : 'Buscar no catálogo…', type: 'search', 'aria-label': 'Buscar no catálogo', value: U.search,
    onkeydown: (e) => e.stopPropagation(),
    oninput: (e) => { U.search = e.target.value; clearTimeout(U.st); U.st = setTimeout(() => { renderPanel(); const el = $('#panel .search'); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, 200); } });
  if (s !== 'favorites' && s !== 'mine') p.append(search);
  const grid = (list, empty) => (list.length ? h('div', { class: 'items' }, ...list.map(itemButton)) : dnote(empty));
  if (U.search && s !== 'favorites' && s !== 'mine') {
    const q = U.search.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const list = all.filter((d) => d.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(q));
    p.append(dsec(`${list.length} resultado${list.length === 1 ? '' : 's'}`), grid(list, 'Nada encontrado. Tente outra palavra.'));
    return;
  }
  if (s === 'search') {
    p.append(dnote('Digite para buscar entre todos os itens, ou escolha uma categoria:'), catTiles([...interiorCats(), CATS.find((c) => c.id === 'externo')], (id) => { U.cat = id === 'externo' ? null : id; setSection(id === 'externo' ? 'exterior' : 'interior'); }));
  } else if (s === 'interior') {
    if (!U.cat) p.append(catTiles(interiorCats(), (id) => { U.cat = id; renderPanel(); }));
    else p.append(grid(ITEMS.filter((i) => i.cat === U.cat), 'Categoria vazia.'));
  } else if (s === 'exterior') {
    p.append(grid(ITEMS.filter((i) => i.cat === 'externo'), 'Sem itens externos.'));
  } else if (s === 'favorites') {
    const f = favs();
    const list = all.filter((d) => f.has(d.id));
    p.append(list.length ? grid(list, '') : h('div', { class: 'empty' }, icon('star', 34), h('b', {}, 'Nenhum favorito ainda'), h('span', {}, 'Toque na estrela de um item do catálogo, ou em Favorito na barra do item selecionado.')));
  } else if (s === 'mine') {
    const items = h('div', { class: 'items' }, h('button', { class: 'item add', onclick: () => openPhotoModal() }, h('div', { class: 'ithumb emoji' }, icon('photo', 34)), h('div', { class: 'iname' }, 'Criar com foto'), h('div', { class: 'isize' }, 'novo objeto')), ...customs.map(itemButton));
    p.append(dnote('Objetos criados a partir das suas fotos (recorte, relevo, quadro, tapete ou modelo da IA).'), items);
  }
}
function catTiles(cats, onPick) {
  const count = (id) => ITEMS.filter((i) => i.cat === id).length;
  return h('div', { class: 'cat-tiles' }, ...cats.filter(Boolean).map((c) => h('button', { class: 'cat-tile', onclick: () => onPick(c.id) },
    h('span', { class: 'ct-ic' }, icon(c.id, 24)), h('b', {}, c.name), h('small', {}, `${count(c.id)} itens`))));
}

function renderImport(p) {
  const card = (ic, t, d, fn) => h('button', { class: 'imp-card', onclick: fn }, h('span', { class: 'ct-ic' }, icon(ic, 22)), h('span', { class: 'mtx' }, h('b', {}, t), h('small', {}, d)));
  p.append(dnote('Traga suas imagens e arquivos para dentro do projeto.'),
    h('div', { class: 'stack' },
      card('photo', 'Objeto a partir de foto', 'Recorte 3D, relevo, quadro, tapete, móvel com o tecido da foto ou modelo da IA', () => openPhotoModal()),
      card('plan', 'Planta baixa', 'Use uma imagem como decalque sob a grade ou deixe a IA construir as paredes', () => openPlanModal()),
      card('paint', 'Textura de foto', 'Piso, parede ou telhado com a sua foto', () => openPhotoModal()),
      card('open', 'Abrir projeto', 'Arquivo .casa.json salvo antes', () => openFile())),
    dnote('Dica: você também pode arrastar uma imagem para a janela ou colar com Ctrl+V.'));
}

function renderPaint(p) {
  const s = T.opts.paint;
  p.append(dnote('Clique numa parede, piso, objeto, porta ou telhado. Shift = cômodo inteiro · Alt+clique = conta-gotas.'),
    h('div', { class: 'cur-paint' }, h('div', { class: 'cur-swatch', style: swatchStyle(s) }), h('div', {}, h('b', {}, texInfo(s.t).name), h('div', { class: 'muted small' }, s.c.toUpperCase()))),
    matPicker(['wall', 'floor', 'any', 'roof'], () => T.opts.paint, (v) => { T.opts.paint = v; renderPanel(); }));
}

function swatchStyle(spec) {
  const th = spec.t && spec.t !== 'liso' ? texThumb(spec.t) : '';
  return { backgroundColor: spec.c, backgroundImage: th ? `url(${th})` : 'none', backgroundBlendMode: 'multiply', backgroundSize: 'cover' };
}

// Seletor de material: texturas + paleta de cores + cor livre
function matPicker(kinds, get, set) {
  const spec = get();
  const wrap = h('div', { class: 'matpicker' });
  const texs = Object.entries(TEX).filter(([, d]) => kinds.includes(d.kind) || d.kind === 'any');
  const customs = Object.entries(S.data.textures).filter(([, d]) => kinds.includes(d.kind) || kinds.includes('any') || d.kind === 'any');
  const tx = h('div', { class: 'texs' });
  for (const [id, d] of [...texs, ...customs]) {
    const sp = { t: id, c: id === spec.t ? spec.c : d.color || '#ffffff' };
    tx.append(h('button', { class: 'tex' + (spec.t === id ? ' on' : ''), title: d.name, 'aria-pressed': String(spec.t === id), onclick: () => set({ t: id, c: id === spec.t ? spec.c : d.color || '#ffffff' }) },
      h('span', { class: 'tsw', style: swatchStyle(sp) }), h('small', {}, d.name)));
  }
  tx.append(h('button', { class: 'tex add', title: 'Criar textura a partir de foto', onclick: () => openPhotoModal() }, h('span', { class: 'tsw emoji' }, icon('photo', 20)), h('small', {}, 'De foto')));
  const pal = h('div', { class: 'palette' }, ...PALETTE.map((c) => h('button', { class: 'pc' + (spec.c?.toLowerCase() === c ? ' on' : ''), style: { background: c }, title: c, 'aria-label': 'Cor ' + c, onclick: () => set({ ...spec, c }) })),
    h('label', { class: 'pc custom', title: 'Outra cor', 'aria-label': 'Escolher outra cor' }, icon('plus', 14), h('input', { type: 'color', value: spec.c || '#ffffff', onchange: (e) => { pushRecent(e.target.value); set({ ...spec, c: e.target.value }); } })));
  wrap.append(tx, h('div', { class: 'msub' }, 'Cor (tinge a textura)'), pal, h('div', { class: 'row wrap' }, hexField(spec.c, (c) => set({ ...spec, c })), recentRow((c) => set({ ...spec, c }), spec.c)));
  return wrap;
}

// ---------- Cor por HEX + cores recentes ----------
const RECENT_KEY = 'casasim.recentes';
function recentColors() { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; } }
function pushRecent(c) {
  const list = [c, ...recentColors().filter((x) => x !== c)].slice(0, 12);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* sem armazenamento */ }
}
export function normHex(v) {
  let x = String(v || '').trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(x)) x = x.split('').map((ch) => ch + ch).join('');
  return /^[0-9a-f]{6}$/.test(x) ? '#' + x : null;
}
// campo de texto para digitar o código HEX (ex.: #A8C5DA ou a8c5da)
function hexField(value, onPick) {
  const sw = h('span', { class: 'hex-sw', style: { background: value || '#ffffff' } });
  const inp = h('input', { class: 'hex-in', type: 'text', value: (value || '#ffffff').toUpperCase(), maxlength: 7, spellcheck: 'false', 'aria-label': 'Código HEX da cor', placeholder: '#RRGGBB' });
  const apply = () => {
    const c = normHex(inp.value);
    if (!c) { inp.classList.add('bad'); toast('Código HEX inválido. Use 6 dígitos, ex.: #A8C5DA', 'warn'); return; }
    inp.classList.remove('bad');
    pushRecent(c);
    onPick(c);
  };
  inp.addEventListener('input', () => { const c = normHex(inp.value); inp.classList.toggle('bad', !c && inp.value.length > 0); if (c) sw.style.background = c; });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } e.stopPropagation(); });
  const btn = h('button', { class: 'btn mini', title: 'Aplicar cor', onclick: apply }, 'Aplicar');
  return h('div', { class: 'hexrow' }, sw, h('span', { class: 'hex-hash' }, 'HEX'), inp, btn);
}
function recentRow(onPick, cur) {
  const rec = recentColors();
  if (!rec.length) return null;
  return h('div', { class: 'palette recent' }, h('span', { class: 'muted small' }, 'Recentes:'),
    ...rec.map((c) => h('button', { class: 'pc' + (cur?.toLowerCase() === c ? ' on' : ''), style: { background: c }, title: c.toUpperCase(), 'aria-label': 'Cor recente ' + c.toUpperCase(), onclick: () => onPick(c) })));
}

// ---------- Campo de medida (cm) com − / + e controle deslizante ----------
function measure(label, valM, minM, maxM, onSet, opts = {}) {
  const cm = (v) => Math.round(v * 100);
  const stepCm = opts.unit === 'graus' ? 15 : 1;
  const num = h('input', { type: 'number', class: 'cm-in', min: cm(minM), max: cm(maxM), step: opts.step || 1, value: cm(valM), 'aria-label': label + (opts.unit === 'graus' ? ' em graus' : ' em centímetros') });
  const rng = h('input', { type: 'range', min: minM, max: maxM, step: 0.01, value: valM, 'aria-label': label });
  const set = (vM) => { const v = clamp(vM, minM, maxM); num.value = cm(v); rng.value = v; onSet(v); };
  num.addEventListener('change', () => { const v = parseFloat(String(num.value).replace(',', '.')); if (Number.isFinite(v)) set(v / 100); });
  num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); e.stopPropagation(); });
  rng.addEventListener('input', () => { num.value = cm(+rng.value); });
  rng.addEventListener('change', () => set(+rng.value));
  const stepBtn = (sgn) => h('button', { class: 'step-btn', type: 'button', 'aria-label': (sgn < 0 ? 'Diminuir ' : 'Aumentar ') + label, title: sgn < 0 ? 'Diminuir' : 'Aumentar', onclick: () => { const cur = parseFloat(num.value) || 0; set((cur + sgn * stepCm) / 100); } }, icon(sgn < 0 ? 'minus' : 'plus', 14));
  return h('div', { class: 'measure' },
    h('div', { class: 'row between' }, h('span', { class: 'plabel' }, label), h('span', { class: 'cm-wrap' }, stepBtn(-1), num, stepBtn(1), h('span', { class: 'muted small unit' }, opts.unit === 'graus' ? '°' : 'cm'))),
    opts.noSlider ? null : rng);
}
// campo numérico simples da gaveta (cm); 0/vazio = automático
// allowZero: 0 é um valor válido e o campo vazio devolve null (automático)
function cmField(label, valCm, onSet, placeholder, allowZero = false) {
  const shown = allowZero ? (valCm === null || valCm === undefined ? '' : valCm) : valCm > 0 ? valCm : '';
  const inp = h('input', { type: 'number', min: 0, step: 1, value: shown, placeholder: placeholder || '', 'aria-label': label + ' em centímetros' });
  inp.addEventListener('change', () => {
    const v = parseFloat(String(inp.value).replace(',', '.'));
    if (allowZero) onSet(Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
    else onSet(Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); e.stopPropagation(); });
  return h('label', { class: 'field cmf' }, h('span', {}, label + ' (cm)'), inp);
}

function colorRow(label, value, onPick) {
  const inp = h('input', { type: 'color', value: value || '#ffffff', 'aria-label': label, onchange: (e) => { pushRecent(e.target.value); onPick(e.target.value); } });
  const quick = h('div', { class: 'quick' }, ...PALETTE.filter((_, i) => i % 3 === 0).map((c) => h('button', { class: 'pc mini', style: { background: c }, title: c.toUpperCase(), 'aria-label': 'Cor ' + c.toUpperCase(), onclick: () => onPick(c) })));
  return h('div', { class: 'prop-color' }, h('div', { class: 'row' }, h('span', { class: 'plabel' }, label), inp), quick, hexField(value, onPick), recentRow(onPick, value));
}

// Tamanho do quadrado da grade (encaixe de paredes, cômodos e pisos). Alt continua livre (5 cm).
const GRID_STEPS = [[1, '1 m'], [0.5, '50 cm'], [0.25, '25 cm'], [0.1, '10 cm']];
function gridSeg() {
  return h('div', { class: 'seg full', role: 'group', 'aria-label': 'Tamanho da grade' }, ...GRID_STEPS.map(([v, s]) => h('button', {
    class: W.gridStep === v ? 'on' : '', 'aria-pressed': W.gridStep === v ? 'true' : 'false', title: `Encaixar a cada ${s}`,
    onclick: () => { setGridStep(v); renderPanel(); },
  }, s)));
}

// Faixa de materiais (texturas predefinidas) de uma peça do objeto: o.mats[slot]
const MAT_IDS = () => [...Object.keys(TEX).filter((id) => id !== 'liso' && (TEX[id].kind === 'any' || TEX[id].kind === 'fabric')), 'assoalho', 'taco', 'espinha', 'espinhaclara', 'vinilico'].filter((id, i, a) => TEX[id] && a.indexOf(id) === i);
function matStrip(label, cur, onPick) {
  const btn = (id, title, content) => h('button', { type: 'button', class: 'matsw' + (cur === id ? ' on' : ''), title, 'aria-label': `${label}: ${title}`, 'aria-pressed': cur === id ? 'true' : 'false', style: id ? { background: TEX[id].color } : {}, onclick: () => onPick(id) }, content);
  return h('div', { class: 'mat-strip', role: 'group', 'aria-label': `Material · ${label}` },
    btn(null, 'Liso', h('span', { class: 'matsw-none' })),
    ...MAT_IDS().map((id) => btn(id, TEX[id].name, h('img', { src: texThumb(id), alt: '', draggable: 'false' }))));
}

function slider(label, val, min, max, step, fmt, onChange) {
  const span = h('span', { class: 'pval' }, fmt(val));
  const inp = h('input', { type: 'range', min, max, step, value: val, 'aria-label': label, oninput: (e) => { span.textContent = fmt(+e.target.value); onChange(+e.target.value, false); }, onchange: (e) => onChange(+e.target.value, true) });
  return h('div', { class: 'prop-slider' }, h('div', { class: 'row between' }, h('span', { class: 'plabel' }, label), span), inp);
}

// ---------- Inspetor (direita): abas Estilo / Tamanho ----------
function tabs(list, cur, onPick) {
  return h('div', { class: 'ptabs', role: 'tablist' }, ...list.map(([id, label]) => h('button', { role: 'tab', class: cur === id ? 'on' : '', 'aria-selected': String(cur === id), onclick: () => onPick(id) }, label)));
}

export function renderProps(sel) {
  const p = $('#props');
  const scroll = p.scrollTop;
  p.innerHTML = '';
  if (!sel) { p.classList.remove('open'); document.body.classList.remove('props-open'); return; }
  p.classList.add('open');
  document.body.classList.add('props-open');
  const head = (title, ic, sub) => h('div', { class: 'props-head' }, h('span', { class: 'ph-ic' }, icon(ic, 18)), h('div', { class: 'ph-t' }, h('b', {}, title), sub ? h('small', {}, sub) : ''), h('button', { class: 'icon-btn', title: 'Fechar (Esc)', 'aria-label': 'Fechar painel', onclick: () => { setSelection(null); renderProps(null); refreshSelbar(); } }, icon('close', 18)));
  const body = h('div', { class: 'props-body' });
  const tab = (list) => { if (!list.some(([id]) => id === U.propsTab)) U.propsTab = list[0][0]; return tabs(list, U.propsTab, (id) => { U.propsTab = id; renderProps(sel); }); };
  if (sel.kind === 'group') {
    const objs = sel.ids.map((id) => findObj(id)).filter(Boolean);
    if (!objs.length) return renderProps(null);
    p.append(head(`${objs.length} itens selecionados`, 'select', 'Movem-se como uma coisa só'), body);
    body.append(h('div', { class: 'muted small' }, 'Arraste qualquer um deles para mover o grupo inteiro. Setas movem 5 cm (Shift 25 cm). Shift + clique põe ou tira um item.'));
    const names = {};
    for (const o of objs) { const n = objectDef(o)?.name || o.type; names[n] = (names[n] || 0) + 1; }
    body.append(h('ul', { class: 'group-list' }, ...Object.entries(names).map(([n, c]) => h('li', {}, c > 1 ? `${c} × ${n}` : n))));
    p.scrollTop = scroll;
    return;
  }
  if (sel.kind === 'object') {
    const o = findObj(sel.id);
    if (!o) return renderProps(null);
    const def = objectDef(o);
    if (!def) return;
    const colors = { ...def.colors, ...(o.colors || {}) };
    const upd = (fn, hist = true) => (hist ? edit : (f) => { f(S.data); sync(); })((d) => fn(d.objects.find((x) => x.id === o.id)));
    const s0 = o.s || [1, 1, 1];
    p.append(head(def.name, 'interior', def.span ? '' : `${Math.round(def.w * s0[0] * 100)} × ${Math.round(def.d * s0[2] * 100)} × ${Math.round(def.h * s0[1] * 100)} cm`), tab([['style', 'Estilo'], ['size', 'Tamanho']]), body);
    if (U.propsTab === 'style') {
      for (const tg of def.toggles || []) body.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!o[tg.key], onchange: (e) => upd((x) => { if (e.target.checked) x[tg.key] = true; else delete x[tg.key]; }) }), tg.label));
      (def.slots || []).slice(0, 3).forEach((s, i) => {
        const k = 'abc'[i];
        body.append(h('div', { class: 'psub' }, s));
        const curMat = o.mats?.[k] ?? def.mats?.[k] ?? null;
        if (!o.type.startsWith('c:')) body.append(matStrip(s, curMat === 'liso' ? null : curMat, (id) => {
          upd((x) => {
            if (id) { x.mats = { ...(x.mats || {}), [k]: id }; x.colors = { ...(x.colors || {}), [k]: TEX[id].color }; }
            else if (def.mats?.[k]) x.mats = { ...(x.mats || {}), [k]: 'liso' }; // tira o material padrão do item
            else if (x.mats) { delete x.mats[k]; if (!Object.keys(x.mats).length) delete x.mats; }
          });
          renderProps(sel);
        }));
        body.append(colorRow('Cor', colors[k], (c) => { upd((x) => { x.colors = { ...(x.colors || {}), [k]: c }; }); renderProps(sel); }));
      });
      if (!def.slots?.length) body.append(colorRow('Cor', colors.a, (c) => { upd((x) => { x.colors = { ...(x.colors || {}), a: c }; }); renderProps(sel); }));
      if (!o.type.startsWith('c:')) {
        const fileIn = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: async () => {
          const f = fileIn.files[0]; if (!f) return;
          const url = await readFileAsDataURL(f);
          const { loadImage } = await import('./util.js');
          const img = await loadImage(url);
          const { toCanvas, centerSquare } = await import('./imaging.js');
          const sq = centerSquare(toCanvas(img, 1024), 0.6);
          const asset = addAsset(sq.toDataURL('image/jpeg', 0.85));
          upd((x) => { x.tex = { a: asset }; x.colors = { ...(x.colors || {}), a: '#ffffff' }; });
          renderProps(sel);
        } });
        body.append(h('div', { class: 'psub' }, 'Tecido / acabamento de foto'), h('div', { class: 'row wrap' }, fileIn,
          h('button', { class: 'btn', title: 'Usa uma foto como tecido/acabamento principal deste móvel', onclick: () => fileIn.click() }, icon('photo', 16), 'Escolher foto'),
          o.tex ? h('button', { class: 'btn', onclick: () => upd((x) => { delete x.tex; }) }, 'Remover') : null));
      }
    } else if (def.span) {
      if (o.free) {
        body.append(h('div', { class: 'muted small' }, 'Não há duas paredes na direção da rede, então ela está num suporte de madeira. Arraste para perto de duas paredes paralelas (1,6 a 6 m entre elas) ou gire com R.'));
        body.append(measure('Comprimento do suporte', o.len || 3, 2.4, 4.5, (v) => upd((x) => { x.len = v; })));
      } else {
        body.append(h('div', { class: 'row between' }, h('span', { class: 'plabel' }, 'Distância entre as paredes'), h('b', {}, `${Math.round((o.len || 3) * 100)} cm`)));
        body.append(h('div', { class: 'muted small' }, 'A rede se ajusta sozinha às paredes. Arraste para mudar de lugar; R troca para as outras duas paredes.'));
      }
      body.append(measure('Altura dos ganchos', o.hy || 1.75, 1.2, 2.6, (v) => upd((x) => { x.hy = v; })));
      body.append(measure('Largura do pano', o.wd || 0.95, 0.4, 1.6, (v) => upd((x) => { x.wd = v; })));
    } else {
      const s = o.s || [1, 1, 1];
      const dims = [def.w, def.h, def.d];
      const setDim = (i, v) => upd((x) => {
        const ns = [...(x.s || [1, 1, 1])];
        const k = Math.max(0.02, v / dims[i]);
        if (U.lockProp) { const f = k / ns[i]; for (let j = 0; j < 3; j++) ns[j] = Math.max(0.02, ns[j] * f); } else ns[i] = k;
        x.s = ns;
      });
      body.append(h('div', { class: 'row between' }, h('span', { class: 'psub' }, 'Medidas reais'),
        h('label', { class: 'chk small' }, h('input', { type: 'checkbox', checked: !!U.lockProp, onchange: (e) => { U.lockProp = e.target.checked; } }), 'Manter proporção')));
      body.append(measure('Largura', dims[0] * s[0], 0.02, 12, (v) => { setDim(0, v); renderProps(sel); }));
      body.append(measure('Profundidade', dims[2] * s[2], 0.02, 12, (v) => { setDim(2, v); renderProps(sel); }));
      body.append(measure('Altura', dims[1] * s[1], 0.02, 6, (v) => { setDim(1, v); renderProps(sel); }));
      if (def.stairs === 'reta') {
        // degraus automáticos: o número vem da altura, o piso vem da profundidade
        const H = dims[1] * s[1], D = dims[2] * s[2];
        const pl = stairPlan(H, D);
        body.append(h('div', { class: 'stair-info ' + pl.status },
          h('b', {}, `${pl.n} degraus`),
          h('span', {}, ` · espelho ${(pl.rise * 100).toFixed(1).replace('.', ',')} cm · piso ${(pl.run * 100).toFixed(1).replace('.', ',')} cm`),
          h('div', { class: 'small' }, (pl.status === 'ok' ? 'Confortável.' : 'Atenção: ') + (pl.status === 'ok' ? '' : pl.msg)),
          h('button', { class: 'btn mini', title: 'Ajusta a profundidade para um piso de ~28 cm', onclick: () => { upd((x) => { const ns = [...(x.s || [1, 1, 1])]; ns[2] = Math.max(0.02, stairIdealDepth(H) / dims[2]); x.s = ns; }); renderProps(sel); } }, 'Profundidade ideal')));
      }
      body.append(h('div', { class: 'psub' }, 'Posição'));
      body.append(measure('Acima do piso', o.y || 0, 0, LEVEL_H - 0.05, (v) => upd((x) => { x.y = v; })));
      // passa pelo rotateObject para respeitar a regra de não atravessar paredes
      body.append(measure('Ângulo', (((deg(o.rot || 0) % 360) + 360) % 360) / 100, 0, 3.59, (v) => { rotateObject(o.id, rad(Math.round(v * 100)) - (o.rot || 0)); renderProps(sel); }, { unit: 'graus', noSlider: true }));
      body.append(h('div', { class: 'row wrap' }, h('button', { class: 'btn mini', onclick: () => { upd((x) => { delete x.s; }); renderProps(sel); } }, 'Tamanho original')));
      if (S.data.levels.length > 1 || S.level > 0) body.append(h('div', { class: 'psub' }, 'Andar'), h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: () => upd((x) => { x.level = Math.max(0, x.level - 1); }) }, icon('down', 16), 'Andar de baixo'),
        h('button', { class: 'btn', onclick: () => { upd((x) => { x.level = Math.min(MAX_LEVELS - 1, x.level + 1); getLevel(x.level); }); } }, icon('up', 16), 'Andar de cima')));
    }
  } else if (sel.kind === 'wall') {
    const f = findWall(sel.id);
    if (!f) return renderProps(null);
    const w = f.wall;
    const upd = (fn) => edit((d) => fn(d.levels[f.level].walls.find((x) => x.id === w.id)));
    p.append(head('Parede', 'wall', fmtM(wallLen(w))), tab([['style', 'Estilo'], ['size', 'Tamanho']]), body);
    if (U.propsTab === 'style') {
      // como nos programas de projeto: escolha o lado (dentro/fora) e o material
      const side = U.wallSide === 'b' ? 'b' : 'a';
      body.append(h('div', { class: 'seg full' },
        h('button', { class: side === 'a' ? 'on' : '', onclick: () => { U.wallSide = 'a'; renderProps(sel); } }, 'Lado A'),
        h('button', { class: side === 'b' ? 'on' : '', onclick: () => { U.wallSide = 'b'; renderProps(sel); } }, 'Lado B')));
      body.append(h('div', { class: 'muted small' }, 'Cada lado da parede tem seu acabamento. No modo Pintar, Shift pinta o cômodo inteiro.'));
      body.append(matPicker(['wall', 'any'], () => ({ t: w[side]?.t || 'liso', c: w[side]?.c || '#f4efe6' }), (spec) => { upd((x) => { x[side] = { ...spec }; }); renderProps(sel); }));
    } else {
      const styles = [['parede', 'Parede'], ['vidro', 'Vidro'], ['cerca', 'Cerca'], ['guarda', 'Guarda-corpo']];
      body.append(h('div', { class: 'seg wrapseg' }, ...styles.map(([v, s]) => h('button', { class: (w.style || 'parede') === v ? 'on' : '', onclick: () => { upd((x) => { x.style = v; if (v === 'cerca') x.h = 1.1; else if (v === 'guarda') x.h = 1.0; else if (x.h < 2 && v === 'vidro') x.h = WALL_H + BASE; }); renderProps(sel); } }, s))));
      body.append(measure('Comprimento', wallLen(w), 0.1, 40, (v) => upd((x) => {
        const L0 = wallLen(x) || 1, ux = (x.x2 - x.x1) / L0, uz = (x.z2 - x.z1) / L0;
        x.x2 = x.x1 + ux * v; x.z2 = x.z1 + uz * v;
        x.openings = (x.openings || []).filter((o) => o.t + o.w / 2 <= v - 0.02);
      })));
      const st0 = w.style || 'parede';
      body.append(measure('Altura', wallVisibleH(w), 0.2, st0 === 'guarda' || st0 === 'cerca' ? 2.5 : LEVEL_H, (v) => upd((x) => { x.h = heightToWallH(x.style || 'parede', v); })));
      body.append(measure('Espessura', w.t || 0.15, 0.03, 0.6, (v) => upd((x) => { x.t = v; })));
      body.append(h('div', { class: 'muted small' }, 'O comprimento muda a partir da ponta inicial da parede. Portas e janelas que não couberem são removidas.'));
    }
  } else if (sel.kind === 'opening') {
    const f = findWall(sel.id);
    const o = f?.wall.openings.find((x) => x.id === sel.oid);
    if (!o) return renderProps(null);
    const def = openingDef(o.type);
    const len = wallLen(f.wall);
    const upd = (fn) => edit((d) => fn(d.levels[f.level].walls.find((x) => x.id === f.wall.id).openings.find((x) => x.id === o.id)));
    const maxH = (f.wall.h || LEVEL_H + BASE) - BASE;
    p.append(head(def.name, def.kind === 'window' ? 'window' : 'door', `${Math.round(o.w * 100)} × ${Math.round(o.h * 100)} cm`), tab([['style', 'Estilo'], ['size', 'Tamanho']]), body);
    if (U.propsTab === 'size') {
      body.append(measure('Largura', o.w, 0.3, Math.max(0.3, len - 0.1), (v) => upd((x) => { x.w = v; x.t = clamp(x.t, v / 2 + 0.05, len - v / 2 - 0.05); })));
      body.append(measure('Altura', o.h, 0.2, maxH - (o.sill || 0), (v) => upd((x) => { x.h = v; })));
      if (def.kind === 'window') body.append(measure('Peitoril (do piso)', o.sill || 0, 0, Math.max(0, maxH - o.h), (v) => upd((x) => { x.sill = v; })));
      body.append(measure('Distância do início da parede', o.t - o.w / 2, 0.05, Math.max(0.05, len - o.w - 0.05), (v) => upd((x) => { x.t = v + x.w / 2; })));
      body.append(h('div', { class: 'muted small' }, 'Arraste a abertura com o mouse para deslizar pela parede.'));
    } else {
      if (def.parts?.length) {
        for (const [k, label] of [['a', 'Cor 1'], ['b', 'Cor 2'], ['c', 'Cor 3']]) body.append(colorRow(label, o.colors?.[k] || def.colors?.[k], (c) => { upd((x) => { x.colors = { ...x.colors, [k]: c }; }); renderProps(sel); }));
      } else body.append(colorRow('Batente/caixilho', o.colors?.a, (c) => { upd((x) => { x.colors = { ...x.colors, a: c }; }); renderProps(sel); }));
      if (!def.parts?.length && def.kind === 'door' && !def.empty) body.append(colorRow('Folha da porta', o.colors?.b, (c) => { upd((x) => { x.colors = { ...x.colors, b: c }; }); renderProps(sel); }));
      for (const tg of def.toggles || []) body.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!o[tg.key], onchange: (e) => { upd((x) => { if (e.target.checked) x[tg.key] = true; else delete x[tg.key]; }); renderProps(sel); } }), tg.label));
    }
  } else if (sel.kind === 'roof') {
    const r = findRoof(sel.id);
    if (!r) return renderProps(null);
    const upd = (fn) => edit((d) => fn(d.roofs.find((x) => x.id === r.id)));
    p.append(head('Telhado', 'roof', ROOF_STYLES[r.style] || ''), tab([['style', 'Estilo'], ['size', 'Forma']]), body);
    if (U.propsTab === 'size') {
      body.append(h('div', { class: 'seg wrapseg' }, ...Object.entries(ROOF_STYLES).map(([v, s]) => h('button', { class: r.style === v ? 'on' : '', onclick: () => { upd((x) => { x.style = v; }); renderProps(sel); } }, s))));
      body.append(slider('Inclinação', r.pitch ?? 30, 5, 60, 1, (v) => v + '°', (v, done) => done && upd((x) => { x.pitch = v; })));
      body.append(slider('Beiral', r.o ?? 0.4, 0, 1.5, 0.05, (v) => Math.round(v * 100) + ' cm', (v, done) => done && upd((x) => { x.o = v; })));
      if (r.style !== 'hip' && r.style !== 'flat') body.append(h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: () => upd((x) => { x.dir = x.dir === 'z' ? 'x' : 'z'; }) }, icon('rotR', 16), 'Girar cumeeira'),
        r.style === 'shed' ? h('button', { class: 'btn', onclick: () => upd((x) => { x.flip = !x.flip; }) }, icon('flip', 16), 'Inverter caimento') : null));
    } else {
      body.append(h('div', { class: 'seg wrapseg' }, ...['telha', 'ardosia', 'metal', 'concreto'].map((t) => h('button', { class: r.mat?.t === t ? 'on' : '', onclick: () => { upd((x) => { x.mat = { t, c: TEX[t].color }; }); renderProps(sel); } }, TEX[t].name))));
      body.append(colorRow('Cor do telhado', r.mat?.c, (c) => { upd((x) => { x.mat = { ...x.mat, c }; }); renderProps(sel); }));
      body.append(colorRow('Oitão / platibanda', r.wall?.c, (c) => { upd((x) => { x.wall = { t: 'liso', c }; }); renderProps(sel); }));
    }
  }
  p.scrollTop = scroll;
}

// ---------- Barra de ações flutuante sobre a seleção ----------
function buildSelbar() {
  $('#selbar').setAttribute('role', 'toolbar');
  $('#selbar').setAttribute('aria-label', 'Ações do item selecionado');
}
function refreshSelbar() {
  const bar = $('#selbar');
  if (!bar) return;
  bar.innerHTML = '';
  const sel = W.selection;
  if (!sel || W.walking) { bar.hidden = true; return; }
  const b = (ic, label, fn, cls = '') => h('button', { class: 'sb-btn ' + cls, title: label, 'aria-label': label, onclick: fn }, icon(ic, 18), h('span', {}, label.split(' (')[0]));
  const style = () => { U.propsTab = 'style'; renderProps(W.selection); };
  const del = () => { deleteThing(W.selection); renderProps(null); refreshSelbar(); };
  if (sel.kind === 'group') {
    bar.append(b('rotR', 'Girar (R)', () => rotateGroup(sel.ids, Math.PI / 2)), b('copy', 'Duplicar (Ctrl+D)', () => duplicateSel()), b('trash', 'Apagar (Del)', del, 'danger'));
  } else if (sel.kind === 'object') {
    const o = findObj(sel.id);
    if (!o) { bar.hidden = true; return; }
    const def = objectDef(o);
    const fav = isFav(o.type);
    bar.append(
      b('style', 'Estilo', style),
      b('copy', 'Duplicar (Ctrl+D)', () => duplicateSel()),
      b('star', fav ? 'Favorito' : 'Favoritar', () => { toggleFav(o.type); refreshSelbar(); if (U.section === 'favorites') renderPanel(); }, fav ? 'on' : ''),
      b('rotR', def?.span ? 'Girar 45° (R)' : 'Girar 90° (R)', () => rotateObject(o.id, def?.span ? Math.PI / 4 : Math.PI / 2)),
      def?.stairs || def?.span ? '' : b('flip', 'Espelhar', () => edit((d) => { const x = d.objects.find((y) => y.id === o.id); if (x.flip) delete x.flip; else x.flip = true; })),
      b('center', 'Centralizar', () => centerOn(o.x, o.z)),
      b('trash', 'Apagar (Del)', del, 'danger'));
  } else if (sel.kind === 'wall') {
    const f = findWall(sel.id);
    if (!f) { bar.hidden = true; return; }
    bar.append(b('style', 'Estilo', style), b('center', 'Centralizar', () => centerOn((f.wall.x1 + f.wall.x2) / 2, (f.wall.z1 + f.wall.z2) / 2)), b('trash', 'Demolir (Del)', del, 'danger'));
  } else if (sel.kind === 'opening') {
    bar.append(b('style', 'Estilo', style), b('sliders', 'Tamanho', () => { U.propsTab = 'size'; renderProps(W.selection); }), b('trash', 'Remover (Del)', del, 'danger'));
  } else if (sel.kind === 'roof') {
    bar.append(b('style', 'Estilo', style), b('sliders', 'Forma', () => { U.propsTab = 'size'; renderProps(W.selection); }), b('trash', 'Remover (Del)', del, 'danger'));
  }
  bar.hidden = false;
  placeSelbar();
}
function placeSelbar() {
  const bar = $('#selbar');
  if (!bar || bar.hidden) return;
  const r = W.selection && T.name === 'select' && !W.walking ? selectionScreenRect() : null;
  if (!r) { bar.style.visibility = 'hidden'; return; }
  const bw = bar.offsetWidth, bh = bar.offsetHeight;
  let x = (r.x0 + r.x1) / 2 - bw / 2, y = r.y0 - bh - 14;
  if (y < 8) y = Math.min(r.y1 + 14, r.h - bh - 8);
  // não deixa a barra ficar embaixo da gaveta (esquerda) nem do inspetor (direita)
  const st = $('#stage').getBoundingClientRect();
  const dr = U.drawer && $('#drawer')?.classList.contains('open') && innerWidth > 760 ? $('#drawer').getBoundingClientRect().right - st.left : 0;
  const pp = $('#props')?.classList.contains('open') && innerWidth > 760 ? $('#props').getBoundingClientRect().left - st.left : r.w;
  x = clamp(x, dr + 8, Math.max(dr + 8, pp - bw - 8));
  bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  bar.style.visibility = 'visible';
}
function centerOn(x, z) {
  const dist = W.camera.position.distanceTo(W.controls.target);
  focusOn(x, z, clamp(dist, 6, 40));
}

export function duplicateSel() {
  const sel = W.selection;
  if (sel?.kind === 'group') {
    const copies = sel.ids.map((id) => findObj(id)).filter(Boolean).map((o) => { const n = JSON.parse(JSON.stringify(o)); n.id = 'o' + uid(); n.x += 0.5; n.z += 0.5; return n; });
    edit((d) => d.objects.push(...copies));
    setSelection({ kind: 'group', ids: copies.map((c) => c.id) });
    renderProps(W.selection);
    refreshSelbar();
    return;
  }
  if (sel?.kind !== 'object') return;
  const o = findObj(sel.id);
  if (!o) return;
  const n = JSON.parse(JSON.stringify(o));
  n.id = 'o' + uid();
  n.x += 0.5; n.z += 0.5;
  edit((d) => d.objects.push(n));
  setSelection({ kind: 'object', id: n.id });
  renderProps(W.selection);
  refreshSelbar();
}

// ---------- Canto inferior esquerdo: desfazer/refazer, grade e área ----------
function buildCorner() {
  const c = $('#corner');
  c.innerHTML = '';
  const ib = (ic, label, fn, extra = {}) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, onclick: fn, ...extra }, icon(ic, 18));
  c.append(
    h('div', { class: 'cgroup' }, ib('undo', 'Desfazer (Ctrl+Z)', () => doUndo(), { id: 'undobtn' }), ib('redo', 'Refazer (Ctrl+Y)', () => doRedo(), { id: 'redobtn' })),
    h('div', { class: 'cgroup' }, ib('grid', 'Mostrar/ocultar grade (G)', () => { W.showGrid = !W.showGrid; updateVisibility(); refreshCorner(); }, { id: 'gridbtn' }),
      h('span', { class: 'area', id: 'areatxt', title: 'Área de piso do andar atual' }, '')));
  const help = h('button', { class: 'help-fab', title: 'Ajuda e atalhos (H)', 'aria-label': 'Ajuda e atalhos', onclick: () => showHelp() }, icon('help', 20));
  $('#stage').append(help);
}
function refreshCorner() {
  const a = $('#areatxt');
  if (a) a.textContent = fmtArea(floorArea(S.level));
  const g = $('#gridbtn');
  if (g) { g.classList.toggle('on', !!W.showGrid); g.setAttribute('aria-pressed', String(!!W.showGrid)); }
  const ub = $('#undobtn'), rb = $('#redobtn');
  if (ub) ub.disabled = !S.history.length;
  if (rb) rb.disabled = !S.future.length;
}
function floorArea(L) {
  const lv = S.data.levels[L];
  let a = 0;
  for (const f of Object.values(lv?.floors || {})) for (const p of floorParts(f)) a += (p.r[2] - p.r[0]) * (p.r[3] - p.r[1]);
  return a;
}
const fmtArea = (a) => a.toFixed(a < 100 ? 1 : 0).replace('.', ',') + ' m²';

// ---------- Projetos (tela "Meus projetos") ----------
async function captureThumb() {
  try {
    const url = renderImage(480, 300, { ao: false, quality: 0.8 });
    await saveNow();
    const idx = (await idbGet('projects')) || [];
    const e = idx.find((p) => p.id === S.projectId);
    if (e) { e.thumb = url; await idbSet('projects', idx); }
  } catch (err) { console.warn(err); }
}
function afterSwitch() {
  afterLoad();
  closeHome();
}
async function newBlank() {
  await captureThumb();
  S.projectId = 'p' + uid();
  replaceProject(newProject());
  afterSwitch();
  setPlanMode(true);
  refreshTop();
  setSection('build');
  pickBuildTool('room');
  toast('Projeto novo. Escolha um cômodo pronto ou arraste para desenhar.', 'ok', 4500);
}
async function newFromDemo() {
  await captureThumb();
  S.projectId = 'p' + uid();
  loadDemo();
  afterSwitch();
  if (W.planMode) setPlanMode(false);
  refreshTop();
  toast('Modelo carregado como projeto novo.', 'ok');
}
async function duplicateCurrent() {
  await captureThumb();
  S.projectId = 'p' + uid();
  edit((d) => { d.name = (d.name || 'Minha Casa') + ' (cópia)'; });
  await saveNow();
  refreshTop();
  toast('Cópia criada e aberta. O original continua em Meus projetos.', 'ok', 4000);
}
async function openProjectId(id) {
  if (id === S.projectId) { closeHome(); return; }
  await captureThumb();
  const rec = await idbGet('proj:' + id);
  if (!rec?.data) { toast('Não encontrei esse projeto.', 'error'); return; }
  S.projectId = id;
  replaceProject(rec.data, rec.assets || {});
  afterSwitch();
  toast(`"${rec.data.name}" aberto`, 'ok');
}

export async function openHome() {
  closePop();
  await captureThumb();
  let home = $('#home');
  if (!home) { home = h('div', { id: 'home', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Meus projetos' }); document.body.append(home); }
  await renderHome(home);
  home.classList.add('open');
  home.querySelector('.home-close')?.focus();
}
function closeHome() { $('#home')?.classList.remove('open'); }

async function renderHome(home) {
  const idx = ((await idbGet('projects')) || []).sort((a, b) => b.updated - a.updated);
  const when = (t) => {
    const d = (Date.now() - t) / 60000;
    if (d < 1) return 'agora mesmo';
    if (d < 60) return `há ${Math.round(d)} min`;
    if (d < 1440) return `há ${Math.round(d / 60)} h`;
    return new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const newCard = (ic, t, d, fn, cls = '') => h('button', { class: 'new-card ' + cls, onclick: fn }, h('span', { class: 'nc-ic' }, icon(ic, 26)), h('b', {}, t), h('small', {}, d));
  const card = (p) => {
    const cur = p.id === S.projectId;
    const more = h('button', { class: 'icon-btn pc-more', title: 'Opções', 'aria-label': `Opções de ${p.name}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); projectCardMenu(e.currentTarget, p, cur, home); } }, icon('more', 18));
    return h('div', { class: 'proj-card' + (cur ? ' cur' : '') },
      h('button', { class: 'pc-open', onclick: () => openProjectId(p.id), 'aria-label': `Abrir ${p.name}` },
        h('div', { class: 'pc-thumb' }, p.thumb ? h('img', { src: p.thumb, alt: '' }) : icon('house', 40)),
        h('div', { class: 'pc-info' }, h('b', {}, p.name || 'Sem nome'), h('small', {}, cur ? 'Aberto agora · ' + when(p.updated) : 'Editado ' + when(p.updated)))),
      more);
  };
  home.innerHTML = '';
  home.append(
    h('header', { class: 'home-top' },
      brandMark(),
      h('nav', { class: 'home-nav' }, h('span', { class: 'on' }, 'Meus projetos')),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn home-close', onclick: () => closeHome() }, icon('arrowLeft', 16), 'Voltar ao editor')),
    h('main', { class: 'home-main' },
      h('section', { class: 'home-hero' },
        h('div', {}, h('h1', {}, 'Projete a casa dos seus sonhos'), h('p', {}, 'Desenhe a planta em 2D, mobilie com centenas de itens e veja tudo em 3D, com medidas reais em centímetros.')),
        h('div', { class: 'new-row' },
          newCard('plus', 'Em branco', 'Comece do zero, em planta 2D', () => newBlank(), 'primary'),
          newCard('house', 'Modelo: sobrado', 'Casa de exemplo de dois andares', () => newFromDemo()),
          newCard('plan', 'Planta baixa', 'A partir de uma imagem ou da IA', () => { closeHome(); openPlanModal(); }),
          newCard('open', 'Abrir arquivo', 'Projeto .casa.json', () => openFile()))),
      h('section', {},
        h('div', { class: 'home-sec' }, h('h2', {}, 'Meus projetos'), h('span', { class: 'muted' }, `${idx.length} projeto${idx.length === 1 ? '' : 's'} neste navegador`)),
        idx.length ? h('div', { class: 'proj-grid' }, ...idx.map(card)) : h('div', { class: 'empty' }, icon('projects', 34), h('b', {}, 'Nenhum projeto ainda'), h('span', {}, 'Crie um projeto em branco ou a partir do modelo.'))),
      h('p', { class: 'muted small home-foot' }, 'Os projetos ficam salvos só neste navegador. Para levar a outro computador, use Compartilhar → Salvar arquivo do projeto.')));
  home.onkeydown = (e) => { if (e.key === 'Escape' && !pop) { e.stopPropagation(); closeHome(); } };
}
function projectCardMenu(anchor, p, cur, home) {
  popover(anchor, h('div', {},
    mitem('open', 'Abrir', () => openProjectId(p.id)),
    mitem('pencil', 'Renomear', async () => {
      const v = await promptBox('Renomear projeto', p.name);
      if (!v) return;
      if (cur) { edit((d) => { d.name = v; }); await saveNow(); refreshTop(); }
      else {
        const rec = await idbGet('proj:' + p.id);
        if (rec?.data) { rec.data.name = v; await idbSet('proj:' + p.id, rec); }
        const idx = (await idbGet('projects')) || [];
        const e = idx.find((x) => x.id === p.id); if (e) e.name = v;
        await idbSet('projects', idx);
      }
      renderHome(home);
    }),
    mitem('copy', 'Duplicar', async () => {
      if (cur) await saveNow();
      const rec = await idbGet('proj:' + p.id);
      if (!rec?.data) return;
      const nid = 'p' + uid();
      const data = { ...rec.data, name: (rec.data.name || 'Minha Casa') + ' (cópia)' };
      await idbSet('proj:' + nid, { ...rec, data, projectId: nid, savedAt: Date.now() });
      const idx = (await idbGet('projects')) || [];
      idx.unshift({ id: nid, name: data.name, updated: Date.now(), thumb: p.thumb });
      await idbSet('projects', idx);
      renderHome(home);
    }),
    msep(),
    mitem('trash', 'Excluir', async () => {
      if (!(await confirmBox(`Excluir "${p.name}" deste navegador? Não dá para desfazer.`))) return;
      const idx = ((await idbGet('projects')) || []).filter((x) => x.id !== p.id);
      await idbSet('projects', idx);
      await idbSet('proj:' + p.id, null);
      await idbSet('media:' + p.id, null);
      renderHome(home);
    }, { danger: true, disabled: cur, sub: cur ? 'Abra outro projeto antes' : '' })), { align: 'right', cls: 'menu-pop' });
}
function promptBox(title, value) {
  return new Promise((res) => {
    const inp = h('input', { value: value || '', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') ok(); } });
    const ok = () => { const v = inp.value.trim(); m.close(); res(v || null); };
    const m = modal(title, h('div', {}, h('label', { class: 'field wide' }, h('span', {}, 'Nome'), inp),
      h('div', { class: 'row end', style: { marginTop: '12px' } }, h('button', { class: 'btn', onclick: () => { m.close(); res(null); } }, 'Cancelar'), h('button', { class: 'btn primary', onclick: ok }, 'Salvar'))), { cls: 'small' });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  });
}

// ---------- Renderizar (imagem em alta resolução + mídia do projeto) ----------
const QUALITIES = [['draft', 'Rascunho', 640, 360], ['hd', 'HD', 1280, 720], ['fhd', 'Full HD', 1920, 1080], ['4k', '4K', 3840, 2160]];
async function openRender() {
  const st = { q: lsGet('casasim.renderq', 'hd'), night: false, lights: W.lightsOn, ao: true };
  const preview = h('div', { class: 'rd-preview' }, h('div', { class: 'rd-empty' }, icon('render', 34), h('span', {}, 'Ajuste a câmera no editor e clique em Renderizar.')));
  const actions = h('div', { class: 'row wrap' });
  const gallery = h('div', { class: 'rd-gallery' });
  const qseg = h('div', { class: 'seg full' }, ...QUALITIES.map(([id, l, w, hh]) => h('button', { class: st.q === id ? 'on' : '', 'aria-pressed': String(st.q === id), title: `${w} × ${hh}`, onclick: (e) => { st.q = id; lsSet('casasim.renderq', id); [...qseg.children].forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); } }, h('b', {}, l), h('small', {}, `${w}×${hh}`))));
  const loadGallery = async () => {
    const list = (await idbGet('media:' + S.projectId)) || [];
    gallery.innerHTML = '';
    if (!list.length) { gallery.append(h('p', { class: 'muted small' }, 'Nenhuma renderização salva neste projeto ainda.')); return; }
    for (const it of list) gallery.append(h('div', { class: 'rd-item' },
      h('button', { class: 'rd-thumb', title: 'Ver', 'aria-label': 'Ver renderização', onclick: () => show(it.url, it) }, h('img', { src: it.url, alt: '' })),
      h('div', { class: 'row between' }, h('small', { class: 'muted' }, `${it.w}×${it.h}`),
        h('span', {}, h('button', { class: 'icon-btn sm', title: 'Baixar', 'aria-label': 'Baixar', onclick: () => dl(it.url, it) }, icon('download', 16)),
          h('button', { class: 'icon-btn sm', title: 'Apagar', 'aria-label': 'Apagar', onclick: async () => { const l = ((await idbGet('media:' + S.projectId)) || []).filter((x) => x.id !== it.id); await idbSet('media:' + S.projectId, l); loadGallery(); } }, icon('trash', 16))))));
  };
  const dl = (url, it) => fetch(url).then((r) => r.blob()).then((b) => downloadBlob(b, `${(S.data.name || 'casa').replace(/[^\wÀ-ú -]/g, '')} ${it.w}x${it.h}.jpg`));
  const show = (url, it) => {
    preview.replaceChildren(h('img', { src: url, alt: 'Renderização' }));
    actions.replaceChildren(h('button', { class: 'btn primary', onclick: () => dl(url, it) }, icon('download', 16), 'Baixar imagem'), h('span', { class: 'muted small' }, `${it.w} × ${it.h} px`));
  };
  const go = async () => {
    const [, , w, hh] = QUALITIES.find((q) => q[0] === st.q);
    preview.replaceChildren(h('div', { class: 'rd-empty' }, h('div', { class: 'spinner dark' }), h('span', {}, 'Renderizando…')));
    await new Promise((r) => setTimeout(r, 60));
    const t0 = S.data.time ?? 13, l0 = W.lightsOn;
    try {
      if (st.night) setTime(21);
      if (st.lights !== l0 || st.night) setLightsOn(st.lights || st.night);
      const url = renderImage(w, hh, { ao: st.ao });
      const it = { id: 'r' + uid(), url, w, h: hh, at: Date.now() };
      const list = [it, ...((await idbGet('media:' + S.projectId)) || [])].slice(0, 16);
      await idbSet('media:' + S.projectId, list);
      show(url, it);
      loadGallery();
    } catch (e) {
      console.error(e);
      preview.replaceChildren(h('div', { class: 'rd-empty' }, h('span', {}, 'Não consegui renderizar nesta resolução. Tente uma menor.')));
    } finally {
      if (st.night) setTime(t0);
      if (W.lightsOn !== l0) setLightsOn(l0);
    }
  };
  // ---- Passeio: a câmera percorre os cômodos do andar sozinha, ao vivo no editor ----
  const tour = { speed: lsGet('casasim.tourspeed', 'normal'), look: true };
  const SPEEDS = [['lenta', 'Lenta', 0.8], ['normal', 'Normal', 1.2], ['rapida', 'Rápida', 2]];
  const sseg = h('div', { class: 'seg full' }, ...SPEEDS.map(([id, l]) => h('button', { class: tour.speed === id ? 'on' : '', 'aria-pressed': String(tour.speed === id), onclick: (e) => { tour.speed = id; lsSet('casasim.tourspeed', id); [...sseg.children].forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); } }, h('b', {}, l))));
  const nRooms = findRooms(S.level).length;
  const tourPreview = h('div', { class: 'rd-preview' }, h('div', { class: 'rd-empty' }, icon('walk', 34),
    h('span', {}, nRooms ? `${nRooms} ${nRooms === 1 ? 'cômodo encontrado' : 'cômodos encontrados'} no ${LEVEL_NAMES[S.level] || 'andar'}.` : 'Nenhum cômodo fechado neste andar.'),
    h('span', { class: 'small', style: { maxWidth: '46ch' } }, 'O passeio acontece no próprio editor: a câmera anda na altura dos olhos, passa pelas portas e para em cada cômodo. Espaço pausa, W A S D assume o controle, Esc sai.')));
  const goTour = () => {
    const t0 = S.data.time ?? 13, l0 = W.lightsOn;
    if (st.night) setTime(21);
    if (st.lights !== l0 || st.night) setLightsOn(st.lights || st.night);
    const res = startTour({ speed: SPEEDS.find((s) => s[0] === tour.speed)[2], look: tour.look });
    if (!res.ok) { toast(res.msg); if (st.night) setTime(t0); if (W.lightsOn !== l0) setLightsOn(l0); return; }
    if (res.skipped) toast(`${res.skipped} ${res.skipped === 1 ? 'cômodo ficou' : 'cômodos ficaram'} de fora: não há porta que chegue até lá.`);
    // ao sair do passeio, a luz e a hora voltam a ser as do projeto
    tourRestore = () => { if (st.night) setTime(t0); if (W.lightsOn !== l0) setLightsOn(l0); };
    dlg.close();
  };
  const photoSide = [h('div', { class: 'psub' }, 'Qualidade'), qseg];
  const tourSide = [h('div', { class: 'psub' }, 'Velocidade'), sseg, switchRow('Olhar em volta em cada cômodo', tour.look, (v) => { tour.look = v; })];
  const photoBtn = [switchRow('Sombras de contato', st.ao, (v) => { st.ao = v; }, 'Mais realista'), h('button', { class: 'btn primary big', onclick: go }, icon('render', 18), 'Renderizar'),
    h('p', { class: 'muted small' }, 'A imagem usa o ângulo atual da câmera. Dica: desça a câmera até a altura dos olhos para fotos internas.')];
  const tourBtn = [h('button', { class: 'btn primary big', disabled: !nRooms, onclick: goTour }, icon('play', 18), 'Iniciar passeio'),
    h('p', { class: 'muted small' }, 'Percorre os cômodos fechados do andar atual. Para outro andar, troque de andar antes de abrir.')];
  const head = h('div', {}), foot = h('div', { class: 'rd-side' });
  const left = h('div', {});
  const setTab = (tab) => {
    lsSet('casasim.rendertab', tab);
    [...tabs.children].forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    head.replaceChildren(...(tab === 'tour' ? tourSide : photoSide));
    foot.replaceChildren(...(tab === 'tour' ? tourBtn : photoBtn));
    left.replaceChildren(...(tab === 'tour' ? [tourPreview] : [preview, actions]));
  };
  const tabs = h('div', { class: 'seg full' },
    h('button', { 'data-tab': 'photo', onclick: () => setTab('photo') }, h('b', {}, 'Foto'), h('small', {}, 'imagem')),
    h('button', { 'data-tab': 'tour', onclick: () => setTab('tour') }, h('b', {}, 'Passeio'), h('small', {}, 'pelos cômodos')));
  const dlg = modal('Renderizar', h('div', {}, h('div', { class: 'render-grid' },
    left,
    h('div', { class: 'rd-side' },
      tabs, head,
      h('div', { class: 'psub' }, 'Luz'),
      switchRow('Luzes do teto acesas', st.lights, (v) => { st.lights = v; }),
      switchRow('Modo noturno', st.night, (v) => { st.night = v; }, 'Às 21h'),
      foot)),
  h('div', { class: 'psub rd-title' }, 'Mídia do projeto'), gallery), { cls: 'wide render-modal' });
  setTab(lsGet('casasim.rendertab', 'photo') === 'tour' ? 'tour' : 'photo');
  loadGallery();
}
let tourRestore = null;
bus.on('walk', (on) => { if (!on && tourRestore) { const f = tourRestore; tourRestore = null; f(); } });

// ---------- Arquivos ----------
function openFile() {
  const fileIn = h('input', { type: 'file', accept: '.json,.casa,application/json', style: { display: 'none' } });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j.data) throw new Error('arquivo inválido');
      await captureThumb();
      S.projectId = 'p' + uid();
      replaceProject(j.data, j.assets || {});
      afterSwitch();
      toast('Projeto aberto!', 'ok');
    } catch (e) { toast('Não consegui abrir este arquivo.', 'error'); }
    fileIn.remove();
  });
  document.body.append(fileIn);
  fileIn.click();
}

function lotDialog() {
  const st = { w: S.data.lot.w, d: S.data.lot.d };
  const m = modal('Tamanho do terreno', h('div', {},
    h('div', { class: 'row' },
      h('label', { class: 'field' }, h('span', {}, 'Largura (m)'), h('input', { type: 'number', value: st.w, min: 10, max: 120, onchange: (e) => (st.w = clamp(Math.round(+e.target.value / 2) * 2, 10, 120)) })),
      h('label', { class: 'field' }, h('span', {}, 'Profundidade (m)'), h('input', { type: 'number', value: st.d, min: 10, max: 120, onchange: (e) => (st.d = clamp(Math.round(+e.target.value / 2) * 2, 10, 120)) }))),
    h('div', { class: 'row end', style: { marginTop: '12px' } }, h('button', { class: 'btn primary', onclick: () => { edit((d) => { d.lot = { ...st }; }); location.hash = ''; m.close(); toast('Terreno atualizado.'); bus.emit('lot'); } }, 'Aplicar'))), { cls: 'small' });
}

function afterLoad() {
  setSelection(null);
  renderProps(null);
  refreshSelbar();
  thumbCache.clear();
  setTime(S.data.time ?? 13);
  bus.emit('lot');
  setLevelCamera(0);
  rebuildGrid();
  sync();
  focusOn(0, 0, 24);
  refreshTop();
  refreshCorner();
  renderPanel();
}

export function saveFile() {
  const j = exportProject();
  const blob = new Blob([JSON.stringify(j)], { type: 'application/json' });
  downloadBlob(blob, (S.data.name || 'casa').replace(/[^\wÀ-ú -]/g, '') + '.casa.json');
  toast('Arquivo salvo!', 'ok');
}

function savePhoto() {
  const url = renderImage(W.canvas.width, W.canvas.height, { type: 'image/png' });
  fetch(url).then((r) => r.blob()).then((b) => downloadBlob(b, (S.data.name || 'casa') + '.png'));
  toast('Imagem salva!', 'ok');
}

async function exportGLB() {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const root = new THREE.Group();
  W.levels.forEach((r) => root.add(r.root.clone(true)));
  for (const [, r] of W.roofs) root.add(r.group.clone(true));
  const cache = new Map();
  const fix = (mm) => { if (!cache.has(mm)) { const c = mm.clone(); c.clippingPlanes = null; cache.set(mm, c); } return cache.get(mm); };
  root.traverse((m) => { m.visible = true; if (m.material) m.material = Array.isArray(m.material) ? m.material.map(fix) : fix(m.material); });
  new GLTFExporter().parse(root, (res) => {
    downloadBlob(new Blob([res], { type: 'model/gltf-binary' }), (S.data.name || 'casa') + '.glb');
    toast('Modelo 3D exportado!', 'ok');
  }, (err) => { console.error(err); toast('Falha ao exportar 3D.', 'error'); }, { binary: true, onlyVisible: false });
}

export function showHelp() {
  modal('Como usar o CasaSim', h('div', { class: 'help' },
    h('div', { class: 'cols2' },
      h('div', {},
        h('h3', {}, 'Construir'),
        h('ul', {},
          h('li', {}, h('b', {}, 'Cômodo'), ': escolha um cômodo pronto e clique no terreno, ou arraste um retângulo — cria paredes e piso de uma vez.'),
          h('li', {}, h('b', {}, 'Parede'), ': arraste para desenhar; encaixa na grade e em 45°. Alt = livre.'),
          h('li', {}, h('b', {}, 'Portas/Janelas'), ': passe o mouse numa parede e clique.'),
          h('li', {}, h('b', {}, 'Andares'), ': botão de andar no topo (ou Page Up/Down). Coloque uma ', h('b', {}, 'escada'), ' no andar de baixo — o piso de cima abre sozinho.'),
          h('li', {}, h('b', {}, '2D / 3D'), ': a chave no centro do topo troca entre a planta com medidas e a vista 3D.')),
        h('h3', {}, 'Mobiliar e pintar'),
        h('ul', {},
          h('li', {}, 'Abra Interior ou Exterior no trilho à esquerda. ', h('b', {}, 'Arraste'), ' um item até a planta, ou clique nele e depois no lugar.'),
          h('li', {}, 'Clique num item: a barra sobre ele tem Estilo, Duplicar, Favoritar, Girar, Espelhar, Centralizar e Apagar. O painel da direita tem as abas ', h('b', {}, 'Estilo'), ' e ', h('b', {}, 'Tamanho'), '.'),
          h('li', {}, 'Pintar: clique numa parede (cada lado separado). ', h('b', {}, 'Shift'), ' pinta o cômodo inteiro. ', h('b', {}, 'Alt'), ' copia a cor.'))),
      h('div', {},
        h('h3', {}, 'Fotos, renders e projetos'),
        h('ul', {},
          h('li', {}, 'Importar: sua foto vira objeto 3D, quadro, tapete, textura ou planta baixa.'),
          h('li', {}, h('b', {}, 'Renderizar'), ': imagem em HD, Full HD ou 4K, com modo noturno; fica salva na mídia do projeto.'),
          h('li', {}, h('b', {}, 'Meus projetos'), ' (seta no canto superior esquerdo): vários projetos, duplicar, renomear e excluir.')),
        h('h3', {}, 'Atalhos'),
        h('table', { class: 'keys' }, ...[
          ['Botão direito + mouse', '3D: olhar em volta · 2D: mover a planta'], ['Espaço + arrastar', 'girar em volta de um ponto'], ['Shift + setas', 'girar / inclinar câmera'], ['Botão do meio / Shift+direito', 'mover câmera'], ['Roda do mouse', 'zoom'],
          ['W A S D / setas', 'andar para onde olha (Shift corre)'], ['Setas com item selecionado', 'mover o item 5 cm (Shift 25 cm, Alt 1 cm)'], ['Arrastar no vazio', 'selecionar vários itens (Shift soma)'], ['Q / E', 'girar câmera'], ['Page Up / Down', 'trocar de andar'],
          ['R / Shift+R', 'girar objeto 90° / 15°'], ['Del', 'apagar seleção'], ['Ctrl+D', 'duplicar'], ['Ctrl+Z / Ctrl+Y', 'desfazer / refazer'],
          ['Esc', 'cancelar / soltar'], ['V C P F O J T', 'ferramentas de construção'], ['1 2 3 4', 'Construir / Interior / Pintar / Foto'], ['G', 'grade'], ['H', 'esta ajuda'],
        ].map(([k, v]) => h('tr', {}, h('td', {}, h('kbd', {}, k)), h('td', {}, v)))))),
    h('p', { class: 'muted' }, 'Tudo é salvo automaticamente neste navegador (nuvem no topo). Use Compartilhar → Salvar arquivo para guardar uma cópia ou levar para outro computador.')), { cls: 'mid' });
}

export { renderPanel, refreshTop, refreshCorner, refreshSelbar };
