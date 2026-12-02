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
- **Medidas em metros nos dados, cm na interface.** Use `measure()` (inspetor, com botões − / +) ou `cmField()` (gaveta) em `ui.js`.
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
- **Tokens de CSS** (`style.css`, `:root`): `--ctl` (altura mínima dos controles, 34px), `--r-sm` / `--r-md` (cantos), `--muted` (texto secundário com contraste AA), `--blue` (destaque), `--panel-2` (fundo de campos). Não use cores soltas: use os tokens.
- **Sempre claro (padrão Planner 5D):** `index.html` fixa `data-theme="light"` e o CSS não tem tema escuro. Barra superior, trilho, gaveta, diálogos e painéis são brancos sobre fundo cinza-claro; o azul fica só para ação principal, seleção (contorno e prévias `#2f7cf6`) e o logotipo.
- **Sem referências a jogos:** a identidade é de programa de projeto de casas (logotipo de casa em `.logo`); não use o losango verde nem cite outros produtos na interface.
- **Layout no padrão dos editores de projeto (estilo Planner 5D):** barra superior (`#topbar`: projeto, andar, chave 2D/3D, Renderizar, Compartilhar), trilho de ícones (`#rail`) que abre a gaveta (`#drawer`, conteúdo em `#panel` via `renderPanel()`), inspetor à direita (`#props`, abas Estilo/Tamanho via `renderProps()`), barra de ações flutuante sobre a seleção (`#selbar`, `refreshSelbar()` + `placeSelbar()` a cada quadro) e canto inferior esquerdo (`#corner`: desfazer/refazer, grade, área). Menus suspensos usam `popover()` + `mitem()` / `switchRow()`.
- **Ferramentas** em grade de blocos (`BUILD_TOOLS`); ações destrutivas usam a classe `danger`.
- **Diálogos** (`modal()` em `dom.js`) já têm `role="dialog"`, foco inicial, Tab preso dentro e foco devolvido ao fechar.
- **Teclado:** `:focus-visible` mostra o contorno azul; não remova `outline`.
- **Movimento:** animações respeitam `prefers-reduced-motion`.
- **Celular (≤ 760px):** o trilho vira barra inferior, a gaveta e o inspetor sobem como folhas, a dica (`#hint`) some e a barra superior mostra só o essencial; teste com a largura de 375–390px.
- **Teste automático:** com `PORT=5188 node serve.mjs` rodando, um script CDP no Edge headless (`--headless=new --enable-unsafe-swiftshader`) consegue clicar, arrastar e tirar capturas; `window.CasaSim.bus` permite emitir `select` para abrir o inspetor sem clicar na cena.

## Provedores de IA (src/ai.js)

- `getProvider()` / `setProvider('gemini' | 'claude')`. Sem escolha salva, o padrão é `gemini`, a menos que já exista uma chave do Claude. `aiBlocked()` olha a chave do provedor escolhido (e continua bloqueando na versão online).
- `ask({ system, content, schema, effort, maxTokens, stream, onText })` é o ponto único: `content` usa o formato do Claude (`{type:'image', source:{media_type,data}}` / `{type:'text'}`) e é convertido para o Gemini (`inline_data`/`text`). `aiAnalyzePhoto`, `aiModelObject` e `aiFloorPlan` não sabem qual provedor está ativo.
- **Gemini:** `fetch` direto (o CORS libera `localhost` e `file://`) em `https://generativelanguage.googleapis.com/v1beta/models/<modelo>:generateContent` com o cabeçalho `x-goog-api-key`; `aiModelObject` usa `:streamGenerateContent?alt=sse` (linhas `data: {...}`) e conta as ocorrências de `"shape"` para o progresso. O esquema JSON é convertido por `toGeminiSchema()` (tipos em maiúsculas, sem `additionalProperties`, com `propertyOrdering`).
- **Modelos** (`GEMINI_MODELS`, todos do plano gratuito): `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`. Se um responder 404/NOT_FOUND, tenta o próximo; o que funcionou fica em `casasim.geminimodel` e é o primeiro na vez seguinte. Para trocar a lista, edite a constante.
- **Erros** (em português): 400/403 com chave inválida, 429 (limite do plano gratuito), `MAX_TOKENS`, `SAFETY`/`blockReason` (recusa) e falha de rede. A chave nunca entra em mensagens nem em logs.
- **localStorage:** `casasim.ai.provider`, `casasim.apikey` (Claude), `casasim.geminikey`, `casasim.geminimodel`.
- **Interface:** `aiKeyBlock()` em `photo.js` (seletor Gemini/Claude com `aria-pressed`, campo da chave, link do console e avisos de privacidade) é usado pela janela de foto e pela de planta. O aviso de que o plano gratuito do Google pode usar o conteúdo para melhorar seus produtos fica sempre visível com o Gemini.
- O Gemini gratuito tem limites de uso e envia o conteúdo ao Google; o Claude é pago. Nunca faça chamadas reais em testes (veja abaixo).

## Testar a IA sem gastar

No console do navegador, defina `CasaSim.fakeAI = { analise: {...}, modelo: {...}, plano: {...} }`. Enquanto existir, `aiAnalyzePhoto` devolve `fakeAI.analise`, `aiModelObject` devolve `fakeAI.modelo` e `aiFloorPlan` devolve `fakeAI.plano` (mesmo formato dos esquemas em `src/ai.js`), com qualquer provedor, sem chave e sem chamar a rede (o bloco de chave some). `delete CasaSim.fakeAI` volta ao normal.

Para testar o caminho real sem gastar cota, troque `window.fetch` por um *stub* que registre a requisição (URL, cabeçalho `x-goog-api-key`, corpo) e devolva uma resposta Gemini pronta (JSON em `candidates[0].content.parts[].text`, ou linhas SSE para o streaming); use uma chave falsa.
