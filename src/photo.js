// Janela "Criar com Foto": transforma imagens em objetos 3D, texturas ou plantas
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { S, edit, addAsset, getLevel } from './state.js';
import { h, $, modal, toast, busy, confirmBox } from './dom.js';
import { ITEMS, ITEM_MAP } from './catalog.js';
import { buildCustom } from './objects.js';
import { bus } from './bus.js';
import { uid, loadImage, readFileAsDataURL, clamp, BASE, LEVEL_H, WALL_H } from './util.js';
import { toCanvas, removeBackgroundAuto, dominantColors, traceContour, heightMap, canvasToDataURL, centerSquare, aiRemoveBackground, aiDepth, hasAlpha, cloneCanvas, maskStats } from './imaging.js';
import { aiModelObject, aiFloorPlan, aiAnalyzePhoto, aiBlocked, getProvider, setProvider, getActiveKey, setActiveKey } from './ai.js';
import { TEX, invalidateTexture } from './textures.js';
import { addOpeningDef } from './build.js';
import { T } from './tools.js';
import { icon } from './icons.js';

// Modos que usam o recorte (P.cut): são os que o aviso de "recorte ruim" vale
const CUT_KINDS = ['cutout', 'relief', 'box', 'rug', 'template'];
// modo sugerido pela IA -> modo da janela
const MODE_MAP = { ai: 'ai', opening: 'opening', cutout: 'cutout', panel: 'panel', textura: 'texture', template: 'template', tapete: 'rug' };
const HEX = /^#[0-9a-f]{6}$/i;

const KINDS = [
  { id: 'opening', ic: 'doorClosed', icon: '', name: 'Porta / Janela', desc: 'Modela a porta ou a janela da foto e a coloca no seu catálogo de portas/janelas, para você posicionar em qualquer parede.' },
  { id: 'cutout', ic: 'scissors', icon: '', name: 'Recorte 3D', desc: 'A silhueta da foto vira um objeto com espessura. Ótimo para plantas, luminárias, decoração.' },
  { id: 'relief', ic: 'relief', icon: '', name: 'Volume 3D', desc: 'Dá volume à foto: inflar a silhueta, usar a luz da imagem ou IA de profundidade.' },
  { id: 'template', ic: 'buy', icon: '', name: 'Móvel do catálogo', desc: 'Escolha um móvel base; ele recebe as cores e o tecido da sua foto.' },
  { id: 'box', ic: 'box', icon: '', name: 'Bloco com foto', desc: 'Caixa com a foto na frente: armários, geladeiras, estantes, eletrodomésticos.' },
  { id: 'panel', ic: 'decor', icon: '', name: 'Quadro / Painel', desc: 'Foto emoldurada para pendurar na parede (quadros, pôsteres, TVs).' },
  { id: 'rug', ic: 'floor', icon: '', name: 'Tapete', desc: 'A foto vira um tapete no chão.' },
  { id: 'ai', ic: 'sparkles', icon: '', name: 'Modelar com IA', desc: 'A IA analisa a foto (ou um texto) e monta o objeto em 3D peça por peça.' },
  { id: 'texture', ic: 'wall', icon: '', name: 'Textura', desc: 'Usa a foto como revestimento de parede, piso ou telhado.' },
];

const who = () => (getProvider() === 'gemini' ? 'Gemini' : 'Claude');

// Bloco compartilhado (janela de foto e de planta): provedor + chave. Devolve uma lista de nós.
function aiKeyBlock(onChange) {
  if (window.CASASIM_ONLINE || window.CasaSim?.fakeAI) return [];
  const prov = getProvider();
  const gem = prov === 'gemini';
  const seg = h('div', { class: 'seg ai-prov', role: 'group', 'aria-label': 'Provedor de IA' },
    ...[['gemini', 'Gemini (grátis)'], ['claude', 'Claude (pago)']].map(([v, t]) =>
      h('button', { type: 'button', class: prov === v ? 'on' : '', 'aria-pressed': String(prov === v), onclick: () => { if (prov !== v) { setProvider(v); onChange(); } } }, t)));
  const keyIn = h('input', { type: 'password', value: getActiveKey(), placeholder: gem ? 'AIza...' : 'sk-ant-...', autocomplete: 'off', oninput: (e) => setActiveKey(e.target.value), onchange: (e) => { setActiveKey(e.target.value); onChange(); } });
  const link = h('a', { href: gem ? 'https://aistudio.google.com/apikey' : 'https://console.anthropic.com', target: '_blank', rel: 'noopener' }, gem ? 'aistudio.google.com/apikey' : 'console.anthropic.com');
  return [
    seg,
    h('label', { class: 'field wide' }, h('span', {}, gem ? 'Chave do Gemini' : 'Chave da API do Claude'), keyIn),
    h('div', { class: 'muted small' }, 'Crie a chave em ', link, gem ? ' (sem cartão).' : '.'),
    gem ? h('div', { class: 'muted small' }, 'No plano gratuito o Google pode usar o conteúdo enviado para melhorar seus produtos.') : null,
    h('div', { class: 'muted small' }, 'A chave fica salva só neste navegador e é enviada apenas para ' + (gem ? 'a API do Google.' : 'a API da Anthropic.')),
  ];
}

let P = null;
let tmpN = 0;
const tmpAssets = [];
function tmpAsset(url) { const id = '__tmp' + tmpN++; S.assets[id] = url; tmpAssets.push(id); return id; }

