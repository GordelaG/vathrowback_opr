export type ArtFormat = 'instagram' | 'discord';

export type SlideCategory =
  | 'geral'
  | 'movimentos'
  | 'rotas'
  | 'frota'
  | 'atc'
  | 'equipe'
  | 'eventos'
  | 'treinamento';

export type AtcPositionType = 'APP' | 'CTR' | 'TWR' | 'GND';

export interface EditionMeta {
  year: number;
  periodLabel: string;
  sourceLabel: string;
}

export interface BaseSlide {
  id: string;
  order: number;
  scheduleDay: number;
  scheduleLabel: string;
  slug: string;
  shortLabel: string;
  category: SlideCategory;
  kicker: string;
  periodOverride?: string;
  sourceOverride?: string;
  footerOverride?: string;
}

export interface CoverChapterItem {
  number: string;
  title: string;
  description: string;
}

export interface CoverSlide extends BaseSlide {
  kind: 'cover';
  titleLine1: string;
  heroYear: string;
  subtitle: string;
  cadenceKicker: string;
  cadenceTitle: string;
  cadenceDetail: string;
  chaptersTitle: string;
  chapters: CoverChapterItem[];
  ctaLine: string;
}

export interface ClosingStatItem {
  value: string;
  label: string;
  color: 'yellow' | 'cyan' | 'green';
}

export interface ClosingSlide extends BaseSlide {
  kind: 'closing';
  titleLine1: string;
  titleAccent: string;
  subtitle: string;
  communityKicker: string;
  communityTitle: string;
  communityBody: string;
  staffKicker: string;
  staffTitle: string;
  staffBody: string;
  departmentsLine: string;
  stats: ClosingStatItem[];
  signoffKicker: string;
  signoffBefore: string;
  signoffAccent: string;
}

export interface PanoramaSlide extends BaseSlide {
  kind: 'panorama';
  titleLine1: string;
  titleLine2: string;
  subtitle: string;
  heroLabel: string;
  totalMovements: number;
  totalAerodromes: number;
  totalFlights: number;
  domesticFlights: number;
  internationalFlights: number;
  totalPilots: number;
  totalAtcHours: number;
  totalAtcSessions: number;
  totalControllers: number;
  activePositions: number;
}

export interface AirportRankItem {
  icao: string;
  city: string;
  uf: string;
  movements: number;
}

export interface TopAirportsSlide extends BaseSlide {
  kind: 'top-airports';
  titleLine1Before: string;
  titleAccent: string;
  titleLine2: string;
  subtitle: string;
  top5SharePct: number;
  totalAerodromes: number;
  airports: AirportRankItem[];
}

export interface PartnerCountryItem {
  code: string;
  name: string;
  weight: number;
}

export interface FlightNetworkSlide extends BaseSlide {
  kind: 'flight-network';
  titleLine1Before: string;
  titleAccent: string;
  titleLine2: string;
  subtitle: string;
  domesticFlights: number;
  internationalFlights: number;
  topIntlRoute: {
    origin: string;
    originCity: string;
    destination: string;
    destinationCity: string;
    flights: number;
  };
  partners: PartnerCountryItem[];
}

export interface DomesticRouteItem {
  origin: string;
  destination: string;
  label: string;
  flights: number;
}

export interface CorridorItem {
  label: string;
  shortLabel: string;
  flights: number;
}

export interface TopRoutesSlide extends BaseSlide {
  kind: 'top-routes';
  titleLine1Before: string;
  titleAccent: string;
  titleLine2: string;
  subtitle: string;
  bridge: {
    from: string;
    fromCity: string;
    to: string;
    toCity: string;
    outboundFlights: number;
    inboundFlights: number;
  };
  routes: DomesticRouteItem[];
  corridors: CorridorItem[];
}

export interface AircraftItem {
  icao: string;
  model: string;
  weight: number;
}

export interface AirlineItem {
  icao: string;
  name: string;
}

export interface PilotsFleetSlide extends BaseSlide {
  kind: 'pilots-fleet';
  titleLine1Before: string;
  titleAccentLine1: string;
  titleAccentLine2: string;
  titleLine2After: string;
  subtitle: string;
  regularPilotsPct: number;
  regularFlightsPct: number;
  oneFlightPilotsPct: number;
  totalPilots: number;
  aircraft: AircraftItem[];
  airlines: AirlineItem[];
}

