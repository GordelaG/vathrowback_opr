import type {
  AppSettings,
  CoverageSummary,
  DivisionEvent,
  EventSummaryManual,
  PeriodConfig,
  RetrospectivaState,
  SyncStatus,
} from '@shared/types';
import {
  calcPctChange,
  formatDecimalBR,
  formatFootnote,
  formatIntBR,
  formatPctBR,
} from '@shared/format';
import { createPreset2025State } from '@shared/preset2025';
import { assetUrl } from './assets';

const STORAGE_STATE_KEY = 'vatbrz_retrospectiva_state_v1';
const STORAGE_API_BASE_KEY = 'vatbrz_api_base_url';

export type RuntimeMode = 'backend' | 'static';

let detectedMode: RuntimeMode | null = null;

export function getConfiguredApiBase(): string {
  try {
    return (localStorage.getItem(STORAGE_API_BASE_KEY) ?? '').trim().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function setConfiguredApiBase(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(STORAGE_API_BASE_KEY, clean);
    else localStorage.removeItem(STORAGE_API_BASE_KEY);
    detectedMode = null;
  } catch {
    // ignore
  }
}

function apiUrl(endpoint: string): string {
  const customBase = getConfiguredApiBase();
  return customBase ? `${customBase}${endpoint}` : endpoint;
}

export async function detectRuntimeMode(force = false): Promise<RuntimeMode> {
  if (detectedMode && !force) return detectedMode;
  try {
    const res = await fetch(apiUrl('/api/health'), {
      signal: AbortSignal.timeout(1800),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean };
      if (json?.ok) {
        detectedMode = 'backend';
        return 'backend';
      }
    }
  } catch {
    // Expected on GitHub Pages static deployment
  }
  detectedMode = 'static';
  return 'static';
}

export function getRuntimeMode(): RuntimeMode {
  return detectedMode ?? 'static';
}

function saveStateLocally(state: RetrospectivaState): void {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
  } catch {
    // localStorage quota exceeded (e.g. very large embedded photo)
  }
}

function loadStateLocally(): RetrospectivaState | null {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RetrospectivaState;
  } catch {
    return null;
  }
}

