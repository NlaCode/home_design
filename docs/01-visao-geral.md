# 01 · Visão geral

## O que é

Um construtor de casas 3D, em português, inspirado no modo construção do The Sims 4 e em programas de arquitetura (SketchUp, Sweet Home 3D). A meta é ser fácil como um jogo e preciso como um programa de projeto.

Pedido original: montar um imóvel como no The Sims, enviar fotos para virarem objetos no jogo, mudar cores de paredes e móveis, criar móveis a partir de imagens e construir casas com mais de um andar.

## Modos

| Modo | Atalho | O que faz |
|---|---|---|
| 🔨 Construir | `1` | Ferramentas: Selecionar, Parede, Cômodo, Piso, Portas, Janelas, Escadas, Telhado, Marreta |
| 🛋️ Mobiliar | `2` | Catálogo com ~70 móveis em 9 categorias + "Meus objetos" (criados por foto) |
| 🎨 Pintar | `3` | 25 texturas procedurais + paleta + campo HEX + cores recentes |
| 📷 Criar com Foto | `4` | Foto → objeto 3D, quadro, tapete, textura ou móvel do catálogo |
| 🚶 Passear | botão | Primeira pessoa (W A S D + botão direito para olhar, igual ao Construir), sobe escadas |

## Recursos principais

- **Cômodos e paredes** por arraste (encaixe na grade e em 45°) **ou por medida exata** em centímetros (comprimento, largura × profundidade, altura e espessura).
- **Vários andares** (até 5). Escadas abrem o piso de cima automaticamente.
- **Paredes recortadas** automaticamente para ver o interior, como no Sims (alto / recortado / baixo).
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
