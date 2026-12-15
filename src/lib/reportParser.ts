import type { ImportedReport, MetricId, PdfPageText, PdfWord, ReadRegion, ReportKind, ReportMetric, SourceReference } from '../../shared/reports';

export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

export function parseReportNumber(text: string, unit: ReportMetric['unit']): number | null {
  let clean = text.trim().replace(/[\s%\[\]|]/g, '').replace(/−/g, '-');
  if (!/^[+-]?\d[\d.,]*$/.test(clean)) return null;
  if (clean.includes(',') && clean.includes('.')) {
    const decimal = clean.lastIndexOf(',') > clean.lastIndexOf('.') ? ',' : '.';
    clean = clean.replace(decimal === ',' ? /\./g : /,/g, '').replace(',', '.');
  } else if (unit !== 'percent' && /^[+-]?\d{1,3}([.,]\d{3})+$/.test(clean)) {
    clean = clean.replace(/[.,]/g, '');
  } else clean = clean.replace(',', '.');
  const value = Number(clean);
  if (!Number.isFinite(value) || (unit !== 'percent' && value < 0) || (unit === 'count' && !Number.isInteger(value))) return null;
  return value;
}

export function pageRows(page: PdfPageText): PdfWord[][] {
  const rows: PdfWord[][] = [];
  for (const word of [...page.words].filter(w => w.text.trim()).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
    const center = (word.y0 + word.y1) / 2;
    const row = rows.find(r => Math.abs((r[0].y0 + r[0].y1) / 2 - center) < Math.min(word.y1 - word.y0, r[0].y1 - r[0].y0) * 0.65);
    if (row) row.push(word); else rows.push([word]);
  }
  return rows.map(r => r.sort((a, b) => a.x0 - b.x0)).sort((a, b) => a[0].y0 - b[0].y0);
}

interface MetricSpec { id: MetricId; label: string; pattern: RegExp; unit: ReportMetric['unit']; change?: MetricId; }
const spec = (id: MetricId, label: string, pattern: RegExp, unit: ReportMetric['unit'] = 'count', change?: MetricId): MetricSpec => ({ id, label, pattern, unit, change });
export const METRIC_SPECS: Record<ReportKind, MetricSpec[]> = {
  overview: [
    spec('atcHours', 'Horas de ATC', /HORAS DE ATC/, 'hours'), spec('atcSessions', 'Sessões de ATC', /SESSOES/),
    spec('controllers', 'Controladores', /CONTROLADORES/), spec('activePositions', 'Posições ativas', /POSICOES ATIVAS/),
    spec('movements', 'Movimentos em aeródromos BR', /MOVIMENTOS EM AERODROMOS BR/), spec('flights', 'Voos de/para o Brasil', /VOOS DE\s*\/\s*PARA O BRASIL/),
    spec('domesticFlights', 'Voos domésticos', /VOOS DOMESTICOS/), spec('pilots', 'Pilotos', /PILOTOS/),
  ],
  coverage: [
    spec('coveragePct', 'Movimentos com ATC', /MOVIMENTOS COM ATC/, 'percent'), spec('localCoveragePct', 'Com controle local', /COM CONTROLE LOCAL/, 'percent'),
    spec('terminalCoveragePct', 'Só terminal', /SO TERMINAL/, 'percent'), spec('centerCoveragePct', 'Só centro', /SO CENTRO/, 'percent'),
    spec('uncoveredMovements', 'Movimentos sem ATC', /MOVIMENTOS SEM ATC/),
  ],
  trends: [
    spec('annualAtcHours', 'ATC no comparativo anual', /HORAS DE ATC NO ANO/, 'hours', 'atcChangePct'),
    spec('annualFlights', 'Voos no comparativo anual', /VOOS DE\s*\/\s*PARA O BRASIL NO ANO/, 'count', 'flightChangePct'),
    spec('monthlyControllers', 'Controladores por mês (média)', /CONTROLADORES POR MES \(MEDIA\)/, 'count', 'controllerChangePct'),
    spec('monthlyPilots', 'Pilotos por mês (média)', /PILOTOS POR MES \(MEDIA\)/, 'count', 'pilotChangePct'),
  ],
  team: [
    spec('top10WorkloadPct', 'Horas feitas pelos 10% mais ativos', /HORAS FEITAS PELOS 10% QUE MAIS CONTROLAM/, 'percent'),
    spec('top20WorkloadPct', 'Horas feitas pelos 20% mais ativos', /HORAS FEITAS PELOS 20% QUE MAIS CONTROLAM/, 'percent'),
    spec('halfHoursTeamPct', 'Equipe que faz metade das horas', /PARCELA DA EQUIPE QUE FAZ METADE DAS HORAS/, 'percent'),
    spec('newControllers', 'Novos controladores', /CONTROLADORES NOVOS EM 20\d{2}/), spec('formerPilots', 'Voaram antes de controlar', /VOARAM ANTES DE CONTROLAR/),
    spec('formerPilotsPct', 'Parcela que veio da pilotagem', /PARCELA QUE VEIO DA PILOTAGEM/, 'percent'), spec('veterans', 'Veteranos do ano anterior', /VETERANOS DE 20\d{2}/),
  ],
  quality: [
    spec('qualitySessions', 'Sessões na base de qualidade', /SESSOES DE ATC/), spec('shortSessionsPct', 'Sessões curtas', /CURTAS/, 'percent'),
    spec('suspectSessionsPct', 'Sessões suspeitas', /SUSPEITAS/, 'percent'), spec('variantCallsignsPct', 'Callsigns variantes', /CALLSIGNS VARIANTES/, 'percent'),
    spec('unmappedCallsigns', 'Callsigns BR sem posição', /CALLSIGNS BR SEM POSICAO/),
  ],
  traffic: [
    spec('oneTimePilotsPct', 'Pilotos que voaram uma vez', /VOARAM UMA VEZ SO/, 'percent'),
    spec('regularPilotsPct', 'Pilotos regulares', /REGULARES \(6\+ MESES ATIVOS\)/, 'percent'),
    spec('regularPilotFlightsPct', 'Voos feitos pelos regulares', /VOOS FEITOS PELOS REGULARES/, 'percent'),
  ],
  atc: [],
};

