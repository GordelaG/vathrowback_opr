import type {
  AircraftBarItem,
  AirportBarItem,
  DivisionEvent,
  EventSummaryManual,
  PeriodConfig,
  RetrospectivaState,
  StorySlide,
} from '../shared/types.ts';
import {
  calcPctChange,
  formatDateRangeIso,
  formatDecimalBR,
  formatFootnote,
  formatHoursBR,
  formatIntBR,
  formatPctBR,
} from '../shared/format.ts';
import {
  type BrAirportInfo,
  getAircraftHeroName,
  getAirportDisplayName,
  getFirDisplayName,
  getTmaDisplayName,
  isBrazilianIcao,
  isSudesteAirport,
} from './data/br-aviation.ts';
import { getDb, listDivisionEvents } from './db.ts';
import { getCoverageSummary } from './statsim.ts';

interface FlightRow {
  departure: string | null;
  destination: string | null;
  aircraft: string | null;
  logged_on: string;
}

interface AtcRow {
  prefix: string;
  rung: string;
  duration_seconds: number;
}

function loadCustomAirportLookup(): Map<string, BrAirportInfo> {
  const db = getDb();
  const rows = db.prepare('SELECT icao, name, city, uf, region FROM custom_airports').all() as Array<{
    icao: string;
    name: string;
    city: string;
    uf: string;
    region: BrAirportInfo['region'];
  }>;
  const map = new Map<string, BrAirportInfo>();
  for (const r of rows) {
    map.set(r.icao.toUpperCase(), r);
  }
  return map;
}

function colorToken(pct: number, text: string): string {
  return pct >= 0 ? `{{green:${text}}}` : `{{red:${text}}}`;
}

export function computeEventMovements(ev: DivisionEvent): number {
  if (ev.movementsOverride !== null && ev.movementsOverride !== undefined) {
    return ev.movementsOverride;
  }
  if (!ev.airports.length) return 0;

  const db = getDb();
  const startDate = ev.startTime.slice(0, 10);
  const endDate = ev.endTime.slice(0, 10);
  const startMs = Date.parse(ev.startTime);
  const endMs = Date.parse(ev.endTime);
  const airportSet = new Set(ev.airports.map((a) => a.toUpperCase()));

  const rows = db
    .prepare('SELECT departure, destination, logged_on, departed, arrived FROM br_flights WHERE utc_date >= ? AND utc_date <= ?')
    .all(startDate, endDate) as Array<{
    departure: string | null;
    destination: string | null;
    logged_on: string;
    departed: string | null;
    arrived: string | null;
  }>;

  let movements = 0;
  for (const f of rows) {
    const depMs = Date.parse(f.departed || f.logged_on);
    const arrMs = Date.parse(f.arrived || f.logged_on);
    const activeInWindow =
      (Number.isFinite(depMs) && depMs >= startMs - 3600_000 && depMs <= endMs + 1800_000) ||
      (Number.isFinite(arrMs) && arrMs >= startMs - 1800_000 && arrMs <= endMs + 3600_000);

    if (!activeInWindow) continue;
    if (f.departure && airportSet.has(f.departure)) movements += 1;
    if (f.destination && airportSet.has(f.destination)) movements += 1;
  }

  return movements;
}

