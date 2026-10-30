// Interface: modos, barra de ferramentas, catálogo, painel de propriedades e menus
import * as THREE from 'three';
import { S, edit, undo, redo, replaceProject, newProject, exportProject, addAsset, findObj, findWall, findRoof, getLevel } from './state.js';
import { W, setLightsOn, setRealista, sync, setSelection, setTime, updateVisibility, updateCutaway, setLevelCamera, setPlanMode, screenshot, rebuildGrid, focusOn, setGridStep } from './world.js';
import { T, setTool, autoRoof, deleteThing, defaultVisibleH, wallVisibleH, heightToWallH, openingSize, fitSpan, rotateObject, rotateGroup } from './tools.js';
import { CATS, ITEMS, ITEM_MAP, stairPlan, stairIdealDepth } from './catalog.js';
import { objectDef, buildObject, assetTexture } from './objects.js';
import { OPENINGS, openingDef, ROOF_STYLES } from './build.js';
import { TEX, texThumb, texInfo } from './textures.js';
import { h, $, $$, toast, modal, confirmBox } from './dom.js';
import { icon } from './icons.js';
import { bus } from './bus.js';
import { openPhotoModal, openPlanModal } from './photo.js';
import { pickWalkStart, cancelWalkPick } from './walk.js';
import { loadDemo } from './demo.js';
import { PALETTE, LEVEL_NAMES, MAX_LEVELS, LEVEL_H, WALL_H, BASE, fmtM, wallLen, downloadBlob, readFileAsDataURL, uid, deg, rad, clamp } from './util.js';

const U = { mode: 'build', cat: 'sala', search: '', buildTool: 'select' };
const OPEN_ICON = { porta: 'door', portadupla: 'doorClosed', portafrancesa: 'doorClosed', portaveneziana: 'door', portabalcao: 'doorClosed', portagaragem: 'garage', arco: 'room', redonda: 'circle' };

// ---------- Miniaturas 3D do catálogo ----------
let thumbR = null, thumbScene, thumbCam;
const thumbCache = new Map();
const thumbQueue = [];
function thumbRenderer() {
  if (thumbR) return;
  thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  thumbR.setSize(128, 128);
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
  const o = { type, colors };
  const g = buildObject(o);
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

// ---------- Estrutura ----------
export function initUI() {
  buildTopbar();
  buildToolbar();
  setMode('build');
  bus.on('select', renderProps);
  bus.on('tool-opts', () => { if (U.mode === 'build') renderPanel(); });
  bus.on('tool', (name) => { $$('#toolbar .tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === toolKeyFor(name))); if (U.mode === 'build') renderPanel(); });
  bus.on('eyedrop', (spec) => { T.opts.paint = { ...spec }; toast('Cor/textura copiada!'); renderPanel(); });
  bus.on('custom-created', (id) => { setMode('buy'); U.cat = 'meus'; renderPanel(); setTool('place', { type: 'c:' + id }); });
  bus.on('texture-created', (id, kind) => {
    const spec = { t: id, c: '#ffffff' };
    if (kind === 'floor') { T.opts.floorSpec = spec; setMode('build'); pickBuildTool('floor'); }
    else if (kind === 'roof') { T.opts.roof.mat = spec; setMode('build'); pickBuildTool('roof'); }
    else { T.opts.paint = spec; setMode('paint'); }
  });
  bus.on('mode', (m) => setMode(m));
  bus.on('changed', () => { refreshTop(); if (W.selection) renderProps(W.selection); });
  refreshTop();
}

function toolKeyFor(name) {
  if (name === 'opening') return T.opts.opening && (OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening])?.kind === 'window' ? 'window' : 'door';
  if (name === 'place') return U.buildTool === 'stairs' ? 'stairs' : 'none';
  return name;
}

function buildTopbar() {
  const top = $('#topbar');
  top.innerHTML = '';
  const modes = [['build', 'build', 'Construir', '1'], ['buy', 'buy', 'Mobiliar', '2'], ['paint', 'paint', 'Pintar', '3'], ['photo', 'photo', 'Criar com Foto', '4'], ['walk', 'walk', 'Passear', '']];
  const ib = (ic, label, onclick, extra = {}) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, onclick, ...extra }, icon(ic));
  top.append(
    h('div', { class: 'brand', title: 'CasaSim' }, h('span', { class: 'gem' }), h('span', {}, 'Casa', h('b', {}, 'Sim'))),
    h('nav', { id: 'modes', 'aria-label': 'Modos' }, ...modes.map(([id, ic, t, k]) => h('button', { 'data-mode': id, class: 'mode', onclick: () => setMode(id), title: t + (k ? ` (${k})` : ''), 'aria-label': t }, h('span', { class: 'mi' }, icon(ic)), h('span', { class: 'mt' }, t)))),
    h('div', { class: 'spacer' }),
    h('div', { class: 'group', id: 'levelctl', role: 'group', 'aria-label': 'Andar' },
      ib('down', 'Descer um andar (Page Down)', () => changeLevel(-1), { id: 'lvdown' }),
      h('span', { id: 'levelname', 'aria-live': 'polite' }, ''),
      ib('up', 'Subir um andar (Page Up)', () => changeLevel(1), { id: 'lvup' })),
    h('div', { class: 'group', id: 'wallctl', role: 'group', 'aria-label': 'Vista' },
      ib('wallsUp', 'Paredes inteiras', () => setWallMode('up'), { 'data-wm': 'up' }),
      ib('wallsCut', 'Paredes recortadas: mostra o interior (automático)', () => setWallMode('cut'), { 'data-wm': 'cut' }),
      ib('wallsDown', 'Paredes baixas', () => setWallMode('down'), { 'data-wm': 'down' }),
      h('span', { class: 'vsep', 'aria-hidden': 'true' }),
      ib('roof', 'Telhado: automático / sempre / oculto', cycleRoof, { id: 'roofbtn' }),
      ib('layers', 'Ver todos os andares', () => { W.viewAll = !W.viewAll; updateVisibility(); updateCutaway(true); refreshTop(); }, { id: 'allbtn' }),
      ib('ruler', 'Planta 2D com medidas', () => { setPlanMode(!W.planMode); refreshTop(); }, { id: 'planbtn' }),
      ib('bulb', 'Acender luzes da casa', () => { setLightsOn(!W.lightsOn); refreshTop(); }, { id: 'lightsbtn' }),
      ib('sparkles', 'Visual realista (sombras de contato)', () => { setRealista(!W.realista); refreshTop(); }, { id: 'realbtn' })),
    h('label', { class: 'group', id: 'timectl', title: 'Hora do dia' },
      h('span', { id: 'timeicon' }, icon('sun')),
      h('input', { type: 'range', min: 0, max: 24, step: 0.25, value: S.data.time ?? 13, id: 'timerange', 'aria-label': 'Hora do dia', oninput: (e) => { setTime(+e.target.value); S.data.time = +e.target.value; refreshTop(); } })),
    h('div', { class: 'group', role: 'group', 'aria-label': 'Ações' },
      ib('undo', 'Desfazer (Ctrl+Z)', () => doUndo()),
      ib('redo', 'Refazer (Ctrl+Y)', () => doRedo()),
      ib('save', 'Salvar projeto em arquivo (Ctrl+S)', saveFile),
      ib('camera', 'Salvar imagem da vista', savePhoto),
      ib('menu', 'Menu: arquivo, exportar, ajuda', openMenu)),
  );
}

export function doUndo() { if (undo()) toast('Desfeito'); }
export function doRedo() { if (redo()) toast('Refeito'); }

function refreshTop() {
  $$('#modes .mode').forEach((b) => b.classList.toggle('on', b.dataset.mode === U.mode));
  const ln = $('#levelname');
  if (ln) ln.textContent = LEVEL_NAMES[S.level] || `${S.level}º andar`;
  $$('#wallctl [data-wm]').forEach((b) => { const on = b.dataset.wm === W.wallMode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('#modes .mode').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === U.mode));
  const dn = $('#lvdown'), upb = $('#lvup');
  if (dn) dn.disabled = S.level <= 0;
  if (upb) upb.disabled = S.level >= MAX_LEVELS - 1;
  const rb = $('#roofbtn');
  if (rb) {
    const lab = 'Telhado: ' + { auto: 'automático (aparece ao subir de andar)', on: 'sempre visível', off: 'oculto' }[W.roofMode];
    rb.classList.toggle('on', W.roofMode === 'on');
    rb.classList.toggle('off', W.roofMode === 'off');
    rb.title = lab; rb.setAttribute('aria-label', lab);
  }
  for (const [id, on] of [['allbtn', W.viewAll], ['planbtn', W.planMode], ['lightsbtn', W.lightsOn], ['realbtn', W.realista]]) { const b = $('#' + id); if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
  const t = S.data.time ?? 13;
  const ti = $('#timeicon');
  const tk = t < 5.5 || t > 19 ? 'moon' : t < 7.5 || t > 17.5 ? 'sunrise' : 'sun';
  if (ti && ti.dataset.k !== tk) { ti.dataset.k = tk; ti.replaceChildren(icon(tk)); }
  const tr = $('#timerange');
  if (tr && +tr.value !== t) tr.value = t;
}

function setWallMode(m) { W.wallMode = m; updateCutaway(true); refreshTop(); }
function cycleRoof() { W.roofMode = { auto: 'on', on: 'off', off: 'auto' }[W.roofMode]; updateVisibility(); refreshTop(); }

export function changeLevel(d) {
  const L = clamp(S.level + d, 0, MAX_LEVELS - 1);
  if (L === S.level) return;
  S.level = L;
  getLevel(L);
  setLevelCamera(L);
  rebuildGrid();
  sync();
  refreshTop();
  setSelection(null);
  renderProps(null);
  toast(LEVEL_NAMES[L]);
}

export function setMode(m) {
  if (m === 'photo') { openPhotoModal(); return; }
  if (m === 'walk') { pickWalkStart(); return; }
  cancelWalkPick();
  U.mode = m;
  document.body.dataset.mode = m;
  if (m === 'build') pickBuildTool(U.buildTool === 'stairs' ? 'select' : U.buildTool);
  else if (m === 'paint') setTool('paint');
  else setTool('select');
  renderPanel();
  refreshTop();
}

// ---------- Barra lateral (ferramentas de construção) ----------
// agrupadas: selecionar | estrutura | aberturas e cobertura | demolir ('-' = divisória)
const BUILD_TOOLS = [
  ['select', 'select', 'Selecionar', 'Selecionar e mover', 'V'], '-',
  ['room', 'room', 'Cômodo', 'Cômodo: paredes e piso de uma vez', 'C'],
  ['wall', 'wall', 'Parede', 'Parede', 'P'],
  ['floor', 'floor', 'Piso', 'Piso', 'F'], '-',
  ['door', 'door', 'Portas', 'Portas e vãos', 'O'],
  ['window', 'window', 'Janelas', 'Janelas', 'J'],
  ['stairs', 'stairs', 'Escadas', 'Escadas', ''],
  ['roof', 'roof', 'Telhado', 'Telhado', 'T'], '-',
  ['erase', 'erase', 'Marreta', 'Marreta: demolir', ''],
];
function buildToolbar() {
  const tb = $('#toolbar');
  tb.innerHTML = '';
  tb.setAttribute('role', 'toolbar');
  tb.setAttribute('aria-label', 'Ferramentas de construção');
  tb.setAttribute('aria-orientation', 'vertical');
  for (const t of BUILD_TOOLS) {
    if (t === '-') { tb.append(h('div', { class: 'tool-sep', role: 'separator' })); continue; }
    const [id, ic, label, desc, k] = t;
    tb.append(h('button', { class: 'tool' + (id === 'erase' ? ' danger' : ''), 'data-tool': id, title: desc + (k ? ` (${k})` : ''), 'aria-label': desc, 'aria-keyshortcuts': k || undefined, onclick: () => { if (U.mode !== 'build') setMode('build'); pickBuildTool(id); } }, h('span', {}, icon(ic, 21)), h('small', {}, label)));
  }
}

export function pickBuildTool(id) {
  U.buildTool = id;
  if (id === 'door') { if ((OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening])?.kind !== 'door') T.opts.opening = 'porta'; setTool('opening'); }
  else if (id === 'window') { if ((OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening])?.kind !== 'window') T.opts.opening = 'janela'; setTool('opening'); }
  else if (id === 'stairs') { setTool('select'); }
  else setTool(id);
  $$('#toolbar .tool').forEach((b) => { b.classList.toggle('on', b.dataset.tool === id); b.setAttribute('aria-pressed', b.dataset.tool === id); });
  renderPanel();
}

