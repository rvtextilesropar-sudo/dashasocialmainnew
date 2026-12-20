export type BackdropSceneKey =
  | 'light_temple_stage'
  | 'marble_lotus_dawn'
  | 'sandstone_mandir_arch'
  | 'rose_palace_courtyard'
  | 'emerald_garden_pavilion'
  | 'broadcast_stage'
  | 'cosmic_temple'
  | 'celestial_backdrop'
  | 'crimson_velvet_sanctum'
  | 'himalayan_twilight_cosmos';

export const BACKDROP_SCENE_PREFIX_MAP: Record<BackdropSceneKey, string> = {
  light_temple_stage: 'vedic_light_temple_stage_bg',
  marble_lotus_dawn: 'bg_marble_lotus_dawn',
  sandstone_mandir_arch: 'bg_sandstone_mandir_arch',
  rose_palace_courtyard: 'bg_rose_palace_courtyard',
  emerald_garden_pavilion: 'bg_emerald_garden_pavilion',
  broadcast_stage: 'vedic_broadcast_stage_bg',
  cosmic_temple: 'vedic_cosmic_temple_bg',
  celestial_backdrop: 'vedic_celestial_backdrop',
  crimson_velvet_sanctum: 'bg_crimson_velvet_sanctum',
  himalayan_twilight_cosmos: 'bg_himalayan_twilight_cosmos',
};

type ExpandedDeityKey =
  | 'ganesh'
  | 'laxmi'
  | 'hanuman'
  | 'vishnu'
  | 'brahma'
  | 'shera_wali';

type ExpandedFrameStyle =
  | 'temple_toran'
  | 'nakshatra_chakra'
  | 'sacred_yantra'
  | 'surya_chandra'
  | 'navagraha_stars'
  | 'editorial_luxe';

export type ExpandedVariantSlug =
  | 'makrana_lotus_ivory'
  | 'sandstone_kesar_dawn'
  | 'rose_quartz_pearl'
  | 'celadon_jasmine_cream'
  | 'champagne_mandir_silk'
  | 'crimson_garbhagriha_gold'
  | 'himalayan_teal_night'
  | 'royal_indigo_celestial'
  | 'obsidian_copper_temple'
  | 'amethyst_cosmos_gold';

export type ExpandedVideoTemplateId = `${ExpandedDeityKey}_${ExpandedVariantSlug}`;

interface DeityProfile {
  key: ExpandedDeityKey;
  title: string;
  shortName: string;
  hindiName: string;
  hindiShort: string;
  accentShift: string;
}

const DEITY_PROFILES: DeityProfile[] = [
  { key: 'ganesh', title: 'Lord Ganesh Ji', shortName: 'Ganesh', hindiName: 'श्री गणेश जी', hindiShort: 'गणेश', accentShift: 'auspicious wisdom' },
  { key: 'laxmi', title: 'Goddess Lakshmi Mata', shortName: 'Mahalaxmi', hindiName: 'माँ महालक्ष्मी', hindiShort: 'महालक्ष्मी', accentShift: 'abundance & grace' },
  { key: 'hanuman', title: 'Lord Hanuman Ji', shortName: 'Hanuman', hindiName: 'श्री हनुमान जी', hindiShort: 'हनुमान', accentShift: 'courage & devotion' },
  { key: 'vishnu', title: 'Lord Vishnu Ji', shortName: 'Narayan', hindiName: 'श्री विष्णु जी', hindiShort: 'नारायण', accentShift: 'cosmic harmony' },
  { key: 'brahma', title: 'Lord Brahma Ji', shortName: 'Brahma', hindiName: 'श्री ब्रह्मा जी', hindiShort: 'ब्रह्मा', accentShift: 'Vedic clarity' },
  { key: 'shera_wali', title: 'Shera Wali Mata', shortName: 'Shera Wali Maa', hindiName: 'शेरा वाली माता', hindiShort: 'शेरा वाली माँ', accentShift: 'fearless shakti' },
];

