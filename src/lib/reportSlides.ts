import type { ImportedReport, MetricId, ReportImport, ReportMetric, SourceReference } from '../../shared/reports';
import type { PeriodConfig, RetrospectivaState, StorySlide } from '../../shared/types';
import { formatDecimalBR, formatFootnote, formatHoursBR, formatIntBR, formatPctBR } from '../../shared/format';

type CardSet = RetrospectivaState['cardSet'];
type Definition = [id: string, title: string, category: StorySlide['category']];
const ORIGINAL: Definition[] = [
  ['top-airports-growth','Top aeroportos em alta','movimentos'], ['top-international-pair','Par internacional #1','rotas'],
  ['most-controlled-aerodrome','Aeródromo mais controlado','atc'], ['top-tower-outside-se','Torre fora do Sudeste','atc'],
  ['fastest-growing-airport','Maior crescimento (%)','movimentos'], ['busiest-airport','Aeroporto mais movimentado','movimentos'],
  ['most-flown-route','Rota mais voada','rotas'], ['most-controlled-tma','Terminal mais controlada','atc'],
  ['top-aircraft-hub','Aeronave #1 no hub','frota'], ['most-controlled-center','Centro mais controlado','atc'],
  ['avg-movements-per-event','Média por evento','eventos'], ['total-atc-hours','Horas totais de ATC','atc'],
  ['total-aerodrome-movements','Total de movimentos','movimentos'], ['event-movements-growth','Crescimento em eventos','eventos'],
  ['fastest-growing-tower-se','Torre destaque Sudeste','atc'],
];
const REPORT_CARDS: Definition[] = [
  ['top-airports','Ranking de aeroportos','movimentos'], ['busiest-airport','Aeroporto mais movimentado','movimentos'],
  ['most-flown-route','Rota mais voada','rotas'], ['total-atc-hours','Horas totais de ATC','atc'],
  ['most-controlled-tma','Destaque de aproximação','atc'], ['most-controlled-center','Destaque de centro','atc'],
  ['top-tower','Torre mais controlada','atc'], ['total-aerodrome-movements','Total de movimentos','movimentos'],
  ['atc-coverage','Cobertura ATC','atc'], ['total-pilots','Pilotos na divisão','movimentos'],
  ['total-controllers','Controladores ativos','equipe'], ['new-controllers','Novos controladores','equipe'],
  ['event-peak-days','Tráfego nos dias de pico','eventos'], ['annual-flight-growth','Comparativo anual de voos','movimentos'],
  ['data-quality','Qualidade das sessões','qualidade'],
];

export function createEmptyState(cardSet: CardSet = 'original'): RetrospectivaState {
  const config: PeriodConfig = { year: new Date().getFullYear(), startDate: '', endDate: '', sourceLabel: 'VATSIM Brasil · PDFs' };
  return buildSlidesFromReports({ reports: [], importedAt: new Date().toISOString(), reviewed: false }, config, cardSet);
}

