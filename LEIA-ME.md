# CasaSim 🏡

Projete sua casa em 2D e 3D, no estilo do Planner 5D: cômodos, portas, janelas, vários andares, telhados, móveis, pintura — e **transforme fotos em objetos 3D**.

## Como abrir

Dê dois cliques em **`CasaSim.html`**. Ele abre no navegador (Chrome ou Edge recomendados) e funciona offline.
Tudo é salvo automaticamente no navegador (a nuvem no topo mostra *Salvo*). Para guardar uma cópia: **Compartilhar → Salvar arquivo do projeto** (`.casa.json`).

## A tela (no padrão do Planner 5D)

- **Topo:** seta ‹ abre **Meus projetos** (vários projetos, com miniatura, duplicar, renomear, excluir e modelos). Ao lado, o **nome do projeto** (clique para o menu do projeto), o botão de **andares**, a chave **2D / 3D** no centro e, à direita, *Passear*, hora do dia, ajustes, ajuda, **Renderizar** e **Compartilhar**.
- **Trilho à esquerda:** Buscar, Construir, Interior, Exterior, Pintar, Favoritos, Meus itens, Importar. Clique de novo no mesmo ícone para recolher a gaveta.
- **Item selecionado:** aparece uma barra sobre ele (Estilo, Duplicar, Favoritar, Girar, Espelhar, Centralizar, Apagar) e, à direita, o painel com as abas **Estilo** e **Tamanho**.
- **Canto inferior esquerdo:** desfazer/refazer, grade e a área de piso do andar.

## O básico

| Modo | O que faz |
|---|---|
| 🔨 **Construir** | Cômodo (cômodo pronto — quadrado, retangular, sala ampla, corredor — ou arraste um retângulo), Parede, Piso, Portas, Janelas, Escadas, Telhado, Demolir |
| 🛋️ **Interior / Exterior** | ~155 móveis em 11 categorias (inclui o rack, o aparador de ferro, a mesa de centro, o armário de palhinha, a mesa de vidro com 8 cadeiras com capa e, na Cozinha, o armário torre + balcão + aéreo, o gabinete da pia com granito, o fogão 5 bocas preto, as prateleiras com nicho e a mesinha com bebedouro, todos feitos a partir das suas fotos). Em Construir → Portas há também a porta de correr com veneziana (quatro folhas, com a opção *Folhas de vidro abertas*), a porta francesa e a porta veneziana de madeira. **Arraste** o item até a planta, ou clique nele e depois clique na casa. A estrela marca como favorito |
| 🎨 **Pintar** | Tintas e texturas (tijolo, azulejo, madeira, mármore…). **Shift** pinta o cômodo inteiro, **Alt** copia a cor |
| 📷 **Importar** | Envie/arraste/cole uma foto → vira objeto 3D, quadro, tapete, textura ou móvel do catálogo com as cores da foto |
| 🚶 **Passear** | Clique no chão onde o passeio deve começar (Esc cancela) e ande pela casa em primeira pessoa: W A S D andam e, como no modo Construir, segure o **botão direito** e mova o mouse para olhar |