interface PaletteVariantSpec {
  slug: ExpandedVariantSlug;
  label: string;
  hindiLabel: string;
  backdropKey: BackdropSceneKey;
  frameStyle: ExpandedFrameStyle;
  feeling: string;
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

const PALETTE_VARIANTS: PaletteVariantSpec[] = [
  // --- 5 LIGHT SACRED BACKDROP VARIANTS ---
  {
    slug: 'makrana_lotus_ivory',
    label: 'Makrana Lotus Ivory',
    hindiLabel: 'मकराना कमल आइवरी',
    backdropKey: 'marble_lotus_dawn',
    frameStyle: 'temple_toran',
    feeling: 'Pure, luminous, serene and auspicious',
    bgPrimary: '#FAF4E8',
    bgSecondary: '#FFFDF8',
    bgTertiary: '#F0DFC9',
    surfaceCard: '#FFFDF9',
    surfaceCardOpacity: 0.94,
    surfaceInfoCard: '#FBF0E4',
    borderPrimary: '#C98A2B',
    borderSecondary: '#8F5E1A',
    accent: '#D49A32',
    accentHighlight: '#F7D788',
    accentMuted: '#9A6C29',
    textHeading: '#3A1419',
    textBody: '#2A1412',
    textMuted: '#723A24',
    numberBadgeBg: '#7A1A28',
    numberBadgeText: '#FFF5D6',
    badgeBg: '#9F2135',
    badgeText: '#FFF7DF',
    particlePrimary: '#FFD97D',
    particleSecondary: '#E7A640',
    subtitleText: '#FFF9EE',
    subtitleOutline: '#3A1419',
    subtitleBoxBg: '#3A1419',
    isLightTheme: true,
  },
  {
    slug: 'sandstone_kesar_dawn',
    label: 'Sandstone Kesar Dawn',
    hindiLabel: 'बलुआ पत्थर केसर प्रभात',
    backdropKey: 'sandstone_mandir_arch',
    frameStyle: 'surya_chandra',
    feeling: 'Warm, sunlit, regal and heritage-rich',
    bgPrimary: '#F7E7CE',
    bgSecondary: '#FDF4E3',
    bgTertiary: '#E8C89B',
    surfaceCard: '#FFF9EE',
    surfaceCardOpacity: 0.93,
    surfaceInfoCard: '#F8E7CA',
    borderPrimary: '#B86E1D',
    borderSecondary: '#7E4612',
    accent: '#CE7F23',
    accentHighlight: '#F5C470',
    accentMuted: '#8F561E',
    textHeading: '#3C1B09',
    textBody: '#2C1509',
    textMuted: '#7B3C12',
    numberBadgeBg: '#8A320C',
    numberBadgeText: '#FFF3D2',
    badgeBg: '#B34312',
    badgeText: '#FFF6DE',
    particlePrimary: '#FFD27A',
    particleSecondary: '#EB8F2A',
    subtitleText: '#FFF9EE',
    subtitleOutline: '#3C1B09',
    subtitleBoxBg: '#3C1B09',
    isLightTheme: true,
  },
  {
    slug: 'rose_quartz_pearl',
    label: 'Rose Quartz Pearl',
    hindiLabel: 'गुलाब मोती प्रांगण',
    backdropKey: 'rose_palace_courtyard',
    frameStyle: 'editorial_luxe',
    feeling: 'Graceful, gentle, devotional and refined',
    bgPrimary: '#FBECEF',
    bgSecondary: '#FFF9FA',
    bgTertiary: '#F0D3DC',
    surfaceCard: '#FFFBFD',
    surfaceCardOpacity: 0.94,
    surfaceInfoCard: '#F9E6EC',
    borderPrimary: '#BA7250',
    borderSecondary: '#864830',
    accent: '#C98258',
    accentHighlight: '#F4C9AD',
    accentMuted: '#915742',
    textHeading: '#4A1426',
    textBody: '#32121D',
    textMuted: '#80344C',
    numberBadgeBg: '#7E1A3B',
    numberBadgeText: '#FFF2F6',
    badgeBg: '#A6234F',
    badgeText: '#FFF7F9',
    particlePrimary: '#FFD0DC',
    particleSecondary: '#E79B68',
    subtitleText: '#FFF9FA',
    subtitleOutline: '#4A1426',
    subtitleBoxBg: '#4A1426',
    isLightTheme: true,
  },
  {
    slug: 'celadon_jasmine_cream',
    label: 'Celadon Jasmine Cream',
    hindiLabel: 'चमेली हरित आइवरी',
    backdropKey: 'emerald_garden_pavilion',
    frameStyle: 'sacred_yantra',
    feeling: 'Calm, balanced, airy and rejuvenating',
    bgPrimary: '#EEF4EE',
    bgSecondary: '#FBFDF9',
    bgTertiary: '#D6E4D8',
    surfaceCard: '#FCFDFB',
    surfaceCardOpacity: 0.94,
    surfaceInfoCard: '#E6F0E8',
    borderPrimary: '#3D7A5C',
    borderSecondary: '#24523C',
    accent: '#B89238',
    accentHighlight: '#E6CC80',
    accentMuted: '#587863',
    textHeading: '#143225',
    textBody: '#16271F',
    textMuted: '#34634C',
    numberBadgeBg: '#164632',
    numberBadgeText: '#EFFAF2',
    badgeBg: '#1F5E43',
    badgeText: '#F6FCF8',
    particlePrimary: '#EED48A',
    particleSecondary: '#73B894',
    subtitleText: '#F8FDF9',
    subtitleOutline: '#143225',
    subtitleBoxBg: '#143225',
    isLightTheme: true,
  },
  {
    slug: 'champagne_mandir_silk',
    label: 'Champagne Mandir Silk',
    hindiLabel: 'शैम्पेन मंदिर रेशम',
    backdropKey: 'light_temple_stage',
    frameStyle: 'nakshatra_chakra',
    feeling: 'Editorial, luminous, regal and classic',
    bgPrimary: '#F6EFE0',
    bgSecondary: '#FFFCF5',
    bgTertiary: '#E6D6B7',
    surfaceCard: '#FFFDFA',
    surfaceCardOpacity: 0.94,
    surfaceInfoCard: '#F4EBDA',
    borderPrimary: '#B88D38',
    borderSecondary: '#7D5D1E',
    accent: '#C99B3B',
    accentHighlight: '#F1D487',
    accentMuted: '#8B6D2F',
    textHeading: '#2B2214',
    textBody: '#241D13',
    textMuted: '#685027',
    numberBadgeBg: '#4A3614',
    numberBadgeText: '#FFF4D3',
    badgeBg: '#6B4E1A',
    badgeText: '#FFF7E0',
    particlePrimary: '#F8DC92',
    particleSecondary: '#CFA144',
    subtitleText: '#FFFDF6',
    subtitleOutline: '#2B2214',
    subtitleBoxBg: '#2B2214',
    isLightTheme: true,
  },

  // --- 5 DARK / JEWEL SACRED BACKDROP VARIANTS ---
  {
    slug: 'crimson_garbhagriha_gold',
    label: 'Crimson Garbhagriha Gold',
    hindiLabel: 'गर्भगृह सिंदूरी स्वर्ण',
    backdropKey: 'crimson_velvet_sanctum',
    frameStyle: 'temple_toran',
    feeling: 'Majestic, sacred, opulent and dramatic',
    bgPrimary: '#1C0307',
    bgSecondary: '#3A0710',
    bgTertiary: '#100205',
    surfaceCard: '#32070E',
    surfaceCardOpacity: 0.92,
    surfaceInfoCard: '#1F0409',
    borderPrimary: '#EBB03E',
    borderSecondary: '#A87018',
    accent: '#FFD462',
    accentHighlight: '#FFEBA4',
    accentMuted: '#C99038',
    textHeading: '#FFF8EC',
    textBody: '#FFF6E8',
    textMuted: '#FFDF84',
    numberBadgeBg: '#630917',
    numberBadgeText: '#FFEFB2',
    badgeBg: '#8F1024',
    badgeText: '#FFE9A2',
    particlePrimary: '#FFEBA2',
    particleSecondary: '#FFB73B',
    subtitleText: '#FFF8EE',
    subtitleOutline: '#1C0307',
    subtitleBoxBg: '#1C0307',
    isLightTheme: false,
  },
  {
    slug: 'himalayan_teal_night',
    label: 'Himalayan Teal Night',
    hindiLabel: 'हिमालय नील-हरित रात्रि',
    backdropKey: 'himalayan_twilight_cosmos',
    frameStyle: 'navagraha_stars',
    feeling: 'Mystic, transcendent, serene and deep',
    bgPrimary: '#04171D',
    bgSecondary: '#0A313C',
    bgTertiary: '#030E13',
    surfaceCard: '#082630',
    surfaceCardOpacity: 0.92,
    surfaceInfoCard: '#061B23',
    borderPrimary: '#E2B455',
    borderSecondary: '#9B7526',
    accent: '#F5CF6E',
    accentHighlight: '#FFEBAE',
    accentMuted: '#C09842',
    textHeading: '#F3FCFC',
    textBody: '#ECF7F7',
    textMuted: '#F6DC8C',
    numberBadgeBg: '#0E4857',
    numberBadgeText: '#FFF2C6',
    badgeBg: '#156275',
    badgeText: '#FFF4D0',
    particlePrimary: '#D8F8FA',
    particleSecondary: '#F2C964',
    subtitleText: '#F5FCFC',
    subtitleOutline: '#04171D',
    subtitleBoxBg: '#04171D',
    isLightTheme: false,
  },
  {
    slug: 'royal_indigo_celestial',
    label: 'Royal Indigo Celestial',
    hindiLabel: 'राजसी नील नक्षत्र',
    backdropKey: 'celestial_backdrop',
    frameStyle: 'nakshatra_chakra',
    feeling: 'Astronomical, authoritative and captivating',
    bgPrimary: '#070B28',
    bgSecondary: '#16205A',
    bgTertiary: '#05071B',
    surfaceCard: '#121942',
    surfaceCardOpacity: 0.92,
    surfaceInfoCard: '#0B102E',
    borderPrimary: '#E8B84E',
    borderSecondary: '#A47820',
    accent: '#FFD86B',
    accentHighlight: '#FFF0B4',
    accentMuted: '#C7963A',
    textHeading: '#FAF8FF',
    textBody: '#F4F2FA',
    textMuted: '#FFE18A',
    numberBadgeBg: '#273582',
    numberBadgeText: '#FFF0BC',
    badgeBg: '#3447A6',
    badgeText: '#FFF4CC',
    particlePrimary: '#FFF0B8',
    particleSecondary: '#9CC5FF',
    subtitleText: '#FAF8FF',
    subtitleOutline: '#070B28',
    subtitleBoxBg: '#070B28',
    isLightTheme: false,
  },
  {
    slug: 'obsidian_copper_temple',
    label: 'Obsidian Copper Temple',
    hindiLabel: 'श्याम ताम्र मंदिर',
    backdropKey: 'cosmic_temple',
    frameStyle: 'sacred_yantra',
    feeling: 'Bold, architectural, grounded and timeless',
    bgPrimary: '#0D0B09',
    bgSecondary: '#221812',
    bgTertiary: '#070504',
    surfaceCard: '#1C140F',
    surfaceCardOpacity: 0.93,
    surfaceInfoCard: '#130D0A',
    borderPrimary: '#D98C4E',
    borderSecondary: '#945424',
    accent: '#F0AE6A',
    accentHighlight: '#FFD7A8',
    accentMuted: '#BD783D',
    textHeading: '#FFF6EB',
    textBody: '#F8EFE3',
    textMuted: '#FFC98E',
    numberBadgeBg: '#5C2C14',
    numberBadgeText: '#FFE7C9',
    badgeBg: '#823D1B',
    badgeText: '#FFEFD8',
    particlePrimary: '#FFD8A8',
    particleSecondary: '#E68A3E',
    subtitleText: '#FFF6EB',
    subtitleOutline: '#0D0B09',
    subtitleBoxBg: '#0D0B09',
    isLightTheme: false,
  },
  {
    slug: 'amethyst_cosmos_gold',
    label: 'Amethyst Cosmos Gold',
    hindiLabel: 'जमुनिया ब्रह्मांड स्वर्ण',
    backdropKey: 'broadcast_stage',
    frameStyle: 'editorial_luxe',
    feeling: 'Contemplative, royal, luminous and mystic',
    bgPrimary: '#130824',
    bgSecondary: '#2D1450',
    bgTertiary: '#0A0414',
    surfaceCard: '#241040',
    surfaceCardOpacity: 0.92,
    surfaceInfoCard: '#170A2B',
    borderPrimary: '#E5B24A',
    borderSecondary: '#A2731E',
    accent: '#FCD568',
    accentHighlight: '#FFF0AE',
    accentMuted: '#C49438',
    textHeading: '#FCF8FF',
    textBody: '#F6F0FC',
    textMuted: '#FFE08A',
    numberBadgeBg: '#4E1F7A',
    numberBadgeText: '#FFF1C2',
    badgeBg: '#6B2CA3',
    badgeText: '#FFF5D2',
    particlePrimary: '#F7E2FF',
    particleSecondary: '#F8C456',
    subtitleText: '#FCF8FF',
    subtitleOutline: '#130824',
    subtitleBoxBg: '#130824',
    isLightTheme: false,
  },
];

// Subtle per-deity accent hue rotation overrides so each lord's 10 cards feel uniquely tailored
const DEITY_ACCENT_TWEAKS: Record<ExpandedDeityKey, { lightBadgeBg?: string; darkBadgeBg?: string; borderTint?: string }> = {
  ganesh: { lightBadgeBg: '#A62426', darkBadgeBg: '#8B1622' },
  laxmi: { lightBadgeBg: '#9B1435', darkBadgeBg: '#8F0F32' },
  hanuman: { lightBadgeBg: '#B84010', darkBadgeBg: '#A62F0A' },
  vishnu: { lightBadgeBg: '#17524A', darkBadgeBg: '#125E53' },
  brahma: { lightBadgeBg: '#6C3D18', darkBadgeBg: '#5E2B7A' },
  shera_wali: { lightBadgeBg: '#9E1128', darkBadgeBg: '#99102A' },
};

export function buildExpandedVideoTemplates<TTypography, TTemplate>(
  typography: TTypography,
  startCode = 13
): Record<ExpandedVideoTemplateId, TTemplate> {
  const result: Record<string, unknown> = {};
  let codeNum = startCode;

  for (const deity of DEITY_PROFILES) {
    const tweak = DEITY_ACCENT_TWEAKS[deity.key];
    for (const v of PALETTE_VARIANTS) {
      const id = `${deity.key}_${v.slug}` as ExpandedVideoTemplateId;
      const code = String(codeNum).padStart(2, '0');
      const name = `${deity.shortName} ${v.label}`;
      const hindiName = `${deity.hindiShort} ${v.hindiLabel}`;
      const badgeBg = v.isLightTheme
        ? (v.slug === 'celadon_jasmine_cream' ? v.badgeBg : tweak.lightBadgeBg || v.badgeBg)
        : (v.slug === 'himalayan_teal_night' ? v.badgeBg : tweak.darkBadgeBg || v.badgeBg);

      result[id] = {
        id,
        code,
        name,
        hindiName,
        tagline: `${deity.title} · ${v.label}`,
        description: `Dashamarg broadcast template featuring ${deity.title} framed over the ${v.label} sacred backdrop, tuned for ${deity.accentShift} with high-contrast Devanagari cards and 24k temple gold accents.`,
        feeling: v.feeling,
        layoutVariant: 'broadcast_astro_reel',
        legacyThemeName: name,
        deityKey: deity.key,
        deityName: deity.title,
        deityHindiName: deity.hindiName,
        defaultFrameStyle: v.frameStyle,
        backdropKey: v.backdropKey,
        colors: {
          bgPrimary: v.bgPrimary,
          bgSecondary: v.bgSecondary,
          bgTertiary: v.bgTertiary,
          surfaceCard: v.surfaceCard,
          surfaceCardOpacity: v.surfaceCardOpacity,
          surfaceInfoCard: v.surfaceInfoCard,
          borderPrimary: v.borderPrimary,
          borderSecondary: v.borderSecondary,
          accent: v.accent,
          accentHighlight: v.accentHighlight,
          accentMuted: v.accentMuted,
          textHeading: v.textHeading,
          textBody: v.textBody,
          textMuted: v.textMuted,
          numberBadgeBg: v.numberBadgeBg,
          numberBadgeText: v.numberBadgeText,
          badgeBg,
          badgeText: v.badgeText,
          particlePrimary: v.particlePrimary,
          particleSecondary: v.particleSecondary,
          subtitleText: v.subtitleText,
          subtitleOutline: v.subtitleOutline,
          subtitleBoxBg: v.subtitleBoxBg,
          isLightTheme: v.isLightTheme,
        },
        typography,
        cardRadius: 20,
        borderWidth: 2.2,
        decorStyle: 'broadcast_zodiac_chakra',
      };
      codeNum += 1;
    }
  }

  return result as Record<ExpandedVideoTemplateId, TTemplate>;
}