export function openPhotoModal(initialFile) {
  P = {
    src: null, cut: null, bg: 'auto', tol: 42, clean: true, kind: 'cutout', name: 'Meu objeto',
    w: 1, h: 1, d: 0.25, lock: true, wall: false, elev: 1.2, template: 'sofa3', useTex: true, texRepeat: 2,
    reliefMode: 'inflate', boxAll: false, frame: true, texKind: 'wall', texSize: 1, ai: null, text: '', colors: null,
    cutAsset: null, srcAsset: null, depthFn: null,
    // análise por IA: crop = recorte da foto no item escolhido (null = foto inteira); origAsset = asset da foto inteira
    crop: null, origAsset: null, analysis: null, sel: -1, alvo: '', mask: null,
    // porta/janela: openKind 'door' | 'window'; sill = peitoril em metros; openSet = medidas já definidas pela IA/usuário
    openKind: 'door', sill: 0, openSet: false,
  };
  const work = () => P.crop || P.src; // imagem usada daqui em diante (recorte do item, ou a foto inteira)
  const body = h('div', { class: 'photo-grid' });
  const m = modal('Criar objeto a partir de foto', body, { cls: 'wide', sticky: true, onClose: cleanup });
  P.modal = m;

  // ---- coluna esquerda ----
  const left = h('div', { class: 'photo-left' });
  const fileIn = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  const camIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });
  const drop = h('div', { class: 'dropzone' },
    h('div', { class: 'dz-icon' }, icon('photo', 30)),
    h('div', {}, h('b', {}, 'Arraste uma foto aqui'), ' ou ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); fileIn.click(); } }, 'escolha um arquivo')),
    h('div', { class: 'muted' }, 'Também funciona colar (Ctrl+V) · ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); camIn.click(); } }, 'usar câmera')));
  fileIn.onchange = () => fileIn.files[0] && loadFile(fileIn.files[0]);
  camIn.onchange = () => camIn.files[0] && loadFile(camIn.files[0]);
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
  P.onPaste = (e) => { const it = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/')); if (it) loadFile(it.getAsFile()); };
  document.addEventListener('paste', P.onPaste);

  const prevCv = h('canvas', { class: 'cut-preview', width: 300, height: 220 });
  const bgSel = h('div', { class: 'seg' },
    ...[['keep', 'Manter fundo'], ['auto', 'Remover fundo'], ['ai', 'Remover com IA']].map(([v, t]) => h('button', { 'data-v': v, onclick: () => { P.bg = v; refreshBg(); } }, t)));
  const tolIn = h('input', { type: 'range', min: 5, max: 120, value: P.tol, oninput: (e) => { P.tol = +e.target.value; clearTimeout(P.tolT); P.tolT = setTimeout(refreshBg, 120); } });
  const cleanIn = h('input', { type: 'checkbox', checked: true, onchange: (e) => { P.clean = e.target.checked; refreshBg(); } });
  const warnBox = h('div', { class: 'cut-warn', role: 'status', tabindex: '-1', style: { display: 'none' } });
  const bgBox = h('div', { class: 'step', style: { display: 'none' } },
    h('h4', {}, '2 · Fundo'), bgSel,
    h('div', { class: 'row tolrow' }, h('span', { class: 'muted' }, 'Tolerância'), tolIn, h('label', { class: 'chk' }, cleanIn, 'limpar sobras')),
    h('div', { class: 'checker' }, prevCv),
    warnBox,
    h('div', { class: 'swatches', id: 'pcolors' }));

  left.append(h('div', { class: 'step' }, h('h4', {}, '1 · Foto'), drop, fileIn, camIn,
    h('details', { class: 'textonly' }, h('summary', {}, 'Sem foto? Descreva o objeto para a IA'),
      h('textarea', { rows: 2, placeholder: 'Ex.: poltrona de veludo verde-musgo com pés de madeira palito', oninput: (e) => { P.text = e.target.value; } }),
      h('button', { class: 'btn', onclick: () => { P.kind = 'ai'; renderKinds(); renderOpts(); } }, icon('sparkles', 16), 'Usar descrição com IA'))), bgBox);

  // ---- coluna central (tipo + opções) ----
  const mid = h('div', { class: 'photo-mid' });
  const kindsEl = h('div', { class: 'kinds' });
  const optsEl = h('div', { class: 'opts' });
  const anBox = h('div', { class: 'step an-step', style: { display: 'none' } });
  mid.append(anBox, h('div', { class: 'step' }, h('h4', {}, '3 · O que criar?'), kindsEl), h('div', { class: 'step' }, h('h4', {}, '4 · Ajustes'), optsEl));

  // ---- coluna direita (preview 3D) ----
  const right = h('div', { class: 'photo-right' });
  const pv3 = h('div', { class: 'pv3' });
  const createBtn = h('button', { class: 'btn primary big', onclick: create }, '✔ Criar e colocar na casa');
  right.append(h('div', { class: 'step' }, h('h4', {}, 'Pré-visualização 3D'), pv3, h('div', { class: 'muted small' }, 'Arraste para girar · role para zoom')), createBtn);
  body.append(left, mid, right);

  // preview 3D
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.setSize(320, 300);
  r.shadowMap.enabled = true;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  pv3.appendChild(r.domElement);
  const sc = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 320 / 300, 0.01, 100);
  cam.position.set(2, 1.6, 2.6);
  const ctl = new OrbitControls(cam, r.domElement);
  ctl.target.set(0, 0.5, 0);
  ctl.enableDamping = true;
  sc.add(new THREE.HemisphereLight('#ffffff', '#8a8070', 1.4));
  const dl = new THREE.DirectionalLight('#ffffff', 2);
  dl.position.set(3, 5, 4); dl.castShadow = true; sc.add(dl);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: '#e9e4da' }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const holder = new THREE.Group(); sc.add(holder);
  P.pv = { r, sc, cam, ctl, holder, alive: true };
  const anim = () => { if (!P?.pv?.alive) return; ctl.update(); r.render(sc, cam); requestAnimationFrame(anim); };
  anim();

  function renderKinds() {
    // o recorte do fundo só interessa aos modos que usam a silhueta
    bgBox.style.display = CUT_KINDS.includes(P.kind) ? '' : 'none';
    kindsEl.innerHTML = '';
    for (const k of KINDS) {
      kindsEl.append(h('button', { class: 'kind' + (P.kind === k.id ? ' on' : ''), title: k.desc, 'aria-pressed': String(P.kind === k.id), onclick: () => { P.kind = k.id; applyKindDefaults(); renderKinds(); renderOpts(); refreshPreview(); renderAnalysis(); renderWarn(['cutout', 'relief'].includes(k.id)); } },
        h('span', { class: 'ki' }, k.ic ? icon(k.ic, 26) : k.icon), h('span', { class: 'kn' }, k.name)));
    }
    const k = KINDS.find((x) => x.id === P.kind);
    kindsEl.append(h('div', { class: 'kdesc' }, k.desc));
  }

  function num(label, key, step = 1, scale = 100, after) {
    const inp = h('input', { type: 'number', step, value: Math.round(P[key] * scale * 10) / 10, onchange: (e) => { const v = Math.max(key === 'sill' ? 0 : 0.01, +e.target.value / scale); if (P.kind === 'opening') P.openSet = true; setDim(key, v); after?.(); renderOpts(); refreshPreview(); } });
    return h('label', { class: 'field' }, h('span', {}, label), inp);
  }
  function setDim(key, v) {
    const asp = P.cut ? P.cut.width / P.cut.height : 1;
    if (P.lock && ['cutout', 'relief', 'panel', 'rug'].includes(P.kind)) {
      if (key === 'h') { P.h = v; P.w = v * asp; }
      else if (key === 'w') { P.w = v; if (P.kind === 'rug') P.d = v / asp; else P.h = v / asp; }
      else P[key] = v;
    } else P[key] = v;
  }

  function renderOpts() {
    optsEl.innerHTML = '';
    const k = P.kind;
    optsEl.append(h('label', { class: 'field wide' }, h('span', {}, 'Nome'), h('input', { value: P.name, oninput: (e) => (P.name = e.target.value) })));
    if (k === 'opening') {
      optsEl.append(h('div', { class: 'seg', role: 'group', 'aria-label': 'Tipo de abertura' }, ...[['door', 'Porta'], ['window', 'Janela']].map(([v, t]) =>
        h('button', { class: P.openKind === v ? 'on' : '', 'aria-pressed': String(P.openKind === v), onclick: () => { P.openKind = v; if (!P.openSet) openDefaults(); renderOpts(); refreshPreview(); } }, t))));
      optsEl.append(h('div', { class: 'row wrap' }, num('Largura (cm)', 'w'), num('Altura (cm)', 'h'), P.openKind === 'window' ? num('Peitoril (cm)', 'sill') : null));
      optsEl.append(h('div', { class: 'muted small' }, 'A porta/janela vai para "Minhas portas" ou "Minhas janelas" em Construir; o modelo se ajusta a estas medidas.'));
      optsEl.append(...keyField());
      optsEl.append(h('label', { class: 'field wide' }, h('span', {}, 'Descrição extra (opcional)'), h('textarea', { rows: 2, value: P.text, oninput: (e) => (P.text = e.target.value) })));
      if (P.alvo) optsEl.append(h('div', { class: 'muted small' }, 'Item escolhido: ', h('b', {}, P.alvo.split(' — ')[0])));
      optsEl.append(h('button', { class: 'btn primary', disabled: !!aiBlocked(), onclick: runAI }, icon('sparkles', 16), P.ai ? 'Modelar de novo com IA' : 'Modelar com IA'));
      if (P.ai) optsEl.append(h('div', { class: 'muted small' }, `${P.ai.parts.length} peças geradas.`));
    }
    if (k !== 'texture' && k !== 'opening') {
      const dims = h('div', { class: 'row wrap' }, num('Largura (cm)', 'w'), k === 'rug' ? num('Comprimento (cm)', 'd') : num('Altura (cm)', 'h'), k !== 'rug' ? num(k === 'panel' ? 'Espessura (cm)' : 'Profundidade (cm)', 'd') : null);
      optsEl.append(dims);
      if (['cutout', 'relief', 'panel', 'rug'].includes(k)) optsEl.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: P.lock, onchange: (e) => (P.lock = e.target.checked) }), 'manter proporção da foto'));
      if (k !== 'rug') optsEl.append(h('div', { class: 'row wrap' },
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: P.wall, onchange: (e) => { P.wall = e.target.checked; renderOpts(); } }), 'fixar na parede'),
        P.wall ? num('Altura do chão (cm)', 'elev') : null));
    }
    if (k === 'relief') {
      optsEl.append(h('div', { class: 'seg' }, ...[['inflate', 'Inflar silhueta'], ['lum', 'Pela luz da foto'], ['depth', 'IA de profundidade']].map(([v, t]) =>
        h('button', { class: P.reliefMode === v ? 'on' : '', onclick: async () => { P.reliefMode = v; if (v === 'depth') await runDepth(); renderOpts(); refreshPreview(); } }, t))));
      optsEl.append(h('div', { class: 'muted small' }, 'A IA de profundidade (Depth Anything) roda no seu navegador; baixa ~25 MB na primeira vez.'));
    }
    if (k === 'template') {
      const sel = h('select', { onchange: (e) => { P.template = e.target.value; const b = ITEM_MAP[P.template]; P.w = b.w; P.h = b.h; P.d = b.d; renderOpts(); refreshPreview(); } },
        ...ITEMS.filter((i) => !i.stairs).map((i) => h('option', { value: i.id, selected: i.id === P.template }, i.name)));
      optsEl.append(h('label', { class: 'field wide' }, h('span', {}, 'Móvel base'), sel));
      optsEl.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: P.useTex, onchange: (e) => { P.useTex = e.target.checked; refreshPreview(); } }), 'usar a foto como tecido/acabamento principal'));
    }
    if (k === 'box') optsEl.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: P.boxAll, onchange: (e) => { P.boxAll = e.target.checked; refreshPreview(); } }), 'foto também nas laterais'));
    if (k === 'panel') optsEl.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: P.frame, onchange: (e) => { P.frame = e.target.checked; refreshPreview(); } }), 'com moldura'));
    if (k === 'texture') {
      optsEl.append(h('div', { class: 'seg' }, ...[['wall', 'Parede'], ['floor', 'Piso'], ['roof', 'Telhado']].map(([v, t]) => h('button', { class: P.texKind === v ? 'on' : '', onclick: () => { P.texKind = v; renderOpts(); } }, t))));
      optsEl.append(h('label', { class: 'field' }, h('span', {}, 'Cada repetição mede (m)'), h('input', { type: 'number', step: 0.1, value: P.texSize, onchange: (e) => (P.texSize = Math.max(0.1, +e.target.value)) })));
      optsEl.append(h('div', { class: 'muted small' }, 'Dica: fotografe de frente um pedaço do revestimento (azulejo, tijolo, madeira).'));
    }
    if (k === 'ai') {
      optsEl.append(...keyField());
      optsEl.append(h('label', { class: 'field wide' }, h('span', {}, 'Descrição extra (opcional)'), h('textarea', { rows: 2, value: P.text, oninput: (e) => (P.text = e.target.value) })));
      if (P.alvo) optsEl.append(h('div', { class: 'muted small' }, 'Item escolhido: ', h('b', {}, P.alvo.split(' — ')[0])));
      optsEl.append(h('button', { class: 'btn primary', disabled: !!aiBlocked(), onclick: runAI }, icon('sparkles', 16), P.ai ? 'Gerar de novo' : 'Modelar com IA'));
      optsEl.append(h('div', { class: 'muted small' }, 'A IA monta o objeto com até ~140 peças (repetições como vidros e ripas contam como uma só).'));
      if (P.ai) optsEl.append(h('div', { class: 'muted small' }, `${P.ai.parts.length} peças geradas.`));
    }
    // cores
    if (P.colors && k !== 'texture') {
      const lbl = k === 'template' ? (ITEM_MAP[P.template]?.slots || []) : k === 'ai' || k === 'opening' ? ['Material 1', 'Material 2', 'Material 3'] : ['Tom da foto', 'Laterais/moldura'];
      const row = h('div', { class: 'row wrap' });
      ['a', 'b', 'c'].slice(0, Math.max(1, lbl.length)).forEach((s, i) => {
        row.append(h('label', { class: 'field colorf' }, h('span', {}, lbl[i] || s), h('input', { type: 'color', value: P.colors[s], oninput: (e) => { P.colors[s] = e.target.value; refreshPreview(); } })));
      });
      optsEl.append(h('div', { class: 'muted small' }, 'Cores (detectadas na foto — ajuste à vontade):'), row);
    }
  }

  // medidas padrão de porta/janela (m) enquanto o usuário/IA não definiu as suas
  function openDefaults() {
    if (P.openKind === 'window') { P.w = 1.2; P.h = 1.2; P.sill = 1.0; } else { P.w = 0.9; P.h = 2.1; P.sill = 0; }
    P.d = 0.15;
  }

  // provedor + chave (aiKeyBlock); sempre visível, para poder trocar de provedor
  function keyField(fromAnalysis = false) {
    if (fromAnalysis && (P.kind === 'ai' || P.kind === 'opening')) return []; // o painel de ajustes já mostra o campo
    return aiKeyBlock(() => { renderOpts(); renderAnalysis(); renderWarn(); });
  }

  function applyKindDefaults() {
    const asp = P.cut ? P.cut.width / P.cut.height : 1;
    if (P.kind === 'cutout') { P.h = P.h || 1; P.w = P.h * asp; P.d = clamp(P.w * 0.15, 0.03, 0.4); }
    if (P.kind === 'relief') { P.w = P.h * asp; P.d = clamp(P.w * 0.4, 0.05, 1.2); }
    if (P.kind === 'panel') { P.wall = true; P.elev = 1.2; P.h = 0.7; P.w = 0.7 * asp; P.d = 0.04; }
    if (P.kind === 'rug') { P.wall = false; P.w = 2; P.d = 2 / asp; }
    if (P.kind === 'box') { P.d = Math.max(P.d, 0.4); }
    if (P.kind === 'opening' && !P.openSet) openDefaults();
    if (P.kind === 'template') { const b = ITEM_MAP[P.template]; P.w = b.w; P.h = b.h; P.d = b.d; }
    if (P.colors && P.kind !== 'ai' && P.kind !== 'template' && ['cutout', 'relief', 'box', 'panel', 'rug'].includes(P.kind)) P.colors = { a: '#ffffff', b: P.dom[0], c: P.dom[1] };
    if (P.kind === 'template' && P.dom) P.colors = { a: P.useTex ? '#ffffff' : P.dom[0], b: P.dom[1], c: P.dom[2] };
  }

  async function loadFile(f) {
    try {
      const url = await readFileAsDataURL(f);
      const img = await loadImage(url);
      P.src = toCanvas(img, 1024);
      P.srcAsset = P.origAsset = tmpAsset(canvasToDataURL(P.src, 1024));
      P.crop = null; P.analysis = null; P.sel = -1; P.alvo = ''; P.openSet = false;
      P.name = (f.name || 'Meu objeto').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 40) || 'Meu objeto';
      bgBox.style.display = '';
      drop.classList.add('has');
      drop.style.backgroundImage = `url(${url})`;
      P.ai = null; P.depthFn = null;
      await refreshBg();
      P.h = 1;
      applyKindDefaults();
      renderOpts();
      refreshPreview();
      renderAnalysis();
    } catch (e) { toast('Não consegui abrir esta imagem.', 'error'); console.error(e); }
  }

  async function refreshBg() {
    [...bgSel.children].forEach((b) => b.classList.toggle('on', b.dataset.v === P.bg));
    if (!P.src) return;
    const src = work();
    if (P.bg === 'keep') P.cut = cloneCanvas(src);
    else if (P.bg === 'auto') P.cut = removeBackgroundAuto(src, P.tol, P.clean);
    else {
      const b = busy('Removendo fundo com IA…');
      try { P.cut = await aiRemoveBackground(src.toDataURL('image/png'), (m) => b.set(m)); }
      catch (e) { console.error(e); toast('A remoção por IA não está disponível agora (precisa de internet). Usando o modo automático.', 'warn', 5000); P.bg = 'auto'; P.cut = removeBackgroundAuto(src, P.tol, P.clean); [...bgSel.children].forEach((x) => x.classList.toggle('on', x.dataset.v === 'auto')); }
      b.done();
    }
    P.mask = P.bg === 'keep' ? null : maskStats(P.cut);
    P.cutAsset = tmpAsset(canvasToDataURL(P.cut, 768));
    P.dom = dominantColors(P.cut, 3);
    const pc = $('#pcolors', body);
    pc.innerHTML = '';
    P.dom.forEach((c) => pc.append(h('span', { class: 'sw', style: { background: c }, title: c })));
    P.colors = null;
    applyKindDefaults();
    if (!P.colors) P.colors = { a: '#ffffff', b: P.dom[0], c: P.dom[1] };
    P.depthFn = null;
    const ctx = prevCv.getContext('2d');
    ctx.clearRect(0, 0, prevCv.width, prevCv.height);
    const s = Math.min(prevCv.width / P.cut.width, prevCv.height / P.cut.height);
    ctx.drawImage(P.cut, (prevCv.width - P.cut.width * s) / 2, (prevCv.height - P.cut.height * s) / 2, P.cut.width * s, P.cut.height * s);
    tolIn.parentElement.style.display = P.bg === 'auto' ? '' : 'none';
    renderOpts();
    refreshPreview();
    renderWarn();
  }

  async function runDepth() {
    if (!P.cut) return;
    const b = busy('Preparando IA de profundidade…');
    try { P.depthFn = await aiDepth(P.cut.toDataURL('image/png'), (m) => b.set(m)); }
    catch (e) { console.error(e); toast('IA de profundidade indisponível (precisa de internet). Usando "Pela luz da foto".', 'warn', 5000); P.reliefMode = 'lum'; }
    b.done();
  }

  // ---- aviso de recorte ruim (foto de ambiente inteiro, fundo comido, farelos) ----
  function renderWarn(nudge = false) {
    const bad = P.src && P.mask?.bad && P.bg !== 'keep' && CUT_KINDS.includes(P.kind);
    warnBox.style.display = bad ? '' : 'none';
    warnBox.innerHTML = '';
    if (!bad) return;
    const why = aiBlocked();
    const msg = P.crop ? 'O recorte automático não separou bem este item do fundo.'
      : P.mask.why === 'quase tudo' ? 'O fundo não foi separado — a foto parece ser de um ambiente inteiro, não de um objeto solto.'
        : 'Esta foto parece ser de um ambiente inteiro, não de um objeto solto — o recorte não funciona bem aqui.';
    warnBox.append(
      h('div', { class: 'cw-msg' }, icon('info', 16), h('span', {}, msg)),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn mini primary', disabled: !!why, title: why || undefined, onclick: runAnalysis }, icon('sparkles', 14), 'Analisar foto com IA'),
        h('button', { class: 'btn mini', onclick: () => { P.bg = 'keep'; refreshBg(); } }, 'Manter fundo')),
      ...(why ? [h('div', { class: 'muted small' }, why)] : []));
    if (nudge) {
      warnBox.classList.remove('flash'); void warnBox.offsetWidth; warnBox.classList.add('flash');
      warnBox.scrollIntoView?.({ block: 'nearest' });
    }
  }

  // ---- análise da foto com IA ----
  function renderAnalysis() {
    anBox.innerHTML = '';
    anBox.style.display = P.src ? '' : 'none';
    if (!P.src) return;
    const why = aiBlocked();
    anBox.append(
      h('button', { class: 'btn primary big an-btn', disabled: !!why, onclick: runAnalysis }, icon('sparkles', 18), 'Analisar foto com IA'),
      h('div', { class: 'muted small' }, why || 'A IA olha a foto, lista o que há nela e diz o que vale recriar. Escolha um item e ele já vai para o modo certo.'),
      ...keyField(true));
    if (P.analysis) {
      const { cena, itens } = P.analysis;
      if (cena) anBox.append(h('div', { class: 'an-scene' }, cena));
      if (!itens.length) anBox.append(h('div', { class: 'muted small' }, 'A IA não achou nada para recriar nesta foto.'));
      const list = h('div', { class: 'an-list', role: 'group', 'aria-label': 'Itens encontrados na foto' });
      itens.forEach((it, i) => {
        const cm = [it.larguraCm, it.alturaCm, it.profundidadeCm].map((v) => Math.round(+v || 0));
        list.append(h('button', { class: 'an-card' + (P.sel === i ? ' on' : ''), 'aria-pressed': String(P.sel === i), onclick: () => pickItem(i) },
          h('div', { class: 'an-top' }, h('b', {}, it.nome), h('span', { class: 'an-cm' }, `${cm[0]} × ${cm[1]} × ${cm[2]} cm`)),
          h('div', { class: 'an-dots' }, ...(it.cores || []).filter((c) => HEX.test(c)).slice(0, 3).map((c) => h('span', { class: 'sw sm', style: { background: c }, title: c })),
            h('span', { class: 'an-mode' }, (KINDS.find((k) => k.id === MODE_MAP[it.modo]) || {}).name || '')),
          it.porque ? h('div', { class: 'muted small' }, it.porque) : null));
      });
      anBox.append(list);
    }
    if (P.crop) anBox.append(h('div', { class: 'row wrap an-crop' },
      h('span', { class: 'muted small' }, 'Usando só o item escolhido.'),
      h('button', { class: 'btn mini', onclick: useWhole }, 'Usar a foto inteira')));
  }

  async function runAnalysis() {
    if (!P.src) return;
    const why = aiBlocked();
    if (why) { toast(why, 'warn', 4500); return; }
    const b = busy(`O ${who()} está olhando a foto…`);
    try {
      const imageB64 = cloneCanvas(P.src, 1024).toDataURL('image/jpeg', 0.88).split(',')[1];
      const r = await aiAnalyzePhoto({ imageB64, mediaType: 'image/jpeg' });
      P.analysis = { cena: r.cena || '', itens: Array.isArray(r.itens) ? r.itens : [] };
      P.sel = -1;
      if (!P.analysis.itens.length) toast('A IA não achou itens claros nesta foto.', 'warn');
    } catch (e) { console.error(e); toast(e.message || 'Falha ao analisar a foto.', 'error', 6000); }
    b.done();
    renderAnalysis();
  }

  async function setWork(crop) {
    P.crop = crop;
    P.srcAsset = crop ? tmpAsset(canvasToDataURL(crop, 1024)) : P.origAsset;
    P.ai = null; P.depthFn = null; P._sqAsset = null;
    await refreshBg();
  }

  async function pickItem(i) {
    const it = P.analysis?.itens[i];
    if (!it) return;
    P.sel = i;
    // recorte da foto no item, com ~6% de folga em cada lado, dentro da imagem
    const bx = it.caixa || {};
    let x0 = clamp(Math.min(+bx.x0, +bx.x1) || 0, 0, 1), x1 = clamp(Math.max(+bx.x0, +bx.x1) || 1, 0, 1);
    let y0 = clamp(Math.min(+bx.y0, +bx.y1) || 0, 0, 1), y1 = clamp(Math.max(+bx.y0, +bx.y1) || 1, 0, 1);
    const padX = (x1 - x0) * 0.06, padY = (y1 - y0) * 0.06;
    x0 = clamp(x0 - padX, 0, 1); x1 = clamp(x1 + padX, 0, 1); y0 = clamp(y0 - padY, 0, 1); y1 = clamp(y1 + padY, 0, 1);
    let crop = null;
    if ((x1 - x0) > 0.03 && (y1 - y0) > 0.03 && (x1 - x0) * (y1 - y0) < 0.95) {
      const sx = Math.round(x0 * P.src.width), sy = Math.round(y0 * P.src.height);
      const sw = Math.max(8, Math.round((x1 - x0) * P.src.width)), sh = Math.max(8, Math.round((y1 - y0) * P.src.height));
      crop = document.createElement('canvas');
      crop.width = sw; crop.height = sh;
      crop.getContext('2d').drawImage(P.src, sx, sy, sw, sh, 0, 0, sw, sh);
    }
    P.kind = MODE_MAP[it.modo] || 'ai';
    P.openKind = it.tipo === 'janela' ? 'window' : 'door';
    await setWork(crop);
    // agora os dados do item valem sobre os padrões do modo
    const m = (v, d) => (isFinite(+v) && +v > 0 ? Math.max(0.02, +v / 100) : d);
    P.name = (it.nome || P.name).slice(0, 40);
    P.w = m(it.larguraCm, P.w); P.h = m(it.alturaCm, P.h); P.d = m(it.profundidadeCm, P.d);
    if (P.kind === 'rug') P.d = m(it.profundidadeCm, P.d);
    P.openSet = true;
    P.sill = P.openKind === 'window' ? 0.9 : 0;
    const cs = (it.cores || []).filter((c) => HEX.test(c));
    if (cs.length) P.colors = { a: cs[0], b: cs[1] || cs[0], c: cs[2] || cs[1] || cs[0] };
    P.alvo = `${it.nome} — ${it.descricao || ''}`.replace(/ — $/, '');
    renderKinds(); renderOpts(); renderAnalysis(); refreshPreview(); renderWarn();
  }

  async function useWhole() {
    P.sel = -1; P.alvo = ''; P.openSet = false;
    await setWork(null);
    applyKindDefaults(); renderOpts(); renderAnalysis(); refreshPreview();
  }

  async function runAI() {
    const why = aiBlocked();
    if (why) { toast(why, 'warn'); return; }
    if (!P.src && !P.text) { toast('Envie uma foto ou escreva uma descrição.', 'warn'); return; }
    const opening = P.kind === 'opening';
    const b = busy(`O ${who()} está analisando e modelando… (pode levar até 1–2 min)`);
    try {
      let imageB64 = null;
      if (P.src) { const c = cloneCanvas(work(), 1024); imageB64 = c.toDataURL('image/jpeg', 0.88).split(',')[1]; }
      let alvo = P.alvo || undefined;
      if (opening) {
        const medidas = `${P.openKind === 'window' ? 'janela' : 'porta'} de ${Math.round(P.w * 100)} cm de largura por ${Math.round(P.h * 100)} cm de altura`;
        alvo = alvo ? `${alvo}. Medidas da abertura: ${medidas}` : `a ${medidas}`;
      }
      const r2 = await aiModelObject({ imageB64, mediaType: 'image/jpeg', text: P.text, alvo, comoAbertura: opening, onProgress: (msg) => b.set(`O ${who()} está modelando… ${msg}`) });
      P.ai = r2;
      if (!P.alvo) P.name = r2.name || P.name;
      if (opening) { P.d = r2.depth || P.d; if (!P.openSet) { P.w = r2.width; P.h = r2.height; } }
      else { P.w = r2.width; P.h = r2.height; P.d = r2.depth; P.wall = r2.wallMounted; }
      P.colors = { a: r2.colorA, b: r2.colorB, c: r2.colorC };
      toast('Modelo gerado! Ajuste e clique em "Criar".', 'ok');
    } catch (e) { console.error(e); toast(e.message || 'Falha ao gerar com IA.', 'error', 6000); }
    b.done();
    renderOpts();
    refreshPreview();
  }

  // Reescala as peças da IA para as medidas escolhidas (w × h × d, em metros).
  // Os campos novos da linguagem de peças acompanham: n fica igual; dx/dy/dz seguem os eixos;
  // t (espessura de frame/slats) usa o menor dos fatores x/y; frame e slats escalam sz como caixas.
  function scaleParts(ai, w, hh, d) {
    const sx = w / (ai.width || w), sy = hh / (ai.height || hh), sz = d / (ai.depth || d), st = Math.min(sx, sy);
    return ai.parts.map((p) => ({
      shape: p.shape, x: p.x * sx, y: p.y * sy, z: p.z * sz, sx: p.sx * sx, sy: p.sy * sy, sz: p.sz * (p.shape === 'torus' ? 1 : sz),
      rx: p.rx, ry: p.ry, rz: p.rz, color: p.color, slot: p.slot, rough: p.roughness, metal: p.metalness, opacity: p.opacity, photo: p.usePhoto, glow: p.glow,
      n: p.n, dx: (p.dx || 0) * sx, dy: (p.dy || 0) * sy, dz: (p.dz || 0) * sz, t: (p.t || 0) * st,
    }));
  }

  function makeDef(final = false) {
    const k = P.kind;
    const asset = (id) => (final ? addAsset(S.assets[id]) : id);
    const base = { name: P.name || 'Meu objeto', kind: k, w: P.w, h: P.h, d: P.d, wall: P.wall, elev: P.elev, colors: { ...(P.colors || { a: '#ffffff', b: '#888888', c: '#ffffff' }) } };
    if (k === 'ai') {
      if (!P.ai) return null;
      return { ...base, parts: scaleParts(P.ai, P.w, P.h, P.d), asset: P.srcAsset ? asset(P.srcAsset) : null };
    }
    if (k === 'opening') {
      if (!P.ai) return null;
      // a profundidade fica como a IA modelou (fator 1); só largura e altura seguem o usuário
      return { ...base, kind: 'ai', wall: false, parts: scaleParts(P.ai, P.w, P.h, P.ai.depth || P.d), asset: null };
    }
    if (!P.cut) return null;
    if (k === 'cutout') return { ...base, asset: asset(P.cutAsset), shape: traceContour(P.cut), side: P.colors?.b };
    if (k === 'relief') {
      const hm = heightMap(P.cut, P.reliefMode === 'depth' && P.depthFn ? 'depth' : P.reliefMode === 'depth' ? 'lum' : P.reliefMode, 110, P.depthFn);
      return { ...base, asset: asset(P.cutAsset), hm, mode: P.reliefMode === 'inflate' ? 'inflate' : 'relief' };
    }
    if (k === 'box') return { ...base, asset: asset(P.cutAsset), allSides: P.boxAll };
    if (k === 'panel') return { ...base, asset: asset(hasAlpha(P.cut) ? P.srcAsset : P.cutAsset), frame: P.frame, wall: true };
    if (k === 'rug') return { ...base, asset: asset(P.cutAsset), wall: false };
    if (k === 'template') {
      let tex = null;
      if (P.useTex) {
        const sq = centerSquare(P.cut, 0.5);
        const id = final ? addAsset(sq.toDataURL('image/jpeg', 0.85)) : (P._sqAsset ||= tmpAsset(sq.toDataURL('image/jpeg', 0.85)));
        tex = id;
      }
      return { ...base, template: P.template, texAsset: tex, texRepeat: 1 };
    }
    return null;
  }

  function refreshPreview() {
    if (!P?.pv) return;
    P._sqAsset = null;
    const hold = P.pv.holder;
    hold.children.slice().forEach((c) => c.removeFromParent());
    if (P.kind === 'texture') {
      if (!P.src) return;
      const t = new THREE.TextureLoader().load(S.assets[P.srcAsset]);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.1), new THREE.MeshStandardMaterial({ map: t }));
      wall.position.y = 0.8; hold.add(wall);
      return;
    }
    const def = makeDef(false);
    if (!def) return;
    try {
      const g = buildCustom(def, def.colors);
      g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
      hold.add(g);
      const box = new THREE.Box3().setFromObject(g);
      const size = box.getSize(new THREE.Vector3());
      const c = box.getCenter(new THREE.Vector3());
      const dist = Math.max(size.x, size.y, size.z) * 1.9 + 0.4;
      P.pv.ctl.target.copy(c);
      const dir = P.pv.cam.position.clone().sub(P.pv.ctl.target).normalize();
      P.pv.cam.position.copy(c).add(dir.multiplyScalar(dist));
    } catch (e) { console.error(e); }
  }

  function create() {
    if (P.kind === 'texture') {
      if (!P.src) { toast('Envie uma foto primeiro.', 'warn'); return; }
      const id = 't' + uid();
      const sq = cloneCanvas(P.src, 768);
      const asset = addAsset(sq.toDataURL('image/jpeg', 0.88));
      edit((d) => { d.textures[id] = { name: P.name, asset, size: P.texSize, kind: P.texKind, color: '#ffffff', rough: 0.8 }; });
      invalidateTexture(id);
      const tk = P.texKind;
      m.close();
      toast('Textura criada! Ela aparece nas paletas de Pintar, Piso e Telhado.', 'ok');
      bus.emit('texture-created', id, tk);
      return;
    }
    if (P.kind === 'opening') { createOpening(); return; }
    const def = makeDef(true);
    if (!def) { toast(P.kind === 'ai' ? 'Gere o modelo com IA primeiro.' : 'Envie uma foto primeiro.', 'warn'); return; }
    const id = 'c' + uid();
    def.id = id;
    edit((d) => { d.custom[id] = def; });
    m.close();
    toast(`"${def.name}" criado! Clique na casa para posicionar.`, 'ok');
    bus.emit('custom-created', id);
  }

  // Porta/janela: cria o tipo no catálogo e abre Construir → Portas/Janelas com ele escolhido
  function createOpening() {
    const def = makeDef(true);
    if (!def) { toast('Modele a porta/janela com IA primeiro.', 'warn'); return; }
    const isWin = P.openKind === 'window';
    const id = addOpeningDef({ name: P.name || (isWin ? 'Minha janela' : 'Minha porta'), kind: isWin ? 'window' : 'door', w: P.w, h: P.h, sill: isWin ? P.sill : 0, colors: { ...def.colors }, parts: def.parts });
    m.close();
    T.opts.opening = id;
    document.querySelector(`#toolbar .tool[data-tool="${isWin ? 'window' : 'door'}"]`)?.click();
    toast(`"${def.name}" está em ${isWin ? 'Janelas › Minhas janelas' : 'Portas › Minhas portas'}. Agora clique numa parede para colocar.`, 'ok', 5000);
  }

  function cleanup() {
    document.removeEventListener('paste', P.onPaste);
    P.pv.alive = false;
    P.pv.r.dispose();
    for (const id of tmpAssets.splice(0)) delete S.assets[id];
    P = null;
  }

  renderKinds();
  renderOpts();
  renderAnalysis();
  if (initialFile) loadFile(initialFile);
}