export function computeRetrospectivaFromStatsim(
  config: PeriodConfig,
  eventsSummary: EventSummaryManual,
  existingSlides?: StorySlide[],
): RetrospectivaState {
  const db = getDb();
  const customLookup = loadCustomAirportLookup();

  const currRange = formatDateRangeIso(config.year, config.startMonth, config.startDay, config.endMonth, config.endDay);
  const prevRange = formatDateRangeIso(config.previousYear, config.startMonth, config.startDay, config.endMonth, config.endDay);

  const currFlights = db
    .prepare('SELECT departure, destination, aircraft, logged_on FROM br_flights WHERE utc_date >= ? AND utc_date <= ?')
    .all(currRange.from, currRange.to) as unknown as FlightRow[];
  const prevFlights = db
    .prepare('SELECT departure, destination, aircraft, logged_on FROM br_flights WHERE utc_date >= ? AND utc_date <= ?')
    .all(prevRange.from, prevRange.to) as unknown as FlightRow[];

  const currAtc = db
    .prepare('SELECT prefix, rung, duration_seconds FROM br_atc_sessions WHERE utc_date >= ? AND utc_date <= ?')
    .all(currRange.from, currRange.to) as unknown as AtcRow[];
  const prevAtc = db
    .prepare('SELECT prefix, rung, duration_seconds FROM br_atc_sessions WHERE utc_date >= ? AND utc_date <= ?')
    .all(prevRange.from, prevRange.to) as unknown as AtcRow[];

  const currCov = getCoverageSummary(config.year, currRange.from, currRange.to);
  const prevCov = getCoverageSummary(config.previousYear, prevRange.from, prevRange.to);
  const currCovPct = currCov.totalDays > 0 ? Math.round(((currCov.flightsDone + currCov.atcDone) / (currCov.totalDays * 2)) * 100) : 0;
  const prevCovPct = prevCov.totalDays > 0 ? Math.round(((prevCov.flightsDone + prevCov.atcDone) / (prevCov.totalDays * 2)) * 100) : 0;

  const warnings: string[] = [];
  if (currFlights.length === 0) warnings.push(`Nenhum voo brasileiro sincronizado para ${config.year} (${currRange.from} a ${currRange.to}).`);
  if (prevFlights.length === 0) warnings.push(`Nenhum voo brasileiro sincronizado para ${config.previousYear} (${prevRange.from} a ${prevRange.to}).`);
  if (currAtc.length === 0) warnings.push(`Nenhuma sessão ATC brasileira sincronizada para ${config.year}.`);
  if (prevAtc.length === 0) warnings.push(`Nenhuma sessão ATC brasileira sincronizada para ${config.previousYear}.`);

  // --- FLIGHT AGGREGATIONS ---
  const currAirportMov = new Map<string, number>();
  const prevAirportMov = new Map<string, number>();
  const currRoutes = new Map<string, number>();

  let totalCurrMov = 0;
  let totalPrevMov = 0;

  for (const f of currFlights) {
    const dep = f.departure;
    const dest = f.destination;
    if (dep && isBrazilianIcao(dep)) {
      currAirportMov.set(dep, (currAirportMov.get(dep) ?? 0) + 1);
      totalCurrMov += 1;
    }
    if (dest && isBrazilianIcao(dest)) {
      currAirportMov.set(dest, (currAirportMov.get(dest) ?? 0) + 1);
      totalCurrMov += 1;
    }
    if (dep && dest && dep.length === 4 && dest.length === 4 && dep !== dest) {
      const key = `${dep}>${dest}`;
      currRoutes.set(key, (currRoutes.get(key) ?? 0) + 1);
    }
  }

  for (const f of prevFlights) {
    const dep = f.departure;
    const dest = f.destination;
    if (dep && isBrazilianIcao(dep)) {
      prevAirportMov.set(dep, (prevAirportMov.get(dep) ?? 0) + 1);
      totalPrevMov += 1;
    }
    if (dest && isBrazilianIcao(dest)) {
      prevAirportMov.set(dest, (prevAirportMov.get(dest) ?? 0) + 1);
      totalPrevMov += 1;
    }
  }

  const rankedAirports = Array.from(currAirportMov.entries())
    .map(([icao, movements]) => {
      const prevMovements = prevAirportMov.get(icao) ?? 0;
      return {
        icao,
        movements,
        prevMovements,
        pctChange: calcPctChange(movements, prevMovements),
      };
    })
    .sort((a, b) => b.movements - a.movements);

  // Slide 1: Consecutive top airports with YoY growth
  let growthStreak = 0;
  let firstRetraction: (typeof rankedAirports)[number] | null = null;
  for (const a of rankedAirports) {
    if (a.prevMovements > 0 && a.movements < a.prevMovements) {
      firstRetraction = a;
      break;
    }
    growthStreak += 1;
  }
  const top13AirportBars: AirportBarItem[] = rankedAirports.slice(0, 13).map((a) => ({
    icao: a.icao,
    movements: a.movements,
    prevMovements: a.prevMovements,
    pctChange: Number(a.pctChange.toFixed(2)),
  }));

  const hub = rankedAirports[0] ?? { icao: 'SBGR', movements: 0, prevMovements: 0, pctChange: 0 };

  // Slide 2: Most popular international pair with #1 hub (or top international hub if #1 has none)
  const intlPairsByHub = new Map<string, Map<string, number>>();
  for (const f of currFlights) {
    if (f.departure && isBrazilianIcao(f.departure) && f.destination && f.destination.length === 4 && !isBrazilianIcao(f.destination)) {
      let m = intlPairsByHub.get(f.departure);
      if (!m) {
        m = new Map();
        intlPairsByHub.set(f.departure, m);
      }
      m.set(f.destination, (m.get(f.destination) ?? 0) + 1);
    } else if (f.destination && isBrazilianIcao(f.destination) && f.departure && f.departure.length === 4 && !isBrazilianIcao(f.departure)) {
      let m = intlPairsByHub.get(f.destination);
      if (!m) {
        m = new Map();
        intlPairsByHub.set(f.destination, m);
      }
      m.set(f.departure, (m.get(f.departure) ?? 0) + 1);
    }
  }
  let intlHubIcao = hub.icao;
  let intlMap = intlPairsByHub.get(hub.icao);
  if (!intlMap || intlMap.size === 0) {
    const bestIntlHub = Array.from(intlPairsByHub.entries())
      .map(([icao, m]) => ({ icao, total: Array.from(m.values()).reduce((a, b) => a + b, 0), map: m }))
      .sort((a, b) => b.total - a.total)[0];
    if (bestIntlHub) {
      intlHubIcao = bestIntlHub.icao;
      intlMap = bestIntlHub.map;
    }
  }
  const topIntlPair: [string, number] = intlMap
    ? Array.from(intlMap.entries()).sort((a, b) => b[1] - a[1])[0] ?? ['SCEL', 0]
    : ['SCEL', 0];

  // Slide 5: Fastest growing Brazilian airport (%)
  const fastestAirport =
    rankedAirports
      .filter((a) => a.prevMovements >= config.minPrevAirportMovements && a.movements > a.prevMovements)
      .sort((a, b) => b.pctChange - a.pctChange)[0] ??
    rankedAirports.filter((a) => a.prevMovements > 0).sort((a, b) => b.pctChange - a.pctChange)[0] ??
    hub;

  // Slide 7: Most flown route
  const topRouteEntry = Array.from(currRoutes.entries()).sort((a, b) => b[1] - a[1])[0] ?? ['SBSP>SBRJ', 0];
  const [routeOrig, routeDest] = topRouteEntry[0].split('>');
  const routeForwardCount = topRouteEntry[1];
  const routeReverseCount = currRoutes.get(`${routeDest}>${routeOrig}`) ?? 0;

  // Slide 9: Most used aircraft at #1 hub
  const hubAircraftMap = new Map<string, number>();
  for (const f of currFlights) {
    if (!f.aircraft) continue;
    let touches = 0;
    if (f.departure === hub.icao) touches += 1;
    if (f.destination === hub.icao) touches += 1;
    if (touches > 0) {
      hubAircraftMap.set(f.aircraft, (hubAircraftMap.get(f.aircraft) ?? 0) + touches);
    }
  }
  const aircraftBars: AircraftBarItem[] = Array.from(hubAircraftMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 13)
    .map(([icao, movements]) => ({ icao, movements }));
  const topAircraft = aircraftBars[0] ?? { icao: 'B738', movements: 0 };

  // --- ATC AGGREGATIONS ---
  interface AerodromeAtcAgg {
    del: number;
    gnd: number;
    twr: number;
    total: number;
  }

  const currAdAtc = new Map<string, AerodromeAtcAgg>();
  const prevAdAtc = new Map<string, AerodromeAtcAgg>();
  const currTmaHours = new Map<string, number>();
  const prevTmaHours = new Map<string, number>();
  const currCtrHours = new Map<string, number>();
  const prevCtrHours = new Map<string, number>();

  let totalCurrAtcHours = 0;
  let totalPrevAtcHours = 0;

  const ensureAd = (map: Map<string, AerodromeAtcAgg>, key: string): AerodromeAtcAgg => {
    let agg = map.get(key);
    if (!agg) {
      agg = { del: 0, gnd: 0, twr: 0, total: 0 };
      map.set(key, agg);
    }
    return agg;
  };

  for (const s of currAtc) {
    const h = s.duration_seconds / 3600;
    totalCurrAtcHours += h;
    if (s.rung === 'DEL' || s.rung === 'GND' || s.rung === 'TWR') {
      const agg = ensureAd(currAdAtc, s.prefix);
      if (s.rung === 'DEL') agg.del += h;
      if (s.rung === 'GND') agg.gnd += h;
      if (s.rung === 'TWR') agg.twr += h;
      agg.total += h;
    } else if (s.rung === 'APP') {
      currTmaHours.set(s.prefix, (currTmaHours.get(s.prefix) ?? 0) + h);
    } else if (s.rung === 'CTR') {
      currCtrHours.set(s.prefix, (currCtrHours.get(s.prefix) ?? 0) + h);
    }
  }

  for (const s of prevAtc) {
    const h = s.duration_seconds / 3600;
    totalPrevAtcHours += h;
    if (s.rung === 'DEL' || s.rung === 'GND' || s.rung === 'TWR') {
      const agg = ensureAd(prevAdAtc, s.prefix);
      if (s.rung === 'DEL') agg.del += h;
      if (s.rung === 'GND') agg.gnd += h;
      if (s.rung === 'TWR') agg.twr += h;
      agg.total += h;
    } else if (s.rung === 'APP') {
      prevTmaHours.set(s.prefix, (prevTmaHours.get(s.prefix) ?? 0) + h);
    } else if (s.rung === 'CTR') {
      prevCtrHours.set(s.prefix, (prevCtrHours.get(s.prefix) ?? 0) + h);
    }
  }

  // Slide 3: Most controlled aerodrome (DEL + GND + TWR)
  const topAdEntry = Array.from(currAdAtc.entries()).sort((a, b) => b[1].total - a[1].total)[0] ?? [
    'SBGR',
    { del: 0, gnd: 0, twr: 0, total: 0 },
  ];
  const topAdIcao = topAdEntry[0];
  const topAdCurr = topAdEntry[1];
  const topAdPrev = prevAdAtc.get(topAdIcao) ?? { del: 0, gnd: 0, twr: 0, total: 0 };
  const topAdDelPct = calcPctChange(topAdCurr.del, topAdPrev.del);
  const topAdGndPct = calcPctChange(topAdCurr.gnd, topAdPrev.gnd);
  const topAdTwrPct = calcPctChange(topAdCurr.twr, topAdPrev.twr);
  const topAdTotalPct = calcPctChange(topAdCurr.total, topAdPrev.total);

  // Slide 4: Most controlled tower outside Sudeste
  const topTwrOutsideSeEntry =
    Array.from(currAdAtc.entries())
      .filter(([icao, agg]) => agg.twr > 0 && !isSudesteAirport(icao, customLookup))
      .sort((a, b) => b[1].twr - a[1].twr)[0] ?? ['SBBR', { del: 0, gnd: 0, twr: 0, total: 0 }];
  const topTwrOutIcao = topTwrOutsideSeEntry[0];
  const topTwrOutHours = topTwrOutsideSeEntry[1].twr;
  const topTwrOutPrevHours = prevAdAtc.get(topTwrOutIcao)?.twr ?? 0;
  const topTwrOutPct = calcPctChange(topTwrOutHours, topTwrOutPrevHours);

  // Slide 8: Most controlled Terminal (APP)
  const topTmaEntry = Array.from(currTmaHours.entries()).sort((a, b) => b[1] - a[1])[0] ?? ['SBXP', 0];
  const topTmaCode = topTmaEntry[0];
  const topTmaCurrH = topTmaEntry[1];
  const topTmaPrevH = prevTmaHours.get(topTmaCode) ?? 0;
  const topTmaPct = calcPctChange(topTmaCurrH, topTmaPrevH);

  // Slide 10: Most controlled Center (CTR)
  const topCtrEntry = Array.from(currCtrHours.entries()).sort((a, b) => b[1] - a[1])[0] ?? ['SBCW', 0];
  const topCtrCode = topCtrEntry[0];
  const topCtrCurrH = topCtrEntry[1];
  const topCtrPrevH = prevCtrHours.get(topCtrCode) ?? 0;
  const topCtrPct = calcPctChange(topCtrCurrH, topCtrPrevH);

  // Slide 15: Fastest growing tower in Sudeste (%)
  const seTowers = Array.from(currAdAtc.entries())
    .filter(([icao, agg]) => agg.twr > 0 && isSudesteAirport(icao, customLookup))
    .map(([icao, agg]) => {
      const prevH = prevAdAtc.get(icao)?.twr ?? 0;
      return { icao, currH: agg.twr, prevH, pct: calcPctChange(agg.twr, prevH) };
    });

  const fastestSeTwr =
    seTowers
      .filter((t) => t.prevH >= config.minPrevTowerHours && t.currH > t.prevH)
      .sort((a, b) => b.pct - a.pct)[0] ??
    seTowers.filter((t) => t.prevH > 0).sort((a, b) => b.pct - a.pct)[0] ?? {
      icao: 'SBVT',
      currH: 0,
      prevH: 0,
      pct: 0,
    };

  // --- EVENTS AGGREGATIONS (Slides 11 & 14) ---
  let evCountCurr = eventsSummary.currentEventsCount;
  let evMovCurr = eventsSummary.currentEventMovements;
  let evCountPrev = eventsSummary.previousEventsCount;
  let evMovPrev = eventsSummary.previousEventMovements;

  if (!eventsSummary.useManualTotals) {
    const currEvents = listDivisionEvents(config.year);
    const prevEvents = listDivisionEvents(config.previousYear);
    if (currEvents.length > 0 || prevEvents.length > 0) {
      evCountCurr = currEvents.length;
      evMovCurr = currEvents.reduce((sum, ev) => sum + computeEventMovements(ev), 0);
      evCountPrev = prevEvents.length;
      evMovPrev = prevEvents.reduce((sum, ev) => sum + computeEventMovements(ev), 0);
    } else {
      warnings.push('Nenhum evento cadastrado na base para cálculo automático (Slides 11 e 14). Usando totais manuais ou zeros.');
    }
  }

  const avgEvCurr = evCountCurr > 0 ? evMovCurr / evCountCurr : 0;
  const avgEvPrev = evCountPrev > 0 ? evMovPrev / evCountPrev : 0;
  const avgEvPct = calcPctChange(avgEvCurr, avgEvPrev);
  const evMovPct = calcPctChange(evMovCurr, evMovPrev);

  const totalAtcPct = calcPctChange(totalCurrAtcHours, totalPrevAtcHours);
  const totalMovPct = calcPctChange(totalCurrMov, totalPrevMov);

  // --- BUILD ALL 15 SLIDES ---
  const header = `Retrospectiva ${config.year}`;
  const footnote = formatFootnote(config);
  const existingPhoto = existingSlides?.find((s) => s.id === 'top-aircraft-hub')?.photoUrl ?? '/assets/default-airport-apron.jpg';

  const isPonteAerea =
    (routeOrig === 'SBSP' && routeDest === 'SBRJ') || (routeOrig === 'SBRJ' && routeDest === 'SBSP');
  const routeBody = isPonteAerea
    ? `A Ponte Aérea foi voada {{cyan:${formatIntBR(routeForwardCount)}}} vezes nesse ano para ${routeDest === 'SBRJ' ? 'o Rio' : 'São Paulo'}. No sentido contrário o movimento foi menor: {{cyan:${formatIntBR(routeReverseCount)}}} tráfegos.`
    : `A rota ${getAirportDisplayName(routeOrig, customLookup)}–${getAirportDisplayName(routeDest, customLookup)} foi voada {{cyan:${formatIntBR(routeForwardCount)}}} vezes nesse ano. No sentido contrário foram registrados {{cyan:${formatIntBR(routeReverseCount)}}} tráfegos.`;

  const slide1Body = firstRetraction
    ? `Os ${growthStreak} primeiros aeroportos do ranking de movimentos registraram aumento em ${config.year}. ${getAirportDisplayName(firstRetraction.icao, customLookup)} (${firstRetraction.icao}) foi o primeiro que registrou retração {{red:(${formatPctBR(firstRetraction.pctChange)})}}`
    : `Os ${growthStreak} primeiros aeroportos do ranking de movimentos registraram aumento consecutivo em ${config.year}.`;

  const eventClosingLine =
    evMovCurr >= evMovPrev && evCountCurr < evCountPrev
      ? ' Mais tráfegos em menos eventos.'
      : evMovCurr >= evMovPrev
        ? ' Mais tráfegos movimentando a divisão.'
        : '';

  const slides: StorySlide[] = [
    {
      id: 'top-airports-growth',
      order: 1,
      shortLabel: 'Top Aeroportos em Alta',
      category: 'movimentos',
      layout: 'airport-bars',
      header,
      hero: `TOP ${growthStreak}`,
      subtitle: 'aeroportos com aumento de\nmovimentos.',
      body: slide1Body,
      footnote,
      icon: 'plane-plus',
      airportBars: top13AirportBars,
      dataSource: 'statsim',
    },
    {
      id: 'top-international-pair',
      order: 2,
      shortLabel: 'Par Internacional #1',
      category: 'rotas',
      layout: 'centered',
      header,
      hero: topIntlPair[0],
      subtitle: `é o par internacional mais\npopular com ${intlHubIcao}`,
      body: `{{cyan:${formatIntBR(topIntlPair[1])}}} movimentos foram realizados entre os dois aeroportos.`,
      footnote,
      icon: 'plane-plus',
      dataSource: 'statsim',
    },
    {
      id: 'most-controlled-aerodrome',
      order: 3,
      shortLabel: 'Aeródromo Mais Controlado',
      category: 'atc',
      layout: 'centered',
      header,
      hero: topAdIcao,
      subtitle: 'é o aeródromo mais controlado.',
      body: `${getAirportDisplayName(topAdIcao, customLookup)} também liderou com ampla vantagem o controle de todas as posições do aeródromo, controlado por {{cyan:${formatHoursBR(topAdCurr.del)} horas}} ${colorToken(topAdDelPct, `(${formatPctBR(topAdDelPct)})`)} no DEL, {{cyan:${formatHoursBR(topAdCurr.gnd)} horas}} ${colorToken(topAdGndPct, `(${formatPctBR(topAdGndPct)})`)} no GND e {{cyan:${formatHoursBR(topAdCurr.twr)} horas}} ${colorToken(topAdTwrPct, `(${formatPctBR(topAdTwrPct)})`)} no TWR.`,
      footnote,
      icon: topAdTotalPct >= 0 ? 'headset-plus' : 'headset-minus',
      dataSource: 'statsim',
    },
    {
      id: 'top-tower-outside-se',
      order: 4,
      shortLabel: 'Torre Fora do Sudeste',
      category: 'atc',
      layout: 'centered',
      header,
      hero: topTwrOutIcao,
      subtitle: 'é a torre mais controlada\nfora da região Sudeste.',
      body: `${getAirportDisplayName(topTwrOutIcao, customLookup)} ficou online por {{cyan:${formatHoursBR(topTwrOutHours)}}} horas, ${colorToken(topTwrOutPct, formatPctBR(topTwrOutPct))} ${topTwrOutPct >= 0 ? 'a mais' : 'a menos'} que em ${config.previousYear}.`,
      footnote,
      icon: topTwrOutPct >= 0 ? 'headset-plus' : 'headset-minus',
      dataSource: 'statsim',
    },
    {
      id: 'fastest-growing-airport',
      order: 5,
      shortLabel: 'Maior Crescimento (%)',
      category: 'movimentos',
      layout: 'centered',
      header,
      hero: fastestAirport.icao,
      subtitle: 'é o aeroporto que teve maior\ncrescimento',
      body: `${getAirportDisplayName(fastestAirport.icao, customLookup)} recebeu {{cyan:${formatIntBR(fastestAirport.movements)}}} movimentos, ${colorToken(fastestAirport.pctChange, formatPctBR(fastestAirport.pctChange))} a mais quando comparado com o mesmo período do ano anterior.`,
      footnote,
      icon: 'plane-plus',
      stickerPreview: {
        type: 'poll',
        title: `VOCÊ VOOU EM ${fastestAirport.icao} EM ${config.year}?`,
        options: ['Sim', 'Não', `Não, mas voarei em ${config.year + 1}`],
        headerColor: 'green',
      },
      dataSource: 'statsim',
    },
    {
      id: 'busiest-airport',
      order: 6,
      shortLabel: 'Aeroporto Mais Movimentado',
      category: 'movimentos',
      layout: 'centered',
      header,
      hero: hub.icao,
      subtitle: 'é o aeroporto mais movimentado.',
      body: `Recebendo um total de {{cyan:${formatIntBR(hub.movements)}}} tráfegos, ${hub.pctChange >= 0 ? 'aumentando' : 'reduzindo'} ${colorToken(hub.pctChange, formatPctBR(hub.pctChange))} quando comparado com o mesmo período do ano anterior.`,
      footnote,
      icon: hub.pctChange >= 0 ? 'plane-plus' : 'plane-minus',
      stickerPreview: {
        type: 'poll',
        title: `VOCÊ PASSOU POR ${hub.icao.slice(1)} ESSE ANO?`,
        options: ['Sim', 'Não'],
        headerColor: 'dark',
      },
      dataSource: 'statsim',
    },
    {
      id: 'most-flown-route',
      order: 7,
      shortLabel: 'Rota Mais Voada',
      category: 'rotas',
      layout: 'centered',
      header,
      hero: `${routeOrig}>${routeDest}`,
      subtitle: 'é a rota mais voada.',
      body: routeBody,
      footnote,
      icon: 'plane-plus',
      stickerPreview: {
        type: 'caption',
        title: isPonteAerea ? 'Quem não resiste a uma\nponte aérea?! 🤩' : `Já voou ${routeOrig} → ${routeDest} este ano? ✈️`,
      },
      dataSource: 'statsim',
    },
    {
      id: 'most-controlled-tma',
      order: 8,
      shortLabel: 'Terminal Mais Controlada',
      category: 'atc',
      layout: 'centered',
      header,
      hero: topTmaCode,
      subtitle: 'é a terminal mais controlada.',
      body: `${getTmaDisplayName(topTmaCode)} ficou online por {{cyan:${formatHoursBR(topTmaCurrH)}}} horas, ${topTmaPct >= 0 ? 'um aumento' : 'uma retração'} de ${colorToken(topTmaPct, formatPctBR(topTmaPct))} quando comparado com o mesmo período do ano anterior.`,
      footnote,
      icon: topTmaPct >= 0 ? 'plane-plus' : 'headset-minus',
      dataSource: 'statsim',
    },
    {
      id: 'top-aircraft-hub',
      order: 9,
      shortLabel: 'Aeronave #1 no Hub',
      category: 'frota',
      layout: 'aircraft-bars-photo',
      header,
      hero: getAircraftHeroName(topAircraft.icao),
      subtitle: `é a aeronave mais utilizada\nem voos operados em ${hub.icao}.`,
      body: `O aeroporto mais popular do ano operou {{cyan:${formatIntBR(topAircraft.movements)}}} movimentos com o modelo.`,
      footnote,
      icon: 'plane-plus',
      photoUrl: existingPhoto,
      aircraftBars,
      dataSource: 'statsim',
    },
    {
      id: 'most-controlled-center',
      order: 10,
      shortLabel: 'Centro Mais Controlado',
      category: 'atc',
      layout: 'centered',
      header,
      hero: topCtrCode,
      subtitle: 'é o centro mais controlado.',
      body: `${getFirDisplayName(topCtrCode)} ficou online por {{cyan:${formatHoursBR(topCtrCurrH)}}} horas, representando ${topCtrPct >= 0 ? 'um aumento' : 'uma redução'} de ${colorToken(topCtrPct, formatPctBR(topCtrPct))} quando comparado com o mesmo período do ano anterior.`,
      footnote,
      icon: topCtrPct >= 0 ? 'headset-plus' : 'headset-minus',
      dataSource: 'statsim',
    },
    {
      id: 'avg-movements-per-event',
      order: 11,
      shortLabel: 'Média por Evento',
      category: 'eventos',
      layout: 'centered',
      header,
      hero: formatDecimalBR(avgEvCurr, 2),
      subtitle: 'movimentos em média por evento.',
      body: `Representando ${avgEvPct >= 0 ? 'um aumento' : 'uma redução'} de ${colorToken(avgEvPct, formatPctBR(avgEvPct))} em relação a média do ano anterior, que foi de **${formatDecimalBR(avgEvPrev, 2)}** movimentos por evento. Em ${config.previousYear} foram realizados **${formatIntBR(evCountPrev)} eventos** no total, enquanto em ${config.year} foram **${formatIntBR(evCountCurr)} eventos**.${eventClosingLine}`,
      footnote,
      icon: avgEvPct >= 0 ? 'plane-plus' : 'plane-minus',
      dataSource: eventsSummary.useManualTotals ? 'manual' : 'statsim',
    },
    {
      id: 'total-atc-hours',
      order: 12,
      shortLabel: 'Horas Totais de ATC',
      category: 'atc',
      layout: 'centered',
      header,
      hero: formatIntBR(totalCurrAtcHours),
      subtitle: 'horas de serviço ATC prestado.',
      body: `${totalAtcPct >= 0 ? 'Aumento' : 'Redução'} de ${colorToken(totalAtcPct, formatPctBR(totalAtcPct))} quando comparado com o mesmo período do ano anterior.`,
      footnote,
      icon: totalAtcPct >= 0 ? 'headset-plus' : 'headset-minus',
      stickerPreview: {
        type: 'poll',
        title: 'VOCÊS JÁ TINHAM PERCEBIDO ESSE AUMENTO?',
        options: ['Sim', 'Não'],
        headerColor: 'dark',
      },
      dataSource: 'statsim',
    },
    {
      id: 'total-aerodrome-movements',
      order: 13,
      shortLabel: 'Total de Movimentos',
      category: 'movimentos',
      layout: 'centered',
      header,
      hero: formatIntBR(totalCurrMov),
      subtitle: 'movimentos totais em aeródromos.',
      body: `${totalMovPct >= 0 ? 'Aumento' : 'Redução'} de ${colorToken(totalMovPct, formatPctBR(totalMovPct))} quando comparado com o mesmo período do ano anterior.`,
      footnote,
      icon: totalMovPct >= 0 ? 'plane-plus' : 'plane-minus',
      dataSource: 'statsim',
    },
    {
      id: 'event-movements-growth',
      order: 14,
      shortLabel: 'Crescimento em Eventos',
      category: 'eventos',
      layout: 'centered',
      header,
      hero: formatPctBR(evMovPct),
      subtitle: `de ${evMovPct >= 0 ? 'aumento' : 'redução'} nos movimentos em\neventos comparado ao ano anterior.`,
      body: `Em ${config.previousYear} a divisão computou {{cyan:${formatIntBR(evMovPrev)} movimentos}}, enquanto em ${config.year} registrou ${colorToken(evMovPct, `${formatIntBR(evMovCurr)} movimentos`)}`,
      footnote,
      icon: evMovPct >= 0 ? 'plane-plus' : 'plane-minus',
      dataSource: eventsSummary.useManualTotals ? 'manual' : 'statsim',
    },
    {
      id: 'fastest-growing-tower-se',
      order: 15,
      shortLabel: 'Torre Destaque Sudeste',
      category: 'atc',
      layout: 'centered',
      header,
      hero: fastestSeTwr.icao,
      subtitle: 'é a torre que mais cresceu\npercentualmente na região sudeste',
      body: `${getAirportDisplayName(fastestSeTwr.icao, customLookup)} ficou online por {{cyan:${formatHoursBR(fastestSeTwr.currH)} horas}}, ${colorToken(fastestSeTwr.pct, formatPctBR(fastestSeTwr.pct))} a mais que em ${config.previousYear}, quando registrou apenas ${formatHoursBR(fastestSeTwr.prevH)} ${fastestSeTwr.prevH <= 1.9 ? 'hora' : 'horas'}.`,
      footnote,
      icon: 'headset-plus',
      dataSource: 'statsim',
    },
  ];

  return {
    config,
    eventsSummary,
    slides,
    generatedAt: new Date().toISOString(),
    dataSource: currFlights.length > 0 || currAtc.length > 0 ? 'statsim' : 'mixed',
    diagnostics: {
      currentFlightsCount: currFlights.length,
      previousFlightsCount: prevFlights.length,
      currentAtcSessionsCount: currAtc.length,
      previousAtcSessionsCount: prevAtc.length,
      currentCoveragePct: currCovPct,
      previousCoveragePct: prevCovPct,
      warnings,
    },
  };
}
