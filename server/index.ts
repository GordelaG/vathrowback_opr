import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import fs from 'node:fs';
import path from 'node:path';
import type { DivisionEvent, EventSummaryManual, PeriodConfig, RetrospectivaState } from '../shared/types.ts';
import { formatDateRangeIso } from '../shared/format.ts';
import { createPreset2025State } from '../shared/preset2025.ts';
import { computeEventMovements, computeRetrospectivaFromStatsim } from './analytics.ts';
import {
  deleteDivisionEvent,
  getAppSettings,
  getDb,
  getEventsManualSummary,
  getSavedPeriodConfig,
  listDivisionEvents,
  loadRetrospectivaEdition,
  saveEventsManualSummary,
  savePeriodConfig,
  saveRetrospectivaEdition,
  updateAppSettings,
  upsertDivisionEvent,
} from './db.ts';
import {
  fetchUpcomingVatsimBrzEvents,
  getCoverageSummary,
  getSyncStatus,
  startSync,
  stopSync,
  testStatsimConnection,
} from './statsim.ts';

// Load local .env if present
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (k && !(k in process.env)) {
      process.env[k] = v;
    }
  }
}

getDb();

const app = new Hono();
app.use('/api/*', cors());

app.get('/api/health', (c) => {
  return c.json({ ok: true, time: new Date().toISOString() });
});

// --- SETTINGS ---
app.get('/api/settings', (c) => {
  return c.json(getAppSettings());
});

app.put('/api/settings', async (c) => {
  const body = await c.req.json();
  const updated = updateAppSettings(body);
  return c.json(updated);
});

app.post('/api/settings/test-statsim', async (c) => {
  const result = await testStatsimConnection();
  return c.json(result);
});

// --- STATSIM SYNC & COVERAGE ---
app.get('/api/sync/status', (c) => {
  return c.json(getSyncStatus());
});

app.post('/api/sync/start', async (c) => {
  const body = (await c.req.json()) as {
    ranges?: Array<{ from: string; to: string }>;
    config?: PeriodConfig;
    kind?: 'flights' | 'atc' | 'both';
    force?: boolean;
  };

  let ranges = body.ranges;
  if (!ranges || ranges.length === 0) {
    const cfg = body.config ?? getSavedPeriodConfig();
    ranges = [
      formatDateRangeIso(cfg.previousYear, cfg.startMonth, cfg.startDay, cfg.endMonth, cfg.endDay),
      formatDateRangeIso(cfg.year, cfg.startMonth, cfg.startDay, cfg.endMonth, cfg.endDay),
    ];
  }

  const result = startSync({
    ranges,
    kind: body.kind ?? 'both',
    force: Boolean(body.force),
  });
  return c.json(result);
});

app.post('/api/sync/stop', (c) => {
  stopSync();
  return c.json({ ok: true });
});

app.get('/api/sync/coverage', (c) => {
  const cfg = getSavedPeriodConfig();
  const year = Number(c.req.query('year') ?? cfg.year);
  const startMonth = Number(c.req.query('startMonth') ?? cfg.startMonth);
  const startDay = Number(c.req.query('startDay') ?? cfg.startDay);
  const endMonth = Number(c.req.query('endMonth') ?? cfg.endMonth);
  const endDay = Number(c.req.query('endDay') ?? cfg.endDay);
  const prevYear = year - 1;

  const currR = formatDateRangeIso(year, startMonth, startDay, endMonth, endDay);
  const prevR = formatDateRangeIso(prevYear, startMonth, startDay, endMonth, endDay);

  return c.json({
    current: getCoverageSummary(year, currR.from, currR.to),
    previous: getCoverageSummary(prevYear, prevR.from, prevR.to),
  });
});

// --- RETROSPECTIVA EDITION & ANALYTICS ---
app.get('/api/retrospectiva', (c) => {
  const savedConfig = getSavedPeriodConfig();
  const reqYear = Number(c.req.query('year') ?? savedConfig.year);

  const existing = loadRetrospectivaEdition(reqYear);
  if (existing) {
    return c.json(existing);
  }

  if (reqYear === 2025) {
    const preset = createPreset2025State();
    return c.json(preset);
  }

  const cfg: PeriodConfig = {
    ...savedConfig,
    year: reqYear,
    previousYear: reqYear - 1,
  };
  const evSummary = getEventsManualSummary(reqYear);
  const computed = computeRetrospectivaFromStatsim(cfg, evSummary);
  return c.json(computed);
});

app.post('/api/retrospectiva/recalculate', async (c) => {
  const body = (await c.req.json()) as {
    config: PeriodConfig;
    eventsSummary: EventSummaryManual;
    preserveCustomPhoto?: boolean;
  };
  savePeriodConfig(body.config);
  saveEventsManualSummary(body.config.year, body.eventsSummary);

  const existing = loadRetrospectivaEdition(body.config.year) ?? undefined;
  const computed = computeRetrospectivaFromStatsim(body.config, body.eventsSummary, existing?.slides);
  saveRetrospectivaEdition(computed);
  return c.json(computed);
});

