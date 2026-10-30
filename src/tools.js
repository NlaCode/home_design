// Ferramentas de construção e decoração (interação com o mouse)
import * as THREE from 'three';
import { S, edit, beginLive, live, endLive, getLevel, findObj } from './state.js';
import { W, ndcFromEvent, planePoint, pick, sync, makeObjectRecord, setSelection, activeCamera } from './world.js';
import { buildWall, buildRoof, openingDef } from './build.js';
import { objectDef } from './objects.js';
import { floorAddRect, floorRemoveRect, floorRepaint, floorPaintAt, floorSpecAt } from './floors.js';
import { bus } from './bus.js';
import { objectHitsWall } from './collide.js';
import { toast } from './dom.js';
import { floorY, LEVEL_H, WALL_H, BASE, SLAB, uid, snap, wallLen, wallDir, wallNormalA, fmtM, pointSeg, clamp, rad, deg } from './util.js';

export const T = {
  current: null,
  name: 'select',
  opts: {
    wallStyle: 'parede',
    wallSpec: { t: 'liso', c: '#f4efe6' },
    floorSpec: { t: 'assoalho', c: '#b07d4f' },
    roomFloor: { t: 'assoalho', c: '#b07d4f' },
    opening: 'porta',
    roof: { style: 'hip', pitch: 30, o: 0.4, mat: { t: 'telha', c: '#b5532e' } },
    paint: { t: 'liso', c: '#a8c5da' },
    floorErase: false,
    floorMode: 'pincel', // 'pincel' (passar o mouse) ou 'retangulo'
    wallLenCm: 0, // 0 = livre (arrastar); >0 = parede com comprimento exato
    wallHCm: 0, // 0 = altura padrão do estilo
    wallTCm: 15,
    wallDir: 0, // graus: 0 = →, 90 = ↓ (na tela), 180 = ←, 270 = ↑
    roomWCm: 0,
    roomDCm: 0,
    openSize: {}, // medidas escolhidas por tipo de porta/janela: { [tipo]: { w, h, sill } } em metros
  },
};

/** Medidas que a próxima porta/janela deste tipo vai ter (padrão do catálogo + o que o usuário digitou). */
export function openingSize(type) {
  const def = openingDef(type);
  const o = T.opts.openSize[type] || {};
  return { w: o.w || def.w, h: o.h || def.h, sill: o.sill ?? def.sill ?? 0 };
}

const tip = () => document.getElementById('tip');
function showTip(e, text) {
  const t = tip();
  if (!t) return;
  if (!text) { t.style.display = 'none'; return; }
  t.style.display = 'block';
  t.textContent = text;
  t.style.left = e.clientX + 16 + 'px';
  t.style.top = e.clientY + 14 + 'px';
}

const gridStep = (e) => (e?.altKey ? 0.05 : W.gridStep || 1);
function ground(e) { return planePoint(ndcFromEvent(e), floorY(S.level)); }

function clearHelpers() {
  W.helpers.children.slice().forEach((c) => {
    c.traverse((m) => { if (m.geometry) m.geometry.dispose(); });
    c.removeFromParent();
  });
}

function ghostify(g, color) {
  g.traverse((m) => {
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const nm = mats.map((x) => { const c = x.clone(); c.transparent = true; c.opacity = 0.55; c.depthWrite = false; if (color) c.color.set(color); return c; });
    m.material = nm.length === 1 ? nm[0] : nm;
    m.castShadow = false;
  });
  return g;
}

// Pinta a prévia de vermelho (posição inválida) e restaura a cor original depois
function tintGhost(g, bad) {
  g.traverse((m) => {
    if (!m.isMesh) return;
    for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!x.color) continue;
      if (x.userData._oc === undefined) x.userData._oc = x.color.getHex();
      x.color.setHex(bad ? 0xe5484d : x.userData._oc);
    }
  });
}

// Este móvel (com a nova posição/rotação) ficaria dentro de uma parede? Alt = posição livre.
function blockedAt(o, pos, e) {
  return !e?.altKey && objectHitsWall(o, pos);
}

/**
 * Setas movem o objeto selecionado, de 5 em 5 cm (Shift: 25 cm · Alt: 1 cm, sem checar paredes).
 * No chão, "para cima" é para longe da câmera (no eixo mais próximo). Itens de parede: ← → deslizam na parede, ↑ ↓ sobem e descem.
 */
export function nudgeObject(id, key, e) {
  const o = findObj(id), def = objectDef(o);
  if (!o || !def) return;
  const step = e.altKey ? 0.01 : e.shiftKey ? 0.25 : 0.05;
  const cam = W.planMode ? W.ortho : W.camera, tg = W.planMode ? W.controlsO.target : W.controls.target;
  let fx = tg.x - cam.position.x, fz = tg.z - cam.position.z;
  if (W.planMode || Math.hypot(fx, fz) < 1e-3) { fx = 0; fz = -1; }
  const rx = -fz, rz = fx; // direita da tela
  const pos = {};
  const r3 = (v) => Math.round(v * 1000) / 1000;
  if (def.wall) {
    const ax = Math.cos(o.rot || 0), az = -Math.sin(o.rot || 0); // ao longo da parede
    const sgn = Math.sign(ax * rx + az * rz) || 1;
    if (key === 'ArrowUp' || key === 'ArrowDown') pos.y = r3(clamp((o.y || 0) + (key === 'ArrowUp' ? step : -step), 0, LEVEL_H - SLAB - def.h * (o.s?.[1] || 1)));
    else { const d = (key === 'ArrowRight' ? step : -step) * sgn; pos.x = r3(o.x + ax * d); pos.z = r3(o.z + az * d); }
  } else {
    // eixo do mundo mais parecido com a direção da seta na tela
    let dx = 0, dz = 0;
    if (key === 'ArrowUp') { dx = fx; dz = fz; } else if (key === 'ArrowDown') { dx = -fx; dz = -fz; } else if (key === 'ArrowRight') { dx = rx; dz = rz; } else { dx = -rx; dz = -rz; }
    if (Math.abs(dx) >= Math.abs(dz)) { pos.x = r3(o.x + Math.sign(dx) * step); } else { pos.z = r3(o.z + Math.sign(dz) * step); }
  }
  if (!e.altKey && !def.wall && objectHitsWall(o, pos) && !objectHitsWall(o, {})) { toast('Não dá para mover: encostaria na parede. Segure Alt para mover livre.'); return; }
  edit((d) => {
    const x = d.objects.find((q) => q.id === id);
    Object.assign(x, pos);
    if (def.span) Object.assign(x, fitSpan(x.x, x.z, x.rot || 0, x.level ?? 0, false));
  });
  bus.emit('select', W.selection);
}

/** Gira um objeto já colocado; recusa se ele passaria a invadir uma parede (a menos que já estivesse dentro). */
export function rotateObject(id, delta, e) {
  const o = findObj(id);
  if (!o) return false;
  const rot = (o.rot || 0) + delta;
  if (!e?.altKey && objectHitsWall(o, { rot }) && !objectHitsWall(o, {})) { toast('Não dá para girar aqui: encostaria na parede.'); return false; }
  edit((d) => {
    const x = d.objects.find((q) => q.id === id);
    x.rot = rot;
    if (objectDef(x)?.span) Object.assign(x, fitSpan(x.x, x.z, x.rot, x.level, false));
  });
  return true;
}

// Avisa quando uma parede nova passa por cima de móveis (não move nada)
function objectsInWalls(L) {
  const ids = new Set();
  for (const o of S.data.objects) if (o.level === L && objectHitsWall(o, {}, 0.02)) ids.add(o.id);
  return ids;
}
function buildWithWarning(L, fn) {
  const before = objectsInWalls(L);
  edit(fn);
  const n = [...objectsInWalls(L)].filter((id) => !before.has(id)).length;
  if (n) toast(n === 1 ? '1 móvel ficou dentro da parede nova — arraste-o para fora.' : `${n} móveis ficaram dentro da parede nova — arraste-os para fora.`, 'info', 5000);
}

// ---------- Paredes: adicionar sem sobrepor ----------
const EPS = 1e-4;
export function addWallsSmart(d, L, segs, props) {
  const lev = getLevel(L);
  const added = [];
  for (const s of segs) {
    let { x1, z1, x2, z2 } = s;
    if (Math.hypot(x2 - x1, z2 - z1) < 0.05) continue;
    const vert = Math.abs(x1 - x2) < EPS, hor = Math.abs(z1 - z2) < EPS;
    let pieces = [[x1, z1, x2, z2]];
    if ((vert || hor) && (props.style || 'parede') === 'parede') {
      const a0 = vert ? Math.min(z1, z2) : Math.min(x1, x2), a1 = vert ? Math.max(z1, z2) : Math.max(x1, x2);
      const line = vert ? x1 : z1;
      let ivs = [[a0, a1]];
      for (const w of lev.walls) {
        const wv = Math.abs(w.x1 - w.x2) < EPS, wh = Math.abs(w.z1 - w.z2) < EPS;
        if (vert && wv && Math.abs(w.x1 - line) < EPS) cut([Math.min(w.z1, w.z2), Math.max(w.z1, w.z2)]);
        if (hor && wh && Math.abs(w.z1 - line) < EPS) cut([Math.min(w.x1, w.x2), Math.max(w.x1, w.x2)]);
      }
      function cut([b0, b1]) {
        const out = [];
        for (const [c0, c1] of ivs) {
          if (b1 <= c0 + EPS || b0 >= c1 - EPS) { out.push([c0, c1]); continue; }
          if (b0 > c0 + EPS) out.push([c0, b0]);
          if (b1 < c1 - EPS) out.push([b1, c1]);
        }
        ivs = out;
      }
      pieces = ivs.filter(([c0, c1]) => c1 - c0 > 0.05).map(([c0, c1]) => (vert ? [line, c0, line, c1] : [c0, line, c1, line]));
    }
    for (const [a, b, c, e] of pieces) {
      const w = { id: 'w' + uid(), x1: a, z1: b, x2: c, z2: e, h: props.h, t: props.t || 0.15, style: props.style || 'parede', a: { ...props.a }, b: { ...props.b }, openings: [] };
      lev.walls.push(w);
      added.push(w);
    }
  }
  return added;
}

