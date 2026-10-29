// Geração de geometria da construção: paredes, aberturas, pisos e telhados
import * as THREE from 'three';
import { floorParts, partCovers } from './floors.js';
import { BASE, SLAB, LEVEL_H, floorY, wallBaseY, wallLen, shade, rad } from './util.js';
import { getTexture, texInfo } from './textures.js';
import { S, edit } from './state.js';
import { buildParts } from './objects.js';

// ---------- Aberturas (portas e janelas) ----------
export const OPENINGS = {
  porta: { name: 'Porta', icon: '🚪', kind: 'door', w: 0.9, h: 2.1, sill: 0, colors: { a: '#f4f4f4', b: '#8a6340' } },
  portadupla: { name: 'Porta dupla', icon: '🚪', kind: 'door', w: 1.6, h: 2.2, sill: 0, leaves: 2, colors: { a: '#f4f4f4', b: '#6b4a2f' } },
  portavidro: { name: 'Porta de vidro (correr)', icon: '🪟', kind: 'door', w: 1.8, h: 2.2, sill: 0, glass: true, colors: { a: '#2a2a2a', b: '#2a2a2a' } },
  portagaragem: { name: 'Portão de garagem', icon: '🚗', kind: 'door', w: 2.6, h: 2.3, sill: 0, garage: true, colors: { a: '#e4e8ec', b: '#e4e8ec' } },
  portafrancesa: { name: 'Porta francesa de madeira', icon: '🚪', kind: 'door', w: 1.5, h: 2.15, sill: 0, leaves: 2, panes: true, colors: { a: '#5f2f13', b: '#6f3a18' } },
  portaveneziana: { name: 'Porta veneziana de madeira', icon: '🚪', kind: 'door', w: 0.9, h: 2.15, sill: 0, louver: true, colors: { a: '#5f2f13', b: '#6f3a18' } },
  portabalcao: { name: 'Porta de correr com veneziana', icon: '🚪', kind: 'door', w: 2.4, h: 2.15, sill: 0, slide: true, toggles: [{ key: 'aberta', label: 'Folhas de vidro abertas' }], colors: { a: '#5f2f13', b: '#6f3a18' } },
  arco: { name: 'Vão livre', icon: '⬜', kind: 'door', w: 1.0, h: 2.2, sill: 0, empty: true, colors: { a: '#f4f4f4', b: '#f4f4f4' } },
  janela: { name: 'Janela', icon: '🪟', kind: 'window', w: 1.2, h: 1.2, sill: 1.0, colors: { a: '#f4f4f4', b: '#f4f4f4' } },
  janelagrande: { name: 'Janela grande', icon: '🪟', kind: 'window', w: 2.0, h: 1.4, sill: 0.8, colors: { a: '#2a2a2a', b: '#2a2a2a' } },
  janelapiso: { name: 'Janela piso-teto', icon: '🪟', kind: 'window', w: 2.4, h: 2.6, sill: 0.15, colors: { a: '#2a2a2a', b: '#2a2a2a' } },
  basculante: { name: 'Basculante', icon: '▫️', kind: 'window', w: 0.6, h: 0.6, sill: 1.6, colors: { a: '#f4f4f4', b: '#f4f4f4' } },
  redonda: { name: 'Janela redonda', icon: '⭕', kind: 'window', w: 0.8, h: 0.8, sill: 1.3, round: true, colors: { a: '#f4f4f4', b: '#f4f4f4' } },
};

// Definição de uma abertura: embutida, personalizada (S.data.opendefs) ou, se foi apagada, porta comum
export function openingDef(type) {
  return OPENINGS[type] || S.data?.opendefs?.[type] || OPENINGS.porta;
}

// Cria um tipo personalizado de porta/janela e devolve o id ('o1', 'o2', ...)
export function addOpeningDef(def) {
  return edit((d) => {
    d.opendefs = d.opendefs || {};
    let n = 1;
    while (d.opendefs['o' + n] || OPENINGS['o' + n]) n++;
    const id = 'o' + n;
    const kind = def.kind === 'window' ? 'window' : 'door';
    d.opendefs[id] = {
      id,
      name: def.name || (kind === 'window' ? 'Minha janela' : 'Minha porta'),
      kind,
      w: def.w || (kind === 'window' ? 1.2 : 0.9),
      h: def.h || (kind === 'window' ? 1.2 : 2.1),
      sill: def.sill ?? (kind === 'window' ? 1.0 : 0),
      colors: { a: '#ffffff', b: '#888888', c: '#ffffff', ...(def.colors || {}) },
      parts: def.parts || [],
    };
    return id;
  });
}