interface Anchor { spec: MetricSpec; words: PdfWord[]; row: PdfWord[]; }
function metricAnchors(kind: ReportKind, page: PdfPageText): Anchor[] {
  const anchors: Anchor[] = [];
  for (const row of pageRows(page)) {
    // The dashboard's KPI labels are uppercase. Exclude prose, chart titles and table headings.
    const raw = row.map(w => w.text).join(' ');
    const letters = raw.replace(/[^\p{L}]/gu, '');
    const uppercase = [...letters].filter(c => c === c.toUpperCase()).length;
    if (!letters.length || uppercase / letters.length < 0.8 || row[0].y0 > page.height * 0.78) continue;
    const normalized = normalizeText(raw);
    for (const item of METRIC_SPECS[kind]) {
      const match = item.pattern.exec(normalized);
      if (!match) continue;
      let offset = 0;
      const words = row.filter(w => {
        const start = offset;
        offset += normalizeText(w.text).length + 1;
        return start < match.index + match[0].length && offset - 1 > match.index;
      });
      if (words.length && !anchors.some(a => a.spec.id === item.id)) anchors.push({ spec: item, words, row });
    }
  }
  return anchors;
}

interface TableCell { key: string; label: string; unit: ReportMetric['unit']; row: PdfWord[]; x: number; right: number; type: 'airport' | 'position' | 'route' | 'event'; code: string; }
function tableCells(kind: ReportKind, page: PdfPageText): TableCell[] {
  const rows = pageRows(page);
  const cells: TableCell[] = [];
  let header: { type: TableCell['type']; x: number; right: number; y: number; } | undefined;
  for (const row of rows) {
    const text = normalizeText(row.map(w => w.text).join(' '));
    const headerWord = (token: string) => row.find(w => normalizeText(w.text) === token);
    if (kind === 'coverage' && /^ICAO\b/.test(text) && headerWord('MOVIMENTOS')) {
      const col = headerWord('MOVIMENTOS')!;
      header = { type: 'airport', x: col.x0, right: row.find(w => w.x0 > col.x1)?.x0 ?? col.x1 + 8, y: col.y1 };
      continue;
    }
    if (kind === 'atc' && /^POSICAO\b/.test(text) && headerWord('HORAS') && headerWord('SESSOES')) {
      header = { type: 'position', x: headerWord('HORAS')!.x0 - page.width * 0.02, right: headerWord('SESSOES')!.x0, y: row[0].y1 };
      continue;
    }
    if (kind === 'traffic' && /^ROTA\b/.test(text) && headerWord('VOOS')) {
      const col = headerWord('VOOS')!;
      header = { type: 'route', x: col.x0 - page.width * 0.015, right: page.width * 0.805, y: col.y1 };
      continue;
    }
    if (!header || row[0].y0 <= header.y) continue;
    if (/\d+ OF \d+ RECORDS/.test(text)) { header = undefined; continue; }
    const position = /^(S[BDIJNSW][A-Z0-9]{2})[_ ](DEL|GND|TWR|APP|DEP|CTR|FSS)\b/.exec(text);
    const airport = /^(S[BDIJNSW][A-Z0-9]{2})\b/.exec(text);
    const route = /^([A-Z]{4})\s*[—–→>\-]+\s*([A-Z]{4})\b/.exec(text);
    const code = header.type === 'position' && position ? `${position[1]}_${position[2]}`
      : header.type === 'airport' && airport ? airport[1]
        : header.type === 'route' && route ? `${route[1]}>${route[2]}` : null;
    if (!code) continue;
    cells.push({ key: `${header.type}:${code}`, label: code, unit: header.type === 'position' ? 'hours' : 'count', row, x: header.x, right: header.right, type: header.type, code });
  }
  // Events are peak-traffic DAYS, not the division's official event calendar.
  if (kind === 'trends') {
    for (const row of rows) {
      const text = normalizeText(row.map(w => w.text).join(' '));
      const event = text.startsWith('DIAS DE EVENTO');
      const normal = text.startsWith('DIAS NORMAIS');
      if (!event && !normal) continue;
      const values = row.filter(w => /^\d[\d.,]*$/.test(w.text));
      const keys: MetricId[] = event ? ['eventDays', 'eventDailyMovements', 'eventDailyAtcHours'] : ['normalDays', 'normalDailyMovements'];
      keys.forEach((key, i) => {
        const w = values[i];
        if (w) cells.push({ key: `metric:${key}`, label: key, unit: key === 'eventDailyAtcHours' ? 'hours' : 'count', row: [w], x: w.x0 - 3, right: w.x1 + 5, type: 'event', code: key });
      });
    }
  }
  return cells;
}

