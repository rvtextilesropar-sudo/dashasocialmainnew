import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type Database from 'better-sqlite3';
import { config } from '../config';
import { DailyPanchangResult } from './panchang_engine';
import { generateAllTwelveRashifal, SignRashifalResult } from './transit_engine';
import { generateDailyNumerologyAll } from './numerology_engine';
import { getLocationById, getOrComputeDailyAstronomy } from '../services/factory_service';
import { resolveVideoTemplate, VideoTemplateId } from '../../shared/videoDesignSystem';
import { pickRotatedTemplate, TemplateRotationConfig } from '../../shared/templateRotation';
import {
  renderSocialSlidePng,
  SocialCardItem,
  SocialFormat,
  SocialMuhuratData,
  SocialPanchangLimb,
  SocialSlideSpec,
} from './social_carousel_composer';

export type CarouselThemeId = 'royal_gold' | 'ivory_temple' | 'surya_saffron' | 'emerald_vedic' | VideoTemplateId;
export type CarouselFormatId = '4:5' | '1:1' | '16:9';
export type CarouselLanguage = 'hi' | 'en' | 'common';
export type CarouselContentType = 'panchang' | 'rashifal' | 'numerology' | 'knowledge';

const LEGACY_THEME_TO_TEMPLATE: Record<string, VideoTemplateId> = {
  royal_gold: 'vedic_broadcast_reel',
  ivory_temple: 'ganesh_chandan_ivory',
  surya_saffron: 'hanuman_sindoor_gold',
  emerald_vedic: 'vishnu_emerald_gold',
};

function resolveCarouselTemplateId(themeId?: string): VideoTemplateId {
  if (!themeId) return 'vedic_broadcast_reel';
  const mapped = LEGACY_THEME_TO_TEMPLATE[themeId] || themeId;
  return resolveVideoTemplate(mapped).id;
}

function hhmmToMinutes(hhmm: string): number {
  const [hRaw, mRaw] = hhmm.slice(0, 5).split(':');
  const h = Number(hRaw) || 0;
  const m = Number(mRaw) || 0;
  return h * 60 + m;
}

