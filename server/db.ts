import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  DivisionEvent,
  EventSummaryManual,
  PeriodConfig,
  RetrospectivaState,
} from '../shared/types.ts';
import { DEFAULT_CONFIG_2025, DEFAULT_EVENTS_2025 } from '../shared/preset2025.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'vatbrz.sqlite');

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA cache_size = -64000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS br_flights (
      id INTEGER PRIMARY KEY,
      vatsimid TEXT NOT NULL,
      callsign TEXT,
      departure TEXT,
      destination TEXT,
      aircraft TEXT,
      altitude TEXT,
      departed TEXT,
      arrived TEXT,
      logged_on TEXT NOT NULL,
      utc_date TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_br_flights_date ON br_flights(utc_date);
    CREATE INDEX IF NOT EXISTS idx_br_flights_logged ON br_flights(logged_on);
    CREATE INDEX IF NOT EXISTS idx_br_flights_dep ON br_flights(departure);
    CREATE INDEX IF NOT EXISTS idx_br_flights_dest ON br_flights(destination);

    CREATE TABLE IF NOT EXISTS br_atc_sessions (
      id INTEGER PRIMARY KEY,
      vatsimid TEXT NOT NULL,
      callsign TEXT NOT NULL,
      prefix TEXT NOT NULL,
      facility TEXT NOT NULL,
      rung TEXT NOT NULL,
      logged_on TEXT NOT NULL,
      logged_off TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL,
      utc_date TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_br_atc_date ON br_atc_sessions(utc_date);
    CREATE INDEX IF NOT EXISTS idx_br_atc_rung ON br_atc_sessions(rung);
    CREATE INDEX IF NOT EXISTS idx_br_atc_prefix ON br_atc_sessions(prefix);

    CREATE TABLE IF NOT EXISTS sync_days (
      date TEXT NOT NULL,
      kind TEXT NOT NULL, -- 'flights' | 'atc'
      status TEXT NOT NULL, -- 'pending' | 'running' | 'done' | 'partial' | 'failed'
      records_count INTEGER NOT NULL DEFAULT 0,
      error TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (date, kind)
    );

    CREATE TABLE IF NOT EXISTS division_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT UNIQUE,
      year INTEGER NOT NULL,
      name TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      airports_json TEXT NOT NULL,
      movements_override INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_events_year ON division_events(year);

    CREATE TABLE IF NOT EXISTS retrospectiva_editions (
      year INTEGER PRIMARY KEY,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_airports (
      icao TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      uf TEXT NOT NULL,
      region TEXT NOT NULL
    );
  `);

  _db = db;
  return db;
}

export function getSetting(key: string): string | null {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

export function getStatsimApiKey(): string {
  return (getSetting('statsim_api_key') ?? process.env.STATSIM_API_KEY ?? '').trim();
}

export function getAppSettings(): AppSettings {
  const key = getStatsimApiKey();
  const preview = key
    ? key.length > 8
      ? `${key.slice(0, 4)}••••${key.slice(-4)}`
      : '••••••••'
    : '';
  return {
    hasApiKey: key.length > 0,
    apiKeyPreview: preview,
    apiUrl: (getSetting('statsim_api_url') ?? process.env.STATSIM_API_URL ?? 'https://api.statsim.net/api').replace(/\/$/, ''),
    flightWindowHours: Number(getSetting('statsim_window_hours') ?? process.env.STATSIM_FLIGHT_WINDOW_HOURS ?? 6),
    concurrency: Number(getSetting('statsim_concurrency') ?? 3),
  };
}

export function updateAppSettings(patch: {
  apiKey?: string;
  apiUrl?: string;
  flightWindowHours?: number;
  concurrency?: number;
}): AppSettings {
  if (patch.apiKey !== undefined) {
    setSetting('statsim_api_key', patch.apiKey.trim());
  }
  if (patch.apiUrl !== undefined && patch.apiUrl.trim()) {
    setSetting('statsim_api_url', patch.apiUrl.trim().replace(/\/$/, ''));
  }
  if (patch.flightWindowHours !== undefined) {
    const val = Math.max(1, Math.min(24, Math.round(patch.flightWindowHours)));
    setSetting('statsim_window_hours', String(val));
  }
  if (patch.concurrency !== undefined) {
    const val = Math.max(1, Math.min(8, Math.round(patch.concurrency)));
    setSetting('statsim_concurrency', String(val));
  }
  return getAppSettings();
}

export function getSavedPeriodConfig(): PeriodConfig {
  const raw = getSetting('period_config');
  if (!raw) return { ...DEFAULT_CONFIG_2025 };
  try {
    return { ...DEFAULT_CONFIG_2025, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CONFIG_2025 };
  }
}

export function savePeriodConfig(cfg: PeriodConfig): void {
  setSetting('period_config', JSON.stringify(cfg));
}

export function getEventsManualSummary(year: number): EventSummaryManual {
  const raw = getSetting(`events_manual_${year}`);
  if (raw) {
    try {
      return { ...DEFAULT_EVENTS_2025, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
  }
  if (year === 2025) return { ...DEFAULT_EVENTS_2025 };
  return {
    currentEventsCount: 0,
    currentEventMovements: 0,
    previousEventsCount: 0,
    previousEventMovements: 0,
    useManualTotals: false,
  };
}

export function saveEventsManualSummary(year: number, summary: EventSummaryManual): void {
  setSetting(`events_manual_${year}`, JSON.stringify(summary));
}

export function saveRetrospectivaEdition(state: RetrospectivaState): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO retrospectiva_editions (year, state_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(year) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at
  `).run(state.config.year, JSON.stringify(state), new Date().toISOString());
}

export function loadRetrospectivaEdition(year: number): RetrospectivaState | null {
  const db = getDb();
  const row = db.prepare('SELECT state_json FROM retrospectiva_editions WHERE year = ?').get(year) as
    | { state_json: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.state_json) as RetrospectivaState;
  } catch {
    return null;
  }
}