// ---------- Painel inferior ----------
function renderPanel() {
  const p = $('#panel');
  p.innerHTML = '';
  if (U.mode === 'buy') return renderCatalog(p);
  if (U.mode === 'paint') return renderPaint(p);
  const t = U.buildTool;
  const title = (s, extra) => h('div', { class: 'ptitle' }, h('b', {}, s), extra || '');
  if (t === 'select') {
    p.append(title('Selecionar', h('span', { class: 'muted' }, ' — clique em paredes, portas, telhados ou objetos para editar. Arraste objetos para mover.')),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: () => setMode('buy') }, icon('buy', 16), 'Catálogo de móveis'),
        h('button', { class: 'btn', onclick: () => openPhotoModal() }, icon('photo', 16), 'Criar objeto com foto'),
        h('button', { class: 'btn', onclick: () => openPlanModal() }, icon('plan', 16), 'Planta baixa (decalque / IA)')));
  } else if (t === 'wall' || t === 'room') {
    p.append(title(t === 'wall' ? 'Parede' : 'Cômodo', h('span', { class: 'muted' }, t === 'wall' ? ' — arraste no chão. Encaixa na grade e em ângulos de 45°.' : ' — arraste um retângulo: cria paredes e piso.')));
    const styles = [['parede', 'Parede'], ['meia', 'Meia parede'], ['mureta', 'Mureta'], ['vidro', 'Vidro'], ['cerca', 'Cerca'], ['guarda', 'Guarda-corpo']];
    const row = h('div', { class: 'row wrap' },
      h('div', { class: 'seg' }, ...styles.map(([v, s]) => h('button', { class: T.opts.wallStyle === v ? 'on' : '', onclick: () => { T.opts.wallStyle = v; T.opts.wallHCm = 0; renderPanel(); } }, s))),
      gridSeg());
    p.append(row);
    // medidas exatas
    const changed = () => bus.emit('tool-opts');
    const defH = Math.round(defaultVisibleH(T.opts.wallStyle) * 100);
    const meas = h('div', { class: 'measures' }, h('span', { class: 'sub' }, 'Medidas exatas'));
    if (t === 'wall') {
      const dirs = [[0, '→'], [90, '↓'], [180, '←'], [270, '↑'], [45, '↘'], [135, '↙'], [225, '↖'], [315, '↗']];
      meas.append(
        cmField('Comprimento', T.opts.wallLenCm, (v) => { T.opts.wallLenCm = v; changed(); }, 'livre'),
        T.opts.wallLenCm > 0 ? h('div', { class: 'field' }, h('span', {}, 'Direção (R gira)'), h('div', { class: 'seg small' }, ...dirs.map(([d, a]) => h('button', { class: T.opts.wallDir === d ? 'on' : '', title: d + '°', onclick: () => { T.opts.wallDir = d; changed(); } }, a)))) : ''); // append(null) escreveria "null" na tela
    } else {
      meas.append(
        cmField('Largura', T.opts.roomWCm, (v) => { T.opts.roomWCm = v; changed(); }, 'livre'),
        h('span', { class: 'times' }, '×'),
        cmField('Profundidade', T.opts.roomDCm, (v) => { T.opts.roomDCm = v; changed(); }, 'livre'));
      if (T.opts.roomWCm > 0 && T.opts.roomDCm > 0) meas.append(h('span', { class: 'pval' }, ((T.opts.roomWCm * T.opts.roomDCm) / 10000).toFixed(2).replace('.', ',') + ' m²'));
    }
    meas.append(
      cmField('Altura', T.opts.wallHCm, (v) => { T.opts.wallHCm = Math.min(v, 300); if (v > 300) toast('Altura máxima por andar: 300 cm (pé-direito). Para mais, use dois andares.', 'warn'); changed(); }, String(defH)),
      cmField('Espessura', T.opts.wallTCm, (v) => { T.opts.wallTCm = v || 15; changed(); }, '15'));
    const exact = t === 'wall' ? T.opts.wallLenCm > 0 : T.opts.roomWCm > 0 && T.opts.roomDCm > 0;
    if (exact || T.opts.wallHCm > 0) meas.append(h('button', { class: 'btn mini', onclick: () => { T.opts.wallLenCm = T.opts.roomWCm = T.opts.roomDCm = T.opts.wallHCm = 0; T.opts.wallTCm = 15; changed(); } }, 'Limpar'));
    meas.append(h('span', { class: 'muted small mhint' }, exact ? 'Clique no terreno para colocar com essas medidas.' : 'Deixe em branco para desenhar arrastando. Preencha para medidas exatas.'));
    p.append(meas);
    const cols = h('div', { class: 'cols' });
    cols.append(h('div', {}, h('div', { class: 'sub' }, 'Revestimento das paredes'), matPicker(['wall', 'any'], () => T.opts.wallSpec, (s) => { T.opts.wallSpec = s; renderPanel(); })));
    if (t === 'room') cols.append(h('div', {}, h('div', { class: 'sub' }, 'Piso do cômodo'), matPicker(['floor', 'any'], () => T.opts.roomFloor, (s) => { T.opts.roomFloor = s; renderPanel(); })));
    p.append(cols);
  } else if (t === 'floor') {
    const brush = T.opts.floorMode !== 'retangulo';
    p.append(title('Piso', h('span', { class: 'muted' }, brush
      ? ' — segure o botão e passe o mouse para colocar piso, em quadradinhos do tamanho da grade · Shift+clique preenche o cômodo inteiro. Também serve para calçadas e quintal.'
      : ' — arraste para cobrir uma área · Shift+clique preenche o cômodo inteiro. Também serve para calçadas e quintal.')),
      h('div', { class: 'row' }, h('div', { class: 'seg' },
        h('button', { class: brush ? 'on' : '', title: 'Pinta por onde o mouse passa (botão apertado)', onclick: () => { T.opts.floorMode = 'pincel'; renderPanel(); } }, 'Pincel'),
        h('button', { class: !brush ? 'on' : '', title: 'Arraste para cobrir um retângulo', onclick: () => { T.opts.floorMode = 'retangulo'; renderPanel(); } }, 'Retângulo'))),
      h('div', { class: 'row' }, h('div', { class: 'seg' },
        h('button', { class: !T.opts.floorErase ? 'on' : '', onclick: () => { T.opts.floorErase = false; renderPanel(); } }, 'Aplicar'),
        h('button', { class: T.opts.floorErase ? 'on' : '', onclick: () => { T.opts.floorErase = true; renderPanel(); } }, 'Apagar')), gridSeg()),
      matPicker(['floor', 'any'], () => T.opts.floorSpec, (s) => { T.opts.floorSpec = s; T.opts.floorErase = false; renderPanel(); }));
  } else if (t === 'door' || t === 'window') {
    const kind = t === 'door' ? 'door' : 'window';
    p.append(title(t === 'door' ? 'Portas' : 'Janelas', h('span', { class: 'muted' }, ' — passe o mouse sobre uma parede e clique. Depois clique na abertura para mudar medidas e cores.')));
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
    if (mine.length) {
      p.append(h('div', { class: 'sub' }, kind === 'door' ? 'Minhas portas' : 'Minhas janelas'),
        h('div', { class: 'items' }, ...mine.map(([id, d]) => openCard(id, d, true))));
    }
    // medidas antes de colocar (valem para o tipo escolhido)
    const cur = (OPENINGS[T.opts.opening] || S.data.opendefs?.[T.opts.opening]);
    if (cur?.kind === kind) {
      const type = T.opts.opening;
      const custom = T.opts.openSize[type] || {};
      const setSz = (k, v) => { const o = { ...(T.opts.openSize[type] || {}) }; if (v !== null && (v > 0 || k === 'sill')) o[k] = v; else delete o[k]; T.opts.openSize[type] = o; renderPanel(); };
      const meas = h('div', { class: 'measures' }, h('span', { class: 'sub' }, 'Medidas de ' + cur.name.toLowerCase()),
        cmField('Largura', custom.w ? Math.round(custom.w * 100) : 0, (v) => setSz('w', v / 100), String(Math.round(cur.w * 100))),
        h('span', { class: 'times' }, '×'),
        cmField('Altura', custom.h ? Math.round(custom.h * 100) : 0, (v) => setSz('h', v / 100), String(Math.round(cur.h * 100))));
      if (kind === 'window') {
        const sillIn = cmField('Peitoril', custom.sill !== undefined ? Math.round(custom.sill * 100) : null, (v) => setSz('sill', v === null ? null : v / 100), String(Math.round((cur.sill || 0) * 100)), true);
        meas.append(sillIn);
      }
      if (Object.keys(custom).length) meas.append(h('button', { class: 'btn mini', onclick: () => { delete T.opts.openSize[type]; renderPanel(); } }, 'Medida padrão'));
      meas.append(h('span', { class: 'muted small mhint' }, cur.empty ? 'O vão livre pode ir até o teto. Depois de colocado, clique nele para ajustar.' : 'Vale para as próximas que você colocar. Depois de colocada, clique nela para ajustar.'));
      p.append(meas);
    }
  } else if (t === 'stairs') {
    p.append(title('Escadas', h('span', { class: 'muted' }, ' — coloque no andar de baixo; o piso de cima é aberto automaticamente. Depois suba de andar (▲).')));
    p.append(h('div', { class: 'items' }, ...ITEMS.filter((i) => i.cat === 'estrutura').map((d) => itemButton(d))));
  } else if (t === 'roof') {
    const r = T.opts.roof;
    p.append(title('Telhado', h('span', { class: 'muted' }, ' — arraste sobre a casa no andar mais alto, ou use o automático.')),
      h('div', { class: 'row wrap' },
        h('div', { class: 'seg' }, ...Object.entries(ROOF_STYLES).map(([v, s]) => h('button', { class: r.style === v ? 'on' : '', onclick: () => { r.style = v; renderPanel(); } }, s))),
        h('label', { class: 'field inline' }, h('span', {}, `Inclinação ${r.pitch}°`), h('input', { type: 'range', min: 10, max: 55, value: r.pitch, oninput: (e) => { r.pitch = +e.target.value; e.target.previousSibling.textContent = `Inclinação ${r.pitch}°`; } })),
        h('label', { class: 'field inline' }, h('span', {}, `Beiral ${Math.round(r.o * 100)} cm`), h('input', { type: 'range', min: 0, max: 1.2, step: 0.05, value: r.o, oninput: (e) => { r.o = +e.target.value; e.target.previousSibling.textContent = `Beiral ${Math.round(r.o * 100)} cm`; } })),
        h('button', { class: 'btn primary', onclick: () => { if (autoRoof()) { W.roofMode = 'on'; updateVisibility(); refreshTop(); toast('Telhado criado! Use 🏠 no topo para mostrar/ocultar.', 'ok'); } else toast('Não há paredes para cobrir.', 'warn'); } }, icon('sparkles', 16), 'Telhado automático')),
      matPicker(['roof'], () => r.mat, (s) => { r.mat = s; renderPanel(); }));
  } else if (t === 'erase') {
    p.append(title('Marreta', h('span', { class: 'muted' }, ' — clique em algo para demolir, ou arraste um retângulo para limpar uma área inteira do andar atual.')));
  }
}

