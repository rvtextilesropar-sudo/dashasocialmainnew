export interface UserProfile {
  id: number;
  email: string;
  fullName: string;
  role: 'admin' | 'editor';
}

export interface GeoLocation {
  id: string;
  name: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  is_default?: number;
}

export interface PlanetaryPosition {
  planet: string;
  hindiName: string;
  tropicalLongitude: number;
  siderealLongitude: number;
  rashiIndex: number;
  rashiEnglish: string;
  rashiHindi: string;
  degreeInRashi: number;
  degreeFormatted: string;
  isRetrograde: boolean;
  speedDegPerDay: number;
  declination: number;
  nakshatraIndex: number;
  nakshatraName: string;
  nakshatraHindi: string;
  nakshatraPada: number;
}

export interface TimeWindow {
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
  note?: string;
}

export interface TransitionEvent {
  type: string;
  currentName: string;
  currentHindi: string;
  nextName: string;
  nextHindi: string;
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
  precisionSeconds: number;
}

export interface PlanetaryHoraSlot {
  horaNumber: number;
  period: 'Day' | 'Night';
  planet: string;
  startLocal: string;
  endLocal: string;
  isAuspicious: boolean;
}

export interface DailyPanchang {
  date: string;
  location: GeoLocation;
  calculationBackend: string;
  ephemerisVersion: string;
  ayanamsa: number;
  nodeMode: 'true' | 'mean';
  referenceTimestampUtc: string;
  sunriseLocal: string;
  sunsetLocal: string;
  moonriseLocal: string | null;
  moonsetLocal: string | null;
  vara: { index: number; name: string; hindi: string; sanskrit: string; ruler: string };
  tithi: { index: number; number: number; name: string; hindi: string; paksha: string; pakshaHindi: string };
  nakshatra: { index: number; name: string; hindi: string; lord: string; pada: number };
  yoga: { index: number; name: string; hindi: string };
  karana: { halfTithiIndex: number; name: string; hindi: string; type: string };
  chandraRashi: { index: number; sanskrit: string; hindi: string; english: string };
  suryaRashi: { index: number; sanskrit: string; hindi: string; english: string };
  moonPhasePercent: number;
  moonPhaseLabel: string;
  rahuKaal: TimeWindow;
  yamaganda: TimeWindow;
  gulikaKaal: TimeWindow;
  abhijitMuhurat: TimeWindow & { available: boolean };
  transitions: TransitionEvent[];
  planetaryHoras: PlanetaryHoraSlot[];
  planets: PlanetaryPosition[];
}

export interface ScoreContribution {
  ruleId: string;
  factor: string;
  delta: number;
}

export interface CategoryScore {
  score: number;
  status: string;
  contributions: ScoreContribution[];
}

export interface SignRashifal {
  rashiIndex: number;
  slug: string;
  name: string;
  hindiName: string;
  englishName: string;
  rulingPlanet: string;
  generalizedDisclaimer: string;
  transits: Array<{
    planet: string;
    hindiName: string;
    house: number;
    rashiName: string;
    rashiHindi: string;
    dignity: string;
    isCombust: boolean;
    isRetrograde: boolean;
    isFavorableHouse: boolean;
    aspectsHouses: number[];
    conjunctPlanets: string[];
    ruleId: string;
  }>;
  scores: {
    career: CategoryScore;
    finance: CategoryScore;
    love: CategoryScore;
    health: CategoryScore;
    overall: CategoryScore;
  };
  luckyAttributes: {
    luckyNumber: number;
    luckyColorEn: string;
    luckyColorHi: string;
    luckyTimeWindowLocal: string;
    luckyHoraPlanet: string;
    mantraHi: string;
    mantraEn: string;
  };
  remedy: {
    ruleId: string;
    targetPlanet: string;
    remedyHi: string;
    remedyEn: string;
    mantraHi: string;
  };
  rulesetVersion: string;
}

export interface NumerologyItem {
  date: string;
  universalDayNumber: number;
  mulank: number;
  rulingPlanet: string;
  rulingPlanetHindi: string;
  harmonyScore: number;
  frictionScore: number;
  compatibilityLabel: string;
  explanation: string;
  luckyNumber: number;
  luckyColorEn: string;
  luckyColorHi: string;
  dailyFocusEn: string;
  dailyFocusHi: string;
  careerGuidanceEn: string;
  careerGuidanceHi: string;
  financeGuidanceEn: string;
  financeGuidanceHi: string;
  relationshipGuidanceEn: string;
  relationshipGuidanceHi: string;
  wellnessGuidanceEn: string;
  wellnessGuidanceHi: string;
  suggestedActivityEn: string;
  suggestedActivityHi: string;
  cautionEn: string;
  cautionHi: string;
}