app.post('/api/retrospectiva/preset-2025', (c) => {
  const preset = createPreset2025State();
  savePeriodConfig(preset.config);
  saveEventsManualSummary(2025, preset.eventsSummary);
  saveRetrospectivaEdition(preset);
  return c.json(preset);
});

app.put('/api/retrospectiva/save', async (c) => {
  const state = (await c.req.json()) as RetrospectivaState;
  savePeriodConfig(state.config);
  saveEventsManualSummary(state.config.year, state.eventsSummary);
  saveRetrospectivaEdition(state);
  return c.json({ ok: true, savedAt: new Date().toISOString() });
});

// --- DIVISION EVENTS (for Slides 11 & 14) ---
app.get('/api/events', (c) => {
  const yearParam = c.req.query('year');
  const year = yearParam ? Number(yearParam) : undefined;
  const events = listDivisionEvents(year).map((ev) => ({
    ...ev,
    computedMovements: computeEventMovements(ev),
  }));
  return c.json({ events });
});

app.post('/api/events', async (c) => {
  const body = (await c.req.json()) as DivisionEvent;
  const id = upsertDivisionEvent(body);
  return c.json({ ok: true, id });
});

app.post('/api/events/import-bulk', async (c) => {
  const body = (await c.req.json()) as { events: DivisionEvent[] };
  let imported = 0;
  for (const ev of body.events ?? []) {
    if (!ev.name || !ev.startTime || !ev.endTime) continue;
    upsertDivisionEvent({
      ...ev,
      year: ev.year || new Date(ev.startTime).getUTCFullYear(),
      airports: Array.isArray(ev.airports) ? ev.airports : [],
    });
    imported += 1;
  }
  return c.json({ ok: true, imported });
});

app.post('/api/events/sync-vatsim', async (c) => {
  try {
    const incoming = await fetchUpcomingVatsimBrzEvents();
    let count = 0;
    for (const ev of incoming) {
      upsertDivisionEvent(ev);
      count += 1;
    }
    return c.json({ ok: true, synced: count });
  } catch (err) {
    return c.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 502);
  }
});

app.delete('/api/events/:id', (c) => {
  const id = Number(c.req.param('id'));
  if (Number.isFinite(id)) deleteDivisionEvent(id);
  return c.json({ ok: true });
});

// --- OURAIRPORTS ENRICHMENT (Brazilian ICAOs) ---
app.post('/api/airports/import-ourairports', async (c) => {
  try {
    const url = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
    const res = await fetch(url, { signal: AbortSignal.timeout(45_000) });
    if (!res.ok) throw new Error(`OurAirports HTTP ${res.status}`);
    const csv = await res.text();
    const lines = csv.split(/\r?\n/);

    const ufToRegion: Record<string, string> = {
      SP: 'Sudeste', RJ: 'Sudeste', MG: 'Sudeste', ES: 'Sudeste',
      PR: 'Sul', SC: 'Sul', RS: 'Sul',
      DF: 'Centro-Oeste', GO: 'Centro-Oeste', MT: 'Centro-Oeste', MS: 'Centro-Oeste',
      BA: 'Nordeste', PE: 'Nordeste', CE: 'Nordeste', RN: 'Nordeste', PB: 'Nordeste',
      AL: 'Nordeste', SE: 'Nordeste', PI: 'Nordeste', MA: 'Nordeste',
      AM: 'Norte', PA: 'Norte', RO: 'Norte', AC: 'Norte', RR: 'Norte', AP: 'Norte', TO: 'Norte',
    };

    const parseCsvLine = (line: string): string[] => {
      const out: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur);
      return out;
    };

    const header = parseCsvLine(lines[0] ?? '');
    const idxIdent = header.indexOf('ident');
    const idxName = header.indexOf('name');
    const idxCountry = header.indexOf('iso_country');
    const idxRegion = header.indexOf('iso_region');
    const idxMuni = header.indexOf('municipality');

    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO custom_airports (icao, name, city, uf, region)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(icao) DO UPDATE SET city = excluded.city, uf = excluded.uf, region = excluded.region
    `);

    let imported = 0;
    db.exec('BEGIN');
    try {
      for (let i = 1; i < lines.length; i++) {
        if (!lines[i]) continue;
        const cols = parseCsvLine(lines[i]);
        if (cols[idxCountry] !== 'BR') continue;
        const icao = (cols[idxIdent] ?? '').trim().toUpperCase();
        if (!/^S[BDIJNSW][A-Z0-9]{2}$/.test(icao)) continue;
        const uf = (cols[idxRegion] ?? '').replace('BR-', '').trim().toUpperCase();
        const region = ufToRegion[uf] ?? 'Sudeste';
        const city = (cols[idxMuni] ?? '').trim() || (cols[idxName] ?? icao).trim();
        stmt.run(icao, city, city, uf || 'SP', region);
        imported += 1;
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    return c.json({ ok: true, imported });
  } catch (err) {
    return c.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 502);
  }
});

const port = Number(process.env.PORT ?? 3470);
console.log(`[vatbrz-retrospectiva] API server listening on http://127.0.0.1:${port}`);
serve({ fetch: app.fetch, port });
