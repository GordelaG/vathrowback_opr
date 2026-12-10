import type { PeriodConfig } from './types';

export function formatIntBR(value: number): string {
  return Math.round(value).toLocaleString('pt-BR');
}

export function formatDecimalBR(value: number, decimals = 2): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatHoursBR(hours: number): string {
  if (hours >= 10) {
    return formatIntBR(hours);
  }
  return formatDecimalBR(hours, 1).replace(/,0$/, '');
}

export function formatPctBR(pct: number): string {
  return `${formatDecimalBR(Math.abs(pct), 2)}%`;
}

export function calcPctChange(current: number, previous: number): number {
  if (previous <= 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

export function formatFootnote(config: PeriodConfig): string {
  const startDay = config.startDay === 1 ? '1º' : String(config.startDay);
  const endDay = config.endDay === 1 ? '1º' : String(config.endDay);
  return `Dados obtidos entre ${startDay}/${config.startMonth} e ${endDay}/${config.endMonth} de ${config.previousYear} e ${config.year}. Fonte: ${config.sourceLabel}`;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateRangeIso(year: number, startMonth: number, startDay: number, endMonth: number, endDay: number): { from: string; to: string } {
  return {
    from: `${year}-${pad2(startMonth)}-${pad2(startDay)}`,
    to: `${year}-${pad2(endMonth)}-${pad2(endDay)}`,
  };
}