// altura visível (acima do piso) <-> valor guardado na parede
export function wallVisibleH(w) { const h = w.h || LEVEL_H + BASE; return (w.style || 'parede') === 'guarda' ? h : h - BASE; }
export function heightToWallH(style, v) { return style === 'guarda' ? v : v + BASE; }
export function defaultVisibleH(styleKey) { return { parede: WALL_H, meia: 1.1, mureta: 0.6, vidro: WALL_H, cerca: 0.98, guarda: 1 }[styleKey] ?? 3; }

export function wallProps() {
  const st = T.opts.wallStyle;
  const map = {
    parede: { style: 'parede', h: WALL_H + BASE },
    meia: { style: 'parede', h: BASE + 1.1 },
    mureta: { style: 'parede', h: BASE + 0.6 },
    vidro: { style: 'vidro', h: WALL_H + BASE },
    cerca: { style: 'cerca', h: 1.1 },
    guarda: { style: 'guarda', h: 1.0 },
  };
  const p = { ...(map[st] || map.parede) };
  if (T.opts.wallHCm > 0) p.h = heightToWallH(p.style, T.opts.wallHCm / 100);
  p.t = clamp((T.opts.wallTCm || 15) / 100, 0.03, 0.6);
  const spec = st === 'cerca' ? { t: 'liso', c: '#ffffff' } : st === 'guarda' || st === 'vidro' ? { t: 'liso', c: '#2a2a2a' } : T.opts.wallSpec;
  return { ...p, a: { ...spec }, b: { ...spec } };
}

// ---------- Cômodos (flood fill em grade) ----------
export function blockedEdges(L) {
  const set = new Set();
  for (const w of getLevel(L).walls) {
    if (Math.abs(w.x1 - w.x2) < EPS) {
      const X = Math.round(w.x1), a = Math.min(w.z1, w.z2), b = Math.max(w.z1, w.z2);
      for (let j = Math.floor(a + 0.01); j < Math.ceil(b - 0.01); j++) set.add('v' + X + ':' + j);
    } else if (Math.abs(w.z1 - w.z2) < EPS) {
      const Z = Math.round(w.z1), a = Math.min(w.x1, w.x2), b = Math.max(w.x1, w.x2);
      for (let i = Math.floor(a + 0.01); i < Math.ceil(b - 0.01); i++) set.add('h' + i + ':' + Z);
    } else {
      // diagonal: bloqueia as células atravessadas (aproximação)
      const n = Math.ceil(wallLen(w) * 4);
      for (let k = 0; k <= n; k++) {
        const x = w.x1 + ((w.x2 - w.x1) * k) / n, z = w.z1 + ((w.z2 - w.z1) * k) / n;
        set.add('c' + Math.floor(x) + ':' + Math.floor(z));
      }
    }
  }
  return set;
}

export function roomRegion(L, i0, j0) {
  const blk = blockedEdges(L);
  const { w, d } = S.data.lot;
  const minI = -w / 2 - 2, maxI = w / 2 + 1, minJ = -d / 2 - 2, maxJ = d / 2 + 1;
  const seen = new Set([i0 + ',' + j0]);
  const q = [[i0, j0]];
  let outside = false;
  while (q.length) {
    const [i, j] = q.pop();
    if (i <= minI || i >= maxI || j <= minJ || j >= maxJ) { outside = true; continue; }
    const nb = [[i + 1, j, 'v' + (i + 1) + ':' + j], [i - 1, j, 'v' + i + ':' + j], [i, j + 1, 'h' + i + ':' + (j + 1)], [i, j - 1, 'h' + i + ':' + j]];
    for (const [a, b, e] of nb) {
      const k = a + ',' + b;
      if (seen.has(k) || blk.has(e) || blk.has('c' + a + ':' + b)) continue;
      seen.add(k); q.push([a, b]);
    }
    if (seen.size > 6000) { outside = true; break; }
  }
  return { tiles: seen, outside };
}

export function wallSideFacing(w, region) {
  const res = { A: false, B: false };
  const { dx, dz, L } = wallDir(w);
  const { nx, nz } = wallNormalA(w);
  const n = Math.max(1, Math.round(L / 0.5));
  for (let k = 0; k < n; k++) {
    const t = ((k + 0.5) / n) * L;
    const px = w.x1 + dx * t, pz = w.z1 + dz * t;
    for (const [s, f] of [['A', 1], ['B', -1]]) {
      const key = Math.floor(px + nx * 0.3 * f) + ',' + Math.floor(pz + nz * 0.3 * f);
      if (region.has(key)) res[s] = true;
    }
  }
  return res;
}

// ---------- Ferramentas ----------
const tools = {};

