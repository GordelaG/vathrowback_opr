import type { BaseSlide, EditionMeta, InfographicSlide } from './types';

export function formatIntBR(value: number): string {
  return Math.round(Number.isFinite(value) ? value : 0).toLocaleString('pt-BR');
}

export function formatDecimalBR(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatHoursBR(value: number, forceDecimal = true): string {
  const formatted = formatDecimalBR(value, 1);
  return forceDecimal ? `${formatted}h` : `${formatted.replace(/,0$/, '')}h`;
}

export function formatPctBR(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).replace(/,0$/, '')}%`;
}

export function formatFooterLine(
  meta: EditionMeta,
  slide?: Pick<BaseSlide, 'periodOverride' | 'sourceOverride' | 'footerOverride'>,
): string {
  if (slide?.footerOverride?.trim()) {
    return slide.footerOverride.trim();
  }
  const period = slide?.periodOverride?.trim() || meta.periodLabel.trim() || String(meta.year);
  const source = slide?.sourceOverride?.trim() || meta.sourceLabel.trim() || 'VATSIM Brasil';
  return `Dados de ${period} · Fonte: ${source}`;
}

export function slideExportFilename(slide: InfographicSlide): string {
  const num = String(slide.order).padStart(2, '0');
  const slug = slide.slug.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  return `${num}-${slug}.png`;
}

export function slideSummaryBadge(slide: InfographicSlide): string {
  switch (slide.kind) {
    case 'cover':
      return slide.cadenceKicker.trim() || 'Dia 1 ao Dia 5';
    case 'panorama':
      return `${formatIntBR(slide.totalMovements)} mov.`;
    case 'top-airports':
      return slide.airports[0] ? `${slide.airports[0].icao} · ${formatIntBR(slide.airports[0].movements)}` : 'Top aeroportos';
    case 'flight-network':
      return `${formatIntBR(slide.domesticFlights + slide.internationalFlights)} voos`;
    case 'top-routes':
      return `${slide.bridge.from}⇄${slide.bridge.to}`;
    case 'pilots-fleet':
      return `${formatIntBR(slide.totalPilots)} pilotos`;
    case 'atc-ranking':
      return slide.positions[0] ? `${slide.positions[0].callsign} · ${formatHoursBR(slide.positions[0].hours)}` : 'ATC';
    case 'airspace-layers':
      return `${slide.ctr.callsign.slice(0, 4)} · ${slide.app.callsign.slice(0, 4)} · ${slide.aerodrome.icao}`;
    case 'prime-time':
      return `Pico ${formatPctBR(slide.peakCoveragePct, 0)}`;
    case 'team':
      return `${slide.newControllers} novos ATCs`;
    case 'peak-records':
      return `Recorde ${formatIntBR(slide.movRecord.value)} mov.`;
    case 'training':
      return `${formatIntBR(slide.promotionsTotal)} promoções · ${formatPctBR(slide.approvalRatePct, 0)}`;
    case 'closing':
      return 'Comunidade & Staff';
  }
}