function itemButton(d) {
  const img = h('img', { alt: '' });
  thumbFor(d.id, img);
  const del = d.custom ? h('span', { class: 'idel', title: 'Excluir do catálogo', onclick: async (e) => {
    e.stopPropagation();
    const id = d.id.slice(2);
    const used = S.data.objects.filter((o) => o.type === d.id).length;
    if (!(await confirmBox(`Excluir "${d.name}" do catálogo${used ? ` e ${used} cópia(s) na casa` : ''}?`))) return;
    edit((dd) => { delete dd.custom[id]; dd.objects = dd.objects.filter((o) => o.type !== d.id); });
    renderPanel();
  } }, icon('close', 12)) : null;
  return h('button', { class: 'item', title: d.name, onclick: () => setTool('place', { type: d.id }) },
    h('div', { class: 'ithumb' }, img), h('div', { class: 'iname' }, d.name), h('div', { class: 'isize' }, `${Math.round(d.w * 100)}×${Math.round(d.d * 100)}×${Math.round(d.h * 100)}`), del);
}

function renderCatalog(p) {
  const cats = h('div', { class: 'cats' }, ...CATS.map((c) => h('button', { class: 'cat' + (U.cat === c.id ? ' on' : ''), 'aria-pressed': U.cat === c.id, onclick: () => { U.cat = c.id; U.search = ''; renderPanel(); } }, h('span', {}, icon(c.id, 17)), h('small', {}, c.name))));
  const search = h('input', { class: 'search', placeholder: 'Buscar móveis…', type: 'search', 'aria-label': 'Buscar móveis', value: U.search, oninput: (e) => { U.search = e.target.value; clearTimeout(U.st); U.st = setTimeout(() => { renderPanel(); const s = $('#panel .search'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 200); } });
  let list;
  const customs = Object.values(S.data.custom).map((c) => objectDef('c:' + c.id)).filter(Boolean);
  if (U.search) {
    const q = U.search.toLowerCase();
    list = [...ITEMS, ...customs].filter((d) => d.name.toLowerCase().includes(q));
  } else list = U.cat === 'meus' ? customs : ITEMS.filter((i) => i.cat === U.cat);
  const items = h('div', { class: 'items' }, ...list.map(itemButton));
  if (U.cat === 'meus' && !U.search) items.prepend(h('button', { class: 'item add', onclick: () => openPhotoModal() }, h('div', { class: 'ithumb emoji' }, icon('photo', 34)), h('div', { class: 'iname' }, 'Criar com foto'), h('div', { class: 'isize' }, 'novo objeto')));
  p.append(h('div', { class: 'catalog' }, cats, h('div', { class: 'catmain' }, search, items)));
}

function renderPaint(p) {
  const s = T.opts.paint;
  p.append(h('div', { class: 'ptitle' }, h('b', {}, 'Pintar'), h('span', { class: 'muted' }, ' — clique numa parede, piso, objeto, porta ou telhado · Shift = cômodo inteiro · Alt+clique = conta-gotas')),
    h('div', { class: 'row' }, h('div', { class: 'cur-swatch', style: swatchStyle(s) }), h('span', {}, `${texInfo(s.t).name} · ${s.c}`)),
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
  const texs = Object.entries(TEX).filter(([, d]) => kinds.includes(d.kind) || d.kind === 'any').map(([id, d]) => [id, d]);
  const customs = Object.entries(S.data.textures).filter(([, d]) => kinds.includes(d.kind) || kinds.includes('any') || d.kind === 'any');
  const tx = h('div', { class: 'texs' });
  for (const [id, d] of [...texs, ...customs]) {
    const sp = { t: id, c: id === spec.t ? spec.c : d.color || '#ffffff' };
    tx.append(h('button', { class: 'tex' + (spec.t === id ? ' on' : ''), title: d.name, onclick: () => set({ t: id, c: id === spec.t ? spec.c : d.color || '#ffffff' }) },
      h('span', { class: 'tsw', style: swatchStyle(sp) }), h('small', {}, d.name)));
  }
  tx.append(h('button', { class: 'tex add', title: 'Criar textura a partir de foto', onclick: () => openPhotoModal() }, h('span', { class: 'tsw emoji' }, '📷'), h('small', {}, 'De foto')));
  const pal = h('div', { class: 'palette' }, ...PALETTE.map((c) => h('button', { class: 'pc' + (spec.c?.toLowerCase() === c ? ' on' : ''), style: { background: c }, title: c, onclick: () => set({ ...spec, c }) })),
    h('label', { class: 'pc custom', title: 'Outra cor', 'aria-label': 'Escolher outra cor' }, icon('plus', 14), h('input', { type: 'color', value: spec.c || '#ffffff', onchange: (e) => { pushRecent(e.target.value); set({ ...spec, c: e.target.value }); } })));
  wrap.append(tx, pal, h('div', { class: 'row wrap' }, hexField(spec.c, (c) => set({ ...spec, c })), recentRow((c) => set({ ...spec, c }), spec.c)));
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
    ...rec.map((c) => h('button', { class: 'pc' + (cur?.toLowerCase() === c ? ' on' : ''), style: { background: c }, title: c.toUpperCase(), onclick: () => onPick(c) })));
}

// ---------- Campo de medida (cm) com controle deslizante ----------
function measure(label, valM, minM, maxM, onSet, opts = {}) {
  const cm = (v) => Math.round(v * 100);
  const num = h('input', { type: 'number', class: 'cm-in', min: cm(minM), max: cm(maxM), step: opts.step || 1, value: cm(valM), 'aria-label': label + (opts.unit === 'graus' ? ' em graus' : ' em centímetros') });
  const rng = h('input', { type: 'range', min: minM, max: maxM, step: 0.01, value: valM, 'aria-label': label });
  const set = (vM) => { const v = clamp(vM, minM, maxM); num.value = cm(v); rng.value = v; onSet(v); };
  num.addEventListener('change', () => { const v = parseFloat(String(num.value).replace(',', '.')); if (Number.isFinite(v)) set(v / 100); });
  num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); e.stopPropagation(); });
  rng.addEventListener('input', () => { num.value = cm(+rng.value); });
  rng.addEventListener('change', () => set(+rng.value));
  return h('div', { class: 'measure' },
    h('div', { class: 'row between' }, h('span', { class: 'plabel' }, label), h('span', { class: 'cm-wrap' }, num, h('span', { class: 'muted small' }, opts.unit || 'cm'))),
    opts.noSlider ? null : rng);
}
// campo numérico simples para o painel inferior (cm); 0/vazio = automático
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

