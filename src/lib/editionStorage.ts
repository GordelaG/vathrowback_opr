import type { RetrospectivaState } from '../../shared/types';
const KEY = 'vatbrz_retrospectiva_pdf_v2';
const MAX_JSON_BYTES = 20 * 1024 * 1024;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: Record<string, unknown>, keys: string[]) => keys.every(k => typeof v[k] === 'string');
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function validateEdition(input: unknown): RetrospectivaState {
  if (!isRecord(input) || input.schemaVersion !== 2 || !isRecord(input.config) || !Array.isArray(input.slides) || !input.slides.length || input.slides.length > 30) throw new Error('Backup inválido. Use um JSON exportado pela versão de importação de PDFs.');
  const c = input.config;
  if (!Number.isInteger(c.year) || Number(c.year) < 2000 || Number(c.year) > 2100 || !strings(c, ['startDate', 'endDate', 'sourceLabel'])) throw new Error('O backup contém um período inválido.');
  const ids = new Set<string>();
  for (const slide of input.slides) {
    if (!isRecord(slide) || !strings(slide, ['id','shortLabel','header','hero','subtitle','body','footnote']) || !finite(slide.order)) throw new Error('O backup contém um card inválido.');
    if (ids.has(String(slide.id))) throw new Error('O backup contém cards duplicados.');
    ids.add(String(slide.id));
    if (!['centered','airport-bars','aircraft-bars-photo'].includes(String(slide.layout)) || !['plane-plus','plane-minus','headset-plus','headset-minus'].includes(String(slide.icon)) || !['ready','pending'].includes(String(slide.status)) || !['pdf','manual','empty'].includes(String(slide.dataSource))) throw new Error('O backup contém um formato de card desconhecido.');
    if (!Array.isArray(slide.missingData) || !slide.missingData.every(v => typeof v === 'string') || !Array.isArray(slide.sources)) throw new Error('O backup não contém as referências dos cards.');
    for (const source of slide.sources) if (!isRecord(source) || !strings(source, ['reportId','fileName','label']) || !finite(source.page) || !finite(source.confidence)) throw new Error('Referência de origem inválida.');
    if (slide.photoUrl !== undefined && (typeof slide.photoUrl !== 'string' || !/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,|\/?assets\/)/i.test(slide.photoUrl))) throw new Error('A foto de um card tem um endereço inválido.');
    for (const key of ['airportBars','aircraftBars']) {
      if (slide[key] === undefined) continue;
      if (!Array.isArray(slide[key]) || slide[key].length > 13 || !slide[key].every((bar: unknown) => isRecord(bar) && typeof bar.icao === 'string' && finite(bar.movements) && bar.movements >= 0 && (bar.pctChange === undefined || finite(bar.pctChange)))) throw new Error('Gráfico inválido no backup.');
    }
  }
  if (input.import !== undefined && (!isRecord(input.import) || !Array.isArray(input.import.reports) || typeof input.import.reviewed !== 'boolean')) throw new Error('Metadados de importação inválidos.');
  return input as unknown as RetrospectivaState;
}
export function parseEditionJson(raw: string): RetrospectivaState {
  if (raw.length > MAX_JSON_BYTES) throw new Error('O backup excede 20 MB.');
  try { return validateEdition(JSON.parse(raw)); } catch (err) { if (err instanceof SyntaxError) throw new Error('O arquivo não é um JSON válido.'); throw err; }
}
export function loadEdition(): RetrospectivaState | null { const raw = localStorage.getItem(KEY); return raw ? parseEditionJson(raw) : null; }
export function saveEditionLocally(state: RetrospectivaState): void {
  try { localStorage.setItem(KEY, JSON.stringify(validateEdition(state))); } catch (err) {
    if (err instanceof DOMException && /quota/i.test(err.name)) throw new Error('O armazenamento do navegador está cheio. Exporte o backup JSON ou use uma foto menor.');
    throw err;
  }
}
