# 03 · Modelo de dados

Tudo o que o usuário constrói vive em `S.data`, um objeto JSON. Salvar arquivo gera `{ app: 'CasaSim', format: 1, data, assets }`.

## Unidades e constantes (`src/util.js`)

| Constante | Valor | Significado |
|---|---|---|
| unidade | metro | Todas as coordenadas e medidas guardadas estão em metros. A interface mostra cm. |
| `LEVEL_H` | 3,00 | Altura de piso a piso de cada andar |
| `WALL_H` | 2,50 | Altura visível padrão de parede nova (inteira e de vidro); guardada como 2,62 |
| `BASE` | 0,12 | Altura da base/fundação: o piso do térreo fica 12 cm acima do terreno |
| `SLAB` | 0,20 | Espessura da laje entre andares |
| `WALL_T` | 0,15 | Espessura padrão da parede |
| `floorY(L)` | `L × 3 + 0,12` | Altura da superfície do piso do andar `L` |
| terreno | 40 × 40 m | Centralizado na origem; tamanho ajustável no menu |

Eixos: X para a direita (leste), Z para "baixo" na planta (sul), Y para cima.

## Estrutura

```js
{
  version, name: 'Sobrado de Exemplo', time: 13,      // hora do dia (0–24)
  lot: { w: 40, d: 40 },
  levels: [ { walls: [...], floors: {...} }, ... ],    // índice = andar (0 = térreo)
  objects: [...], roofs: [...],
  custom: { id: {...} },                               // objetos criados por foto/IA
  textures: { id: {...} },                             // texturas criadas por foto
  opendefs: { o1: {...} },                             // portas/janelas personalizadas (opcional em projetos antigos)
  underlay: { asset, level, x, z, w, h, opacity, rot } | null  // planta usada como decalque
}
```

### Parede

```js
{ id, x1, z1, x2, z2,            // eixo da parede (metros)
  h: 3.12,                       // altura guardada = altura visível + BASE (3,00 m + 0,12)
  t: 0.15,                       // espessura
  style: 'parede' | 'vidro' | 'cerca' | 'guarda',
  a: { t: 'liso', c: '#f4efe6' },  // lado A: para onde aponta a normal (−dz, dx); parede de oeste→leste = lado sul (+Z)
  b: { t: 'tijolo', c: '#b8643d' },// lado B
  openings: [ { id, type: 'porta', t: 2.5, w: 0.9, h: 2.1, sill: 0, colors: { a, b } } ] }
```

- `opening.t` é a distância do **centro** da abertura até a ponta inicial (x1, z1).
- Altura visível × guardada: `wallVisibleH(w)` e `heightToWallH(style, v)` em `tools.js` fazem a conversão. Para `guarda` (guarda-corpo) não se soma a base.
- Meia parede e mureta são `style: 'parede'` com altura menor.

### Pisos

`floors` é um mapa de ladrilhos de 1 m indexado por `"i,j"` (canto do ladrilho em metros inteiros):

```js
floors: {
  "3,2": { t: 'assoalho', c: '#b07d4f' },                    // ladrilho inteiro
  "5,2": { t: 'assoalho', c: '#b07d4f',                      // ladrilho parcial (medida quebrada)
           parts: [ { r: [0, 0, 0.45, 1], t: 'assoalho', c: '#b07d4f' },
                    { r: [0.45, 0, 1, 1], t: 'porcelanato', c: '#e6e1d8' } ] }
}
```

- `r = [u0, v0, u1, v1]` são frações (0 a 1) dentro do ladrilho.
- Funções em `src/floors.js`: `floorAddRect` (cobre um retângulo em metros, recortando as bordas), `floorPaintAt` (pinta só o pedaço sob o cursor), `floorRepaint`, `floorSpecAt`.
- Um cômodo de 3,45 × 2,80 m vira 12 ladrilhos, 6 deles parciais, e o piso termina exatamente no eixo das paredes.

### Objeto

```js
{ id, type: 'poltrona' | 'c:<idPersonalizado>', level: 0,
  x, z, y: 0,                 // y = altura do chão (prateleiras, quadros, luminárias)
  rot: 1.5708,                // radianos
  s: [1.14, 1, 1],            // escala em X (largura), Y (altura), Z (profundidade)
  colors: { a, b, c },        // cores dos 3 "slots" do item
  mats: { a: 'calacatta' },   // textura predefinida (id de TEX) por slot; a cor do slot tinge a textura (opcional)
  tex: { a: assetId },        // foto usada como tecido/acabamento principal (opcional)
  // prioridade por slot: foto (tex) > material (mats) > cor lisa
  closed: true,               // itens com "toggles" (cortinas, persiana): fechada/abaixada
  len: 3.85, hy: 1.75, free: false } // só a rede (span): distância entre paredes, altura dos ganchos, com suporte
```