export function planReadRegions(kind: ReportKind, page: PdfPageText): ReadRegion[] {
  const anchors = metricAnchors(kind, page);
  const regions: ReadRegion[] = [];
  for (const anchor of anchors) {
    const x = anchor.words[0].x0;
    const bottom = Math.max(...anchor.words.map(w => w.y1));
    const next = anchors.filter(a => a !== anchor && Math.abs(a.words[0].y0 - anchor.words[0].y0) < page.height * 0.012 && a.words[0].x0 > x).sort((a, b) => a.words[0].x0 - b.words[0].x0)[0];
    const width = Math.min(next ? next.words[0].x0 - x - 8 : page.width * 0.42, Math.max(page.width * 0.15, anchor.words.at(-1)!.x1 - x + 30));
    regions.push({ key: `metric:${anchor.spec.id}`, x: Math.max(0, x - 3), y: bottom + 2, width, height: page.height * 0.039 });
    if (anchor.spec.change) regions.push({ key: `metric:${anchor.spec.change}`, x: Math.max(0, x - 3), y: bottom + page.height * 0.039, width, height: page.height * 0.022 });
  }
  for (const cell of tableCells(kind, page)) {
    const y0 = Math.min(...cell.row.map(w => w.y0));
    const y1 = Math.max(...cell.row.map(w => w.y1));
    regions.push({ key: cell.key, x: cell.x - 3, y: y0 - 3, width: cell.right - cell.x - 1, height: y1 - y0 + 6 });
  }
  return regions.filter(r => r.width > 0 && r.height > 0 && r.x >= 0 && r.y >= 0);
}

