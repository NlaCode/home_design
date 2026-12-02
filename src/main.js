// Ponto de entrada do CasaSim
import * as worldMod from './world.js';
import { S, onChange, idbGet, replaceProject, findObj, edit } from './state.js';
import { uid } from './util.js';
import { initWorld, sync, W, buildLot, setSelection, focusOn, setTime } from './world.js';
import { initTools, setTool, toolKey, deleteThing, T, fitSpan, rotateObject } from './tools.js';
import { objectDef } from './objects.js';
import { initCamera } from './camera.js';
import { initUI, setMode, changeLevel, pickBuildTool, doUndo, doRedo, duplicateSel, showHelp, renderProps, saveFile, openHome, refreshSelbar, refreshCorner } from './ui.js';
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
  let first = false;
  if (saved?.data) {
    if (saved.projectId) S.projectId = saved.projectId;
    replaceProject(saved.data, saved.assets || {});
    setTime(S.data.time ?? 13);
  } else {
    // primeira visita: o sobrado de exemplo vira o primeiro projeto e abre a tela "Meus projetos"
    first = true;
    loadDemo();
    setTime(S.data.time ?? 13);
  }
  buildLot();
  sync();
  focusOn(0, 0, 24);
  keyboard();
  dropAnywhere();
  $('#loading')?.remove();
  window.CasaSim = { S, W, T, edit, sync, setTool, bus, world: worldMod };
  if (first) setTimeout(() => openHome(), 300);
  else toast('Projeto restaurado. Bem-vindo(a) de volta!', 'ok');
}

const CAM_KEYS = ['w', 'a', 's', 'd', 'q', 'e', 'z', 'x', '+', '-', '=', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];

function keyboard() {
  window.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.querySelector('.modal-back')) { if (e.key === 'Escape') document.querySelector('.modal-back .modal-head .icon-btn')?.click(); return; }
    if (document.querySelector('#home.open, .pop')) return; // tela de projetos ou menu aberto: o teclado é deles
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
    if (ctrl && k === 'y') { e.preventDefault(); doRedo(); return; }
    if (ctrl && k === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (ctrl && k === 's') { e.preventDefault(); saveFile(); return; }
    if (ctrl) return;
    if (W.walking) { if (CAM_KEYS.includes(k)) W.keys.add(k); return; }
    if (toolKey(e)) { e.preventDefault(); return; }
    if (k === 'escape') {
      if (T.name === 'place' || T.name !== 'select' && T.name !== 'paint') setTool(T.name === 'paint' ? 'paint' : 'select');
      setSelection(null); renderProps(null); refreshSelbar();
      if (document.body.dataset.mode === 'build') pickBuildTool('select');
      return;
    }
    if (k === 'delete' || k === 'backspace') { if (W.selection) { deleteThing(W.selection); renderProps(null); refreshSelbar(); } return; }
    if (k === 'r' && W.selection?.kind === 'object') {
      rotateObject(W.selection.id, e.shiftKey ? Math.PI / 12 : Math.PI / 2, e);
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
    if (k === 'g') { W.showGrid = !W.showGrid; W.grid.visible = W.showGrid; refreshCorner(); return; }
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
      // arquivo solto na janela abre como projeto novo (não sobrescreve o aberto)
      f.text().then((t) => { const j = JSON.parse(t); if (!j.data) throw new Error('inválido'); S.projectId = 'p' + uid(); replaceProject(j.data, j.assets || {}); sync(); toast('Projeto aberto!', 'ok'); }).catch(() => toast('Arquivo inválido.', 'error'));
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
