export type ReportKind = 'overview' | 'traffic' | 'atc' | 'coverage' | 'team' | 'trends' | 'quality';

export const REPORT_TITLES: Record<ReportKind, string> = {
  overview: 'Visão geral', traffic: 'Tráfego', atc: 'Controle ATC', coverage: 'Cobertura ATC',
  team: 'Equipe de controladores', trends: 'Tendências e eventos', quality: 'Qualidade dos dados',
};

export type MetricId =
  | 'atcHours' | 'atcSessions' | 'controllers' | 'activePositions' | 'movements' | 'flights' | 'domesticFlights' | 'pilots'
  | 'coveragePct' | 'localCoveragePct' | 'terminalCoveragePct' | 'centerCoveragePct' | 'uncoveredMovements'
  | 'annualAtcHours' | 'annualFlights' | 'monthlyControllers' | 'monthlyPilots'
  | 'atcChangePct' | 'flightChangePct' | 'controllerChangePct' | 'pilotChangePct'
  | 'eventDays' | 'eventDailyMovements' | 'eventDailyAtcHours' | 'normalDays' | 'normalDailyMovements'
  | 'top10WorkloadPct' | 'top20WorkloadPct' | 'halfHoursTeamPct' | 'newControllers' | 'formerPilots' | 'formerPilotsPct' | 'veterans'
  | 'qualitySessions' | 'shortSessionsPct' | 'suspectSessionsPct' | 'variantCallsignsPct' | 'unmappedCallsigns'
  | 'oneTimePilotsPct' | 'regularPilotsPct' | 'regularPilotFlightsPct';

export interface SourceReference {
  reportId: string;
  fileName: string;
  page: number;
  label: string;
  method: 'text' | 'ocr';
  confidence: number;
}

export interface ReportMetric {
  id: MetricId;
  label: string;
  value: number;
  unit: 'count' | 'hours' | 'percent';
  source: SourceReference;
}

export interface ReportAirport {
  icao: string;
  name: string;
  uf: string;
  movements: number;
  source: SourceReference;
}

export interface ReportPosition {
  callsign: string;
  hours: number;
  source: SourceReference;
}

export interface ReportRoute {
  origin: string;
  destination: string;
  flights: number;
  source: SourceReference;
}

export interface ImportedReport {
  id: string;
  fileName: string;
  kind: ReportKind;
  pages: number;
  method: 'text' | 'ocr' | 'mixed';
  year?: number;
  previousYear?: number;
  startDate?: string;
  endDate?: string;
  metrics: ReportMetric[];
  airports: ReportAirport[];
  positions: ReportPosition[];
  routes: ReportRoute[];
  warnings: string[];
}

export interface ReportImport {
  reports: ImportedReport[];
  importedAt: string;
  reviewed: boolean;
}

/** Coordinates are in page pixels. They are never persisted with personal table rows. */
export interface PdfWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence: number;
}

export interface PdfPageText {
  page: number;
  width: number;
  height: number;
  text: string;
  words: PdfWord[];
  method: 'text' | 'ocr';
  /** A second OCR pass reads individual cells, without chart/bar backgrounds. */
  readings?: Record<string, { text: string; confidence: number }>;
}

export interface ReadRegion {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