export interface DailyContentRow {
  id: number;
  date: string;
  location_id: string;
  content_type: 'panchang' | 'rashifal' | 'numerology' | 'article';
  zodiac_or_number: string;
  language: 'hi' | 'en';
  title: string;
  script: string;
  captions_json: string;
  article_json: string;
  content_hash: string;
  ruleset_version: string;
  generation_manifest: string;
  approval_status: 'draft' | 'approved' | 'published' | 'rejected';
  version: number;
  created_at: string;
  updated_at: string;
}

export interface RenderJobRow {
  id: number;
  job_id: string;
  job_type: string;
  status: 'PENDING' | 'QUEUED' | 'RUNNING' | 'RETRYING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  progress: number;
  format: string;
  theme: string;
  input_manifest: string;
  output_path: string | null;
  validation_report: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface PhraseRow {
  id: number;
  phrase_key: string;
  language: 'hi' | 'en';
  category: string;
  sentiment: 'positive' | 'neutral' | 'cautious';
  planet: string | null;
  house: number | null;
  text: string;
  tags: string;
  cooldown_days: number;
  is_active: number;
}

export type FrameStyleId =
  | 'temple_toran'
  | 'nakshatra_chakra'
  | 'sacred_yantra'
  | 'surya_chandra'
  | 'navagraha_stars'
  | 'editorial_luxe';

export interface FrameStyleMeta {
  id: FrameStyleId;
  name: string;
  hindiName: string;
  description: string;
  optimizedForVerticalReels: boolean;
}

export interface VerticalReelPreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  frameStyle: FrameStyleId;
  themeName: string;
  recommendedFor: 'rashifal' | 'panchang' | 'numerology' | 'all';
  enableParticles: boolean;
  enableDynamicFrame: boolean;
  watermarkPosition: 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right' | 'center_subtle';
}

export interface DataBankItem {
  id: number;
  assetType: 'video_mp4' | 'creative_png' | 'brand_logo';
  title: string;
  fileName: string;
  fileHash: string;
  fileExists: boolean;
  createdAt: string;
  jobId: string | null;
  format: string | null;
  theme: string | null;
  frameStyle: string | null;
  voiceSpeed: number | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  sizeBytes: number;
  socialQueueCount: number;
  socialPublishedCount: number;
  validation: Record<string, unknown> | null;
}

import type {
  AnimationPresetConfig,
  AnimationPresetId,
  BroadcastPanchangIcon,
  BroadcastPanchangRow,
  BroadcastReelMeta,
  DesignSlideInput,
  LayoutValidationReport,
  SlideStage,
  VideoDesignPreferences,
  VideoTemplateConfig,
  VideoTemplateId,
} from '../shared/videoDesignSystem';

export type {
  AnimationPresetConfig,
  AnimationPresetId,
  BroadcastPanchangIcon,
  BroadcastPanchangRow,
  BroadcastReelMeta,
  DesignSlideInput,
  LayoutValidationReport,
  SlideStage,
  VideoDesignPreferences,
  VideoTemplateConfig,
  VideoTemplateId,
};

export interface DataBankResponse {
  items: DataBankItem[];
  summary: {
    total: number;
    videos: number;
    images: number;
    logos: number;
  };
}

export interface VideoDesignCatalogResponse {
  templates: VideoTemplateConfig[];
  animations: AnimationPresetConfig[];
  preferences: VideoDesignPreferences;
  defaults: VideoDesignPreferences;
}

export interface PresenterPortraitItem {
  id: number;
  title: string;
  file_path: string;
  metadata: string;
  created_at: string;
}

export interface PreviewSlideSpec {
  kicker: string;
  headline: string;
  bodyText: string;
  narrationText?: string;
  signOrNumber?: string;
  heroNumber?: string;
  heroNumberLabel?: string;
  closingMessage?: string;
  stage?: SlideStage;
  metrics?: Array<{ label: string; value: string }>;
  bars?: Array<{ label: string; score: number }>;
  highlightRing?: { label: string; value: string; percent: number };
  badgeText?: string;
  durationSec: number;
  broadcastMeta?: BroadcastReelMeta;
}

export interface VideoDesignPreviewResponse {
  date: string;
  location: GeoLocation;
  title: string;
  templateId: VideoTemplateId;
  format: 'vertical' | 'landscape' | 'square';
  dimensions: { width: number; height: number };
  slides: PreviewSlideSpec[];
  layoutValidations: LayoutValidationReport[];
  hookInfo?: {
    phraseId: number | null;
    phraseKey: string;
    hookText: string;
    freshCount: number;
    totalPool: number;
  } | null;
}