- **Grade mais fina:** nas ferramentas Parede, Cômodo e Piso, escolha o tamanho do quadrado da grade: **1 m, 50 cm, 25 cm (padrão) ou 10 cm**. Paredes, cômodos e pisos encaixam nesse tamanho, e as linhas de cada metro ficam mais fortes. A escolha fica salva. Segure **Alt** para não encaixar (passo de 5 cm).
- **Piso com pincel:** na ferramenta *Piso*, o modo **Pincel** (padrão) coloca piso por onde você passa o mouse com o botão apertado, em quadradinhos do tamanho da grade (até 10 cm). Assim o piso chega bem perto de paredes em diagonal. Com **Apagar**, o pincel tira piso do mesmo jeito. O modo **Retângulo** cobre a área arrastada, e **Shift+clique** preenche o cômodo inteiro. Cada pincelada é um passo de **Ctrl+Z**.
- **Rede de deitar na diagonal:** a rede se estica sozinha entre duas paredes. **R** (ou o botão *45°* no painel) gira de 45 em 45°, então ela pode ir de canto a canto, presa em duas paredes vizinhas. Se num ângulo não couber (menos de 1,60 m ou mais de 6 m entre paredes), ela fica no suporte de madeira; aperte R de novo. No painel, *Altura dos ganchos* e *Largura do pano* (40 a 160 cm; padrão 95 cm) ajustam a rede.
- **Mover parede arrastando:** com *Selecionar*, clique numa parede (em qualquer altura) e arraste. Se a parede estiver quase toda ocupada por uma porta ou janela, arraste a própria porta para longe da parede: depois de 30 cm, quem anda é a parede inteira (ao longo da parede, a porta só desliza). Ela anda para a frente ou para trás seguindo a grade (com **Alt**, livre). As paredes ligadas às pontas dela esticam ou encolhem e continuam retas e conectadas. Uma parede reta dividida num cruzamento anda inteira. Portas e janelas acompanham a parede movida; as das vizinhas ficam no lugar, ou escorregam para dentro se a vizinha encurtar demais. Redes presas na parede se reajustam entre as paredes. Se algo impedir (parede com menos de 20 cm, porta que não cabe mais), aparece um aviso. Os itens presos na parede (tomadas, quadros, armários aéreos), os móveis encostados nela (até 5 cm de folga, dos dois lados) e o que estiver em cima desses móveis vão junto. O piso não é redesenhado: repinte se precisar. **Ctrl+Z** desfaz.
- **Altura padrão das paredes: 250 cm.** Paredes inteiras e de vidro novas saem com 2,50 m; o telhado pousa no topo das paredes que ficam embaixo dele. Para outra altura, preencha *Altura* antes de desenhar (até 300 cm) ou mude no painel da parede.
- **Medidas exatas:** nas ferramentas Parede e Cômodo, preencha *Comprimento* (ou *Largura × Profundidade*), *Altura* e *Espessura* em cm e clique no terreno. R gira a direção. Deixe em branco para desenhar arrastando.
- **Editar medidas depois:** clique numa parede, porta, janela ou móvel. O painel mostra as medidas em cm (comprimento, altura, espessura, largura, profundidade, peitoril, altura do chão, rotação) para digitar.
- **Portas, vãos e janelas sob medida:** escolha o tipo e preencha *Largura*, *Altura* (e *Peitoril*, nas janelas) antes de clicar na parede. O vão livre pode ir até o teto.
- **Tomadas, interruptores e outros itens de parede:** *Interior → Elétrica*. Ao colocar ou arrastar, o item sobe e desce junto com o mouse na parede, de 5 em 5 cm (com **Alt**, de 1 em 1 cm). Para uma altura exata, use *Altura do chão* no painel (alturas comuns: 30 cm, 110 cm, 220 cm).
- **Cortinas:** *Interior → Decoração* (blackout, voil, dupla e persiana rolô). Marque *Fechada* no painel para fechar.
- **Rede de deitar:** *Interior → Sala*. Coloque entre duas paredes e ela se estica sozinha até os ganchos; R troca para as outras duas paredes. Sem paredes perto, ela aparece num suporte.
- **Material por parte do móvel:** selecione o móvel; embaixo de cada cor há amostras de material (madeira, mármore, granito, linho, veludo, bouclê…). *Liso* volta à cor pura.
- **Luzes e visual realista:** o botão de hora do dia (sol) tem *Acender luzes da casa*; os **Ajustes** (engrenagem) ligam o *Visual realista* (sombras de contato), o tipo de parede no 3D, o telhado e a grade. *Meus projetos → Modelo: sobrado* abre uma casa decorada.
- **Renderizar:** escolha Rascunho, HD, Full HD ou 4K, ligue *Luzes do teto* ou *Modo noturno* e clique em Renderizar. A imagem usa o ângulo atual da câmera e fica na **Mídia do projeto** para baixar depois. Na aba **Passeio** a câmera percorre sozinha, na altura dos olhos, os cômodos fechados do andar atual: passa pelas portas, desvia dos móveis e olha em volta em cada cômodo (velocidade lenta, normal ou rápida). **Espaço** pausa, **W A S D** assume o controle e vira passeio livre, **Esc** sai.
- **Cor por código HEX:** em qualquer escolha de cor, digite o código (ex.: `#A8C5DA`) e Enter. As últimas cores usadas ficam em *Recentes*.
- **Andares:** botão de andares no topo (lista, *Adicionar andar*, *Ver todos os andares*) ou Page Up / Page Down. Coloque uma escada no andar de baixo e o piso de cima abre sozinho.
- **Paredes no 3D:** em Ajustes: inteiras · recortadas (automático: as da frente se abrem para mostrar o interior) · baixas.
- **Câmera:** use o controle no canto inferior direito: ⟲ ⟳ giram 45° (segure para girar sem parar), ▲ ▼ inclinam, + − aproximam, ⌖ centraliza na casa. Arraste a bússola para girar e inclinar ao mesmo tempo (dois cliques voltam ao ângulo inicial).
  - Sem botão direito (touchpad): segure **Espaço** e arraste com o botão esquerdo, ou deslize dois dedos para os lados.
  - Teclado: **Q / E** giram, **Shift + setas** giram e inclinam, W A S D / setas andam, Z / X aproximam e afastam.
