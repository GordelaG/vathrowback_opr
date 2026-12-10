# VATBRZ Operações — Retrospectiva Studio

Sistema oficial do Departamento de Operações da **VATSIM Brasil (`vatbrz`)** para coletar estatísticas direto da **API do StatSim** e gerar determinísticamente as **15 artes da Retrospectiva** nos formatos **Instagram Stories (`1080×1920`, 9:16)** e **Discord (`1920×1080`, 16:9)**.

Construído seguindo integralmente o **VATBRZ Design System** (padrão visual do portal `vatbrz_web`), com tipografia **Ubuntu Sans** / **Ubuntu Sans Mono**, destaque oficial de Operações em **amarelo `#FEDF00`**, componentes **Flux UI (`@flux-ui/components`)** e deploy automático pronto para **GitHub Pages**.

## Destaques

- **Identidade visual padronizada (`vatbrz_web`)**:
  - Paleta oficial (`--vat-navy` `#050a2d`, `--vat-blue-electric` `#010edb`, `--vat-yellow` `#fedf00`, rampa `--navy-50..950`) com suporte a **tema claro e escuro**.
  - Tipografia **Ubuntu Sans** nas 15 artes (Instagram e Discord) e em toda a interface, mais **Ubuntu Sans Mono** em códigos ICAO, números tabulares e logs.
- **Dois formatos na pré-visualização e exportação**:
  - **Instagram (`1080×1920`)**: fundo reutilizável `public/assets/story-background.png` + texto tipográfico exato + zona segura Stories e simulação opcional de enquete.
  - **Discord (`1920×1080`)**: fundo reutilizável `public/assets/discord-background.png` + layouts adaptados em 16:9 (centralizado, split 2 colunas no Slide 01 e split com foto diagonal no Slide 09) + simulação opcional de post em canal do Discord.
- **Integração StatSim + Modo Híbrido GitHub Pages**:
  - **Local (`pnpm dev`)**: API Node.js + SQLite nativo (`node:sqlite`) com sync dia a dia de `/Flights/Dates` e `/Atcsessions/Dates` usando `X-API-Key`.
  - **GitHub Pages (estático)**: detecta automaticamente ausência de backend local, funciona 100% no navegador com salvamento em `localStorage`, carrega `public/data/retrospectiva.json` e permite **Exportar/Importar JSON** ou apontar para um backend local/remoto.

## Como rodar localmente

```bash
pnpm install
pnpm dev
```

- **Interface (Estúdio)**: `http://localhost:5173`
- **API Local StatSim**: `http://127.0.0.1:3470`

## Publicação no GitHub Pages

O repositório já inclui [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) e `public/.nojekyll`.

1. Crie o repositório no GitHub e envie os arquivos na branch `main` ou `master`:
   ```bash
   git init
   git add .
   git commit -m "feat: VATBRZ Retrospectiva Studio"
   git branch -M main
   git remote add origin https://github.com/<seu-usuario>/<seu-repo>.git
   git push -u origin main
   ```
2. No GitHub, abra **Settings → Pages** e em **Build and deployment → Source** selecione **GitHub Actions**.
3. O workflow configura automaticamente `VITE_BASE_PATH=/<seu-repo>/`, valida TypeScript (`pnpm typecheck`), gera o bundle (`pnpm build`) e publica em `https://<seu-usuario>.github.io/<seu-repo>/`.

### Publicando novos dados do StatSim no GitHub Pages

Após sincronizar o StatSim localmente e clicar em **Recalcular 15 Artes**:

```bash
pnpm export:pages-data
git add public/data/retrospectiva.json
git commit -m "chore: atualizar dados da Retrospectiva"
git push
```

## Comandos

| Comando | O que faz |
| --- | --- |
| `pnpm dev` | Inicia API StatSim local (`3470`) + Frontend Vite (`5173`) |
| `pnpm typecheck` | Valida TypeScript do frontend (`vue-tsc`) e backend (`tsc`) |
| `pnpm build` | Gera build estático em `dist/` (suporta `VITE_BASE_PATH`) |
| `pnpm export:pages-data` | Exporta edição do SQLite local para `public/data/retrospectiva.json` |
| `pnpm preview` | Pré-visualiza o build de produção `dist/` |
