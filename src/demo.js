// Casa de exemplo: sobrado com sala, cozinha, lavabo, suíte, quarto, banheiro, piscina e jardim
import { S, newProject, replaceProject, getLevel } from './state.js';
import { roomRegion, wallSideFacing } from './tools.js';
import { LEVEL_H, BASE, uid } from './util.js';
import { OPENINGS } from './build.js';

export function loadDemo() {
  S.data = newProject();
  S.data.name = 'Sobrado de Exemplo';
  S.data.time = 15.5;
  const d = S.data;
  const FULL = LEVEL_H + BASE;
  const wall = (L, x1, z1, x2, z2, extra = {}) => {
    const w = { id: 'w' + uid(), x1, z1, x2, z2, h: FULL, t: 0.15, style: 'parede', a: { t: 'liso', c: '#f4efe6' }, b: { t: 'liso', c: '#f4efe6' }, openings: [], ...extra };
    getLevel(L).walls.push(w);
    return w;
  };
  const op = (w, type, t, extra = {}) => {
    const def = OPENINGS[type];
    w.openings.push({ id: 'op' + uid(), type, t, w: def.w, h: def.h, sill: def.sill || 0, colors: { ...def.colors }, ...extra });
  };
  const floor = (L, x0, z0, x1, z1, spec) => { for (let i = x0; i < x1; i++) for (let j = z0; j < z1; j++) getLevel(L).floors[i + ',' + j] = { ...spec }; };
  const obj = (type, L, x, z, rot = 0, extra = {}) => d.objects.push({ id: 'o' + uid(), type, level: L, x, z, y: 0, rot, ...extra });
  const paintRoom = (L, i, j, spec) => {
    const reg = roomRegion(L, i, j);
    for (const w of getLevel(L).walls) {
      if ((w.style || 'parede') !== 'parede') continue;
      const s = wallSideFacing(w, reg.tiles);
      if (s.A) w.a = { ...spec };
      if (s.B) w.b = { ...spec };
    }
  };
  const P = Math.PI;

  // ---------------- TÉRREO ----------------
  const s0 = wall(0, -6, 5, 6, 5);     // frente
  const n0 = wall(0, 6, -5, -6, -5);   // fundos
  const w0 = wall(0, -6, -5, -6, 5);   // oeste
  const e0 = wall(0, 6, 5, 6, -5);     // leste
  const sc = wall(0, -6, 0, 2, 0);     // sala/cozinha
  const x2 = wall(0, 2, -5, 2, 5);     // divisória
  const hl = wall(0, 2, 0, 6, 0);      // hall/lavabo
  op(s0, 'janelagrande', 2.5);          // sala (x=-3.5)
  op(s0, 'portadupla', 9.5, { colors: { a: '#2a2a2a', b: '#5c3d24' } }); // entrada (x=3.5)
  op(n0, 'janela', 6.5);                // cozinha (x=-0.5)
  op(n0, 'basculante', 2.0);            // lavabo (x=4)
  op(w0, 'janela', 2.5);                // cozinha lateral (z=-2.5)
  op(w0, 'portavidro', 9.05);           // sala -> quintal (z=4)
  op(sc, 'arco', 4, { w: 3.2 });        // integração sala/cozinha
  op(x2, 'arco', 9.2, { w: 1.4 });      // hall -> sala (z=4.2)
  op(x2, 'porta', 2.5);                 // cozinha -> lavabo (z=-2.5)
  op(e0, 'janela', 2.5);                // hall (z=2.5)
  floor(0, -6, 0, 2, 5, { t: 'assoalho', c: '#b07d4f' });
  floor(0, -6, -5, 2, 0, { t: 'porcelanato', c: '#e6e1d8' });
  floor(0, 2, 0, 6, 5, { t: 'taco', c: '#a8703f' });
  floor(0, 2, -5, 6, 0, { t: 'hidraulico', c: '#7fa6c9' });
  // calçada e deck externos
  floor(0, 3, 5, 5, 13, { t: 'pedra', c: '#c9bfae' });
  floor(0, -16, -9, -8, 3, { t: 'deck', c: '#8f6a48' });
  floor(0, -8, 2, -6, 5, { t: 'deck', c: '#8f6a48' });

  // ---------------- 1º ANDAR ----------------
  const s1 = wall(1, -6, 5, 6, 5);
  const n1 = wall(1, 6, -5, -6, -5);
  const w1 = wall(1, -6, -5, -6, 5);
  const e1 = wall(1, 6, 5, 6, -5);
  const x0 = wall(1, 0, -5, 0, 5);
  wall(1, -6, 0, 0, 0);
  const bz = wall(1, 2, 0, 6, 0);
  const bx = wall(1, 2, -5, 2, 0);
  op(w1, 'janela', 7.5);                // suíte (z=2.5)
  op(w1, 'janela', 2.5);                // quarto (z=-2.5)
  op(s1, 'janelapiso', 8.5);            // hall com vista (x=2.5)
  op(s1, 'janela', 1.2);                // suíte frente (x=-4.8)
  op(n1, 'janela', 9);                  // quarto fundos (x=-3)
  op(n1, 'basculante', 2);              // banheiro (x=4)
  op(x0, 'porta', 6.5);                 // hall -> suíte (z=1.5)
  op(x0, 'porta', 3.5);                 // corredor -> quarto (z=-1.5)
  op(bx, 'porta', 3.5);                 // corredor -> banheiro (z=-1.5)
  void bz; void e1;
  floor(1, -6, 0, 0, 5, { t: 'assoalho', c: '#c39463' });
  floor(1, -6, -5, 0, 0, { t: 'carpete', c: '#b7c3d1' });
  floor(1, 0, -5, 2, 5, { t: 'taco', c: '#a8703f' });
  floor(1, 2, 0, 6, 5, { t: 'taco', c: '#a8703f' });
  floor(1, 2, -5, 6, 0, { t: 'porcelanato', c: '#f1eee8' });
  // guarda-corpo em volta da escada caracol
  const rail = { style: 'guarda', h: 1.0, a: { t: 'liso', c: '#2a2a2a' }, b: { t: 'liso', c: '#2a2a2a' } };
  wall(1, 4, 0, 4, 2, rail);
  wall(1, 4, 2, 5, 2, rail);

  // ---------------- PINTURA ----------------
  paintRoom(0, -3, 2, { t: 'liso', c: '#e8dcc8' });
  paintRoom(0, -3, -3, { t: 'metro', c: '#ffffff' });
  paintRoom(0, 4, -3, { t: 'azulejo', c: '#dbeafe' });
  paintRoom(0, 3, 3, { t: 'ripado', c: '#9c6b3f' });
  paintRoom(1, -3, 2, { t: 'liso', c: '#c9d6c3' });
  paintRoom(1, -3, -3, { t: 'listras', c: '#d9e6f2' });
  paintRoom(1, 4, -3, { t: 'metro', c: '#ffffff' });
  paintRoom(1, 1, 3, { t: 'liso', c: '#efe7da' });
  paintRoom(0, 0, 10, { t: 'pedra', c: '#cbbfae' });  // externo térreo
  paintRoom(1, 0, 10, { t: 'liso', c: '#f2ede4' });   // externo 1º andar

  // ---------------- TELHADO ----------------
  d.roofs.push({ id: 'r' + uid(), level: 1, x1: -6, z1: -5, x2: 6, z2: 5, style: 'hip', pitch: 28, o: 0.5, mat: { t: 'telha', c: '#a9532f' }, wall: { t: 'liso', c: '#f2ede4' } });

  // ---------------- MÓVEIS TÉRREO ----------------
  obj('sofa3', 0, 1.3, 2.5, -P / 2);
  obj('tapete', 0, -2.2, 2.5, P / 2);
  obj('mesacentro', 0, -2.2, 2.5, P / 2);
  obj('rack', 0, -5.55, 2.1, P / 2);
  d.objects.push({ id: 'o' + uid(), type: 'tv', level: 0, x: -5.55, z: 2.1, y: 0.5, rot: P / 2 });
  obj('poltrona', 0, -2.3, 4.3, P, { colors: { a: '#d9a441' } });
  obj('luminariape', 0, 1.5, 0.6);
  obj('planta', 0, -5.4, 0.6);
  obj('quadro', 0, 0.3, 4.9, P, { y: 1.35 });
  d.objects.push({ id: 'o' + uid(), type: 'livros', level: 0, x: -2.2, z: 2.3, y: 0.42, rot: 0.3 });
  obj('pia', 0, -3.2, -4.6);
  obj('fogao', 0, -1.95, -4.6);
  obj('bancada', 0, -4.2, -4.6);
  obj('geladeira', 0, -5.4, -4.55);
  obj('aereo', 0, -3.6, -4.75, 0, { y: 1.5 });
  obj('aereo', 0, -4.6, -4.75, 0, { y: 1.5 });
  d.objects.push({ id: 'o' + uid(), type: 'microondas', level: 0, x: -4.2, z: -4.6, y: 0.92, rot: 0 });
  obj('conjjantar', 0, -2.6, -2.1);
  obj('pendente', 0, -2.6, -2.1, 0, { y: LEVEL_H - 0.2 - 0.8 });
  obj('vaso', 0, 5.55, -4.3, -P / 2);
  obj('piabanho', 0, 3.6, -4.65);
  obj('espelho', 0, 3.6, -4.9, 0, { y: 1.15 });
  obj('escadacaracol', 0, 5, 1);
  obj('aparador', 0, 2.3, 1.5, P / 2);
  d.objects.push({ id: 'o' + uid(), type: 'plantap', level: 0, x: 2.3, z: 1.8, y: 0.8, rot: 0 });
  obj('plafon', 0, 3.5, 3.0, 0, { y: LEVEL_H - 0.2 - 0.1 });
  obj('plafon', 0, -2.2, 2.5, 0, { y: LEVEL_H - 0.2 - 0.1 });

  // ---------------- MÓVEIS 1º ANDAR ----------------
  obj('camacasal', 1, -3, 3.85, P, { colors: { a: '#f4efe6', b: '#5c3d24', c: '#c9d6c3' } });
  obj('tapete', 1, -3, 2.6, 0, { colors: { a: '#e8dcc8', b: '#8a6340' } });
  obj('criado', 1, -4.4, 4.7, P);
  obj('criado', 1, -1.6, 4.7, P);
  d.objects.push({ id: 'o' + uid(), type: 'abajur', level: 1, x: -4.4, z: 4.7, y: 0.55, rot: 0 });
  d.objects.push({ id: 'o' + uid(), type: 'abajur', level: 1, x: -1.6, z: 4.7, y: 0.55, rot: 0 });
  obj('guardaroupa', 1, -3.6, 0.38, 0);
  obj('plafon', 1, -3, 2.5, 0, { y: LEVEL_H - 0.2 - 0.1 });
  obj('camasolteiro', 1, -4.9, -3.6, P / 2, { colors: { a: '#9fc5e8', b: '#f2efe9', c: '#ffffff' } });
  obj('escrivaninha', 1, -2.2, -4.6);
  obj('cadeiraesc', 1, -2.2, -3.9, P);
  d.objects.push({ id: 'o' + uid(), type: 'notebook', level: 1, x: -2.2, z: -4.6, y: 0.75, rot: 0 });
  obj('estante', 1, -0.4, -3.8, -P / 2, { colors: { a: '#f2efe9', b: '#f2efe9' } });
  obj('box', 1, 5.45, -4.45);
  obj('vaso', 1, 5.55, -1.3, -P / 2);
  obj('piabanho', 1, 3.4, -4.65, 0, { colors: { a: '#f2efe9', b: '#fbfbfb', c: '#e4e8ec' } });
  obj('espelho', 1, 3.4, -4.9, 0, { y: 1.15 });
  obj('planta', 1, 1.0, 4.4);
  obj('poltrona', 1, 1.0, 1.0, P / 4, { colors: { a: '#2a9d8f' } });
  obj('plafon', 1, 3.5, 2.5, 0, { y: LEVEL_H - 0.2 - 0.1 });

  // ---------------- EXTERNO ----------------
  obj('piscina', 0, -12, -3, 0);
  obj('espreguicadeira', 0, -15, -8, 0);
  obj('espreguicadeira', 0, -9, -8, 0, { colors: { a: '#f4f4f4', b: '#e76f51' } });
  obj('guardasol', 0, -12, 4.5);
  obj('arvore', 0, -14, 10);
  obj('arvore', 0, 12, -10);
  obj('pinheiro', 0, 14, 9);
  obj('palmeira', 0, -17, -12);
  obj('carro', 0, 10, 3, 0);
  obj('poste', 0, 5.6, 11);
  obj('caixadagua', 0, 6.8, 5.7);
  for (let i = 0; i < 4; i++) obj('arbusto', 0, -5.2 + i * 1.6, 6.1);
  obj('canteiro', 0, 1.3, 5.6);
  obj('bancojardim', 0, 12, -4, -P / 2);
  obj('churrasqueira', 0, -10.5, -9.2);

  replaceProject(S.data, {});
}