const glassMat = () => new THREE.MeshStandardMaterial({ color: '#bfe3f2', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false });

function mk(geo, mat, x, y, z, ud) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (ud) m.userData = { ...ud };
  return m;
}

function buildOpeningModel(o, t, ud) {
  const def = openingDef(o.type);
  const g = new THREE.Group();
  if (def.parts?.length) {
    // modelo personalizado: origem no centro do vão, rente ao piso; frente = +Z
    const inner = buildParts(def.parts, { ...(def.colors || {}), ...(o.colors || {}) }, {});
    inner.scale.set(o.w / (def.w || o.w), o.h / (def.h || o.h), 1);
    inner.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.userData = { ...ud }; } });
    g.add(inner);
    return g;
  }
  const a = new THREE.MeshStandardMaterial({ color: o.colors?.a || def.colors.a, roughness: 0.5 });
  const b = new THREE.MeshStandardMaterial({ color: o.colors?.b || def.colors.b, roughness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.15, metalness: 1 });
  const w = o.w, h = o.h, ft = 0.06, fd = t + 0.03;
  const box = (W, H, D, m, x, y, z) => g.add(mk(new THREE.BoxGeometry(W, H, D), m, x, y, z, ud));
  if (def.round) {
    const ring = mk(new THREE.TorusGeometry(w / 2 - 0.03, 0.04, 8, 32), a, 0, h / 2, 0, ud);
    ring.scale.z = fd / 0.08; g.add(ring);
    const gl = mk(new THREE.CircleGeometry(w / 2 - 0.03, 32), glassMat(), 0, h / 2, 0, ud);
    gl.material.side = THREE.DoubleSide; g.add(gl);
    box(0.03, w - 0.06, 0.03, a, 0, h / 2, 0); box(w - 0.06, 0.03, 0.03, a, 0, h / 2, 0);
  } else {
    // marco
    box(ft, h, fd, a, -w / 2 + ft / 2, h / 2, 0);
    box(ft, h, fd, a, w / 2 - ft / 2, h / 2, 0);
    box(w, ft, fd, a, 0, h - ft / 2, 0);
    if (def.kind === 'window') {
      box(w, ft, fd, a, 0, ft / 2, 0);
      box(w + 0.1, 0.03, fd + 0.08, a, 0, -0.015, 0); // peitoril
      const gl = glassMat();
      box(w - ft * 2, h - ft * 2, 0.01, gl, 0, h / 2, 0);
      if (w > 0.9) box(0.04, h - ft * 2, 0.04, a, 0, h / 2, 0);
      if (h > 1.8) box(w - ft * 2, 0.04, 0.04, a, 0, h * 0.72, 0);
    } else if (def.glass) {
      const gl = glassMat();
      box(w / 2, h - ft, 0.02, gl, -w / 4 + 0.02, (h - ft) / 2, 0.02);
      box(w / 2, h - ft, 0.02, gl, w / 4 - 0.02, (h - ft) / 2, -0.02);
      for (const x of [-w / 2 + 0.03, -0.02, 0.02, w / 2 - 0.03]) box(0.04, h - ft, 0.05, b, x, (h - ft) / 2, x < 0 ? 0.02 : -0.02);
    } else if (def.garage) {
      box(w - 0.04, h - ft, 0.05, b, 0, (h - ft) / 2, 0);
      const line = new THREE.MeshStandardMaterial({ color: shade(o.colors?.b || def.colors.b, -0.25) });
      for (let i = 1; i < 8; i++) { box(w - 0.06, 0.02, 0.06, line, 0, (i * (h - ft)) / 8, 0); }
    } else if (def.slide) {
      // porta balcão de correr: 4 folhas. Venezianas nas pontas (trilho de trás), vidros no meio (trilho da frente, ~3 cm adiante)
      const wa = new THREE.MeshStandardMaterial({ color: o.colors?.a || def.colors.a, roughness: 0.35 });
      const wb = new THREE.MeshStandardMaterial({ color: o.colors?.b || def.colors.b, roughness: 0.35 });
      g.children.forEach((c) => { c.material = wa; });
      const black = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4, metalness: 0.5 });
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const x0 = -w / 2 + ft, sw = (w - ft * 2) / 4;
      const T = 0.04, zB = -0.022, zF = 0.022; // planos: veneziana atrás, vidro na frente
      const LW = sw - 0.004, LH = h - ft - 0.012, st = 0.065, rtop = 0.07;
      // trilho superior (viga larga) e trilho de piso
      box(w - ft * 2, 0.05, fd, wa, 0, h - ft - 0.025, 0);
      box(w - ft * 2, 0.02, fd * 0.85, wa, 0, 0.01, 0);
      const sash = (cx, zc, rbot) => {
        box(st, LH, T, wb, cx - LW / 2 + st / 2, 0.02 + LH / 2, zc);
        box(st, LH, T, wb, cx + LW / 2 - st / 2, 0.02 + LH / 2, zc);
        box(LW - st * 2, rtop, T, wb, cx, 0.02 + LH - rtop / 2, zc);
        box(LW - st * 2, rbot, T, wb, cx, 0.02 + rbot / 2, zc);
        const iw = LW - st * 2, y0 = 0.02 + rbot, y1 = 0.02 + LH - rtop;
        return { iw, y0, y1, ih: y1 - y0, ym: (y0 + y1) / 2 };
      };
      for (const idx of [0, 3]) { // venezianas
        const cx = x0 + sw * (idx + 0.5);
        const { iw, y0, ih, ym, y1 } = sash(cx, zB, 0.09);
        const midY = ih > 1.4 ? ym : null;
        if (midY !== null) box(iw, 0.07, T, wb, cx, midY, zB);
        const n = Math.min(70, Math.max(3, Math.floor(ih / 0.026))), pitch = ih / n;
        for (let k = 0; k < n; k++) {
          const y = y0 + pitch * (k + 0.5);
          if (midY !== null && Math.abs(y - midY) < 0.05) continue;
          const sl = mk(new THREE.BoxGeometry(iw, 0.02, 0.042), wb, cx, y, zB, ud);
          sl.rotation.x = 0.47; g.add(sl);
        }
        const hx = cx + (idx === 0 ? 1 : -1) * (LW / 2 - 0.02);
        for (const sz of [1, -1]) box(0.012, 0.012, 0.016, black, hx, 1.0, zB + sz * (T / 2 + 0.006));
        void y1;
      }
      // folhas de vidro: fechadas ficam no meio; abertas correm para frente das venezianas
      const pos = o.aberta ? [0, 3] : [1, 2];
      pos.forEach((slot, j) => {
        const cx = x0 + sw * (slot + 0.5);
        const { iw, y0, ih, ym } = sash(cx, zF, 0.12);
        const cols = clamp(Math.round(iw / 0.26), 1, 4), rows = clamp(Math.round(ih / 0.38), 2, 7);
        box(iw, ih, 0.008, glassMat(), cx, ym, zF);
        for (let c = 1; c < cols; c++) box(0.03, ih, 0.03, wb, cx - iw / 2 + (iw * c) / cols, ym, zF);
        for (let r = 1; r < rows; r++) box(iw, 0.03, 0.03, wb, cx, y0 + (ih * r) / rows, zF);
        // puxador preto vertical na borda do encontro das folhas (frente e verso)
        const hx = cx + (j === 0 ? 1 : -1) * (LW / 2 - st / 2 - 0.005);
        for (const sz of [1, -1]) {
          box(0.022, 0.18, 0.022, black, hx, 1.0, zF + sz * (T / 2 + 0.018));
          box(0.02, 0.02, 0.03, black, hx, 1.08, zF + sz * (T / 2 + 0.006));
          box(0.02, 0.02, 0.03, black, hx, 0.92, zF + sz * (T / 2 + 0.006));
        }
        if (j === 1) for (const sz of [1, -1]) { // fechadura abaixo do puxador
          const cyl = mk(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 12), black, hx, 0.84, zF + sz * (T / 2 + 0.01), ud);
          cyl.rotation.x = Math.PI / 2; g.add(cyl);
        }
      });
    } else if (def.panes || def.louver) {
      // porta de madeira envernizada: francesa (vidros divididos) ou veneziana (réguas inclinadas)
      const wa = new THREE.MeshStandardMaterial({ color: o.colors?.a || def.colors.a, roughness: 0.35 });
      const wb = new THREE.MeshStandardMaterial({ color: o.colors?.b || def.colors.b, roughness: 0.35 });
      g.children.forEach((c) => { c.material = wa; }); // marco externo em madeira
      const black = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.4, metalness: 0.5 });
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const nl = def.panes ? 2 : 1;
      const LW = (w - ft * 2) / nl - 0.005, LH = h - ft - 0.01, T = 0.045;
      const st = 0.07, rbot = def.panes ? 0.12 : 0.09, rtop = 0.07;
      for (let i = 0; i < nl; i++) {
        const cx = -w / 2 + ft + ((w - ft * 2) / nl) * (i + 0.5);
        box(st, LH, T, wb, cx - LW / 2 + st / 2, LH / 2, 0);
        box(st, LH, T, wb, cx + LW / 2 - st / 2, LH / 2, 0);
        box(LW - st * 2, rtop, T, wb, cx, LH - rtop / 2, 0);
        box(LW - st * 2, rbot, T, wb, cx, rbot / 2, 0);
        const iw = LW - st * 2, y0 = rbot, y1 = LH - rtop, ih = y1 - y0, ym = (y0 + y1) / 2;
        if (def.panes) {
          const cols = clamp(Math.round(iw / 0.26), 1, 4), rows = clamp(Math.round(ih / 0.38), 2, 7);
          box(iw, ih, 0.01, glassMat(), cx, ym, 0);
          for (let c = 1; c < cols; c++) box(0.03, ih, 0.035, wb, cx - iw / 2 + (iw * c) / cols, ym, 0);
          for (let r = 1; r < rows; r++) box(iw, 0.03, 0.035, wb, cx, y0 + (ih * r) / rows, 0);
          // puxador preto vertical junto ao encontro das folhas (frente e verso)
          const hx = cx + (i === 0 ? 1 : -1) * (LW / 2 - st / 2 - 0.005);
          for (const sz of [1, -1]) {
            box(0.022, 0.18, 0.022, black, hx, 1.0, sz * 0.05);
            box(0.02, 0.02, 0.03, black, hx, 1.08, sz * 0.032);
            box(0.02, 0.02, 0.03, black, hx, 0.92, sz * 0.032);
          }
          if (i === 1) { // cilindro da fechadura logo abaixo do puxador
            for (const sz of [1, -1]) {
              const cyl = mk(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 12), black, hx, 0.84, sz * 0.03, ud);
              cyl.rotation.x = Math.PI / 2; g.add(cyl);
            }
          }
        } else {
          const midY = ih > 1.4 ? (y0 + y1) / 2 : null;
          if (midY !== null) box(iw, 0.07, T, wb, cx, midY, 0);
          const n = Math.min(70, Math.max(3, Math.floor(ih / 0.026))), pitch = ih / n;
          for (let k = 0; k < n; k++) {
            const y = y0 + pitch * (k + 0.5);
            if (midY !== null && Math.abs(y - midY) < 0.05) continue;
            const sl = mk(new THREE.BoxGeometry(iw, 0.02, 0.045), wb, cx, y, 0, ud);
            sl.rotation.x = 0.48; // borda da frente mais baixa (~27 graus)
            g.add(sl);
          }
          for (const hy of [0.3, LH - 0.3]) { // dobradiças
            g.add(mk(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 10), black, cx - LW / 2 - 0.004, hy, T / 2 + 0.006, ud));
          }
        }
      }
    } else if (!def.empty) {
      const leaves = def.leaves || 1;
      const lw = (w - ft * 2) / leaves;
      for (let i = 0; i < leaves; i++) {
        const cx = -w / 2 + ft + lw * (i + 0.5);
        box(lw - 0.01, h - ft - 0.01, 0.045, b, cx, (h - ft) / 2, 0);
        // almofadas decorativas
        const pm = new THREE.MeshStandardMaterial({ color: shade(o.colors?.b || def.colors.b, -0.12), roughness: 0.6 });
        box(lw * 0.6, (h - ft) * 0.35, 0.055, pm, cx, (h - ft) * 0.72, 0);
        box(lw * 0.6, (h - ft) * 0.35, 0.055, pm, cx, (h - ft) * 0.28, 0);
        const hx = leaves === 1 ? cx + lw / 2 - 0.08 : cx + (i === 0 ? lw / 2 - 0.06 : -lw / 2 + 0.06);
        box(0.12, 0.025, 0.11, chrome, hx, 1.0, 0);
      }
    }
  }
  return g;
}

