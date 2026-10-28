# 02 · Arquitetura

## Pastas

```
ARQUITETURA/
├── CasaSim.html          ← app completo gerado (abrir com dois cliques)
├── online/CasaSim.html   ← versão para publicar como página (sem <html>/<head>, com aviso de recursos bloqueados)
├── src/                  ← código-fonte
├── docs/                 ← esta documentação
├── build.mjs             ← empacotador (esbuild) → gera os dois HTML
├── serve.mjs             ← servidor local de teste (http://localhost:5173)
├── LEIA-ME.md            ← guia do usuário
├── CLAUDE.md             ← resumo para assistentes de IA
└── package.json          ← dependências: three, @anthropic-ai/sdk, esbuild
```

## Módulos (`src/`)

| Arquivo | Responsabilidade |
|---|---|
| `main.js` | Inicialização: cria o mundo, ferramentas e interface; restaura o autosave ou carrega a casa de exemplo; atalhos de teclado; arrastar/colar imagens |
| `state.js` | Estado do projeto (`S.data`), histórico (desfazer/refazer), `edit()`, assets (imagens) e IndexedDB |
| `util.js` | Constantes (`LEVEL_H`, `BASE`, `SLAB`…), matemática, formatação pt-BR, paleta |
| `world.js` | Cena three.js: renderizador, câmeras, céu, sol/sombras, iluminação dia/noite, `sync()`, recorte de paredes, seleção, `pick()` (raycast), câmera por teclado, planta 2D |
| `build.js` | Geometria da construção: paredes com aberturas, modelos de portas/janelas, pisos (com pedaços), telhados |
| `floors.js` | Pisos em grade de 1 m com ladrilhos parciais (medidas quebradas) |
| `textures.js` | 25 texturas desenhadas em canvas (tijolo, azulejo, madeira…) tingidas pela cor escolhida; texturas de foto |
| `catalog.js` | Catálogo de móveis: cada item é construído com primitivas (caixas arredondadas, cilindros…) pelo construtor `K` |
| `objects.js` | Monta qualquer objeto: do catálogo ou personalizado (recorte, relevo, bloco, painel, tapete, modelo da IA) |
| `tools.js` | Ferramentas de mouse: selecionar/mover, colocar, parede, cômodo, piso, aberturas, telhado, marreta, pintura |
| `ui.js` | Interface: barra superior, barra de ferramentas, painel inferior (opções/catálogo/pintura), painel de propriedades, menu, ajuda |
| `photo.js` | Janela "Criar com Foto" e "Planta baixa" (decalque ou IA) |
| `imaging.js` | Processamento de imagem: remoção de fundo, cores dominantes, contorno (silhueta), mapa de altura, IA no navegador (via CDN) |
| `ai.js` | Integração com IA em JSON estruturado, com dois provedores (Gemini grátis e Claude pago): modelar objeto, analisar foto, ler planta baixa |
| `camera.js` | Controles extras de câmera: painel na tela (bússola, girar 45°, inclinar, zoom, centralizar), Espaço + arrastar, Shift + setas, deslize lateral no touchpad |
| `world.js` (render) | Ambiente PMREM, `W.lightsOn` (luzes de dia), `W.realista` (EffectComposer + GTAOPass), `renderFrame()` |
| `ai.js` | Camada de provedores (`getProvider`/`setProvider`, `ask()` roteia para Gemini via `fetch` ou Claude via SDK; `toGeminiSchema()`) e chamadas: `aiAnalyzePhoto()` (o que há na foto), `aiModelObject()` (peças 3D, em streaming) e `aiFloorPlan()`; gancho `window.CasaSim.fakeAI` para testar sem gastar (vale para os dois provedores) |
| `icons.js` | Ícones da interface (biblioteca Lucide, pacote `lucide`): `icon(nome, tamanho)` devolve um `<svg>` decorativo; inclui ícone próprio de escada |
| `walk.js` | Modo Passear: primeira pessoa, colisão com paredes, portas, escadas |
| `demo.js` | Casa de exemplo (sobrado 12 × 10 m) |
| `dom.js` / `bus.js` | Utilitários de DOM (`h()`, `modal`, `toast`) e um pequeno barramento de eventos |
| `index.html` / `style.css` | Estrutura da página e estilos (tema claro/escuro por variáveis CSS) |

## Fluxo de dados

```mermaid
flowchart LR
  U[Usuário: mouse/teclado] --> T[tools.js / ui.js]
  T -->|edit fn| S[state.js: S.data + histórico]
  S -->|onChange| Y[world.sync]
  Y --> B[build.js / objects.js: geometria]
  B --> R[three.js: cena renderizada]
  S -->|autosave 0,8 s| I[(IndexedDB)]
  Y -->|bus 'changed'| P[ui: painéis atualizados]
```

1. Toda alteração passa por `edit((d) => { ... })`. Ela grava um retrato (JSON) no histórico, aplica a mudança e avisa os ouvintes.
2. `sync()` compara um "hash" (o JSON de cada parede, piso, objeto e telhado) com o que já está na cena e **só reconstrói o que mudou**.
3. Imagens (fotos, texturas) ficam em `S.assets` (dataURLs), fora do histórico, para o desfazer não duplicar megabytes.
4. Durante arrastes contínuos usa-se `beginLive / live / endLive`: a cena atualiza sem encher o histórico; um único passo é gravado no fim.

## Cena 3D

- Um grupo por andar (`W.levels[L].root`) com subgrupos de paredes, pisos e objetos. Telhados ficam à parte.
- **Visibilidade:** andares acima do atual ficam ocultos. Telhados: automático (aparece ao subir de andar), sempre visível ou oculto.
- **Recorte de paredes (cutaway):** cada parede tem material próprio. As paredes cuja face aponta para a câmera recebem um plano de corte (`clippingPlanes`) a 35 cm do piso.
- **Seleção (`pick`)** usa raycast e ignora a parte recortada da parede (invisível).
- **Câmeras:** perspectiva com OrbitControls (meio move, roda aproxima; o botão direito é interceptado por `camera.js` para olhar em volta no estilo FPS, ou fica com o OrbitControls no modo órbita) mais os controles de `camera.js` e ortográfica para a planta 2D.
- **Luz:** céu em shader, sol com sombras, hemisfério; à noite as luminárias acendem (pool de 8 luzes pontuais para as mais próximas da câmera).

## Interface

- `body[data-mode]` controla o modo (build/buy/paint). O painel inferior é redesenhado por `renderPanel()` e o painel de propriedades por `renderProps(sel)`.
- Componentes reutilizáveis em `ui.js`: `matPicker` (texturas + paleta + HEX + recentes), `colorRow` (cor de propriedade com HEX), `measure` (campo em cm + controle deslizante), `cmField` (campo em cm do painel inferior).
- Eventos (`bus.js`): `changed`, `select`, `tool`, `tool-opts`, `custom-created`, `texture-created`, `walk`.
