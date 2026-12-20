import {
  BroadcastMultiSignItem,
  BroadcastPanchangIcon,
  BroadcastPanchangRow,
  BroadcastRashiSpotMeta,
  BroadcastReelMeta,
  BroadcastSlideVariant,
  BroadcastThreeSignCardSlot,
  buildBroadcastBackdropDecorSvg,
  buildBroadcastSlideSvg,
  buildBroadcastZodiacWheelMarkup,
  getBroadcastThreeSignSlots,
  validateBroadcastSlideLayout,
} from './broadcastReelComposer';

export type {
  BroadcastMultiSignItem,
  BroadcastPanchangIcon,
  BroadcastPanchangRow,
  BroadcastRashiSpotMeta,
  BroadcastReelMeta,
  BroadcastSlideVariant,
  BroadcastThreeSignCardSlot,
};
export { getBroadcastThreeSignSlots };

import {
  BACKDROP_SCENE_PREFIX_MAP,
  type BackdropSceneKey,
  buildExpandedVideoTemplates,
  type ExpandedVideoTemplateId,
} from './expandedVideoTemplates';

export type { BackdropSceneKey, ExpandedVideoTemplateId };
export { BACKDROP_SCENE_PREFIX_MAP };

export type CoreVideoTemplateId =
  | 'vedic_broadcast_reel'
  | 'laxmi_swarna_ivory'
  | 'hanuman_saffron_ivory'
  | 'vishnu_vaikuntha_pearl'
  | 'brahma_kamal_cream'
  | 'shera_wali_rose_ivory'
  | 'ganesh_chandan_ivory'
  | 'shera_wali_crimson_gold'
  | 'hanuman_sindoor_gold'
  | 'vishnu_emerald_gold'
  | 'laxmi_velvet_ruby_gold'
  | 'brahma_royal_amethyst_gold';

export type VideoTemplateId = CoreVideoTemplateId | ExpandedVideoTemplateId;

export type BroadcastDeityKey =
  | 'ganesh'
  | 'laxmi'
  | 'hanuman'
  | 'vishnu'
  | 'brahma'
  | 'shera_wali'
  | 'surya'
  | 'shiva'
  | 'krishna'
  | 'ram';

export type AnimationPresetId = 'cinematic' | 'devotional' | 'dynamic' | 'minimal';

export type LayoutVariant =
  | 'emerald_mandala_crown'
  | 'ivory_editorial_split'
  | 'galaxy_zodiac_orbit'
  | 'heritage_temple_arch'
  | 'minimal_bento_grid'
  | 'obsidian_monolith'
  | 'teal_sacred_lattice'
  | 'amethyst_celestial_crest'
  | 'broadcast_astro_reel';

export type SlideStage = 'opening' | 'main' | 'info' | 'closing';

export interface VideoTemplateColors {
  bgPrimary: string;
  bgSecondary: string;
  bgTertiary: string;
  surfaceCard: string;
  surfaceCardOpacity: number;
  surfaceInfoCard: string;
  borderPrimary: string;
  borderSecondary: string;
  accent: string;
  accentHighlight: string;
  accentMuted: string;
  textHeading: string;
  textBody: string;
  textMuted: string;
  numberBadgeBg: string;
  numberBadgeText: string;
  badgeBg: string;
  badgeText: string;
  particlePrimary: string;
  particleSecondary: string;
  subtitleText: string;
  subtitleOutline: string;
  subtitleBoxBg: string;
  isLightTheme: boolean;
}

export interface VideoTemplateTypography {
  displayFont: string;
  headingDevanagariFont: string;
  bodyDevanagariFont: string;
  uiFont: string;
  headingWeight: string;
  letterSpacingBrand: number;
}

export interface VideoTemplateConfig {
  id: VideoTemplateId;
  code: string;
  name: string;
  hindiName: string;
  tagline: string;
  description: string;
  feeling: string;
  layoutVariant: LayoutVariant;
  legacyThemeName: string;
  deityKey: BroadcastDeityKey;
  deityName: string;
  deityHindiName: string;
  defaultFrameStyle:
    | 'temple_toran'
    | 'nakshatra_chakra'
    | 'sacred_yantra'
    | 'surya_chandra'
    | 'navagraha_stars'
    | 'editorial_luxe';
  backdropKey?: BackdropSceneKey;
  colors: VideoTemplateColors;
  typography: VideoTemplateTypography;
  cardRadius: number;
  borderWidth: number;
  decorStyle:
    | 'mandala_lotus'
    | 'ivory_hairline'
    | 'zodiac_constellation'
    | 'temple_pillars'
    | 'sage_grid'
    | 'obsidian_bevel'
    | 'sacred_lattice'
    | 'amethyst_crescent'
    | 'broadcast_zodiac_chakra';
}

export interface AnimationPresetConfig {
  id: AnimationPresetId;
  code: string;
  name: string;
  hindiName: string;
  tagline: string;
  description: string;
  transitionType: 'cross_dissolve' | 'peaceful_glow' | 'energetic_slide' | 'clean_fade';
  transitionDurationSec: number;
  easingCss: string;
  kenBurnsZoomMax: number;
  kenBurnsStep: number;
  mandalaRotationDegPerSec: number;
  particleSpeedPxPerSec: number;
  particleSwayPx: number;
  particleOpacity: number;
  enableParticles: boolean;
  enableLightSweep: boolean;
  lightSweepSpeedPxPerSec: number;
  heroPulseIntensity: number;
  revealLiftPx: number;
  revealDurationMs: number;
}

export interface VideoDesignPreferences {
  defaultTemplateId: VideoTemplateId;
  defaultVerticalTemplateId: VideoTemplateId;
  defaultAnimationId: AnimationPresetId;
  currentTemplateId: VideoTemplateId;
  currentAnimationId: AnimationPresetId;
  presenterEnabled: boolean;
  presenterAssetId: number | null;
  ctaTagline: string;
  ctaSubscribeLabel: string;
  ctaSubscribeSub: string;
  showSubscribeCta: boolean;
}

export const DEFAULT_VIDEO_TEMPLATE_ID: VideoTemplateId = 'vedic_broadcast_reel';
export const DEFAULT_VERTICAL_TEMPLATE_ID: VideoTemplateId = 'vedic_broadcast_reel';
export const DEFAULT_ANIMATION_PRESET_ID: AnimationPresetId = 'cinematic';

export const DEFAULT_VIDEO_DESIGN_PREFERENCES: VideoDesignPreferences = {
  defaultTemplateId: DEFAULT_VIDEO_TEMPLATE_ID,
  defaultVerticalTemplateId: DEFAULT_VERTICAL_TEMPLATE_ID,
  defaultAnimationId: DEFAULT_ANIMATION_PRESET_ID,
  currentTemplateId: DEFAULT_VIDEO_TEMPLATE_ID,
  currentAnimationId: DEFAULT_ANIMATION_PRESET_ID,
  presenterEnabled: true,
  presenterAssetId: null,
  ctaTagline: 'अपने दिन को सकारात्मक बनाएं... सही जानकारी के साथ!',
  ctaSubscribeLabel: 'SUBSCRIBE',
  ctaSubscribeSub: 'for Daily Horoscope',
  showSubscribeCta: true,
};

export function resolveDefaultTemplateForFormat(
  prefs: Pick<VideoDesignPreferences, 'defaultTemplateId' | 'defaultVerticalTemplateId' | 'currentTemplateId'>,
  format?: 'vertical' | 'landscape' | 'square' | string
): VideoTemplateId {
  if (format === 'vertical') {
    return prefs.defaultVerticalTemplateId || DEFAULT_VERTICAL_TEMPLATE_ID;
  }
  return prefs.currentTemplateId || prefs.defaultTemplateId || DEFAULT_VIDEO_TEMPLATE_ID;
}

const BROADCAST_TYPOGRAPHY: VideoTemplateTypography = {
  displayFont: 'Cormorant Garamond, DejaVu Serif, Georgia, serif',
  headingDevanagariFont: 'Noto Sans Devanagari, Noto Serif Devanagari, DejaVu Sans, sans-serif',
  bodyDevanagariFont: 'Noto Sans Devanagari, Hind, DejaVu Sans, sans-serif',
  uiFont: 'Plus Jakarta Sans, Noto Sans Devanagari, DejaVu Sans, sans-serif',
  headingWeight: '700',
  letterSpacingBrand: 5,
};