// ---------- Paredes ----------
// Caixa com UV em metros (para texturas contínuas)
function wallBox(xa, xb, ya, yb, t, mats, ud) {
  const W = xb - xa, H = yb - ya;
  if (W < 0.002 || H < 0.002) return null;
  const geo = new THREE.BoxGeometry(W, H, t);
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  const cx = (xa + xb) / 2, cy = (ya + yb) / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx, y = pos.getY(i) + cy, z = pos.getZ(i);
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    if (Math.abs(nz) > 0.5) uv.setXY(i, nz > 0 ? x : -x, y);
    else if (Math.abs(nx) > 0.5) uv.setXY(i, z, y);
    else uv.setXY(i, x, z);
  }
  return mk(geo, mats, cx, cy, 0, ud);
}

export function makeSurfaceMat(spec, extra = {}) {
  const t = spec?.t || 'liso';
  const info = texInfo(t);
  return new THREE.MeshStandardMaterial({
    color: spec?.c || info.color || '#ffffff',
    map: t === 'liso' ? null : getTexture(t),
    roughness: info.rough ?? 0.85,
    metalness: t === 'metal' ? 0.4 : 0,
    ...extra,
  });
}

export function buildWall(w, L, preview) {
  const g = new THREE.Group();
  const len = wallLen(w);
  const dx = (w.x2 - w.x1) / (len || 1), dz = (w.z2 - w.z1) / (len || 1);
  g.position.set(w.x1, wallBaseY(L), w.z1);
  g.rotation.y = Math.atan2(-dz, dx);
  const t = w.t || 0.15;
  const h = w.h || LEVEL_H + BASE;
  const style = w.style || 'parede';
  const ud = { kind: 'wall', id: w.id, level: L };
  const matA = makeSurfaceMat(w.a);
  const matB = makeSurfaceMat(w.b);
  const matE = new THREE.MeshStandardMaterial({ color: shade(w.a?.c || '#f4efe6', -0.06), roughness: 0.9 });
  const mats = [matE, matE, matE, matE, matA, matB];
  g.userData = { kind: 'wall', id: w.id, level: L, mats: [matA, matB, matE] };
  const ext = t / 2 - 0.003; // um pouco para dentro: evita faces sobrepostas (cintilação) nos cantos

  if (style === 'cerca' || style === 'guarda' || style === 'vidro') {
    const post = new THREE.MeshStandardMaterial({ color: w.a?.c || '#ffffff', roughness: 0.7 });
    g.userData.mats.push(post);
    const n = Math.max(1, Math.round(len));
    const H = style === 'vidro' ? h : (w.h || 1.1);
    if (style === 'vidro') {
      const gl = glassMat(); g.userData.mats.push(gl);
      g.add(mk(new THREE.BoxGeometry(len, H - 0.1, 0.02), gl, len / 2, H / 2, 0, ud));
      g.add(mk(new THREE.BoxGeometry(len + 0.06, 0.06, 0.08), post, len / 2, H - 0.03, 0, ud));
      g.add(mk(new THREE.BoxGeometry(len + 0.06, 0.06 + BASE, 0.08), post, len / 2, (0.06 + BASE) / 2, 0, ud));
      for (let i = 0; i <= n; i++) g.add(mk(new THREE.BoxGeometry(0.06, H, 0.08), post, (i * len) / n, H / 2, 0, ud));
    } else if (style === 'guarda') {
      const gl = glassMat(); g.userData.mats.push(gl);
      g.add(mk(new THREE.BoxGeometry(len, H - 0.1, 0.02), gl, len / 2, BASE + (H - 0.1) / 2, 0, ud));
      const rail = mk(new THREE.CylinderGeometry(0.03, 0.03, len + 0.04, 12), post, len / 2, BASE + H, 0, ud);
      rail.rotation.z = Math.PI / 2; g.add(rail);
      for (let i = 0; i <= n; i++) g.add(mk(new THREE.BoxGeometry(0.04, H, 0.04), post, (i * len) / n, BASE + H / 2, 0, ud));
    } else {
      for (let i = 0; i <= n; i++) g.add(mk(new THREE.BoxGeometry(0.09, H + 0.05, 0.09), post, (i * len) / n, (H + 0.05) / 2, 0, ud));
      for (const y of [H * 0.3, H * 0.8]) g.add(mk(new THREE.BoxGeometry(len, 0.06, 0.04), post, len / 2, y, 0.05, ud));
      const np = Math.floor(len / 0.14);
      for (let i = 0; i < np; i++) g.add(mk(new THREE.BoxGeometry(0.08, H - 0.05, 0.02), post, 0.07 + i * 0.14, (H - 0.05) / 2, 0.08, ud));
    }
    return g;
  }

  const ops = [...(w.openings || [])];
  if (preview) ops.push(preview);
  ops.sort((p, q) => p.t - q.t);
  let cur = -ext;
  for (const o of ops) {
    const o0 = Math.max(cur, o.t - o.w / 2), o1 = Math.min(len + ext, o.t + o.w / 2);
    if (o1 <= o0) continue;
    const yb = BASE + (o.sill || 0), yt = Math.min(h, yb + o.h);
    const p1 = wallBox(cur, o0, 0, h, t, mats, ud); if (p1) g.add(p1);
    const p2 = wallBox(o0, o1, 0, yb, t, mats, ud); if (p2) g.add(p2);
    const p3 = wallBox(o0, o1, yt, h, t, mats, ud); if (p3) g.add(p3);
    cur = o1;
    const model = buildOpeningModel(o, t, { kind: 'opening', id: w.id, oid: o.id, level: L });
    model.position.set(o.t, yb, 0);
    if (o === preview) {
      model.traverse((m) => { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.6; } });
      // placa invisível no vão: mantém o mouse "na parede" enquanto a prévia aparece
      const fill = new THREE.Mesh(new THREE.BoxGeometry(o1 - o0, yt - yb, t), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      fill.position.set((o0 + o1) / 2, (yb + yt) / 2, 0);
      fill.userData = ud;
      g.add(fill);
    }
    g.add(model);
  }
  const pl = wallBox(cur, len + ext, 0, h, t, mats, ud);
  if (pl) g.add(pl);
  return g;
}