- **Selecionar vários itens de uma vez:** com *Selecionar*, clique num lugar vazio (chão, grama) e arraste: aparece um retângulo, como na área de trabalho do Windows, e todos os itens cujo centro ficar dentro dele são selecionados (cada um com um contorno verde). **Shift** + arrastar soma à seleção, e **Shift** + clique põe ou tira um item. O grupo age como uma coisa só: arraste qualquer peça para mover todas juntas, use as setas, **R** gira o grupo em volta do centro dele, **Ctrl+D** duplica e **Del** apaga. Se alguma peça fosse entrar numa parede, o grupo para encostado. **Alt** solta.
- **Mover item com as setas:** com um item selecionado, as setas movem o item em vez da câmera: 5 cm por toque (**Shift** 25 cm, **Alt** 1 cm e sem checar paredes). No chão, ↑ afasta da câmera e ← → vão para os lados da tela. Em itens de parede (tomadas, quadros…), ↑ ↓ sobem e descem e ← → deslizam na parede. Esc tira a seleção e as setas voltam a mover a câmera.
  - **Estilo jogo (FPS):** segure o **botão direito** e mova o mouse para olhar em volta, sem sair do lugar; **W A S D** andam para onde você olha, inclusive na altura: olhando para baixo, o **W desce**; olhando para cima, o **W sobe** (o S faz o contrário) (**Shift** corre; a câmera para a 50 cm do piso). O botão esquerdo continua livre para construir. O botão de olho no controle da câmera troca o botão direito para o jeito antigo (girar em volta de um ponto).
  - Mouse: roda dá zoom, botão do meio (ou Shift + direito) move.