async function loadStaticPublishedJson(): Promise<RetrospectivaState | null> {
  try {
    const res = await fetch(assetUrl('data/retrospectiva.json'), {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    return (await res.json()) as RetrospectivaState;
  } catch {
    return null;
  }
}

/**
 * Client-side recalculation for GitHub Pages static mode:
 * updates edition headers, footnotes, and recalculates Events slides (11 & 14) cleanly.
 */
function applyStaticRecalculation(
  current: RetrospectivaState,
  config: PeriodConfig,
  eventsSummary: EventSummaryManual,
): RetrospectivaState {
  const header = `Retrospectiva ${config.year}`;
  const footnote = formatFootnote(config);

  const avgCurr = eventsSummary.currentEventsCount > 0
    ? eventsSummary.currentEventMovements / eventsSummary.currentEventsCount
    : 0;
  const avgPrev = eventsSummary.previousEventsCount > 0
    ? eventsSummary.previousEventMovements / eventsSummary.previousEventsCount
    : 0;
  const avgPct = calcPctChange(avgCurr, avgPrev);
  const evMovPct = calcPctChange(eventsSummary.currentEventMovements, eventsSummary.previousEventMovements);
  const colorTok = (pct: number, txt: string) => (pct >= 0 ? `{{yellow:${txt}}}` : `{{red:${txt}}}`);

  const closing =
    eventsSummary.currentEventMovements >= eventsSummary.previousEventMovements &&
    eventsSummary.currentEventsCount < eventsSummary.previousEventsCount
      ? ' Mais tráfegos em menos eventos.'
      : eventsSummary.currentEventMovements >= eventsSummary.previousEventMovements
        ? ' Mais tráfegos movimentando a divisão.'
        : '';

  const slides = current.slides.map((s) => {
    if (s.id === 'avg-movements-per-event') {
      return {
        ...s,
        header,
        footnote,
        hero: formatDecimalBR(avgCurr, 2),
        body: `Representando ${avgPct >= 0 ? 'um aumento' : 'uma redução'} de ${colorTok(avgPct, formatPctBR(avgPct))} em relação a média do ano anterior, que foi de **${formatDecimalBR(avgPrev, 2)}** movimentos por evento. Em ${config.previousYear} foram realizados **${formatIntBR(eventsSummary.previousEventsCount)} eventos** no total, enquanto em ${config.year} foram **${formatIntBR(eventsSummary.currentEventsCount)} eventos**.${closing}`,
        icon: (avgPct >= 0 ? 'plane-plus' : 'plane-minus') as typeof s.icon,
      };
    }
    if (s.id === 'event-movements-growth') {
      return {
        ...s,
        header,
        footnote,
        hero: formatPctBR(evMovPct),
        subtitle: `de ${evMovPct >= 0 ? 'aumento' : 'redução'} nos movimentos em\neventos comparado ao ano anterior.`,
        body: `Em ${config.previousYear} a divisão computou {{cyan:${formatIntBR(eventsSummary.previousEventMovements)} movimentos}}, enquanto em ${config.year} registrou ${colorTok(evMovPct, `${formatIntBR(eventsSummary.currentEventMovements)} movimentos`)}`,
        icon: (evMovPct >= 0 ? 'plane-plus' : 'plane-minus') as typeof s.icon,
      };
    }
    return { ...s, header, footnote };
  });

  const next: RetrospectivaState = {
    ...current,
    config,
    eventsSummary,
    slides,
    generatedAt: new Date().toISOString(),
  };
  saveStateLocally(next);
  return next;
}

async function request<T>(endpoint: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(endpoint), {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(txt || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  detectMode: detectRuntimeMode,
  getMode: getRuntimeMode,
  getApiBase: getConfiguredApiBase,
  setApiBase: setConfiguredApiBase,

  getSettings: async (): Promise<AppSettings> => {
    if ((await detectRuntimeMode()) === 'static') {
      return {
        hasApiKey: false,
        apiKeyPreview: '',
        apiUrl: 'https://api.statsim.net/api',
        flightWindowHours: 6,
        concurrency: 3,
      };
    }
    return request<AppSettings>('/api/settings');
  },

  updateSettings: (patch: { apiKey?: string; apiUrl?: string; flightWindowHours?: number; concurrency?: number }) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(patch) }),

  testStatsim: () =>
    request<{ ok: boolean; message: string; sampleCount?: number }>('/api/settings/test-statsim', { method: 'POST' }),

  getSyncStatus: async (): Promise<SyncStatus> => {
    if ((await detectRuntimeMode()) === 'static') {
      return {
        running: false,
        kind: null,
        totalDays: 0,
        completedDays: 0,
        failedDays: 0,
        currentDate: null,
        flightsDownloaded: 0,
        atcSessionsDownloaded: 0,
        startedAt: null,
        lastError: null,
        logs: [],
      };
    }
    return request<SyncStatus>('/api/sync/status');
  },

  startSync: (payload: { config: PeriodConfig; kind: 'flights' | 'atc' | 'both'; force?: boolean }) =>
    request<{ started: boolean; message: string; queuedDays: number }>('/api/sync/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  stopSync: () => request<{ ok: boolean }>('/api/sync/stop', { method: 'POST' }),

  getCoverage: async (cfg: PeriodConfig): Promise<{ current: CoverageSummary | null; previous: CoverageSummary | null }> => {
    if ((await detectRuntimeMode()) === 'static') {
      return { current: null, previous: null };
    }
    const q = new URLSearchParams({
      year: String(cfg.year),
      startMonth: String(cfg.startMonth),
      startDay: String(cfg.startDay),
      endMonth: String(cfg.endMonth),
      endDay: String(cfg.endDay),
    });
    return request<{ current: CoverageSummary; previous: CoverageSummary }>(`/api/sync/coverage?${q.toString()}`);
  },

  getRetrospectiva: async (year?: number): Promise<RetrospectivaState> => {
    if ((await detectRuntimeMode()) === 'backend') {
      return request<RetrospectivaState>(year ? `/api/retrospectiva?year=${year}` : '/api/retrospectiva');
    }
    const local = loadStateLocally();
    if (local) return local;
    const published = await loadStaticPublishedJson();
    if (published) return published;
    return createPreset2025State();
  },

  recalculate: async (
    config: PeriodConfig,
    eventsSummary: EventSummaryManual,
    currentState?: RetrospectivaState,
  ): Promise<RetrospectivaState> => {
    if ((await detectRuntimeMode()) === 'backend') {
      return request<RetrospectivaState>('/api/retrospectiva/recalculate', {
        method: 'POST',
        body: JSON.stringify({ config, eventsSummary }),
      });
    }
    const base = currentState ?? loadStateLocally() ?? createPreset2025State();
    return applyStaticRecalculation(base, config, eventsSummary);
  },

  loadPreset2025: async (): Promise<RetrospectivaState> => {
    if ((await detectRuntimeMode()) === 'backend') {
      return request<RetrospectivaState>('/api/retrospectiva/preset-2025', { method: 'POST' });
    }
    const preset = createPreset2025State();
    saveStateLocally(preset);
    return preset;
  },

  saveRetrospectiva: async (state: RetrospectivaState): Promise<{ ok: boolean; savedAt: string }> => {
    saveStateLocally(state);
    if ((await detectRuntimeMode()) === 'backend') {
      return request<{ ok: boolean; savedAt: string }>('/api/retrospectiva/save', {
        method: 'PUT',
        body: JSON.stringify(state),
      });
    }
    return { ok: true, savedAt: new Date().toISOString() };
  },

  listEvents: async (year?: number): Promise<{ events: DivisionEvent[] }> => {
    if ((await detectRuntimeMode()) === 'static') {
      return { events: [] };
    }
    return request<{ events: DivisionEvent[] }>(year ? `/api/events?year=${year}` : '/api/events');
  },

  saveEvent: (ev: DivisionEvent) =>
    request<{ ok: boolean; id: number }>('/api/events', { method: 'POST', body: JSON.stringify(ev) }),

  importEventsBulk: (events: DivisionEvent[]) =>
    request<{ ok: boolean; imported: number }>('/api/events/import-bulk', {
      method: 'POST',
      body: JSON.stringify({ events }),
    }),

  syncVatsimEvents: () =>
    request<{ ok: boolean; synced?: number; error?: string }>('/api/events/sync-vatsim', { method: 'POST' }),

  deleteEvent: (id: number) => request<{ ok: boolean }>(`/api/events/${id}`, { method: 'DELETE' }),

  importOurAirports: () =>
    request<{ ok: boolean; imported?: number; error?: string }>('/api/airports/import-ourairports', { method: 'POST' }),
};
