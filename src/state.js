// Estado do projeto: dados, histórico (desfazer/refazer) e persistência (IndexedDB)
import { uid, debounce } from './util.js';

export function newProject() {
  return {
    version: 1,
    name: 'Minha Casa',
    lot: { w: 40, d: 40 },
    levels: [{ walls: [], floors: {} }],
    objects: [],
    roofs: [],
    custom: {},      // objetos criados por foto: id -> definição
    textures: {},    // texturas personalizadas: id -> {name, asset, size, kind}
    opendefs: {},    // portas/janelas personalizadas: id ('o1'...) -> {id, name, kind, w, h, sill, colors, parts}
    underlay: null,  // planta de referência {asset, level, x, z, w, opacity, rot}
    time: 13,
  };
}

const listeners = new Set();
export const S = {
  data: newProject(),
  assets: {},       // id -> dataURL (fora do histórico para não pesar)
  history: [],
  future: [],
  level: 0,
  projectId: 'p' + uid(), // projeto aberto (lista em "Meus projetos")
  saving: false,
};

export function onChange(fn) { listeners.add(fn); }
function emit(kind) { listeners.forEach((f) => f(kind)); }

const snap = () => JSON.stringify(S.data);

// Toda alteração passa por aqui: grava o estado anterior para poder desfazer
export function edit(fn, kind = 'all') {
  const before = snap();
  const r = fn(S.data);
  const after = snap();
  if (after === before) return r;
  S.history.push(before);
  if (S.history.length > 150) S.history.shift();
  S.future.length = 0;
  emit(kind);
  autosave();
  return r;
}

// Alteração "ao vivo" sem histórico (ex.: arrastar). Use beginLive/endLive.
let liveBefore = null;
export function beginLive() { liveBefore = snap(); }
export function live(fn, kind = 'all') { fn(S.data); emit(kind); }
export function endLive() {
  if (liveBefore && liveBefore !== snap()) {
    S.history.push(liveBefore);
    S.future.length = 0;
    autosave();
  }
  liveBefore = null;
}

export function undo() {
  if (!S.history.length) return false;
  S.future.push(snap());
  S.data = JSON.parse(S.history.pop());
  emit('all');
  autosave();
  return true;
}
export function redo() {
  if (!S.future.length) return false;
  S.history.push(snap());
  S.data = JSON.parse(S.future.pop());
  emit('all');
  autosave();
  return true;
}

export function replaceProject(data, assets = {}) {
  S.data = Object.assign(newProject(), data);
  S.assets = assets;
  S.history.length = 0;
  S.future.length = 0;
  S.level = 0;
  emit('all');
  autosave();
}

export function addAsset(dataURL) {
  const id = 'a' + uid();
  S.assets[id] = dataURL;
  return id;
}

export function getLevel(L) {
  while (S.data.levels.length <= L) S.data.levels.push({ walls: [], floors: {} });
  return S.data.levels[L];
}

export const findWall = (id) => {
  for (let L = 0; L < S.data.levels.length; L++) {
    const w = S.data.levels[L].walls.find((x) => x.id === id);
    if (w) return { wall: w, level: L };
  }
  return null;
};
export const findObj = (id) => S.data.objects.find((o) => o.id === id);
export const findRoof = (id) => S.data.roofs.find((r) => r.id === id);

// ---------- Persistência (IndexedDB) ----------
let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open('casasim', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
  }
  return dbp;
}
export async function idbSet(key, val) {
  try {
    const d = await db();
    await new Promise((res, rej) => {
      const tx = d.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(val, key);
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  } catch (e) { console.warn('Falha ao salvar', e); }
}
export async function idbGet(key) {
  try {
    const d = await Promise.race([db(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500))]);
    return await new Promise((res, rej) => {
      const tx = d.transaction('kv', 'readonly');
      const q = tx.objectStore('kv').get(key);
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
  } catch (e) { return null; }
}

// Remove imagens que nada mais usa
export function usedAssets() {
  const used = new Set();
  const txt = JSON.stringify(S.data) + JSON.stringify(S.history.slice(-30));
  for (const id of Object.keys(S.assets)) if (txt.includes(id)) used.add(id);
  return used;
}

// Status do salvamento automático (nuvem no topo): 'saving' ao mudar, 'saved' ao gravar
const saveListeners = new Set();
export function onSaveState(fn) { saveListeners.add(fn); }
function saveState(st) { S.saving = st === 'saving'; saveListeners.forEach((f) => f(st)); }

// Grava o projeto aberto: cópia de trabalho ('autosave') + entrada em "Meus projetos"
export async function saveNow() {
  const used = usedAssets();
  const assets = {};
  for (const id of used) assets[id] = S.assets[id];
  const rec = { data: S.data, assets, savedAt: Date.now(), projectId: S.projectId };
  await idbSet('autosave', rec);
  await idbSet('proj:' + S.projectId, rec);
  const idx = (await idbGet('projects')) || [];
  const e = idx.find((p) => p.id === S.projectId);
  if (e) { e.name = S.data.name; e.updated = rec.savedAt; } else idx.unshift({ id: S.projectId, name: S.data.name, updated: rec.savedAt, thumb: null });
  await idbSet('projects', idx);
  saveState('saved');
}
const autosaveLater = debounce(() => { saveNow(); }, 800);
export function autosave() { saveState('saving'); autosaveLater(); }

export function exportProject() {
  const used = usedAssets();
  const assets = {};
  for (const id of used) assets[id] = S.assets[id];
  return { app: 'CasaSim', format: 1, data: S.data, assets };
}