export interface AtcPositionItem {
  callsign: string;
  description: string;
  hours: number;
  sessions: number;
  type: AtcPositionType;
}

export interface AtcLeaderItem {
  roleLabel: string;
  shortRole: string;
  icao: string;
  callsign: string;
  hours: number;
  controllers: number;
  color: 'yellow' | 'cyan' | 'green';
}

export interface AtcRankingSlide extends BaseSlide {
  kind: 'atc-ranking';
  titleAccent: string;
  titleLine1After: string;
  titleLine2: string;
  subtitle: string;
  positions: AtcPositionItem[];
  leaders: AtcLeaderItem[];
}

export interface AirspaceLayersSlide extends BaseSlide {
  kind: 'airspace-layers';
  titleLine1: string;
  titleLine2Before: string;
  titleAccent: string;
  subtitle: string;
  ctr: {
    callsign: string;
    name: string;
    sessions: number;
    controllers: number;
    handled: number;
    hours: number;
    perHour: number;
  };
  app: {
    callsign: string;
    name: string;
    sessions: number;
    controllers: number;
    handled: number;
    hours: number;
    badge: string;
  };
  aerodrome: {
    icao: string;
    name: string;
    handled: number;
    twrHours: number;
    gndHours: number;
    delHours: number;
  };
  outsideSeTower: {
    callsign: string;
    city: string;
    hours: number;
    sessions: number;
    controllers: number;
  };
}

export interface HeatmapDayRow {
  day: string;
  highlight?: boolean;
  values: number[];
}

export interface PrimeTimeSlide extends BaseSlide {
  kind: 'prime-time';
  titleLine1: string;
  titleAccent: string;
  subtitle: string;
  peakCoveragePct: number;
  peakWindowText: string;
  avgCoveragePct: number;
  centerPct: number;
  tmaPct: number;
  localPct: number;
  hoursUtc: string[];
  hoursBrt: string[];
  days: HeatmapDayRow[];
}

export interface TeamConcentrationItem {
  leadBold: string;
  leadRest: string;
  pct: number;
  color: 'green' | 'yellow' | 'cyan';
}

export interface TeamSlide extends BaseSlide {
  kind: 'team';
  titleLine1: string;
  titleAccent: string;
  subtitle: string;
  totalControllers: number;
  newControllers: number;
  fromPilotsCount: number;
  concentration: TeamConcentrationItem[];
  ctaText: string;
  ctaShortText: string;
}

export interface EventAirportItem {
  icao: string;
  city: string;
  movements: number;
}

export interface PeakRecordsSlide extends BaseSlide {
  kind: 'peak-records';
  titleLine1: string;
  titleAccent: string;
  titleLine2After: string;
  subtitle: string;
  peakDaysCount: number;
  normalMovPerDay: number;
  peakMovPerDay: number;
  normalAtcPerDay: number;
  peakAtcPerDay: number;
  movRecord: {
    value: number;
    dateLabel: string;
    detail: string;
    shortDetail: string;
  };
  atcRecord: {
    hours: number;
    dateLabel: string;
    detail: string;
    shortDetail: string;
  };
  eventAirports: EventAirportItem[];
}

export interface TrainingSlide extends BaseSlide {
  kind: 'training';
  titleLine1: string;
  titleAccent: string;
  subtitle: string;
  trainingsTotal: number;
  studentsTrained: number;
  trainingsByRating: {
    S1: number;
    S2: number;
    S3: number;
    C1: number;
  };
  examsTotal: number;
  examsApproved: number;
  examsFailed: number;
  approvalRatePct: number;
  examsByRating: {
    S2: number;
    S3: number;
    C1: number;
  };
  promotionsTotal: number;
  promotionsByRating: {
    S1: number;
    S2: number;
    S3: number;
    C1: number;
  };
  activeInstructors: number;
  activeExaminers: number;
  sweatboxPct: number;
}

export type InfographicSlide =
  | CoverSlide
  | PanoramaSlide
  | TopAirportsSlide
  | FlightNetworkSlide
  | TopRoutesSlide
  | PilotsFleetSlide
  | AtcRankingSlide
  | AirspaceLayersSlide
  | PrimeTimeSlide
  | TeamSlide
  | PeakRecordsSlide
  | TrainingSlide
  | ClosingSlide;

export interface StudioEdition {
  schemaVersion: 3;
  meta: EditionMeta;
  slides: InfographicSlide[];
  updatedAt: string;
}
