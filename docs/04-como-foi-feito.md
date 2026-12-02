# 04 · Como foi feito

O CasaSim foi construído do zero em outubro de 2026, com o Claude (Claude Code no app desktop) escrevendo o código, testando no navegador embutido e corrigindo os problemas encontrados.

## 1. Pesquisa

- **Construtores de casa 3D:** ferramentas de cômodo por arraste, paredes que se recortam para mostrar o interior, troca de andar, telhados automáticos, pintura por lado da parede, Shift para aplicar ao cômodo inteiro, conta-gotas.
- **Programas de arquitetura (SketchUp, Sweet Home 3D, Planner 5D):** planta 2D com cotas, medidas digitadas, exportação 3D, decalque de planta baixa.
- **Bibliotecas:** [three.js](https://threejs.org) para o 3D; [@imgly/background-removal](https://unpkg.com/@imgly/background-removal@1.5.8/README.md) para remover fundo com IA no navegador; transformers.js (Depth Anything) para estimar profundidade; SDK oficial da Anthropic para o Claude.

## 2. Escolhas técnicas

| Escolha | Motivo |
|---|---|
| JavaScript puro + three.js, sem framework de interface | Menos peso, arquivo único, controle total do laço de renderização |
| esbuild empacotando tudo em **um HTML** | Abre com dois cliques, funciona offline, fácil de copiar para outro computador |
| Bibliotecas de IA pesadas carregadas **sob demanda** por CDN | Mantém o arquivo em ~1,1 MB; os modelos só baixam se o usuário pedir |
| Texturas **procedurais** (desenhadas em canvas) | Nenhuma imagem externa; qualquer cor pode tingir qualquer textura |
| Móveis **feitos de primitivas** (caixas arredondadas, cilindros) | Sem arquivos 3D externos; cada item tem 3 "slots" de cor editáveis |
| Estado em **JSON + histórico de retratos** | Desfazer/refazer simples e confiável; o mesmo JSON é salvo em arquivo |
| `sync()` com **hash por elemento** | Só reconstrói a parede/objeto que mudou; a cena continua rápida |
| Grade de piso de **1 m com ladrilhos parciais** | Simples para pintar cômodos e ainda aceita medidas quebradas (3,45 m) |
| Claude via SDK com **saída em JSON estruturado** (`output_config.format`) | A IA devolve peças 3D e plantas num formato que o app valida e usa direto |

## 3. Etapas de construção

1. **Base:** `package.json`, `build.mjs`, constantes e utilitários, estado com desfazer/refazer e IndexedDB.
2. **Motor 3D (`world.js`):** renderizador, céu, sol com sombras, câmeras, grade, terreno, seleção por raycast, recorte automático das paredes, ciclo dia/noite.
3. **Construção (`build.js`, `tools.js`):** paredes com aberturas, portas e janelas, pisos, telhados (4 estilos), cômodo por arraste, marreta, andares e escadas que abrem o piso.
4. **Catálogo, mobiliar e pintar (`catalog.js`, `textures.js`):** ~70 móveis, 25 texturas, painel de propriedades.
5. **Foto → objeto (`imaging.js`, `photo.js`, `objects.js`):** remoção de fundo por k-means nas bordas + preenchimento, contorno Moore + simplificação RDP para o recorte extrudado, mapa de altura por transformada de distância para o "volume", cores dominantes, modelos via IA.
6. **Extras:** modo Passear, planta 2D com cotas, exportar PNG/GLB, salvar/abrir arquivo, casa de exemplo, ajuda e boas-vindas.
7. **Teste no navegador e correções** (abaixo).
8. **Segunda rodada (pedido do usuário):** campo HEX nas cores + cores recentes; medidas exatas em cm para parede, cômodo, porta/janela e móveis; ladrilhos de piso parciais; esta documentação.

## 4. Bugs encontrados nos testes e como foram resolvidos

| Problema | Causa | Correção |
|---|---|---|
| Erro de compilação em `ui.js` | Parênteses a mais na tabela de atalhos da ajuda | Contagem corrigida |
| Porta/janela não encaixava na parede | A prévia abria um buraco na parede e o mouse "atravessava" no movimento seguinte | Placa invisível no vão da prévia + encaixe na parede mais próxima (até 60 cm) quando a parede está recortada |
| Telhado automático no térreo | Usava o andar atual em vez do mais alto | Procura o andar mais alto com paredes e substitui telhados sobrepostos |
| Exportar GLB removeria o recorte das paredes na cena | Materiais compartilhados entre a cena e a cópia exportada | Materiais clonados só na cópia |
| Barra superior cortada em telas de 1280 px | Rótulos de todos os modos visíveis | Rótulos só no modo ativo abaixo de 1440 px |
| Teto escuro no Passear | Teto recebia pouca luz | Leve emissão no material do teto |
| Painéis atrapalhando o Passear | Interface continuava visível | Classe `walking` esconde painéis |
| Cintilação nos cantos entre paredes de cores diferentes | Tampa da ponta de uma parede no mesmo plano da face da outra | Pontas recuadas 3 mm |
| Piso vazando para fora em medidas quebradas | Pisos só em quadrados de 1 m | Ladrilhos parciais (`floors.js`) |
| Carregamento travado se o IndexedDB não responder | Promessa sem limite de tempo | Tempo máximo de 2,5 s |
| Erro ao voltar para Selecionar ou Marreta depois de clicar | As ferramentas guardavam o ponto do clique em `start`, o mesmo nome da função de início | Ponto renomeado para `downPt` e `start` só é chamado se for função |

## 5. Como foi testado

- Servidor local (`serve.mjs`) aberto no navegador embutido do app Claude.
- Testes reais com mouse: cômodo, parede, porta, telhado, marreta, mobiliar, mudar cor, pintar parede e cômodo, Passear, planta 2D, menu.
- Testes por script: soltar uma imagem gerada em canvas para testar "Criar com Foto" (fundo removido, recorte, volume, móvel do catálogo); medidas exatas (cômodo 345 × 280 cm conferido com 3,450 × 2,800 m nos dados); HEX `#C0392B` aplicado e salvo nas recentes; largura de sofá 220 → 250 cm.
- Console do navegador sem erros ao final.
- Não testado com chave real: "Modelar com IA" e "Planta com IA". Downloads (salvar/exportar) revisados no código, sem baixar arquivos.

## 6. Revisão de design (versão 6)

- Pedido: usar o Mobbin como referência de boas práticas. O conector do Mobbin respondeu que exige plano pago, então a revisão seguiu padrões consolidados de apps de criação (Figma, Canva, SketchUp) e as diretrizes WCAG 2.1 AA.
- Mudanças: ícones Lucide no lugar de emojis nos controles; barra superior neutra; ferramentas agrupadas; ícones mais claros para os modos de parede; contraste do texto secundário corrigido; contorno de foco para teclado; diálogos acessíveis; respeito a "reduzir movimento"; painel de objeto reordenado (ações → medidas → cores); ícone de busca no catálogo; ajuste do celular.

## 7. Visual inspirado no Planner 5D (versão 7)

- Referência: renders dos concursos do Planner 5D (planner5d.com/pt/contests): luz quente, spots embutidos, piso em espinha de peixe, armários shaker, cadeiras estofadas, tapetes felpudos.
- Orquestração: Opus 5.5 definiu a direção e revisou; três agentes Sonnet 5.5 (esforço médio) implementaram em arquivos separados (luz/texturas, móveis, materiais + casa de exemplo).
- Luz: mapa de ambiente (`RoomEnvironment`) para reflexos, sombras mais suaves, botão **Acender luzes da casa** (`W.lightsOn`) e **Visual realista** com oclusão de ambiente (GTAO, `W.realista`; a foto sempre usa).
- 17 texturas novas (espinha, espinhaclara, vinilico, portugues, tijolinho, terrazzo, calacatta, granito, nogueira, carvalho, freijo, linho, veludo, boucle, couro, palhinha).
- Móveis: armários shaker com rodapé recuado, pia inox, fogão e geladeira refeitos, sofás com almofadas separadas e 25 itens novos (cozinha planejada, iluminação, sala, decoração, quarto, banheiro).
- Material por parte do móvel (`o.mats`), como no seletor de materiais do Planner 5D.
- Casa de exemplo redecorada; corrigido `confirmBox()`, que nunca confirmava.

## 8. Foto → objeto com análise do Claude (versão 8)

- Problema relatado: uma foto de um ambiente (porta francesa com venezianas) virava um risco preto. Causas: a remoção de fundo não tem o que recortar numa foto de ambiente, e a modelagem com IA não sabia **qual** item da foto recriar; além disso o formato só aceitava 70 peças de primitivas simples, insuficiente para 30 vidros e ~90 palhetas.
- `aiAnalyzePhoto()` (novo em `ai.js`): visão do Claude devolve `{cena, itens[]}` com nome, tipo, descrição, medidas em cm, cores, caixa do item na foto e o modo sugerido. A interface mostra cartões; ao escolher um, a foto é recortada naquele item e o alvo (`alvo`) vai junto no pedido de modelagem.
- Formato de peças v2: campos `t` (espessura), `n` (cópias), `dx/dy/dz` (passo) e as formas `frame` (moldura) e `slats` (veneziana). Até 140 peças, resposta em streaming com progresso. `buildParts()` em `objects.js` desenha tudo, usando `InstancedMesh` quando há muitas cópias.
- Portas e janelas personalizadas: `S.data.opendefs`, `openingDef()` e `addOpeningDef()` em `build.js`; aparecem em *Minhas portas / Minhas janelas* e cortam a parede normalmente.
- Avisos: quando a máscara do recorte fica inutilizável (menos de 4%, mais de 97% ou muito fragmentada), a tela explica e oferece a análise com IA.
- Correções de passagem: `create()` lia `P.texKind` depois de fechar a janela; os emojis dos modos viraram ícones Lucide; o bloco "Fundo" some nos modos que não usam recorte.

## 9. Móveis a partir das fotos do usuário (versão 10)

- O usuário enviou fotos de três móveis da casa dele (rack da TV, aparador de ferro e mesa de centro). Em vez de depender da IA, as fotos foram lidas diretamente e os móveis recriados à mão no catálogo: `rackbranco`, `aparadorferro` e `mesacentromadeira` (categoria Sala).
- As fotos originais foram recortadas no móvel, clareadas e salvas em `fotos/` (fora do Git).
- Helpers novos em `catalog.js` para ferro trabalhado: `ironCurve`, `ironBez` e `scrollCurl`.
- Depois vieram as portas da mesma casa: `portafrancesa` (duas folhas, grade de vidros calculada pelo tamanho: `cols = round(largura interna / 0,26)`, `rows = round(altura interna / 0,38)`) e `portaveneziana` (palhetas de 2 cm inclinadas 27°, no máximo 70). As duas entraram no `OPENINGS` de `build.js`, então cortam a parede como as portas de fábrica.
- Depois de olhar a foto ampliada em pedaços (e com a correção do usuário), ficou claro que o conjunto real é uma **porta balcão de correr**: quatro folhas — veneziana, vidro, vidro, veneziana — com os vidros num trilho à frente. Virou `portabalcao` (240 × 215 cm), com a opção *Folhas de vidro abertas*: as folhas de vidro correm para as laterais e param na frente das venezianas.
- Aberturas agora aceitam `toggles` na definição (como os móveis do catálogo); o painel de propriedades mostra uma caixa de seleção e grava o campo na abertura (ex.: `aberta`).
- Mais dois pedidos do usuário: o sofá diva da casa dele (`sofadiva`, 200 × 88 × 78 cm, com a opção *Braço do outro lado*) e um botão de salvar o projeto na barra de cima. O Ctrl+S, que antes só abria o menu (e nem isso, desde que o título do botão mudou), agora chama `saveFile()` direto.

## 10. Móveis não atravessam paredes (versão 14)

- `src/collide.js`: `wallHit()` testa o retângulo do móvel contra cada parede (eixos separadores, margem de 2 cm para poder encostar). `collisionExempt()` libera quadros/aéreos (`wall`), itens de teto (`ceiling`) e a rede (`span`).
- Aplicado ao colocar (prévia vermelha + clique recusado), ao arrastar (desliza em X ou Z) e ao girar (`rotateObject()` em `tools.js`, usado pelo R, pelos botões e pelo campo de rotação). Alt = posição livre.
- Projetos antigos carregam sem mudar: a regra vale só para colocações, arrastos e giros novos; móvel que já estava na parede pode ser arrastado para fora.

## 11. Escadas com degraus automáticos (versão 15)

- Problema: as escadas tinham sempre 15 (reta) ou 16 (caracol) degraus; a medida do usuário só esticava a peça. Uma escada de 100 × 216 × 150 cm ficava com 15 degraus espremidos.
- Agora `build(k, o)` das escadas lê as medidas reais (`def × o.s`) e `makeObjectRecord` não estica escadas (`def.stairs`). `stairPlan(H, D)` em `catalog.js`: `n = round(H / 0,18)`, espelho `H/n`, piso `D/n`, com aviso pela regra do passo (2·espelho + piso entre 60 e 66 cm). `stairIdealDepth(H)` dá o piso de ~28 cm.
- Painel de propriedades mostra o resumo e o botão *Profundidade ideal*. Exemplo: 100 × 216 × 150 → 8 degraus, espelho 18,8 cm, piso 27 cm.
- Corrimão agora acompanha a inclinação real (antes usava 420 cm e 300 cm fixos); caracol usa o menor lado como raio e o número de degraus pela altura.
- Escada com altura menor que 80% do andar não fura o piso de cima (`stairsHoles`) e, no modo Passear, não troca de andar (`partial` em `walk.js`).

## 12. Armário de palhinha e mesa de vidro com cadeiras (versão 16)

- Duas fotos novas do usuário viraram itens em *Mobiliar → Jantar*:
  - `armariopalhinha` (100 × 55 × 155 cm): madeira com portas de palhinha (duas portas em cima, gaveta, duas portas embaixo), tampo com beiral e rodapé. A opção *Portas de cima abertas* recolhe as portas para dentro das laterais e mostra a prateleira, como na segunda foto.
  - `conjvidro8` (mesa 190 × 100 cm + 8 cadeiras): tampo de vidro com borda esverdeada sobre base de aço, cadeiras de encosto alto com capa. As três cores do painel são as capas cinza, azuis e vermelhas, na mesma disposição da foto (vermelhas nas cabeceiras).
  - Separados: `mesavidroaco` (só a mesa) e `cadeiracapa` (só a cadeira).
- Item do catálogo pode ter **material padrão** por parte: `mats: { b: 'palhinha' }` na definição. `buildObject` junta `def.mats` com `o.mats`; no painel, *Liso* grava `'liso'` para tirar o padrão.
- Helper `woven()` em `catalog.js`: aplica a textura trançada com a trama na escala real de cada painel (célula de ~11 cm de textura), em vez de esticá-la pelo tamanho da peça.

## 13. Câmera estilo jogo (FPS) no modo Construir (versão 17)

- Pedido do usuário: W A S D para a posição e o mouse para o ângulo, como nos jogos de tiro em primeira pessoa.
- Como o botão esquerdo precisa ficar livre para construir, o "mouse olha" vale enquanto o **botão direito** está pressionado (como nos editores de jogos). `camera.js` intercepta o `pointerdown` do botão direito antes do OrbitControls e chama `lookAround()`: a câmera fica parada e o ponto que ela olha (`controls.target`) gira em volta dela. O cursor é travado (`requestPointerLock`) quando o navegador deixa; dentro do Artifact, sem trava, usa a diferença de posição do mouse.
- O olhar vai de quase reto para baixo até quase reto para cima (±83°). No modo jogo o `maxPolarAngle` do OrbitControls fica em π − 0,05 para ele não puxar a câmera de volta; no modo órbita volta para 1,48 (a câmera não desce abaixo do ponto). Ao trocar para órbita olhando para cima, `groundTarget()` leva o ponto de giro para o piso à frente. `orbit()` (bússola, Shift + setas) só impede de descer mais, sem puxar a câmera. A altura máxima da câmera é 150 m.
- A velocidade do W A S D vem da altura da câmera sobre o piso (`altura × 1,6 × 0,9` m/s, mínimo 3), não da distância até o ponto que ela olha. Antes, olhando para cima o ponto ficava no ar e a câmera subia mais rápido do que descia; agora subir e descer têm a mesma velocidade na mesma altura, e perto do chão ela fica mais lenta.
- Ao soltar, `settleTarget()` leva o ponto de giro para onde o olhar encontra o piso, então zoom, Q / E e a bússola continuam naturais.
- W A S D já andavam na direção da câmera; agora Shift + W A S D corre (2,5×).
- W / S seguem o olhar inteiro, não só a direção no chão: olhando de cima para baixo, W desce e S sobe (voo livre, como nos editores). A / D continuam na horizontal. A câmera para a 50 cm do piso do andar atual, e depois de subir ou descer o ponto de giro volta para onde o olhar encontra o piso. Na planta 2D nada muda.
- Botão de olho no controle da câmera alterna para o modo antigo (botão direito gira em volta do ponto). A escolha fica em `localStorage` (`casasim.cammode`). Shift/Ctrl + botão direito continuam movendo a câmera.

## 14. Passeio não começa mais preso na parede (versão 21)

- O modo Passear começa no ponto para onde a câmera olha. Depois de *Centralizar na casa*, no sobrado de exemplo esse ponto cai exatamente sobre uma parede interna; dentro do raio da parede todo passo era recusado e a pessoa ficava presa.
- `startWalk()` agora procura o lugar livre mais perto (círculos de 15 cm em 15 cm, até 3 m).
- `blocked()` recebe a posição atual: quem já está encostado ou dentro de uma parede sempre pode se afastar dela (só é recusado o passo que chega mais perto). Atravessar continua impossível.
- Versão 22: no Passear o olhar também passou para o **botão direito** (antes era o esquerdo, que travava o cursor até apertar Esc), para o comando ser o mesmo do modo Construir. O cursor trava só enquanto o botão está pressionado, e o OrbitControls fica desligado durante o passeio.

## 15. Cozinha da casa do usuário (versão 23)

Cinco fotos novas na pasta, uma por item (o nome do arquivo diz o que é). Tudo em *Mobiliar → Cozinha*:

- `armario_cozinha.jpeg` → `armariocozinha` (160 × 50 × 210 cm): torre de 60 cm (3 gavetas, nicho aberto, 2 portas basculantes), balcão de 1 m sobre pés de metal (2 + 3 gavetas) e aéreo com 9 nichos de copos, vão das taças e porta basculante ripada. Madeira freijó com frentes creme e puxadores bronze.
- `movel_pia.jpeg` → `piagranito` (210 × 60 × 92 cm): três módulos de carvalho (3 gavetas, porta da cuba, 2 gavetões) com puxador em perfil, módulo mais baixo com nicho e gaveta, tampo de **granito marrom** (textura nova `granitomarrom`) com a ponta direita arredondada, cuba de inox e torneira branca de parede.
- `fogao.jpeg` → `fogao5preto` (76 × 64 × 92 cm): mesa de vidro preta, 5 bocas (tripla chama no meio), três grades de ferro, 6 botões, forno com visor e puxador de inox. Opção *Com panelas*.
- `prateleiras_cozinhas.jpeg` → `prateleirascozinha` (270 cm, item de parede a 1,35 m): três prateleiras com mãos-francesas cromadas e o nicho trapezoidal pendurado. Opção *Com louças e potes*.
- `mesa_bebedouro.jpeg` → `mesabebedouro`: mesinha de madeira com travessas e prateleira baixa, com bebedouro de galão em cima. Opção *Sem o bebedouro (só a mesa)*.

## 16. Grade com quadrados menores (versão 24)

- Pedido do usuário: quadrados da grade menores, para posicionar paredes com mais precisão.
- A opção "grade fina (50 cm)" virou um seletor *Grade: 1 m · 50 cm · 25 cm · 10 cm* nos painéis de Parede, Cômodo e Piso. Padrão: 25 cm. Guardado em `W.gridStep` e no `localStorage` (`casasim.grid`); `setGridStep()` em `world.js` redesenha a grade.
- `rebuildGrid()` desenha duas camadas: linhas de metro mais fortes (opacidade 0,3) e linhas finas no passo escolhido (0,12; 0,08 no de 10 cm), para não virar um borrão de longe.
- `gridStep()` em `tools.js` usa `W.gridStep` (Alt continua 5 cm). Os pisos já aceitavam ladrilhos parciais (`floors.js`), então funcionam com qualquer passo.
- Corrigido junto: aparecia um "null" ao lado do campo Comprimento da parede (o painel passava `null` para `append`).

## 17. Câmera não fica mais presa no chão (versão 25)
- Problema: descendo com W olhando para baixo, a câmera parava a 50 cm do piso, mas o ponto de mira continuava descendo para baixo do chão. A roda do mouse aproximava a câmera desse ponto e a levava para baixo do piso; aí a trava de altura zerava também o movimento para cima e nada a tirava de lá.
- `keyboardCamera` agora só freia a **descida**; subir é sempre permitido.
- Nova `keepAboveFloor()` (em `world.js`, roda a cada quadro depois do `controls.update()`): se a câmera estiver abaixo de piso + 50 cm, ergue câmera e mira juntas, sem mudar o ângulo.

## 18. Móveis grudam na parede (versão 26)
- Problema: os móveis encaixavam numa grade fixa de 25 cm medida a partir do eixo da parede. A face da parede fica a meia espessura (7,5 cm) desse eixo e o centro do móvel fica a meia profundidade da face, então quase nunca havia posição encostada.
- `hugWalls()` em `tools.js`, chamada no fim de `placementFor()` (vale para colocar e para arrastar): para cada parede alinhada com o móvel (giro múltiplo de 90° em relação a ela) e de frente para ele, se a folga entre a face do móvel e a face da parede estiver entre −30 e +30 cm, o móvel é empurrado até ficar rente (2 mm de folga). Depois aceita uma segunda parede perpendicular, para encaixar em canto.
- Não se aplica a tapetes, itens de parede/teto, objetos empilhados sobre outros nem com **Alt**.
- O passo da grade dos móveis passou a seguir a grade escolhida (`W.gridStep`), limitado a 25 cm.

## 19. Paredes com 250 cm por padrão (versão 27)
- Nova constante `WALL_H = 2.5` em `util.js`. Paredes inteiras e de vidro novas (ferramentas Parede/Cômodo, planta por foto, troca de estilo para vidro) usam `WALL_H + BASE` (2,62 guardado). `LEVEL_H` continua 3,00 (distância entre andares), então paredes antigas sem `h` e projetos já salvos não mudam.
- `roofBaseY()` em `build.js`: o telhado pousa no topo da parede inteira mais alta que fica sob ele (com 2,50 m, a 2,50 m do piso); sem paredes embaixo, fica no andar de cima como antes. O hash do telhado em `world.js` inclui essa altura, para o telhado acompanhar quando a altura das paredes muda.
- Com um andar de cima, sobram 50 cm entre o topo da parede de 2,50 m e a laje do andar seguinte (a laje continua a 3,00 m).

## 20. Tomadas e itens de parede na altura do mouse (versão 28)
- Problema: ao colocar ou arrastar um item de parede (`wall: true`: tomadas, interruptores, quadros, armários aéreos…), `placementFor()` usava sempre `o.y ?? def.elev`, então a altura ficava travada no padrão do catálogo; só dava para mudar pelo campo *Altura do chão*.
- Agora a altura vem do ponto onde o cursor toca a parede: o centro do item fica no cursor, com passo de 5 cm (1 cm com Alt), limitado entre o piso e o topo da parede (`wallVisibleH`).
- A dica da ferramenta de colocar avisa que itens de parede sobem e descem com o mouse.

## 21. Arrastar parede levando as ligadas (versão 29)
- Na ferramenta Selecionar, apertar sobre uma parede do andar atual guarda uma cópia das paredes do andar (`drag.kind = 'wall'`). Ao arrastar, a distância do mouse é projetada na normal da parede e encaixada em `gridStep(e)`.
- `moveWallKeepingLinks(orig, id, ox, oz)` em `tools.js` recalcula a partir da cópia (sem acumular erro):
  - junta numa "corrente" as paredes emendadas na mesma reta (uma parede comprida dividida num cruzamento) e move todas;
  - em cada ponta da corrente, a ponta comum vai para o cruzamento da reta movida com a linha da vizinha, então a vizinha estica ou encolhe e continua reta; vizinha paralela só acompanha o deslocamento;
  - aberturas: as da corrente andam com ela, e as das vizinhas ficam no mesmo lugar do mundo (corrige `t` quando a ponta 1 escorrega);
  - recusa o passo (devolve `null`) se alguma parede ficar com menos de 20 cm ou uma abertura sair da parede.
- Usa `beginLive`/`live`/`endLive`, então vira um único passo de desfazer. Pisos e móveis não são movidos.

## 22. Passeio começa onde o usuário clica (versão 30)
- Antes, o passeio começava no ponto para onde a câmera olhava, o que parecia aleatório.
- Agora o botão Passear chama `pickWalkStart()` (`walk.js`): mostra um aviso ("clique no chão onde o passeio deve começar · Esc cancela"), põe o cursor em mira (`body.walk-pick`) e escuta o primeiro clique esquerdo no canvas em fase de captura, com `stopImmediatePropagation`, para não selecionar nada. O botão direito e a roda continuam mexendo a câmera enquanto se escolhe.
- O ponto do chão (`planePoint` na altura do andar atual) vai para `startWalk({ x, z, yaw })`, olhando na mesma direção da câmera. Se cair numa parede, a busca do lugar livre mais perto continua valendo.
- Trocar de modo (`setMode`) ou Esc cancela a escolha (`cancelWalkPick()`).

## 23. Rede de deitar na diagonal (versão 31)
- `fitSpan()` já calculava o encaixe em qualquer ângulo (o raio de cada lado corrige a espessura da parede pelo ângulo), mas o R girava a rede de 90 em 90°, então ela nunca ficava na diagonal.
- Agora, para itens com `span` (a rede), R gira 45° (na ferramenta de colocar e com o item selecionado; Shift+R continua 15°). O painel ganhou o botão *45°* ao lado do *90°*.
- Num canto, a diagonal que atravessa o canto encaixa nas duas paredes vizinhas; a que aponta para dentro do canto normalmente não cabe e a rede fica no suporte (`free`), como antes.

## 24. Arrastar parede leva os itens junto (versão 32)
- Ao apertar sobre a parede, `wallChainIds()` acha a parede e a continuação reta dela, e `attachedToWalls(paredes, andar)` (`tools.js`) lista os objetos que vão junto:
  - itens de parede e móveis no chão cuja face fica a até ±5 cm da face da parede (dos dois lados), de frente para ela;
  - objetos apoiados em cima (`y > 0`) cujo centro cai dentro da base de um móvel da lista.
  - Tapetes e itens de teto ficam no lugar.
- As posições originais ficam em `drag.objs`; a cada passo do arraste, cada um recebe o mesmo deslocamento da parede (normal × distância), no mesmo `live()` das paredes. Um único Ctrl+Z desfaz tudo.

## 25. Arraste de parede mais fácil (versão 33)
- Problema relatado: uma parede quase toda ocupada por uma porta-balcão, com duas redes presas nela, não se deixava arrastar.
- Causas e correções:
  - **Clique na porta.** Clicar na porta pegava a abertura, cujo arraste só desliza ao longo da parede. Agora, se a porta ou janela for puxada mais de 30 cm para longe da parede, o arraste vira arraste da parede inteira (a porta volta para o lugar original e a seleção passa para a parede).
  - **Recusa silenciosa.** Porta ou janela de uma parede vizinha que encurtava saía para fora, e o movimento era recusado sem aviso. Agora ela escorrega para dentro da vizinha (`clamp`); só recusa se não couber mais. Toda recusa mostra um aviso com o motivo (`moveWallKeepingLinks.why`).
  - **Clique acima do horizonte.** O arraste usava o plano do chão, que não existe acima da linha do horizonte. Agora usa um plano horizontal na altura do ponto clicado (`drag.planeY`).
  - **Redes presas.** Itens `span` com um gancho na parede (`spansOnWalls`) não andam junto: a cada passo, `fitSpan()` os reajusta no novo centro (metade do deslocamento). `attachedToWalls` ignora redes.
- `wallDrag(id, ndc, planeY)` monta o estado do arraste e é usado tanto pelo clique na parede quanto pela troca a partir da porta.

## 26. Largura do pano da rede (versão 34)
- A rede (`hammock()` em `catalog.js`) tinha o pano fixo em 95 cm. Agora lê `o.wd` (limitado de 0,40 a 1,60 m; padrão 0,95).
- No painel da rede, abaixo de *Altura dos ganchos*, há o campo *Largura do pano*. O contorno de seleção continua usando a medida do catálogo (`def.d`).

## 27. Mover item com as setas (versão 35)
- `tools.select.key()` intercepta as setas quando há um objeto selecionado e chama `nudgeObject(id, key, e)`. Como a ferramenta devolve `true`, `main.js` não põe a tecla em `W.keys` e a câmera não se mexe.
- Passo: 5 cm; Shift 25 cm; Alt 1 cm (e sem checar paredes).
- No chão, a direção vem da câmera (↑ = para longe dela, ← → = lados da tela), arredondada para o eixo X ou Z mais próximo. Itens de parede (`def.wall`): ↑ ↓ mudam `y` (entre 0 e o teto), ← → deslizam ao longo da parede, no sentido da tela.
- Se o passo fizesse o móvel entrar numa parede, é recusado com aviso. A rede (`span`) se reajusta com `fitSpan()`. Cada toque é um passo de desfazer (`edit`).

## 28. Seleção por área e grupo de itens (versão 36)
- Nova seleção `{ kind: 'group', ids }`. `setSelection()` (`world.js`) troca um grupo de um item só por `{ kind: 'object' }`; para grupos esconde o `selBox` e desenha um `Box3Helper` verde por item (`syncGroupBoxes`, atualizado a cada quadro).
- Ferramenta Selecionar (`tools.js`):
  - **Área de seleção.** Apertar no vazio (nada pegável: chão e grama não são) inicia `this.marq`. O retângulo é uma `div#marquee`, e a cada movimento `objectsInRect()` projeta na tela o centro da caixa de cada objeto visível do andar atual. Shift soma à seleção anterior.
  - **Shift + clique** num objeto põe ou tira esse objeto do grupo.
  - **Arraste do grupo.** Apertar num item do grupo começa `drag.kind = 'group'`, que guarda as posições originais. O deslocamento é encaixado na grade (no máximo 25 cm; Alt = 1 cm). `groupHitsWall()` confere o caminho a cada 10 cm, para não pular parede num arraste rápido; se bater, o grupo vai até a última posição livre. Redes são reajustadas com `fitSpan()`.
  - **Teclado.** Setas usam `nudgeGroup()` (mesmo eixo da câmera de `arrowDelta()`); R / Shift+R usam `rotateGroup()`, que gira posições e `rot` em volta do centro do grupo e recusa se algum móvel entrar na parede.
- `deleteThing()` apaga o grupo; `duplicateSel()` (`ui.js`) duplica o grupo deslocado 50 cm e seleciona as cópias. O painel do grupo mostra a quantidade, os botões 90°, 15°, Duplicar e Apagar, e a lista das peças.
- Observação de teste: no navegador embutido, a captura de tela e as coordenadas de clique às vezes ficam em escalas diferentes (cliques chegam 1,28× maiores). Para testes de arraste exatos, use eventos sintéticos com `clientX/Y` calculados por projeção.

## 29. Piso com pincel (versão 37)
- `tools.floor` ganhou `T.opts.floorMode`: `'pincel'` (padrão) ou `'retangulo'`, escolhido no painel.
- **Pincel.** Ao apertar, `beginLive()`; cada movimento com o botão apertado chama `paintSeg(último, atual)`, que amostra o caminho a cada meia célula (para não pular nenhuma num movimento rápido) e pinta as células novas com `floorAddRect()` dentro de `live()`. O tamanho da célula é `W.gridStep` (1 m a 10 cm). Um `Set` guarda as células já pintadas na pincelada. Ao soltar, `endLive()`: a pincelada inteira é um passo de desfazer.
- **Apagar** usa a nova `floorRemoveRect()` (`floors.js`), que recorta o retângulo dos pedaços de cada ladrilho (`subtract`) e apaga o ladrilho se ficar vazio.
- **Retângulo** agora também usa a grade (antes era sempre 1 m) e `floorAddRect` / `floorRemoveRect`, então aceita ladrilhos parciais. **Shift+clique** continua preenchendo o cômodo (`roomRegion`).

## 30. Interface no padrão do Planner 5D (versão 38)
- Pedido: recriar o layout inteiro se baseando no editor web do Planner 5D. Fontes analisadas: página inicial, galeria de ideias e uma página de projeto, e os artigos da central de ajuda ("How to navigate through Planner 5D", "Keyboard shortcuts and navigation controls (Web)", "How to Edit an Object", "How to add a room", "How to change a wall color?", "How to Rotate Items"). A marca, o logotipo e as cores do Planner 5D não foram copiados: o app continua sendo o CasaSim.
- **O que veio do Planner 5D:** barra superior com seta para a lista de projetos, nuvem de salvamento, nome do projeto com menu, menu de andares, chave 2D/3D no centro, Renderizar e Compartilhar; trilho de ícones à esquerda (Buscar, Construir, Interior, Exterior, Favoritos, Importar…) abrindo o catálogo; cômodos prontos; barra de ações sobre o item selecionado (Estilo, Duplicar, Favorito, Centralizar, Espelhar, Apagar, Girar); painel com abas Estilo/Tamanho (Altura, Largura, Profundidade, Acima do piso, Ângulo, com − / +); materiais por lado da parede; desfazer/refazer, grade e área no canto inferior esquerdo; "?" no canto inferior direito; renderização em Rascunho/HD/4K com luz do teto e modo noturno e "mídia do projeto"; lista de projetos com modelos; botão direito arrasta a planta no 2D.
- **Estrutura:** `index.html` ganhou `#work` (trilho + palco), `#rail`, `#drawer`, `#selbar` e `#corner`; o painel inferior saiu. `ui.js` foi reescrito em torno de `setSection()`; `setMode()` continua existindo para os atalhos 1–4 e para `photo.js`.
- **Planta 2D:** `applyPlanLook()` / `syncPlanCaps()` em `world.js` (fundo claro, grade cinza, faixas escuras nas paredes, janelas azuis, arco das portas). `setTime()` passou a tolerar a névoa desligada no 2D (bug encontrado no teste).
- **Projetos:** `saveNow()` em `state.js` grava `proj:<id>` e o índice `projects`; miniatura gerada por `renderImage(480, 300)` ao abrir "Meus projetos" ou trocar de projeto.
- **Espelhar:** `o.flip` inverte a escala X do modelo em `makeObjectRecord()`.
- **Arrastar do catálogo:** `dragPlace()` liga a ferramenta `place` ao passar 6 px e repassa `move`/`down` ao soltar sobre o canvas (`document.elementFromPoint`).
- Testes: Edge headless via CDP em 1440×900 (tema claro e escuro) e 390×844: tela de projetos, 2D/3D, catálogo, arraste até a planta (79 → 80 objetos), seleção com barra e abas, espelhar, favoritar, ajustes, menus, cômodo pronto num projeto novo (4 paredes, 12,0 m²), parede com material por lado, render Rascunho com mídia salva. Sem erros de console.

## 31. Tema claro fixo e identidade própria (versão 39)
- Pedido: layout sempre em modo claro, o mais parecido possível com o Planner 5D, sem referências a jogos, mantendo todas as funções.
- `index.html` fixa `data-theme="light"`; os blocos de tema escuro saíram do `style.css` e a opção *Tema* saiu dos Ajustes.
- Logotipo: casa num quadrado azul (`.logo`) no lugar do losango verde, também na tela de carregamento.
- Contorno de seleção, grupo e prévias de ferramenta passaram de verde-limão para o azul de destaque (`#2f7cf6`).
- Textos: prompts da IA (`ai.js`), comentários (`tools.js`, `util.js`), `LEIA-ME.md` e `docs/` descrevem o app como programa de projeto de casas.

## 32. Passeio automático pelos cômodos (versão 40)
- Pedido: a renderização poder ser um passeio pelo ambiente, por dentro, mantendo a foto. Escolhas do dono: trajeto **automático por cômodos** e **reprodução ao vivo no app** (sem arquivo de vídeo).
- **Renderizar** ganhou as abas **Foto | Passeio** (a última aba usada fica em `casasim.rendertab`). Na aba Passeio: velocidade (lenta 0,8 · normal 1,2 · rápida 2 m/s, em `casasim.tourspeed`), *Olhar em volta em cada cômodo* e as mesmas chaves de luz; *Sombras de contato* ficou só na Foto. Luz e hora do passeio voltam ao normal quando ele termina (`bus.on('walk')`).
- **Cômodos:** `findRooms(L)` (`walk.js`) varre a área das paredes com `roomRegion()` (o mesmo preenchimento em grade de 1 m da ferramenta de piso) e guarda as regiões fechadas com pelo menos 2 m².
- **Navegação:** grade de 20 cm (`buildNav`); célula livre = `blocked()` do Passear (portas liberam a parede). Custos: +4 colado em parede, +1,5 perto, +25 sobre móveis e escadas (tapetes e itens de parede não contam). A* com 8 vizinhos sem cortar quina.
- **Ordem:** começa no cômodo mais perto de onde a câmera olhava e vai sempre para o vizinho mais barato pelo caminho; cômodos sem porta que chegue ficam de fora (aviso). Cada trecho é encurtado em linha reta onde dá (`clearLine` evita quinas e móveis) e vira uma `CatmullRomCurve3` centrípeta.
- **Reprodução:** reaproveita o `startWalk()`; `st.tour` faz `step()` chamar `tourStep()`, que anda pela curva com aceleração na saída e freio na chegada, olha 1,2 m à frente e, em cada cômodo, olha para os lados por 5 s. HUD com cômodo atual, Pausar/Continuar (Espaço) e Sair; qualquer tecla W A S D/setas encerra o automático e continua como passeio livre.
- Ícones novos: `play` e `pause` (Lucide). O HUD do Passear perdeu o emoji.
- Testes: Edge headless via CDP com o sobrado de exemplo. 4 cômodos no térreo, percurso de ~46 s em velocidade normal, câmera sempre a 0,86 m ou mais das paredes fora das portas; pausa, troca para passeio livre com W, Esc e aba Foto (Rascunho salvo na mídia) conferidos. Como o headless quase não roda `requestAnimationFrame`, os quadros do passeio foram avançados chamando `W.onFrame` direto.
