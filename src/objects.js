// Monta o modelo 3D de qualquer objeto: do catálogo ou criado a partir de foto/IA
import * as THREE from 'three';
import { S } from './state.js';
import { ITEM_MAP, buildItem } from './catalog.js';
import { TEX, getTexture } from './textures.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Textura predefinida aplicada a uma peça do objeto (o.mats). Clone por textura, com repetição própria
// para objetos (as UVs vão de 0 a 1 por face, então a repetição não depende do tamanho do móvel).
const presetCache = {};
export function presetTexture(id) {
  if (id in presetCache) return presetCache[id];
  const info = TEX[id], base = info && getTexture(id);
  if (!base) return (presetCache[id] = null);
  const t = base.clone();
  t.needsUpdate = true;
  const r = Math.max(0.5, Math.min(4, 0.6 / (info.size || 1)));
  t.repeat.set(r, r);
  return (presetCache[id] = { map: t, rough: info.rough });
}

const texCache = {};
export function assetTexture(id, repeat = 1) {
  const key = id + '|' + repeat;
  if (texCache[key]) return texCache[key];
  if (!S.assets[id]) return null;
  const t = new THREE.TextureLoader().load(S.assets[id]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return (texCache[key] = t);
}

// Definição "de catálogo" de um objeto (dimensões, slots, luz, etc.)
export function objectDef(o) {
  const type = typeof o === 'string' ? o : o.type;
  if (type.startsWith('c:')) {
    const c = S.data.custom[type.slice(2)];
    if (!c) return null;
    return customAsDef(c);
  }
  return ITEM_MAP[type];
}

export function customAsDef(c) {
  const base = c.kind === 'template' ? ITEM_MAP[c.template] : null;
  const slots = c.kind === 'template' ? base?.slots || [] : c.kind === 'ai' ? ['Material 1', 'Material 2', 'Material 3'] : ['Tom da foto', 'Laterais/moldura'];
  return {
    id: 'c:' + c.id, name: c.name, cat: 'meus', custom: true,
    w: c.w, d: c.d, h: c.h,
    wall: !!c.wall, elev: c.elev ?? (c.wall ? 1.2 : 0), rug: c.kind === 'rug',
    colors: c.colors || { a: '#ffffff', b: c.side || '#888888', c: '#ffffff' },
    slots, light: base?.light, surface: base?.surface || c.kind === 'box',
    stairs: base?.stairs,
  };
}

function b64ToBytes(b64) {
  const s = atob(b64);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

function photoMat(c, colors, extra = {}) {
  const t = c.asset ? assetTexture(c.asset) : null;
  return new THREE.MeshStandardMaterial({ color: colors.a || '#ffffff', map: t, roughness: 0.75, alphaTest: c.alpha ? 0.45 : 0, transparent: false, side: THREE.DoubleSide, ...extra });
}

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const MAX_COPIES = 400, MAX_INSTANCES = 1200, INSTANCE_FROM = 8;

// Moldura retangular oca (sx × sy externos, sz de profundidade, barras de espessura t), em tamanho real
function frameGeo(sx, sy, sz, t) {
  t = Math.min(Math.max(t, 0.002), Math.min(sx, sy) / 2);
  const parts = [[sx, t, 0, -sy / 2 + t / 2], [sx, t, 0, sy / 2 - t / 2], [t, sy - 2 * t, -sx / 2 + t / 2, 0], [t, sy - 2 * t, sx / 2 - t / 2, 0]].map(([w, h, x, y]) => {
    const g = new THREE.BoxGeometry(w, h, sz);
    g.translate(x, y, 0);
    return g;
  });
  const geo = mergeGeometries(parts);
  parts.forEach((q) => q.dispose());
  return geo;
}

// Painel de lâminas inclinadas (veneziana) preenchendo sx × sy × sz, em tamanho real
function slatsGeo(sx, sy, sz, t, count) {
  t = Math.max(t, 0.004);
  const cnt = Math.max(1, Math.min(300, count > 0 ? Math.round(count) : Math.round(sy / (t * 2.2))));
  const pitch = sy / cnt;
  const tilt = THREE.MathUtils.degToRad(30);
  const chord = Math.min(t * 2.4, sz / Math.cos(tilt) * 1.0 || t * 2.4);
  const parts = [];
  for (let i = 0; i < cnt; i++) {
    const g = new THREE.BoxGeometry(sx, Math.max(0.002, t * 0.2), chord);
    g.rotateX(tilt);
    g.translate(0, -sy / 2 + pitch * (i + 0.5), 0);
    parts.push(g);
  }
  const geo = mergeGeometries(parts);
  parts.forEach((q) => q.dispose());
  return geo;
}

// Constrói um grupo a partir da lista de peças da IA (formato do esquema de ai.js).
// colors: { a, b, c } sobrescreve a cor de cada slot; opts.tex: textura da foto (peças com photo/usePhoto).
// Cada peça pode se repetir: n cópias deslocadas de (dx, dy, dz) metros. Sem dependência de registro de objeto.
export function buildParts(parts, colors = {}, opts = {}) {
  const g = new THREE.Group();
  const tex = opts.tex || null;
  let budget = MAX_INSTANCES;
  const e = new THREE.Euler(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), mtx = new THREE.Matrix4();
  for (const p of parts || []) {
    if (budget <= 0) break;
    const sx = Math.max(0.005, p.sx || 0.1), sy = Math.max(0.005, p.sy || 0.1), sz = Math.max(0.005, p.sz || 0.1);
    let geo, scale = [sx, sy, sz / (p.shape === 'torus' ? 0.2 : 1)];
    if (p.shape === 'cylinder') geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    else if (p.shape === 'sphere') geo = new THREE.SphereGeometry(0.5, 20, 14);
    else if (p.shape === 'cone') geo = new THREE.ConeGeometry(0.5, 1, 24);
    else if (p.shape === 'torus') geo = new THREE.TorusGeometry(0.4, 0.1, 10, 28);
    else if (p.shape === 'frame') { geo = frameGeo(sx, sy, sz, p.t || 0.04); scale = [1, 1, 1]; }
    else if (p.shape === 'slats') { geo = slatsGeo(sx, sy, sz, p.t || 0.015, p.n || 0); scale = [1, 1, 1]; }
    else geo = new THREE.BoxGeometry(1, 1, 1);
    const col = (p.slot && colors && colors[p.slot]) || p.color || '#cccccc';
    const mat = new THREE.MeshStandardMaterial({
      color: col, roughness: p.rough ?? 0.6, metalness: p.metal ?? 0,
      map: p.photo && tex ? tex : null,
      transparent: (p.opacity ?? 1) < 0.99, opacity: p.opacity ?? 1,
      emissive: p.glow ? col : '#000000', emissiveIntensity: p.glow ? 0.6 : 0,
    });
    if (p.glow) mat.userData.bulb = true;
    // em 'slats', n é o número de lâminas e não de cópias
    let n = p.shape === 'slats' ? 1 : Math.max(1, Math.min(MAX_COPIES, Math.round(p.n || 1)));
    n = Math.min(n, budget);
    budget -= n;
    const rot = [THREE.MathUtils.degToRad(p.rx || 0), THREE.MathUtils.degToRad(p.ry || 0), THREE.MathUtils.degToRad(p.rz || 0)];
    const x = p.x || 0, y = p.y || 0, z = p.z || 0, dx = p.dx || 0, dy = p.dy || 0, dz = p.dz || 0;
    if (n >= INSTANCE_FROM) {
      const im = new THREE.InstancedMesh(geo, mat, n);
      e.set(rot[0], rot[1], rot[2]); q.setFromEuler(e); sc.set(scale[0], scale[1], scale[2]);
      for (let k = 0; k < n; k++) { pos.set(x + dx * k, y + dy * k, z + dz * k); im.setMatrixAt(k, mtx.compose(pos, q, sc)); }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true; im.receiveShadow = true;
      im.frustumCulled = false;
      g.add(im);
    } else {
      for (let k = 0; k < n; k++) {
        const m = mesh(geo, mat);
        m.position.set(x + dx * k, y + dy * k, z + dz * k);
        m.scale.set(scale[0], scale[1], scale[2]);
        m.rotation.set(rot[0], rot[1], rot[2]);
        g.add(m);
      }
    }
  }
  return g;
}

export function buildCustom(c, colorsIn) {
  const colors = { ...(c.colors || { a: '#ffffff', b: c.side || '#888888', c: '#ffffff' }), ...(colorsIn || {}) };
  const g = new THREE.Group();
  const { w, h, d } = c;
  if (c.kind === 'cutout') {
    const pts = c.shape.map(([u, v]) => new THREE.Vector2((u - 0.5) * w, (1 - v) * h));
    const shape = new THREE.Shape(pts);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: Math.min(0.02, d * 0.2), bevelSize: Math.min(0.01, w * 0.01), bevelSegments: 2, curveSegments: 1 });
    geo.translate(0, 0, -d / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
    const side = new THREE.MeshStandardMaterial({ color: colors.b, roughness: 0.8 });
    g.add(mesh(geo, [photoMat({ ...c, alpha: false }, colors, { side: THREE.FrontSide }), side]));
  } else if (c.kind === 'relief') {
    const hm = c.hm;
    const N = hm.w, M = hm.h;
    const data = b64ToBytes(hm.data);
    const pos = [], uvs = [], idx = [];
    const thick = d;
    const at = (i, j) => data[j * N + i];
    // frente e verso
    for (const face of [1, -1]) {
      const off = pos.length / 3;
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        const v = at(i, j) / 255;
        const z = c.mode === 'inflate' ? face * v * thick / 2 : face > 0 ? v * thick - thick / 2 + 0.005 : -thick / 2;
        pos.push((i / (N - 1) - 0.5) * w, (1 - j / (M - 1)) * h, v > 0 ? z : 0);
        uvs.push(i / (N - 1), 1 - j / (M - 1));
      }
      for (let j = 0; j < M - 1; j++) for (let i = 0; i < N - 1; i++) {
        const a = off + j * N + i, b = a + 1, cc = a + N, dd = cc + 1;
        const ia = at(i, j), ib = at(i + 1, j), ic = at(i, j + 1), id = at(i + 1, j + 1);
        if (face > 0) {
          if (ia && ic && ib) idx.push(a, cc, b);
          if (ib && ic && id) idx.push(b, cc, dd);
        } else {
          if (ia && ic && ib) idx.push(a, b, cc);
          if (ib && ic && id) idx.push(b, dd, cc);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = photoMat({ ...c, alpha: false }, colors);
    const m = mesh(geo, mat);
    g.add(m);
    // contorno lateral para dar volume no modo "relevo"
    if (c.mode !== 'inflate') {
      const side = new THREE.MeshStandardMaterial({ color: colors.b, roughness: 0.8, side: THREE.DoubleSide });
      const sp = [], si = [];
      const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < M && at(x, y) > 0;
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        // arestas na borda da máscara (um dos lados está fora)
        const edges = [[i, j, i + 1, j, 0, 1], [i, j, i, j + 1, 1, 0]];
        for (const [x0, y0, x1, y1, ox, oy] of edges) {
          const inA = inside(x0, y0), inB = inside(x1, y1);
          const border = !inside(x0 + ox, y0 + oy) || !inside(x1 + ox, y1 + oy) || !inside(x0 - ox, y0 - oy) || !inside(x1 - ox, y1 - oy);
          if (inA && inB && border) {
            const k = sp.length / 3;
            for (const [x, y] of [[x0, y0], [x1, y1]]) {
              const X = (x / (N - 1) - 0.5) * w, Y = (1 - y / (M - 1)) * h;
              const v = at(x, y) / 255;
              sp.push(X, Y, -thick / 2, X, Y, v * thick - thick / 2);
            }
            si.push(k, k + 1, k + 3, k, k + 3, k + 2);
          }
        }
      }
      if (sp.length) {
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
        sg.setIndex(si); sg.computeVertexNormals();
        g.add(mesh(sg, side));
      }
    }
  } else if (c.kind === 'box') {
    const pm = photoMat(c, colors, { side: THREE.FrontSide });
    const sm = new THREE.MeshStandardMaterial({ color: colors.b, roughness: 0.7 });
    const mats = c.allSides ? [pm, pm, sm, sm, pm, pm] : [sm, sm, sm, sm, pm, sm];
    const m = mesh(new THREE.BoxGeometry(w, h, d), mats);
    m.position.y = h / 2;
    g.add(m);
  } else if (c.kind === 'panel') {
    const fm = new THREE.MeshStandardMaterial({ color: colors.b, roughness: 0.5 });
    const fw = c.frame === false ? 0 : Math.min(0.05, w * 0.06);
    if (fw) {
      for (const [W, H, x, y] of [[w, fw, 0, fw / 2], [w, fw, 0, h - fw / 2], [fw, h, -w / 2 + fw / 2, h / 2], [fw, h, w / 2 - fw / 2, h / 2]]) {
        const m = mesh(new THREE.BoxGeometry(W, H, d), fm); m.position.set(x, y, 0); g.add(m);
      }
    }
    const back = mesh(new THREE.BoxGeometry(w - fw * 2, h - fw * 2, d * 0.5), fm); back.position.set(0, h / 2, -d * 0.2); g.add(back);
    const pic = mesh(new THREE.PlaneGeometry(w - fw * 2, h - fw * 2), photoMat(c, colors, { side: THREE.FrontSide, roughness: 0.4 }));
    pic.position.set(0, h / 2, d * 0.1); g.add(pic);
  } else if (c.kind === 'rug') {
    const m = mesh(new THREE.BoxGeometry(w, 0.012, d), [null, null, photoMat(c, colors, { side: THREE.FrontSide }), null, null, null].map((x) => x || new THREE.MeshStandardMaterial({ color: colors.b })));
    m.position.y = 0.006;
    // a foto em pé no plano XZ
    const uv = m.geometry.attributes.uv;
    g.add(m);
    void uv;
  } else if (c.kind === 'template') {
    const base = ITEM_MAP[c.template];
    if (!base) return g;
    const tex = c.texAsset ? { a: assetTexture(c.texAsset, c.texRepeat || 1) } : {};
    const inner = buildItem(base, colors, tex);
    inner.scale.set(w / base.w, h / base.h, d / base.d);
    g.add(inner);
  } else if (c.kind === 'ai') {
    g.add(buildParts(c.parts || [], colorsIn || {}, { tex: c.asset ? assetTexture(c.asset) : null }));
  }
  return g;
}

export function buildObject(o) {
  if (o.type.startsWith('c:')) {
    const c = S.data.custom[o.type.slice(2)];
    if (!c) return null;
    return buildCustom(c, o.colors);
  }
  const def = ITEM_MAP[o.type];
  if (!def) return null;
  const tex = {};
  if (o.tex) for (const k in o.tex) { const t = assetTexture(o.tex[k], 2); if (t) tex[k] = t; }
  const presets = {};
  // material padrão do item (def.mats) vale até a pessoa escolher outro; 'liso' tira a textura
  const mats = { ...(def.mats || {}), ...(o.mats || {}) };
  for (const k in mats) { if (tex[k]) continue; const p = presetTexture(mats[k]); if (p) presets[k] = p; }
  return buildItem(def, o.colors, tex, o, presets);
}