function formatAmPmShort(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.slice(0, 5).split(':');
  const h = Number(hRaw);
  if (!Number.isFinite(h)) return hhmm.slice(0, 5);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mRaw || '00'} ${ampm}`;
}

function formatBroadcastDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!y || !m || !d) return dateStr;
  return `${d} ${months[m - 1] || m} ${y}`;
}

function colorNameToSwatch(colorName: string): string | undefined {
  const n = (colorName || '').toLowerCase();
  if (/red|crimson|लाल|सिंदूर|coral|maroon|ruby/.test(n)) return '#C93A2B';
  if (/saffron|orange|केसर|नारंगी|amber|copper/.test(n)) return '#E07B24';
  if (/gold|yellow|पीला|स्वर्ण|mustard|sun/.test(n)) return '#DFB13E';
  if (/green|emerald|हरा|पन्ना|mint|sage/.test(n)) return '#2A8F5C';
  if (/blue|navy|नीला|indigo|teal|sky|peacock/.test(n)) return '#2B5CA8';
  if (/purple|violet|बैंगनी|lavender|plum/.test(n)) return '#7B469B';
  if (/pink|rose|गुलाबी|lotus/.test(n)) return '#D45D8A';
  if (/white|ivory|pearl|cream|श्वेत|सफेद|हाथीदांत|silver|चांदी/.test(n)) return '#F4EFE4';
  if (/black|charcoal|काला|dark/.test(n)) return '#2B2B30';
  if (/brown|sand|earth|भूरा/.test(n)) return '#8A5B36';
  return '#D9B154';
}

const PLANET_HI: Record<string, string> = {
  sun: 'सूर्य',
  moon: 'चंद्र',
  mars: 'मंगल',
  mercury: 'बुध',
  jupiter: 'गुरु',
  venus: 'शुक्र',
  saturn: 'शनि',
  rahu: 'राहु',
  ketu: 'केतु',
};

function planetToHindi(planet: string): string {
  return PLANET_HI[(planet || '').trim().toLowerCase()] || planet;
}

function moonPhaseToHindi(label: string): string {
  const l = (label || '').toLowerCase();
  if (l.includes('new')) return 'अमावस्या';
  if (l.includes('full')) return 'पूर्णिमा';
  if (l.includes('first quarter')) return 'शुक्ल प्रथम चतुर्थांश';
  if (l.includes('last quarter') || l.includes('third quarter')) return 'कृष्ण अंतिम चतुर्थांश';
  if (l.includes('waxing crescent')) return 'शुक्ल बालावस्था चंद्र';
  if (l.includes('waxing gibbous')) return 'शुक्ल वृद्धिशील चंद्र';
  if (l.includes('waning gibbous')) return 'कृष्ण क्षयशील चंद्र';
  if (l.includes('waning crescent')) return 'कृष्ण बालावस्था चंद्र';
  return label;
}

function compatToHindi(label: string): string {
  const l = (label || '').toLowerCase();
  if (l.includes('harmon')) return 'शुभ एवं सहज';
  if (l.includes('friction') || l.includes('challenge')) return 'धैर्य व प्रयास का दिन';
  if (l.includes('support') || l.includes('friend')) return 'सहायक एवं अनुकूल';
  if (l.includes('balance') || l.includes('neutral')) return 'संतुलित ऊर्जा';
  if (l.includes('peak') || l.includes('strong')) return 'उत्तम प्रगतिशील';
  return label;
}

function buildMuhuratData(panchang: DailyPanchangResult, isHi: boolean): SocialMuhuratData {
  const abhijitAvailable = panchang.abhijitMuhurat.available;
  return {
    sunriseMin: hhmmToMinutes(panchang.sunriseLocal),
    sunsetMin: hhmmToMinutes(panchang.sunsetLocal),
    sunriseLabel: formatAmPmShort(panchang.sunriseLocal),
    sunsetLabel: formatAmPmShort(panchang.sunsetLocal),
    abhijitAvailable,
    abhijitStartMin: abhijitAvailable ? hhmmToMinutes(panchang.abhijitMuhurat.startLocal) : undefined,
    abhijitEndMin: abhijitAvailable ? hhmmToMinutes(panchang.abhijitMuhurat.endLocal) : undefined,
    abhijitLabel: abhijitAvailable
      ? `${formatAmPmShort(panchang.abhijitMuhurat.startLocal)} – ${formatAmPmShort(panchang.abhijitMuhurat.endLocal)}`
      : isHi
        ? 'बुधवार वर्जित'
        : 'Avoid (Wed)',
    rahuStartMin: hhmmToMinutes(panchang.rahuKaal.startLocal),
    rahuEndMin: hhmmToMinutes(panchang.rahuKaal.endLocal),
    rahuLabel: `${formatAmPmShort(panchang.rahuKaal.startLocal)} – ${formatAmPmShort(panchang.rahuKaal.endLocal)}`,
    gulikaStartMin: hhmmToMinutes(panchang.gulikaKaal.startLocal),
    gulikaEndMin: hhmmToMinutes(panchang.gulikaKaal.endLocal),
    gulikaLabel: `${formatAmPmShort(panchang.gulikaKaal.startLocal)} – ${formatAmPmShort(panchang.gulikaKaal.endLocal)}`,
    yamagandaLabel: `${formatAmPmShort(panchang.yamaganda.startLocal)} – ${formatAmPmShort(panchang.yamaganda.endLocal)}`,
  };
}

function buildRashiForecastText(rashi: SignRashifalResult, lang: CarouselLanguage): string {
  const isHi = lang === 'hi';
  const moonTransit = rashi.transits.find((t) => t.planet === 'Moon') || rashi.transits[0];
  const scoreMap = [
    { key: 'career', hi: 'करियर', en: 'Career', score: rashi.scores.career.score },
    { key: 'finance', hi: 'वित्त', en: 'Finance', score: rashi.scores.finance.score },
    { key: 'love', hi: 'प्रेम व संबंध', en: 'Relationships', score: rashi.scores.love.score },
    { key: 'health', hi: 'स्वास्थ्य', en: 'Health', score: rashi.scores.health.score },
  ].sort((a, b) => b.score - a.score);

  const strongest = scoreMap[0];
  const weakest = scoreMap[scoreMap.length - 1];
  const house = moonTransit?.house || 1;
  const moodHi =
    rashi.scores.overall.score >= 70
      ? 'अनुकूल व प्रगतिशील दिन'
      : rashi.scores.overall.score >= 55
        ? 'संतुलित और सकारात्मक ऊर्जा'
        : 'संयम व योजनाबद्ध कार्य का दिन';
  const moodEn =
    rashi.scores.overall.score >= 70
      ? 'Strong, progressive momentum today'
      : rashi.scores.overall.score >= 55
        ? 'Balanced, steady energy today'
        : 'Stay calm and deliberate today';

  if (isHi) {
    return `${moodHi}। चंद्रमा आपके ${house}वें भाव में गोचर कर रहे हैं। ${strongest.hi} (${strongest.score}/100) आज सबसे मजबूत क्षेत्र है, जबकि ${weakest.hi} (${weakest.score}/100) में धैर्य रखें। शुभ होरा: ${rashi.luckyAttributes.luckyTimeWindowLocal}।`;
  }
  return `${moodEn}. Moon transits your ${house}th house. ${strongest.en} (${strongest.score}/100) leads today; keep extra patience in ${weakest.en} (${weakest.score}/100). Best Hora: ${rashi.luckyAttributes.luckyTimeWindowLocal}.`;
}

export interface CarouselSlideData {
  index: number;
  total: number;
  badge: string;
  kicker: string;
  heading: string;
  subheading?: string;
  body: string;
  keyPoint?: string;
  metrics?: Array<{ label: string; value: string }>;
  footerCta?: string;
}

export interface GeneratedCarouselDeck {
  id: number;
  deckKey: string;
  date: string;
  locationId: string;
  mediaType: 'image' | 'carousel';
  contentType: CarouselContentType;
  signOrNumber: string;
  language: CarouselLanguage;
  format: CarouselFormatId;
  templateTheme: CarouselThemeId;
  title: string;
  caption: string;
  hashtags: string;
  slideCount: number;
  slides: CarouselSlideData[];
  filePaths: string[];
  contentHash: string;
  approvalStatus: 'pending_review' | 'approved' | 'rejected';
  createdAt: string;
}

interface ThemePalette {
  name: string;
  bgStart: string;
  bgEnd: string;
  cardBg: string;
  border: string;
  accent: string;
  accentSoft: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  badgeBg: string;
  badgeText: string;
}

export const CAROUSEL_THEMES: Record<'royal_gold' | 'ivory_temple' | 'surya_saffron' | 'emerald_vedic', ThemePalette> = {
  royal_gold: {
    name: 'Royal Indigo & Gold',
    bgStart: '#0B1020',
    bgEnd: '#1B2542',
    cardBg: 'rgba(16, 22, 41, 0.90)',
    border: '#C6A45B',
    accent: '#E2BE70',
    accentSoft: 'rgba(198, 164, 91, 0.16)',
    textPrimary: '#F7EFE1',
    textSecondary: '#D8CEBA',
    textMuted: '#A1998A',
    badgeBg: 'rgba(198, 164, 91, 0.22)',
    badgeText: '#F0CF82',
  },
  ivory_temple: {
    name: 'Ivory Temple & Saffron',
    bgStart: '#FCF5E8',
    bgEnd: '#EFE0C4',
    cardBg: 'rgba(255, 251, 243, 0.92)',
    border: '#9C6B21',
    accent: '#9A2E1A',
    accentSoft: 'rgba(154, 46, 26, 0.10)',
    textPrimary: '#24170E',
    textSecondary: '#4A3624',
    textMuted: '#78624D',
    badgeBg: '#9A2E1A',
    badgeText: '#FFF8EB',
  },
  surya_saffron: {
    name: 'Surya Saffron Dusk',
    bgStart: '#2A1008',
    bgEnd: '#5B1F0E',
    cardBg: 'rgba(42, 16, 8, 0.86)',
    border: '#E8A54B',
    accent: '#F5B85B',
    accentSoft: 'rgba(232, 165, 75, 0.18)',
    textPrimary: '#FFF5E6',
    textSecondary: '#EDD6B9',
    textMuted: '#C59E7A',
    badgeBg: 'rgba(245, 184, 91, 0.25)',
    badgeText: '#FFD282',
  },
  emerald_vedic: {
    name: 'Emerald Vedic Night',
    bgStart: '#071F1A',
    bgEnd: '#103930',
    cardBg: 'rgba(7, 31, 26, 0.88)',
    border: '#C9A85C',
    accent: '#DEC073',
    accentSoft: 'rgba(201, 168, 92, 0.16)',
    textPrimary: '#F4EFE4',
    textSecondary: '#D2DBD4',
    textMuted: '#92ACA4',
    badgeBg: 'rgba(201, 168, 92, 0.22)',
    badgeText: '#F0CF82',
  },
};

export function getCarouselDimensions(format: CarouselFormatId): { width: number; height: number } {
  if (format === '1:1') return { width: 1080, height: 1080 };
  if (format === '16:9') return { width: 1280, height: 720 };
  return { width: 1080, height: 1350 };
}

function buildPanchangDeck(
  panchang: DailyPanchangResult,
  city: string,
  lang: CarouselLanguage,
  format: SocialFormat,
  mediaType: 'image' | 'carousel'
): { slides: CarouselSlideData[]; specs: SocialSlideSpec[] } {
  const isHi = lang === 'hi';
  const dateLabel = formatBroadcastDate(panchang.date);
  const muhurat = buildMuhuratData(panchang, isHi);
  const topicLabel = isHi ? 'दैनिक पंचांग' : lang === 'en' ? 'Daily Panchang' : 'Panchang | पंचांग';

  const limbs: SocialPanchangLimb[] = [
    { icon: 'moon', label: isHi ? 'तिथि' : 'Tithi', value: isHi ? `${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi}` : `${panchang.tithi.paksha} ${panchang.tithi.name}` },
    { icon: 'star', label: isHi ? 'नक्षत्र' : 'Nakshatra', value: isHi ? panchang.nakshatra.hindi : panchang.nakshatra.name, detail: isHi ? `चरण ${panchang.nakshatra.pada} · स्वामी ${planetToHindi(panchang.nakshatra.lord)}` : `Pada ${panchang.nakshatra.pada} · ${panchang.nakshatra.lord}` },
    { icon: 'lotus', label: isHi ? 'योग' : 'Yoga', value: isHi ? (panchang.yoga.hindi || panchang.yoga.name) : panchang.yoga.name },
    { icon: 'karana', label: isHi ? 'करण' : 'Karana', value: isHi ? (panchang.karana.hindi || panchang.karana.name) : panchang.karana.name },
    { icon: 'chandra', label: isHi ? 'चंद्र राशि' : 'Moon Sign', value: isHi ? panchang.chandraRashi.hindi : panchang.chandraRashi.sanskrit },
    { icon: 'sun', label: isHi ? 'सूर्य राशि' : 'Sun Sign', value: isHi ? panchang.suryaRashi.hindi : panchang.suryaRashi.sanskrit },
  ];

  if (mediaType === 'image') {
    const slides: CarouselSlideData[] = [
      {
        index: 1,
        total: 1,
        badge: topicLabel,
        kicker: `${panchang.date} · ${city}`,
        heading: isHi ? `${panchang.vara.hindi}, ${panchang.tithi.hindi}` : `${panchang.vara.name}, ${panchang.tithi.name}`,
        subheading: isHi ? `${panchang.tithi.pakshaHindi} · ${panchang.nakshatra.hindi} नक्षत्र` : `${panchang.tithi.paksha} Paksha · ${panchang.nakshatra.name}`,
        body: isHi
          ? `योग: ${panchang.yoga.hindi} · करण: ${panchang.karana.hindi} · चंद्र: ${panchang.chandraRashi.hindi} · सूर्य: ${panchang.suryaRashi.hindi}।`
          : `Yoga: ${panchang.yoga.name} · Karana: ${panchang.karana.name} · Moon: ${panchang.chandraRashi.sanskrit} · Sun: ${panchang.suryaRashi.sanskrit}.`,
        keyPoint: `Abhijit: ${muhurat.abhijitLabel}  •  Rahu Kaal: ${muhurat.rahuLabel}`,
        metrics: [
          { label: isHi ? 'अभिजीत' : 'Abhijit', value: muhurat.abhijitLabel },
          { label: isHi ? 'राहु काल' : 'Rahu Kaal', value: muhurat.rahuLabel },
          { label: isHi ? 'चंद्र कला' : 'Moon', value: `${panchang.moonPhasePercent}%` },
        ],
      },
    ];
    const specs: SocialSlideSpec[] = [
      {
        kind: 'single_hero',
        format,
        slideIndex: 1,
        totalSlides: 1,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: city,
        emblemKey: 'panchang',
        emblemCaption: isHi ? panchang.vara.hindi : panchang.vara.name,
        heading: slides[0].heading,
        subheading: slides[0].subheading,
        body: slides[0].body,
        metrics: slides[0].metrics,
        remedyLabel: isHi ? 'आज का शुभ संकल्प' : 'Best Timing Note',
        remedyText: muhurat.abhijitAvailable
          ? isHi
            ? `महत्वपूर्ण कार्य ${muhurat.abhijitLabel} (अभिजीत) में आरंभ करें।`
            : `Start key tasks during Abhijit (${muhurat.abhijitLabel}).`
          : isHi
            ? `राहु काल (${muhurat.rahuLabel}) में बड़े अनुबंध व नए जोखिम से बचें।`
            : `Avoid signing big deals in Rahu Kaal (${muhurat.rahuLabel}).`,
        luckyPlate: [
          { label: isHi ? 'सूर्योदय' : 'Sunrise', value: muhurat.sunriseLabel },
          { label: isHi ? 'सूर्यास्त' : 'Sunset', value: muhurat.sunsetLabel },
        ],
      },
    ];
    return { slides, specs };
  }

  const slides: CarouselSlideData[] = [
    {
      index: 1,
      total: 5,
      badge: topicLabel,
      kicker: `${dateLabel} · ${city}`,
      heading: isHi ? `${panchang.vara.hindi}, ${panchang.tithi.hindi}` : `${panchang.vara.name}, ${panchang.tithi.name}`,
      subheading: isHi ? `${panchang.tithi.pakshaHindi} · ${panchang.nakshatra.hindi} नक्षत्र` : `${panchang.tithi.paksha} Paksha · ${panchang.nakshatra.name} Nakshatra`,
      body: isHi ? `सटीक तिथि, नक्षत्र, शुभ अभिजीत और राहु काल जानने के लिए स्वाइप करें।` : `Swipe through exact Tithi, Nakshatra, Abhijit Muhurat & Rahu Kaal timings.`,
      metrics: [
        { label: isHi ? 'सूर्योदय' : 'Sunrise', value: muhurat.sunriseLabel },
        { label: isHi ? 'सूर्यास्त' : 'Sunset', value: muhurat.sunsetLabel },
        { label: isHi ? 'अभिजीत' : 'Abhijit', value: muhurat.abhijitAvailable ? formatAmPmShort(panchang.abhijitMuhurat.startLocal) : isHi ? 'वर्जित' : 'Avoid' },
      ],
    },
    {
      index: 2,
      total: 5,
      badge: isHi ? 'पंचांग के अंग' : 'Core Limbs',
      kicker: `${dateLabel} · ${city}`,
      heading: isHi ? 'आज के 5 मुख्य पंचांग अंग' : 'Today’s Core Panchang Limbs',
      body: isHi
        ? `तिथि: ${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi} · नक्षत्र: ${panchang.nakshatra.hindi} · योग: ${panchang.yoga.hindi} · करण: ${panchang.karana.hindi}।`
        : `Tithi: ${panchang.tithi.paksha} ${panchang.tithi.name} · Nakshatra: ${panchang.nakshatra.name} · Yoga: ${panchang.yoga.name} · Karana: ${panchang.karana.name}.`,
    },
    {
      index: 3,
      total: 5,
      badge: isHi ? 'शुभ मुहूर्त' : 'Muhurat Windows',
      kicker: `${dateLabel} · ${city}`,
      heading: isHi ? 'शुभ समय एवं सावधानी काल' : 'Auspicious & Caution Windows',
      body: isHi
        ? `महत्वपूर्ण कार्य अभिजीत मुहूर्त में करें। राहु काल के दौरान नए अनुबंध या जोखिम से बचें।`
        : `Prioritize important launches inside Abhijit Muhurat. Pause major deals in Rahu Kaal.`,
    },
    {
      index: 4,
      total: 5,
      badge: isHi ? 'सूर्य व चंद्र' : 'Sun & Moon',
      kicker: `${dateLabel} · ${city}`,
      heading: isHi ? `चंद्र कला ${panchang.moonPhasePercent}%` : `Moon Illumination ${panchang.moonPhasePercent}%`,
      body: isHi
        ? `आज चंद्रमा ${panchang.chandraRashi.hindi} राशि में और सूर्य ${panchang.suryaRashi.hindi} राशि में स्थित हैं। यमगंड काल: ${muhurat.yamagandaLabel}।`
        : `Moon transits ${panchang.chandraRashi.sanskrit} while Sun transits ${panchang.suryaRashi.sanskrit}. Yamaganda: ${muhurat.yamagandaLabel}.`,
    },
    {
      index: 5,
      total: 5,
      badge: isHi ? 'सेव करें' : 'Save & Follow',
      kicker: 'dashamarg.com',
      heading: isHi ? 'सही समय पर शुभ कर्म करें' : 'Align Your Day With Vedic Timing',
      body: isHi ? `प्रतिदिन शुद्ध लाहिड़ी पंचांग, राशिफल और मूलांक के लिए दशमार्ग से जुड़ें।` : `Follow Dashamarg for accurate daily Panchang, Rashifal & Mulank guidance.`,
    },
  ];

  const specs: SocialSlideSpec[] = [
    {
      kind: 'cover',
      format,
      slideIndex: 1,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      kicker: isHi ? 'आज का दैनिक पंचांग' : 'TODAY’S VEDIC PANCHANG',
      heading: slides[0].heading,
      subheading: slides[0].subheading,
      body: slides[0].body,
      metrics: slides[0].metrics,
    },
    {
      kind: 'panchang_grid',
      format,
      slideIndex: 2,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      heading: slides[1].heading,
      limbs,
    },
    {
      kind: 'muhurat_timeline',
      format,
      slideIndex: 3,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      heading: slides[2].heading,
      body: slides[2].body,
      muhurat,
    },
    {
      kind: 'sun_moon_card',
      format,
      slideIndex: 4,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      heading: slides[3].heading,
      body: slides[3].body,
      moonPercent: panchang.moonPhasePercent,
      moonLabel: isHi ? moonPhaseToHindi(panchang.moonPhaseLabel) : panchang.moonPhaseLabel,
      moonSign: isHi ? panchang.chandraRashi.hindi : panchang.chandraRashi.sanskrit,
      sunSign: isHi ? panchang.suryaRashi.hindi : panchang.suryaRashi.sanskrit,
      sunriseLabel: muhurat.sunriseLabel,
      sunsetLabel: muhurat.sunsetLabel,
      yamagandaLabel: muhurat.yamagandaLabel,
    },
    {
      kind: 'closing_cta',
      format,
      slideIndex: 5,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      heading: slides[4].heading,
      body: slides[4].body,
      handleLabel: isHi ? 'फॉलो करें @DASHAMARG' : 'FOLLOW @DASHAMARG',
    },
  ];
  return { slides, specs };
}

function buildRashifalDeck(
  panchang: DailyPanchangResult,
  signSlug: string,
  city: string,
  lang: CarouselLanguage,
  format: SocialFormat,
  mediaType: 'image' | 'carousel'
): { title: string; caption: string; hashtags: string; slides: CarouselSlideData[]; specs: SocialSlideSpec[] } {
  const isHi = lang === 'hi';
  const dateLabel = formatBroadcastDate(panchang.date);
  const all = generateAllTwelveRashifal(panchang);

  if (signSlug === 'all12' && mediaType === 'carousel') {
    const topicLabel = isHi ? '12 राशिफल' : '12-Sign Rashifal';
    const slides: CarouselSlideData[] = [
      {
        index: 1,
        total: 7,
        badge: topicLabel,
        kicker: `${dateLabel} · ${panchang.tithi.name}`,
        heading: isHi ? 'आज का संपूर्ण 12 राशिफल' : 'Complete 12-Sign Rashifal',
        subheading: isHi ? 'मेष से मीन तक — अपनी राशि देखें' : 'Scores, lucky numbers & remedies',
        body: isHi ? `चंद्रमा आज ${panchang.chandraRashi.hindi} राशि में हैं। अपनी राशि जानने के लिए स्वाइप करें।` : `Moon transits ${panchang.chandraRashi.sanskrit} today. Swipe to find your Moon sign.`,
      },
    ];
    const specs: SocialSlideSpec[] = [
      {
        kind: 'cover',
        format,
        slideIndex: 1,
        totalSlides: 7,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: city,
        kicker: isHi ? 'मेष से मीन तक दैनिक भविष्यफल' : 'DAILY SIDEREAL FORECAST',
        heading: slides[0].heading,
        subheading: slides[0].subheading,
        body: slides[0].body,
        metrics: [
          { label: isHi ? 'चंद्र राशि' : 'Moon Sign', value: isHi ? panchang.chandraRashi.hindi : panchang.chandraRashi.sanskrit },
          { label: isHi ? 'तिथि' : 'Tithi', value: isHi ? panchang.tithi.hindi : panchang.tithi.name },
          { label: isHi ? 'नक्षत्र' : 'Nakshatra', value: isHi ? panchang.nakshatra.hindi : panchang.nakshatra.name },
        ],
      },
    ];

    for (let g = 0; g < 6; g++) {
      const a = all[g * 2];
      const b = all[g * 2 + 1];
      const pairItems: SocialCardItem[] = [a, b].map((r) => ({
        emblemKey: r.slug, // REAL unique 3D zodiac emblem for EVERY sign!
        title: isHi ? `${r.hindiName} राशि` : `${r.name} (${r.hindiName})`,
        subtitle: isHi ? `स्वामी: ${planetToHindi(r.rulingPlanet)} · शुभ होरा: ${r.luckyAttributes.luckyTimeWindowLocal}` : `Ruler: ${r.rulingPlanet} · Hora: ${r.luckyAttributes.luckyTimeWindowLocal}`,
        score: r.scores.overall.score,
        body: isHi ? r.remedy.remedyHi : r.remedy.remedyEn,
        chips: [
          { label: isHi ? 'अंक' : '#', value: String(r.luckyAttributes.luckyNumber) },
          { label: isHi ? 'रंग' : 'Color', value: isHi ? r.luckyAttributes.luckyColorHi : r.luckyAttributes.luckyColorEn, swatch: colorNameToSwatch(r.luckyAttributes.luckyColorEn) },
        ],
      }));

      slides.push({
        index: g + 2,
        total: 7,
        badge: `${a.name} & ${b.name}`,
        kicker: `${dateLabel} · Gochara`,
        heading: isHi ? `${a.hindiName} एवं ${b.hindiName}` : `${a.name} & ${b.name}`,
        body: `${a.name} (${a.scores.overall.score}/100): ${isHi ? a.remedy.remedyHi : a.remedy.remedyEn} | ${b.name} (${b.scores.overall.score}/100): ${isHi ? b.remedy.remedyHi : b.remedy.remedyEn}`,
      });

      specs.push({
        kind: 'pair_cards',
        format,
        slideIndex: g + 2,
        totalSlides: 7,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: city,
        heading: isHi ? `${a.hindiName} और ${b.hindiName} राशिफल` : `${a.name} & ${b.name} Daily Rashifal`,
        pairItems,
      });
    }

    return {
      title: isHi ? `${panchang.date} 12 राशिफल डाइजेस्ट` : `${panchang.date} 12-Sign Rashifal Digest`,
      caption: isHi
        ? `${panchang.date} आज का संपूर्ण 12 राशिफल — मेष से मीन तक स्कोर, शुभ रंग और उपाय।`
        : `${panchang.date} Complete 12-Sign Daily Rashifal Digest — scores, lucky colors & distinct Vedic remedies.`,
      hashtags: '#AajKaRashifal #Dashamarg #VedicAstrology #DailyHoroscope',
      slides,
      specs,
    };
  }

  const rashi = all.find((r) => r.slug === signSlug) || all[0];
  const topicLabel = isHi ? `${rashi.hindiName} राशि` : `${rashi.name} Rashifal`;
  const title = isHi
    ? `${rashi.hindiName} राशिफल (${panchang.date})`
    : lang === 'en'
      ? `${rashi.name} Daily Horoscope (${panchang.date})`
      : `${rashi.name} | ${rashi.hindiName} Rashifal (${panchang.date})`;
  const forecast = buildRashiForecastText(rashi, lang);

  if (mediaType === 'image') {
    const slides: CarouselSlideData[] = [
      {
        index: 1,
        total: 1,
        badge: topicLabel,
        kicker: `${dateLabel} · ${panchang.tithi.name}`,
        heading: isHi ? `${rashi.hindiName} दैनिक राशिफल` : `${rashi.name} Daily Forecast`,
        subheading: isHi ? `कुल स्कोर ${rashi.scores.overall.score}/100 · स्वामी ${planetToHindi(rashi.rulingPlanet)}` : `Overall ${rashi.scores.overall.score}/100 · Ruler ${rashi.rulingPlanet}`,
        body: forecast,
        keyPoint: isHi ? rashi.remedy.remedyHi : rashi.remedy.remedyEn,
      },
    ];
    const specs: SocialSlideSpec[] = [
      {
        kind: 'single_hero',
        format,
        slideIndex: 1,
        totalSlides: 1,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: city,
        emblemKey: rashi.slug,
        emblemCaption: isHi ? `${rashi.hindiName} राशि` : rashi.name,
        heading: slides[0].heading,
        subheading: slides[0].subheading,
        body: forecast,
        bars: [
          { label: isHi ? 'करियर' : 'Career', value: rashi.scores.career.score },
          { label: isHi ? 'वित्त' : 'Finance', value: rashi.scores.finance.score },
          { label: isHi ? 'प्रेम व परिवार' : 'Love', value: rashi.scores.love.score },
          { label: isHi ? 'स्वास्थ्य' : 'Health', value: rashi.scores.health.score },
        ],
        remedyLabel: isHi ? 'आज का विशेष उपाय' : "Today's Vedic Remedy",
        remedyText: isHi ? rashi.remedy.remedyHi : rashi.remedy.remedyEn,
        luckyPlate: [
          { label: isHi ? 'शुभ अंक' : 'Lucky #', value: String(rashi.luckyAttributes.luckyNumber) },
          { label: isHi ? 'शुभ रंग' : 'Color', value: isHi ? rashi.luckyAttributes.luckyColorHi : rashi.luckyAttributes.luckyColorEn, swatch: colorNameToSwatch(rashi.luckyAttributes.luckyColorEn) },
        ],
      },
    ];
    return {
      title,
      caption: `${title} — Overall ${rashi.scores.overall.score}/100 · Lucky #${rashi.luckyAttributes.luckyNumber} · ${isHi ? rashi.remedy.remedyHi : rashi.remedy.remedyEn}`,
      hashtags: `#${rashi.name}Rashifal #Dashamarg #AajKaRashifal`,
      slides,
      specs,
    };
  }

  const slides: CarouselSlideData[] = [
    {
      index: 1,
      total: 5,
      badge: topicLabel,
      kicker: `${dateLabel} · ${panchang.nakshatra.name}`,
      heading: isHi ? `${rashi.hindiName} दैनिक राशिफल` : `${rashi.name} Daily Horoscope`,
      subheading: isHi ? `कुल स्कोर ${rashi.scores.overall.score}/100 · स्वामी ${planetToHindi(rashi.rulingPlanet)}` : `Overall ${rashi.scores.overall.score}/100 · Ruler ${rashi.rulingPlanet}`,
      body: forecast,
    },
    {
      index: 2,
      total: 5,
      badge: isHi ? 'करियर व वित्त' : 'Career & Finance',
      kicker: title,
      heading: isHi ? 'कार्यक्षेत्र और आर्थिक स्थिति' : 'Work & Wealth Outlook',
      body: isHi
        ? `करियर स्कोर ${rashi.scores.career.score}/100 और वित्त स्कोर ${rashi.scores.finance.score}/100 है। महत्वपूर्ण निर्णय शुभ होरा (${rashi.luckyAttributes.luckyTimeWindowLocal}) में लें।`
        : `Career scores ${rashi.scores.career.score}/100 and Finance scores ${rashi.scores.finance.score}/100. Prioritize key actions in your best Hora (${rashi.luckyAttributes.luckyTimeWindowLocal}).`,
    },
    {
      index: 3,
      total: 5,
      badge: isHi ? 'प्रेम व स्वास्थ्य' : 'Love & Health',
      kicker: title,
      heading: isHi ? 'संबंध और मानसिक ऊर्जा' : 'Relationships & Vitality',
      body: isHi
        ? `प्रेम व परिवार स्कोर ${rashi.scores.love.score}/100 और स्वास्थ्य स्कोर ${rashi.scores.health.score}/100 है। संवाद में संयम और नियमित दिनचर्या से संतुलन बना रहेगा।`
        : `Love scores ${rashi.scores.love.score}/100 and Health scores ${rashi.scores.health.score}/100. Patient communication and steady rest keep today balanced.`,
    },
    {
      index: 4,
      total: 5,
      badge: isHi ? 'आज का उपाय' : 'Vedic Remedy',
      kicker: `${rashi.remedy.targetPlanet} Remedy`,
      heading: isHi ? `${rashi.remedy.targetPlanet} ग्रह हेतु विशेष उपाय` : `Targeted ${rashi.remedy.targetPlanet} Remedy`,
      body: isHi ? rashi.remedy.remedyHi : rashi.remedy.remedyEn,
      keyPoint: rashi.remedy.mantraHi,
    },
    {
      index: 5,
      total: 5,
      badge: isHi ? 'शुभ सार' : 'Lucky Summary',
      kicker: 'dashamarg.com',
      heading: isHi ? `शुभ अंक ${rashi.luckyAttributes.luckyNumber} · ${rashi.luckyAttributes.luckyColorHi}` : `Lucky #${rashi.luckyAttributes.luckyNumber} · ${rashi.luckyAttributes.luckyColorEn}`,
      body: isHi ? `शुभ होरा समय: ${rashi.luckyAttributes.luckyTimeWindowLocal}। प्रतिदिन शुद्ध राशिफल के लिए दशमार्ग से जुड़ें।` : `Best Hora Window: ${rashi.luckyAttributes.luckyTimeWindowLocal}. Follow Dashamarg for daily sidereal insights.`,
    },
  ];

  const specs: SocialSlideSpec[] = [
    {
      kind: 'single_hero',
      format,
      slideIndex: 1,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      emblemKey: rashi.slug,
      emblemCaption: isHi ? `${rashi.hindiName} राशि` : rashi.name,
      heading: slides[0].heading,
      subheading: slides[0].subheading,
      body: forecast,
      bars: [
        { label: isHi ? 'करियर' : 'Career', value: rashi.scores.career.score },
        { label: isHi ? 'वित्त' : 'Finance', value: rashi.scores.finance.score },
        { label: isHi ? 'प्रेम' : 'Love', value: rashi.scores.love.score },
        { label: isHi ? 'स्वास्थ्य' : 'Health', value: rashi.scores.health.score },
      ],
      remedyLabel: isHi ? 'आगे स्वाइप करें' : 'Inside This Carousel',
      remedyText: isHi ? 'विस्तृत करियर, स्वास्थ्य, विशेष उपाय और शुभ होरा आगे देखें।' : 'Swipe for Career, Health, Remedy & Lucky Hora breakdown.',
      luckyPlate: [
        { label: isHi ? 'शुभ अंक' : 'Lucky #', value: String(rashi.luckyAttributes.luckyNumber) },
        { label: isHi ? 'रंग' : 'Color', value: isHi ? rashi.luckyAttributes.luckyColorHi : rashi.luckyAttributes.luckyColorEn, swatch: colorNameToSwatch(rashi.luckyAttributes.luckyColorEn) },
      ],
    },
    {
      kind: 'text_feature',
      format,
      slideIndex: 2,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      kicker: slides[1].badge,
      heading: slides[1].heading,
      body: slides[1].body,
      bars: [
        { label: isHi ? 'करियर' : 'Career', value: rashi.scores.career.score },
        { label: isHi ? 'वित्त' : 'Finance', value: rashi.scores.finance.score },
      ],
    },
    {
      kind: 'text_feature',
      format,
      slideIndex: 3,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      kicker: slides[2].badge,
      heading: slides[2].heading,
      body: slides[2].body,
      bars: [
        { label: isHi ? 'प्रेम व परिवार' : 'Love & Family', value: rashi.scores.love.score },
        { label: isHi ? 'स्वास्थ्य' : 'Health', value: rashi.scores.health.score },
      ],
    },
    {
      kind: 'text_feature',
      format,
      slideIndex: 4,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      kicker: slides[3].kicker,
      heading: slides[3].heading,
      body: slides[3].body,
      remedyLabel: isHi ? 'आज का मंत्र' : 'Daily Mantra',
      remedyText: rashi.remedy.mantraHi,
      showDiya: true,
    },
    {
      kind: 'closing_cta',
      format,
      slideIndex: 5,
      totalSlides: 5,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      heading: slides[4].heading,
      body: slides[4].body,
      handleLabel: isHi ? 'फॉलो करें @DASHAMARG' : 'FOLLOW @DASHAMARG',
    },
  ];

  return {
    title,
    caption: `${title} | Score ${rashi.scores.overall.score}/100 · ${isHi ? rashi.remedy.remedyHi : rashi.remedy.remedyEn}`,
    hashtags: `#${rashi.name}Rashifal #Dashamarg #AajKaRashifal #VedicAstrology`,
    slides,
    specs,
  };
}