- **Planta 2D:** a chave **2D / 3D** no topo mostra a vista de cima com fundo claro, grade, paredes escuras, janelas em azul, portas com o arco de abertura e as medidas. No 2D, o botão direito arrasta a planta.
- **Escadas com degraus automáticos:** o número de degraus sai da altura (espelho de ~18 cm) e a profundidade vira o piso de cada degrau, então mudar a medida em cm nunca espreme os degraus. O painel mostra "N degraus · espelho · piso" e avisa se a escada ficou íngreme ou comprida demais; o botão **Profundidade ideal** ajusta para um piso de ~28 cm. Uma escada mais baixa que o andar não abre buraco no piso de cima.
- **Móveis grudam na parede:** ao colocar ou arrastar um móvel, quando ele chega a até 30 cm de uma parede, encosta sozinho rente à face dela (nos cantos, encosta nas duas paredes). Funciona com o móvel alinhado à parede (girado de 90 em 90°). Os móveis também seguem a grade escolhida (até 25 cm). Segure **Alt** para posição livre.
- **Móveis não atravessam paredes:** ao colocar, a prévia fica vermelha se o móvel entrar na parede (e não coloca); ao arrastar, ele desliza ao longo da parede; ao girar (R, botões ou campo de rotação), o giro é recusado se encostar. Encostar rente continua valendo. Quadros, armários aéreos, tomadas, cortinas, itens de teto e a rede ficam de fora. Segure **Alt** para posição livre. Se você levantar uma parede sobre móveis, aparece um aviso — nada é movido sozinho.
- **Salvar o projeto:** **Compartilhar → Salvar arquivo do projeto** (ou **Ctrl+S**) baixa um arquivo `.casa.json` com tudo, inclusive as fotos. O trabalho também é salvo sozinho neste navegador; o arquivo serve para guardar uma cópia ou levar para outro computador. Para voltar, use o menu do projeto (clique no nome) → *Abrir arquivo*.
- **Atalhos:** Ctrl+Z / Ctrl+Y desfazer/refazer · **Ctrl+S salva o arquivo** · Del apaga · R gira · Ctrl+D duplica · H ajuda.

## Foto → objeto

1. No trilho à esquerda, abra **Importar → Objeto a partir de foto** (ou arraste uma imagem para a janela).
2. **Analisar foto com IA** (recomendado): a IA olha a imagem, diz o que encontrou — porta, móvel, piso — com as medidas em cm, e você clica no item que quer recriar. A foto é recortada nesse item e o app já escolhe o modo certo. Precisa de uma chave de IA (veja abaixo).
3. Sem IA, o fundo é removido automaticamente (há também *Remover com IA*, que baixa um modelo uma vez, ~40 MB). Se a foto for de um ambiente inteiro, o app avisa que o recorte não serve e oferece a análise.
4. Escolha o tipo: **Porta / Janela**, **Recorte 3D**, **Volume 3D**, **Móvel do catálogo** (usa a foto como tecido/acabamento), **Bloco com foto**, **Quadro/Painel**, **Tapete**, **Textura** (para paredes e pisos) ou **Modelar com IA**.
5. Ajuste medidas e cores e clique em **Criar e colocar na casa**. O objeto fica em *Meus itens* (trilho à esquerda); portas e janelas ficam em *Construir → Portas/Janelas → Minhas portas*, prontas para colocar em qualquer parede (elas abrem o vão sozinhas).

> A foto precisa mostrar o objeto. Numa foto de ambiente inteiro, use a análise com IA e escolha o item — é o que faz a diferença entre um recorte sem sentido e a porta certa.

### Recursos com IA (opcional)

*Analisar foto com IA*, *Modelar com IA* e *Planta baixa com IA* funcionam com dois provedores, à sua escolha no botão **Gemini (grátis) / Claude (pago)** que aparece nessas janelas:

- **Gemini (Google), gratuito e sem cartão:** entre em [aistudio.google.com/apikey](https://aistudio.google.com/apikey), faça login com a conta Google, clique em *Create API key* e cole a chave no app. Os modelos Flash têm plano gratuito (com limite de uso por minuto/dia; se o limite acabar, o app avisa). Atenção: **no plano gratuito o Google pode usar o conteúdo enviado (fotos e textos) para melhorar seus produtos.**
- **Claude (Anthropic), pago:** crie a chave em [console.anthropic.com](https://console.anthropic.com).

A chave fica só no seu navegador e é enviada apenas para a API do provedor escolhido. Todo o resto funciona sem chave. A IA só funciona no arquivo `CasaSim.html` no seu computador (a versão online não permite).

## Para desenvolvedores

O código-fonte fica em `src/`. Para recompilar o `CasaSim.html`:

```bash
npm install
npm run build      # gera CasaSim.html
npm run watch      # recompila ao salvar
npm start          # servidor local em http://localhost:5173
```

Documentação técnica (o que é e como foi feito): [docs/](docs/README.md).

Feito com [three.js](https://threejs.org), empacotado com esbuild num único arquivo HTML.