// ---------- Painel de propriedades ----------
function colorRow(label, value, onPick) {
  const inp = h('input', { type: 'color', value: value || '#ffffff', onchange: (e) => { pushRecent(e.target.value); onPick(e.target.value); } });
  const quick = h('div', { class: 'quick' }, ...PALETTE.filter((_, i) => i % 3 === 0).map((c) => h('button', { class: 'pc mini', style: { background: c }, title: c.toUpperCase(), onclick: () => onPick(c) })));
  return h('div', { class: 'prop-color' }, h('div', { class: 'row' }, h('span', { class: 'plabel' }, label), inp), quick, hexField(value, onPick), recentRow(onPick, value));
}

// Tamanho do quadrado da grade (encaixe de paredes, cômodos e pisos). Alt continua livre (5 cm).
const GRID_STEPS = [[1, '1 m'], [0.5, '50 cm'], [0.25, '25 cm'], [0.1, '10 cm']];
function gridSeg() {
  return h('div', { class: 'row', role: 'group', 'aria-label': 'Tamanho da grade' }, h('span', { class: 'muted' }, 'Grade'),
    h('div', { class: 'seg' }, ...GRID_STEPS.map(([v, s]) => h('button', {
      class: W.gridStep === v ? 'on' : '', 'aria-pressed': W.gridStep === v ? 'true' : 'false', title: `Encaixar a cada ${s}`,
      onclick: () => { setGridStep(v); renderPanel(); },
    }, s))));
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
  const inp = h('input', { type: 'range', min, max, step, value: val, oninput: (e) => { span.textContent = fmt(+e.target.value); onChange(+e.target.value, false); }, onchange: (e) => onChange(+e.target.value, true) });
  return h('div', { class: 'prop-slider' }, h('div', { class: 'row between' }, h('span', { class: 'plabel' }, label), span), inp);
}