export function validateReportBatch(reports: ImportedReport[], config: PeriodConfig): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  if (!reports.length) errors.push('Importe ao menos um relatório reconhecido.');
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  try {
    if (!validDate(config.startDate) || !validDate(config.endDate) || config.startDate > config.endDate) errors.push('Informe um período válido para os relatórios.');
  } catch { errors.push('Informe um período válido para os relatórios.'); }
  if (config.startDate.slice(0,4) !== String(config.year) || config.endDate.slice(0,4) !== String(config.year)) errors.push('As datas precisam pertencer ao ano da edição.');
  for (const r of reports) {
    if (seen.has(r.kind)) errors.push(`Há dois relatórios do tipo ${r.kind}. Importe apenas uma versão.`);
    seen.add(r.kind);
    if (r.year && r.year !== config.year) errors.push(`${r.fileName} pertence a ${r.year}, diferente do ano da edição.`);
    if (r.startDate && (r.startDate !== config.startDate || r.endDate !== config.endDate)) errors.push(`${r.fileName} declara outro período. Use as datas do relatório.`);
    for (const m of r.metrics) if (!Number.isFinite(m.value) || (m.unit !== 'percent' && m.value < 0) || (m.unit === 'count' && !Number.isInteger(m.value)) || (m.unit === 'percent' && !m.id.includes('ChangePct') && (m.value < 0 || m.value > 100))) errors.push(`${r.fileName}: valor inválido em ${m.label}.`);
    for (const row of r.airports) if (!/^S[BDIJNSW][A-Z0-9]{2}$/.test(row.icao) || !Number.isInteger(row.movements) || row.movements < 0) errors.push(`${r.fileName}: aeroporto ou movimentos inválidos.`);
    for (const row of r.positions) if (!/^S[BDIJNSW][A-Z0-9]{2}_(DEL|GND|TWR|APP|DEP|CTR|FSS)$/.test(row.callsign) || !Number.isFinite(row.hours) || row.hours < 0) errors.push(`${r.fileName}: posição ou horas inválidas.`);
    for (const row of r.routes) if (!/^[A-Z]{4}$/.test(row.origin) || !/^[A-Z]{4}$/.test(row.destination) || !Number.isInteger(row.flights) || row.flights < 0) errors.push(`${r.fileName}: rota ou voos inválidos.`);
  }
  // Repeated positions should agree. Never silently choose between conflicting reports.
  const positions = new Map<string, number>();
  for (const p of reports.flatMap(r => r.positions)) {
    if (positions.has(p.callsign) && Math.abs(positions.get(p.callsign)! - p.hours) > 0.11) errors.push(`${p.callsign}: horas diferentes nos PDFs. Corrija a leitura ou remova a linha conflitante.`);
    positions.set(p.callsign, p.hours);
  }
  return [...new Set(errors)];
}

