# 05 · Guia de desenvolvimento

## Comandos

```bash
npm install        # uma vez: three, @anthropic-ai/sdk, esbuild
npm run build      # gera CasaSim.html e online/CasaSim.html
npm run watch      # recompila a cada alteração em src/
npm start          # servidor local em http://localhost:5173
```

No app Claude, `.claude/launch.json` tem a configuração `casasim` para abrir o servidor no navegador embutido.

Para depurar no console do navegador existe `window.CasaSim` com `S` (estado), `W` (mundo 3D), `T` (ferramentas), `edit`, `sync`, `setTool` e `world` (funções do `world.js`, como `focusOn(x, z, distância)` e `pick`).

## Regras do código

- **Toda mudança no projeto passa por `edit((d) => { ... })`.** Nunca altere `S.data` diretamente fora dela (exceto em prévias com `beginLive/live/endLive`).
- **Medidas em metros nos dados, cm na interface.** Use `measure()` (painel de propriedades) ou `cmField()` (painel inferior) em `ui.js`.
- **Cores:** use `colorRow()` ou `matPicker()`; ambos já trazem paleta, seletor, campo HEX e cores recentes.
- **Textos da interface em português**, frases curtas, dizendo o que acontece.
- Altura de parede: guardada com a base (`h = visível + 0,12`); converta com `wallVisibleH` / `heightToWallH`.
- Pisos: use as funções de `floors.js` em vez de escrever `lev.floors[k]` à mão, para não perder ladrilhos parciais.

## Adicionar um móvel ao catálogo

Em `src/catalog.js`, dentro de `ITEMS`:

```js
{
  id: 'banquinho', name: 'Banquinho', cat: 'sala',
  w: 0.4, d: 0.4, h: 0.45,                       // medidas reais em metros
  colors: { a: '#c9a27a', b: '#2a2a2a' }, slots: ['Assento', 'Pés'],
  build(k) {
    k.legs(0.32, 0.32, 0.42, 0.018, 'b');         // 4 pernas
    k.rbox(0.4, 0.04, 0.4, 0.015, 'a', 0, 0.42, 0); // tampo (largura, altura, prof., raio, slot, x, y, z)
  },
},
```

Opções úteis do item: `wall: true` (gruda na parede), `elev` (altura padrão do chão), `ceiling: true` (no teto), `surface` (altura onde outros objetos podem ser apoiados), `rug: true`, `light: { y, color, intensity, dist }`, `stairs: 'reta' | 'caracol'`, `toggles: [{ key, label }]` (caixas liga/desliga no painel, gravadas no objeto, ex.: cortina `closed`), `span: true` (estica entre duas paredes, como a rede).

`build(k, o)` recebe também o objeto colocado (`o`), para itens que mudam de forma (cortina aberta/fechada, comprimento da rede). Para algo girar sem parar (hélices), crie as peças dentro de `spinGroup(k, x, y, z, 'y' | 'z', () => { ... })`; `world.js` gira esses grupos a cada quadro.

O construtor `K` oferece `box`, `rbox`, `cyl`, `sph`, `cone`, `torus`, `legs`, `sqlegs`, `bulb` e `mat(slot)`. Helpers prontos: `sofa`, `chair`, `cabinet`, `bookRow`, `tree`, `palm`, `plant`, `lampShade`.

## Adicionar uma textura

Em `src/textures.js`, dentro de `TEX`:

```js
pastilha: {
  name: 'Pastilha', kind: 'wall', size: 0.5, color: '#7fb3c9', rough: 0.4,  // size = metros por repetição
  draw(c, S) { /* desenhe em tons de cinza no canvas c (S×S px); a cor é aplicada por cima */ },
},
```

`kind`: `'wall'`, `'floor'`, `'roof'` ou `'any'`.

## Adicionar uma ferramenta

Em `src/tools.js`, crie `tools.minha = { hint, down(e), move(e), up(e), key(e), start(opts), end() }` e chame `setTool('minha')`. Use `ground(e)` para o ponto no piso do andar atual, `pick(ndcFromEvent(e), ['wall', ...])` para clicar em coisas, `W.helpers` para prévias (limpe com `clearHelpers()`), e `showTip(e, texto)` para a etiqueta que segue o mouse. `hint` pode ser um `get` que muda com as opções (`bus.emit('tool-opts')` atualiza).

## Publicar a versão online

1. `npm run build`
2. Publicar `online/CasaSim.html` como Artifact (mesmo arquivo → mesmo link). Link atual: https://claude.ai/artifact/EHCqXFG5Y9VJNTXmymyUDt
3. Na versão online `window.CASASIM_ONLINE = true`: downloads mostram aviso e a IA é desativada (o ambiente bloqueia).

## Armadilhas conhecidas

- Os rótulos do painel de propriedades são recriados a cada mudança; campos de texto aplicam o valor no Enter ou ao sair do campo.
- O recorte das paredes depende de materiais únicos por parede: não compartilhe materiais entre paredes.
- Um `pick` em parede recortada ignora a parte de cima (invisível); ferramentas que precisam da parede devem considerar isso (ver `tools.opening`).
- `onlyVisible: false` na exportação GLB: andares ocultos também vão para o arquivo.
- Câmera: `camera.js` intercepta o clique com Espaço e o deslize lateral da roda **na fase de captura** (`capture: true` + `stopImmediatePropagation`), antes das ferramentas e do OrbitControls. Ao adicionar atalhos com Espaço ou com a roda, verifique esse módulo.
- Shift + setas giram a câmera; por isso `keyboardCamera` (em `world.js`) só anda com as setas quando o Shift não está pressionado.

## Regras de design da interface

- **Ícones:** use `icon('nome')` de `src/icons.js` (Lucide) em botões e controles; emoji só como conteúdo, nunca em controles. Novo ícone: importe do `lucide` e adicione ao mapa `SET`.
- **Botão só com ícone** precisa de `aria-label` e `title`; botões que ligam/desligam algo usam `aria-pressed`.
- **Tokens de CSS** (`style.css`, `:root`): `--ctl` (altura mínima dos controles, 34px), `--r-sm` / `--r-md` (cantos), `--muted` (texto secundário com contraste AA), `--green-ink`. Não use cores soltas: use os tokens, que já têm versão clara e escura.
- **Superfícies neutras:** barra superior, diálogos e painéis são brancos ou escuros; o azul fica só para ação principal e item selecionado.
- **Ferramentas agrupadas** com separadores (`'-'` em `BUILD_TOOLS`); ações destrutivas usam a classe `danger`.
- **Diálogos** (`modal()` em `dom.js`) já têm `role="dialog"`, foco inicial, Tab preso dentro e foco devolvido ao fechar.
- **Teclado:** `:focus-visible` mostra o contorno azul; não remova `outline`.
- **Movimento:** animações respeitam `prefers-reduced-motion`.
- **Celular (≤ 760px):** a dica do rodapé (`#hint`) some e o controle de câmera fica compacto; teste com a largura de 375px.

## Testar a IA sem gastar

No console do navegador, defina `CasaSim.fakeAI = { analise: {...}, modelo: {...} }`. Enquanto existir, `aiAnalyzePhoto` devolve `fakeAI.analise` e `aiModelObject` devolve `fakeAI.modelo` (mesmo formato dos esquemas em `src/ai.js`), sem chave de API e sem chamar a rede. `delete CasaSim.fakeAI` volta ao normal.
