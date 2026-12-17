import { createDefaultEdition } from '@shared/defaultEdition';
import type { InfographicSlide, StudioEdition } from '@shared/types';

const STORAGE_KEY = 'vatbrz_infografico_studio_v3';

const VALID_KINDS = new Set<InfographicSlide['kind']>([
  'cover',
  'panorama',
  'top-airports',
  'flight-network',
  'top-routes',
  'pilots-fleet',
  'atc-ranking',
  'airspace-layers',
  'prime-time',
  'team',
  'peak-records',
  'training',
  'closing',
]);

export function validateEdition(raw: unknown): StudioEdition {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup inválido: o arquivo não contém um objeto de edição.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 3) {
    throw new Error('Backup incompatível: esperado formato de infográficos v3.');
  }
  const meta = obj.meta as Record<string, unknown> | undefined;
  if (!meta || typeof meta.year !== 'number' || !Number.isInteger(meta.year) || meta.year < 2000 || meta.year > 2100) {
    throw new Error('Backup inválido: ano da edição fora do intervalo permitido.');
  }
  if (typeof meta.periodLabel !== 'string' || typeof meta.sourceLabel !== 'string') {
    throw new Error('Backup inválido: período ou fonte ausentes.');
  }
  if (!Array.isArray(obj.slides) || obj.slides.length === 0) {
    throw new Error('Backup inválido: lista de infográficos ausente ou vazia.');
  }
  for (const item of obj.slides) {
    const s = item as Record<string, unknown>;
    if (!s || typeof s.id !== 'string' || typeof s.slug !== 'string' || typeof s.kind !== 'string' || !VALID_KINDS.has(s.kind as InfographicSlide['kind'])) {
      throw new Error('Backup inválido: tipo de infográfico não reconhecido.');
    }
  }
  return structuredClone(raw as StudioEdition);
}

export function parseEditionJson(text: string): StudioEdition {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('O arquivo selecionado não é um JSON válido.');
  }
  return validateEdition(parsed);
}

export function loadEditionLocally(): StudioEdition {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return createDefaultEdition();
    const restored = parseEditionJson(saved);
    const defaults = createDefaultEdition();
    const savedById = new Map(restored.slides.map((s) => [s.id, s]));
    const merged: InfographicSlide[] = defaults.slides.map((defSlide) => {
      const existing = savedById.get(defSlide.id);
      if (!existing) return defSlide;
      return {
        ...existing,
        scheduleDay: typeof existing.scheduleDay === 'number' && existing.scheduleDay >= 1 ? existing.scheduleDay : defSlide.scheduleDay,
        scheduleLabel: typeof existing.scheduleLabel === 'string' && existing.scheduleLabel.trim() ? existing.scheduleLabel : defSlide.scheduleLabel,
      };
    });
    for (const extra of restored.slides) {
      if (!defaults.slides.some((d) => d.id === extra.id)) {
        merged.push({
          ...extra,
          scheduleDay: typeof extra.scheduleDay === 'number' && extra.scheduleDay >= 1 ? extra.scheduleDay : 5,
          scheduleLabel: typeof extra.scheduleLabel === 'string' && extra.scheduleLabel.trim() ? extra.scheduleLabel : 'Extra',
        });
      }
    }
    restored.slides = merged.map((s, idx) => ({ ...s, order: idx + 1 }));
    return restored;
  } catch {
    return createDefaultEdition();
  }
}

export function saveEditionLocally(edition: StudioEdition): void {
  const payload: StudioEdition = {
    ...edition,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export function clearLocalEdition(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage restrictions
  }
}