export const VIDEO_TEMPLATES: Record<VideoTemplateId, VideoTemplateConfig> = {
  vedic_broadcast_reel: {
    id: 'vedic_broadcast_reel',
    code: '01',
    name: 'Ganesh Midnight Navy Gold',
    hindiName: 'गणेश रात्रि स्वर्ण',
    tagline: 'Lord Ganesh Ji · Midnight Navy, Crimson & 24K Gold',
    description:
      'Flagship Dashamarg broadcast design featuring Lord Ganesh Ji over a rotating 24k gold 12-Rashi Chakra, midnight indigo & crimson cards, live Panchang sidebar, glowing brass Diya Upay strip, and Subscribe bar.',
    feeling: 'Authoritative, broadcast-ready, devotional and high-retention',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Vedic Broadcast Reel',
    deityKey: 'ganesh',
    deityName: 'Lord Ganesh Ji',
    deityHindiName: 'श्री गणेश जी',
    defaultFrameStyle: 'nakshatra_chakra',
    colors: {
      bgPrimary: '#050821',
      bgSecondary: '#111C52',
      bgTertiary: '#2A0B10',
      surfaceCard: '#2A0B10',
      surfaceCardOpacity: 0.93,
      surfaceInfoCard: '#19081E',
      borderPrimary: '#E7AD3B',
      borderSecondary: '#A86E14',
      accent: '#FFD45A',
      accentHighlight: '#FFE89C',
      accentMuted: '#C8933B',
      textHeading: '#FFF9EE',
      textBody: '#FFF8EE',
      textMuted: '#FFE084',
      numberBadgeBg: '#5D0B16',
      numberBadgeText: '#FFE99E',
      badgeBg: '#8B121E',
      badgeText: '#FFE69A',
      particlePrimary: '#FFE89C',
      particleSecondary: '#FFB838',
      subtitleText: '#FFF8EE',
      subtitleOutline: '#050821',
      subtitleBoxBg: '#090D24',
      isLightTheme: false,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  // --- 7 LIGHT & GOLD SACRED BROADCAST THEMES ---
  laxmi_swarna_ivory: {
    id: 'laxmi_swarna_ivory',
    code: '02',
    name: 'Mahalaxmi Swarna Ivory',
    hindiName: 'महालक्ष्मी स्वर्ण आइवरी',
    tagline: 'Goddess Lakshmi Mata · Pearl Ivory & 24K Temple Gold',
    description:
      'Luminous pearl-ivory marble temple aesthetic dedicated to Maa Mahalakshmi with crisp ruby-maroon typography and warm 24k temple gold filigree.',
    feeling: 'Prosperous, luminous, auspicious and editorial',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Mahalaxmi Swarna Ivory',
    deityKey: 'laxmi',
    deityName: 'Goddess Lakshmi Mata',
    deityHindiName: 'माँ महालक्ष्मी',
    defaultFrameStyle: 'temple_toran',
    colors: {
      bgPrimary: '#FAF2DF',
      bgSecondary: '#FFFDF7',
      bgTertiary: '#F2DFC2',
      surfaceCard: '#FFFDF8',
      surfaceCardOpacity: 0.94,
      surfaceInfoCard: '#FBF2E1',
      borderPrimary: '#C98A1C',
      borderSecondary: '#8F5812',
      accent: '#D49422',
      accentHighlight: '#F7D277',
      accentMuted: '#9B6B24',
      textHeading: '#3F0E16',
      textBody: '#2A0F0E',
      textMuted: '#733818',
      numberBadgeBg: '#7C1123',
      numberBadgeText: '#FFF4CE',
      badgeBg: '#A6172E',
      badgeText: '#FFF6D8',
      particlePrimary: '#FFD875',
      particleSecondary: '#E5A135',
      subtitleText: '#FFF9EE',
      subtitleOutline: '#3F0E16',
      subtitleBoxBg: '#3F0E16',
      isLightTheme: true,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  hanuman_saffron_ivory: {
    id: 'hanuman_saffron_ivory',
    code: '03',
    name: 'Hanuman Sankatmochan Ivory',
    hindiName: 'हनुमान केसरिया स्वर्ण',
    tagline: 'Lord Hanuman Ji · Kesari Cream & Antique Gold',
    description:
      'Sunlit kesari-ivory sanctuary featuring Lord Hanuman Ji with bold sindoor-maroon headlines, warm cream Panchang cards, and copper-gold accents.',
    feeling: 'Energetic, uplifting, courageous and clean',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Hanuman Sankatmochan Ivory',
    deityKey: 'hanuman',
    deityName: 'Lord Hanuman Ji',
    deityHindiName: 'श्री हनुमान जी',
    defaultFrameStyle: 'surya_chandra',
    colors: {
      bgPrimary: '#FFF1D9',
      bgSecondary: '#FFFDF7',
      bgTertiary: '#F6D9AF',
      surfaceCard: '#FFFBF3',
      surfaceCardOpacity: 0.94,
      surfaceInfoCard: '#FDEED7',
      borderPrimary: '#CC7318',
      borderSecondary: '#8E3E0B',
      accent: '#DE7E1D',
      accentHighlight: '#FFCA6B',
      accentMuted: '#9E561C',
      textHeading: '#521509',
      textBody: '#2D1107',
      textMuted: '#7E3512',
      numberBadgeBg: '#8A210B',
      numberBadgeText: '#FFF3CF',
      badgeBg: '#B83412',
      badgeText: '#FFF6D8',
      particlePrimary: '#FFCA6B',
      particleSecondary: '#E68324',
      subtitleText: '#FFF9EE',
      subtitleOutline: '#521509',
      subtitleBoxBg: '#521509',
      isLightTheme: true,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  vishnu_vaikuntha_pearl: {
    id: 'vishnu_vaikuntha_pearl',
    code: '04',
    name: 'Vishnu Vaikuntha Pearl Gold',
    hindiName: 'विष्णु वैकुंठ मोती स्वर्ण',
    tagline: 'Lord Vishnu Ji · Sky Pearl & Royal Pitambara Gold',
    description:
      'Serene sky-pearl and alabaster sanctuary honoring Lord Vishnu Ji with deep Vaikuntha-navy typography and pitambara gold accents.',
    feeling: 'Calm, sovereign, celestial and refined',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Vishnu Vaikuntha Pearl Gold',
    deityKey: 'vishnu',
    deityName: 'Lord Vishnu Ji',
    deityHindiName: 'श्री विष्णु जी',
    defaultFrameStyle: 'nakshatra_chakra',
    colors: {
      bgPrimary: '#EBF2FA',
      bgSecondary: '#FCFDFE',
      bgTertiary: '#DCE7F3',
      surfaceCard: '#FFFFFF',
      surfaceCardOpacity: 0.94,
      surfaceInfoCard: '#F1F6FC',
      borderPrimary: '#C08A28',
      borderSecondary: '#7B5416',
      accent: '#CFA034',
      accentHighlight: '#F7D878',
      accentMuted: '#7F6836',
      textHeading: '#10244A',
      textBody: '#111F3B',
      textMuted: '#2B4978',
      numberBadgeBg: '#152B5C',
      numberBadgeText: '#FFF4CE',
      badgeBg: '#1D3C7A',
      badgeText: '#FFF7D8',
      particlePrimary: '#FFE28A',
      particleSecondary: '#CFA034',
      subtitleText: '#FFF9EE',
      subtitleOutline: '#10244A',
      subtitleBoxBg: '#10244A',
      isLightTheme: true,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  brahma_kamal_cream: {
    id: 'brahma_kamal_cream',
    code: '05',
    name: 'Brahma Kamaldhara Cream Gold',
    hindiName: 'ब्रह्मा कमलधारा क्रीम स्वर्ण',
    tagline: 'Lord Brahma Ji · Lotus Cream & Champagne Gold',
    description:
      'Delicate blush-lotus cream parchment aesthetic featuring four-headed Lord Brahma Ji framed in champagne gold filigree and rose-maroon ink.',
    feeling: 'Scholarly, sacred, serene and timeless',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Brahma Kamaldhara Cream Gold',
    deityKey: 'brahma',
    deityName: 'Lord Brahma Ji',
    deityHindiName: 'श्री ब्रह्मा जी',
    defaultFrameStyle: 'sacred_yantra',
    colors: {
      bgPrimary: '#FCEEE8',
      bgSecondary: '#FFFDFB',
      bgTertiary: '#F3D8D0',
      surfaceCard: '#FFFBF9',
      surfaceCardOpacity: 0.94,
      surfaceInfoCard: '#FAEBE5',
      borderPrimary: '#C28532',
      borderSecondary: '#86531A',
      accent: '#CE923C',
      accentHighlight: '#F5D284',
      accentMuted: '#94613B',
      textHeading: '#4C1425',
      textBody: '#30101B',
      textMuted: '#782F45',
      numberBadgeBg: '#6B1733',
      numberBadgeText: '#FFF3D4',
      badgeBg: '#912247',
      badgeText: '#FFF7DF',
      particlePrimary: '#FFDFA0',
      particleSecondary: '#D89648',
      subtitleText: '#FFF9EE',
      subtitleOutline: '#4C1425',
      subtitleBoxBg: '#4C1425',
      isLightTheme: true,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  shera_wali_rose_ivory: {
    id: 'shera_wali_rose_ivory',
    code: '06',
    name: 'Shera Wali Maa Rose Ivory Gold',
    hindiName: 'शेरा वाली माँ गुलाब स्वर्ण',
    tagline: 'Shera Wali Mata · Warm Ivory & Rose-Temple Gold',
    description:
      'Radiant white-marble and rose-blush gold aesthetic honoring Maa Durga (Shera Wali Mata) with rich kumkum crimson headings.',
    feeling: 'Graceful, powerful, celebratory and bright',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Shera Wali Maa Rose Ivory Gold',
    deityKey: 'shera_wali',
    deityName: 'Shera Wali Mata',
    deityHindiName: 'शेरा वाली माता',
    defaultFrameStyle: 'temple_toran',
    colors: {
      bgPrimary: '#FBF0EC',
      bgSecondary: '#FFFDFB',
      bgTertiary: '#F2D6CC',
      surfaceCard: '#FFFDFC',
      surfaceCardOpacity: 0.94,
      surfaceInfoCard: '#FAE9E4',
      borderPrimary: '#C57E48',
      borderSecondary: '#8B4620',
      accent: '#D48C4E',
      accentHighlight: '#FAD59A',
      accentMuted: '#99553B',
      textHeading: '#5B0D1D',
      textBody: '#340D15',
      textMuted: '#882035',
      numberBadgeBg: '#7E1027',
      numberBadgeText: '#FFF4D4',
      badgeBg: '#A81734',
      badgeText: '#FFF8E2',
      particlePrimary: '#FFDFAC',
      particleSecondary: '#DA8F52',
      subtitleText: '#FFF9EE',
      subtitleOutline: '#5B0D1D',
      subtitleBoxBg: '#5B0D1D',
      isLightTheme: true,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  ganesh_chandan_ivory: {
    id: 'ganesh_chandan_ivory',
    code: '07',
    name: 'Siddhi Ganesh Chandan Gold',
    hindiName: 'सिद्धि गणेश चंदन स्वर्ण',
    tagline: 'Lord Ganesh Ji · Sandalwood Cream & Burnished Gold',
    description:
      'Pure sandalwood chandan-cream light design featuring Lord Ganesh Ji with forest-emerald accent badges and crisp antique bronze lettering.',
    feeling: 'Auspicious, organic, devotional and refined',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Siddhi Ganesh Chandan Gold',
    deityKey: 'ganesh',
    deityName: 'Lord Ganesh Ji',
    deityHindiName: 'श्री गणेश जी',
    defaultFrameStyle: 'editorial_luxe',
    colors: {
      bgPrimary: '#F7EFE0',
      bgSecondary: '#FFFDF8',
      bgTertiary: '#EADBBF',
      surfaceCard: '#FFFDF7',
      surfaceCardOpacity: 0.94,
      surfaceInfoCard: '#F6EBD7',
      borderPrimary: '#BA8526',
      borderSecondary: '#7B5313',
      accent: '#C9942E',
      accentHighlight: '#F4D174',
      accentMuted: '#8A6732',
      textHeading: '#24321D',
      textBody: '#20190F',
      textMuted: '#4E5C2F',
      numberBadgeBg: '#164536',
      numberBadgeText: '#FFF5D2',
      badgeBg: '#1F5C48',
      badgeText: '#FFF8DF',
      particlePrimary: '#FFE18E',
      particleSecondary: '#D29B35',
      subtitleText: '#FFF9EE',
      subtitleOutline: '#164536',
      subtitleBoxBg: '#164536',
      isLightTheme: true,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  // --- 5 JEWEL & DARK GOLD SACRED BROADCAST THEMES ---
  shera_wali_crimson_gold: {
    id: 'shera_wali_crimson_gold',
    code: '08',
    name: 'Shera Wali Maa Crimson Gold',
    hindiName: 'शेरा वाली माँ सिंदूरी स्वर्ण',
    tagline: 'Shera Wali Mata · Deep Kumkum Crimson & 24K Gold',
    description:
      'Regal Navratri kumkum-crimson and velvet maroon theme featuring Maa Durga riding her golden lion framed in 24k temple gold.',
    feeling: 'Fierce, majestic, auspicious and magnetic',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Shera Wali Maa Crimson Gold',
    deityKey: 'shera_wali',
    deityName: 'Shera Wali Mata',
    deityHindiName: 'शेरा वाली माता',
    defaultFrameStyle: 'temple_toran',
    colors: {
      bgPrimary: '#24040A',
      bgSecondary: '#470914',
      bgTertiary: '#140206',
      surfaceCard: '#3E0812',
      surfaceCardOpacity: 0.93,
      surfaceInfoCard: '#24050B',
      borderPrimary: '#F0B642',
      borderSecondary: '#B37817',
      accent: '#FFDC68',
      accentHighlight: '#FFF0AC',
      accentMuted: '#D19738',
      textHeading: '#FFF9EE',
      textBody: '#FFF7EC',
      textMuted: '#FFE084',
      numberBadgeBg: '#6E0A1B',
      numberBadgeText: '#FFF0B4',
      badgeBg: '#991026',
      badgeText: '#FFE9A2',
      particlePrimary: '#FFEBA6',
      particleSecondary: '#FFB838',
      subtitleText: '#FFF8EE',
      subtitleOutline: '#24040A',
      subtitleBoxBg: '#24040A',
      isLightTheme: false,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  hanuman_sindoor_gold: {
    id: 'hanuman_sindoor_gold',
    code: '09',
    name: 'Hanuman Veera Sindoor Gold',
    hindiName: 'हनुमान वीर सिंदूरी स्वर्ण',
    tagline: 'Lord Hanuman Ji · Deep Sindoor & Fire Gold',
    description:
      'Power-packed deep sindoor-vermilion and ember bronze theme honoring Lord Hanuman Ji with radiant fiery gold borders.',
    feeling: 'Bold, fearless, high-energy and devotional',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Hanuman Veera Sindoor Gold',
    deityKey: 'hanuman',
    deityName: 'Lord Hanuman Ji',
    deityHindiName: 'श्री हनुमान जी',
    defaultFrameStyle: 'surya_chandra',
    colors: {
      bgPrimary: '#230804',
      bgSecondary: '#4A1307',
      bgTertiary: '#140402',
      surfaceCard: '#3E1106',
      surfaceCardOpacity: 0.93,
      surfaceInfoCard: '#260A04',
      borderPrimary: '#F2AE38',
      borderSecondary: '#B56E12',
      accent: '#FFD354',
      accentHighlight: '#FFEC9E',
      accentMuted: '#CF8A2E',
      textHeading: '#FFF9F0',
      textBody: '#FFF7EE',
      textMuted: '#FFDC7E',
      numberBadgeBg: '#731A08',
      numberBadgeText: '#FFF0B4',
      badgeBg: '#A6280B',
      badgeText: '#FFE79A',
      particlePrimary: '#FFE48C',
      particleSecondary: '#FF9E2C',
      subtitleText: '#FFF8EE',
      subtitleOutline: '#230804',
      subtitleBoxBg: '#230804',
      isLightTheme: false,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  vishnu_emerald_gold: {
    id: 'vishnu_emerald_gold',
    code: '10',
    name: 'Narayan Vaikuntha Emerald Gold',
    hindiName: 'नारायण पन्ना स्वर्ण',
    tagline: 'Lord Vishnu Ji · Royal Emerald & Temple Gold',
    description:
      'Jewel-toned emerald green & deep teal night theme featuring Lord Vishnu Ji in golden pitambara silk.',
    feeling: 'Prosperous, balanced, royal and serene',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Narayan Vaikuntha Emerald Gold',
    deityKey: 'vishnu',
    deityName: 'Lord Vishnu Ji',
    deityHindiName: 'श्री विष्णु जी',
    defaultFrameStyle: 'nakshatra_chakra',
    colors: {
      bgPrimary: '#041C17',
      bgSecondary: '#0A362E',
      bgTertiary: '#03110F',
      surfaceCard: '#0B3029',
      surfaceCardOpacity: 0.93,
      surfaceInfoCard: '#06201B',
      borderPrimary: '#E8B342',
      borderSecondary: '#9E711A',
      accent: '#FFD966',
      accentHighlight: '#FFF0AC',
      accentMuted: '#C7963A',
      textHeading: '#FFFDF6',
      textBody: '#F9FAF5',
      textMuted: '#FFE28A',
      numberBadgeBg: '#0E4237',
      numberBadgeText: '#FFF0B4',
      badgeBg: '#145C4D',
      badgeText: '#FFE9A2',
      particlePrimary: '#FFEB9E',
      particleSecondary: '#F2B83C',
      subtitleText: '#FFFDF6',
      subtitleOutline: '#041C17',
      subtitleBoxBg: '#041C17',
      isLightTheme: false,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  laxmi_velvet_ruby_gold: {
    id: 'laxmi_velvet_ruby_gold',
    code: '11',
    name: 'Mahalaxmi Ruby Velvet Gold',
    hindiName: 'महालक्ष्मी माणिक स्वर्ण',
    tagline: 'Goddess Lakshmi Mata · Deep Ruby Velvet & 24K Gold',
    description:
      'Opulent ruby-magenta velvet and antique gold luxury theme honoring Maa Mahalakshmi and Friday/Diwali prosperity reels.',
    feeling: 'Abundant, opulent, auspicious and warm',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Mahalaxmi Ruby Velvet Gold',
    deityKey: 'laxmi',
    deityName: 'Goddess Lakshmi Mata',
    deityHindiName: 'माँ महालक्ष्मी',
    defaultFrameStyle: 'sacred_yantra',
    colors: {
      bgPrimary: '#200516',
      bgSecondary: '#420A2B',
      bgTertiary: '#13020D',
      surfaceCard: '#380925',
      surfaceCardOpacity: 0.93,
      surfaceInfoCard: '#220618',
      borderPrimary: '#F2BC4B',
      borderSecondary: '#AC761A',
      accent: '#FFDF73',
      accentHighlight: '#FFF2B8',
      accentMuted: '#CF9A3C',
      textHeading: '#FFF9F2',
      textBody: '#FFF7EF',
      textMuted: '#FFE28A',
      numberBadgeBg: '#660D41',
      numberBadgeText: '#FFF0B4',
      badgeBg: '#8F135B',
      badgeText: '#FFEBA6',
      particlePrimary: '#FFECA8',
      particleSecondary: '#F5B842',
      subtitleText: '#FFF9F2',
      subtitleOutline: '#200516',
      subtitleBoxBg: '#200516',
      isLightTheme: false,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },

  brahma_royal_amethyst_gold: {
    id: 'brahma_royal_amethyst_gold',
    code: '12',
    name: 'Brahma Veda Amethyst Gold',
    hindiName: 'ब्रह्मा नीलम स्वर्ण',
    tagline: 'Lord Brahma Ji · Midnight Amethyst & Champagne Gold',
    description:
      'Contemplative royal amethyst-violet cosmic theme featuring Lord Brahma Ji with champagne gold accents and radiant celestial clarity.',
    feeling: 'Wise, mystical, cosmic and dignified',
    layoutVariant: 'broadcast_astro_reel',
    legacyThemeName: 'Brahma Veda Amethyst Gold',
    deityKey: 'brahma',
    deityName: 'Lord Brahma Ji',
    deityHindiName: 'श्री ब्रह्मा जी',
    defaultFrameStyle: 'navagraha_stars',
    colors: {
      bgPrimary: '#130829',
      bgSecondary: '#271252',
      bgTertiary: '#0B041A',
      surfaceCard: '#231048',
      surfaceCardOpacity: 0.93,
      surfaceInfoCard: '#15092E',
      borderPrimary: '#E8BC58',
      borderSecondary: '#9E7322',
      accent: '#FFDC7A',
      accentHighlight: '#FFF1BC',
      accentMuted: '#C59A45',
      textHeading: '#FFFBF5',
      textBody: '#FAF6FF',
      textMuted: '#FFE28E',
      numberBadgeBg: '#3E1A75',
      numberBadgeText: '#FFF1B8',
      badgeBg: '#57259E',
      badgeText: '#FFEBA8',
      particlePrimary: '#FFEEB0',
      particleSecondary: '#E5B44C',
      subtitleText: '#FFFBF5',
      subtitleOutline: '#130829',
      subtitleBoxBg: '#130829',
      isLightTheme: false,
    },
    typography: BROADCAST_TYPOGRAPHY,
    cardRadius: 20,
    borderWidth: 2.2,
    decorStyle: 'broadcast_zodiac_chakra',
  },
  ...buildExpandedVideoTemplates<VideoTemplateTypography, VideoTemplateConfig>(BROADCAST_TYPOGRAPHY, 13),
};

export function resolveTemplateBackdropKey(template: VideoTemplateConfig): BackdropSceneKey {
  if (template.backdropKey) return template.backdropKey;
  return template.colors.isLightTheme ? 'light_temple_stage' : 'broadcast_stage';
}

export const ANIMATION_PRESETS: Record<AnimationPresetId, AnimationPresetConfig> = {
  cinematic: {
    id: 'cinematic',
    code: '01',
    name: 'Cinematic',
    hindiName: 'सिनेमैटिक',
    tagline: 'Light Sweeps · Rotating Mandala · Smooth Easing',
    description:
      'Signature broadcast motion preset with smooth cross-dissolves, gentle Ken Burns depth, rotating sacred mandala, floating golden particles, and twin rail light sweeps.',
    transitionType: 'cross_dissolve',
    transitionDurationSec: 0.35,
    easingCss: 'cubic-bezier(0.22, 1, 0.36, 1)',
    kenBurnsZoomMax: 1.08,
    kenBurnsStep: 0.00028,
    mandalaRotationDegPerSec: 4.5,
    particleSpeedPxPerSec: 46,
    particleSwayPx: 14,
    particleOpacity: 0.85,
    enableParticles: true,
    enableLightSweep: true,
    lightSweepSpeedPxPerSec: 320,
    heroPulseIntensity: 1.0,
    revealLiftPx: 18,
    revealDurationMs: 650,
  },
  devotional: {
    id: 'devotional',
    code: '02',
    name: 'Devotional',
    hindiName: 'भक्तिमय',
    tagline: 'Peaceful Glow · Slow Sacred Geometry · Calm Pacing',
    description:
      'Meditative spiritual pacing with soft warm glow pulses, slow sacred geometry rotation, gentle rising embers, and unhurried peaceful slide transitions.',
    transitionType: 'peaceful_glow',
    transitionDurationSec: 0.5,
    easingCss: 'cubic-bezier(0.33, 1, 0.68, 1)',
    kenBurnsZoomMax: 1.045,
    kenBurnsStep: 0.00016,
    mandalaRotationDegPerSec: 2.2,
    particleSpeedPxPerSec: 26,
    particleSwayPx: 10,
    particleOpacity: 0.72,
    enableParticles: true,
    enableLightSweep: true,
    lightSweepSpeedPxPerSec: 180,
    heroPulseIntensity: 0.85,
    revealLiftPx: 12,
    revealDurationMs: 850,
  },
  dynamic: {
    id: 'dynamic',
    code: '03',
    name: 'Dynamic',
    hindiName: 'डायनामिक',
    tagline: 'Energetic Reveals · Crisp Sweeps · Expressive Motion',
    description:
      'High-engagement Reels/Shorts motion preset with crisp slide transitions, expressive hero number pop, accelerated mandala & constellation drift, and vivid highlight sweeps.',
    transitionType: 'energetic_slide',
    transitionDurationSec: 0.24,
    easingCss: 'cubic-bezier(0.16, 1, 0.3, 1)',
    kenBurnsZoomMax: 1.11,
    kenBurnsStep: 0.00042,
    mandalaRotationDegPerSec: 9.0,
    particleSpeedPxPerSec: 72,
    particleSwayPx: 22,
    particleOpacity: 0.95,
    enableParticles: true,
    enableLightSweep: true,
    lightSweepSpeedPxPerSec: 460,
    heroPulseIntensity: 1.35,
    revealLiftPx: 26,
    revealDurationMs: 420,
  },
  minimal: {
    id: 'minimal',
    code: '04',
    name: 'Minimal',
    hindiName: 'मिनिमल',
    tagline: 'Clean Fades · Subtle Drift · Focus on Readability',
    description:
      'Restrained editorial motion preset eliminating distracting sweeps and heavy particles in favor of crisp subtle fades and ultra-legible Devanagari presentation.',
    transitionType: 'clean_fade',
    transitionDurationSec: 0.22,
    easingCss: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
    kenBurnsZoomMax: 1.025,
    kenBurnsStep: 0.00009,
    mandalaRotationDegPerSec: 0.8,
    particleSpeedPxPerSec: 18,
    particleSwayPx: 4,
    particleOpacity: 0.25,
    enableParticles: false,
    enableLightSweep: false,
    lightSweepSpeedPxPerSec: 0,
    heroPulseIntensity: 0.2,
    revealLiftPx: 8,
    revealDurationMs: 360,
  },
};

export const TEMPLATE_LIST: VideoTemplateConfig[] = Object.values(VIDEO_TEMPLATES);
export const ANIMATION_LIST: AnimationPresetConfig[] = Object.values(ANIMATION_PRESETS);

const LEGACY_TO_TEMPLATE: Record<string, VideoTemplateId> = {
  'vedic broadcast reel': 'vedic_broadcast_reel',
  vedic_broadcast_reel: 'vedic_broadcast_reel',
  'ganesh midnight navy gold': 'vedic_broadcast_reel',
  'mahalaxmi swarna ivory': 'laxmi_swarna_ivory',
  'hanuman sankatmochan ivory': 'hanuman_saffron_ivory',
  'vishnu vaikuntha pearl gold': 'vishnu_vaikuntha_pearl',
  'brahma kamaldhara cream gold': 'brahma_kamal_cream',
  'shera wali maa rose ivory gold': 'shera_wali_rose_ivory',
  'siddhi ganesh chandan gold': 'ganesh_chandan_ivory',
  'surya tejas sandhya gold': 'hanuman_saffron_ivory',
  surya_tejas_sandstone: 'hanuman_saffron_ivory',
  'shera wali maa crimson gold': 'shera_wali_crimson_gold',
  'hanuman veera sindoor gold': 'hanuman_sindoor_gold',
  'narayan vaikuntha emerald gold': 'vishnu_emerald_gold',
  'mahalaxmi ruby velvet gold': 'laxmi_velvet_ruby_gold',
  'brahma veda amethyst gold': 'brahma_royal_amethyst_gold',
  'mahakaal kailash obsidian gold': 'vedic_broadcast_reel',
  shiva_mahakaal_obsidian: 'vedic_broadcast_reel',
  'vrindavan bansuri peacock gold': 'vishnu_emerald_gold',
  krishna_vrindavan_peacock: 'vishnu_emerald_gold',
  'ayodhya sri ram kesar gold': 'hanuman_sindoor_gold',
  ram_ayodhya_kesar_gold: 'hanuman_sindoor_gold',
  'royal emerald': 'vedic_broadcast_reel',
  royal_emerald: 'vedic_broadcast_reel',
  'divine ivory': 'vedic_broadcast_reel',
  divine_ivory: 'vedic_broadcast_reel',
  'cosmic galaxy': 'vedic_broadcast_reel',
  cosmic_galaxy: 'vedic_broadcast_reel',
  'traditional heritage': 'vedic_broadcast_reel',
  traditional_heritage: 'vedic_broadcast_reel',
  'modern minimal': 'vedic_broadcast_reel',
  modern_minimal: 'vedic_broadcast_reel',
  'black & gold luxury': 'vedic_broadcast_reel',
  'black and gold luxury': 'vedic_broadcast_reel',
  black_gold_luxury: 'vedic_broadcast_reel',
  'sacred teal': 'vedic_broadcast_reel',
  sacred_teal: 'vedic_broadcast_reel',
  'royal amethyst': 'vedic_broadcast_reel',
  royal_amethyst: 'vedic_broadcast_reel',
  'emerald vedic': 'vedic_broadcast_reel',
  'royal saffron': 'vedic_broadcast_reel',
  'midnight gold': 'vedic_broadcast_reel',
  'cosmic indigo': 'vedic_broadcast_reel',
  'crimson sunrise': 'vedic_broadcast_reel',
  'deep copper': 'vedic_broadcast_reel',
};

export function isBroadcastTemplate(templateOrId?: string | VideoTemplateConfig | null): boolean {
  if (!templateOrId) return true;
  if (typeof templateOrId === 'string') {
    return resolveVideoTemplate(templateOrId).layoutVariant === 'broadcast_astro_reel';
  }
  return templateOrId.layoutVariant === 'broadcast_astro_reel';
}

export function resolveVideoTemplate(idOrName?: string | null): VideoTemplateConfig {
  if (!idOrName) return VIDEO_TEMPLATES.vedic_broadcast_reel;
  const direct = VIDEO_TEMPLATES[idOrName as VideoTemplateId];
  if (direct) return direct;
  const normalized = idOrName.trim().toLowerCase();
  const mapped = LEGACY_TO_TEMPLATE[normalized];
  if (mapped && VIDEO_TEMPLATES[mapped]) return VIDEO_TEMPLATES[mapped];
  return VIDEO_TEMPLATES.vedic_broadcast_reel;
}

export function resolveAnimationPreset(id?: string | null): AnimationPresetConfig {
  if (!id) return ANIMATION_PRESETS[DEFAULT_ANIMATION_PRESET_ID];
  const direct = ANIMATION_PRESETS[id.trim().toLowerCase() as AnimationPresetId];
  return direct || ANIMATION_PRESETS[DEFAULT_ANIMATION_PRESET_ID];
}

export interface DesignSlideBarMetric {
  label: string;
  score: number;
}

export interface DesignSlideRingGauge {
  label: string;
  value: string;
  percent: number;
}

export interface DesignSlideInput {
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
  bars?: DesignSlideBarMetric[];
  highlightRing?: DesignSlideRingGauge;
  badgeText?: string;
  durationSec?: number;
  broadcastMeta?: BroadcastReelMeta;
}

export interface LayoutValidationReport {
  valid: boolean;
  adjusted: boolean;
  warnings: string[];
  devanagariIntegrityOk: boolean;
  withinSafeMargins: boolean;
  noOverlapDetected: boolean;
  bodyFontSizePx: number;
  headlineFontSizePx: number;
  bodyLineCount: number;
  truncatedBody: boolean;
  metrics: {
    safeTopY: number;
    headerBottomY: number;
    headingBottomY: number;
    bodyTopY: number;
    bodyBottomY: number;
    infoBottomY: number;
    closingBottomY: number;
    footerTopY: number;
    safeBottomLimitY: number;
  };
}

export function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Checks Devanagari grapheme safety (no dangling leading matras/halant after whitespace or unpaired surrogates).
 */
export function validateDevanagariIntegrity(text: string): boolean {
  if (!text) return true;
  // Detect isolated combining Devanagari vowel signs / virama preceded by whitespace or start of string
  if (/(?:^|\s)[\u0900-\u0903\u093A-\u094F\u0951-\u0957\u0962\u0963\u094D]/.test(text)) {
    return false;
  }
  return true;
}

/**
 * Estimates visual advance width (in em-like units) accurately for mixed Devanagari + Latin text
 * rendered with Noto Sans Devanagari / DejaVu Sans / Cormorant Garamond.
 */
export function measureVisualWidthUnits(text: string, isBold = false): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    if (ch === ' ') {
      units += 0.34;
    } else if (
      code === 0x093e || // ा
      code === 0x093f || // ि
      code === 0x0940 || // ी
      code === 0x094b || // ो
      code === 0x094c || // ौ
      code === 0x0903    // ः
    ) {
      units += 0.34;
    } else if (
      (code >= 0x0900 && code <= 0x0902) ||
      (code >= 0x093a && code <= 0x094f) ||
      (code >= 0x0951 && code <= 0x0957) ||
      (code >= 0x0962 && code <= 0x0963) ||
      code === 0x200d ||
      code === 0x200c
    ) {
      units += 0.16;
    } else if (code >= 0x0904 && code <= 0x097f) {
      units += 0.92;
    } else if ('WMQGODH'.includes(ch)) {
      units += 0.94;
    } else if ('mw'.includes(ch)) {
      units += 0.86;
    } else if ('iljtfrI1.,:;\'|!'.includes(ch)) {
      units += 0.40;
    } else if (code >= 65 && code <= 90) {
      units += 0.78;
    } else if ((code >= 97 && code <= 122) || (code >= 48 && code <= 57)) {
      units += 0.62;
    } else if ('·–—-'.includes(ch)) {
      units += 0.56;
    } else {
      units += 0.68;
    }
  }
  return isBold ? units * 1.09 : units;
}

export function measureTextWidthPx(text: string, fontSizePx: number, isBold = false): number {
  return measureVisualWidthUnits(text, isBold) * fontSizePx;
}

export function fitFontSizeToWidth(
  text: string,
  maxWidthPx: number,
  maxFontPx: number,
  minFontPx: number,
  isBold = false
): number {
  let size = maxFontPx;
  while (size > minFontPx && measureTextWidthPx(text, size, isBold) > maxWidthPx) {
    size -= 1;
  }
  return size;
}

export function wrapTextLinesWithOverflow(
  text: string,
  maxWidthPx: number,
  fontSizePx: number,
  maxLines = 10,
  isBold = false
): { lines: string[]; truncated: boolean; maxLineWidthPx: number } {
  const words = text.replace(/\n+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  let truncated = false;
  const safeMaxWidthPx = Math.max(80, maxWidthPx * 0.93);

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const candidate = current ? `${current} ${w}` : w;
    if (current && measureTextWidthPx(candidate, fontSizePx, isBold) > safeMaxWidthPx) {
      lines.push(current.trim());
      current = w;
      if (lines.length >= maxLines) {
        truncated = true;
        break;
      }
    } else {
      current = candidate;
    }
  }

  if (!truncated && current && lines.length < maxLines) {
    lines.push(current.trim());
  } else if (truncated && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 4 && measureTextWidthPx(`${last}...`, fontSizePx, isBold) > safeMaxWidthPx) {
      last = last.slice(0, -1).trim();
    }
    lines[lines.length - 1] = `${last}...`;
  }

  const maxLineWidthPx = lines.reduce(
    (mx, line) => Math.max(mx, measureTextWidthPx(line, fontSizePx, isBold)),
    0
  );

  return { lines, truncated, maxLineWidthPx };
}

const RASHI_GLYPH_MAP: Record<string, { symbol: string; sanskrit: string }> = {
  mesh: { symbol: '♈', sanskrit: 'मेष' },
  vrishabh: { symbol: '♉', sanskrit: 'वृषभ' },
  mithun: { symbol: '♊', sanskrit: 'मिथुन' },
  kark: { symbol: '♋', sanskrit: 'कर्क' },
  singh: { symbol: '♌', sanskrit: 'सिंह' },
  kanya: { symbol: '♍', sanskrit: 'कन्या' },
  tula: { symbol: '♎', sanskrit: 'तुला' },
  vrishchik: { symbol: '♏', sanskrit: 'वृश्चिक' },
  dhanu: { symbol: '♐', sanskrit: 'धनु' },
  makar: { symbol: '♑', sanskrit: 'मकर' },
  kumbh: { symbol: '♒', sanskrit: 'कुंभ' },
  meen: { symbol: '♓', sanskrit: 'मीन' },
};

export function extractHeroNumberOrGlyph(slide: DesignSlideInput): {
  primaryText: string;
  label: string;
  isNumeric: boolean;
} {
  if (slide.heroNumber && slide.heroNumber.trim()) {
    return {
      primaryText: slide.heroNumber.trim(),
      label: slide.heroNumberLabel || 'शुभ अंक',
      isNumeric: /^[\d.%+-]{1,6}$/.test(slide.heroNumber.trim()),
    };
  }
  const key = (slide.signOrNumber || '').toLowerCase();
  if (key.startsWith('mulank-')) {
    return {
      primaryText: key.replace('mulank-', ''),
      label: 'मूलांक',
      isNumeric: true,
    };
  }
  if (slide.highlightRing?.value) {
    return {
      primaryText: slide.highlightRing.value,
      label: slide.highlightRing.label,
      isNumeric: true,
    };
  }
  if (key && RASHI_GLYPH_MAP[key]) {
    return {
      primaryText: RASHI_GLYPH_MAP[key].symbol,
      label: RASHI_GLYPH_MAP[key].sanskrit,
      isNumeric: false,
    };
  }
  if (key === 'panchang' || key === 'daily') {
    return {
      primaryText: '☀',
      label: 'पंचांग',
      isNumeric: false,
    };
  }
  return {
    primaryText: 'ॐ',
    label: 'दशमार्ग',
    isNumeric: false,
  };
}

interface ComputedSlideLayout {
  width: number;
  height: number;
  isVertical: boolean;
  isWide: boolean;
  padX: number;
  contentW: number;
  safeTopY: number;
  brandTitleY: number;
  kickerY: number;
  headerDividerY: number;
  heroTopY: number;
  heroBoxSize: number;
  heroBlockH: number;
  heroBottomY: number;
  headlineLines: string[];
  headlineSize: number;
  headlineLineH: number;
  bodyCardTopY: number;
  bodyCardH: number;
  bodyCardBottomY: number;
  bodyLines: string[];
  bodySize: number;
  bodyLineH: number;
  bodyInnerPadX: number;
  barsCount: number;
  barsGridMode: boolean;
  metricsCount: number;
  metricsGridCols: number;
  infoTopY: number;
  infoRowGap: number;
  infoCardH: number;
  infoRowH: number;
  infoH: number;
  infoBottomY: number;
  closingTopY: number;
  closingH: number;
  closingBottomY: number;
  closingLines: string[];
  closingSize: number;
  closingLineH: number;
  footerBaselineY: number;
  progressBarY: number;
  contentHardBottomY: number;
  validation: LayoutValidationReport;
}

export function computeAndValidateSlideLayout(params: {
  width: number;
  height: number;
  template: VideoTemplateConfig;
  slide: DesignSlideInput;
}): ComputedSlideLayout {
  const { width, height, template, slide } = params;
  const isVertical = height > width;
  const isWide = width > height * 1.4;
  if (template.layoutVariant === 'broadcast_astro_reel') {
    const bVal = validateBroadcastSlideLayout({ width, height, slide });
    return {
      width,
      height,
      isVertical,
      isWide,
      padX: 28,
      contentW: width - 56,
      safeTopY: 24,
      brandTitleY: 60,
      kickerY: 96,
      headerDividerY: 140,
      heroTopY: 300,
      heroBoxSize: 160,
      heroBlockH: 200,
      heroBottomY: 500,
      headlineLines: [slide.headline],
      headlineSize: bVal.headlineFontSizePx,
      headlineLineH: Math.round(bVal.headlineFontSizePx * 1.25),
      bodyCardTopY: bVal.metrics.bodyTopY,
      bodyCardH: bVal.metrics.bodyBottomY - bVal.metrics.bodyTopY,
      bodyCardBottomY: bVal.metrics.bodyBottomY,
      bodyLines: [slide.bodyText],
      bodySize: bVal.bodyFontSizePx,
      bodyLineH: Math.round(bVal.bodyFontSizePx * 1.44),
      bodyInnerPadX: 28,
      barsCount: 0,
      barsGridMode: false,
      metricsCount: 0,
      metricsGridCols: 1,
      infoTopY: bVal.metrics.bodyBottomY + 24,
      infoRowGap: 16,
      infoCardH: 100,
      infoRowH: 116,
      infoH: 160,
      infoBottomY: bVal.metrics.infoBottomY,
      closingTopY: bVal.metrics.infoBottomY + 16,
      closingH: 134,
      closingBottomY: bVal.metrics.closingBottomY,
      closingLines: [slide.closingMessage || ''],
      closingSize: 24,
      closingLineH: 34,
      footerBaselineY: height - 24,
      progressBarY: height - 48,
      contentHardBottomY: height - 20,
      validation: bVal,
    };
  }
  const padX = isVertical ? 76 : isWide ? 104 : 68;
  const contentW = width - padX * 2;

  // Section A: Top safe margin leaves corners clear for watermark & frame ornament
  const safeTopY = isVertical ? 76 : isWide ? 46 : 56;
  const brandTitleY = safeTopY + (isVertical ? 28 : isWide ? 20 : 22);
  const kickerY = brandTitleY + (isVertical ? 38 : isWide ? 30 : 34);
  const headerDividerY = kickerY + (isVertical ? 24 : isWide ? 18 : 20);

  // Bottom safe margin reserves Reels/Shorts UI + burned ASS subtitle zone
  const footerBaselineY = height - (isVertical ? 50 : 32);
  const progressBarY = footerBaselineY - (isVertical ? 30 : 22);
  const contentHardBottomY = isVertical ? height - 320 : isWide ? height - 108 : height - 126;

  // Section B: Hero Heading & Astrological Number / Crest
  const heroBoxSize = isVertical ? 184 : isWide ? 120 : 136;
  const heroTotalHWithPill = heroBoxSize + (isVertical ? 22 : 16);
  const headlineAvailW = contentW - heroBoxSize - (isVertical ? 34 : 30);

  let headlineSize = isVertical ? 48 : isWide ? 42 : 40;
  let headlineWrapped = wrapTextLinesWithOverflow(slide.headline, Math.max(240, headlineAvailW), headlineSize, 2, true);
  while ((headlineWrapped.truncated || headlineWrapped.maxLineWidthPx > headlineAvailW * 0.96) && headlineSize > 26) {
    headlineSize -= 2;
    headlineWrapped = wrapTextLinesWithOverflow(slide.headline, Math.max(240, headlineAvailW), headlineSize, 2, true);
  }
  if (headlineWrapped.truncated) {
    headlineWrapped = wrapTextLinesWithOverflow(slide.headline, Math.max(240, headlineAvailW), headlineSize, 3, true);
  }

  const headlineLineH = Math.round(headlineSize * 1.24);
  const badgeH = slide.badgeText ? (isWide ? 32 : 38) : 0;
  const badgeToHeadlineGap = slide.badgeText ? (isVertical ? 18 : 14) : 0;
  const headlineBlockH = badgeH + badgeToHeadlineGap + headlineWrapped.lines.length * headlineLineH + 8;
  const naturalHeroBlockH = Math.max(heroTotalHWithPill, headlineBlockH);

  // Section D & F natural heights
  const barsCount = slide.bars ? Math.min(4, slide.bars.length) : 0;
  const metricsCount = slide.metrics && barsCount === 0 ? Math.min(4, slide.metrics.length) : 0;
  const hasClosing = Boolean(slide.closingMessage && slide.closingMessage.trim().length > 0);

  const barsGridMode = isWide && barsCount >= 2;
  const metricsGridCols =
    metricsCount === 0
      ? 1
      : isVertical
        ? metricsCount === 1
          ? 1
          : 2
        : isWide
          ? metricsCount
          : metricsCount === 4
            ? 2
            : metricsCount;

  let infoRowGap = isVertical ? 20 : isWide ? 18 : 14;
  let infoCardH = 0;
  let infoRows = 0;
  if (barsCount > 0) {
    infoRows = barsGridMode ? Math.ceil(barsCount / 2) : barsCount;
    infoCardH = isVertical ? 114 : isWide ? 104 : 84;
  } else if (metricsCount > 0) {
    infoRows = isVertical
      ? metricsCount <= 2
        ? 1
        : 2
      : metricsGridCols === 2 && metricsCount > 2
        ? 2
        : 1;
    infoCardH = isVertical ? 172 : isWide ? 138 : infoRows === 2 ? 118 : 136;
  }
  const naturalInfoH = infoRows > 0 ? infoRows * infoCardH + (infoRows - 1) * infoRowGap : 0;

  const closingSize = isVertical ? 28 : isWide ? 24 : 24;
  const closingLineH = Math.round(closingSize * 1.42);
  const closingMaxW = contentW - 84;
  const closingWrapped = hasClosing
    ? wrapTextLinesWithOverflow(slide.closingMessage || '', closingMaxW, closingSize, 2, true)
    : { lines: [], truncated: false, maxLineWidthPx: 0 };
  let closingH = hasClosing ? Math.max(isVertical ? 104 : 82, closingWrapped.lines.length * closingLineH + 46) : 0;

  const baseSectionGap = isVertical ? 32 : isWide ? 22 : 20;
  const numGapsAfterHero = 1 + (naturalInfoH > 0 ? 1 : 0) + (hasClosing ? 1 : 0);

  // Section C: Guidance Card intelligent fit (start large & crisp, scale down smoothly only when needed)
  const bodyInnerPadX = isVertical ? 40 : 34;
  const bodyTextW = contentW - bodyInnerPadX * 2;
  const bodyMaxLines = barsCount > 0 ? (isVertical ? 5 : 4) : isVertical ? 9 : isWide ? 4 : 6;

  const maxBodyBudget = Math.max(
    140,
    contentHardBottomY - (headerDividerY + baseSectionGap) - naturalHeroBlockH - naturalInfoH - closingH - baseSectionGap * numGapsAfterHero
  );

  let bodySize = isVertical ? 38 : isWide ? 30 : 30;
  let bodyLineH = Math.round(bodySize * 1.56);
  let bodyWrapped = wrapTextLinesWithOverflow(slide.bodyText, bodyTextW, bodySize, bodyMaxLines);
  const minBodyPadY = isVertical ? 76 : 56;
  let naturalBodyCardH = Math.max(isVertical ? 176 : 132, bodyWrapped.lines.length * bodyLineH + minBodyPadY);
  let adjusted = false;

  while ((naturalBodyCardH > maxBodyBudget || bodyWrapped.truncated) && bodySize > 23) {
    adjusted = true;
    bodySize -= 2;
    bodyLineH = Math.round(bodySize * 1.52);
    bodyWrapped = wrapTextLinesWithOverflow(slide.bodyText, bodyTextW, bodySize, bodyMaxLines + 2);
    naturalBodyCardH = Math.max(isVertical ? 148 : 118, bodyWrapped.lines.length * bodyLineH + minBodyPadY);
  }

  if (naturalBodyCardH > maxBodyBudget) {
    adjusted = true;
    naturalBodyCardH = Math.max(124, maxBodyBudget);
  }

  // Harmonic Full-Frame Vertical Space Distribution (fills the canvas evenly from top to safe bottom)
  const baseHeroTopY = headerDividerY + (isVertical ? 28 : isWide ? 18 : 18);
  const availableSpan = Math.max(200, contentHardBottomY - baseHeroTopY);
  const naturalTotalH =
    naturalHeroBlockH + naturalBodyCardH + naturalInfoH + closingH + baseSectionGap * numGapsAfterHero;
  const slack = Math.max(0, availableSpan - naturalTotalH);

  // Distribute slack proportionally across top margin, card padding, info row height, closing height & section gaps
  const extraTopMargin = Math.min(isVertical ? 52 : 24, Math.round(slack * 0.08));
  const extraGapTotal = Math.min(numGapsAfterHero * (isVertical ? 38 : 24), Math.round(slack * 0.28));
  const extraPerGap = Math.round(extraGapTotal / numGapsAfterHero);
  const sectionGap = baseSectionGap + extraPerGap;

  let remainingSlack = Math.max(0, slack - extraTopMargin - extraPerGap * numGapsAfterHero);

  // Give generous balanced breathing height to Guidance Card
  const extraBodyCardH = Math.min(isVertical ? 190 : 90, Math.round(remainingSlack * (naturalInfoH > 0 ? 0.44 : 0.72)));
  remainingSlack = Math.max(0, remainingSlack - extraBodyCardH);

  // Expand Info cards / bar rows harmoniously so vertical/square/landscape frames look rich and editorial
  let finalInfoCardH = infoCardH;
  if (infoRows > 0 && remainingSlack > 12) {
    const maxExtraInfoTotal = isVertical ? 240 : 96;
    const allocInfoTotal = Math.min(maxExtraInfoTotal, Math.round(remainingSlack * 0.72));
    const perRowExtra = Math.floor(allocInfoTotal / infoRows);
    finalInfoCardH += perRowExtra;
    if (infoRows > 1) {
      const extraRowGap = Math.min(12, Math.floor((allocInfoTotal - perRowExtra * infoRows) / (infoRows - 1)));
      infoRowGap += extraRowGap;
    }
    remainingSlack = Math.max(0, remainingSlack - (perRowExtra * infoRows));
  }

  // Expand Closing banner subtly if slack remains
  if (hasClosing && remainingSlack > 10) {
    const extraClose = Math.min(isVertical ? 44 : 24, Math.round(remainingSlack * 0.45));
    closingH += extraClose;
  }

  const heroTopY = baseHeroTopY + extraTopMargin;
  const heroBlockH = naturalHeroBlockH;
  const heroBottomY = heroTopY + heroBlockH;

  const finalBodyCardH = naturalBodyCardH + extraBodyCardH;
  const bodyCardTopY = heroBottomY + sectionGap;
  const finalBodyCardBottomY = bodyCardTopY + finalBodyCardH;

  const finalInfoH = infoRows > 0 ? infoRows * finalInfoCardH + (infoRows - 1) * infoRowGap : 0;
  const infoTopY = finalBodyCardBottomY + (finalInfoH > 0 ? sectionGap : 0);
  const infoBottomY = finalInfoH > 0 ? infoTopY + finalInfoH : finalBodyCardBottomY;

  const closingTopY = (finalInfoH > 0 ? infoBottomY : finalBodyCardBottomY) + (hasClosing ? sectionGap : 0);
  const closingBottomY = hasClosing ? closingTopY + closingH : infoBottomY;

  const maxUsedY = Math.max(finalBodyCardBottomY, infoBottomY, closingBottomY);
  const withinSafeMargins = safeTopY >= 36 && maxUsedY <= contentHardBottomY + 6 && padX >= 48;
  const noOverlapDetected =
    headerDividerY < heroTopY &&
    heroBottomY < bodyCardTopY &&
    (finalInfoH === 0 || finalBodyCardBottomY < infoTopY) &&
    (!hasClosing || (finalInfoH > 0 ? infoBottomY < closingTopY : finalBodyCardBottomY < closingTopY)) &&
    maxUsedY < progressBarY;

  const devanagariIntegrityOk =
    validateDevanagariIntegrity(slide.headline) &&
    validateDevanagariIntegrity(slide.bodyText) &&
    validateDevanagariIntegrity(slide.closingMessage || '');

  const warnings: string[] = [];
  if (bodyWrapped.truncated) warnings.push('Body guidance text reached maximum safe line cap and was cleanly ellipsized.');
  if (!withinSafeMargins) warnings.push('Layout approached vertical safe-margin boundary and was compacted.');
  if (!devanagariIntegrityOk) warnings.push('Detected irregular Devanagari combining mark sequence.');

  return {
    width,
    height,
    isVertical,
    isWide,
    padX,
    contentW,
    safeTopY,
    brandTitleY,
    kickerY,
    headerDividerY,
    heroTopY,
    heroBoxSize,
    heroBlockH,
    heroBottomY,
    headlineLines: headlineWrapped.lines,
    headlineSize,
    headlineLineH,
    bodyCardTopY,
    bodyCardH: finalBodyCardH,
    bodyCardBottomY: finalBodyCardBottomY,
    bodyLines: bodyWrapped.lines,
    bodySize,
    bodyLineH,
    bodyInnerPadX,
    barsCount,
    barsGridMode,
    metricsCount,
    metricsGridCols,
    infoTopY,
    infoRowGap,
    infoCardH: finalInfoCardH,
    infoRowH: finalInfoCardH + infoRowGap,
    infoH: finalInfoH,
    infoBottomY,
    closingTopY,
    closingH,
    closingBottomY,
    closingLines: closingWrapped.lines,
    closingSize,
    closingLineH,
    footerBaselineY,
    progressBarY,
    contentHardBottomY,
    validation: {
      valid: withinSafeMargins && noOverlapDetected && devanagariIntegrityOk,
      adjusted,
      warnings,
      devanagariIntegrityOk,
      withinSafeMargins,
      noOverlapDetected,
      bodyFontSizePx: bodySize,
      headlineFontSizePx: headlineSize,
      bodyLineCount: bodyWrapped.lines.length,
      truncatedBody: bodyWrapped.truncated,
      metrics: {
        safeTopY,
        headerBottomY: headerDividerY,
        headingBottomY: heroBottomY,
        bodyTopY: bodyCardTopY,
        bodyBottomY: finalBodyCardBottomY,
        infoBottomY,
        closingBottomY,
        footerTopY: progressBarY,
        safeBottomLimitY: contentHardBottomY,
      },
    },
  };
}

/**
 * Generates template-specific rotating/ambient sacred geometry SVG (kept centered behind foreground text).
 */
export function buildTemplateDecorSvg(
  width: number,
  height: number,
  template: VideoTemplateConfig,
  options?: { innerOnly?: boolean; isSprite?: boolean }
): string {
  const c = template.colors;
  const cx = width / 2;
  const cy = Math.round(height * 0.5);
  const rMain = Math.round(Math.min(width, height) * 0.36);

  let inner = '';
  if (template.decorStyle === 'mandala_lotus') {
    const petals = Array.from({ length: 16 }, (_, i) => {
      const ang = (i * 22.5 * Math.PI) / 180;
      const x1 = cx + Math.cos(ang) * (rMain * 0.62);
      const y1 = cy + Math.sin(ang) * (rMain * 0.62);
      const x2 = cx + Math.cos(ang) * rMain;
      const y2 = cy + Math.sin(ang) * rMain;
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c.accent}" stroke-opacity="0.22" stroke-width="1.4"/>
      <circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="4" fill="${c.accentHighlight}" fill-opacity="0.28"/>`;
    }).join('');
    inner = `
      <circle cx="${cx}" cy="${cy}" r="${rMain}" fill="none" stroke="${c.accent}" stroke-opacity="0.22" stroke-width="1.8" stroke-dasharray="6 6"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(rMain * 0.78)}" fill="none" stroke="${c.accentHighlight}" stroke-opacity="0.16" stroke-width="1.4"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(rMain * 0.52)}" fill="none" stroke="${c.accent}" stroke-opacity="0.18" stroke-width="1.2"/>
      ${petals}
    `;
  } else if (template.decorStyle === 'zodiac_constellation') {
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const ang = (i * 30 * Math.PI) / 180;
      const x1 = cx + Math.cos(ang) * (rMain * 0.85);
      const y1 = cy + Math.sin(ang) * (rMain * 0.85);
      const x2 = cx + Math.cos(ang) * (rMain * 1.04);
      const y2 = cy + Math.sin(ang) * (rMain * 1.04);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c.accentHighlight}" stroke-opacity="0.30" stroke-width="1.8"/>`;
    }).join('');
    inner = `
      <circle cx="${cx}" cy="${cy}" r="${rMain}" fill="none" stroke="${c.accent}" stroke-opacity="0.24" stroke-width="1.6"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(rMain * 0.86)}" fill="none" stroke="${c.borderSecondary}" stroke-opacity="0.30" stroke-width="1.4" stroke-dasharray="4 8"/>
      ${ticks}
    `;
  } else if (template.decorStyle === 'sacred_lattice') {
    const sqR = Math.round(rMain * 0.74);
    inner = `
      <circle cx="${cx}" cy="${cy}" r="${rMain}" fill="none" stroke="${c.accentHighlight}" stroke-opacity="0.18" stroke-width="1.5"/>
      <rect x="${cx - sqR}" y="${cy - sqR}" width="${sqR * 2}" height="${sqR * 2}" fill="none" stroke="${c.accent}" stroke-opacity="0.16" stroke-width="1.4" transform="rotate(45 ${cx} ${cy})"/>
      <rect x="${cx - sqR}" y="${cy - sqR}" width="${sqR * 2}" height="${sqR * 2}" fill="none" stroke="${c.accentHighlight}" stroke-opacity="0.14" stroke-width="1.2"/>
    `;
  } else if (template.decorStyle === 'amethyst_crescent') {
    inner = `
      <circle cx="${cx}" cy="${cy}" r="${rMain}" fill="none" stroke="${c.borderSecondary}" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="8 8"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(rMain * 0.72)}" fill="none" stroke="${c.accent}" stroke-opacity="0.20" stroke-width="1.4"/>
      <path d="M ${cx - 40} ${cy - rMain + 10} A 44 44 0 1 0 ${cx + 40} ${cy - rMain + 10} A 34 34 0 1 1 ${cx - 40} ${cy - rMain + 10} Z" fill="${c.accentHighlight}" fill-opacity="0.25"/>
    `;
  } else if (template.decorStyle === 'temple_pillars') {
    inner = `
      <circle cx="${cx}" cy="${cy}" r="${Math.round(rMain * 0.85)}" fill="none" stroke="${c.accent}" stroke-opacity="0.18" stroke-width="1.6" stroke-dasharray="3 6"/>
      <polygon points="${cx},${cy - rMain} ${cx + rMain * 0.75},${cy + rMain * 0.48} ${cx - rMain * 0.75},${cy + rMain * 0.48}" fill="none" stroke="${c.accentHighlight}" stroke-opacity="0.14" stroke-width="1.4"/>
      <polygon points="${cx},${cy + rMain} ${cx + rMain * 0.75},${cy - rMain * 0.48} ${cx - rMain * 0.75},${cy - rMain * 0.48}" fill="none" stroke="${c.accent}" stroke-opacity="0.14" stroke-width="1.4"/>
    `;
  } else if (template.decorStyle === 'obsidian_bevel') {
    inner = `
      <circle cx="${cx}" cy="${cy}" r="${rMain}" fill="none" stroke="${c.accent}" stroke-opacity="0.18" stroke-width="1.2"/>
      <line x1="${cx - rMain}" y1="${cy}" x2="${cx + rMain}" y2="${cy}" stroke="${c.accent}" stroke-opacity="0.10" stroke-width="1"/>
      <line x1="${cx}" y1="${cy - rMain}" x2="${cx}" y2="${cy + rMain}" stroke="${c.accent}" stroke-opacity="0.10" stroke-width="1"/>
    `;
  } else if (template.decorStyle === 'ivory_hairline' || template.decorStyle === 'sage_grid') {
    inner = `
      <circle cx="${cx}" cy="${cy}" r="${Math.round(rMain * 0.9)}" fill="none" stroke="${c.borderSecondary}" stroke-opacity="0.22" stroke-width="1.1"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(rMain * 0.65)}" fill="none" stroke="${c.accent}" stroke-opacity="0.12" stroke-width="1"/>
    `;
  } else if (template.decorStyle === 'broadcast_zodiac_chakra') {
    const isSprite = Boolean(options?.isSprite);
    const isVertical = height > width;
    const isWide = width > height * 1.35;
    const wheelCx = isSprite
      ? Math.round(width / 2)
      : isVertical
        ? Math.round(width * 0.362)
        : isWide
          ? Math.round(width * 0.225)
          : Math.round(width * 0.295);
    const wheelCy = isSprite
      ? Math.round(height / 2)
      : isVertical
        ? Math.round(height * 0.286)
        : isWide
          ? Math.round(height * 0.44)
          : Math.round(height * 0.31);
    const wheelR = isSprite
      ? Math.round(width * 0.44)
      : isVertical
        ? Math.round(width * 0.305)
        : isWide
          ? Math.round(height * 0.29)
          : Math.round(width * 0.23);
    inner = buildBroadcastZodiacWheelMarkup(wheelCx, wheelCy, wheelR);
    if (!isSprite) {
      inner = `${buildBroadcastBackdropDecorSvg(width, height)}${inner}`;
    }
  }

  if (options?.innerOnly) return inner;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inner}</svg>`;
}

/**
 * Generates template-specific outer framing border & sacred corner ornaments.
 */
export function buildTemplateFrameSvg(
  width: number,
  height: number,
  template: VideoTemplateConfig,
  options?: { innerOnly?: boolean }
): string {
  const c = template.colors;
  const bx1 = 22;
  const by1 = 22;
  const bx2 = width - 22;
  const by2 = height - 22;
  const wOuter = width - 44;
  const hOuter = height - 44;
  const cx = width / 2;
  const cy = height / 2;

  let markup = '';
  if (template.layoutVariant === 'ivory_editorial_split' || template.layoutVariant === 'minimal_bento_grid') {
    markup = `
      <rect x="${bx1}" y="${by1}" width="${wOuter}" height="${hOuter}" rx="${template.cardRadius}" fill="none" stroke="${c.borderPrimary}" stroke-opacity="0.72" stroke-width="1.6"/>
      <rect x="${bx1 + 10}" y="${by1 + 10}" width="${wOuter - 20}" height="${hOuter - 20}" rx="${Math.max(4, template.cardRadius - 6)}" fill="none" stroke="${c.borderSecondary}" stroke-opacity="0.45" stroke-width="0.9"/>
      <line x1="${cx - 110}" y1="${by1}" x2="${cx + 110}" y2="${by1}" stroke="${c.accent}" stroke-width="3" stroke-linecap="round"/>
      <line x1="${cx - 110}" y1="${by2}" x2="${cx + 110}" y2="${by2}" stroke="${c.accent}" stroke-width="3" stroke-linecap="round"/>
    `;
  } else if (template.layoutVariant === 'heritage_temple_arch') {
    markup = `
      <rect x="${bx1}" y="${by1}" width="${wOuter}" height="${hOuter}" rx="12" fill="none" stroke="${c.borderPrimary}" stroke-opacity="0.9" stroke-width="2.6"/>
      <rect x="${bx1 + 11}" y="${by1 + 11}" width="${wOuter - 22}" height="${hOuter - 22}" rx="8" fill="none" stroke="${c.accent}" stroke-opacity="0.42" stroke-width="1.2"/>
      <path d="M ${cx - 150} ${by1} Q ${cx - 75} ${by1 - 16} ${cx} ${by1 - 10} Q ${cx + 75} ${by1 - 16} ${cx + 150} ${by1}" fill="none" stroke="${c.accentHighlight}" stroke-width="3.2"/>
      <path d="M ${bx1} ${cy - 110} L ${bx1 + 14} ${cy - 92} L ${bx1 + 14} ${cy + 92} L ${bx1} ${cy + 110}" fill="none" stroke="${c.accentHighlight}" stroke-width="2.2"/>
      <path d="M ${bx2} ${cy - 110} L ${bx2 - 14} ${cy - 92} L ${bx2 - 14} ${cy + 92} L ${bx2} ${cy + 110}" fill="none" stroke="${c.accentHighlight}" stroke-width="2.2"/>
      <polygon points="${cx},${by1 - 9} ${cx + 18},${by1 + 2} ${cx},${by1 + 12} ${cx - 18},${by1 + 2}" fill="${c.bgPrimary}" stroke="${c.accentHighlight}" stroke-width="2"/>
    `;
  } else if (template.layoutVariant === 'obsidian_monolith') {
    const cl = 52;
    markup = `
      <rect x="${bx1}" y="${by1}" width="${wOuter}" height="${hOuter}" rx="8" fill="none" stroke="${c.borderPrimary}" stroke-opacity="0.85" stroke-width="2.2"/>
      <path d="M ${bx1} ${by1 + cl} L ${bx1} ${by1} L ${bx1 + cl} ${by1}" fill="none" stroke="${c.accentHighlight}" stroke-width="4.2"/>
      <path d="M ${bx2 - cl} ${by1} L ${bx2} ${by1} L ${bx2} ${by1 + cl}" fill="none" stroke="${c.accentHighlight}" stroke-width="4.2"/>
      <path d="M ${bx1} ${by2 - cl} L ${bx1} ${by2} L ${bx1 + cl} ${by2}" fill="none" stroke="${c.accentHighlight}" stroke-width="4.2"/>
      <path d="M ${bx2 - cl} ${by2} L ${bx2} ${by2} L ${bx2} ${by2 - cl}" fill="none" stroke="${c.accentHighlight}" stroke-width="4.2"/>
      <polygon points="${cx},${by1 - 5} ${cx + 14},${by1} ${cx},${by1 + 5} ${cx - 14},${by1}" fill="${c.accentHighlight}"/>
      <polygon points="${cx},${by2 - 5} ${cx + 14},${by2} ${cx},${by2 + 5} ${cx - 14},${by2}" fill="${c.accentHighlight}"/>
    `;
  } else if (template.layoutVariant === 'broadcast_astro_reel') {
    // Full-bleed edge-to-edge broadcast canvas with zero outer golden perimeter border
    markup = '';
  } else {
    // Royal Emerald, Cosmic Galaxy, Sacred Teal, Royal Amethyst
    const lotusCorner = (lx: number, ly: number) => `
      <circle cx="${lx}" cy="${ly}" r="13" fill="${c.bgPrimary}" fill-opacity="0.9" stroke="${c.accentHighlight}" stroke-width="1.8"/>
      <circle cx="${lx}" cy="${ly}" r="5" fill="${c.accent}"/>
    `;
    markup = `
      <rect x="${bx1}" y="${by1}" width="${wOuter}" height="${hOuter}" rx="${template.cardRadius}" fill="none" stroke="${c.borderPrimary}" stroke-opacity="0.88" stroke-width="2.4"/>
      <rect x="${bx1 + 9}" y="${by1 + 9}" width="${wOuter - 18}" height="${hOuter - 18}" rx="${Math.max(8, template.cardRadius - 5)}" fill="none" stroke="${c.borderSecondary}" stroke-opacity="0.45" stroke-width="1.1"/>
      <path d="M ${cx - 125} ${by1} Q ${cx} ${by1 - 14} ${cx + 125} ${by1}" fill="none" stroke="${c.accentHighlight}" stroke-width="2.6"/>
      ${lotusCorner(bx1 + 18, by1 + 18)}
      ${lotusCorner(bx2 - 18, by1 + 18)}
      ${lotusCorner(bx1 + 18, by2 - 18)}
      ${lotusCorner(bx2 - 18, by2 - 18)}
    `;
  }

  if (options?.innerOnly) return markup;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${markup}</svg>`;
}

/**
 * Generates vertical looping particle spritesheet colored specifically to the selected template.
 */
export function buildTemplateParticlesSvg(width: number, height: number, template: VideoTemplateConfig): string {
  const doubleH = height * 2;
  const c = template.colors;
  const particles: string[] = [];
  const count = Math.round((width * height) / 40000);
  let seed = 73856093;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const px = Math.round(32 + rand() * (width - 64));
    const py = Math.round(rand() * height);
    const radius = 2.0 + rand() * 4.4;
    const opacity = 0.25 + rand() * 0.55;
    const isStar = i % 4 === 0;

    for (const offsetY of [0, height]) {
      const cy = py + offsetY;
      if (isStar) {
        const arm = Math.round(radius * 2.3);
        particles.push(
          `<g opacity="${opacity.toFixed(2)}">
            <circle cx="${px}" cy="${cy}" r="${(radius * 2.4).toFixed(1)}" fill="url(#pOrb)"/>
            <path d="M ${px} ${cy - arm} L ${px + 1.8} ${cy - 1.8} L ${px + arm} ${cy} L ${px + 1.8} ${cy + 1.8} L ${px} ${cy + arm} L ${px - 1.8} ${cy + 1.8} L ${px - arm} ${cy} L ${px - 1.8} ${cy - 1.8} Z" fill="${c.particlePrimary}"/>
          </g>`
        );
      } else {
        particles.push(
          `<circle cx="${px}" cy="${cy}" r="${radius.toFixed(1)}" fill="url(#pOrb)" opacity="${opacity.toFixed(2)}"/>`
        );
      }
    }
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${doubleH}" viewBox="0 0 ${width} ${doubleH}">
      <defs>
        <radialGradient id="pOrb" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${c.particlePrimary}" stop-opacity="1"/>
          <stop offset="48%" stop-color="${c.particleSecondary}" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="${c.particleSecondary}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${particles.join('\n')}
    </svg>
  `;
}

/**
 * Generates a small crisp inline vector icon for symmetrical Info Cards (Sun, Clock, Star, Spark).
 */
function buildInfoCardIconSvg(x: number, y: number, idx: number, color: string): string {
  if (idx % 4 === 0) {
    return `<g transform="translate(${x}, ${y})" stroke="${color}" fill="none" stroke-width="2" stroke-linecap="round">
      <circle cx="0" cy="0" r="10"/>
      <polyline points="0,-5 0,0 4,3"/>
    </g>`;
  }
  if (idx % 4 === 1) {
    return `<g transform="translate(${x}, ${y})" stroke="${color}" fill="none" stroke-width="2">
      <circle cx="0" cy="0" r="5"/>
      <ellipse cx="0" cy="0" rx="12" ry="5" transform="rotate(-25)"/>
    </g>`;
  }
  if (idx % 4 === 2) {
    return `<path d="M ${x} ${y - 11} L ${x + 3} ${y - 3} L ${x + 11} ${y} L ${x + 3} ${y + 3} L ${x} ${y + 11} L ${x - 3} ${y + 3} L ${x - 11} ${y} L ${x - 3} ${y - 3} Z" fill="${color}"/>`;
  }
  return `<g transform="translate(${x}, ${y})" stroke="${color}" fill="none" stroke-width="2">
    <polygon points="0,-10 9,6 -9,6"/>
    <circle cx="0" cy="2" r="2" fill="${color}"/>
  </g>`;
}

/**
 * Unified Isomorphic Slide SVG Composer:
 * Used identically by Frontend Live Preview, Design Comparison, Creative Studio PNGs, and FFmpeg MP4 Video Engine.
 */
export function buildTemplateSlideSvg(params: {
  width: number;
  height: number;
  template: VideoTemplateConfig;
  slide: DesignSlideInput;
  footerLeft?: string;
  footerRight?: string;
  slideIndex?: number;
  totalSlides?: number;
  transparentBackdrop?: boolean;
  fullyTransparent?: boolean;
  omitDecorAndBorder?: boolean;
  useRasterAssets?: boolean;
}): { svg: string; layout: ComputedSlideLayout } {
  const {
    width,
    height,
    template,
    slide,
    footerLeft = 'dashamarg.com',
    footerRight = '',
    slideIndex,
    totalSlides,
    transparentBackdrop = false,
    fullyTransparent = false,
    omitDecorAndBorder = false,
    useRasterAssets = false,
  } = params;

  const layout = computeAndValidateSlideLayout({ width, height, template, slide });
  if (template.layoutVariant === 'broadcast_astro_reel') {
    const bRes = buildBroadcastSlideSvg({
      width,
      height,
      template,
      slide,
      fullyTransparent,
      omitDecorAndBorder,
      useRasterAssets,
    });
    return { svg: bRes.svg, layout: { ...layout, validation: bRes.validation } };
  }
  const c = template.colors;
  const t = template.typography;
  const hero = extractHeroNumberOrGlyph(slide);

  const shadowFilter = c.isLightTheme ? 'url(#softShadow)' : 'url(#crispShadow)';

  // --- A. HEADER SECTION (Distinct per template variant) ---
  let headerSvg = '';
  const brandCenterX = width / 2;
  if (template.layoutVariant === 'ivory_editorial_split' || template.layoutVariant === 'minimal_bento_grid') {
    const fittedKickerSize = fitFontSizeToWidth(slide.kicker, layout.contentW * 0.52, layout.isWide ? 19 : 21, 14);
    headerSvg = `
      <text x="${layout.padX}" y="${layout.brandTitleY}" fill="${c.accentHighlight}" font-family="${t.displayFont}" font-weight="bold" font-size="${layout.isWide ? 24 : 27}" letter-spacing="${t.letterSpacingBrand}">DASHAMARG</text>
      <text x="${width - layout.padX}" y="${layout.brandTitleY}" text-anchor="end" fill="${c.textMuted}" font-family="${t.bodyDevanagariFont}" font-size="${fittedKickerSize}">${escapeXml(slide.kicker)}</text>
      <line x1="${layout.padX}" y1="${layout.headerDividerY - 6}" x2="${width - layout.padX}" y2="${layout.headerDividerY - 6}" stroke="${c.borderPrimary}" stroke-opacity="0.55" stroke-width="1.5"/>
    `;
  } else {
    const fittedKickerSize = fitFontSizeToWidth(slide.kicker, layout.contentW * 0.9, layout.isWide ? 19 : 22, 15);
    headerSvg = `
      <text x="${brandCenterX}" y="${layout.brandTitleY}" text-anchor="middle" fill="${c.accentHighlight}" filter="${shadowFilter}" font-family="${t.displayFont}" font-weight="bold" font-size="${layout.isWide ? 26 : 29}" letter-spacing="${t.letterSpacingBrand}">DASHAMARG</text>
      <text x="${brandCenterX}" y="${layout.kickerY}" text-anchor="middle" fill="${c.textMuted}" filter="${shadowFilter}" font-family="${t.bodyDevanagariFont}" font-size="${fittedKickerSize}">${escapeXml(slide.kicker)}</text>
      <line x1="${layout.padX}" y1="${layout.headerDividerY}" x2="${width - layout.padX}" y2="${layout.headerDividerY}" stroke="url(#accentStroke)" stroke-opacity="0.65" stroke-width="1.8"/>
    `;
  }

  // --- B. MAIN HEADING & HERO NUMBER / MEDALLION (Zero circle/diamond overflow, balanced centering) ---
  const heroBoxSize = layout.heroBoxSize;
  const heroRadius = Math.round(heroBoxSize / 2);
  const heroRightSide =
    template.layoutVariant === 'ivory_editorial_split' ||
    template.layoutVariant === 'minimal_bento_grid' ||
    template.layoutVariant === 'obsidian_monolith';

  const heroCx = heroRightSide
    ? width - layout.padX - heroRadius - 2
    : layout.padX + heroRadius + 2;
  const heroCy = layout.heroTopY + heroRadius + 4;

  const textBlockLeftX = heroRightSide ? layout.padX : layout.padX + heroBoxSize + (layout.isVertical ? 34 : 30);

  // Scale hero primary glyph/number strictly to fit inside the circle/diamond/square with clean inner padding
  const isDiamondEmblem = template.layoutVariant === 'teal_sacred_lattice';
  const isRectEmblem =
    template.layoutVariant === 'minimal_bento_grid' ||
    template.layoutVariant === 'obsidian_monolith' ||
    template.layoutVariant === 'ivory_editorial_split';
  const heroInnerMaxW = isDiamondEmblem
    ? heroRadius * 1.06
    : isRectEmblem
      ? heroBoxSize * 0.78
      : heroRadius * 1.44;
  const maxNumFont = Math.round(heroRadius * (hero.isNumeric ? 0.80 : 0.72));
  const numFontSize = fitFontSizeToWidth(hero.primaryText, heroInnerMaxW, maxNumFont, 20, true);
  const primaryTextY = heroCy + Math.round(numFontSize * 0.34) - 4;

  // Render hero label inside a crisp centered caption pill anchored cleanly at the bottom rim of the emblem
  const maxLabelPillW = heroBoxSize + (layout.isVertical ? 34 : 26);
  const labelFontSize = fitFontSizeToWidth(
    hero.label,
    maxLabelPillW - 24,
    layout.isVertical ? 17 : 15,
    12,
    true
  );
  const labelPillW = Math.min(
    maxLabelPillW,
    Math.max(Math.round(heroBoxSize * 0.62), Math.round(measureTextWidthPx(hero.label, labelFontSize, true) + 28))
  );
  const labelPillH = layout.isVertical ? 30 : 26;
  const labelPillX = Math.round(heroCx - labelPillW / 2);
  const labelPillY = Math.round(heroCy + heroRadius - labelPillH * 0.48);
  const labelTextY = Math.round(labelPillY + labelPillH / 2 + labelFontSize * 0.34);

  const heroLabelPillSvg = `
    <g filter="${shadowFilter}">
      <rect x="${labelPillX}" y="${labelPillY}" width="${labelPillW}" height="${labelPillH}" rx="${Math.round(labelPillH / 2)}" fill="${c.badgeBg}" stroke="url(#accentStroke)" stroke-width="1.4"/>
      <text x="${heroCx}" y="${labelTextY}" text-anchor="middle" fill="${c.badgeText}" font-family="${t.bodyDevanagariFont}" font-weight="bold" font-size="${labelFontSize}">${escapeXml(hero.label)}</text>
    </g>
  `;

  let heroEmblemSvg = '';
  if (isRectEmblem) {
    const rx = template.layoutVariant === 'obsidian_monolith' ? 12 : 18;
    heroEmblemSvg = `
      <g filter="${shadowFilter}">
        <rect x="${heroCx - heroRadius}" y="${heroCy - heroRadius}" width="${heroBoxSize}" height="${heroBoxSize}" rx="${rx}" fill="${c.numberBadgeBg}" stroke="${c.borderPrimary}" stroke-width="2.2"/>
        ${
          template.layoutVariant === 'ivory_editorial_split'
            ? `<rect x="${heroCx - heroRadius + 9}" y="${heroCy - heroRadius + 9}" width="${heroBoxSize - 18}" height="${heroBoxSize - 18}" rx="10" fill="none" stroke="${c.borderSecondary}" stroke-width="1"/>`
            : ''
        }
        <text x="${heroCx}" y="${primaryTextY}" text-anchor="middle" fill="${c.numberBadgeText}" font-family="${t.displayFont}" font-weight="bold" font-size="${numFontSize}">${escapeXml(hero.primaryText)}</text>
      </g>
      ${heroLabelPillSvg}
    `;
  } else if (isDiamondEmblem) {
    heroEmblemSvg = `
      <g filter="${shadowFilter}">
        <circle cx="${heroCx}" cy="${heroCy}" r="${heroRadius + 10}" fill="url(#accentGlow)" opacity="0.26"/>
        <polygon points="${heroCx},${heroCy - heroRadius} ${heroCx + heroRadius},${heroCy} ${heroCx},${heroCy + heroRadius} ${heroCx - heroRadius},${heroCy}" fill="${c.numberBadgeBg}" stroke="url(#accentStroke)" stroke-width="2.4"/>
        <text x="${heroCx}" y="${primaryTextY}" text-anchor="middle" fill="${c.numberBadgeText}" font-family="${t.displayFont}" font-weight="bold" font-size="${numFontSize}">${escapeXml(hero.primaryText)}</text>
      </g>
      ${heroLabelPillSvg}
    `;
  } else {
    // Circular Sacred Medallion (Royal Emerald, Cosmic Galaxy, Traditional Heritage, Royal Amethyst)
    const spokes = Array.from({ length: 12 }, (_, idx) => {
      const rad = (idx * 30 * Math.PI) / 180;
      const x1 = heroCx + Math.cos(rad) * (heroRadius - 9);
      const y1 = heroCy + Math.sin(rad) * (heroRadius - 9);
      const x2 = heroCx + Math.cos(rad) * (heroRadius + 2);
      const y2 = heroCy + Math.sin(rad) * (heroRadius + 2);
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c.accentHighlight}" stroke-opacity="0.7" stroke-width="1.6"/>`;
    }).join('');
    heroEmblemSvg = `
      <g filter="${shadowFilter}">
        <circle cx="${heroCx}" cy="${heroCy}" r="${heroRadius + 14}" fill="url(#accentGlow)" opacity="0.34"/>
        <circle cx="${heroCx}" cy="${heroCy}" r="${heroRadius}" fill="${c.numberBadgeBg}" stroke="url(#accentStroke)" stroke-width="2.6"/>
        <circle cx="${heroCx}" cy="${heroCy}" r="${Math.max(14, heroRadius - 12)}" fill="none" stroke="${c.borderSecondary}" stroke-opacity="0.55" stroke-dasharray="3 3" stroke-width="1.2"/>
        ${spokes}
        <text x="${heroCx}" y="${primaryTextY}" text-anchor="middle" fill="${c.numberBadgeText}" font-family="${t.displayFont}" font-weight="bold" font-size="${numFontSize}">${escapeXml(hero.primaryText)}</text>
      </g>
      ${heroLabelPillSvg}
    `;
  }

  // Vertically center [badge + headline] beside the hero emblem
  const badgeH = slide.badgeText ? (layout.isWide ? 32 : 38) : 0;
  const badgeGap = slide.badgeText ? (layout.isVertical ? 18 : 14) : 0;
  const headlineTextStackH = (layout.headlineLines.length - 1) * layout.headlineLineH + Math.round(layout.headlineSize * 0.82);
  const fullTextStackH = badgeH + badgeGap + headlineTextStackH;
  const stackStartTopY = layout.heroTopY + Math.max(4, Math.round((layout.heroBlockH - fullTextStackH) / 2));

  const badgeFontSize = layout.isWide ? 16 : 18;
  const maxBadgeAvailW = Math.max(180, layout.contentW - heroBoxSize - 36);
  const badgeW = slide.badgeText
    ? Math.min(maxBadgeAvailW, Math.max(160, Math.round(measureTextWidthPx(slide.badgeText, badgeFontSize, true) + 48)))
    : 0;
  const badgeY = stackStartTopY;
  const badgeTextY = Math.round(badgeY + badgeH / 2 + badgeFontSize * 0.34);

  const badgeSvg = slide.badgeText
    ? `<g filter="${shadowFilter}">
         <rect x="${textBlockLeftX}" y="${badgeY}" width="${badgeW}" height="${badgeH}" rx="${template.layoutVariant === 'obsidian_monolith' ? 6 : Math.round(badgeH / 2)}" fill="${c.badgeBg}" stroke="${c.borderPrimary}" stroke-opacity="0.85" stroke-width="1.3"/>
         <text x="${textBlockLeftX + badgeW / 2}" y="${badgeTextY}" text-anchor="middle" fill="${c.badgeText}" font-family="${t.bodyDevanagariFont}" font-weight="bold" font-size="${badgeFontSize}">${escapeXml(slide.badgeText)}</text>
       </g>`
    : '';

  const headlineFirstBaselineY = stackStartTopY + badgeH + badgeGap + Math.round(layout.headlineSize * 0.82);
  const headlineSvg = layout.headlineLines
    .map(
      (line, idx) =>
        `<text x="${textBlockLeftX}" y="${headlineFirstBaselineY + idx * layout.headlineLineH}" fill="${c.textHeading}" filter="${shadowFilter}" font-family="${t.headingDevanagariFont}" font-weight="${t.headingWeight}" font-size="${layout.headlineSize}">${escapeXml(line)}</text>`
    )
    .join('');

  // --- C. GUIDANCE CARD SECTION (Optically centered vertically with equal top & bottom padding!) ---
  const bodyBlockVisualH =
    layout.bodyLines.length > 0
      ? (layout.bodyLines.length - 1) * layout.bodyLineH + Math.round(layout.bodySize * 0.80)
      : 0;
  const bodyFirstBaselineY = Math.round(
    layout.bodyCardTopY + (layout.bodyCardH - bodyBlockVisualH) / 2 + layout.bodySize * 0.78
  );
  const cardCornerInset = Math.max(24, template.cardRadius + 10);

  const bodyCardSvg = `
    <g filter="${shadowFilter}">
      <rect x="${layout.padX}" y="${layout.bodyCardTopY}" width="${layout.contentW}" height="${layout.bodyCardH}" rx="${template.cardRadius}" fill="${c.surfaceCard}" fill-opacity="${c.surfaceCardOpacity}" stroke="url(#accentStroke)" stroke-opacity="0.82" stroke-width="${template.borderWidth}"/>
      ${
        template.layoutVariant === 'heritage_temple_arch' || template.layoutVariant === 'emerald_mandala_crown'
          ? `<rect x="${layout.padX + 8}" y="${layout.bodyCardTopY + 8}" width="${layout.contentW - 16}" height="${layout.bodyCardH - 16}" rx="${Math.max(6, template.cardRadius - 6)}" fill="none" stroke="${c.borderSecondary}" stroke-opacity="0.32" stroke-width="1"/>`
          : ''
      }
      <line x1="${layout.padX + cardCornerInset}" y1="${layout.bodyCardTopY + 14}" x2="${layout.padX + Math.min(layout.contentW - cardCornerInset, cardCornerInset + 140)}" y2="${layout.bodyCardTopY + 14}" stroke="${c.accentHighlight}" stroke-opacity="0.65" stroke-width="2.6" stroke-linecap="round"/>
      ${layout.bodyLines
        .map(
          (line, idx) =>
            `<text x="${layout.padX + layout.bodyInnerPadX}" y="${bodyFirstBaselineY + idx * layout.bodyLineH}" fill="${c.textBody}" font-family="${t.bodyDevanagariFont}" font-size="${layout.bodySize}">${escapeXml(line)}</text>`
        )
        .join('')}
    </g>
  `;

  // --- D. INFORMATION CARDS / 4-PILLAR BARS SECTION (Symmetric padding, zero overlap, responsive grid!) ---
  let infoSvg = '';
  if (layout.barsCount > 0 && slide.bars) {
    const items = slide.bars.slice(0, 4);
    const barGap = 20;
    const cols = layout.barsGridMode ? 2 : 1;
    const colGap = 24;
    const rowW = cols === 2 ? (layout.contentW - colGap) / 2 : layout.contentW;
    const rowH = layout.infoCardH;
    const trackH = layout.isWide ? 10 : 12;

    infoSvg = items
      .map((b, idx) => {
        const colIdx = cols === 2 ? idx % 2 : 0;
        const rowIdx = cols === 2 ? Math.floor(idx / 2) : idx;
        const rxCard = layout.padX + colIdx * (rowW + colGap);
        const ryCard = layout.infoTopY + rowIdx * (rowH + layout.infoRowGap);
        const pct = Math.max(4, Math.min(100, b.score));
        const innerPadX = layout.isVertical ? 32 : 26;
        const barW = rowW - innerPadX * 2;
        const fillW = Math.round((barW * pct) / 100);

        const labelSize = fitFontSizeToWidth(
          b.label,
          rowW - innerPadX * 2 - 120,
          layout.isVertical ? 26 : 22,
          16,
          true
        );
        const scoreSize = layout.isVertical ? 28 : 23;
        // Center the (text + gap + bar) stack symmetrically inside rowH
        const innerGroupH = Math.round(labelSize * 0.8) + 18 + trackH;
        const groupTopY = ryCard + Math.round((rowH - innerGroupH) / 2);
        const textBaselineY = groupTopY + Math.round(labelSize * 0.8);
        const barY = textBaselineY + 18;

        return `
          <g filter="${shadowFilter}">
            <rect x="${rxCard}" y="${ryCard}" width="${rowW}" height="${rowH}" rx="${Math.max(10, template.cardRadius - 4)}" fill="${c.surfaceInfoCard}" fill-opacity="${c.surfaceCardOpacity}" stroke="${c.borderPrimary}" stroke-opacity="0.62" stroke-width="1.6"/>
            <text x="${rxCard + innerPadX}" y="${textBaselineY}" fill="${c.textHeading}" font-family="${t.bodyDevanagariFont}" font-weight="bold" font-size="${labelSize}">${escapeXml(b.label)}</text>
            <text x="${rxCard + rowW - innerPadX}" y="${textBaselineY}" text-anchor="end" fill="${c.accentHighlight}" font-family="${t.displayFont}" font-weight="bold" font-size="${scoreSize}">${pct}/100</text>
            <rect x="${rxCard + innerPadX}" y="${barY}" width="${barW}" height="${trackH}" rx="${Math.round(trackH / 2)}" fill="${c.borderSecondary}" fill-opacity="0.26"/>
            <rect x="${rxCard + innerPadX}" y="${barY}" width="${fillW}" height="${trackH}" rx="${Math.round(trackH / 2)}" fill="url(#accentStroke)"/>
          </g>
        `;
      })
      .join('');
    void barGap;
  } else if (layout.metricsCount > 0 && slide.metrics) {
    const items = slide.metrics.slice(0, 4);
    const colGap = layout.isVertical ? 22 : 18;
    const cols = layout.metricsGridCols;
    const cardH = layout.infoCardH;

    infoSvg = items
      .map((m, idx) => {
        let cardX = layout.padX;
        let cardY = layout.infoTopY;
        let cardW = layout.contentW;

        if (cols === 2) {
          // For 3 items in vertical (2-column): first 2 sit side-by-side, 3rd spans full width cleanly!
          const isFeaturedFullRow = items.length === 3 && idx === 2;
          if (isFeaturedFullRow) {
            cardX = layout.padX;
            cardY = layout.infoTopY + cardH + layout.infoRowGap;
            cardW = layout.contentW;
          } else {
            const colIdx = idx % 2;
            const rowIdx = Math.floor(idx / 2);
            const halfW = (layout.contentW - colGap) / 2;
            cardX = layout.padX + colIdx * (halfW + colGap);
            cardY = layout.infoTopY + rowIdx * (cardH + layout.infoRowGap);
            cardW = halfW;
          }
        } else {
          cardW = (layout.contentW - colGap * (items.length - 1)) / items.length;
          cardX = layout.padX + idx * (cardW + colGap);
          cardY = layout.infoTopY;
        }

        const innerPadX = layout.isVertical ? 28 : 22;
        const iconX = cardX + cardW - innerPadX - 10;
        const iconY = cardY + Math.round(cardH * 0.30);

        const maxLabelW = Math.max(80, cardW - innerPadX * 2 - 36);
        const labelFontSize = fitFontSizeToWidth(m.label, maxLabelW, layout.isVertical ? 24 : 20, 14);
        const maxValW = Math.max(90, cardW - innerPadX * 2);
        const valueFontSize = fitFontSizeToWidth(
          m.value,
          maxValW,
          layout.isVertical ? 38 : layout.isWide ? 30 : 28,
          18,
          true
        );

        // Optically center label + value vertically inside cardH
        const innerTextSpanH = Math.round(labelFontSize * 0.8) + (layout.isVertical ? 22 : 16) + Math.round(valueFontSize * 0.8);
        const topStart = cardY + Math.round((cardH - innerTextSpanH) / 2);
        const labelBaselineY = topStart + Math.round(labelFontSize * 0.82);
        const valueBaselineY = labelBaselineY + (layout.isVertical ? 22 : 16) + Math.round(valueFontSize * 0.82);

        return `
          <g filter="${shadowFilter}">
            <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="${Math.max(12, template.cardRadius - 4)}" fill="${c.surfaceInfoCard}" fill-opacity="${c.surfaceCardOpacity}" stroke="url(#accentStroke)" stroke-opacity="0.78" stroke-width="1.8"/>
            <line x1="${cardX + innerPadX}" y1="${cardY + 12}" x2="${cardX + Math.min(cardW - innerPadX, innerPadX + 76)}" y2="${cardY + 12}" stroke="${c.accentHighlight}" stroke-opacity="0.72" stroke-width="2.5" stroke-linecap="round"/>
            ${buildInfoCardIconSvg(iconX, iconY, idx, c.accent)}
            <text x="${cardX + innerPadX}" y="${labelBaselineY}" fill="${c.textMuted}" font-family="${t.bodyDevanagariFont}" font-size="${labelFontSize}">${escapeXml(m.label)}</text>
            <text x="${cardX + innerPadX}" y="${valueBaselineY}" fill="${c.accentHighlight}" font-family="${t.headingDevanagariFont}" font-weight="bold" font-size="${valueFontSize}">${escapeXml(m.value)}</text>
          </g>
        `;
      })
      .join('');
  }

  // --- F. CLOSING MESSAGE HIGHLIGHT BANNER (Exact optical vertical centering) ---
  const closingTextBlockH =
    layout.closingLines.length > 0
      ? (layout.closingLines.length - 1) * layout.closingLineH + Math.round(layout.closingSize * 0.80)
      : 0;
  const closingFirstBaselineY = Math.round(
    layout.closingTopY + (layout.closingH - closingTextBlockH) / 2 + layout.closingSize * 0.78
  );
  const closingMidY = Math.round(layout.closingTopY + layout.closingH / 2);

  const closingSvg =
    layout.closingH > 0 && layout.closingLines.length > 0
      ? `<g filter="${shadowFilter}">
           <rect x="${layout.padX}" y="${layout.closingTopY}" width="${layout.contentW}" height="${layout.closingH}" rx="${Math.max(12, template.cardRadius - 4)}" fill="${c.badgeBg}" fill-opacity="0.94" stroke="url(#accentStroke)" stroke-width="1.8"/>
           <polygon points="${layout.padX + 26},${closingMidY - 5} ${layout.padX + 31},${closingMidY} ${layout.padX + 26},${closingMidY + 5} ${layout.padX + 21},${closingMidY}" fill="${c.accentHighlight}" fill-opacity="0.72"/>
           <polygon points="${layout.padX + layout.contentW - 26},${closingMidY - 5} ${layout.padX + layout.contentW - 21},${closingMidY} ${layout.padX + layout.contentW - 26},${closingMidY + 5} ${layout.padX + layout.contentW - 31},${closingMidY}" fill="${c.accentHighlight}" fill-opacity="0.72"/>
           ${layout.closingLines
             .map(
               (line, idx) =>
                 `<text x="${width / 2}" y="${closingFirstBaselineY + idx * layout.closingLineH}" text-anchor="middle" fill="${c.badgeText}" font-family="${t.headingDevanagariFont}" font-weight="bold" font-size="${layout.closingSize}">${escapeXml(line)}</text>`
             )
             .join('')}
         </g>`
      : '';

  // --- G. FOOTER & CLEAN SEGMENTED STAGE PILLS ---
  const resolvedFooterRight = footerRight || (slideIndex && totalSlides ? `${slideIndex} / ${totalSlides}` : '');
  let stageIndicatorSvg = '';
  if (slideIndex && totalSlides && totalSlides > 1) {
    const segGap = 10;
    const segW = layout.isWide ? 42 : 34;
    const totalSegW = totalSlides * segW + (totalSlides - 1) * segGap;
    const segStartX = Math.round((width - totalSegW) / 2);
    stageIndicatorSvg = Array.from({ length: totalSlides }, (_, idx) => {
      const sx = segStartX + idx * (segW + segGap);
      const isDoneOrCurrent = idx + 1 <= slideIndex;
      const isCurrent = idx + 1 === slideIndex;
      return `<rect x="${sx}" y="${layout.progressBarY}" width="${segW}" height="${isCurrent ? 6 : 4}" rx="3" fill="${isDoneOrCurrent ? c.accentHighlight : c.borderSecondary}" fill-opacity="${isCurrent ? 1 : isDoneOrCurrent ? 0.55 : 0.28}"/>`;
    }).join('');
  }

  const footerSvg = `
    ${stageIndicatorSvg}
    <text x="${layout.padX}" y="${layout.footerBaselineY}" fill="${c.accentHighlight}" filter="${shadowFilter}" font-family="${t.uiFont}" font-weight="bold" font-size="${layout.isWide ? 19 : 21}">${escapeXml(footerLeft)}</text>
    <text x="${width - layout.padX}" y="${layout.footerBaselineY}" text-anchor="end" fill="${c.textMuted}" filter="${shadowFilter}" font-family="${t.uiFont}" font-size="${layout.isWide ? 19 : 21}">${escapeXml(resolvedFooterRight)}</text>
  `;

  const backdropMarkup = fullyTransparent
    ? ''
    : transparentBackdrop
      ? `<rect width="${width}" height="${height}" fill="url(#centerVignette)"/>`
      : `<rect width="${width}" height="${height}" fill="url(#bgGrad)"/>
         <circle cx="${Math.round(width * 0.84)}" cy="${Math.round(height * 0.16)}" r="${Math.round(width * 0.36)}" fill="url(#accentGlow)" opacity="0.24"/>
         <circle cx="${Math.round(width * 0.16)}" cy="${Math.round(height * 0.84)}" r="${Math.round(width * 0.4)}" fill="url(#accentGlow)" opacity="0.16"/>`;

  const decorMarkup = omitDecorAndBorder ? '' : buildTemplateDecorSvg(width, height, template, { innerOnly: true });
  const frameMarkup = omitDecorAndBorder ? '' : buildTemplateFrameSvg(width, height, template, { innerOnly: true });

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${c.bgPrimary}"/>
          <stop offset="52%" stop-color="${c.bgSecondary}"/>
          <stop offset="100%" stop-color="${c.bgTertiary}"/>
        </linearGradient>
        <linearGradient id="accentStroke" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${c.accentMuted}"/>
          <stop offset="50%" stop-color="${c.accentHighlight}"/>
          <stop offset="100%" stop-color="${c.accent}"/>
        </linearGradient>
        <radialGradient id="accentGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${c.accent}" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="${c.accent}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="centerVignette" cx="50%" cy="40%" r="72%">
          <stop offset="0%" stop-color="${c.bgSecondary}" stop-opacity="0.16"/>
          <stop offset="100%" stop-color="${c.bgPrimary}" stop-opacity="0.72"/>
        </radialGradient>
        <filter id="crispShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#02040A" flood-opacity="0.88"/>
        </filter>
        <filter id="softShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#281E12" flood-opacity="0.14"/>
        </filter>
      </defs>

      ${backdropMarkup}
      ${decorMarkup}
      ${frameMarkup}
      ${headerSvg}
      ${heroEmblemSvg}
      ${badgeSvg}
      ${headlineSvg}
      ${bodyCardSvg}
      ${infoSvg}
      ${closingSvg}
      ${footerSvg}
    </svg>
  `;

  return { svg, layout };
}
