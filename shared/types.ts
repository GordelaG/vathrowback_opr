export type ArtFormat = 'instagram' | 'discord';

export type SlideId =
  | 'top-airports-growth'
  | 'top-international-pair'
  | 'most-controlled-aerodrome'
  | 'top-tower-outside-se'
  | 'fastest-growing-airport'
  | 'busiest-airport'
  | 'most-flown-route'
  | 'most-controlled-tma'
  | 'top-aircraft-hub'
  | 'most-controlled-center'
  | 'avg-movements-per-event'
  | 'total-atc-hours'
  | 'total-aerodrome-movements'
  | 'event-movements-growth'
  | 'fastest-growing-tower-se';

export type SlideIconType =
  | 'plane-plus'
  | 'plane-minus'
  | 'headset-plus'
  | 'headset-minus';

export type SlideLayoutType =
  | 'centered'
  | 'airport-bars'
  | 'aircraft-bars-photo';

export interface AirportBarItem {
  icao: string;
  movements: number;
  prevMovements?: number;
  pctChange: number;
}

export interface AircraftBarItem {
  icao: string;
  movements: number;
}

export interface StickerPreviewConfig {
  type: 'poll' | 'caption';
  title: string;
  options?: string[];
  headerColor?: 'green' | 'dark';
}

export interface StorySlide {
  id: SlideId;
  order: number;
  shortLabel: string;
  category: 'movimentos' | 'atc' | 'rotas' | 'frota' | 'eventos';
  layout: SlideLayoutType;
  header: string;
  hero: string;
  subtitle: string;
  body: string; // Supports **bold**, {{cyan:...}}, {{green:...}}, {{red:...}}
  footnote: string;
  icon: SlideIconType;
  airportBars?: AirportBarItem[];
  aircraftBars?: AircraftBarItem[];
  photoUrl?: string;
  stickerPreview?: StickerPreviewConfig;
  isEdited?: boolean;
  dataSource: 'statsim' | 'preset-2025' | 'manual';
}

export interface PeriodConfig {
  year: number;
  previousYear: number;
  startMonth: number; // 1-12
  startDay: number;   // 1-31
  endMonth: number;   // 1-12
  endDay: number;     // 1-31
  sourceLabel: string;
  minPrevAirportMovements: number;
  minPrevTowerHours: number;
}

export interface EventSummaryManual {
  currentEventsCount: number;
  currentEventMovements: number;
  previousEventsCount: number;
  previousEventMovements: number;
  useManualTotals: boolean;
}

export interface DivisionEvent {
  id?: number;
  externalId?: string | null;
  year: number;
  name: string;
  startTime: string;
  endTime: string;
  airports: string[];
  movementsOverride?: number | null;
  computedMovements?: number;
}

export interface SyncStatus {
  running: boolean;
  kind: 'flights' | 'atc' | 'both' | null;
  totalDays: number;
  completedDays: number;
  failedDays: number;
  currentDate: string | null;
  flightsDownloaded: number;
  atcSessionsDownloaded: number;
  startedAt: string | null;
  lastError: string | null;
  logs: Array<{ at: string; level: 'info' | 'warn' | 'error'; message: string }>;
}

export interface DayCoverage {
  date: string;
  flightsStatus: 'missing' | 'pending' | 'running' | 'done' | 'partial' | 'failed';
  flightsCount: number;
  atcStatus: 'missing' | 'pending' | 'running' | 'done' | 'partial' | 'failed';
  atcCount: number;
  error: string | null;
}

export interface CoverageSummary {
  year: number;
  startDate: string;
  endDate: string;
  totalDays: number;
  flightsDone: number;
  flightsFailed: number;
  atcDone: number;
  atcFailed: number;
  totalBrFlights: number;
  totalBrAtcSessions: number;
  days: DayCoverage[];
}

export interface AppSettings {
  hasApiKey: boolean;
  apiKeyPreview: string;
  apiUrl: string;
  flightWindowHours: number;
  concurrency: number;
}

export interface RetrospectivaState {
  config: PeriodConfig;
  eventsSummary: EventSummaryManual;
  slides: StorySlide[];
  generatedAt: string;
  dataSource: 'statsim' | 'preset-2025' | 'mixed';
  diagnostics?: {
    currentFlightsCount: number;
    previousFlightsCount: number;
    currentAtcSessionsCount: number;
    previousAtcSessionsCount: number;
    currentCoveragePct: number;
    previousCoveragePct: number;
    warnings: string[];
  };
}
