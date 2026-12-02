# CasaSim — notas para o assistente

Construtor de casas 3D (three.js) com interface no padrão do Planner 5D (topo com 2D/3D, trilho + gaveta de catálogo, inspetor Estilo/Tamanho, barra de ações sobre a seleção, Meus projetos, Renderizar), interface e documentação em **português**. Documentação completa em [docs/](docs/README.md).

## Comandos

- `npm run build` → gera `CasaSim.html` (offline, dois cliques) e `online/CasaSim.html` (versão publicada).
- `npm start` → servidor em http://localhost:5173 (no app: `.claude/launch.json`, nome `casasim`).
- Depuração no navegador: `window.CasaSim` (`S`, `W`, `T`, `edit`, `sync`, `setTool`, `bus`, `world`).

## Regras

- Código em `src/`; nunca editar `CasaSim.html` à mão (é gerado).
- Toda mudança de dados via `edit((d) => ...)` de `state.js`.
- Dados em metros; interface em cm (`measure()` / `cmField()` em `ui.js`). Altura de parede guardada = visível + 0,12 (`wallVisibleH` / `heightToWallH`).
- Pisos: usar `src/floors.js` (ladrilhos parciais).
- Cores: `colorRow()` / `matPicker()` já incluem HEX e cores recentes.
- Interface: ícones via `icon()` de `src/icons.js` (Lucide), nunca emoji em controles; usar os tokens de `style.css` (`--ctl`, `--r-sm`, `--r-md`); botão só com ícone leva `aria-label`. Detalhes em docs/05.
- Git: https://github.com/NlaCode/home_design.git (branch `main`); commit e push a cada rodada.
- Depois de mudar o app: compilar, testar no navegador embutido, republicar `online/CasaSim.html` no Artifact https://claude.ai/artifact/EHCqXFG5Y9VJNTXmymyUDt e atualizar `docs/` se o comportamento mudou.