tools.select = {
  hint: 'Clique para selecionar · arraste no vazio para selecionar uma área (Shift soma) · arraste para mover (paredes levam junto as ligadas a elas; Alt = posição livre) · setas movem o item (Shift 25 cm, Alt 1 cm) · R gira · Del apaga · Ctrl+D duplica',
  key(e) {
    if (e.key.startsWith('Arrow') && W.selection?.kind === 'object') { nudgeObject(W.selection.id, e.key, e); return true; }
    if (e.key.startsWith('Arrow') && W.selection?.kind === 'group') { nudgeGroup(W.selection.ids, e.key, e); return true; }
    if (e.key.toLowerCase() === 'r' && W.selection?.kind === 'group') { rotateGroup(W.selection.ids, e.shiftKey ? Math.PI / 12 : Math.PI / 2, e); return true; }
    if (e.key.toLowerCase() === 'r' && W.selection?.kind === 'object') { const sp = objectDef(findObj(W.selection.id))?.span; rotateObject(W.selection.id, e.shiftKey ? Math.PI / 12 : sp ? Math.PI / 4 : Math.PI / 2, e); return true; }
  },
  down(e) {
    const ndc = ndcFromEvent(e);
    const h = pick(ndc, ['object', 'opening', 'wall', 'roof'], { level: undefined });
    this.downPt = { x: e.clientX, y: e.clientY };
    this.drag = null;
    this.marq = null;
    if (!h) {
      // clicar no vazio e arrastar desenha a área de seleção (Shift soma à seleção atual)
      this.marq = { x0: e.clientX, y0: e.clientY, base: e.shiftKey ? selectedIds() : [] };
      if (!e.shiftKey) { setSelection(null); bus.emit('select', null); }
      return;
    }
    const ud = h.ud;
    let sel;
    if (ud.kind === 'object' && e.shiftKey) {
      // Shift + clique põe ou tira o objeto do grupo
      const ids = selectedIds(), i = ids.indexOf(ud.id);
      if (i >= 0) ids.splice(i, 1); else ids.push(ud.id);
      setSelection(ids.length ? { kind: 'group', ids } : null);
      bus.emit('select', W.selection);
      return;
    }
    if (ud.kind === 'object' && W.selection?.kind === 'group' && W.selection.ids.includes(ud.id)) {
      // arrastar qualquer item do grupo leva o grupo inteiro
      const gp = ground(e);
      if (gp) this.drag = { kind: 'group', start: gp, moved: false, items: W.selection.ids.map((id) => findObj(id)).filter(Boolean).map((o) => ({ id: o.id, x: o.x, z: o.z, hit0: objectHitsWall(o, {}) })) };
      return;
    }
    if (ud.kind === 'object') {
      const o = findObj(ud.id);
      if (o && o.level !== S.level && !W.viewAll) { /* objeto de outro andar */ }
      sel = { kind: 'object', id: ud.id };
      const gp = ground(e);
      if (o && gp) this.drag = { kind: 'object', id: o.id, off: { x: o.x - gp.x, z: o.z - gp.z }, moved: false, checking: !objectHitsWall(o, {}) };
    } else if (ud.kind === 'opening') {
      sel = { kind: 'opening', id: ud.id, oid: ud.oid };
      const rec = W.walls.get(ud.id), op = rec?.wall.openings?.find((x) => x.id === ud.oid);
      this.drag = { kind: 'opening', wallId: ud.id, oid: ud.oid, moved: false, ndc, hitY: h.point.y, t0: op?.t };
    } else if (ud.kind === 'wall') {
      sel = { kind: 'wall', id: ud.id };
      this.drag = wallDrag(ud.id, ndc, h.point.y);
    }
    else if (ud.kind === 'roof') sel = { kind: 'roof', id: ud.id };
    setSelection(sel);
    bus.emit('select', sel);
  },
  move(e) {
    if (this.marq) {
      if (!(e.buttons & 1)) { this.up(); return; }
      const m = this.marq;
      if (!m.div && Math.hypot(e.clientX - m.x0, e.clientY - m.y0) < 5) return;
      if (!m.div) { m.div = document.createElement('div'); m.div.id = 'marquee'; document.body.appendChild(m.div); }
      m.rect = { l: Math.min(m.x0, e.clientX), t: Math.min(m.y0, e.clientY), r: Math.max(m.x0, e.clientX), b: Math.max(m.y0, e.clientY) };
      Object.assign(m.div.style, { left: m.rect.l + 'px', top: m.rect.t + 'px', width: m.rect.r - m.rect.l + 'px', height: m.rect.b - m.rect.t + 'px' });
      const ids = [...new Set([...m.base, ...objectsInRect(m.rect)])];
      setSelection(ids.length ? { kind: 'group', ids } : null);
      return;
    }
    if (!this.drag || !(e.buttons & 1)) {
      const h = pick(ndcFromEvent(e), ['object', 'opening', 'wall', 'roof']);
      W.canvas.style.cursor = h ? (h.ud.kind === 'object' ? 'grab' : 'pointer') : 'default';
      return;
    }
    if (!this.drag.moved && Math.hypot(e.clientX - this.downPt.x, e.clientY - this.downPt.y) < 5) return;
    if (!this.drag.moved) { this.drag.moved = true; beginLive(); }
    W.canvas.style.cursor = 'grabbing';
    if (this.drag.kind === 'object') {
      const o = findObj(this.drag.id);
      let pos = placementFor(e, o, this.drag.off);
      if (pos && !e.altKey) {
        const hit = (q) => objectHitsWall(o, q);
        if (!hit(pos)) this.drag.checking = true; // objeto que já nascia dentro da parede pode sair livremente
        else if (this.drag.checking) {
          const px = { ...pos, z: o.z }, pz = { ...pos, x: o.x };
          // desliza só em X ou só em Z; se os dois estiverem livres, vence o de maior deslocamento
          const okX = !hit(px), okZ = !hit(pz);
          if (okX && okZ) pos = Math.abs(pos.x - o.x) >= Math.abs(pos.z - o.z) ? px : pz;
          else pos = okX ? px : okZ ? pz : null;
        }
      }
      if (pos) live((d) => { const oo = d.objects.find((x) => x.id === o.id); Object.assign(oo, pos); }, 'objects');
      sync();
    } else if (this.drag.kind === 'group') {
      const p = ground(e);
      if (!p) return;
      const dr = this.drag, st = e.altKey ? 0.01 : Math.min(0.25, W.gridStep || 0.25);
      let dx = snap(p.x - dr.start.x, st), dz = snap(p.z - dr.start.z, st);
      if (dx === dr.lx && dz === dr.lz) return;
      if (!e.altKey) {
        // se algum móvel bateria numa parede no caminho, o grupo vai só até onde dá (para inteiro, encostado)
        const fx = dr.lx || 0, fz = dr.lz || 0;
        const n = Math.max(1, Math.round(Math.hypot(dx - fx, dz - fz) / st));
        let ok = null;
        for (let k = n; k >= 1 && !ok; k--) {
          const cx = snap(fx + ((dx - fx) * k) / n, st), cz = snap(fz + ((dz - fz) * k) / n, st);
          if (!groupHitsWall(dr.items, cx, cz, fx, fz)) ok = { cx, cz };
        }
        if (!ok) return;
        dx = ok.cx; dz = ok.cz;
        if (dx === dr.lx && dz === dr.lz) return;
      }
      dr.lx = dx; dr.lz = dz;
      live((d) => moveItems(d, dr.items, dx, dz), 'objects');
      sync();
    } else if (this.drag.kind === 'wall') {
      // o arraste usa um plano na altura onde a parede foi clicada: funciona mesmo clicando acima do horizonte
      const p = planePoint(ndcFromEvent(e), this.drag.planeY);
      if (!p) return;
      const dr = this.drag, w0 = dr.orig.find((x) => x.id === dr.id);
      const { nx, nz } = wallNormalA(w0);
      const d = snap((p.x - dr.start.x) * nx + (p.z - dr.start.z) * nz, gridStep(e));
      if (d === dr.lastD) return;
      const walls = moveWallKeepingLinks(dr.orig, dr.id, nx * d, nz * d);
      if (!walls) {
        if (!dr.warned) { dr.warned = true; toast('Não dá para mover mais: ' + moveWallKeepingLinks.why + '.', 'warn'); }
        return;
      }
      dr.lastD = d;
      live((dd) => {
        dd.levels[dr.level].walls = walls;
        for (const m of dr.objs) { const oo = dd.objects.find((x) => x.id === m.id); if (oo) { oo.x = Math.round((m.x + nx * d) * 1000) / 1000; oo.z = Math.round((m.z + nz * d) * 1000) / 1000; } }
        // redes presas na parede: se reajustam entre as paredes na nova posição
        for (const m of dr.spans) { const oo = dd.objects.find((x) => x.id === m.id); if (oo) Object.assign(oo, fitSpan(m.x + (nx * d) / 2, m.z + (nz * d) / 2, m.rot, dr.level, false)); }
      });
      sync();
    } else if (this.drag.kind === 'opening') {
      const rec = W.walls.get(this.drag.wallId);
      if (!rec) return;
      const p = planePoint(ndcFromEvent(e), this.drag.hitY);
      if (!p) return;
      const w = rec.wall;
      // puxar a porta/janela para longe da parede (mais de 30 cm) passa a arrastar a parede inteira
      const { nx, nz } = wallNormalA(w);
      const away = (p.x - w.x1) * nx + (p.z - w.z1) * nz;
      if (rec.level === S.level && Math.abs(away) > 0.3) {
        const dr0 = this.drag;
        live((d) => { const op = d.levels[rec.level].walls.find((x) => x.id === w.id)?.openings.find((x) => x.id === dr0.oid); if (op && dr0.t0 != null) op.t = dr0.t0; });
        sync();
        this.drag = wallDrag(w.id, dr0.ndc, dr0.hitY);
        if (this.drag) { this.drag.moved = true; const sel = { kind: 'wall', id: w.id }; setSelection(sel); bus.emit('select', sel); this.move(e); }
        return;
      }
      const ps = pointSeg(p.x, p.z, w.x1, w.z1, w.x2, w.z2);
      live((d) => {
        const ww = d.levels[rec.level].walls.find((x) => x.id === w.id);
        const op = ww.openings.find((x) => x.id === this.drag.oid);
        const len = wallLen(ww);
        let t = snap(ps.t * len, 0.05);
        t = clamp(t, op.w / 2 + 0.05, len - op.w / 2 - 0.05);
        if (!ww.openings.some((x) => x !== op && Math.abs(x.t - t) < (x.w + op.w) / 2 + 0.05)) op.t = t;
      });
      sync();
    }
  },
  up() {
    if (this.marq) {
      this.marq.div?.remove();
      this.marq = null;
      bus.emit('select', W.selection);
      return;
    }
    if (this.drag?.moved) { endLive(); bus.emit('select', W.selection); }
    this.drag = null;
  },
};

// ---------- Vários objetos ao mesmo tempo ----------
const r3 = (v) => Math.round(v * 1000) / 1000;
export function selectedIds() {
  const s = W.selection;
  return s?.kind === 'group' ? [...s.ids] : s?.kind === 'object' ? [s.id] : [];
}

// Objetos do andar atual cujo centro (na tela) cai dentro do retângulo
function objectsInRect(rect) {
  const cam = activeCamera(), rc = W.canvas.getBoundingClientRect();
  const box = new THREE.Box3(), c = new THREE.Vector3(), out = [];
  for (const o of S.data.objects) {
    if ((o.level ?? 0) !== S.level) continue;
    const rec = W.objs.get(o.id);
    if (!rec?.group.visible) continue;
    box.setFromObject(rec.group).getCenter(c);
    c.project(cam);
    if (c.z > 1) continue; // atrás da câmera
    const x = rc.left + ((c.x + 1) / 2) * rc.width, y = rc.top + ((1 - c.y) / 2) * rc.height;
    if (x >= rect.l && x <= rect.r && y >= rect.t && y <= rect.b) out.push(o.id);
  }
  return out;
}

// Algum móvel do grupo entraria numa parede indo de (fx, fz) até (dx, dz)? Confere o caminho a cada 10 cm,
// para um arraste rápido não pular para o outro lado da parede.
function groupHitsWall(items, dx, dz, fx = 0, fz = 0) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx - fx, dz - fz) / 0.1));
  return items.some((it) => {
    const o = findObj(it.id), def = objectDef(o);
    if (!def || def.wall || def.span || it.hit0) return false;
    for (let i = 1; i <= n; i++) if (objectHitsWall(o, { x: it.x + fx + ((dx - fx) * i) / n, z: it.z + fz + ((dz - fz) * i) / n })) return true;
    return false;
  });
}

function moveItems(d, items, dx, dz) {
  for (const it of items) {
    const o = d.objects.find((q) => q.id === it.id);
    if (!o) continue;
    o.x = r3(it.x + dx); o.z = r3(it.z + dz);
    if (objectDef(o)?.span) Object.assign(o, fitSpan(o.x, o.z, o.rot || 0, o.level ?? 0, false));
  }
}

// Direção no chão de uma seta, a partir da câmera, no eixo X ou Z mais próximo
function arrowDelta(key, step) {
  const cam = W.planMode ? W.ortho : W.camera, tg = W.planMode ? W.controlsO.target : W.controls.target;
  let fx = tg.x - cam.position.x, fz = tg.z - cam.position.z;
  if (W.planMode || Math.hypot(fx, fz) < 1e-3) { fx = 0; fz = -1; }
  const rx = -fz, rz = fx;
  let dx = 0, dz = 0;
  if (key === 'ArrowUp') { dx = fx; dz = fz; } else if (key === 'ArrowDown') { dx = -fx; dz = -fz; } else if (key === 'ArrowRight') { dx = rx; dz = rz; } else { dx = -rx; dz = -rz; }
  return Math.abs(dx) >= Math.abs(dz) ? { dx: Math.sign(dx) * step, dz: 0 } : { dx: 0, dz: Math.sign(dz) * step };
}