function buildNumerologyDeck(
  dateStr: string,
  target: string,
  city: string,
  lang: CarouselLanguage,
  format: SocialFormat,
  mediaType: 'image' | 'carousel'
): { title: string; caption: string; hashtags: string; slides: CarouselSlideData[]; specs: SocialSlideSpec[] } {
  const isHi = lang === 'hi';
  const dateLabel = formatBroadcastDate(dateStr);
  const numAll = generateDailyNumerologyAll(dateStr);

  if (target === 'all9' && mediaType === 'carousel') {
    const topicLabel = isHi ? 'मूलांक 1–9' : 'Mulank 1–9';
    const slides: CarouselSlideData[] = [
      {
        index: 1,
        total: 5,
        badge: topicLabel,
        kicker: `${dateLabel} · Universal Day ${numAll.universalDayNumber}`,
        heading: isHi ? 'आज का मूलांक 1–9 भविष्यफल' : 'Daily Numerology: Mulank 1–9',
        body: isHi ? `आज का सार्वभौमिक अंक ${numAll.universalDayNumber} है। अपना जन्म मूलांक देखने के लिए स्वाइप करें।` : `Universal Day Number is ${numAll.universalDayNumber}. Swipe to see your birth number.`,
      },
    ];
    const specs: SocialSlideSpec[] = [
      {
        kind: 'cover',
        format,
        slideIndex: 1,
        totalSlides: 5,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: city,
        kicker: isHi ? `सार्वभौमिक अंक ${numAll.universalDayNumber}` : `UNIVERSAL DAY ${numAll.universalDayNumber}`,
        heading: slides[0].heading,
        subheading: isHi ? 'शुभ अंक, रंग और आज का सही कदम' : 'Harmony scores, lucky colors & focus',
        body: slides[0].body,
        metrics: [
          { label: isHi ? 'सार्वभौमिक अंक' : 'Universal #', value: String(numAll.universalDayNumber) },
          { label: isHi ? 'कुल मूलांक' : 'Numbers', value: '1 – 9' },
          { label: isHi ? 'पद्धति' : 'System', value: 'Vedic' },
        ],
      },
    ];

    const groups = [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7, 8],
    ];
    groups.forEach((idxs, gIdx) => {
      const items = idxs.map((i) => numAll.numbers[i]);
      const pairItems: SocialCardItem[] = items.map((x) => ({
        emblemKey: `mulank-${x.mulank}`,
        mulankDigit: String(x.mulank),
        title: isHi ? `मूलांक ${x.mulank}` : `Mulank ${x.mulank}`,
        subtitle: isHi ? `स्वामी: ${x.rulingPlanetHindi} · ${compatToHindi(x.compatibilityLabel)}` : `${x.rulingPlanet} · ${x.compatibilityLabel}`,
        score: x.harmonyScore,
        body: isHi ? x.suggestedActivityHi : x.suggestedActivityEn,
        chips: [
          { label: isHi ? 'अंक' : '#', value: String(x.luckyNumber) },
          { label: isHi ? 'रंग' : 'Color', value: isHi ? x.luckyColorHi : x.luckyColorEn, swatch: colorNameToSwatch(x.luckyColorEn) },
        ],
      }));

      slides.push({
        index: gIdx + 2,
        total: 5,
        badge: `Mulank ${items.map((x) => x.mulank).join(', ')}`,
        kicker: `${dateLabel} · UDN ${numAll.universalDayNumber}`,
        heading: isHi ? `मूलांक ${items.map((x) => x.mulank).join(' • ')}` : `Mulank ${items.map((x) => x.mulank).join(' • ')}`,
        body: items.map((x) => (isHi ? `M${x.mulank}: ${x.suggestedActivityHi}` : `M${x.mulank}: ${x.suggestedActivityEn}`)).join(' '),
      });
      specs.push({
        kind: 'pair_cards',
        format,
        slideIndex: gIdx + 2,
        totalSlides: 5,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: city,
        heading: slides[gIdx + 1].heading,
        pairItems,
      });
    });

    return {
      title: isHi ? `${dateStr} मूलांक 1–9 डाइजेस्ट` : `${dateStr} Mulank 1–9 Daily Digest`,
      caption: `Universal Day ${numAll.universalDayNumber} (${dateStr}) — Complete Mulank 1–9 numerology guidance.`,
      hashtags: '#Mulank #Numerology #Dashamarg #DailyNumerology',
      slides,
      specs,
    };
  }

  const mulankNum = Math.max(1, Math.min(9, Number(target.replace('mulank-', '')) || 1));
  const item = numAll.numbers[mulankNum - 1];
  const topicLabel = isHi ? `मूलांक ${item.mulank}` : `Mulank ${item.mulank}`;
  const title = isHi ? `मूलांक ${item.mulank} दैनिक अंक ज्योतिष (${dateStr})` : `Mulank ${item.mulank} Daily Numerology (${dateStr})`;

  if (mediaType === 'image') {
    const slides: CarouselSlideData[] = [
      {
        index: 1,
        total: 1,
        badge: topicLabel,
        kicker: `${dateLabel} · UDN ${numAll.universalDayNumber}`,
        heading: isHi ? `मूलांक ${item.mulank} · ${item.rulingPlanetHindi} स्वामी` : `Mulank ${item.mulank} · ${item.rulingPlanet}`,
        subheading: `${item.compatibilityLabel} · ${item.harmonyScore}/100`,
        body: isHi ? item.dailyFocusHi : item.dailyFocusEn,
        keyPoint: isHi ? item.suggestedActivityHi : item.suggestedActivityEn,
      },
    ];
    const specs: SocialSlideSpec[] = [
      {
        kind: 'single_hero',
        format,
        slideIndex: 1,
        totalSlides: 1,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: city,
        emblemKey: `mulank-${item.mulank}`,
        mulankDigit: String(item.mulank),
        emblemCaption: isHi ? `मूलांक ${item.mulank}` : `Mulank ${item.mulank}`,
        heading: slides[0].heading,
        subheading: slides[0].subheading,
        body: slides[0].body,
        bars: [
          { label: isHi ? 'सामंजस्य स्कोर' : 'Harmony', value: item.harmonyScore },
          { label: isHi ? 'सार्वभौमिक अंक' : 'Universal Day', value: Math.min(100, numAll.universalDayNumber * 11), display: `${numAll.universalDayNumber}` },
        ],
        remedyLabel: isHi ? 'आज का उपाय व कार्य' : 'Suggested Action',
        remedyText: isHi ? item.suggestedActivityHi : item.suggestedActivityEn,
        luckyPlate: [
          { label: isHi ? 'शुभ अंक' : 'Lucky #', value: String(item.luckyNumber) },
          { label: isHi ? 'शुभ रंग' : 'Color', value: isHi ? item.luckyColorHi : item.luckyColorEn, swatch: colorNameToSwatch(item.luckyColorEn) },
        ],
      },
    ];
    return {
      title,
      caption: `${title} — ${isHi ? item.dailyFocusHi : item.dailyFocusEn}`,
      hashtags: `#Mulank${item.mulank} #Numerology #Dashamarg`,
      slides,
      specs,
    };
  }

  const slides: CarouselSlideData[] = [
    { index: 1, total: 4, badge: topicLabel, kicker: `${dateLabel} · UDN ${numAll.universalDayNumber}`, heading: isHi ? `मूलांक ${item.mulank} · ${item.compatibilityLabel}` : `Mulank ${item.mulank} · ${item.compatibilityLabel}`, body: isHi ? item.dailyFocusHi : item.dailyFocusEn },
    { index: 2, total: 4, badge: isHi ? 'करियर व धन' : 'Career & Finance', kicker: title, heading: isHi ? 'कार्यक्षेत्र और आर्थिक दिशा' : 'Work & Financial Guidance', body: isHi ? `${item.careerGuidanceHi} ${item.financeGuidanceHi}` : `${item.careerGuidanceEn} ${item.financeGuidanceEn}` },
    { index: 3, total: 4, badge: isHi ? 'संबंध व स्वास्थ्य' : 'Bonds & Wellness', kicker: title, heading: isHi ? 'रिश्ते और मानसिक संतुलन' : 'Relationships & Energy', body: isHi ? `${item.relationshipGuidanceHi} ${item.wellnessGuidanceHi}` : `${item.relationshipGuidanceEn} ${item.wellnessGuidanceEn}` },
    { index: 4, total: 4, badge: isHi ? 'उपाय व सावधानी' : 'Action & Caution', kicker: 'dashamarg.com', heading: isHi ? 'आज का सुझाव एवं सावधानी' : 'Suggested Action & Caution', body: isHi ? `${item.suggestedActivityHi} ${item.cautionHi}` : `${item.suggestedActivityEn} ${item.cautionEn}` },
  ];

  const specs: SocialSlideSpec[] = [
    {
      kind: 'single_hero',
      format,
      slideIndex: 1,
      totalSlides: 4,
      isHindi: isHi,
      topicLabel,
      dateLabel,
      locationLabel: city,
      emblemKey: `mulank-${item.mulank}`,
      mulankDigit: String(item.mulank),
      emblemCaption: isHi ? `मूलांक ${item.mulank}` : `Mulank ${item.mulank}`,
      heading: slides[0].heading,
      subheading: isHi ? `स्वामी ग्रह: ${item.rulingPlanetHindi}` : `Ruling Planet: ${item.rulingPlanet}`,
      body: slides[0].body,
      bars: [
        { label: isHi ? 'सामंजस्य' : 'Harmony', value: item.harmonyScore },
        { label: isHi ? 'सार्वभौमिक अंक' : 'UDN', value: Math.min(100, numAll.universalDayNumber * 11), display: `${numAll.universalDayNumber}` },
      ],
      remedyLabel: isHi ? 'मुख्य फोकस' : 'Key Focus',
      remedyText: isHi ? item.suggestedActivityHi : item.suggestedActivityEn,
      luckyPlate: [
        { label: isHi ? 'शुभ अंक' : 'Lucky #', value: String(item.luckyNumber) },
        { label: isHi ? 'शुभ रंग' : 'Color', value: isHi ? item.luckyColorHi : item.luckyColorEn, swatch: colorNameToSwatch(item.luckyColorEn) },
      ],
    },
    { kind: 'text_feature', format, slideIndex: 2, totalSlides: 4, isHindi: isHi, topicLabel, dateLabel, locationLabel: city, kicker: slides[1].badge, heading: slides[1].heading, body: slides[1].body },
    { kind: 'text_feature', format, slideIndex: 3, totalSlides: 4, isHindi: isHi, topicLabel, dateLabel, locationLabel: city, kicker: slides[2].badge, heading: slides[2].heading, body: slides[2].body },
    { kind: 'closing_cta', format, slideIndex: 4, totalSlides: 4, isHindi: isHi, topicLabel, dateLabel, locationLabel: city, heading: slides[3].heading, body: slides[3].body, handleLabel: isHi ? 'फॉलो करें @DASHAMARG' : 'FOLLOW @DASHAMARG' },
  ];

  return {
    title,
    caption: `${title} | Harmony ${item.harmonyScore}/100 (${item.compatibilityLabel}) · Lucky #${item.luckyNumber}`,
    hashtags: `#Mulank${item.mulank} #Numerology #Dashamarg`,
    slides,
    specs,
  };
}