export function identifyReport(pages: PdfPageText[]): ReportKind | null {
  const first = normalizeText(pages[0]?.text ?? '');
  if (/QUALIDADE DOS DADOS/.test(first)) return 'quality';
  if (/EQUIPE\s*\(CONTROLADORES\)/.test(first)) return 'team';
  if (/TENDENCIAS E EVENTOS/.test(first)) return 'trends';
  if (/COBERTURA\s*\(ATC/.test(first)) return 'coverage';
  if (/CONTROLE\s*\(ATC\)/.test(first)) return 'atc';
  if (/VATSIM BRASIL.*ATIVIDADE/.test(first) && /MOVIMENTOS EM AERODROMOS/.test(first)) return 'overview';
  if (/TRAFEGO/.test(first) && /AERODROMOS/.test(first) && /ROTAS/.test(first)) return 'traffic';
  return null;
}

function valueInRegion(page: PdfPageText, region: ReadRegion, unit: ReportMetric['unit']): { value: number; confidence: number } | null {
  const reading = page.readings?.[region.key];
  const words = page.words.filter(w => (w.x0 + w.x1) / 2 >= region.x && (w.x0 + w.x1) / 2 <= region.x + region.width && (w.y0 + w.y1) / 2 >= region.y && (w.y0 + w.y1) / 2 <= region.y + region.height);
  let raw = reading?.text ?? words.map(w => w.text).join(' ');
  if (region.key.includes('ChangePct') && !/[+-]\s*\d[\d.,]*\s*%/.test(raw)) raw = words.map(w => w.text).join(' ');
  // A percentage delta must have a visible sign; never guess direction from OCR's triangle.
  const token = region.key.includes('ChangePct') ? /[+-]\s*\d[\d.,]*\s*%/.exec(raw)?.[0]
    : /^\s*[\[|]?\s*([+-]?\d[\d.,]*\s*%?)\s*[\]|]?\s*$/.exec(raw)?.[1];
  if (!token) return null;
  const value = parseReportNumber(token, unit);
  if (value === null || (unit === 'percent' && !region.key.includes('ChangePct') && (value < 0 || value > 100))) return null;
  let confidence = reading?.confidence ?? (words.length ? Math.min(...words.map(w => w.confidence)) : 0);
  const original = parseReportNumber(words.map(w => w.text).join(' '), unit);
  if (reading && original !== null && original !== value) confidence = 0;
  return { value, confidence };
}

const EVENT_LABELS: Partial<Record<MetricId, string>> = {
  eventDays: 'Dias de pico (eventos)', eventDailyMovements: 'Movimentos por dia de pico', eventDailyAtcHours: 'Horas ATC por dia de pico',
  normalDays: 'Dias normais', normalDailyMovements: 'Movimentos por dia normal',
};

export function parseReport(fileName: string, pages: PdfPageText[], id = crypto.randomUUID()): ImportedReport {
  const kind = identifyReport(pages);
  if (!kind) throw new Error(`${fileName}: relatório não reconhecido. Use um dos sete modelos da VATSIM Brasil.`);
  const report: ImportedReport = { id, fileName, kind, pages: pages.length, method: pages.every(p => p.method === 'text') ? 'text' : pages.every(p => p.method === 'ocr') ? 'ocr' : 'mixed', metrics: [], airports: [], positions: [], routes: [], warnings: [] };
  const text = normalizeText(pages.map(p => p.text).join(' '));
  const range = /DADOS DE (\d{2})\/(\d{2})\/(20\d{2}) A (\d{2})\/(\d{2})\/(20\d{2})/.exec(text);
  if (range) { report.startDate = `${range[3]}-${range[2]}-${range[1]}`; report.endDate = `${range[6]}-${range[5]}-${range[4]}`; report.year = Number(range[6]); }
  const comparison = /\b(20\d{2})\s*[X×]\s*(20\d{2})\b/.exec(text);
  if (comparison) { report.year = Number(comparison[1]); report.previousYear = Number(comparison[2]); }
  if (kind === 'team') { const year = /CONTROLADORES NOVOS EM (20\d{2})/.exec(text); if (year) report.year = Number(year[1]); }
  for (const page of pages) {
    const source = (label: string, confidence: number): SourceReference => ({ reportId: id, fileName, page: page.page, label, method: page.method, confidence });
    const regions = planReadRegions(kind, page);
    for (const anchor of metricAnchors(kind, page)) {
      const items = [{ id: anchor.spec.id, label: anchor.spec.label, unit: anchor.spec.unit }, ...(anchor.spec.change ? [{ id: anchor.spec.change, label: `Variação: ${anchor.spec.label}`, unit: 'percent' as const }] : [])];
      for (const item of items) {
        const region = regions.find(r => r.key === `metric:${item.id}`);
        const parsed = region && valueInRegion(page, region, item.unit);
        if (parsed && !report.metrics.some(m => m.id === item.id)) report.metrics.push({ ...item, value: parsed.value, source: source(item.label, parsed.confidence) });
      }
    }
    for (const cell of tableCells(kind, page)) {
      const region = regions.find(r => r.key === cell.key);
      const parsed = region && valueInRegion(page, region, cell.unit);
      if (!parsed) continue;
      const ref = source(cell.label, parsed.confidence);
      if (cell.type === 'position') report.positions.push({ callsign: cell.code, hours: parsed.value, source: ref });
      if (cell.type === 'route') { const [origin, destination] = cell.code.split('>'); report.routes.push({ origin, destination, flights: parsed.value, source: ref }); }
      if (cell.type === 'airport') {
        const before = cell.row.filter(w => w.x0 < cell.x - 5).map(w => w.text);
        const uf = before.at(-1) ?? '';
        report.airports.push({ icao: cell.code, name: before.slice(1, -1).join(' '), uf: /^[A-Z]{2}$/.test(uf) ? uf : '', movements: parsed.value, source: ref });
      }
      if (cell.type === 'event') { const metricId = cell.code as MetricId; report.metrics.push({ id: metricId, label: EVENT_LABELS[metricId] ?? metricId, value: parsed.value, unit: cell.unit, source: ref }); }
    }
  }
  if (kind === 'trends') report.warnings.push('O comparativo anual termina no último mês completo e usa filtros próprios. Dias de evento são picos acima de 1,5× a mediana de 28 dias, não eventos oficiais.');
  if (kind === 'traffic') report.warnings.push('A tabela de aeródromos e a de pares podem estar cortadas. Use Cobertura ATC para obter movimentos por aeroporto. Barras sem valores não são convertidas em números.');
  if (kind === 'atc' || kind === 'coverage') report.warnings.push('As tabelas contêm apenas as linhas visíveis no PDF. Totais de um aeródromo não são calculados somando uma lista incompleta de posições.');
  if (kind === 'quality') report.warnings.push('A base de qualidade inclui sessões curtas e suspeitas; seu total não substitui as sessões da Visão geral.');
  if (!report.startDate) report.warnings.push('Este relatório não declara o período completo. Confira se pertence ao mesmo recorte da Visão geral.');
  const missingMetrics = METRIC_SPECS[kind].filter(s => !report.metrics.some(m => m.id === s.id));
  if (missingMetrics.length) report.warnings.push(`Indicadores não lidos: ${missingMetrics.map(s => s.label).join(', ')}. Consulte o PDF; esses dados não serão preenchidos automaticamente.`);
  if ([...report.metrics, ...report.positions, ...report.airports, ...report.routes].some(m => m.source.confidence < 80)) report.warnings.push('Há valores com baixa confiança ou divergência entre leituras. Confira-os no PDF antes de aplicar.');
  return report;
}