export function renderProps(sel) {
  const p = $('#props');
  p.innerHTML = '';
  if (!sel) { p.classList.remove('open'); return; }
  p.classList.add('open');
  const head = (title, ic) => h('div', { class: 'props-head' }, icon(ic, 18), h('b', {}, title), h('button', { class: 'icon-btn', title: 'Fechar (Esc)', 'aria-label': 'Fechar painel', onclick: () => { setSelection(null); renderProps(null); } }, icon('close', 18)));
  if (sel.kind === 'group') {
    // vários itens: agem como uma coisa só
    const objs = sel.ids.map((id) => findObj(id)).filter(Boolean);
    if (!objs.length) return renderProps(null);
    p.append(head(`${objs.length} itens selecionados`, 'select'));
    p.append(h('div', { class: 'muted small' }, 'Arraste qualquer um deles para mover o grupo inteiro. Setas movem 5 cm (Shift 25 cm). Shift + clique põe ou tira um item.'));
    p.append(h('div', { class: 'row wrap' },
      h('button', { class: 'btn', title: 'Girar o grupo 90° (R)', onclick: () => rotateGroup(sel.ids, Math.PI / 2) }, icon('rotR', 16), '90°'),
      h('button', { class: 'btn', title: 'Girar o grupo 15° (Shift+R)', onclick: () => rotateGroup(sel.ids, Math.PI / 12) }, icon('rotR', 16), '15°'),
      h('button', { class: 'btn', title: 'Duplicar o grupo (Ctrl+D)', onclick: () => duplicateSel() }, icon('copy', 16), 'Duplicar'),
      h('button', { class: 'btn danger', title: 'Apagar o grupo (Del)', 'aria-label': 'Apagar o grupo (Del)', onclick: () => deleteThing(sel) }, icon('trash', 16))));
    const names = {};
    for (const o of objs) { const n = objectDef(o)?.name || o.type; names[n] = (names[n] || 0) + 1; }
    p.append(h('ul', { class: 'group-list' }, ...Object.entries(names).map(([n, c]) => h('li', {}, c > 1 ? `${c} × ${n}` : n))));
    return;
  }
  if (sel.kind === 'object') {
    const o = findObj(sel.id);
    if (!o) return renderProps(null);
    const def = objectDef(o);
    if (!def) return;
    const colors = { ...def.colors, ...(o.colors || {}) };
    const upd = (fn, hist = true) => (hist ? edit : (f) => { f(S.data); sync(); })((d) => fn(d.objects.find((x) => x.id === o.id)));
    p.append(head(def.name, 'buy'));
    // ordem do painel: ações rápidas → medidas → cores (o que mais se usa fica no alto)
    const colorBlock = () => {
      p.append(h('div', { class: 'sub psec' }, 'Cores'));
      (def.slots || []).slice(0, 3).forEach((s, i) => {
        const k = 'abc'[i];
        p.append(colorRow(s, colors[k], (c) => { upd((x) => { x.colors = { ...(x.colors || {}), [k]: c }; }); renderProps(sel); }));
        const curMat = o.mats?.[k] ?? def.mats?.[k] ?? null;
        if (!o.type.startsWith('c:')) p.append(matStrip(s, curMat === 'liso' ? null : curMat, (id) => {
          upd((x) => {
            if (id) { x.mats = { ...(x.mats || {}), [k]: id }; x.colors = { ...(x.colors || {}), [k]: TEX[id].color }; }
            else if (def.mats?.[k]) x.mats = { ...(x.mats || {}), [k]: 'liso' }; // tira o material padrão do item
            else if (x.mats) { delete x.mats[k]; if (!Object.keys(x.mats).length) delete x.mats; }
          });
          renderProps(sel);
        }));
      });
      if (!def.slots?.length) p.append(colorRow('Cor', colors.a, (c) => { upd((x) => { x.colors = { ...(x.colors || {}), a: c }; }); renderProps(sel); }));
    };
    // opções liga/desliga do item (ex.: cortina fechada)
    for (const tg of def.toggles || []) p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!o[tg.key], onchange: (e) => upd((x) => { if (e.target.checked) x[tg.key] = true; else delete x[tg.key]; }) }), tg.label));
    const turn = (a) => rotateObject(o.id, a);
    p.append(h('div', { class: 'row wrap' },
      h('button', { class: 'btn', title: def.span ? 'Esticar entre as outras duas paredes' : 'Girar 90° (R)', onclick: () => turn(Math.PI / 2) }, icon('rotR', 16), '90°'),
      def.span ? h('button', { class: 'btn', title: 'Girar 45°: na diagonal, de canto a canto (R)', onclick: () => turn(Math.PI / 4) }, icon('rotR', 16), '45°') : h('button', { class: 'btn', title: 'Girar 15° (Shift+R)', onclick: () => turn(Math.PI / 12) }, icon('rotR', 16), '15°'),
      h('button', { class: 'btn', title: 'Duplicar (Ctrl+D)', onclick: () => duplicateSel() }, icon('copy', 16), 'Duplicar'),
      h('button', { class: 'btn danger', title: 'Apagar (Del)', 'aria-label': 'Apagar (Del)', onclick: () => deleteThing(sel) }, icon('trash', 16))));
    if (def.span) {
      p.append(h('div', { class: 'sub psec' }, 'Medidas'));
      if (o.free) {
        p.append(h('div', { class: 'muted small' }, 'Não há duas paredes na direção da rede, então ela está num suporte de madeira. Arraste para perto de duas paredes paralelas (1,6 a 6 m entre elas) ou gire com R.'));
        p.append(measure('Comprimento do suporte', o.len || 3, 2.4, 4.5, (v) => upd((x) => { x.len = v; })));
      } else {
        p.append(h('div', { class: 'row between' }, h('span', { class: 'plabel' }, 'Distância entre as paredes'), h('b', {}, `${Math.round((o.len || 3) * 100)} cm`)));
        p.append(h('div', { class: 'muted small' }, 'A rede se ajusta sozinha às paredes. Arraste para mudar de lugar; R troca para as outras duas paredes.'));
      }
      p.append(measure('Altura dos ganchos', o.hy || 1.75, 1.2, 2.6, (v) => upd((x) => { x.hy = v; })));
      p.append(measure('Largura do pano', o.wd || 0.95, 0.4, 1.6, (v) => upd((x) => { x.wd = v; })));
      colorBlock();
      return;
    }
    const s = o.s || [1, 1, 1];
    const dims = [def.w, def.h, def.d];
    const setDim = (i, v) => upd((x) => {
      const ns = [...(x.s || [1, 1, 1])];
      const k = Math.max(0.02, v / dims[i]);
      if (U.lockProp) { const f = k / ns[i]; for (let j = 0; j < 3; j++) ns[j] = Math.max(0.02, ns[j] * f); } else ns[i] = k;
      x.s = ns;
    });
    p.append(h('div', { class: 'row between psec' }, h('span', { class: 'sub' }, 'Medidas reais'),
      h('label', { class: 'chk small' }, h('input', { type: 'checkbox', checked: !!U.lockProp, onchange: (e) => { U.lockProp = e.target.checked; } }), 'manter proporção')));
    p.append(measure('Largura', dims[0] * s[0], 0.02, 12, (v) => { setDim(0, v); renderProps(sel); }));
    p.append(measure('Profundidade', dims[2] * s[2], 0.02, 12, (v) => { setDim(2, v); renderProps(sel); }));
    p.append(measure('Altura', dims[1] * s[1], 0.02, 6, (v) => { setDim(1, v); renderProps(sel); }));
    if (def.stairs === 'reta') {
      // degraus automáticos: o número vem da altura, o piso vem da profundidade
      const H = dims[1] * s[1], D = dims[2] * s[2];
      const pl = stairPlan(H, D);
      const info = h('div', { class: 'stair-info ' + pl.status },
        h('b', {}, `${pl.n} degraus`),
        h('span', {}, ` · espelho ${(pl.rise * 100).toFixed(1).replace('.', ',')} cm · piso ${(pl.run * 100).toFixed(1).replace('.', ',')} cm`),
        h('div', { class: 'small' }, (pl.status === 'ok' ? 'Confortável.' : 'Atenção: ') + (pl.status === 'ok' ? '' : pl.msg)),
        h('button', { class: 'btn mini', title: 'Ajusta a profundidade para um piso de ~28 cm', onclick: () => { upd((x) => { const ns = [...(x.s || [1, 1, 1])]; ns[2] = Math.max(0.02, stairIdealDepth(H) / dims[2]); x.s = ns; }); renderProps(sel); } }, 'Profundidade ideal'));
      p.append(info);
    }
    p.append(measure('Altura do chão', o.y || 0, 0, LEVEL_H - 0.05, (v) => upd((x) => { x.y = v; })));
    // passa pelo rotateObject para respeitar a regra de não atravessar paredes
    p.append(measure('Rotação', (((deg(o.rot || 0) % 360) + 360) % 360) / 100, 0, 3.59, (v) => { rotateObject(o.id, rad(Math.round(v * 100)) - (o.rot || 0)); renderProps(sel); }, { unit: 'graus', noSlider: true }));
    p.append(h('div', { class: 'row wrap' }, h('button', { class: 'btn mini', onclick: () => { upd((x) => { delete x.s; }); renderProps(sel); } }, 'Tamanho original')));
    colorBlock();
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
      p.append(h('div', { class: 'row wrap' }, fileIn,
        h('button', { class: 'btn', title: 'Usa uma foto como tecido/acabamento principal deste móvel', onclick: () => fileIn.click() }, icon('photo', 16), 'Tecido/acabamento de foto'),
        o.tex ? h('button', { class: 'btn', onclick: () => upd((x) => { delete x.tex; }) }, 'Remover') : null));
    }
    if (S.data.levels.length > 1 || S.level > 0) p.append(h('div', { class: 'row wrap' },
      h('button', { class: 'btn', onclick: () => upd((x) => { x.level = Math.max(0, x.level - 1); }) }, icon('down', 16), 'Andar de baixo'),
      h('button', { class: 'btn', onclick: () => { upd((x) => { x.level = Math.min(MAX_LEVELS - 1, x.level + 1); getLevel(x.level); }); } }, icon('up', 16), 'Andar de cima')));
  } else if (sel.kind === 'wall') {
    const f = findWall(sel.id);
    if (!f) return renderProps(null);
    const w = f.wall;
    const upd = (fn) => edit((d) => fn(d.levels[f.level].walls.find((x) => x.id === w.id)));
    p.append(head('Parede · ' + fmtM(wallLen(w)), 'wall'));
    const styles = [['parede', 'Parede'], ['vidro', 'Vidro'], ['cerca', 'Cerca'], ['guarda', 'Guarda-corpo']];
    p.append(h('div', { class: 'seg small' }, ...styles.map(([v, s]) => h('button', { class: (w.style || 'parede') === v ? 'on' : '', onclick: () => { upd((x) => { x.style = v; if (v === 'cerca') x.h = 1.1; else if (v === 'guarda') x.h = 1.0; else if (x.h < 2 && v === 'vidro') x.h = WALL_H + BASE; }); renderProps(sel); } }, s))));
    p.append(h('div', { class: 'sub psec' }, 'Medidas'));
    p.append(measure('Comprimento', wallLen(w), 0.1, 40, (v) => upd((x) => {
      const L0 = wallLen(x) || 1, ux = (x.x2 - x.x1) / L0, uz = (x.z2 - x.z1) / L0;
      x.x2 = x.x1 + ux * v; x.z2 = x.z1 + uz * v;
      x.openings = (x.openings || []).filter((o) => o.t + o.w / 2 <= v - 0.02);
    })));
    const st0 = w.style || 'parede';
    p.append(measure('Altura', wallVisibleH(w), 0.2, st0 === 'guarda' || st0 === 'cerca' ? 2.5 : LEVEL_H, (v) => upd((x) => { x.h = heightToWallH(x.style || 'parede', v); })));
    p.append(measure('Espessura', w.t || 0.15, 0.03, 0.6, (v) => upd((x) => { x.t = v; })));
    p.append(h('div', { class: 'muted small' }, 'O comprimento muda a partir da ponta inicial da parede. Portas e janelas que não couberem são removidas.'));
    p.append(colorRow('Lado A', w.a?.c, (c) => { upd((x) => { x.a = { ...(x.a || {}), c }; }); renderProps(sel); }));
    p.append(colorRow('Lado B', w.b?.c, (c) => { upd((x) => { x.b = { ...(x.b || {}), c }; }); renderProps(sel); }));
    p.append(h('div', { class: 'muted small' }, 'Para texturas (tijolo, azulejo…) use o modo Pintar.'));
    p.append(h('button', { class: 'btn danger', onclick: () => deleteThing(sel) }, icon('trash', 16), 'Demolir parede'));
  } else if (sel.kind === 'opening') {
    const f = findWall(sel.id);
    const o = f?.wall.openings.find((x) => x.id === sel.oid);
    if (!o) return renderProps(null);
    const def = openingDef(o.type);
    const len = wallLen(f.wall);
    const upd = (fn) => edit((d) => fn(d.levels[f.level].walls.find((x) => x.id === f.wall.id).openings.find((x) => x.id === o.id)));
    const maxH = (f.wall.h || LEVEL_H + BASE) - BASE;
    p.append(head(def.name, def.kind === 'window' ? 'window' : 'door'));
    p.append(h('div', { class: 'sub psec' }, 'Medidas'));
    p.append(measure('Largura', o.w, 0.3, Math.max(0.3, len - 0.1), (v) => upd((x) => { x.w = v; x.t = clamp(x.t, v / 2 + 0.05, len - v / 2 - 0.05); })));
    p.append(measure('Altura', o.h, 0.2, maxH - (o.sill || 0), (v) => upd((x) => { x.h = v; })));
    if (def.kind === 'window') p.append(measure('Peitoril (do piso)', o.sill || 0, 0, Math.max(0, maxH - o.h), (v) => upd((x) => { x.sill = v; })));
    p.append(measure('Distância do início da parede', o.t - o.w / 2, 0.05, Math.max(0.05, len - o.w - 0.05), (v) => upd((x) => { x.t = v + x.w / 2; })));
    if (def.parts?.length) {
      for (const [k, label] of [['a', 'Cor 1'], ['b', 'Cor 2'], ['c', 'Cor 3']]) p.append(colorRow(label, o.colors?.[k] || def.colors?.[k], (c) => { upd((x) => { x.colors = { ...x.colors, [k]: c }; }); renderProps(sel); }));
    } else p.append(colorRow('Batente/caixilho', o.colors?.a, (c) => { upd((x) => { x.colors = { ...x.colors, a: c }; }); renderProps(sel); }));
    if (!def.parts?.length && def.kind === 'door' && !def.empty) p.append(colorRow('Folha da porta', o.colors?.b, (c) => { upd((x) => { x.colors = { ...x.colors, b: c }; }); renderProps(sel); }));
    for (const tg of def.toggles || []) p.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!o[tg.key], onchange: (e) => { upd((x) => { if (e.target.checked) x[tg.key] = true; else delete x[tg.key]; }); renderProps(sel); } }), tg.label));
    p.append(h('div', { class: 'muted small' }, 'Arraste a abertura com o mouse para deslizar pela parede.'));
    p.append(h('button', { class: 'btn danger', onclick: () => deleteThing(sel) }, icon('trash', 16), 'Remover'));
  } else if (sel.kind === 'roof') {
    const r = findRoof(sel.id);
    if (!r) return renderProps(null);
    const upd = (fn) => edit((d) => fn(d.roofs.find((x) => x.id === r.id)));
    p.append(head('Telhado', 'roof'));
    p.append(h('div', { class: 'seg small' }, ...Object.entries(ROOF_STYLES).map(([v, s]) => h('button', { class: r.style === v ? 'on' : '', onclick: () => { upd((x) => { x.style = v; }); renderProps(sel); } }, s))));
    p.append(slider('Inclinação', r.pitch ?? 30, 5, 60, 1, (v) => v + '°', (v, done) => done && upd((x) => { x.pitch = v; })));
    p.append(slider('Beiral', r.o ?? 0.4, 0, 1.5, 0.05, (v) => Math.round(v * 100) + ' cm', (v, done) => done && upd((x) => { x.o = v; })));
    if (r.style !== 'hip' && r.style !== 'flat') p.append(h('div', { class: 'row wrap' },
      h('button', { class: 'btn', onclick: () => upd((x) => { x.dir = x.dir === 'z' ? 'x' : 'z'; }) }, '↻ Girar cumeeira'),
      r.style === 'shed' ? h('button', { class: 'btn', onclick: () => upd((x) => { x.flip = !x.flip; }) }, '⇅ Inverter caimento') : null));
    p.append(colorRow('Cor do telhado', r.mat?.c, (c) => { upd((x) => { x.mat = { ...x.mat, c }; }); renderProps(sel); }));
    p.append(h('div', { class: 'seg small' }, ...['telha', 'ardosia', 'metal', 'concreto'].map((t) => h('button', { class: r.mat?.t === t ? 'on' : '', onclick: () => { upd((x) => { x.mat = { t, c: TEX[t].color }; }); renderProps(sel); } }, TEX[t].name))));
    p.append(colorRow('Oitão / platibanda', r.wall?.c, (c) => { upd((x) => { x.wall = { t: 'liso', c }; }); renderProps(sel); }));
    p.append(h('button', { class: 'btn danger', onclick: () => deleteThing(sel) }, icon('trash', 16), 'Remover telhado'));
  }
}