export function nudgeGroup(ids, key, e) {
  const { dx, dz } = arrowDelta(key, e.altKey ? 0.01 : e.shiftKey ? 0.25 : 0.05);
  const items = ids.map((id) => findObj(id)).filter(Boolean).map((o) => ({ id: o.id, x: o.x, z: o.z, hit0: objectHitsWall(o, {}) }));
  if (!e.altKey && groupHitsWall(items, dx, dz)) { toast('Não dá para mover: algum móvel encostaria na parede. Segure Alt para mover livre.'); return; }
  edit((d) => moveItems(d, items, dx, dz));
  bus.emit('select', W.selection);
}

// Gira o grupo inteiro em volta do centro dele
export function rotateGroup(ids, ang, e) {
  const objs = ids.map((id) => findObj(id)).filter(Boolean);
  if (!objs.length) return;
  const cx = objs.reduce((a, o) => a + o.x, 0) / objs.length, cz = objs.reduce((a, o) => a + o.z, 0) / objs.length;
  const c = Math.cos(ang), sn = Math.sin(ang);
  const next = objs.map((o) => { const dx = o.x - cx, dz = o.z - cz; return { id: o.id, x: r3(cx + dx * c + dz * sn), z: r3(cz - dx * sn + dz * c), rot: (o.rot || 0) + ang }; });
  if (!e?.altKey && next.some((n) => { const o = findObj(n.id), def = objectDef(o); return def && !def.wall && !def.span && !objectHitsWall(o, {}) && objectHitsWall(o, n); })) {
    toast('Não dá para girar aqui: algum móvel encostaria na parede. Segure Alt para girar livre.'); return;
  }
  edit((d) => {
    for (const n of next) {
      const o = d.objects.find((q) => q.id === n.id);
      Object.assign(o, { x: n.x, z: n.z, rot: n.rot });
      if (objectDef(o)?.span) Object.assign(o, fitSpan(o.x, o.z, o.rot, o.level ?? 0, false));
    }
  });
  bus.emit('select', W.selection);
}

// Começa o arraste de uma parede: guarda as paredes do andar, os itens que vão junto e as redes presas nela.
function wallDrag(id, ndc, planeY) {
  const rec = W.walls.get(id);
  if (!rec || rec.level !== S.level) return null;
  const start = planePoint(ndc, planeY);
  if (!start) return null;
  const orig = JSON.parse(JSON.stringify(S.data.levels[rec.level].walls));
  const chain = orig.filter((x) => wallChainIds(orig, id).has(x.id));
  const objs = attachedToWalls(chain, rec.level).map((o) => ({ id: o.id, x: o.x, z: o.z }));
  const spans = spansOnWalls(chain, rec.level).map((o) => ({ id: o.id, x: o.x, z: o.z, rot: o.rot || 0 }));
  return { kind: 'wall', id, level: rec.level, start, planeY, orig, objs, spans, moved: false };
}

// Redes (itens com span) com um dos ganchos numa dessas paredes
function spansOnWalls(walls, level) {
  return S.data.objects.filter((o) => (o.level ?? 0) === level && objectDef(o)?.span && !o.free).filter((o) => {
    const r = o.rot || 0, hx = Math.cos(r) * (o.len || 3) / 2, hz = -Math.sin(r) * (o.len || 3) / 2;
    return [[o.x + hx, o.z + hz], [o.x - hx, o.z - hz]].some(([ex, ez]) => walls.some((w) => {
      const ps = pointSeg(ex, ez, w.x1, w.z1, w.x2, w.z2);
      return ps.t > -0.02 && ps.t < 1.02 && ps.d < (w.t || 0.15) / 2 + 0.35;
    }));
  });
}

// Ids da parede `id` e das paredes emendadas na mesma reta (ponta com ponta), que andam juntas no arraste.
export function wallChainIds(walls, id) {
  const w = walls.find((x) => x.id === id);
  if (!w) return new Set();
  const near = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz) < 0.02;
  const L0 = Math.hypot(w.x2 - w.x1, w.z2 - w.z1) || 1, ux = (w.x2 - w.x1) / L0, uz = (w.z2 - w.z1) / L0;
  const onLine = (x, z) => Math.abs((x - w.x1) * uz - (z - w.z1) * ux) < 0.02;
  const ends = (o) => [[o.x1, o.z1], [o.x2, o.z2]];
  const chain = [w];
  for (let grow = true; grow; ) {
    grow = false;
    for (const o of walls) {
      if (chain.includes(o) || !onLine(o.x1, o.z1) || !onLine(o.x2, o.z2)) continue;
      if (chain.some((c) => ends(c).some(([cx, cz]) => ends(o).some(([qx, qz]) => near(cx, cz, qx, qz))))) { chain.push(o); grow = true; }
    }
  }
  return new Set(chain.map((c) => c.id));
}

// Objetos do andar presos nessas paredes (tomadas, quadros, armários aéreos) ou encostados nelas (até 5 cm de folga),
// mais o que estiver apoiado em cima desses móveis. Tapetes e itens de teto ficam.
export function attachedToWalls(walls, level) {
  const objs = S.data.objects.filter((o) => (o.level ?? 0) === level);
  const foot = (o) => {
    const def = objectDef(o), s = o.s || [1, 1, 1], r = o.rot || 0;
    return { def, hw: (def.w * s[0]) / 2, hd: (def.d * s[2]) / 2, ax: { x: Math.cos(r), z: -Math.sin(r) }, az: { x: Math.sin(r), z: Math.cos(r) } };
  };
  const out = new Set();
  for (const o of objs) {
    const f = foot(o);
    if (!f.def || f.def.rug || f.def.ceiling || f.def.span || ((o.y || 0) > 0.03 && !f.def.wall)) continue;
    for (const w of walls) {
      const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
      if (len < 0.05) continue;
      const ux = (w.x2 - w.x1) / len, uz = (w.z2 - w.z1) / len, nx = -uz, nz = ux;
      const cx = Math.abs(nx * f.ax.x + nz * f.ax.z), cz = Math.abs(nx * f.az.x + nz * f.az.z);
      const across = cx * f.hw + cz * f.hd, along = cx * f.hd + cz * f.hw;
      const sd = (o.x - w.x1) * nx + (o.z - w.z1) * nz, u = (o.x - w.x1) * ux + (o.z - w.z1) * uz;
      if (u < -along || u > len + along) continue;
      const gap = Math.abs(sd) - across - (w.t || 0.15) / 2;
      if (gap > -0.05 && gap < 0.05) { out.add(o); break; }
    }
  }
  // apoiados em cima de um móvel que vai junto
  for (const o of objs) {
    if (out.has(o) || (o.y || 0) <= 0.03 || objectDef(o)?.wall) continue;
    for (const b of out) {
      const f = foot(b);
      if (!f.def || f.def.wall) continue;
      const dx = o.x - b.x, dz = o.z - b.z;
      if (Math.abs(dx * f.ax.x + dz * f.ax.z) <= f.hw && Math.abs(dx * f.az.x + dz * f.az.z) <= f.hd) { out.add(o); break; }
    }
  }
  return [...out];
}

// Move a parede `id` por (ox, oz) mantendo as ligações. Paredes emendadas na mesma linha reta andam juntas
// (uma parede comprida dividida num cruzamento continua reta). Nas pontas e cruzamentos, as vizinhas deslizam
// a ponta comum ao longo da própria linha: esticam ou encolhem e continuam retas. Portas e janelas das vizinhas
// ficam no mesmo lugar; as da parede movida andam com ela. Devolve null se algo ficar com menos de 20 cm.
export function moveWallKeepingLinks(orig, id, ox, oz) {
  const walls = JSON.parse(JSON.stringify(orig));
  const w = walls.find((x) => x.id === id);
  if (!w) return null;
  const near = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz) < 0.02;
  const cross = (ax, az, bx, bz) => ax * bz - az * bx;
  const L0 = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), ux = (w.x2 - w.x1) / L0, uz = (w.z2 - w.z1) / L0;
  const onLine = (x, z) => Math.abs(cross(x - w.x1, z - w.z1, ux, uz)) < 0.02;
  const ends = (o) => [[1, o.x1, o.z1], [2, o.x2, o.z2]];
  // corrente de paredes na mesma reta, ligadas ponta com ponta
  const chain = new Set([w]);
  for (let grow = true; grow; ) {
    grow = false;
    for (const o of walls) {
      if (chain.has(o) || !onLine(o.x1, o.z1) || !onLine(o.x2, o.z2)) continue;
      if ([...chain].some((c) => ends(c).some(([, cx, cz]) => ends(o).some(([, qx, qz]) => near(cx, cz, qx, qz))))) { chain.add(o); grow = true; }
    }
  }
  const px = w.x1 + ox, pz = w.z1 + oz; // um ponto da reta já movida
  const meet = (qx, qz, vx, vz) => {
    const den = cross(ux, uz, vx, vz);
    if (Math.abs(den) < 0.15) return null; // quase paralela
    const t = cross(qx - px, qz - pz, vx, vz) / den;
    return { x: px + ux * t, z: pz + uz * t };
  };
  // cada ponta da corrente: para onde vai, e quem anda junto
  const newPos = new Map(); // "parede|ponta" -> {x,z}
  for (const c of chain) for (const [k, ex, ez] of ends(c)) {
    const links = [];
    for (const o of walls) if (!chain.has(o)) for (const [kk, qx, qz] of ends(o)) if (near(qx, qz, ex, ez)) links.push([o, kk]);
    let target = null;
    for (const [o] of links) if ((target = meet(o.x1, o.z1, o.x2 - o.x1, o.z2 - o.z1))) break;
    target = target || { x: ex + ox, z: ez + oz };
    newPos.set(c.id + '|' + k, target);
    for (const [o, kk] of links) newPos.set(o.id + '|' + kk, target);
  }
  const r = (v) => Math.round(v * 1000) / 1000;
  const touched = new Set();
  for (const o of walls) {
    const a = newPos.get(o.id + '|1'), b = newPos.get(o.id + '|2');
    if (!a && !b) continue;
    touched.add(o);
    const L = Math.hypot(o.x2 - o.x1, o.z2 - o.z1) || 1, dx = (o.x2 - o.x1) / L, dz = (o.z2 - o.z1) / L;
    if (a && o.openings?.length) {
      // o quanto a ponta 1 escorregou ao longo da parede, descontando o deslocamento da própria parede
      const ex = chain.has(o) ? ox : 0, ez = chain.has(o) ? oz : 0;
      const sl = (a.x - o.x1 - ex) * dx + (a.z - o.z1 - ez) * dz;
      for (const op of o.openings) op.t -= sl;
    }
    if (a) { o.x1 = a.x; o.z1 = a.z; }
    if (b) { o.x2 = b.x; o.z2 = b.z; }
  }
  for (const o of touched) {
    o.x1 = r(o.x1); o.z1 = r(o.z1); o.x2 = r(o.x2); o.z2 = r(o.z2);
    const L = Math.hypot(o.x2 - o.x1, o.z2 - o.z1);
    if (L < 0.2) { moveWallKeepingLinks.why = 'uma parede ligada ficaria com menos de 20 cm'; return null; }
    for (const op of o.openings || []) {
      if (op.t - op.w / 2 < -0.01 || op.t + op.w / 2 > L + 0.01) {
        // porta/janela de parede vizinha que encurtou: escorrega para dentro, se ainda couber
        if (chain.has(o) || L < op.w + 0.1) { moveWallKeepingLinks.why = 'uma porta ou janela não caberia mais na parede ligada'; return null; }
        op.t = clamp(op.t, op.w / 2 + 0.05, L - op.w / 2 - 0.05);
      }
      op.t = r(op.t);
    }
  }
  return walls;
}

