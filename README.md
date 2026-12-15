# VATBRZ Operações — Retrospectiva Studio

Importa relatórios PDF da atividade da VATSIM Brasil e preenche cards editáveis para Instagram (1080×1920) e Discord (1920×1080). A leitura acontece no navegador, com PDF.js e OCR Tesseract para páginas que são imagens.

## Rodar localmente

Use Node.js 22.13 ou superior e pnpm 9.

```bash
pnpm install
pnpm dev
```

Abra `http://localhost:5173`. Não há backend, banco de dados ou chave de API. Os arquivos de OCR são preparados automaticamente antes do desenvolvimento e do build; não são baixados de CDN durante a importação.

## Importação e publicação

1. Em **Importar PDFs**, selecione até sete relatórios do mesmo período: Visão geral, Tráfego, Controle ATC, Cobertura ATC, Equipe de controladores, Tendências e eventos e Qualidade dos dados. Limites: 50 MB e 40 páginas por arquivo.
2. Confira os indicadores e abra as tabelas de aeroportos, posições e rotas. Os links mostram a página do PDF de origem. Corrija valores ou remova linhas ilegíveis.
3. Confira as datas. A Visão geral fornece o período automaticamente; os demais relatórios podem exigir informação manual.
4. Escolha **Manter os 15 temas originais** ou **15 temas dos relatórios**. A primeira opção deixa pendentes os temas sem dados suficientes. A segunda aproveita cobertura ATC, pilotos, equipe, dias de pico e qualidade.
5. Marque a conferência e clique em **Aplicar aos 15 cards**. Isso recria a edição; exporte um backup antes se quiser preservar alterações anteriores.
6. No Estúdio, ajuste textos e gráficos e escolha o formato. Exporte PNG individual ou ZIP dos cards prontos. Cards pendentes não são exportados; após preenchê-los manualmente, libere sua exportação no editor.

**Salvar** guarda a edição neste navegador. **Backup JSON** permite transferir a edição entre computadores; **Restaurar backup** aceita arquivos desta versão. Os PDFs originais ficam disponíveis apenas durante a sessão de importação, sem serem enviados a um servidor. Dados antigos de versões anteriores não são importados automaticamente nem apagados.

## Limites da leitura

OCR pode confundir dígitos, mesmo com confiança alta. A conferência dos valores é obrigatória. Indicadores não reconhecidos são informados na tela e não viram zero. Gráficos sem rótulos numéricos e colunas cortadas não são usados para estimar quantidades.

- O comparativo anual termina no último mês completo e usa filtros diferentes da Visão geral; seus totais permanecem separados.
- “Dias de evento” no relatório são picos acima de 1,5× a mediana dos 28 dias anteriores, não eventos oficiais da divisão.
- As tabelas exportadas mostram apenas parte dos registros. O sistema não calcula totais de aeródromos somando listas incompletas de posições.
- Relatórios de anos diferentes são bloqueados. Quando um PDF não declara seu período, cabe à pessoa que importa confirmar o recorte.
- Conteúdo dos PDFs é tratado como dados. O leitor reconhece títulos, indicadores e tabelas; não executa instruções presentes nos documentos.

## Desenvolvimento

| Comando | Uso |
| --- | --- |
| `pnpm dev` | Prepara OCR e inicia o Vite |
| `pnpm typecheck` | Valida TypeScript e componentes Vue |
| `pnpm test` | Testa parsing, cancelamento, geração de cards e backups |
| `pnpm build` | Prepara OCR e gera o site estático em `dist/` |
| `pnpm preview` | Serve o build localmente |

O workflow `.github/workflows/deploy.yml` executa as verificações e publica no GitHub Pages. `VITE_BASE_PATH` configura o subdiretório do site. Os recursos de OCR são gerados em `public/ocr/` e incluídos no build, mas não versionados.

Arquivos principais:

- `src/lib/pdfImport.ts`: leitura do PDF, OCR, progresso e cancelamento.
- `src/lib/reportParser.ts`: identificação dos sete modelos e extração de indicadores/células.
- `src/lib/reportSlides.ts`: composição dos cards e validação do lote.
- `src/components/PdfImportView.vue`: upload e conferência dos dados.
- `src/lib/editionStorage.ts`: salvamento e validação dos backups.
- `src/lib/storyRenderer.ts`: renderização e exportação das imagens.

O parser segue os modelos fornecidos. Alterações nos títulos ou na estrutura dos relatórios podem exigir atualizar as regras e seus testes.
