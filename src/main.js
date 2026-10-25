// Ponto de entrada do CasaSim
import * as worldMod from './world.js';
import { S, onChange, idbGet, replaceProject, findObj, edit } from './state.js';
import { initWorld, sync, W, buildLot, setSelection, focusOn, setTime } from './world.js';
import { initTools, setTool, toolKey, deleteThing, T, fitSpan } from './tools.js';
import { objectDef } from './objects.js';
import { initCamera } from './camera.js';
import { initUI, setMode, changeLevel, pickBuildTool, doUndo, doRedo, duplicateSel, showHelp, renderProps } from './ui.js';
import { openPhotoModal } from './photo.js';
import { loadDemo } from './demo.js';
import { bus } from './bus.js';
import { h, modal, toast, $ } from './dom.js';
import { icon } from './icons.js';

async function boot() {
  initWorld($('#stage'));
  initTools();
  initCamera($('#stage'));
  onChange(() => { sync(); bus.emit('changed'); });
  bus.on('lot', () => buildLot());
  initUI();

  const saved = await idbGet('autosave');
  if (saved?.data) {
    replaceProject(saved.data, saved.assets || {});
    setTime(S.data.time ?? 13);
    toast('Projeto restaurado. Bem-vindo(a) de volta!', 'ok');
  } else {
    loadDemo();
    setTime(S.data.time ?? 13);
    welcome();
  }
  buildLot();
  sync();
  focusOn(0, 0, 24);
  keyboard();
  dropAnywhere();
  $('#loading')?.remove();
  window.CasaSim = { S, W, T, edit, sync, setTool, world: worldMod };
}

function welcome() {
  const m = modal('Bem-vindo(a) ao CasaSim', h('div', { class: 'welcome' },
    h('p', {}, 'Monte sua casa como no The Sims: desenhe cômodos, coloque portas e janelas, empilhe andares, mobilie, pinte — e transforme ', h('b', {}, 'fotos em objetos 3D'), '.'),
    h('div', { class: 'wgrid' },
      h('div', {}, h('span', {}, icon('build', 22)), h('b', {}, 'Construir'), h('small', {}, 'Cômodos, paredes, pisos, telhados, escadas')),
      h('div', {}, h('span', {}, icon('buy', 22)), h('b', {}, 'Mobiliar'), h('small', {}, '100+ móveis com cores e medidas reais')),
      h('div', {}, h('span', {}, icon('paint', 22)), h('b', {}, 'Pintar'), h('small', {}, 'Tintas, azulejos, tijolos, madeira…')),
      h('div', {}, h('span', {}, icon('photo', 22)), h('b', {}, 'Criar com Foto'), h('small', {}, 'Sua foto vira objeto, textura ou planta'))),
    h('p', { class: 'muted' }, 'Carregamos um sobrado de exemplo para você explorar. Para girar a câmera use o controle no canto inferior direito, Q / E, Espaço + arrastar ou o botão direito do mouse. A roda dá zoom.'),
    h('div', { class: 'row end' },
      h('button', { class: 'btn', onclick: () => { m.close(); showHelp(); } }, 'Ver ajuda'),
      h('button', { class: 'btn', onclick: async () => { const { newProject } = await import('./state.js'); replaceProject(newProject()); sync(); m.close(); toast('Terreno vazio. Use a ferramenta Cômodo para começar!'); pickBuildTool('room'); } }, 'Começar do zero'),
      h('button', { class: 'btn primary', onclick: () => m.close() }, 'Explorar o exemplo'))), { cls: 'mid' });
}

const CAM_KEYS = ['w', 'a', 's', 'd', 'q', 'e', 'z', 'x', '+', '-', '=', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];

function keyboard() {
  window.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.querySelector('.modal-back')) { if (e.key === 'Escape') document.querySelector('.modal-back .modal-head .icon-btn')?.click(); return; }
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
    if (ctrl && k === 'y') { e.preventDefault(); doRedo(); return; }
    if (ctrl && k === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (ctrl && k === 's') { e.preventDefault(); document.querySelector('[title="Menu"]')?.click(); return; }
    if (ctrl) return;
    if (W.walking) { if (CAM_KEYS.includes(k)) W.keys.add(k); return; }
    if (toolKey(e)) { e.preventDefault(); return; }
    if (k === 'escape') {
      if (T.name === 'place' || T.name !== 'select' && T.name !== 'paint') setTool(T.name === 'paint' ? 'paint' : 'select');
      setSelection(null); renderProps(null);
      if (document.body.dataset.mode === 'build') pickBuildTool('select');
      return;
    }
    if (k === 'delete' || k === 'backspace') { if (W.selection) { deleteThing(W.selection); renderProps(null); } return; }
    if (k === 'r' && W.selection?.kind === 'object') {
      edit((d) => {
        const o = d.objects.find((x) => x.id === W.selection.id);
        o.rot = (o.rot || 0) + (e.shiftKey ? Math.PI / 12 : Math.PI / 2);
        if (objectDef(o)?.span) Object.assign(o, fitSpan(o.x, o.z, o.rot, o.level, false));
      });
      return;
    }
    if (k === 'pageup') { e.preventDefault(); changeLevel(1); return; }
    if (k === 'pagedown') { e.preventDefault(); changeLevel(-1); return; }
    const toolKeys = { v: 'select', p: 'wall', c: 'room', f: 'floor', o: 'door', j: 'window', t: 'roof' };
    if (toolKeys[k]) { if (document.body.dataset.mode !== 'build') setMode('build'); pickBuildTool(toolKeys[k]); return; }
    if (k === '1') return setMode('build');
    if (k === '2') return setMode('buy');
    if (k === '3') return setMode('paint');
    if (k === '4') return openPhotoModal();
    if (k === 'h' || k === '?') return showHelp();
    if (k === 'g') { W.showGrid = !W.showGrid; W.grid.visible = W.showGrid; return; }
    if (CAM_KEYS.includes(k)) W.keys.add(k);
  });
  window.addEventListener('keyup', (e) => W.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => W.keys.clear());
}

function dropAnywhere() {
  window.addEventListener('casasim-blocked', () => toast('Na versão online não dá para baixar arquivos. Use o CasaSim.html no seu computador.', 'warn', 5000));
  window.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) e.preventDefault(); });
  window.addEventListener('drop', (e) => {
    if (e.target.closest?.('.modal')) return;
    const f = [...(e.dataTransfer?.files || [])][0];
    if (!f) return;
    e.preventDefault();
    if (f.type.startsWith('image/')) openPhotoModal(f);
    else if (f.name.endsWith('.json')) {
      f.text().then((t) => { const j = JSON.parse(t); replaceProject(j.data, j.assets || {}); sync(); toast('Projeto aberto!', 'ok'); }).catch(() => toast('Arquivo inválido.', 'error'));
    }
  });
  window.addEventListener('paste', (e) => {
    if (document.querySelector('.modal-back')) return;
    const it = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (it) openPhotoModal(it.getAsFile());
  });
}

boot().catch((e) => {
  console.error(e);
  const l = document.getElementById('loading');
  if (l) l.innerHTML = '<div style="padding:24px;max-width:520px">Ops, algo deu errado ao iniciar: <pre>' + (e?.message || e) + '</pre>Tente atualizar a página. Seu navegador precisa suportar WebGL.</div>';
});

export { findObj };
