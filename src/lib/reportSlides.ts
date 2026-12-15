import type { ImportedReport, MetricId, ReportImport, ReportMetric, SourceReference } from '../../shared/reports';
import type { PeriodConfig, RetrospectivaState, StorySlide } from '../../shared/types';
import { formatFootnote, formatHoursBR, formatIntBR, formatPctBR } from '../../shared/format';

type CardSet = RetrospectivaState['cardSet'];
type Definition = [id: string, title: string, category: StorySlide['category']];
const ORIGINAL: Definition[] = [
  ['top-airports', 'Top aeroportos do ano', 'movimentos'], ['top-international-pair', 'Par internacional #1', 'rotas'],
  ['most-controlled-aerodrome', 'Aeródromo mais controlado', 'atc'], ['top-tower-outside-se', 'Torre fora do Sudeste', 'atc'],
  ['total-flights', 'Voos registrados no ano', 'movimentos'], ['busiest-airport', 'Aeroporto mais movimentado', 'movimentos'],
  ['most-flown-route', 'Rota mais voada', 'rotas'], ['most-controlled-tma', 'Terminal mais controlada', 'atc'],
  ['top-aircraft-hub', 'Aeronave #1 no hub', 'frota'], ['most-controlled-center', 'Centro mais controlado', 'atc'],
  ['avg-movements-per-event', 'Média por evento', 'eventos'], ['total-atc-hours', 'Horas totais de ATC', 'atc'],
  ['total-aerodrome-movements', 'Total de movimentos', 'movimentos'], ['event-peak-days', 'Tráfego nos dias de pico', 'eventos'],
  ['top-tower-se', 'Torre destaque Sudeste', 'atc'],
];
const REPORT_CARDS: Definition[] = [
  ['top-airports', 'Ranking de aeroportos', 'movimentos'], ['busiest-airport', 'Aeroporto mais movimentado', 'movimentos'],
  ['most-flown-route', 'Rota mais voada', 'rotas'], ['total-atc-hours', 'Horas totais de ATC', 'atc'],
  ['most-controlled-tma', 'Destaque de aproximação', 'atc'], ['most-controlled-center', 'Destaque de centro', 'atc'],
  ['top-tower', 'Torre mais controlada', 'atc'], ['total-aerodrome-movements', 'Total de movimentos', 'movimentos'],
  ['atc-coverage', 'Cobertura ATC', 'atc'], ['total-pilots', 'Pilotos na divisão', 'movimentos'],
  ['total-controllers', 'Controladores ativos', 'equipe'], ['new-controllers', 'Novos controladores', 'equipe'],
  ['event-peak-days', 'Tráfego nos dias de pico', 'eventos'], ['total-flights', 'Voos registrados no ano', 'movimentos'],
  ['data-quality', 'Qualidade das sessões', 'qualidade'],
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
  if (config.startDate.slice(0, 4) !== String(config.year) || config.endDate.slice(0, 4) !== String(config.year)) errors.push('As datas precisam pertencer ao ano da edição.');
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
  const ranked = [...airports].sort((a, b) => b.movements - a.movements);
  const routes = [...(reports.find(r => r.kind === 'traffic')?.routes ?? [])].sort((a, b) => b.flights - a.flights);
  // Only the ATC report is sorted by control hours; coverage is a filtered productivity sample.
  const positions = reports.find(r => r.kind === 'atc')?.positions ?? [];
  const topPosition = (suffix: string) => positions.filter(p => p.callsign.endsWith(suffix)).sort((a, b) => b.hours - a.hours)[0];
  const footnote = formatFootnote(config);
  const year = config.year;
  const slides = (cardSet === 'original' ? ORIGINAL : REPORT_CARDS).map(([id, shortLabel, category], index): StorySlide => {
    const s: StorySlide = { id, order: index + 1, shortLabel, category, layout: 'centered', header: `Retrospectiva ${year}`, hero: '—', subtitle: shortLabel, body: 'Importe os relatórios para preencher este card.', footnote, icon: category === 'atc' || category === 'equipe' ? 'headset-plus' : 'plane-plus', status: 'pending', dataSource: 'empty', missingData: [], sources: [] };
    const ready = (values: Partial<StorySlide>, sources: SourceReference[]) => Object.assign(s, values, { status: batch.reviewed ? 'ready' : 'pending', dataSource: 'pdf', sources, missingData: batch.reviewed ? [] : ['Confira os dados extraídos antes de aplicar.'] });
    const missing = (reason: string) => { s.missingData = [reason]; s.body = reason; };
    const usingMetric = (key: MetricId, subtitle: string, body: (m: ReportMetric) => string, unit: 'count' | 'hours' | 'percent' = 'count') => {
      const m = metric(key);
      if (!m) return missing(`Importe o relatório com o indicador “${subtitle}” ou preencha o card manualmente.`);
      ready({ hero: unit === 'percent' ? formatPctBR(m.value) : unit === 'hours' ? formatHoursBR(m.value) : formatIntBR(m.value), subtitle, body: body(m) }, [m.source]);
    };

    if (id === 'top-airports') {
      if (!ranked.length) missing('Importe Cobertura ATC com a tabela de movimentos por aeródromo.');
      else ready({ layout: 'airport-bars', hero: `TOP ${Math.min(13, ranked.length)}`, subtitle: 'aeroportos mais movimentados\ndo ano.', body: `Partidas e chegadas registradas nos principais aeródromos brasileiros ao longo de ${year}.`, airportBars: ranked.slice(0, 13).map(a => ({ icao: a.icao, movements: a.movements })) }, ranked.slice(0, 13).map(a => a.source));
    } else if (id === 'busiest-airport') {
      if (!ranked[0]) missing('Importe Cobertura ATC com os movimentos por aeroporto.');
      else ready({ hero: ranked[0].icao, subtitle: `é o aeroporto mais movimentado\nde ${year}.`, body: `O aeródromo registrou {{cyan:${formatIntBR(ranked[0].movements)}}} movimentos no ano, somando partidas e chegadas.` }, [ranked[0].source]);
    } else if (id === 'most-flown-route') {
      const route = routes[0];
      if (!route) missing('Importe Tráfego com a tabela de rotas e suas quantidades.');
      else ready({ hero: `${route.origin}>${route.destination}`, subtitle: 'é a rota mais voada\ndo ano.', body: `Foram registrados {{cyan:${formatIntBR(route.flights)}}} voos nesse sentido ao longo de ${year}.` }, [route.source]);
    } else if (id === 'most-controlled-tma' || id === 'most-controlled-center' || id === 'top-tower') {
      const suffix = id === 'most-controlled-tma' ? '_APP' : id === 'most-controlled-center' ? '_CTR' : '_TWR';
      const p = topPosition(suffix);
      if (!p) missing('Importe Controle ATC com a tabela de posições e horas.');
      else ready({ hero: p.callsign.replace(suffix, ''), subtitle: `é destaque de ${suffix === '_APP' ? 'aproximação' : suffix === '_CTR' ? 'centro' : 'torre'}\nem ${year}.`, body: `A posição **${p.callsign}** acumulou {{cyan:${formatHoursBR(p.hours)} horas}} de serviço ao longo do ano.` }, [p.source]);
    } else if (id === 'top-tower-outside-se') {
      const p = positions.filter(p => p.callsign.endsWith('_TWR') && airports.some(a => a.icao === p.callsign.slice(0, 4) && a.uf && !['SP', 'RJ', 'MG', 'ES'].includes(a.uf))).sort((a, b) => b.hours - a.hours)[0];
      if (!p) missing('São necessárias as horas das torres e a UF dos aeroportos nos relatórios Controle ATC e Cobertura ATC.');
      else ready({ hero: p.callsign.slice(0, 4), subtitle: 'é a torre mais controlada\nfora do Sudeste.', body: `A posição **${p.callsign}** somou {{cyan:${formatHoursBR(p.hours)} horas}} de controle em ${year}.` }, [p.source]);
    } else if (id === 'top-tower-se') {
      const p = positions.filter(p => p.callsign.endsWith('_TWR') && airports.some(a => a.icao === p.callsign.slice(0, 4) && a.uf && ['SP', 'RJ', 'MG', 'ES'].includes(a.uf))).sort((a, b) => b.hours - a.hours)[0];
      if (!p) missing('São necessárias as horas das torres e a UF dos aeroportos nos relatórios Controle ATC e Cobertura ATC.');
      else ready({ hero: p.callsign.slice(0, 4), subtitle: 'é a torre mais controlada\nna região Sudeste.', body: `A posição **${p.callsign}** acumulou {{cyan:${formatHoursBR(p.hours)} horas}} de serviço em ${year}.` }, [p.source]);
    } else if (id === 'total-atc-hours') {
      usingMetric('atcHours', 'horas de serviço ATC prestado.', () => `Tempo total de controle de tráfego aéreo registrado na divisão brasileira durante ${year}.`, 'hours');
    } else if (id === 'total-aerodrome-movements') {
      usingMetric('movements', 'movimentos em aeródromos brasileiros.', () => `Movimentos são a soma de **partidas e chegadas** registradas nos aeródromos brasileiros em ${year}.`);
    } else if (id === 'total-flights') {
      const flights = metric('flights');
      const domestic = metric('domesticFlights');
      if (!flights) missing('Importe a Visão geral com o total de voos registrados no ano.');
      else if (domestic && domestic.value <= flights.value) {
        const intl = flights.value - domestic.value;
        ready({ hero: formatIntBR(flights.value), subtitle: 'voos registrados no espaço\naéreo brasileiro.', body: `Foram {{cyan:${formatIntBR(domestic.value)}}} voos domésticos e {{yellow:${formatIntBR(intl)}}} voos internacionais conectados ao Brasil em ${year}.` }, [flights.source, domestic.source]);
      } else {
        ready({ hero: formatIntBR(flights.value), subtitle: 'voos registrados no espaço\naéreo brasileiro.', body: `Total de voos contabilizados na atividade aérea brasileira ao longo de ${year}.` }, [flights.source]);
      }
    } else if (id === 'atc-coverage') {
      usingMetric('coveragePct', 'dos movimentos tiveram\ncobertura ATC.', () => `Proporção estimada de movimentos com alguma posição de controle disponível no Brasil em ${year}.`, 'percent');
    } else if (id === 'total-pilots') {
      usingMetric('pilots', 'pilotos voaram de ou para o Brasil.', () => `Pilotos distintos contabilizados na atividade brasileira ao longo de ${year}.`);
    } else if (id === 'total-controllers') {
      usingMetric('controllers', 'controladores ativos na divisão.', () => `Participação de controladores registrada no espaço aéreo brasileiro durante ${year}.`);
    } else if (id === 'new-controllers') {
      usingMetric('newControllers', 'novos controladores no ano.', () => `Membros que controlaram pela primeira vez no espaço aéreo brasileiro em ${year}.`);
    } else if (id === 'event-peak-days') {
      const avg = metric('eventDailyMovements'); const count = metric('eventDays');
      if (!avg || !count) missing('Importe Tendências e eventos com a tabela de dias de pico.');
      else ready({ hero: formatIntBR(avg.value), subtitle: 'movimentos por dia de pico,\nem média.', body: `Foram registrados **${formatIntBR(count.value)} dias de pico** de movimentação ao longo de ${year}.` }, [avg.source, count.source]);
    } else if (id === 'data-quality') {
      usingMetric('shortSessionsPct', 'das sessões ATC foram\nclassificadas como curtas.', () => `Sessões com menos de **5 minutos** registradas na base de qualidade em ${year}.`, 'percent');
    } else {
      const reasons: Record<string, string> = {
        'top-international-pair': 'A tabela de pares internacionais está cortada e não informa todas as quantidades.',
        'most-controlled-aerodrome': 'A lista de posições é parcial; não é possível somar DEL, GND e TWR de todos os aeródromos.',
        'top-aircraft-hub': 'O gráfico de aeronaves não informa valores exatos e não identifica claramente o hub selecionado.',
        'avg-movements-per-event': 'O PDF mostra dias de pico de tráfego, não a média por evento oficial. Preencha a média oficial manualmente.',
      };
      missing(reasons[id] ?? 'Indicador não encontrado nos relatórios.');
      if (id === 'top-aircraft-hub') s.photoUrl = existing?.find(e => e.id === id)?.photoUrl;
    }
    return s;
  });
  return { schemaVersion: 2, cardSet, config, slides, generatedAt: new Date().toISOString(), dataSource: reports.length ? 'pdf' : 'empty', ...(reports.length ? { import: batch } : {}) };
}
