import type { CoverageSummary, DayCoverage, SyncStatus } from '../shared/types.ts';
import {
  isBrazilianAtcCallsign,
  isBrazilianIcao,
  normalizeAircraftIcao,
  parseBrazilianAtcCallsign,
} from './data/br-aviation.ts';
import { getAppSettings, getDb, getStatsimApiKey } from './db.ts';

interface StatsimFlightDto {
  id: number | string;
  vatsimid?: string | number;
  callsign?: string;
  departure?: string;
  destination?: string;
  aircraft?: string;
  altitude?: string;
  departed?: string | null;
  arrived?: string | null;
  loggedOn?: string;
}

interface StatsimAtcSessionDto {
  id: number | string;
  vatsimid?: string | number;
  callsign?: string;
  loggedOn?: string;
  loggedOff?: string;
}

const REQUEST_TIMEOUT_MS = 90_000;
const MAX_RETRIES = 3;

let abortController: AbortController | null = null;

const syncState: SyncStatus = {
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

function addLog(level: 'info' | 'warn' | 'error', message: string): void {
  syncState.logs.unshift({
    at: new Date().toISOString(),
    level,
    message,
  });
  if (syncState.logs.length > 80) {
    syncState.logs.length = 80;
  }
}

export function getSyncStatus(): SyncStatus {
  return { ...syncState, logs: [...syncState.logs] };
}

export function stopSync(): void {
  if (abortController) {
    abortController.abort();
    addLog('warn', 'Sincronização interrompida pelo usuário.');
  }
}

async function fetchStatsimJson<T>(endpoint: string, params: Record<string, string>, signal?: AbortSignal): Promise<T | null> {
  const settings = getAppSettings();
  const apiKey = getStatsimApiKey();
  if (!apiKey) {
    throw new Error('STATSIM_API_KEY não configurada. Crie uma chave em https://statsim.net/api-keys e salve nas configurações.');
  }

  const url = new URL(`${settings.apiUrl}${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  let lastErr: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    if (signal?.aborted) throw new Error('ABORTED');

    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-API-Key': apiKey,
          Accept: 'application/json',
        },
        signal: combinedSignal,
      });

      // Exactly like vathrowback's StatsimService.php: StatSim returns 404 when a window has 0 records.
      if (response.status === 404) {
        return null;
      }

      if (response.status === 401 || response.status === 403) {
        throw new Error(`Chave API StatSim inválida ou não autorizada (HTTP ${response.status}).`);
      }

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`StatSim HTTP ${response.status}: ${body.slice(0, 180)}`);
      }

      return (await response.json()) as T;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message === 'ABORTED' || signal?.aborted) throw new Error('ABORTED');
      if (message.includes('Chave API StatSim inválida')) throw err;

      lastErr = err instanceof Error ? err : new Error(message);
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, attempt * 2000));
      }
    }
  }

  throw lastErr ?? new Error('Erro desconhecido ao consultar StatSim.');
}

export async function testStatsimConnection(): Promise<{ ok: boolean; message: string; sampleCount?: number }> {
  const now = new Date();
  const to = new Date(now.getTime() - 24 * 3600 * 1000);
  const from = new Date(to.getTime() - 2 * 3600 * 1000);

  try {
    const res = await fetchStatsimJson<StatsimAtcSessionDto[]>('/Atcsessions/Dates', {
      from: from.toISOString(),
      to: to.toISOString(),
    });
    const count = Array.isArray(res) ? res.length : 0;
    return {
      ok: true,
      message: `Conexão autenticada com sucesso! (${count} sessões ATC retornadas na janela de teste de 2h).`,
      sampleCount: count,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

function enumerateDays(fromDate: string, toDate: string): string[] {
  const days: string[] = [];
  const start = new Date(`${fromDate}T00:00:00Z`);
  const todayUtc = new Date();
  todayUtc.setUTCHours(23, 59, 59, 999);
  const endRaw = new Date(`${toDate}T00:00:00Z`);
  const end = endRaw > todayUtc ? new Date(Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), todayUtc.getUTCDate())) : endRaw;

  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function isDayFullyInPast(dateStr: string): boolean {
  const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);
  return endOfDay.getTime() < Date.now();
}

function setDaySyncState(date: string, kind: 'flights' | 'atc', status: string, count: number, error: string | null): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO sync_days (date, kind, status, records_count, error, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(date, kind) DO UPDATE SET
      status = excluded.status,
      records_count = excluded.records_count,
      error = excluded.error,
      updated_at = excluded.updated_at
  `).run(date, kind, status, count, error, new Date().toISOString());
}

async function downloadFlightsForDay(dateStr: string, windowHours: number, signal: AbortSignal): Promise<number> {
  setDaySyncState(dateStr, 'flights', 'running', 0, null);
  const db = getDb();

  const dayStartMs = Date.parse(`${dateStr}T00:00:00Z`);
  const dayEndMs = Date.parse(`${dateStr}T23:59:59Z`);
  const stepMs = windowHours * 3600 * 1000;

  const upsertStmt = db.prepare(`
    INSERT INTO br_flights (id, vatsimid, callsign, departure, destination, aircraft, altitude, departed, arrived, logged_on, utc_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      vatsimid = excluded.vatsimid,
      callsign = excluded.callsign,
      departure = excluded.departure,
      destination = excluded.destination,
      aircraft = excluded.aircraft,
      altitude = excluded.altitude,
      departed = excluded.departed,
      arrived = excluded.arrived,
      logged_on = excluded.logged_on,
      utc_date = excluded.utc_date
  `);

  const seenIds = new Set<number>();

  for (let cur = dayStartMs; cur <= dayEndMs; cur += stepMs) {
    if (signal.aborted) throw new Error('ABORTED');
    const winEnd = Math.min(cur + stepMs - 1000, dayEndMs);
    const fromIso = new Date(cur).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const toIso = new Date(winEnd).toISOString().replace(/\.\d{3}Z$/, 'Z');

    const rows = (await fetchStatsimJson<StatsimFlightDto[]>('/Flights/Dates', { from: fromIso, to: toIso }, signal)) ?? [];

    // Filter immediately to Brazilian flights only (dep OR dest in Brazil) to keep SQLite compact and blazing fast!
    const brRows = rows.filter((f) => {
      if (!f || f.id == null || !f.loggedOn) return false;
      return isBrazilianIcao(f.departure) || isBrazilianIcao(f.destination);
    });

    if (brRows.length > 0) {
      db.exec('BEGIN');
      try {
        for (const f of brRows) {
          const id = Number(f.id);
          if (!Number.isFinite(id)) continue;
          const loggedOn = String(f.loggedOn);
          const utcDate = loggedOn.slice(0, 10);
          const dep = f.departure ? f.departure.trim().toUpperCase() : null;
          const dest = f.destination ? f.destination.trim().toUpperCase() : null;
          const aircraft = normalizeAircraftIcao(f.aircraft);

          upsertStmt.run(
            id,
            String(f.vatsimid ?? ''),
            f.callsign ? f.callsign.trim().toUpperCase() : null,
            dep,
            dest,
            aircraft,
            f.altitude ? String(f.altitude) : null,
            f.departed ?? null,
            f.arrived ?? null,
            loggedOn,
            utcDate,
          );
          seenIds.add(id);
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  }

  const finalStatus = isDayFullyInPast(dateStr) ? 'done' : 'partial';
  setDaySyncState(dateStr, 'flights', finalStatus, seenIds.size, null);
  return seenIds.size;
}

async function downloadAtcForDay(dateStr: string, signal: AbortSignal): Promise<number> {
  setDaySyncState(dateStr, 'atc', 'running', 0, null);
  const db = getDb();

  const fromIso = `${dateStr}T00:00:00Z`;
  const toIso = `${dateStr}T23:59:59Z`;

  const rows = (await fetchStatsimJson<StatsimAtcSessionDto[]>('/Atcsessions/Dates', { from: fromIso, to: toIso }, signal)) ?? [];

  const upsertStmt = db.prepare(`
    INSERT INTO br_atc_sessions (id, vatsimid, callsign, prefix, facility, rung, logged_on, logged_off, duration_seconds, utc_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      vatsimid = excluded.vatsimid,
      callsign = excluded.callsign,
      prefix = excluded.prefix,
      facility = excluded.facility,
      rung = excluded.rung,
      logged_on = excluded.logged_on,
      logged_off = excluded.logged_off,
      duration_seconds = excluded.duration_seconds,
      utc_date = excluded.utc_date
  `);

  const seenIds = new Set<number>();

  const brSessions = rows.filter((s) => s && s.id != null && s.loggedOn && s.loggedOff && isBrazilianAtcCallsign(s.callsign));

  if (brSessions.length > 0) {
    db.exec('BEGIN');
    try {
      for (const s of brSessions) {
        const parsed = parseBrazilianAtcCallsign(s.callsign);
        if (!parsed) continue;
        const id = Number(s.id);
        const onMs = Date.parse(String(s.loggedOn));
        const offMs = Date.parse(String(s.loggedOff));
        if (!Number.isFinite(id) || !Number.isFinite(onMs) || !Number.isFinite(offMs) || offMs <= onMs) continue;

        const durationSec = Math.round((offMs - onMs) / 1000);
        // Guard against corrupt 48h+ ghost sessions
        if (durationSec <= 0 || durationSec > 36 * 3600) continue;

        const utcDate = String(s.loggedOn).slice(0, 10);

        upsertStmt.run(
          id,
          String(s.vatsimid ?? ''),
          String(s.callsign).trim().toUpperCase(),
          parsed.prefix,
          parsed.facility,
          parsed.rung,
          String(s.loggedOn),
          String(s.loggedOff),
          durationSec,
          utcDate,
        );
        seenIds.add(id);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  const finalStatus = isDayFullyInPast(dateStr) ? 'done' : 'partial';
  setDaySyncState(dateStr, 'atc', finalStatus, seenIds.size, null);
  return seenIds.size;
}

export function startSync(options: {
  ranges: Array<{ from: string; to: string }>;
  kind: 'flights' | 'atc' | 'both';
  force?: boolean;
}): { started: boolean; message: string; queuedDays: number } {
  if (syncState.running) {
    return { started: false, message: 'Já existe uma sincronização em andamento.', queuedDays: 0 };
  }

  const apiKey = getStatsimApiKey();
  if (!apiKey) {
    return { started: false, message: 'Configure sua STATSIM_API_KEY antes de iniciar a sincronização.', queuedDays: 0 };
  }

  const settings = getAppSettings();
  const db = getDb();

  const allDaysSet = new Set<string>();
  for (const r of options.ranges) {
    for (const d of enumerateDays(r.from, r.to)) {
      allDaysSet.add(d);
    }
  }
  const allDays = Array.from(allDaysSet).sort();

  const existingDone = new Set<string>();
  if (!options.force) {
    const rows = db.prepare("SELECT date, kind FROM sync_days WHERE status = 'done'").all() as Array<{ date: string; kind: string }>;
    for (const r of rows) {
      existingDone.add(`${r.date}:${r.kind}`);
    }
  }

  const tasks: Array<{ date: string; kind: 'flights' | 'atc' }> = [];
  for (const date of allDays) {
    if ((options.kind === 'atc' || options.kind === 'both') && !existingDone.has(`${date}:atc`)) {
      tasks.push({ date, kind: 'atc' });
    }
    if ((options.kind === 'flights' || options.kind === 'both') && !existingDone.has(`${date}:flights`)) {
      tasks.push({ date, kind: 'flights' });
    }
  }

  if (tasks.length === 0) {
    return { started: false, message: 'Todos os dias selecionados já estão sincronizados! Use "Forçar re-download" se desejar atualizar.', queuedDays: 0 };
  }

  abortController = new AbortController();
  const signal = abortController.signal;

  syncState.running = true;
  syncState.kind = options.kind;
  syncState.totalDays = tasks.length;
  syncState.completedDays = 0;
  syncState.failedDays = 0;
  syncState.currentDate = tasks[0].date;
  syncState.flightsDownloaded = 0;
  syncState.atcSessionsDownloaded = 0;
  syncState.startedAt = new Date().toISOString();
  syncState.lastError = null;
  syncState.logs = [];
  addLog('info', `Iniciando sincronização StatSim: ${tasks.length} tarefas (${options.kind}), ${settings.concurrency} workers paralelos.`);

  const concurrency = Math.max(1, Math.min(8, settings.concurrency));
  const windowHours = Math.max(1, Math.min(24, settings.flightWindowHours));

  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < tasks.length && !signal.aborted) {
      const idx = cursor++;
      const task = tasks[idx];
      syncState.currentDate = `${task.date} (${task.kind === 'flights' ? 'Voos' : 'ATC'})`;

      try {
        if (task.kind === 'flights') {
          const count = await downloadFlightsForDay(task.date, windowHours, signal);
          syncState.flightsDownloaded += count;
          addLog('info', `[Voos] ${task.date}: ${count} voos BR sincronizados.`);
        } else {
          const count = await downloadAtcForDay(task.date, signal);
          syncState.atcSessionsDownloaded += count;
          addLog('info', `[ATC] ${task.date}: ${count} sessões BR sincronizadas.`);
        }
        syncState.completedDays += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === 'ABORTED' || signal.aborted) {
          setDaySyncState(task.date, task.kind, 'pending', 0, null);
          break;
        }
        syncState.failedDays += 1;
        syncState.lastError = msg;
        setDaySyncState(task.date, task.kind, 'failed', 0, msg);
        addLog('error', `[${task.kind.toUpperCase()}] ${task.date}: ${msg}`);

        if (msg.includes('Chave API StatSim inválida')) {
          abortController?.abort();
          break;
        }
      }
    }
  }

  void Promise.all(Array.from({ length: concurrency }, () => worker())).finally(() => {
    syncState.running = false;
    syncState.currentDate = null;
    addLog(
      syncState.failedDays > 0 ? 'warn' : 'info',
      `Sincronização finalizada: ${syncState.completedDays}/${syncState.totalDays} concluídas, ${syncState.failedDays} falhas.`,
    );
  });

  return {
    started: true,
    message: `Sincronização iniciada (${tasks.length} tarefas).`,
    queuedDays: tasks.length,
  };
}

export function getCoverageSummary(year: number, startDate: string, endDate: string): CoverageSummary {
  const db = getDb();
  const daysList = enumerateDays(startDate, endDate);

  const syncRows = db
    .prepare('SELECT date, kind, status, records_count, error FROM sync_days WHERE date >= ? AND date <= ?')
    .all(startDate, endDate) as Array<{
    date: string;
    kind: string;
    status: string;
    records_count: number;
    error: string | null;
  }>;

  const map = new Map<string, DayCoverage>();
  for (const d of daysList) {
    map.set(d, {
      date: d,
      flightsStatus: 'missing',
      flightsCount: 0,
      atcStatus: 'missing',
      atcCount: 0,
      error: null,
    });
  }

  for (const r of syncRows) {
    const item = map.get(r.date);
    if (!item) continue;
    if (r.kind === 'flights') {
      item.flightsStatus = r.status as DayCoverage['flightsStatus'];
      item.flightsCount = Number(r.records_count);
      if (r.error) item.error = r.error;
    } else if (r.kind === 'atc') {
      item.atcStatus = r.status as DayCoverage['atcStatus'];
      item.atcCount = Number(r.records_count);
      if (r.error && !item.error) item.error = r.error;
    }
  }

  const days = Array.from(map.values());
  const flightsDone = days.filter((d) => d.flightsStatus === 'done' || d.flightsStatus === 'partial').length;
  const flightsFailed = days.filter((d) => d.flightsStatus === 'failed').length;
  const atcDone = days.filter((d) => d.atcStatus === 'done' || d.atcStatus === 'partial').length;
  const atcFailed = days.filter((d) => d.atcStatus === 'failed').length;

  const flightTotalRow = db
    .prepare('SELECT COUNT(*) as cnt FROM br_flights WHERE utc_date >= ? AND utc_date <= ?')
    .get(startDate, endDate) as { cnt: number };
  const atcTotalRow = db
    .prepare('SELECT COUNT(*) as cnt FROM br_atc_sessions WHERE utc_date >= ? AND utc_date <= ?')
    .get(startDate, endDate) as { cnt: number };

  return {
    year,
    startDate,
    endDate,
    totalDays: days.length,
    flightsDone,
    flightsFailed,
    atcDone,
    atcFailed,
    totalBrFlights: Number(flightTotalRow?.cnt ?? 0),
    totalBrAtcSessions: Number(atcTotalRow?.cnt ?? 0),
    days,
  };
}

/**
 * Fetches upcoming/active VATSIM BRZ division events from my.vatsim.net public v2 API.
 */
export async function fetchUpcomingVatsimBrzEvents(): Promise<Array<{
  externalId: string;
  year: number;
  name: string;
  startTime: string;
  endTime: string;
  airports: string[];
}>> {
  const res = await fetch('https://my.vatsim.net/api/v2/events/latest', {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`VATSIM Events HTTP ${res.status}`);
  const payload = (await res.json()) as {
    data?: Array<{
      id: number;
      name: string;
      start_time: string;
      end_time: string;
      organisers?: Array<{ division?: string | null; subdivision?: string | null }>;
      airports?: Array<{ icao?: string }>;
    }>;
  };

  const items = payload.data ?? [];
  return items
    .filter((ev) => {
      const hasBrzOrg = (ev.organisers ?? []).some((o) => o.division === 'BRZ' || o.subdivision === 'BRZ');
      const hasBrAirport = (ev.airports ?? []).some((a) => isBrazilianIcao(a.icao));
      return hasBrzOrg || hasBrAirport;
    })
    .map((ev) => ({
      externalId: `vatsim-${ev.id}`,
      year: new Date(ev.start_time).getUTCFullYear(),
      name: ev.name,
      startTime: ev.start_time,
      endTime: ev.end_time,
      airports: (ev.airports ?? [])
        .map((a) => (a.icao ?? '').trim().toUpperCase())
        .filter((icao) => isBrazilianIcao(icao)),
    }));
}