export function duplicateSel() {
  const sel = W.selection;
  if (sel?.kind === 'group') {
    const copies = sel.ids.map((id) => findObj(id)).filter(Boolean).map((o) => { const n = JSON.parse(JSON.stringify(o)); n.id = 'o' + uid(); n.x += 0.5; n.z += 0.5; return n; });
    edit((d) => d.objects.push(...copies));
    setSelection({ kind: 'group', ids: copies.map((c) => c.id) });
    renderProps(W.selection);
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
}

// ---------- Menu ----------
function openMenu() {
  const fileIn = h('input', { type: 'file', accept: '.json,.casa,application/json', style: { display: 'none' }, onchange: async () => {
    const f = fileIn.files[0]; if (!f) return;
    try {
      const txt = await f.text();
      const j = JSON.parse(txt);
      if (!j.data) throw new Error('arquivo inválido');
      replaceProject(j.data, j.assets || {});
      afterLoad();
      m.close();
      toast('Projeto aberto!', 'ok');
    } catch (e) { toast('Não consegui abrir este arquivo.', 'error'); }
  } });
  const item = (ic, t, desc, fn) => h('button', { class: 'menu-item', onclick: () => { fn(); } }, h('span', { class: 'mi' }, icon(ic, 19)), h('span', {}, h('b', {}, t), h('small', {}, desc)));
  const body = h('div', { class: 'menu' },
    item('newFile', 'Novo projeto', 'Começar do zero', async () => { if (await confirmBox('Começar um projeto novo? O atual será substituído (salve antes se quiser).')) { replaceProject(newProject()); afterLoad(); m.close(); } }),
    item('house', 'Casa de exemplo', 'Sobrado pronto para explorar', async () => { if (await confirmBox('Carregar a casa de exemplo? O projeto atual será substituído.')) { loadDemo(); afterLoad(); m.close(); } }),
    item('save', 'Salvar arquivo', 'Baixa um .casa.json com tudo (inclusive fotos)', () => { saveFile(); m.close(); }),
    item('open', 'Abrir arquivo', 'Carrega um .casa.json', () => fileIn.click()),
    item('imageDown', 'Exportar imagem', 'PNG da visão atual', () => { savePhoto(); m.close(); }),
    item('box', 'Exportar 3D (.glb)', 'Para Blender, SketchUp, visualizadores 3D', () => { exportGLB(); m.close(); }),
    item('plan', 'Planta baixa', 'Decalque de imagem ou construção com IA', () => { m.close(); openPlanModal(); }),
    item('lot', 'Tamanho do terreno', `Atual: ${S.data.lot.w} × ${S.data.lot.d} m`, async () => { m.close(); lotDialog(); }),
    item('keyboard', 'Ajuda e atalhos', 'Como usar', () => { m.close(); showHelp(); }),
    fileIn);
  const nameIn = h('input', { value: S.data.name, onchange: (e) => edit((d) => { d.name = e.target.value || 'Minha Casa'; }) });
  const m = modal('Menu', h('div', {}, h('label', { class: 'field wide' }, h('span', {}, 'Nome do projeto'), nameIn), body), { cls: 'small' });
}

function lotDialog() {
  const st = { w: S.data.lot.w, d: S.data.lot.d };
  const m = modal('Tamanho do terreno', h('div', {},
    h('div', { class: 'row' },
      h('label', { class: 'field' }, h('span', {}, 'Largura (m)'), h('input', { type: 'number', value: st.w, min: 10, max: 120, onchange: (e) => (st.w = clamp(Math.round(+e.target.value / 2) * 2, 10, 120)) })),
      h('label', { class: 'field' }, h('span', {}, 'Profundidade (m)'), h('input', { type: 'number', value: st.d, min: 10, max: 120, onchange: (e) => (st.d = clamp(Math.round(+e.target.value / 2) * 2, 10, 120)) }))),
    h('div', { class: 'row end' }, h('button', { class: 'btn primary', onclick: () => { edit((d) => { d.lot = { ...st }; }); location.hash = ''; m.close(); toast('Terreno atualizado. Recarregando grade…'); bus.emit('lot'); } }, 'Aplicar'))), { cls: 'small' });
}

function afterLoad() {
  setSelection(null);
  renderProps(null);
  thumbCache.clear();
  setTime(S.data.time ?? 13);
  bus.emit('lot');
  setLevelCamera(0);
  rebuildGrid();
  sync();
  refreshTop();
  renderPanel();
}

export function saveFile() {
  const j = exportProject();
  const blob = new Blob([JSON.stringify(j)], { type: 'application/json' });
  downloadBlob(blob, (S.data.name || 'casa').replace(/[^\wÀ-ú -]/g, '') + '.casa.json');
  toast('Arquivo salvo!', 'ok');
}

function savePhoto() {
  const url = screenshot();
  fetch(url).then((r) => r.blob()).then((b) => downloadBlob(b, (S.data.name || 'casa') + '.png'));
  toast('Foto salva!', 'ok');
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
        h('h3', {}, '🏗️ Construir'),
        h('ul', {},
          h('li', {}, h('b', {}, 'Cômodo'), ': arraste um retângulo — cria paredes e piso de uma vez.'),
          h('li', {}, h('b', {}, 'Parede'), ': arraste para desenhar; encaixa na grade e em 45°. Alt = livre.'),
          h('li', {}, h('b', {}, 'Portas/Janelas'), ': passe o mouse numa parede e clique.'),
          h('li', {}, h('b', {}, 'Andares'), ': ▲ ▼ no topo (ou Page Up/Down). Coloque uma ', h('b', {}, 'escada'), ' no andar de baixo — o piso de cima abre sozinho.'),
          h('li', {}, h('b', {}, 'Telhado'), ': arraste sobre a casa ou use "Telhado automático". Ele aparece ao subir um andar (ou ative 🏠).')),
        h('h3', {}, '🛋️ Mobiliar & 🎨 Pintar'),
        h('ul', {},
          h('li', {}, 'Escolha um item e clique para colocar. Objetos de parede grudam nas paredes; decoração pode ir em cima de mesas.'),
          h('li', {}, 'Clique num objeto para trocar cores, tamanho, altura ou usar uma foto como tecido.'),
          h('li', {}, 'Pintar: clique numa parede (cada lado separado). ', h('b', {}, 'Shift'), ' pinta o cômodo inteiro. ', h('b', {}, 'Alt'), ' copia a cor.'))),
      h('div', {},
        h('h3', {}, '📷 Criar com Foto'),
        h('ul', {},
          h('li', {}, 'Envie uma foto: o fundo é removido e você escolhe o que criar — recorte 3D, volume, móvel do catálogo com as cores da foto, quadro, tapete, textura ou um modelo feito pela IA.'),
          h('li', {}, 'Planta baixa: use uma imagem como decalque ou deixe a IA construir a casa.')),
        h('h3', {}, '⌨️ Atalhos'),
        h('table', { class: 'keys' }, ...[
          ['Botão direito + mouse', 'olhar em volta (estilo jogo)'], ['Espaço + arrastar', 'girar em volta de um ponto'], ['Shift + setas', 'girar / inclinar câmera'], ['Botão do meio / Shift+direito', 'mover câmera'], ['Roda do mouse', 'zoom'],
          ['W A S D / setas', 'andar para onde olha, subindo ou descendo (Shift corre)'], ['Setas com item selecionado', 'mover o item 5 cm (Shift 25 cm, Alt 1 cm)'], ['Arrastar no vazio', 'selecionar vários itens (Shift soma)'], ['Q / E', 'girar câmera'], ['Page Up / Down', 'trocar de andar'],
          ['R / Shift+R', 'girar objeto 90° / 15°'], ['Del', 'apagar seleção'], ['Ctrl+D', 'duplicar'], ['Ctrl+Z / Ctrl+Y', 'desfazer / refazer'],
          ['Esc', 'cancelar / soltar'], ['V P C F O J T', 'ferramentas de construção'], ['1 2 3 4', 'Construir / Mobiliar / Pintar / Foto'], ['H', 'esta ajuda'],
        ].map(([k, v]) => h('tr', {}, h('td', {}, h('kbd', {}, k)), h('td', {}, v)))))),
    h('p', { class: 'muted' }, 'Tudo é salvo automaticamente neste navegador. Use Menu → Salvar arquivo para guardar uma cópia ou levar para outro computador.')), { cls: 'mid' });
}

export { renderPanel, refreshTop };