export function listDivisionEvents(year?: number): DivisionEvent[] {
  const db = getDb();
  const rows = year
    ? (db.prepare('SELECT * FROM division_events WHERE year = ? ORDER BY start_time ASC').all(year) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM division_events ORDER BY start_time DESC').all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: Number(r.id),
    externalId: (r.external_id as string | null) ?? null,
    year: Number(r.year),
    name: String(r.name),
    startTime: String(r.start_time),
    endTime: String(r.end_time),
    airports: JSON.parse(String(r.airports_json || '[]')) as string[],
    movementsOverride: r.movements_override === null || r.movements_override === undefined ? null : Number(r.movements_override),
  }));
}

export function upsertDivisionEvent(ev: DivisionEvent): number {
  const db = getDb();
  const airportsJson = JSON.stringify(ev.airports.map((a) => a.trim().toUpperCase()).filter(Boolean));
  if (ev.id) {
    db.prepare(`
      UPDATE division_events
      SET year = ?, name = ?, start_time = ?, end_time = ?, airports_json = ?, movements_override = ?
      WHERE id = ?
    `).run(ev.year, ev.name, ev.startTime, ev.endTime, airportsJson, ev.movementsOverride ?? null, ev.id);
    return ev.id;
  }
  if (ev.externalId) {
    const existing = db.prepare('SELECT id FROM division_events WHERE external_id = ?').get(ev.externalId) as { id: number } | undefined;
    if (existing) {
      db.prepare(`
        UPDATE division_events
        SET year = ?, name = ?, start_time = ?, end_time = ?, airports_json = ?
        WHERE id = ?
      `).run(ev.year, ev.name, ev.startTime, ev.endTime, airportsJson, existing.id);
      return existing.id;
    }
  }
  const result = db.prepare(`
    INSERT INTO division_events (external_id, year, name, start_time, end_time, airports_json, movements_override)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(ev.externalId ?? null, ev.year, ev.name, ev.startTime, ev.endTime, airportsJson, ev.movementsOverride ?? null);
  return Number(result.lastInsertRowid);
}

export function deleteDivisionEvent(id: number): void {
  const db = getDb();
  db.prepare('DELETE FROM division_events WHERE id = ?').run(id);
}