export function buildSlidesFromReports(batch: ReportImport, config: PeriodConfig, cardSet: CardSet, existing?: StorySlide[]): RetrospectivaState {
  const reports = batch.reports;
  const metric = (id: MetricId): ReportMetric | undefined => reports.flatMap(r => r.metrics).find(m => m.id === id);
  const airports = reports.find(r => r.kind === 'coverage')?.airports ?? [];
  const ranked = [...airports].sort((a,b) => b.movements - a.movements);
  const routes = [...(reports.find(r => r.kind === 'traffic')?.routes ?? [])].sort((a,b) => b.flights - a.flights);
  // Only the ATC report is sorted by control hours; coverage is a filtered productivity sample.
  const positions = reports.find(r => r.kind === 'atc')?.positions ?? [];
  const topPosition = (suffix: string) => positions.filter(p => p.callsign.endsWith(suffix)).sort((a,b) => b.hours - a.hours)[0];
  const footnote = formatFootnote(config);
  const slides = (cardSet === 'original' ? ORIGINAL : REPORT_CARDS).map(([id, shortLabel, category], index): StorySlide => {
    const s: StorySlide = { id, order: index + 1, shortLabel, category, layout: 'centered', header: `Retrospectiva ${config.year}`, hero: '—', subtitle: shortLabel, body: 'Importe os relatórios para preencher este card.', footnote, icon: category === 'atc' || category === 'equipe' ? 'headset-plus' : 'plane-plus', status: 'pending', dataSource: 'empty', missingData: [], sources: [] };
    const ready = (values: Partial<StorySlide>, sources: SourceReference[]) => Object.assign(s, values, { status: batch.reviewed ? 'ready' : 'pending', dataSource: 'pdf', sources, missingData: batch.reviewed ? [] : ['Confira os dados extraídos antes de aplicar.'] });
    const missing = (reason: string) => { s.missingData = [reason]; s.body = reason; };
    const usingMetric = (key: MetricId, subtitle: string, body: (m: ReportMetric) => string, unit: 'count' | 'hours' | 'percent' = 'count') => {
      const m = metric(key);
      if (!m) return missing(`Importe o relatório com o indicador “${subtitle}” ou preencha o card manualmente.`);
      ready({ hero: unit === 'percent' ? formatPctBR(m.value) : unit === 'hours' ? formatHoursBR(m.value) : formatIntBR(m.value), subtitle, body: body(m) }, [m.source]);
    };
    if (id === 'top-airports') {
      if (!ranked.length) missing('Importe Cobertura ATC com a tabela de movimentos por aeródromo.');
      else ready({ layout: 'airport-bars', hero: `TOP ${Math.min(13,ranked.length)}`, subtitle: 'aeroportos no ranking\nde movimentos.', body: 'Partidas e chegadas nos aeródromos brasileiros listados no relatório.', airportBars: ranked.slice(0,13).map(a => ({ icao:a.icao,movements:a.movements })) }, ranked.slice(0,13).map(a => a.source));
    } else if (id === 'busiest-airport') {
      if (!ranked[0]) missing('Importe Cobertura ATC com os movimentos por aeroporto.');
      else ready({ hero: ranked[0].icao, subtitle: 'lidera o ranking de movimentos\ndo relatório.', body: `O aeródromo registrou {{cyan:${formatIntBR(ranked[0].movements)}}} movimentos no período, somando partidas e chegadas.` }, [ranked[0].source]);
    } else if (id === 'most-flown-route') {
      const route = routes[0];
      if (!route) missing('Importe Tráfego com a tabela de rotas e suas quantidades.');
      else ready({ hero: `${route.origin}>${route.destination}`, subtitle: 'lidera o ranking de rotas\ndo relatório.', body: `Foram registrados {{cyan:${formatIntBR(route.flights)}}} voos nesse sentido no período analisado.` }, [route.source]);
    } else if (id === 'most-controlled-tma' || id === 'most-controlled-center' || id === 'top-tower') {
      const suffix = id === 'most-controlled-tma' ? '_APP' : id === 'most-controlled-center' ? '_CTR' : '_TWR';
      const p = topPosition(suffix);
      if (!p) missing('Importe Controle ATC com a tabela de posições e horas.');
      else ready({ hero: p.callsign.replace(suffix,''), subtitle: `é destaque de ${suffix === '_APP' ? 'aproximação' : suffix === '_CTR' ? 'centro' : 'torre'}\nno relatório.`, body: `A posição **${p.callsign}** acumulou {{cyan:${formatHoursBR(p.hours)} horas}} de serviço, liderando as posições desse tipo listadas no PDF.` }, [p.source]);
    } else if (id === 'top-tower-outside-se') {
      const p = positions.filter(p => p.callsign.endsWith('_TWR') && airports.some(a => a.icao === p.callsign.slice(0,4) && a.uf && !['SP','RJ','MG','ES'].includes(a.uf))).sort((a,b)=>b.hours-a.hours)[0];
      if (!p) missing('São necessárias as horas das torres e a UF dos aeroportos nos relatórios Controle ATC e Cobertura ATC.');
      else ready({ hero: p.callsign.slice(0,4), subtitle: 'é destaque entre as torres\nfora do Sudeste.', body: `A posição **${p.callsign}** somou {{cyan:${formatHoursBR(p.hours)} horas}} no período, entre as posições identificadas nos PDFs.` }, [p.source]);
    } else if (id === 'total-atc-hours') {
      usingMetric('atcHours','horas de serviço ATC prestado.', () => 'Tempo de controle registrado na **Visão geral**, considerando o período indicado no relatório.', 'hours');
    } else if (id === 'total-aerodrome-movements') {
      usingMetric('movements','movimentos em aeródromos brasileiros.', () => 'Movimentos são a soma de **partidas e chegadas** em aeródromos brasileiros, derivados dos planos de voo.');
    } else if (id === 'atc-coverage') {
      usingMetric('coveragePct','dos movimentos tiveram\ncobertura ATC.', () => 'Estimativa de movimentos com alguma posição de controle disponível. Os horários são aproximados a partir das conexões dos pilotos.', 'percent');
    } else if (id === 'total-pilots') {
      usingMetric('pilots','pilotos voaram de ou para o Brasil.', () => 'Pilotos contabilizados na **Visão geral** da atividade brasileira durante o período.');
    } else if (id === 'total-controllers') {
      usingMetric('controllers','controladores na atividade brasileira.', () => 'Participação registrada na **Visão geral** para o período analisado.');
    } else if (id === 'new-controllers') {
      usingMetric('newControllers','novos controladores no ano.', () => 'Pessoas que controlaram pela primeira vez no ano, conforme o critério do relatório **Equipe de controladores**.');
    } else if (id === 'event-peak-days') {
      const avg = metric('eventDailyMovements'); const count = metric('eventDays');
      if (!avg || !count) missing('Importe Tendências e eventos com a tabela de dias de evento.');
      else ready({ hero: formatIntBR(avg.value), subtitle:'movimentos por dia de pico,\nem média.', body: `O relatório identificou **${formatIntBR(count.value)} dias de pico**: dias com movimentos acima de 1,5× a mediana dos 28 dias anteriores.` }, [avg.source,count.source]);
    } else if (id === 'annual-flight-growth') {
      const change = metric('flightChangePct'); const count = metric('annualFlights'); const trend = reports.find(r => r.kind === 'trends');
      if (!change || !count || !trend?.previousYear) missing('Importe Tendências e eventos com o comparativo anual de voos.');
      else ready({ hero:formatPctBR(change.value), subtitle:`de ${change.value >= 0 ? 'aumento' : 'redução'} nos voos\nno comparativo anual.`, body:`Foram {{cyan:${formatIntBR(count.value)}}} voos no recorte comparável com ${trend.previousYear}. O acumulado considera apenas os meses completos e os filtros do relatório.`, icon:change.value>=0?'plane-plus':'plane-minus', footnote:`${config.year} × ${trend.previousYear} · Meses completos · Fonte: Tendências (PDF)` }, [change.source,count.source]);
    } else if (id === 'data-quality') {
      usingMetric('shortSessionsPct','das sessões ATC foram\nclassificadas como curtas.', () => 'Sessões com menos de **5 minutos**, segundo o relatório de qualidade. Esta base inclui registros que ficam fora de outros indicadores.', 'percent');
    } else {
      const reasons: Record<string,string> = {
        'top-airports-growth':'Faltam movimentos por aeroporto nos dois anos para calcular o ranking de crescimento.',
        'top-international-pair':'A tabela de pares internacionais está cortada e não informa todas as quantidades.',
        'most-controlled-aerodrome':'A lista de posições é parcial; não é possível somar DEL, GND e TWR de todos os aeródromos.',
        'fastest-growing-airport':'Faltam movimentos por aeroporto no ano anterior para calcular o crescimento.',
        'top-aircraft-hub':'O gráfico de aeronaves não informa valores exatos e não identifica claramente o hub selecionado.',
        'avg-movements-per-event':'O PDF mostra dias de pico de tráfego, não a média por evento oficial. Preencha a média oficial manualmente.',
        'event-movements-growth':'Faltam totais de movimentos nos eventos oficiais dos dois anos.',
        'fastest-growing-tower-se':'Faltam horas por torre do Sudeste nos dois anos para calcular o crescimento.',
      };
      missing(reasons[id] ?? 'Indicador não encontrado nos relatórios.');
      if (id === 'top-aircraft-hub') s.photoUrl = existing?.find(e=>e.id===id)?.photoUrl;
    }
    return s;
  });
  return { schemaVersion:2, cardSet, config, slides, generatedAt: new Date().toISOString(), dataSource:reports.length?'pdf':'empty', ...(reports.length?{import:batch}:{}) };
}