// Calcula posição (x,z,y,rot) de um objeto sob o cursor: parede, teto, empilhado sobre outro, ou chão
export function placementFor(e, o, off = { x: 0, z: 0 }) {
  const def = objectDef(o);
  if (!def) return null;
  const s = o.s || [1, 1, 1];
  const L = S.level;
  const ndc = ndcFromEvent(e);
  if (def.wall) {
    const h = pick(ndc, ['wall'], { level: L });
    if (h) {
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      n.y = 0; n.normalize();
      const rec = W.walls.get(h.ud.id);
      const w = rec.wall;
      // ponto na face da parede
      const ps = pointSeg(h.point.x, h.point.z, w.x1, w.z1, w.x2, w.z2);
      const t = (w.t || 0.15) / 2;
      const stepT = e.altKey ? 0.01 : 0.1;
      const len = ps.len, tt = snap(ps.t * len, stepT) / len;
      const cx = w.x1 + (w.x2 - w.x1) * tt, cz = w.z1 + (w.z2 - w.z1) * tt;
      const dd = (def.d * s[2]) / 2 + t + 0.005;
      // altura segue o mouse na parede (centro do item no cursor), de 5 em 5 cm; Alt = 1 cm
      const ih = def.h * s[1], top = wallVisibleH(w) - ih;
      const yStep = e.altKey ? 0.01 : 0.05;
      const y = Math.round(clamp(snap(h.point.y - floorY(L) - ih / 2, yStep), 0, Math.max(0, top)) * 1000) / 1000;
      return { x: cx + n.x * dd, z: cz + n.z * dd, rot: Math.atan2(n.x, n.z), y, level: L };
    }
  }
  const p = ground(e);
  if (!p) return null;
  if (def.span) return { ...fitSpan(p.x + off.x, p.z + off.z, o.rot || 0, L), y: 0, level: L };
  const st = e.altKey ? 0.01 : Math.min(0.25, W.gridStep || 0.25); // grade escolhida, no máximo 25 cm
  let x = snap(p.x + off.x, st), z = snap(p.z + off.z, st);
  let y = 0;
  if (def.ceiling) y = LEVEL_H - SLAB - def.h * s[1];
  else if (def.wall) y = o.y ?? def.elev ?? 1.2;
  else if (!def.rug && !def.stairs) {
    const h = pick(ndc, ['object'], { level: L, exclude: o.id });
    if (h && h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > 0.7) {
      const top = h.point.y - floorY(L);
      if (top > 0.03 && top < LEVEL_H - 0.3) { y = top; x = snap(h.point.x, st / 5); z = snap(h.point.z, st / 5); }
    }
  }
  if (y === 0 && !e.altKey && !def.rug && !def.ceiling && !def.wall) ({ x, z } = hugWalls(x, z, o.rot || 0, (def.w * s[0]) / 2, (def.d * s[2]) / 2, L));
  return { x, z, y, level: L };
}

// Encosta o móvel na face da parede quando ele chega perto (até 30 cm), como no The Sims.
// Funciona em canto também: depois da primeira parede, tenta uma perpendicular.
const HUG = 0.3;
export function hugWalls(x, z, rot, hw, hd, level) {
  const walls = S.data.levels[level]?.walls || [];
  const ax = { x: Math.cos(rot), z: -Math.sin(rot) }, az = { x: Math.sin(rot), z: Math.cos(rot) };
  const cands = [];
  for (const w of walls) {
    const ex = w.x2 - w.x1, ez = w.z2 - w.z1, len = Math.hypot(ex, ez);
    if (len < 0.05) continue;
    const ux = ex / len, uz = ez / len, nx = -uz, nz = ux;
    const cx = Math.abs(nx * ax.x + nz * ax.z), cz = Math.abs(nx * az.x + nz * az.z);
    if (Math.max(cx, cz) < 0.996) continue; // só móvel alinhado com a parede
    const across = cx * hw + cz * hd, along = cx * hd + cz * hw;
    const sd = (x - w.x1) * nx + (z - w.z1) * nz;
    const u = (x - w.x1) * ux + (z - w.z1) * uz;
    if (u < -along + 0.05 || u > len + along - 0.05) continue; // precisa estar de frente para a parede
    const want = across + (w.t || 0.15) / 2 + 0.002;
    const gap = Math.abs(sd) - want;
    if (gap > HUG || gap < -Math.min(HUG, across)) continue;
    cands.push({ nx, nz, shift: (Math.sign(sd) || 1) * want - sd, g: Math.abs(gap) });
  }
  cands.sort((a, b) => a.g - b.g);
  const used = [];
  for (const c of cands) {
    if (used.some((u) => Math.abs(u.nx * c.nx + u.nz * c.nz) > 0.1)) continue; // uma parede por direção
    x += c.nx * c.shift; z += c.nz * c.shift; used.push(c);
    if (used.length === 2) break;
  }
  return { x, z };
}

// Rede de deitar: procura duas paredes, uma de cada lado, na direção do comprimento (rot) e estica entre elas.
// Se não achar, tenta girada 90°. Sem paredes: fica no suporte de madeira (free).
export function fitSpan(x, z, rot, level, tryOther = true) {
  const walls = (S.data.levels[level]?.walls || []).filter((w) => (w.style || 'parede') !== 'cerca');
  const attempt = (r) => {
    const dx = Math.cos(r), dz = -Math.sin(r); // eixo X local do objeto no mundo
    const hit = (sx, sz) => {
      let best = Infinity;
      for (const w of walls) {
        const ex = w.x2 - w.x1, ez = w.z2 - w.z1;
        const den = sx * ez - sz * ex;
        if (Math.abs(den) < 1e-6) continue;
        const qx = w.x1 - x, qz = w.z1 - z;
        const t = (qx * ez - qz * ex) / den; // distância no raio até o eixo da parede
        const u = (qx * sz - qz * sx) / den; // posição ao longo da parede (0..1)
        if (t <= 0.05 || u < -0.02 || u > 1.02) continue;
        const len = Math.hypot(ex, ez);
        const cos = Math.abs(den) / len; // seno do ângulo entre raio e parede
        const face = t - (w.t || 0.15) / 2 / Math.max(cos, 0.2);
        if (face > 0.05 && face < best) best = face;
      }
      return best;
    };
    const a = hit(dx, dz), b = hit(-dx, -dz);
    if (!isFinite(a) || !isFinite(b)) return null;
    const len = a + b;
    if (len < 1.6 || len > 6) return null;
    const mid = (a - b) / 2;
    return { x: x + dx * mid, z: z + dz * mid, rot: r, len: Math.round(len * 1000) / 1000, free: false };
  };
  return attempt(rot) || (tryOther && attempt(rot + Math.PI / 2)) || { x: snap(x, 0.05), z: snap(z, 0.05), rot, len: 3.0, free: true };
}

