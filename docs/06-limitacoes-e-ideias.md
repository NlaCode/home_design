# 06 · Limitações e ideias

## Limitações atuais

- **Altura de andar fixa:** 3,00 m de piso a piso. Paredes podem ser mais baixas (até 3,00 m), mas não mais altas; pé-direito duplo exige dois andares.
- **Preenchimento de cômodo (Shift) usa a grade de 1 m.** Paredes fora da grade (ex.: em 3,45 m) não bloqueiam o preenchimento, então o Shift pode pintar além do cômodo. Clique simples pinta só o pedaço sob o cursor.
- **Paredes só retas.** Não há paredes curvas nem arcos em planta.
- **Telhados retangulares.** Casas em L precisam de dois telhados.
- **Andares sem apoio** são permitidos (não há verificação estrutural).
- **Recursos de IA** precisam de chave própria da API do Claude e não funcionam na versão online.
- **Downloads** (salvar, PNG, GLB) não funcionam na versão online.
- **Objetos do catálogo** são estilizados (primitivas), não modelos realistas.

## Ideias para evoluir

- Escada com medidas exatas e cálculo de degraus (espelho e piso pela fórmula de Blondel).
- Cotas também no modo 3D e régua para medir distâncias entre dois pontos.
- Paredes curvas e telhados por contorno (polígono).
- Importar modelos `.glb` de móveis reais.
- Lista de materiais: área de piso por tipo, área de parede pintada, quantidade de tinta e de piso (m²).
- Orçamento simples por m² e por móvel.
- Compartilhar o projeto com outras pessoas pela página online (com estado salvo no servidor).