Medida real exibida = medida do catálogo × escala (ex.: sofá 220 cm × 1,14 = 250 cm).

A **rede de deitar** não usa escala: `fitSpan()` (em `tools.js`) procura duas paredes na direção do comprimento e grava `len` e a posição no meio delas. Sem paredes entre 1,6 e 6 m, ela fica com suporte de madeira (`free: true`).

As medidas escolhidas antes de colocar portas e janelas ficam só na sessão, em `T.opts.openSize[tipo] = { w, h, sill }` (metros); cada abertura colocada guarda as próprias medidas.

### Telhado

```js
{ id, level, x1, z1, x2, z2, style: 'hip' | 'gable' | 'shed' | 'flat',
  pitch: 30, o: 0.4,          // inclinação (graus) e beiral (m)
  dir: 'x' | 'z', flip,       // direção da cumeeira / do caimento
  mat: { t: 'telha', c }, wall: { t: 'liso', c } }  // telha e oitão
```

O telhado fica no topo das paredes do andar `level`.

### Objeto personalizado (`custom`)

```js
{ name, kind: 'cutout' | 'relief' | 'box' | 'panel' | 'rug' | 'template' | 'ai',
  w, d, h, wall, colors, asset,     // imagem recortada
  shape,                            // cutout: polígono normalizado do contorno
  hm,                               // relief: mapa de altura {w, h, data base64}
  base, texAsset,                   // template: item do catálogo usado de base
  parts }                           // ai: primitivas {shape, x,y,z, sx,sy,sz, rx,ry,rz, color, slot, ...}
```

### Porta/janela personalizada (`opendefs`)

```js
opendefs: { o1: { id: 'o1', name: 'Porta da foto', kind: 'door' | 'window',
                  w: 0.9, h: 2.1, sill: 0,               // medidas de projeto (m); o vão usa as da abertura colocada
                  colors: { a, b, c },                   // cores dos slots das peças
                  parts: [ { shape, x,y,z, sx,sy,sz, rx,ry,rz, color, slot, ... } ] } }
```

- Os ids (`o1`, `o2`…) nunca colidem com as chaves de `OPENINGS`. Uma abertura colocada guarda `type: 'o1'` e as próprias `w/h/sill/colors`.
- As peças são as mesmas dos objetos "Modelar com IA", com origem no centro do vão, rente ao piso, frente = +Z; o grupo é escalado de `def.w × def.h` para `o.w × o.h`.
- `openingDef(type)` (em `build.js`) devolve `OPENINGS[type] || opendefs[type] || OPENINGS.porta`: se a definição for apagada, as aberturas já colocadas viram uma porta comum do mesmo tamanho. `addOpeningDef({name, kind, w, h, sill, colors, parts})` cria uma definição (via `edit`) e devolve o id.
- Projetos sem `opendefs` funcionam normalmente (mapa ausente = `{}`).

## Escadas e buracos no piso

Itens com `stairs: 'reta' | 'caracol'` no catálogo abrem automaticamente os ladrilhos do andar de cima que ficam sobre a escada (`stairsHoles(L)` em `world.js`). O modo Passear interpola a altura ao subir.

## Persistência

- **Autosave:** 0,8 s após cada mudança, em IndexedDB (`casasim` → `kv` → `autosave`), incluindo só as imagens em uso.
- **Arquivo:** `.casa.json` (Menu → Salvar arquivo) com dados + imagens.
- **Aberturas com opções:** uma definição em `OPENINGS` pode declarar `toggles: [{key, label}]`; o valor fica na própria abertura (ex.: `aberta: true` na `portabalcao`) e o painel de propriedades mostra a caixa de seleção.
- **Preferências locais** (localStorage): provedor de IA (`casasim.ai.provider`), chaves (`casasim.apikey` do Claude, `casasim.geminikey` do Gemini), modelo do Gemini que funcionou (`casasim.geminimodel`), cores recentes (`casasim.recentes`), luzes acesas (`casasim.lightsOn`) e visual realista (`casasim.realista`).
