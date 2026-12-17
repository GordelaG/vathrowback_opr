# VATBRZ Operações — Estúdio de Infográficos

Aplicação estática em Vue 3 + TypeScript + **Flux UI (`@flux-ui/components`)** no padrão visual da **VATSIM Brasil (`vatbrz_web`)** para editar manualmente e exportar os **13 infográficos minimalistas da Retrospectiva** (Capa + 11 cards de Operações/Treinamento + Encerramento) em dois formatos prontos para publicação:

- **Instagram Stories:** `1080×1920` (9:16)
- **Discord:** `1600×900` (16:9 widescreen em duas colunas)

## Como funciona

- **100% manual e instantâneo no navegador:** sem leitura de PDF, sem OCR e sem dependências de backend ou APIs externas.
- **Edição em tempo real:** ajuste ano, período, fonte e todos os dados estruturados de cada um dos 13 infográficos (capa diária, rankings, rotas, proporções, mapa de calor semanal ATC, matriz de novos controladores, recordes, Departamento de Treinamento e encerramento) com pré-visualização imediata em **Instagram** (dentro da zona segura de `250px`) e **Discord**.
- **Identidade VATBRZ fiel:** fundo limpo com gradiente `#050A2D` → `#0054DB`, arcos de radar minimalistas sem grade de fundo ou caixas retangulares, tipografia **Ubuntu Sans** e **Ubuntu Sans Mono**, destaques em `#FEDF00`, logo oficial `vatbrz` com estrelas verdes (`#0DDB6E`) e barra inferior verde → amarelo (`#10C658` → `#EAC315`).
- **Exportação organizada:** baixe PNG individual numerado (`01-capa-retrospectiva-2026.png` até `13-encerramento-agradecimento.png`), ZIP por formato ou ZIP completo com as pastas `infografico/` e `infografico_discord/`, além de links diretos por infográfico, backup/restauração em JSON e salvamento local no navegador.

## Scripts

```bash
pnpm install
pnpm dev         # servidor local em http://localhost:5173
pnpm typecheck   # verificação TypeScript (vue-tsc)
pnpm test        # testes unitários
pnpm build       # build estático pronto para GitHub Pages
```