tools.place = {
  hint: 'Clique para colocar · itens de parede sobem e descem com o mouse · Shift mantém colocando · R gira · Alt = posição livre · Esc cancela',
  start(opts) {
    clearHelpers();
    const def = objectDef(opts.type);
    this.obj = { id: '__ghost', type: opts.type, level: S.level, x: 0, z: 0, y: def?.elev || 0, rot: opts.rot || 0, colors: opts.colors ? { ...opts.colors } : undefined, s: opts.s };
    this.rebuild();
  },
  rebuild() {
    clearHelpers();
    const rec = makeObjectRecord(this.obj, true);
    if (!rec) return;
    this.ghost = rec.group;
    this.bad = false;
    W.helpers.add(this.ghost);
    this.ghost.visible = false;
  },
  move(e) {
    const pos = placementFor(e, this.obj);
    if (!pos || !this.ghost) return;
    const reshape = pos.len !== undefined && (pos.len !== this.obj.len || pos.free !== this.obj.free);
    Object.assign(this.obj, pos);
    if (reshape) this.rebuild();
    this.bad = blockedAt(this.obj, {}, e);
    tintGhost(this.ghost, this.bad);
    if (this.bad) showTip(e, 'Não cabe aqui: está dentro de uma parede · Alt = posição livre');
    else if (!objectDef(this.obj)?.span) showTip(e, null);
    if (!this.bad && objectDef(this.obj)?.span) showTip(e, this.obj.free ? 'Sem duas paredes por perto: rede com suporte · R gira' : `Entre paredes: ${(this.obj.len * 100).toFixed(0)} cm`);
    this.ghost.visible = true;
    this.ghost.position.set(pos.x, floorY(S.level) + pos.y, pos.z);
    this.ghost.rotation.y = this.obj.rot;
    W.canvas.style.cursor = this.bad ? 'not-allowed' : 'copy';
  },
  down(e) {
    if (!this.ghost?.visible) return;
    if (this.bad && !e.altKey) return;
    const o = { ...this.obj, id: 'o' + uid(), level: S.level };
    if (!o.colors) delete o.colors;
    if (!o.s) delete o.s;
    edit((d) => d.objects.push(o));
    if (!e.shiftKey) {
      setTool('select');
      setSelection({ kind: 'object', id: o.id });
      bus.emit('select', W.selection);
    }
  },
  key(e) {
    if (e.key.toLowerCase() === 'r') {
      // a rede gira de 45 em 45° (pode ficar na diagonal, de canto a canto)
      this.obj.rot = (this.obj.rot || 0) + (e.shiftKey ? Math.PI / 12 : objectDef(this.obj)?.span ? Math.PI / 4 : Math.PI / 2);
      if (objectDef(this.obj)?.span) {
        Object.assign(this.obj, fitSpan(this.obj.x, this.obj.z, this.obj.rot, S.level, false));
        this.rebuild();
        if (this.ghost) { this.ghost.visible = true; this.ghost.position.set(this.obj.x, floorY(S.level), this.obj.z); }
      }
      if (this.ghost) {
        this.ghost.rotation.y = this.obj.rot;
        this.bad = blockedAt(this.obj, {}, e);
        tintGhost(this.ghost, this.bad);
      }
      return true;
    }
  },
  end() { clearHelpers(); const tp = tip(); if (tp) tp.style.display = 'none'; },
};

function previewWallMesh(x1, z1, x2, z2) {
  const p = wallProps();
  const w = { id: 'pv', x1, z1, x2, z2, ...p, openings: [] };
  return ghostify(buildWall(w, S.level), null);
}

const exactLen = () => (T.opts.wallLenCm > 0 ? T.opts.wallLenCm / 100 : 0);
const dirVec = (deg) => ({ x: Math.round(Math.cos(rad(deg)) * 1e6) / 1e6, z: Math.round(Math.sin(rad(deg)) * 1e6) / 1e6 });
const m2 = (v) => fmtM(v);

tools.wall = {
  get hint() {
    return exactLen()
      ? `Parede de ${m2(exactLen())}: clique para colocar · arraste para escolher a direção · R gira 90°`
      : 'Arraste para desenhar paredes · Alt = sem encaixe · ângulos de 45° · ou digite a medida no painel';
  },
  down(e) {
    const p = ground(e);
    if (!p) return;
    const st = gridStep(e);
    this.a = { x: snap(p.x, st), z: snap(p.z, st) };
    const L = exactLen();
    if (L) { const d = dirVec(T.opts.wallDir); this.b = { x: this.a.x + d.x * L, z: this.a.z + d.z * L }; } else this.b = { ...this.a };
  },
  move(e) {
    const p = ground(e);
    if (!p) return;
    const st = gridStep(e);
    const cursor = { x: snap(p.x, st), z: snap(p.z, st) };
    this.drawCursor(cursor);
    const L = exactLen();
    const dragging = this.a && (e.buttons & 1);
    if (!dragging) {
      if (L) {
        // prévia da parede com medida exata saindo do cursor
        const d = dirVec(T.opts.wallDir);
        clearHelpers();
        W.helpers.add(previewWallMesh(cursor.x, cursor.z, cursor.x + d.x * L, cursor.z + d.z * L));
        showTip(e, `${m2(L)} · clique para colocar`);
      } else showTip(e, null);
      return;
    }
    let dx = cursor.x - this.a.x, dz = cursor.z - this.a.z;
    const ang = Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) * (Math.PI / 4);
    if (L) {
      if (Math.hypot(dx, dz) > 0.3) T.opts.wallDir = Math.round(deg(ang) + 360) % 360;
      const d = dirVec(T.opts.wallDir);
      dx = d.x * L; dz = d.z * L;
    } else if (Math.abs(Math.sin(ang)) < 0.01) dz = 0;
    else if (Math.abs(Math.cos(ang)) < 0.01) dx = 0;
    else { const m = snap((Math.abs(dx) + Math.abs(dz)) / 2, st); dx = Math.sign(dx) * m; dz = Math.sign(dz) * m; }
    this.b = { x: this.a.x + dx, z: this.a.z + dz };
    clearHelpers();
    if (Math.hypot(dx, dz) > 0.01) W.helpers.add(previewWallMesh(this.a.x, this.a.z, this.b.x, this.b.z));
    showTip(e, m2(Math.hypot(dx, dz)));
  },
  drawCursor(c) {
    if (!this.cur) {
      this.cur = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), new THREE.MeshBasicMaterial({ color: '#7CFC00' }));
    }
    if (!this.cur.parent) W.scene.add(this.cur);
    this.cur.position.set(c.x, floorY(S.level) + 0.03, c.z);
  },
  up(e) {
    clearHelpers();
    showTip(e, null);
    if (!this.a) return;
    const { a, b } = this;
    this.a = null;
    if (Math.hypot(b.x - a.x, b.z - a.z) < 0.1) return;
    buildWithWarning(S.level, (d) => addWallsSmart(d, S.level, [{ x1: a.x, z1: a.z, x2: b.x, z2: b.z }], wallProps()));
  },
  key(e) {
    if (e.key.toLowerCase() !== 'r' || !exactLen()) return false;
    T.opts.wallDir = (T.opts.wallDir + (e.shiftKey ? 45 : 90)) % 360;
    bus.emit('tool-opts');
    return true;
  },
  end() { clearHelpers(); this.cur?.removeFromParent(); },
};

function rectFrom(a, b) {
  return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
}
function rectMesh(r, color, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.01, r.x1 - r.x0), Math.max(0.01, r.z1 - r.z0)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.set((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2);
  return m;
}

const exactRoom = () => (T.opts.roomWCm > 0 && T.opts.roomDCm > 0 ? { w: T.opts.roomWCm / 100, d: T.opts.roomDCm / 100 } : null);

function roomPreview(r, e) {
  clearHelpers();
  W.helpers.add(rectMesh(r, '#7CFC00', floorY(S.level) + 0.03));
  for (const [x1, z1, x2, z2] of [[r.x0, r.z0, r.x1, r.z0], [r.x1, r.z0, r.x1, r.z1], [r.x1, r.z1, r.x0, r.z1], [r.x0, r.z1, r.x0, r.z0]]) W.helpers.add(previewWallMesh(x1, z1, x2, z2));
  showTip(e, `${fmtM(r.x1 - r.x0)} × ${fmtM(r.z1 - r.z0)} = ${((r.x1 - r.x0) * (r.z1 - r.z0)).toFixed(2).replace('.', ',')} m²`);
}

function buildRoom(r) {
  buildWithWarning(S.level, (d) => {
    addWallsSmart(d, S.level, [
      { x1: r.x0, z1: r.z0, x2: r.x1, z2: r.z0 }, { x1: r.x1, z1: r.z0, x2: r.x1, z2: r.z1 },
      { x1: r.x1, z1: r.z1, x2: r.x0, z2: r.z1 }, { x1: r.x0, z1: r.z1, x2: r.x0, z2: r.z0 },
    ], wallProps());
    floorAddRect(getLevel(S.level), r.x0, r.z0, r.x1, r.z1, T.opts.roomFloor);
  });
}

tools.room = {
  get hint() {
    const x = exactRoom();
    return x ? `Cômodo ${fmtM(x.w)} × ${fmtM(x.d)}: clique para colocar (canto superior esquerdo no cursor) · R gira` : 'Arraste para criar um cômodo com paredes e piso · ou digite as medidas no painel';
  },
  exactRect(e) {
    const x = exactRoom(); const p = ground(e);
    if (!x || !p) return null;
    const st = gridStep(e);
    const c = { x: snap(p.x, st), z: snap(p.z, st) };
    return { x0: c.x, z0: c.z, x1: c.x + x.w, z1: c.z + x.d };
  },
  down(e) {
    if (exactRoom()) { this.exact = this.exactRect(e); return; }
    const p = ground(e); if (!p) return; const st = gridStep(e); this.a = { x: snap(p.x, st), z: snap(p.z, st) };
  },
  move(e) {
    if (exactRoom()) { const r = this.exactRect(e); if (r) roomPreview(r, e); return; }
    if (!this.a || !(e.buttons & 1)) return;
    const p = ground(e); if (!p) return;
    const st = gridStep(e);
    this.b = { x: snap(p.x, st), z: snap(p.z, st) };
    const r = rectFrom(this.a, this.b);
    clearHelpers();
    if (r.x1 - r.x0 < 0.5 || r.z1 - r.z0 < 0.5) return;
    roomPreview(r, e);
  },
  up(e) {
    clearHelpers(); showTip(e, null);
    if (this.exact) { const r = this.exact; this.exact = null; buildRoom(r); return; }
    if (!this.a || !this.b) { this.a = null; return; }
    const r = rectFrom(this.a, this.b);
    this.a = this.b = null;
    if (r.x1 - r.x0 < 0.5 || r.z1 - r.z0 < 0.5) return;
    buildRoom(r);
  },
  key(e) {
    if (e.key.toLowerCase() !== 'r' || !exactRoom()) return false;
    [T.opts.roomWCm, T.opts.roomDCm] = [T.opts.roomDCm, T.opts.roomWCm];
    bus.emit('tool-opts');
    return true;
  },
  end() { clearHelpers(); },
};

