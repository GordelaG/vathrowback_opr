import type { PeriodConfig } from './types';
export function formatIntBR(value: number): string { return Math.round(value).toLocaleString('pt-BR'); }
export function formatDecimalBR(value: number, decimals = 2): string { return value.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }); }
export function formatHoursBR(value: number): string { return formatDecimalBR(value, 1).replace(/,0$/, ''); }
export function formatPctBR(value: number): string { return `${Math.abs(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`; }
export function displayDate(iso: string): string { return iso.split('-').reverse().join('/'); }
export function formatFootnote(config: PeriodConfig): string {
  const period = config.startDate && config.endDate ? `${displayDate(config.startDate)} a ${displayDate(config.endDate)}` : String(config.year);
  return `${period} · Fonte: ${config.sourceLabel}`;
}