export async function generateCarouselOrImageDeck(
  db: Database.Database,
  params: {
    date: string;
    locationId?: string;
    mediaType: 'image' | 'carousel';
    contentType: CarouselContentType;
    signOrNumber?: string;
    language: CarouselLanguage;
    format?: CarouselFormatId;
    themeId?: CarouselThemeId;
    knowledgeEntryKey?: string;
  }
): Promise<GeneratedCarouselDeck> {
  fs.mkdirSync(config.carouselsDir, { recursive: true });
  const loc = getLocationById(db, params.locationId);
  const panchang = getOrComputeDailyAstronomy(db, params.date, loc.id);
  const format: CarouselFormatId = params.format || '4:5';
  const themeId: CarouselThemeId = params.themeId || 'vedic_broadcast_reel';
  const signOrNumber =
    params.signOrNumber ||
    (params.contentType === 'panchang'
      ? 'daily'
      : params.contentType === 'numerology'
        ? 'all9'
        : params.contentType === 'knowledge'
          ? 'auto'
          : 'mesh');

  let title = '';
  let caption = '';
  let hashtags = '#Dashamarg #VedicAstrology';
  let slides: CarouselSlideData[] = [];
  let specs: SocialSlideSpec[] = [];

  if (params.contentType === 'panchang') {
    const built = buildPanchangDeck(panchang, loc.name, params.language, format, params.mediaType);
    slides = built.slides;
    specs = built.specs;
    title = params.language === 'hi' ? `${params.date} दैनिक पंचांग (${loc.name})` : `${params.date} Daily Panchang (${loc.name})`;
    caption = `${title} — ${panchang.tithi.paksha} ${panchang.tithi.name} Tithi, ${panchang.nakshatra.name} Nakshatra · Sunrise ${panchang.sunriseLocal.slice(0, 5)} · Rahu Kaal ${panchang.rahuKaal.startLocal.slice(0, 5)}–${panchang.rahuKaal.endLocal.slice(0, 5)}`;
    hashtags = '#DailyPanchang #Dashamarg #VedicPanchang #RahuKaal';
  } else if (params.contentType === 'rashifal') {
    const built = buildRashifalDeck(panchang, signOrNumber, loc.name, params.language, format, params.mediaType);
    title = built.title;
    caption = built.caption;
    hashtags = built.hashtags;
    slides = built.slides;
    specs = built.specs;
  } else if (params.contentType === 'numerology') {
    const built = buildNumerologyDeck(params.date, signOrNumber, loc.name, params.language, format, params.mediaType);
    title = built.title;
    caption = built.caption;
    hashtags = built.hashtags;
    slides = built.slides;
    specs = built.specs;
  } else {
    const kRow = (params.knowledgeEntryKey
      ? db.prepare(`SELECT * FROM knowledge_entries WHERE entry_key = ?`).get(params.knowledgeEntryKey)
      : db
          .prepare(
            `SELECT * FROM knowledge_entries
             WHERE is_active = 1 AND (language = ? OR language = 'common')
             ORDER BY COALESCE(last_used_at, '1970-01-01') ASC, id ASC LIMIT 1`
          )
          .get(params.language)) as
      | {
          id: number;
          entry_key: string;
          title: string;
          subtitle: string;
          slides_json: string;
          caption: string;
          hashtags_json: string;
        }
      | undefined;

    if (!kRow) {
      throw new Error('No active knowledge entries found in library.');
    }
    const rawSlides = JSON.parse(kRow.slides_json) as Array<{ badge: string; heading: string; body: string; keyPoint?: string }>;
    const chosen = params.mediaType === 'image' ? [rawSlides[0]] : rawSlides;
    const isHi = params.language === 'hi';
    const dateLabel = formatBroadcastDate(params.date);
    const topicLabel = isHi ? 'वैदिक ज्ञान' : 'Jyotish Guide';
    slides = chosen.map((s, idx) => ({
      index: idx + 1,
      total: chosen.length,
      badge: s.badge,
      kicker: kRow.subtitle || 'Vedic Knowledge Series',
      heading: s.heading,
      body: s.body,
      keyPoint: s.keyPoint,
    }));
    specs = chosen.map((s, idx) => {
      const isCover = chosen.length > 1 && idx === 0;
      const isLast = chosen.length > 1 && idx === chosen.length - 1;
      return {
        kind: isCover ? 'cover' : isLast ? 'closing_cta' : 'text_feature',
        format,
        slideIndex: idx + 1,
        totalSlides: chosen.length,
        isHindi: isHi,
        topicLabel,
        dateLabel,
        locationLabel: loc.name,
        kicker: s.badge || kRow.subtitle,
        heading: s.heading,
        subheading: isCover ? kRow.subtitle : undefined,
        body: s.body,
        remedyLabel: isHi ? 'मुख्य निष्कर्ष' : 'Key Takeaway',
        remedyText: s.keyPoint,
        handleLabel: isHi ? 'फॉलो करें @DASHAMARG' : 'FOLLOW @DASHAMARG',
      };
    });
    title = kRow.title;
    caption = kRow.caption || kRow.title;
    hashtags = (JSON.parse(kRow.hashtags_json || '[]') as string[]).join(' ');
    db.prepare(`UPDATE knowledge_entries SET last_used_at = datetime('now') WHERE id = ?`).run(kRow.id);
  }

  const contentHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ date: params.date, contentType: params.contentType, signOrNumber, language: params.language, mediaType: params.mediaType, title, slides }))
    .digest('hex')
    .slice(0, 24);

  const deckKey = `deck_${params.contentType}_${params.mediaType}_${signOrNumber}_${params.language}_${params.date}_${crypto.randomBytes(3).toString('hex')}`;
  const deckDir = path.join(config.carouselsDir, deckKey);
  fs.mkdirSync(deckDir, { recursive: true });

  const resolvedTemplate = resolveVideoTemplate(resolveCarouselTemplateId(themeId));
  const filePaths: string[] = [];

  for (let i = 0; i < specs.length; i++) {
    const pngBuffer = await renderSocialSlidePng(specs[i], resolvedTemplate);
    const filePath = path.join(deckDir, `slide_${String(i + 1).padStart(2, '0')}.png`);
    fs.writeFileSync(filePath, pngBuffer);
    filePaths.push(filePath);
  }

  const info = db
    .prepare(
      `INSERT INTO image_carousels (
         deck_key, date, location_id, media_type, content_type, sign_or_number,
         language, format, template_theme, title, caption, hashtags,
         slide_count, slides_json, file_paths_json, content_hash, approval_status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review')`
    )
    .run(
      deckKey,
      params.date,
      loc.id,
      params.mediaType,
      params.contentType,
      signOrNumber,
      params.language,
      format,
      themeId,
      title,
      caption,
      hashtags,
      slides.length,
      JSON.stringify(slides),
      JSON.stringify(filePaths),
      contentHash
    );

  return {
    id: Number(info.lastInsertRowid),
    deckKey,
    date: params.date,
    locationId: loc.id,
    mediaType: params.mediaType,
    contentType: params.contentType,
    signOrNumber,
    language: params.language,
    format,
    templateTheme: themeId,
    title,
    caption,
    hashtags,
    slideCount: slides.length,
    slides,
    filePaths,
    contentHash,
    approvalStatus: 'pending_review',
    createdAt: new Date().toISOString(),
  };
}