// ---------- Pisos ----------
class QB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  quad(a, b, c, d, n, uvf) {
    const k = this.p.length / 3;
    for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); const u = uvf(v); this.uv.push(u[0], u[1]); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    return g;
  }
}

export function buildFloors(floors, L, holes) {
  const g = new THREE.Group();
  const top = floorY(L), bot = L === 0 ? 0 : top - SLAB;
  const groups = new Map();
  const sideQB = new QB(), botQB = new QB();
  const has = (i, j) => floors[i + ',' + j] && !holes.has(i + ',' + j);
  const uvTop = (v) => [v[0], -v[2]];
  const sU = (v) => [v[0] + v[2], v[1]];
  for (const key in floors) {
    if (holes.has(key)) continue;
    const [i, j] = key.split(',').map(Number);
    const parts = floorParts(floors[key]);
    for (const part of parts) {
      const mk2 = (part.t || 'liso') + '|' + (part.c || '');
      if (!groups.has(mk2)) groups.set(mk2, { spec: { t: part.t, c: part.c }, qb: new QB() });
      const qb = groups.get(mk2).qb;
      const [u0, v0, u1, v1] = part.r;
      const a0 = i + u0, a1 = i + u1, b0 = j + v0, b1 = j + v1;
      qb.quad([a0, top, b1], [a1, top, b1], [a1, top, b0], [a0, top, b0], [0, 1, 0], uvTop);
      if (L > 0) botQB.quad([a0, bot, b0], [a1, bot, b0], [a1, bot, b1], [a0, bot, b1], [0, -1, 0], uvTop);
      // laterais: na borda do ladrilho, só se o vizinho não tem piso; dentro do ladrilho, só se nenhum pedaço continua
      const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, e = 0.002;
      const open = (edgeOnCell, ni, nj, pu, pv) => (edgeOnCell ? !has(ni, nj) : !partCovers(parts, pu, pv));
      if (open(v0 < 1e-4, i, j - 1, um, v0 - e)) sideQB.quad([a1, bot, b0], [a0, bot, b0], [a0, top, b0], [a1, top, b0], [0, 0, -1], sU);
      if (open(v1 > 1 - 1e-4, i, j + 1, um, v1 + e)) sideQB.quad([a0, bot, b1], [a1, bot, b1], [a1, top, b1], [a0, top, b1], [0, 0, 1], sU);
      if (open(u0 < 1e-4, i - 1, j, u0 - e, vm)) sideQB.quad([a0, bot, b0], [a0, bot, b1], [a0, top, b1], [a0, top, b0], [-1, 0, 0], sU);
      if (open(u1 > 1 - 1e-4, i + 1, j, u1 + e, vm)) sideQB.quad([a1, bot, b1], [a1, bot, b0], [a1, top, b0], [a1, top, b1], [1, 0, 0], sU);
    }
  }
  const ud = { kind: 'floor', level: L };
  for (const { spec, qb } of groups.values()) {
    const m = new THREE.Mesh(qb.geo(), makeSurfaceMat(spec, { polygonOffset: true, polygonOffsetFactor: -1 }));
    m.receiveShadow = true; m.castShadow = L > 0; m.userData = ud; g.add(m);
  }
  if (sideQB.p.length) {
    const m = new THREE.Mesh(sideQB.geo(), new THREE.MeshStandardMaterial({ color: L === 0 ? '#cfc8bb' : '#f2efe8', roughness: 0.9 }));
    m.receiveShadow = true; m.castShadow = true; m.userData = ud; g.add(m);
  }
  if (botQB.p.length) {
    const m = new THREE.Mesh(botQB.geo(), new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 1, emissive: '#55524c' }));
    m.receiveShadow = true; m.userData = { kind: 'ceiling', level: L }; g.add(m);
  }
  return g;
}