// Piso: Pincel (padrão) pinta quadradinhos do tamanho da grade por onde o mouse passa com o botão apertado;
// Retângulo cobre a área arrastada. Os dois usam ladrilhos parciais (floors.js), então chegam perto de paredes
// em diagonal. Shift+clique preenche o cômodo inteiro.
const floorCell = () => Math.min(1, W.gridStep || 0.25);
const r4 = (v) => Math.round(v * 10000) / 10000;
const cellOf = (p, c) => ({ x0: r4(Math.floor(p.x / c + 1e-6) * c), z0: r4(Math.floor(p.z / c + 1e-6) * c) });

tools.floor = {
  hint: 'Pincel: segure o botão e passe o mouse para colocar piso · Retângulo: arraste uma área · Shift+clique preenche o cômodo inteiro',
  down(e) {
    const p = ground(e); if (!p) return;
    clearHelpers();
    if (e.shiftKey) { this.fillRoom(p); return; }
    if (T.opts.floorMode !== 'retangulo') {
      this.brush = { last: p, done: new Set() };
      beginLive();
      this.paintSeg(p, p);
      return;
    }
    const c = floorCell();
    this.a = cellOf(p, c);
    this.b = { ...this.a };
    this.drawPrev();
  },
  move(e) {
    const p = ground(e); if (!p) return;
    const c = floorCell();
    if (this.brush && e.buttons & 1) { this.paintSeg(this.brush.last, p); this.brush.last = p; }
    if (!this.a || !(e.buttons & 1)) {
      const k = cellOf(p, c);
      clearHelpers();
      W.helpers.add(rectMesh({ x0: k.x0, x1: k.x0 + c, z0: k.z0, z1: k.z0 + c }, T.opts.floorErase ? '#ff4444' : '#7CFC00', floorY(S.level) + 0.03));
      return;
    }
    this.b = cellOf(p, c);
    this.drawPrev();
    const r = this.rect();
    showTip(e, `${fmtM(r.x1 - r.x0)} × ${fmtM(r.z1 - r.z0)}`);
  },
  // pinta as células no caminho do mouse (amostra a cada meia célula para não pular nenhuma)
  paintSeg(a, b) {
    const c = floorCell(), br = this.brush;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (c / 2)));
    const cells = [];
    for (let i = 0; i <= n; i++) {
      const k = cellOf({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }, c);
      const key = k.x0 + ',' + k.z0;
      if (br.done.has(key)) continue;
      br.done.add(key); cells.push(k);
    }
    if (!cells.length) return;
    live(() => {
      const lev = getLevel(S.level);
      for (const k of cells) {
        if (T.opts.floorErase) floorRemoveRect(lev, k.x0, k.z0, r4(k.x0 + c), r4(k.z0 + c));
        else floorAddRect(lev, k.x0, k.z0, r4(k.x0 + c), r4(k.z0 + c), T.opts.floorSpec);
      }
    });
    sync();
  },
  fillRoom(p) {
    edit(() => {
      const lev = getLevel(S.level);
      const reg = roomRegion(S.level, Math.floor(p.x), Math.floor(p.z));
      const tiles = [...reg.tiles].filter((k) => (reg.outside ? lev.floors[k] : true));
      for (const k of tiles) {
        if (T.opts.floorErase) delete lev.floors[k];
        else lev.floors[k] = { ...T.opts.floorSpec };
      }
    });
  },
  rect() {
    const c = floorCell();
    return { x0: Math.min(this.a.x0, this.b.x0), z0: Math.min(this.a.z0, this.b.z0), x1: r4(Math.max(this.a.x0, this.b.x0) + c), z1: r4(Math.max(this.a.z0, this.b.z0) + c) };
  },
  drawPrev() { clearHelpers(); W.helpers.add(rectMesh(this.rect(), T.opts.floorErase ? '#ff4444' : '#7CFC00', floorY(S.level) + 0.03)); },
  up(e) {
    showTip(e, null);
    if (this.brush) { this.brush = null; endLive(); return; }
    clearHelpers();
    if (!this.a) return;
    const r = this.rect();
    this.a = null;
    edit(() => {
      const lev = getLevel(S.level);
      if (T.opts.floorErase) floorRemoveRect(lev, r.x0, r.z0, r.x1, r.z1);
      else floorAddRect(lev, r.x0, r.z0, r.x1, r.z1, T.opts.floorSpec);
    });
  },
  end() { clearHelpers(); if (this.brush) { this.brush = null; endLive(); } },
};

tools.opening = {
  hint: 'Passe sobre uma parede e clique para colocar · Alt = posição livre',
  move(e) {
    const def = openingDef(T.opts.opening);
    const size = openingSize(T.opts.opening);
    let h = pick(ndcFromEvent(e), ['wall', 'opening'], { level: S.level });
    if (!h) {
      // perto da base de uma parede (paredes rebaixadas): gruda na parede mais próxima
      const g = ground(e);
      if (g) {
        let best = null;
        for (const w of S.data.levels[S.level]?.walls || []) {
          const ps = pointSeg(g.x, g.z, w.x1, w.z1, w.x2, w.z2);
          if (ps.d < 0.6 && (!best || ps.d < best.d)) best = { d: ps.d, w };
        }
        if (best) h = { ud: { kind: 'wall', id: best.w.id }, point: g };
      }
    }
    let pv = null;
    if (h && W.walls.get(h.ud.id)) {
      const rec = W.walls.get(h.ud.id);
      const w = rec.wall;
      if ((w.style || 'parede') === 'parede') {
        const len = wallLen(w);
        const ps = pointSeg(h.point.x, h.point.z, w.x1, w.z1, w.x2, w.z2);
        const st = e.altKey ? 0.05 : 0.25;
        let t = snap(ps.t * len, st);
        const ow = Math.min(size.w, len - 0.1);
        t = clamp(t, ow / 2 + 0.05, len - ow / 2 - 0.05);
        // vão livre pode ir até o teto; portas e janelas deixam 10 cm de verga
        const maxH = (w.h || LEVEL_H + BASE) - BASE - (def.empty ? 0 : 0.1);
        const sill = Math.min(size.sill, Math.max(0, maxH - 0.3));
        const oh = Math.min(size.h, maxH - sill);
        const ok = oh > 0.3 && !(w.openings || []).some((x) => x.id !== '__pv' && Math.abs(x.t - t) < (x.w + ow) / 2 + 0.03);
        if (ok) pv = { wallId: w.id, op: { id: '__pv', type: T.opts.opening, t, w: ow, h: oh, sill, colors: { ...def.colors } } };
        if (ok) showTip(e, `${Math.round(ow * 100)} × ${Math.round(oh * 100)} cm` + (def.kind === 'window' ? ` · peitoril ${Math.round(sill * 100)} cm` : ''));
      }
    }
    if (!pv) showTip(e, null);
    const k = JSON.stringify(pv);
    if (k !== this.k) { this.k = k; W.preview = pv; sync(); }
    W.canvas.style.cursor = pv ? 'copy' : 'not-allowed';
  },
  down() {
    const pv = W.preview;
    if (!pv) return;
    W.preview = null;
    this.k = null;
    edit((d) => {
      for (const lev of d.levels) {
        const w = lev.walls.find((x) => x.id === pv.wallId);
        if (w) { (w.openings ||= []).push({ ...pv.op, id: 'op' + uid() }); break; }
      }
    });
  },
  end() { const tp = tip(); if (tp) tp.style.display = 'none'; if (W.preview) { W.preview = null; this.k = null; sync(); } },
};

tools.roof = {
  hint: 'Arraste sobre a casa para criar um telhado (fica no topo das paredes deste andar)',
  down(e) { const p = ground(e); if (!p) return; this.a = { x: snap(p.x, 0.5), z: snap(p.z, 0.5) }; },
  move(e) {
    if (!this.a || !(e.buttons & 1)) return;
    const p = ground(e); if (!p) return;
    this.b = { x: snap(p.x, 0.5), z: snap(p.z, 0.5) };
    clearHelpers();
    const r = rectFrom(this.a, this.b);
    if (r.x1 - r.x0 < 1 || r.z1 - r.z0 < 1) return;
    W.helpers.add(buildRoof({ id: 'pv', level: S.level, x1: r.x0, z1: r.z0, x2: r.x1, z2: r.z1, ...JSON.parse(JSON.stringify(T.opts.roof)) }, true));
    W.helpers.add(rectMesh(r, '#7CFC00', floorY(S.level) + 0.03));
    showTip(e, `${fmtM(r.x1 - r.x0)} × ${fmtM(r.z1 - r.z0)}`);
  },
  up(e) {
    clearHelpers(); showTip(e, null);
    if (!this.a || !this.b) { this.a = null; return; }
    const r = rectFrom(this.a, this.b);
    this.a = this.b = null;
    if (r.x1 - r.x0 < 1 || r.z1 - r.z0 < 1) return;
    if (W.roofMode === 'auto') W.roofMode = 'on';
    edit((d) => d.roofs.push({ id: 'r' + uid(), level: S.level, x1: r.x0, z1: r.z0, x2: r.x1, z2: r.z1, ...JSON.parse(JSON.stringify(T.opts.roof)) }));
  },
};