export function listCarouselDecks(
  db: Database.Database,
  limitOrFilters?: number | { date?: string; language?: string; contentType?: string; limit?: number }
): GeneratedCarouselDeck[] {
  const filters = typeof limitOrFilters === 'number' ? { limit: limitOrFilters } : limitOrFilters;
  const where: string[] = [];
  const args: unknown[] = [];
  if (filters?.date) {
    where.push('date = ?');
    args.push(filters.date);
  }
  if (filters?.language) {
    where.push('language = ?');
    args.push(filters.language);
  }
  if (filters?.contentType) {
    where.push('content_type = ?');
    args.push(filters.contentType);
  }
  const limit = Math.max(1, Math.min(200, filters?.limit || 40));
  const sql = `SELECT * FROM image_carousels ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC LIMIT ?`;
  const rows = db.prepare(sql).all(...args, limit) as Array<{
    id: number;
    deck_key: string;
    date: string;
    location_id: string;
    media_type: 'image' | 'carousel';
    content_type: CarouselContentType;
    sign_or_number: string;
    language: CarouselLanguage;
    format: CarouselFormatId;
    template_theme: CarouselThemeId;
    title: string;
    caption: string;
    hashtags: string;
    slide_count: number;
    slides_json: string;
    file_paths_json: string;
    content_hash: string;
    approval_status: 'pending_review' | 'approved' | 'rejected';
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    deckKey: r.deck_key,
    date: r.date,
    locationId: r.location_id,
    mediaType: r.media_type,
    contentType: r.content_type,
    signOrNumber: r.sign_or_number,
    language: r.language,
    format: r.format,
    templateTheme: r.template_theme,
    title: r.title,
    caption: r.caption,
    hashtags: r.hashtags,
    slideCount: r.slide_count,
    slides: JSON.parse(r.slides_json || '[]'),
    filePaths: JSON.parse(r.file_paths_json || '[]'),
    contentHash: r.content_hash,
    approvalStatus: r.approval_status,
    createdAt: r.created_at,
  }));
}

