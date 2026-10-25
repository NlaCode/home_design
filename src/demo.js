// Casa de exemplo: sobrado com sala, cozinha, lavabo, suíte, quarto, banheiro, piscina e jardim
import { S, newProject, replaceProject, getLevel } from './state.js';
import { roomRegion, wallSideFacing } from './tools.js';
import { LEVEL_H, BASE, uid } from './util.js';
import { openingDef } from './build.js';
import { TEX } from './textures.js';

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
    const def = openingDef(type);
    w.openings.push({ id: 'op' + uid(), type, t, w: def.w, h: def.h, sill: def.sill || 0, colors: { ...def.colors }, ...extra });
  };
  const floor = (L, x0, z0, x1, z1, spec) => { for (let i = x0; i < x1; i++) for (let j = z0; j < z1; j++) getLevel(L).floors[i + ',' + j] = { ...spec }; };
  const obj = (type, L, x, z, rot = 0, extra = {}) => {
    const o = { id: 'o' + uid(), type, level: L, x, z, y: 0, rot, ...extra };
    // material por peça: a cor do slot parte da cor padrão da textura (como no painel)
    if (o.mats) { o.colors = { ...Object.fromEntries(Object.entries(o.mats).map(([k, t]) => [k, TEX[t].color])), ...(o.colors || {}) }; }
    d.objects.push(o);
  };
  const CEIL = LEVEL_H - 0.2;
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
  // paredes externas divididas por ambiente, para cada lado receber a pintura do seu cômodo
  const s0a = wall(0, -6, 5, 2, 5);    // frente (sala)
  const s0b = wall(0, 2, 5, 6, 5);     // frente (hall)
  const n0a = wall(0, 6, -5, 2, -5);   // fundos (lavabo)
  const n0b = wall(0, 2, -5, -6, -5);  // fundos (cozinha)
  const w0a = wall(0, -6, -5, -6, 0);  // oeste (cozinha)
  const w0b = wall(0, -6, 0, -6, 5);   // oeste (sala)
  const e0a = wall(0, 6, 5, 6, 0);     // leste (hall)
  const e0b = wall(0, 6, 0, 6, -5);    // leste (lavabo)
  const sc = wall(0, -6, 0, 2, 0);     // sala/cozinha
  const x2a = wall(0, 2, -5, 2, 0);    // divisória cozinha/lavabo
  const x2b = wall(0, 2, 0, 2, 5);     // divisória sala/hall
  const hl = wall(0, 2, 0, 6, 0);      // hall/lavabo
  void hl;
  op(s0a, 'janelagrande', 2.5);         // sala (x=-3.5)
  op(s0b, 'portadupla', 1.5, { colors: { a: '#2a2a2a', b: '#5c3d24' } }); // entrada (x=3.5)
  op(n0b, 'janela', 2.5);               // cozinha (x=-0.5)
  op(n0a, 'basculante', 2.0);           // lavabo (x=4)
  op(w0a, 'janela', 2.5);               // cozinha lateral (z=-2.5)
  op(w0b, 'portavidro', 4.05);          // sala -> quintal (z=4)
  op(sc, 'arco', 4, { w: 3.2 });        // integração sala/cozinha
  op(x2b, 'arco', 4.2, { w: 1.4 });     // hall -> sala (z=4.2)
  op(x2a, 'porta', 2.5);                // cozinha -> lavabo (z=-2.5)
  op(e0a, 'janela', 2.5);               // hall (z=2.5)
  void e0b;
  floor(0, -6, -5, 2, 5, { t: 'espinhaclara', c: '#dcc196' });   // sala + jantar + cozinha em espinha de peixe
  floor(0, 2, 0, 6, 5, { t: 'espinhaclara', c: '#dcc196' });
  floor(0, 2, -5, 6, 0, { t: 'hidraulico', c: '#7fa6c9' });
  // calçada e deck externos
  floor(0, 3, 5, 5, 13, { t: 'pedra', c: '#c9bfae' });
  floor(0, -16, -9, -8, 3, { t: 'deck', c: '#8f6a48' });
  floor(0, -8, 2, -6, 5, { t: 'deck', c: '#8f6a48' });

  // ---------------- 1º ANDAR ----------------
  // paredes divididas por ambiente (cada lado recebe a pintura do seu cômodo)
  const s1a = wall(1, -6, 5, 0, 5);     // frente (suíte)
  const s1b = wall(1, 0, 5, 6, 5);      // frente (corredor/hall)
  const n1a = wall(1, 6, -5, 2, -5);    // fundos (banheiro)
  const n1c = wall(1, 2, -5, 0, -5);    // fundos (corredor)
  const n1b = wall(1, 0, -5, -6, -5);   // fundos (quarto)
  const w1a = wall(1, -6, -5, -6, 0);   // oeste (quarto)
  const w1b = wall(1, -6, 0, -6, 5);    // oeste (suíte)
  const e1a = wall(1, 6, 5, 6, 0);      // leste (hall)
  const e1b = wall(1, 6, 0, 6, -5);     // leste (banheiro)
  const x0a = wall(1, 0, -5, 0, 0);     // quarto/corredor
  const x0b = wall(1, 0, 0, 0, 5);      // suíte/corredor
  wall(1, -6, 0, 0, 0);
  const bz = wall(1, 2, 0, 6, 0);
  const bx = wall(1, 2, -5, 2, 0);
  op(w1b, 'janela', 2.5);               // suíte (z=2.5)
  op(w1a, 'janela', 2.5);               // quarto (z=-2.5)
  op(s1b, 'janelapiso', 2.5);           // hall com vista (x=2.5)
  op(s1a, 'janela', 1.2);               // suíte frente (x=-4.8)
  op(n1b, 'janela', 3);                 // quarto fundos (x=-3)
  op(n1a, 'basculante', 2);             // banheiro (x=4)
  op(x0b, 'porta', 1.5);                // hall -> suíte (z=1.5)
  op(x0a, 'porta', 3.5);                // corredor -> quarto (z=-1.5)
  op(bx, 'porta', 3.5);                 // corredor -> banheiro (z=-1.5)
  void n1c; void e1a; void e1b;
  void bz;
  floor(1, -6, 0, 0, 5, { t: 'espinhaclara', c: '#dcc196' });
  floor(1, -6, -5, 0, 0, { t: 'carpete', c: '#b7c3d1' });
  floor(1, 0, -5, 2, 5, { t: 'taco', c: '#a8703f' });
  floor(1, 2, 0, 6, 5, { t: 'taco', c: '#a8703f' });
  floor(1, 2, -5, 6, 0, { t: 'porcelanato', c: '#f1eee8' });
  // guarda-corpo em volta da escada caracol
  const rail = { style: 'guarda', h: 1.0, a: { t: 'liso', c: '#2a2a2a' }, b: { t: 'liso', c: '#2a2a2a' } };
  wall(1, 4, 0, 4, 2, rail);
  wall(1, 4, 2, 5, 2, rail);

  // ---------------- PINTURA ----------------
  paintRoom(0, -3, 2, { t: 'liso', c: '#efe9df' });
  paintRoom(0, -3, -3, { t: 'liso', c: '#f1ede5' });
  paintRoom(0, 4, -3, { t: 'azulejo', c: '#dbeafe' });
  paintRoom(0, 3, 3, { t: 'ripado', c: '#9c6b3f' });
  // destaques: parede da bancada em mármore calacatta e parede da TV em verde-sálvia
  { const reg = roomRegion(0, -3, -3); const sd = wallSideFacing(n0b, reg.tiles); if (sd.A) n0b.a = { t: 'calacatta', c: '#ffffff' }; if (sd.B) n0b.b = { t: 'calacatta', c: '#ffffff' }; }
  { const reg = roomRegion(0, -3, 2); const sd = wallSideFacing(w0b, reg.tiles); if (sd.A) w0b.a = { t: 'liso', c: '#a9b8a4' }; if (sd.B) w0b.b = { t: 'liso', c: '#a9b8a4' }; }
  paintRoom(1, -3, 2, { t: 'liso', c: '#c9d6c3' });
  paintRoom(1, -3, -3, { t: 'listras', c: '#d9e6f2' });
  paintRoom(1, 4, -3, { t: 'metro', c: '#ffffff' });
  paintRoom(1, 1, 3, { t: 'liso', c: '#efe7da' });
  paintRoom(0, 0, 10, { t: 'pedra', c: '#cbbfae' });  // externo térreo
  paintRoom(1, 0, 10, { t: 'liso', c: '#f2ede4' });   // externo 1º andar

  // ---------------- TELHADO ----------------
  d.roofs.push({ id: 'r' + uid(), level: 1, x1: -6, z1: -5, x2: 6, z2: 5, style: 'hip', pitch: 28, o: 0.5, mat: { t: 'telha', c: '#a9532f' }, wall: { t: 'liso', c: '#f2ede4' } });

  // ---------------- MÓVEIS TÉRREO ----------------
  // sala: sofá de canto virado para a TV, tapete felpudo, poltrona bouclê e estante vazada
  obj('sofacanto', 0, 0.95, 1.9, -P / 2);
  obj('tapetepeludo', 0, -0.75, 1.9, 0);
  obj('mesacentro', 0, -0.75, 1.9, P / 2, { mats: { a: 'carvalho' } });
  obj('livros', 0, -0.75, 1.75, 0.3, { y: 0.42 });
  obj('rack', 0, -5.55, 2.0, P / 2, { colors: { a: '#f2efe9', b: '#c9a27a' } });
  obj('tv', 0, -5.55, 2.0, P / 2, { y: 0.5 });
  obj('poltronaboucle', 0, -1.25, 4.2, P - 0.35);
  obj('estantevazada', 0, -5.25, 0.26, 0);
  obj('planta', 0, -4.2, 0.45);
  obj('vasogalhos', 0, -4.9, 4.7);
  obj('luminariape', 0, 1.5, 0.45);
  obj('quadroabstrato', 0, 1.9, 1.9, -P / 2);
  for (const [x, z] of [[-4.4, 1.4], [-2.4, 1.4], [-4.4, 3.4], [-2.4, 3.4]]) obj('spot', 0, x, z, 0, { y: CEIL - 0.03 });
  // cozinha: bancada ao longo da parede dos fundos (geladeira, torre quente, pia, cooktop) + armários aéreos
  obj('geladeiraduplex', 0, -5.45, -4.55);
  obj('torrequente', 0, -4.7, -4.62, 0, { colors: { a: '#f4f1ea' } });
  obj('pia', 0, -3.8, -4.62, 0, { colors: { a: '#f4f1ea' }, mats: { b: 'calacatta' } });
  obj('cooktop', 0, -2.75, -4.62, 0, { colors: { a: '#f4f1ea' }, mats: { b: 'calacatta' } });
  obj('aereovidro', 0, -3.8, -4.75, 0, { y: 1.5, led: true, colors: { a: '#f4f1ea' } });
  obj('coifa', 0, -2.75, -4.675, 0, { y: 1.5 });
  obj('nichocozinha', 0, -1.7, -4.815, 0, { y: 1.4, mats: { a: 'carvalho' } });
  obj('spot', 0, -3.8, -3.9, 0, { y: CEIL - 0.03 });
  obj('spot', 0, -2.4, -3.9, 0, { y: CEIL - 0.03 });
  // jantar: mesa maciça, seis cadeiras de veludo e pendente em anel
  obj('mesamacica', 0, -2.6, -2.1, 0, { mats: { a: 'carvalho' } });
  for (const x of [-3.25, -2.6, -1.95]) { obj('cadeiraveludo', 0, x, -2.85, 0, { colors: { a: '#5f7f6e' } }); obj('cadeiraveludo', 0, x, -1.35, P, { colors: { a: '#5f7f6e' } }); }
  obj('fruteira', 0, -2.6, -2.1, 0.4, { y: 0.76 });
  obj('pendenteanel', 0, -2.6, -2.1, 0, { y: CEIL - 1.1 });
  // lavabo, hall e escada
  obj('vaso', 0, 5.55, -4.3, -P / 2);
  obj('piabanho', 0, 3.6, -4.65);
  obj('espelhoredondo', 0, 3.6, -4.9, 0, { y: 1.2 });
  obj('escadacaracol', 0, 5, 1);
  obj('aparador', 0, 2.3, 1.5, P / 2, { mats: { a: 'nogueira' } });
  obj('plantap', 0, 2.3, 1.8, 0, { y: 0.8 });
  obj('plafon', 0, 3.5, 3.0, 0, { y: CEIL - 0.1 });

  // ---------------- MÓVEIS 1º ANDAR ----------------
  obj('camaestofada', 1, -3, 3.84, P, { mats: { a: 'linho' }, colors: { a: '#d6c7b0' } });
  obj('tapetepeludo', 1, -3, 2.1, 0);
  obj('criado', 1, -4.4, 4.7, P, { mats: { a: 'nogueira' } });
  obj('criado', 1, -1.6, 4.7, P, { mats: { a: 'nogueira' } });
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