// ---------------- Planta baixa: decalque ou IA ----------------
export function openPlanModal() {
  const st = { url: null, img: null, w: 12, opacity: 0.6, notes: '' };
  const body = h('div', { class: 'plan-modal' });
  const m = modal('Planta baixa a partir de imagem', body, { cls: 'mid' });
  const fileIn = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: async () => { const f = fileIn.files[0]; if (!f) return; st.url = await readFileAsDataURL(f); st.img = await loadImage(st.url); prev.src = st.url; prev.style.display = 'block'; } });
  const prev = h('img', { class: 'plan-prev', style: { display: 'none' } });
  const keyBox = h('div', { class: 'ai-key' });
  const fillKey = () => { keyBox.replaceChildren(...aiKeyBlock(fillKey).filter(Boolean)); };
  fillKey();
  body.append(
    h('p', {}, 'Envie a imagem de uma planta (foto, print ou PDF exportado como imagem). Você pode usá-la como ', h('b', {}, 'decalque'), ' para desenhar as paredes por cima, ou pedir para a ', h('b', {}, 'IA construir'), ' a casa automaticamente.'),
    h('button', { class: 'btn', onclick: () => fileIn.click() }, '📁 Escolher imagem'), fileIn, prev,
    h('div', { class: 'cols2' },
      h('div', { class: 'step' }, h('h4', {}, 'Decalque (sem IA)'),
        h('label', { class: 'field' }, h('span', {}, 'Largura real da planta (m)'), h('input', { type: 'number', value: st.w, step: 0.5, oninput: (e) => (st.w = +e.target.value) })),
        h('label', { class: 'field' }, h('span', {}, 'Transparência'), h('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: st.opacity, oninput: (e) => (st.opacity = +e.target.value) })),
        h('button', { class: 'btn primary', onclick: underlay }, 'Colocar no chão do andar atual'),
        h('button', { class: 'btn', onclick: () => { edit((d) => { d.underlay = null; }); toast('Decalque removido.'); } }, 'Remover decalque')),
      h('div', { class: 'step' }, h('h4', {}, 'Construir com IA'),
        keyBox,
        h('label', { class: 'field' }, h('span', {}, 'Observações (opcional)'), h('textarea', { rows: 2, placeholder: 'Ex.: a casa tem 10 x 12 m', oninput: (e) => (st.notes = e.target.value) })),
        h('button', { class: 'btn primary', onclick: aiBuild }, '✨ Construir a partir da planta'))));

  function underlay() {
    if (!st.img) { toast('Escolha uma imagem primeiro.', 'warn'); return; }
    const asset = addAsset(st.url.length > 3e6 ? cloneCanvas(toCanvas(st.img, 2048)).toDataURL('image/jpeg', 0.85) : st.url);
    edit((d) => { d.underlay = { asset, level: S.level, x: 0, z: 0, w: st.w, h: (st.w * st.img.height) / st.img.width, opacity: st.opacity, rot: 0 }; });
    m.close();
    toast('Decalque colocado! Use a ferramenta Parede para desenhar por cima.', 'ok');
    bus.emit('mode', 'build');
  }

  async function aiBuild() {
    if (!st.img) { toast('Escolha uma imagem primeiro.', 'warn'); return; }
    { const why = aiBlocked(); if (why) { toast(why, 'warn', 4500); return; } }
    const lev = getLevel(S.level);
    if (lev.walls.length && !(await confirmBox('O andar atual já tem paredes. A planta gerada será adicionada junto. Continuar?'))) return;
    const b = busy(`O ${who()} está lendo a planta e montando a casa… (1–3 min)`);
    try {
      const c = toCanvas(st.img, 1568);
      const plan = await aiFloorPlan({ imageB64: c.toDataURL('image/jpeg', 0.9).split(',')[1], mediaType: 'image/jpeg', notes: st.notes });
      applyPlan(plan);
      m.close();
      toast(`Casa montada: ${plan.walls.length} paredes, ${plan.openings.length} aberturas, ${plan.rooms.length} cômodos.`, 'ok', 5000);
    } catch (e) { console.error(e); toast(e.message || 'Falha ao converter a planta.', 'error', 6000); }
    b.done();
  }
}

export function applyPlan(plan) {
  const r5 = (v) => Math.round(v * 20) / 20;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const w of plan.walls) { x0 = Math.min(x0, w.x1, w.x2); x1 = Math.max(x1, w.x1, w.x2); z0 = Math.min(z0, w.z1, w.z2); z1 = Math.max(z1, w.z1, w.z2); }
  if (!isFinite(x0)) throw new Error('A IA não encontrou paredes nesta imagem.');
  const ox = Math.round(-(x0 + x1) / 2), oz = Math.round(-(z0 + z1) / 2);
  edit((d) => {
    const lev = getLevel(S.level);
    const ids = [];
    for (const w of plan.walls) {
      const id = 'w' + uid();
      ids.push(id);
      lev.walls.push({ id, x1: r5(w.x1 + ox), z1: r5(w.z1 + oz), x2: r5(w.x2 + ox), z2: r5(w.z2 + oz), h: WALL_H + BASE, t: 0.15, style: 'parede', a: { t: 'liso', c: '#f4efe6' }, b: { t: 'liso', c: '#f4efe6' }, openings: [] });
    }
    for (const o of plan.openings) {
      const w = lev.walls.find((x) => x.id === ids[o.wall]);
      if (!w) continue;
      const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
      const defs = { porta: [2.1, 0], portadupla: [2.2, 0], portavidro: [2.2, 0], portagaragem: [2.3, 0], arco: [2.2, 0], janela: [1.2, 1.0], janelagrande: [1.4, 0.8], basculante: [0.6, 1.6] };
      const [oh, sill] = defs[o.type] || [2.1, 0];
      const ow = Math.min(o.width, len - 0.1);
      if (ow < 0.3) continue;
      const t = clamp(o.position, ow / 2 + 0.05, len - ow / 2 - 0.05);
      if (w.openings.some((x) => Math.abs(x.t - t) < (x.w + ow) / 2)) continue;
      w.openings.push({ id: 'op' + uid(), type: o.type, t, w: ow, h: oh, sill, colors: { a: '#f4f4f4', b: o.type.startsWith('porta') && o.type !== 'portavidro' ? '#8a6340' : '#f4f4f4' } });
    }
    const floorsCol = { assoalho: '#b07d4f', porcelanato: '#e6e1d8', xadrez: '#ffffff', hidraulico: '#7fa6c9', carpete: '#9aa7b8', marmore: '#f3f1ec', taco: '#a8703f', deck: '#8f6a48' };
    for (const r of plan.rooms) {
      const a = Math.round(Math.min(r.x1, r.x2) + ox), b = Math.round(Math.max(r.x1, r.x2) + ox);
      const c = Math.round(Math.min(r.z1, r.z2) + oz), e = Math.round(Math.max(r.z1, r.z2) + oz);
      for (let i = a; i < b; i++) for (let j = c; j < e; j++) lev.floors[i + ',' + j] = { t: r.floor, c: floorsCol[r.floor] || '#cccccc' };
    }
  });
}

export { TEX };