export function getCarouselSlidePath(db: Database.Database, deckKey: string, slideIndex: number): string | null {
  const row = db
    .prepare(`SELECT file_paths_json FROM image_carousels WHERE deck_key = ?`)
    .get(deckKey) as { file_paths_json: string } | undefined;
  if (!row) return null;
  const files = JSON.parse(row.file_paths_json || '[]') as string[];
  const idx = Math.max(0, slideIndex - 1);
  const filePath = files[idx];
  if (!filePath || !fs.existsSync(filePath)) return null;
  return filePath;
}

export async function generateDailyCarouselBatch(
  db: Database.Database,
  params: {
    date: string;
    locationId?: string;
    languages: CarouselLanguage[];
    themeId?: CarouselThemeId;
    templateRotation?: TemplateRotationConfig;
    usedTemplateIds?: Set<string>;
    previousDayLastId?: string | null;
    includePanchang?: boolean;
    includeRashifalDigest?: boolean;
    includeNumerologyDigest?: boolean;
    includeKnowledge?: boolean;
  }
): Promise<GeneratedCarouselDeck[]> {
  const results: GeneratedCarouselDeck[] = [];
  const langs = params.languages.length ? params.languages : (['hi', 'en', 'common'] as CarouselLanguage[]);
  const fallbackThemeId = params.themeId || 'vedic_broadcast_reel';
  const usedIds = params.usedTemplateIds || new Set<string>();

  const nextThemeFor = (contentType: CarouselContentType, language: CarouselLanguage, signOrNumber?: string): CarouselThemeId => {
    if (params.templateRotation?.enabled) {
      return pickRotatedTemplate({
        config: params.templateRotation,
        seedKey: `carousel|${params.date}|${language}|${contentType}|${signOrNumber || 'daily'}`,
        usedIdsToday: usedIds,
        previousDayLastId: params.previousDayLastId,
        fallbackTemplateId: fallbackThemeId,
      }).template.id;
    }
    usedIds.add(fallbackThemeId);
    return fallbackThemeId;
  };

  for (const language of langs) {
    if (params.includePanchang !== false) {
      results.push(
        await generateCarouselOrImageDeck(db, {
          date: params.date,
          locationId: params.locationId,
          mediaType: 'carousel',
          contentType: 'panchang',
          language,
          format: '4:5',
          themeId: nextThemeFor('panchang', language),
        })
      );
    }
    if (params.includeRashifalDigest !== false) {
      results.push(
        await generateCarouselOrImageDeck(db, {
          date: params.date,
          locationId: params.locationId,
          mediaType: 'carousel',
          contentType: 'rashifal',
          signOrNumber: 'all12',
          language,
          format: '4:5',
          themeId: nextThemeFor('rashifal', language, 'all12'),
        })
      );
    }
    if (params.includeNumerologyDigest !== false) {
      results.push(
        await generateCarouselOrImageDeck(db, {
          date: params.date,
          locationId: params.locationId,
          mediaType: 'carousel',
          contentType: 'numerology',
          signOrNumber: 'all9',
          language,
          format: '4:5',
          themeId: nextThemeFor('numerology', language, 'all9'),
        })
      );
    }
    if (params.includeKnowledge) {
      try {
        results.push(
          await generateCarouselOrImageDeck(db, {
            date: params.date,
            locationId: params.locationId,
            mediaType: 'carousel',
            contentType: 'knowledge',
            language,
            format: '4:5',
            themeId: nextThemeFor('knowledge', language),
          })
        );
      } catch {
        // skip if library is empty
      }
    }
  }
  return results;
}
