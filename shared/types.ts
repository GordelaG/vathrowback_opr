import type { ReportImport, SourceReference } from './reports';

export type ArtFormat = 'instagram' | 'discord';
export type SlideId = string;
export type SlideIconType = 'plane-plus' | 'plane-minus' | 'headset-plus' | 'headset-minus';
export type SlideLayoutType = 'centered' | 'airport-bars' | 'aircraft-bars-photo';
export interface AirportBarItem { icao: string; movements: number; prevMovements?: number; pctChange?: number; }
export interface AircraftBarItem { icao: string; movements: number; }
export interface StickerPreviewConfig { type: 'poll' | 'caption'; title: string; options?: string[]; headerColor?: 'green' | 'dark'; }
export interface StorySlide {
  id: SlideId;
  order: number;
  shortLabel: string;
  category: 'movimentos' | 'atc' | 'rotas' | 'frota' | 'eventos' | 'equipe' | 'qualidade';
  layout: SlideLayoutType;
  header: string;
  hero: string;
  subtitle: string;
  body: string;
  footnote: string;
  icon: SlideIconType;
  airportBars?: AirportBarItem[];
  aircraftBars?: AircraftBarItem[];
  photoUrl?: string;
  stickerPreview?: StickerPreviewConfig;
  isEdited?: boolean;
  dataSource: 'pdf' | 'manual' | 'empty';
  status: 'ready' | 'pending';
  missingData: string[];
  sources: SourceReference[];
}
export interface PeriodConfig { year: number; startDate: string; endDate: string; sourceLabel: string; }
export interface RetrospectivaState {
  schemaVersion: 2;
  cardSet: 'original' | 'reports';
  config: PeriodConfig;
  slides: StorySlide[];
  generatedAt: string;
  dataSource: 'pdf' | 'manual' | 'empty';
  import?: ReportImport;
}
