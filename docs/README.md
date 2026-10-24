# Documentação do CasaSim

O CasaSim é um programa de arquitetura e decoração no estilo do modo construção do The Sims 4. Ele roda no navegador, em um único arquivo HTML, e permite montar uma casa de vários andares, mobiliar, pintar e criar objetos 3D a partir de fotos.

Esta pasta explica o que o projeto é e como foi construído, para que qualquer pessoa (ou uma IA em uma nova conversa) entenda o código rapidamente.

| Documento | Para que serve |
|---|---|
| [01 · Visão geral](01-visao-geral.md) | O que o programa faz, para quem e as principais decisões de produto |
| [02 · Arquitetura](02-arquitetura.md) | Pastas, módulos, fluxo de dados e como a cena 3D é montada |
| [03 · Modelo de dados](03-modelo-de-dados.md) | Formato do projeto salvo (paredes, pisos, objetos, telhados), unidades e medidas |
| [04 · Como foi feito](04-como-foi-feito.md) | Pesquisa, tecnologias escolhidas, etapas de construção e bugs corrigidos |
| [05 · Guia de desenvolvimento](05-guia-de-desenvolvimento.md) | Como compilar, testar, publicar e estender (novo móvel, textura, ferramenta) |
| [06 · Limitações e ideias](06-limitacoes-e-ideias.md) | O que ainda não faz e caminhos para evoluir |

O guia do usuário final (como usar o programa) está em [LEIA-ME.md](../LEIA-ME.md).

## Resumo em 30 segundos

- **Abrir:** dois cliques em `CasaSim.html`. Funciona offline.
- **Código:** `src/` (JavaScript puro + three.js). `node build.mjs` empacota tudo em `CasaSim.html` e `online/CasaSim.html`.
- **Unidade:** metro. Cada andar mede 3,00 m de piso a piso. Grade de 1 m (ou 50 cm com "grade fina").
- **Estado:** um objeto JSON (`S.data`) com histórico para desfazer/refazer, salvo automaticamente no IndexedDB do navegador.
- **Cena 3D:** reconstruída a partir do JSON pela função `sync()`, que só refaz o que mudou.