// ---------- Telhados ----------
function polyGeo(faces) {
  const p = [], n = [], uv = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), E1 = new THREE.Vector3(), E2 = new THREE.Vector3();
  for (const f of faces) {
    A.fromArray(f[0]); B.fromArray(f[1]); C.fromArray(f[2]);
    N.subVectors(B, A).cross(C.clone().sub(A)).normalize();
    E1.subVectors(B, A).normalize();
    E2.crossVectors(N, E1).normalize();
    for (let k = 1; k < f.length - 1; k++) {
      for (const v of [f[0], f[k], f[k + 1]]) {
        p.push(v[0], v[1], v[2]); n.push(N.x, N.y, N.z);
        const V = new THREE.Vector3().fromArray(v);
        uv.push(V.dot(E1), V.dot(E2));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export const ROOF_STYLES = {
  hip: 'Quatro águas',
  gable: 'Duas águas',
  shed: 'Uma água',
  flat: 'Laje plana',
};

// O telhado pousa no topo das paredes inteiras que ficam sob ele (paredes de 2,50 m → telhado a 2,50 m).
// Sem paredes embaixo, fica na altura do andar de cima, como antes.
export function roofBaseY(r) {
  const x1 = Math.min(r.x1, r.x2) - 0.5, x2 = Math.max(r.x1, r.x2) + 0.5;
  const z1 = Math.min(r.z1, r.z2) - 0.5, z2 = Math.max(r.z1, r.z2) + 0.5;
  let top = 0;
  for (const w of S.data.levels[r.level]?.walls || []) {
    const h = w.h || LEVEL_H + BASE;
    if ((w.style || 'parede') !== 'parede' || h < 2) continue;
    const mx = (w.x1 + w.x2) / 2, mz = (w.z1 + w.z2) / 2;
    if (mx < x1 || mx > x2 || mz < z1 || mz > z2) continue;
    top = Math.max(top, h);
  }
  return top ? wallBaseY(r.level) + top : floorY(r.level + 1);
}

export function buildRoof(r, ghost = false) {
  const g = new THREE.Group();
  const ud = { kind: 'roof', id: r.id, level: r.level };
  let W = Math.abs(r.x2 - r.x1), D = Math.abs(r.z2 - r.z1);
  const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
  g.position.set(cx, roofBaseY(r), cz);
  let swap = false;
  if (r.style === 'hip') swap = D > W;
  else if (r.dir === 'z') swap = true;
  if (swap) { [W, D] = [D, W]; g.rotation.y = Math.PI / 2; }
  if (r.style === 'shed' && r.flip) g.rotation.y += Math.PI;
  const hw = W / 2, hd = D / 2, o = r.o ?? 0.4, tp = Math.tan(rad(r.pitch ?? 30));
  const a = hw + o, b = hd + o;
  const roofM = makeSurfaceMat(r.mat || { t: 'telha', c: '#b5532e' }, { side: THREE.DoubleSide });
  const wallM = makeSurfaceMat(r.wall || { t: 'liso', c: '#f4efe6' }, { side: THREE.DoubleSide });
  const sofM = new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 1, side: THREE.DoubleSide });
  if (ghost) for (const m of [roofM, wallM, sofM]) { m.transparent = true; m.opacity = 0.55; }
  g.userData = { ...ud, mats: [roofM, wallM, sofM] };
  const faces = [], walls = [];
  if (r.style === 'flat') {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2 * a, 0.2, 2 * b), [sofM, sofM, roofM, sofM, sofM, sofM]);
    s.position.y = 0.1; s.castShadow = s.receiveShadow = true; s.userData = ud; g.add(s);
    const ph = 0.45, pt = 0.15;
    for (const [w, d, x, z] of [[2 * a, pt, 0, b - pt / 2], [2 * a, pt, 0, -b + pt / 2], [pt, 2 * b, a - pt / 2, 0], [pt, 2 * b, -a + pt / 2, 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, ph, d), wallM);
      m.position.set(x, 0.2 + ph / 2, z); m.castShadow = m.receiveShadow = true; m.userData = ud; g.add(m);
    }
    return g;
  }
  const y0 = -o * tp;
  if (r.style === 'hip') {
    const H = hd * tp, rr = hw - hd;
    faces.push([[-a, y0, b], [a, y0, b], [rr, H, 0], [-rr, H, 0]]);
    faces.push([[a, y0, -b], [-a, y0, -b], [-rr, H, 0], [rr, H, 0]]);
    faces.push([[a, y0, b], [a, y0, -b], [rr, H, 0]]);
    faces.push([[-a, y0, -b], [-a, y0, b], [-rr, H, 0]]);
  } else if (r.style === 'gable') {
    const H = hd * tp;
    faces.push([[-a, y0, b], [a, y0, b], [a, H, 0], [-a, H, 0]]);
    faces.push([[a, y0, -b], [-a, y0, -b], [-a, H, 0], [a, H, 0]]);
    walls.push([[hw, 0, hd], [hw, 0, -hd], [hw, H, 0]]);
    walls.push([[-hw, 0, -hd], [-hw, 0, hd], [-hw, H, 0]]);
  } else if (r.style === 'shed') {
    const y = (z) => (hd - z) * tp;
    faces.push([[-a, y(b), b], [a, y(b), b], [a, y(-b), -b], [-a, y(-b), -b]]);
    const Hs = y(-hd);
    walls.push([[hw, 0, hd], [hw, 0, -hd], [hw, Hs, -hd]]);
    walls.push([[-hw, 0, -hd], [-hw, 0, hd], [-hw, Hs, -hd]]);
    walls.push([[hw, 0, -hd], [-hw, 0, -hd], [-hw, Hs, -hd], [hw, Hs, -hd]]);
  }
  const rm = new THREE.Mesh(polyGeo(faces), roofM);
  rm.castShadow = rm.receiveShadow = true; rm.userData = ud; g.add(rm);
  // forro (parte de baixo) levemente abaixo
  const under = faces.map((f) => f.map((v) => [v[0], v[1] - 0.09, v[2]]));
  const um = new THREE.Mesh(polyGeo(under), sofM);
  um.receiveShadow = true; um.userData = ud; g.add(um);
  // testeira (borda)
  const edges = [];
  for (const f of faces) for (let i = 0; i < f.length; i++) {
    const p = f[i], q = f[(i + 1) % f.length];
    if (Math.abs(p[1] - q[1]) < 1e-6 && Math.abs(p[1] - y0) < 1e-6 && r.style !== 'shed' ? true : (r.style === 'shed' && Math.abs(p[1] - q[1]) < 1e-6))
      edges.push([[p[0], p[1], p[2]], [q[0], q[1], q[2]], [q[0], q[1] - 0.09, q[2]], [p[0], p[1] - 0.09, p[2]]]);
  }
  if (edges.length) { const em = new THREE.Mesh(polyGeo(edges), sofM); em.userData = ud; g.add(em); }
  if (walls.length) {
    const wm = new THREE.Mesh(polyGeo(walls), wallM);
    wm.castShadow = wm.receiveShadow = true; wm.userData = ud; g.add(wm);
  }
  return g;
}
