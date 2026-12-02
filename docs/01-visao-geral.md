# 01 · Visão geral

## O que é

Um construtor de casas 3D, em português, com a organização de tela do Planner 5D e a precisão de programas de arquitetura (SketchUp, Sweet Home 3D). A meta é ser fácil como um jogo e preciso como um programa de projeto.

Pedido original: montar um imóvel em 3D, enviar fotos para virarem objetos no jogo, mudar cores de paredes e móveis, criar móveis a partir de imagens e construir casas com mais de um andar.

## Layout (padrão Planner 5D)

A interface segue a organização dos editores de projeto como o Planner 5D (sem usar a marca dele):

- **Barra superior:** seta para *Meus projetos*, nuvem de salvamento, nome do projeto com menu (renomear, novo, duplicar, abrir/salvar arquivo, mídia, planta baixa, terreno), menu de **andares** (lista, adicionar, ver todos), chave **2D / 3D** no centro, *Passear*, hora do dia, ajustes de exibição, ajuda, **Renderizar** e **Compartilhar**.
- **Trilho à esquerda:** Buscar, Construir, Interior, Exterior, Pintar, Favoritos, Meus itens, Importar. Cada um abre a **gaveta** do catálogo; clicar de novo recolhe.
- **Inspetor à direita** com abas **Estilo** (materiais e cores) e **Tamanho** (largura, profundidade, altura, acima do piso, ângulo, com − / +).
- **Barra de ações** flutuando sobre o item selecionado: Estilo, Duplicar, Favoritar, Girar, Espelhar, Centralizar, Apagar.
- **Canto inferior esquerdo:** desfazer/refazer, grade e área de piso do andar. Canto inferior direito: câmera e ajuda.
- **Meus projetos:** vários projetos no navegador, com miniatura, duplicar, renomear, excluir e modelos para começar.
- **Planta 2D** com fundo claro, grade cinza, paredes escuras, janelas em azul e portas com arco de abertura.

## Seções do trilho

| Seção | Atalho | O que faz |
|---|---|---|
| Construir | `1` | Ferramentas em blocos (Selecionar, Cômodo, Parede, Piso, Portas, Janelas, Escadas, Telhado, Demolir) + cômodos prontos |
| Interior / Exterior | `2` | Catálogo por categorias; arraste o item até a planta ou clique e depois clique no lugar |
| Buscar | — | Busca por nome em todo o catálogo (ignora acentos) |
| Pintar | `3` | Texturas procedurais + paleta + campo HEX + cores recentes |
| Favoritos / Meus itens | — | Itens marcados com estrela / objetos criados por foto |
| Importar | `4` | Foto → objeto 3D, quadro, tapete, textura; planta baixa; abrir arquivo |
| Passear | botão | Primeira pessoa (W A S D + botão direito para olhar), sobe escadas |
| Renderizar | botão | Aba **Foto**: imagem em Rascunho, HD, Full HD ou 4K, com modo noturno; fica na mídia do projeto. Aba **Passeio**: a câmera percorre sozinha os cômodos do andar, ao vivo no editor (Espaço pausa, W A S D assume, Esc sai) |

## Recursos principais

- **Cômodos e paredes** por arraste (encaixe na grade e em 45°) **ou por medida exata** em centímetros (comprimento, largura × profundidade, altura e espessura).
- **Vários andares** (até 5). Escadas abrem o piso de cima automaticamente.
- **Paredes recortadas** automaticamente para ver o interior (inteiras / recortadas / baixas).
- **Portas, vãos livres e janelas** encaixam na parede; medidas em cm escolhidas antes de colocar (largura, altura, peitoril) e editáveis depois (incluindo a distância do início da parede). O vão livre pode ir até o teto.
- **Telhados** de 4 águas, 2 águas, 1 água e laje, com telhado automático.
- **Pintura por lado da parede**, Shift pinta o cômodo inteiro, Alt copia a cor (conta-gotas), HEX digitável.
- **Catálogo** com categorias Jantar (mesas de 4, 6 e 8 lugares, cadeiras, banco, buffet) e Elétrica (tomadas e interruptores no padrão brasileiro, ventiladores de coluna, mesa e teto, com hélice girando), cortinas blackout, voil, dupla e persiana rolô (abrem e fecham) e rede de deitar que se estica sozinha entre duas paredes.
- **Visual inspirado no Planner 5D:** reflexos e sombras suaves, botões *Acender luzes da casa* e *Visual realista* (sombras de contato), pisos em espinha de peixe, azulejo português, mármore calacatta, tecidos (linho, veludo, bouclê, couro, palhinha); cozinha planejada (armários shaker, aéreo de vidro com LED, coifa, torre quente, geladeira duplex), spots, pendente anel, sofá de canto, cadeira de veludo, cama estofada e mais.
- **Móveis** com até 3 cores e **material por parte** (madeira, mármore, tecido…), medidas reais em cm (largura, profundidade, altura), altura do chão e rotação em graus.
- **Foto → objeto:** o Claude **analisa a foto** e lista o que há nela (porta, móvel, piso) com medidas em cm; você escolhe o item e ele recorta a imagem e já abre no modo certo. Remoção de fundo automática (ou com IA), recorte 3D extrudado, volume (relevo), bloco, quadro, tapete, textura, móvel do catálogo com o tecido da foto, ou modelo 3D gerado pelo Claude (até ~140 peças, com grades e venezianas).
- **Portas e janelas sob medida a partir de uma foto:** viram tipos novos em *Minhas portas / Minhas janelas* e abrem o vão na parede como as de fábrica.
- **Planta baixa:** imagem como decalque sob a grade, ou construção automática da casa pela IA.
- **Câmera fácil de girar:** controle na tela (bússola arrastável, girar 45°, inclinar, zoom, centralizar), Q / E, Shift + setas, Espaço + arrastar e deslize lateral no touchpad, além do botão direito.
- **Planta 2D** com cotas, **ciclo dia/noite**, **exportar PNG e GLB** (Blender/SketchUp), **salvar/abrir `.casa.json`**.
- **Desfazer/refazer** ilimitado na sessão e **salvamento automático**.

## Decisões de produto

- **Um arquivo só, offline.** O usuário dá dois cliques e usa. Sem instalação, sem servidor.
- **Português em tudo** (interface, mensagens, documentação).
- **IA opcional.** Tudo funciona sem chave; a chave da API do Claude só é pedida para "Modelar com IA" e "Planta com IA", fica no navegador e vai apenas para a API da Anthropic.
- **Medidas reais.** O usuário pode desenhar livremente (estilo jogo) ou digitar medidas em cm (estilo arquitetura).
- **Versão online.** Uma cópia publicada como página privada no claude.ai; lá downloads e IA são bloqueados pelo ambiente, então o app avisa e indica o arquivo local.