export function autoRoof() {
  // telhado vai sempre no andar mais alto que tem paredes
  let L = S.data.levels.length - 1;
  while (L >= 0 && !(S.data.levels[L]?.walls.some((w) => (w.style || 'parede') === 'parede'))) L--;
  if (L < 0) return false;
  const ws = S.data.levels[L].walls.filter((w) => (w.style || 'parede') === 'parede' && (w.h || 3) > 2);
  if (!ws.length) return false;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const w of ws) { x0 = Math.min(x0, w.x1, w.x2); x1 = Math.max(x1, w.x1, w.x2); z0 = Math.min(z0, w.z1, w.z2); z1 = Math.max(z1, w.z1, w.z2); }
  edit((d) => {
    const over = (r) => Math.min(r.x1, r.x2) < x1 && Math.max(r.x1, r.x2) > x0 && Math.min(r.z1, r.z2) < z1 && Math.max(r.z1, r.z2) > z0;
    d.roofs = d.roofs.filter((r) => !over(r));
    d.roofs.push({ id: 'r' + uid(), level: L, x1: x0, z1: z0, x2: x1, z2: z1, ...JSON.parse(JSON.stringify(T.opts.roof)) });
  });
  return true;
}

tools.erase = {
  hint: 'Clique para demolir · arraste para apagar uma área (paredes, pisos e objetos)',
  down(e) {
    const p = ground(e);
    this.a = p ? { x: p.x, z: p.z } : null;
    this.downPt = { x: e.clientX, y: e.clientY };
    this.area = false;
  },
  move(e) {
    if (!this.a || !(e.buttons & 1)) {
      const h = pick(ndcFromEvent(e), ['object', 'opening', 'wall', 'roof'], { level: S.level });
      W.canvas.style.cursor = h ? 'crosshair' : 'default';
      if (h) { const sel = h.ud.kind === 'opening' ? { kind: 'opening', id: h.ud.id, oid: h.ud.oid } : { kind: h.ud.kind, id: h.ud.id }; if (JSON.stringify(sel) !== JSON.stringify(W.selection)) setSelection(sel); }
      else if (W.selection) setSelection(null);
      return;
    }
    if (Math.hypot(e.clientX - this.downPt.x, e.clientY - this.downPt.y) < 6) return;
    this.area = true;
    const p = ground(e); if (!p) return;
    this.b = { x: p.x, z: p.z };
    clearHelpers();
    W.helpers.add(rectMesh(this.rect(), '#ff3b3b', floorY(S.level) + 0.04));
  },
  rect() { const r = rectFrom(this.a, this.b); return { x0: Math.floor(r.x0), x1: Math.ceil(r.x1), z0: Math.floor(r.z0), z1: Math.ceil(r.z1) }; },
  up(e) {
    clearHelpers();
    if (!this.a) return;
    if (this.area && this.b) {
      const r = this.rect();
      const inside = (x, z) => x >= r.x0 - 1e-6 && x <= r.x1 + 1e-6 && z >= r.z0 - 1e-6 && z <= r.z1 + 1e-6;
      edit((d) => {
        const lev = getLevel(S.level);
        lev.walls = lev.walls.filter((w) => !(inside(w.x1, w.z1) && inside(w.x2, w.z2)));
        for (const k of Object.keys(lev.floors)) { const [i, j] = k.split(',').map(Number); if (i >= r.x0 && i < r.x1 && j >= r.z0 && j < r.z1) delete lev.floors[k]; }
        d.objects = d.objects.filter((o) => !(o.level === S.level && inside(o.x, o.z)));
      });
    } else {
      const h = pick(ndcFromEvent(e), ['object', 'opening', 'wall', 'roof'], { level: S.level });
      if (h) deleteThing(h.ud.kind === 'opening' ? { kind: 'opening', id: h.ud.id, oid: h.ud.oid } : { kind: h.ud.kind, id: h.ud.id });
    }
    this.a = this.b = null;
    setSelection(null);
  },
  end() { clearHelpers(); setSelection(null); },
};

export function deleteThing(sel) {
  if (!sel) return;
  if (sel.kind === 'group') {
    const ids = new Set(sel.ids);
    edit((d) => { d.objects = d.objects.filter((o) => !ids.has(o.id)); });
    setSelection(null); bus.emit('select', null);
    return;
  }
  edit((d) => {
    if (sel.kind === 'object') d.objects = d.objects.filter((o) => o.id !== sel.id);
    if (sel.kind === 'roof') d.roofs = d.roofs.filter((o) => o.id !== sel.id);
    for (const lev of d.levels) {
      if (sel.kind === 'wall') lev.walls = lev.walls.filter((w) => w.id !== sel.id);
      if (sel.kind === 'opening') { const w = lev.walls.find((x) => x.id === sel.id); if (w) w.openings = w.openings.filter((o) => o.id !== sel.oid); }
    }
  });
  if (W.selection && W.selection.id === sel.id) { setSelection(null); bus.emit('select', null); }
}

tools.paint = {
  hint: 'Clique para pintar parede/piso/objeto · Shift = cômodo inteiro · Alt = conta-gotas',
  down(e) {
    const h = pick(ndcFromEvent(e), ['wall', 'floor', 'object', 'roof', 'opening'], { level: S.level });
    if (!h) return;
    const spec = T.opts.paint;
    const ud = h.ud;
    if (ud.kind === 'wall') {
      const rec = W.walls.get(ud.id);
      const w = rec.wall;
      const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      const nA = wallNormalA(w);
      const side = n.x * nA.nx + n.z * nA.nz >= 0 ? 'a' : 'b';
      if (e.altKey) { bus.emit('eyedrop', { ...w[side] }); return; }
      edit((d) => {
        const lev = d.levels[rec.level];
        if (e.shiftKey) {
          const { nx, nz } = nA;
          const f = side === 'a' ? 1 : -1;
          const { dx, dz, L } = wallDir(w);
          const px = w.x1 + dx * L / 2 + nx * 0.3 * f, pz = w.z1 + dz * L / 2 + nz * 0.3 * f;
          const reg = roomRegion(rec.level, Math.floor(px), Math.floor(pz));
          for (const ww of lev.walls) {
            if ((ww.style || 'parede') !== 'parede') continue;
            const s = wallSideFacing(ww, reg.tiles);
            if (s.A) ww.a = { ...spec };
            if (s.B) ww.b = { ...spec };
          }
        } else {
          const ww = lev.walls.find((x) => x.id === w.id);
          ww[side] = { ...spec };
        }
      });
    } else if (ud.kind === 'floor') {
      const i = Math.floor(h.point.x + 1e-4), j = Math.floor(h.point.z + 1e-4);
      const L = ud.level;
      if (e.altKey) { const f = floorSpecAt(S.data.levels[L], h.point.x, h.point.z); if (f) bus.emit('eyedrop', f); return; }
      edit((d) => {
        const lev = d.levels[L];
        if (e.shiftKey) {
          const reg = roomRegion(L, i, j);
          for (const k of reg.tiles) floorRepaint(lev, k, spec);
        } else floorPaintAt(lev, h.point.x, h.point.z, spec);
      });
    } else if (ud.kind === 'object') {
      edit((d) => { const o = d.objects.find((x) => x.id === ud.id); o.colors = { ...(o.colors || {}), a: spec.c }; });
    } else if (ud.kind === 'roof') {
      edit((d) => { const r = d.roofs.find((x) => x.id === ud.id); const isRoofTex = ['telha', 'ardosia', 'metal'].includes(spec.t); r.mat = isRoofTex ? { ...spec } : { ...r.mat, c: spec.c }; });
    } else if (ud.kind === 'opening') {
      edit((d) => { for (const lev of d.levels) { const w = lev.walls.find((x) => x.id === ud.id); const o = w?.openings.find((x) => x.id === ud.oid); if (o) o.colors = { ...o.colors, b: spec.c }; } });
    }
  },
  move(e) {
    const h = pick(ndcFromEvent(e), ['wall', 'floor', 'object', 'roof', 'opening'], { level: S.level });
    W.canvas.style.cursor = h ? 'cell' : 'default';
  },
};

// ---------- Gerenciador ----------
export function setTool(name, opts) {
  const prev = tools[T.name];
  if (prev?.end) prev.end();
  T.name = name;
  T.current = tools[name];
  if (typeof T.current?.start === 'function') T.current.start(opts || {});
  W.canvas.style.cursor = 'default';
  bus.emit('tool', name, opts);
  refreshHint();
}

export function refreshHint() {
  const hint = document.getElementById('hint');
  if (hint) hint.textContent = T.current?.hint || '';
}
bus.on('tool-opts', refreshHint);

export function initTools() {
  const cv = W.canvas;
  let downOnCanvas = false;
  cv.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || W.walking) return;
    downOnCanvas = true;
    try { cv.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    T.current?.down?.(e);
  });
  cv.addEventListener('pointermove', (e) => {
    if (W.walking) return;
    T.current?.move?.(e);
  });
  cv.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || !downOnCanvas) return;
    downOnCanvas = false;
    T.current?.up?.(e);
  });
  cv.addEventListener('pointerleave', () => { const t = tip(); if (t) t.style.display = 'none'; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  setTool('select');
}

export function toolKey(e) { return T.current?.key?.(e); }
