import type Database from 'better-sqlite3';
import { DailyPanchangResult } from './panchang_engine';
import { SignRashifalResult } from './transit_engine';
import { NumerologyGuidance } from './numerology_engine';
import { buildDeterministicSeed } from './shuffler_engine';
import { computeNgramSet, hashNormalizedText, selectUniquePhrase } from './uniqueness_engine';
import { config } from '../config';

export interface InterpretationItem {
  ruleId: string;
  planetRefs: string[];
  houseRef: number | null;
  sentiment: 'positive' | 'neutral' | 'cautious';
  category: string;
  language: 'hi' | 'en';
  version: string;
  text: string;
  phraseId: number | null;
  source: 'phrase_bank' | 'rule_template';
}

export interface AssembledScriptResult {
  title: string;
  script: string;
  subtitlesSrt: string;
  templateId: string;
  seedHex: string;
  phraseIds: number[];
  hookText: string;
  ctaText: string;
  remedyText: string;
  contentHash: string;
  interpretations: InterpretationItem[];
  inventoryWarnings: string[];
  categories10: Record<string, string>;
}

export interface UniquenessOptions {
  cooldownOverrideDays?: number;
  similarityWarnThreshold?: number;
}

function sentimentFromScore(score: number): 'positive' | 'neutral' | 'cautious' {
  if (score >= 70) return 'positive';
  if (score >= 52) return 'neutral';
  return 'cautious';
}

export function buildSrtSubtitles(lines: string[], secPerLine = 4): string {
  const fmt = (totalSec: number) => {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = Math.floor(totalSec % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},000`;
  };
  return lines
    .filter((l) => l.trim().length > 0)
    .map((line, idx) => {
      const start = idx * secPerLine;
      const end = (idx + 1) * secPerLine;
      return `${idx + 1}\n${fmt(start)} --> ${fmt(end)}\n${line.trim()}\n`;
    })
    .join('\n');
}

export function assemblePanchangScript(
  db: Database.Database,
  panchang: DailyPanchangResult,
  language: 'hi' | 'en',
  uniquenessOpts?: UniquenessOptions
): AssembledScriptResult {
  const seedHex = buildDeterministicSeed({
    contentDate: panchang.date,
    locationId: panchang.location.id,
    contentType: 'panchang',
    zodiacOrNumber: 'daily',
    rulesetVersion: config.rulesetVersion,
  });

  const chosenHashes = new Set<string>();
  const phraseIds: number[] = [];
  const warnings: string[] = [];

  const pick = (category: string, sentiment: 'positive' | 'neutral' | 'cautious', fallback: string) => {
    const res = selectUniquePhrase(db, {
      language,
      category,
      sentiment,
      seedHex,
      referenceDateStr: panchang.date,
      alreadyChosenHashes: chosenHashes,
      cooldownOverrideDays: uniquenessOpts?.cooldownOverrideDays,
      similarityWarnThreshold: uniquenessOpts?.similarityWarnThreshold,
    });
    if (res.similarityWarning) warnings.push(res.similarityWarning);
    if (res.phrase) {
      chosenHashes.add(hashNormalizedText(res.phrase.text));
      phraseIds.push(res.phrase.id);
      return { text: res.phrase.text, id: res.phrase.id, source: 'phrase_bank' as const };
    }
    return { text: fallback, id: null, source: 'rule_template' as const };
  };

  const hook = pick(
    'hook',
    'neutral',
    language === 'hi'
      ? `दशमार्ग दैनिक पंचांग (${panchang.date}) में आपका स्वागत है।`
      : `Welcome to the Dashamarg Daily Panchang for ${panchang.date}.`
  );
  const cta = pick(
    'cta',
    'positive',
    language === 'hi'
      ? 'शुभ पंचांग और दैनिक राशिफल के लिए dashamarg.com से जुड़ें।'
      : 'Visit dashamarg.com for daily astronomical Panchang and Rashifal.'
  );

  const sun = panchang.planets.find((p) => p.planet === 'Sun')!;
  const moon = panchang.planets.find((p) => p.planet === 'Moon')!;

  const lines =
    language === 'hi'
      ? [
          hook.text,
          `तिथि और वार: आज ${panchang.date}, ${panchang.vara.hindi} (${panchang.location.name})। सूर्योदय ${panchang.sunriseLocal.slice(0, 5)} बजे तथा सूर्यास्त ${panchang.sunsetLocal.slice(0, 5)} बजे है।`,
          `पंचांग मुख्य अंग: ${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi} तिथि, ${panchang.nakshatra.hindi} नक्षत्र (पद ${panchang.nakshatra.pada}), ${panchang.yoga.hindi} योग और ${panchang.karana.hindi} करण प्रभावी हैं।`,
          `महत्वपूर्ण मुहूर्त: आज राहुकाल ${panchang.rahuKaal.startLocal.slice(0, 5)} से ${panchang.rahuKaal.endLocal.slice(0, 5)} तक रहेगा। ${panchang.abhijitMuhurat.available ? `अभिजीत मुहूर्त ${panchang.abhijitMuhurat.startLocal.slice(0, 5)} से ${panchang.abhijitMuhurat.endLocal.slice(0, 5)} तक शुभ है।` : 'बुधवार होने से अभिजीत मुहूर्त का पारंपरिक वर्जन ध्यान में रखें।'}`,
          `ग्रह स्थिति: सूर्य ${sun.rashiHindi} राशि में और चंद्रमा ${moon.rashiHindi} राशि में संचरण कर रहे हैं (अयनांश लाहिड़ी ${panchang.ayanamsa.toFixed(2)}°)।`,
          `दैनिक सुझाव: महत्वपूर्ण निर्णय शुभ होरा में लें और राहुकाल के दौरान नए अनुबंध टालें।`,
          cta.text,
        ]
      : [
          hook.text,
          `Date & Location: ${panchang.date}, ${panchang.vara.name} in ${panchang.location.name}. Sunrise occurs at ${panchang.sunriseLocal.slice(0, 5)} and sunset at ${panchang.sunsetLocal.slice(0, 5)}.`,
          `Core Panchang: ${panchang.tithi.paksha} ${panchang.tithi.name} Tithi, ${panchang.nakshatra.name} Nakshatra (Pada ${panchang.nakshatra.pada}), ${panchang.yoga.name} Yoga, and ${panchang.karana.name} Karana.`,
          `Key Windows: Rahu Kaal runs from ${panchang.rahuKaal.startLocal.slice(0, 5)} to ${panchang.rahuKaal.endLocal.slice(0, 5)}. ${panchang.abhijitMuhurat.available ? `Abhijit Muhurat is active from ${panchang.abhijitMuhurat.startLocal.slice(0, 5)} to ${panchang.abhijitMuhurat.endLocal.slice(0, 5)}.` : 'Note traditional Wednesday caution for Abhijit Muhurat.'}`,
          `Planetary Highlights: Sun transits ${sun.rashiEnglish} while Moon transits ${moon.rashiEnglish} under Lahiri Ayanamsa (${panchang.ayanamsa.toFixed(2)}°).`,
          `Practical Guidance: Schedule key negotiations during auspicious daytime Horas outside Rahu Kaal.`,
          cta.text,
        ];

  const script = lines.join('\n\n');
  const title =
    language === 'hi'
      ? `दैनिक पंचांग — ${panchang.date} (${panchang.location.name})`
      : `Daily Panchang — ${panchang.date} (${panchang.location.name})`;

  return {
    title,
    script,
    subtitlesSrt: buildSrtSubtitles(lines, 5),
    templateId: 'TPL_PANCHANG_V1',
    seedHex,
    phraseIds,
    hookText: hook.text,
    ctaText: cta.text,
    remedyText: 'Respect Rahu Kaal and align with auspicious Hora.',
    contentHash: hashNormalizedText(script),
    interpretations: [
      {
        ruleId: 'PANCHANG_CORE_01',
        planetRefs: ['Sun', 'Moon'],
        houseRef: null,
        sentiment: 'neutral',
        category: 'panchang',
        language,
        version: config.rulesetVersion,
        text: lines[2],
        phraseId: null,
        source: 'rule_template',
      },
    ],
    inventoryWarnings: warnings,
    categories10: {
      overall: lines[5],
    },
  };
}

export function assembleRashifalScript(
  db: Database.Database,
  panchang: DailyPanchangResult,
  rashifal: SignRashifalResult,
  language: 'hi' | 'en',
  recentScriptNgrams?: Set<string>,
  uniquenessOpts?: UniquenessOptions,
  dailyUsedHashes?: Set<string>
): AssembledScriptResult {
  const seedHex = buildDeterministicSeed({
    contentDate: panchang.date,
    locationId: panchang.location.id,
    contentType: 'rashifal',
    zodiacOrNumber: rashifal.slug,
    rulesetVersion: rashifal.rulesetVersion,
  });

  const chosenHashes = dailyUsedHashes ?? new Set<string>();
  const phraseIds: number[] = [];
  const warnings: string[] = [];
  const interpretations: InterpretationItem[] = [];

  // Select template structure deterministically (2 variations)
  const templateId = parseInt(seedHex.slice(0, 2), 16) % 2 === 0 ? 'TPL_RASHIFAL_STD_V1' : 'TPL_RASHIFAL_SCORE_FIRST_V1';

  const pickCategory = (
    category: string,
    sentiment: 'positive' | 'neutral' | 'cautious',
    planet: string | null,
    houseRef: number | null,
    fallback: string
  ): string => {
    const res = selectUniquePhrase(db, {
      language,
      category,
      sentiment,
      planet,
      seedHex: `${seedHex}_${category}`,
      referenceDateStr: panchang.date,
      alreadyChosenHashes: chosenHashes,
      recentScriptNgrams,
      cooldownOverrideDays: uniquenessOpts?.cooldownOverrideDays,
      similarityWarnThreshold: uniquenessOpts?.similarityWarnThreshold,
    });
    if (res.similarityWarning) warnings.push(res.similarityWarning);
    const chosenText = res.phrase ? res.phrase.text : fallback;
    if (res.phrase) {
      chosenHashes.add(hashNormalizedText(res.phrase.text));
      phraseIds.push(res.phrase.id);
    }
    interpretations.push({
      ruleId: `INT_${rashifal.slug.toUpperCase()}_${category.toUpperCase()}`,
      planetRefs: planet ? [planet] : ['Moon'],
      houseRef,
      sentiment,
      category,
      language,
      version: rashifal.rulesetVersion,
      text: chosenText,
      phraseId: res.phrase ? res.phrase.id : null,
      source: res.phrase ? 'phrase_bank' : 'rule_template',
    });
    return chosenText;
  };

  const moonTransit = rashifal.transits.find((t) => t.planet === 'Moon')!;
  const jupTransit = rashifal.transits.find((t) => t.planet === 'Jupiter')!;
  const satTransit = rashifal.transits.find((t) => t.planet === 'Saturn')!;
  const targetTransit = rashifal.transits.find((t) => t.planet === rashifal.remedy.targetPlanet) || satTransit;

  const careerSent = sentimentFromScore(rashifal.scores.career.score);
  const finSent = sentimentFromScore(rashifal.scores.finance.score);
  const loveSent = sentimentFromScore(rashifal.scores.love.score);
  const healthSent = sentimentFromScore(rashifal.scores.health.score);

  const hook = pickCategory(
    'hook',
    sentimentFromScore(rashifal.scores.overall.score),
    null,
    null,
    language === 'hi'
      ? `${rashifal.hindiName} राशि (${rashifal.name}) के लिए ${panchang.date} का विशेष दैनिक राशिफल।`
      : `Daily Vedic Rashifal for ${rashifal.name} (${rashifal.englishName}) on ${panchang.date}.`
  );
  const intro = pickCategory(
    'intro',
    'neutral',
    null,
    moonTransit.house,
    language === 'hi'
      ? `आज चंद्रमा आपकी राशि से ${moonTransit.house}वें भाव में और गुरु ${jupTransit.house}वें भाव में गोचर कर रहे हैं।`
      : `Today the Moon transits your ${moonTransit.house}th whole-sign house while Jupiter occupies your ${jupTransit.house}th house.`
  );
  const career = pickCategory(
    'career',
    careerSent,
    null,
    jupTransit.house,
    language === 'hi'
      ? `करियर क्षेत्र में आज ${rashifal.scores.career.score}/100 के संकेत के साथ अनुशासित कार्य लाभ देगा।`
      : `Career outlook scores ${rashifal.scores.career.score}/100; structured planning yields steady workplace progress.`
  );
  const finance = pickCategory(
    'finance',
    finSent,
    null,
    2,
    language === 'hi'
      ? `आर्थिक पक्ष (${rashifal.scores.finance.score}/100) संतुलित व्यय और स्पष्ट हिसाब से मजबूत रहेगा।`
      : `Financial outlook (${rashifal.scores.finance.score}/100) favors disciplined budgeting and transparent review.`
  );
  const love = pickCategory(
    'love',
    loveSent,
    null,
    7,
    language === 'hi'
      ? `प्रेम और दांपत्य जीवन (${rashifal.scores.love.score}/100) में धैर्य और मधुर संवाद सहायक रहेंगे।`
      : `Relationships (${rashifal.scores.love.score}/100) benefit from attentive listening and measured warmth.`
  );
  const health = pickCategory(
    'health',
    healthSent,
    null,
    1,
    language === 'hi'
      ? `स्वास्थ्य (${rashifal.scores.health.score}/100) के लिए नियमित विश्राम और संतुलित आहार अपनाएं।`
      : `Wellness (${rashifal.scores.health.score}/100) improves with consistent meals and brief restorative breaks.`
  );
  const transition = pickCategory(
    'transition',
    'neutral',
    null,
    null,
    language === 'hi' ? 'अब आज के शुभ रंग, अंक और उपाय जानिए।' : 'Review your lucky attributes and Vedic remedy below.'
  );
  const cta = pickCategory(
    'cta',
    'positive',
    null,
    null,
    language === 'hi'
      ? 'दशमार्ग (dashamarg.com) को फॉलो करें और दैनिक राशिफल प्राप्त करें।'
      : 'Follow Dashamarg at dashamarg.com for daily sidereal updates.'
  );

  // Additional 10-category structured breakdown
  const categories10: Record<string, string> =
    language === 'hi'
      ? {
          career,
          finance,
          love,
          marriage_relationships: `${love} पारिवारिक तालमेल बनाए रखना शुभ रहेगा।`,
          health_wellness: health,
          education: `गुरु के ${jupTransit.house}वें भाव के प्रभाव से अध्ययन व एकाग्रता में ${jupTransit.isFavorableHouse ? 'अच्छी स्पष्टता' : 'नियमित अभ्यास की आवश्यकता'} रहेगी।`,
          family: `चंद्रमा के ${moonTransit.house}वें भाव में होने से पारिवारिक संवाद में संयम और सहयोग का संकेत है।`,
          business: `व्यापारिक निर्णय शुभ समय (${rashifal.luckyAttributes.luckyTimeWindowLocal}) में लेना अधिक उपयुक्त रहेगा।`,
          travel: `यात्रा से पूर्व समय और दस्तावेजों की पुष्टि करना सुरक्षित रहेगा।`,
          overall_outlook: `कुल दैनिक संतुलन ${rashifal.scores.overall.score}/100 है; ${targetTransit.hindiName} के ${targetTransit.house}वें भाव के कारण संतुलन प्रमुख कुंजी है।`,
        }
      : {
          career,
          finance,
          love,
          marriage_relationships: `${love} Mutual respect sustains domestic calm.`,
          health_wellness: health,
          education: `With Jupiter in house ${jupTransit.house}, study and skill-building show ${jupTransit.isFavorableHouse ? 'clear focus' : 'steady progress through repetition'}.`,
          family: `Lunar transit in house ${moonTransit.house} encourages calm household dialogue.`,
          business: `Schedule key commercial talks inside the auspicious Hora (${rashifal.luckyAttributes.luckyTimeWindowLocal}).`,
          travel: `Confirm logistics ahead of short journeys and avoid rush during Rahu Kaal.`,
          overall_outlook: `Overall index is ${rashifal.scores.overall.score}/100; ${targetTransit.planet} in house ${targetTransit.house} rewards steady balance.`,
        };

  const statusTagsHi = [
    targetTransit.isCombust ? 'अस्त' : '',
    targetTransit.isRetrograde && targetTransit.planet !== 'Rahu' && targetTransit.planet !== 'Ketu' ? 'वक्री' : '',
    targetTransit.dignity === 'debilitated' ? 'नीच' : targetTransit.dignity === 'exalted' ? 'उच्च' : '',
  ]
    .filter(Boolean)
    .join(', ');
  const statusTagsEn = [
    targetTransit.isCombust ? 'combust' : '',
    targetTransit.isRetrograde && targetTransit.planet !== 'Rahu' && targetTransit.planet !== 'Ketu' ? 'retrograde' : '',
    targetTransit.dignity === 'debilitated' ? 'debilitated' : targetTransit.dignity === 'exalted' ? 'exalted' : '',
  ]
    .filter(Boolean)
    .join(', ');

  const remedyLine =
    language === 'hi'
      ? `विशेष वैदिक उपाय (${targetTransit.hindiName}, ${targetTransit.house}वां भाव${statusTagsHi ? ` · ${statusTagsHi}` : ''}): ${rashifal.remedy.remedyHi} (मंत्र: ${rashifal.remedy.mantraHi})`
      : `Suggested Remedy (${targetTransit.planet}, House ${targetTransit.house}${statusTagsEn ? ` · ${statusTagsEn}` : ''}): ${rashifal.remedy.remedyEn} (Mantra: ${rashifal.remedy.mantraHi})`;

  const luckyLine =
    language === 'hi'
      ? `शुभ अंक: ${rashifal.luckyAttributes.luckyNumber} | शुभ रंग: ${rashifal.luckyAttributes.luckyColorHi} | शुभ समय (होरा): ${rashifal.luckyAttributes.luckyTimeWindowLocal} (${rashifal.luckyAttributes.luckyHoraPlanet} होरा)`
      : `Lucky Number: ${rashifal.luckyAttributes.luckyNumber} | Lucky Color: ${rashifal.luckyAttributes.luckyColorEn} | Auspicious Window: ${rashifal.luckyAttributes.luckyTimeWindowLocal} (${rashifal.luckyAttributes.luckyHoraPlanet} Hora)`;

  const planetaryLine =
    language === 'hi'
      ? `मुख्य ग्रह गोचर: चंद्रमा ${moonTransit.house}वें भाव (${moonTransit.rashiHindi}), गुरु ${jupTransit.house}वें भाव (${jupTransit.rashiHindi}) और शनि ${satTransit.house}वें भाव (${satTransit.rashiHindi}) में स्थित हैं।`
      : `Key Transits: Moon in ${moonTransit.house}th house (${moonTransit.rashiName}), Jupiter in ${jupTransit.house}th house (${jupTransit.rashiName}), Saturn in ${satTransit.house}th house (${satTransit.rashiName}).`;

  const lines =
    templateId === 'TPL_RASHIFAL_STD_V1'
      ? [
          hook,
          intro,
          planetaryLine,
          `${language === 'hi' ? 'करियर:' : 'Career:'} ${career}`,
          `${language === 'hi' ? 'वित्त:' : 'Finance:'} ${finance}`,
          `${language === 'hi' ? 'प्रेम व संबंध:' : 'Love & Relationships:'} ${love}`,
          `${language === 'hi' ? 'स्वास्थ्य:' : 'Health:'} ${health}`,
          transition,
          luckyLine,
          remedyLine,
          cta,
        ]
      : [
          hook,
          planetaryLine,
          intro,
          `${language === 'hi' ? 'करियर व व्यापार:' : 'Career & Business:'} ${career}`,
          `${language === 'hi' ? 'धन व बचत:' : 'Finance & Savings:'} ${finance}`,
          `${language === 'hi' ? 'स्वास्थ्य व ऊर्जा:' : 'Health & Vitality:'} ${health}`,
          `${language === 'hi' ? 'प्रेम व परिवार:' : 'Love & Family:'} ${love}`,
          luckyLine,
          remedyLine,
          cta,
        ];

  const script = lines.join('\n\n');
  const title =
    language === 'hi'
      ? `${rashifal.hindiName} राशिफल — ${panchang.date}`
      : `${rashifal.name} (${rashifal.englishName}) Rashifal — ${panchang.date}`;

  return {
    title,
    script,
    subtitlesSrt: buildSrtSubtitles(lines, 4),
    templateId,
    seedHex,
    phraseIds,
    hookText: hook,
    ctaText: cta,
    remedyText: remedyLine,
    contentHash: hashNormalizedText(script),
    interpretations,
    inventoryWarnings: warnings,
    categories10,
  };
}

export function assembleNumerologyScript(
  item: NumerologyGuidance,
  language: 'hi' | 'en'
): AssembledScriptResult {
  const seedHex = buildDeterministicSeed({
    contentDate: item.date,
    locationId: 'global',
    contentType: 'numerology',
    zodiacOrNumber: `mulank-${item.mulank}`,
    rulesetVersion: config.rulesetVersion,
  });
  const lines =
    language === 'hi'
      ? [
          `मूलांक ${item.mulank} (${item.rulingPlanetHindi}) — दैनिक अंक ज्योतिष (${item.date})`,
          `सार्वभौमिक दिवस अंक: ${item.universalDayNumber} | सामंजस्य स्कोर: ${item.harmonyScore}/100 | घर्षण सूचकांक: ${item.frictionScore}/100`,
          `आज का मुख्य केंद्र: ${item.dailyFocusHi}`,
          `करियर मार्गदर्शन: ${item.careerGuidanceHi}`,
          `आर्थिक मार्गदर्शन: ${item.financeGuidanceHi}`,
          `संबंध एवं स्वास्थ्य: ${item.relationshipGuidanceHi} ${item.wellnessGuidanceHi}`,
          `शुभ अंक: ${item.luckyNumber} | शुभ रंग: ${item.luckyColorHi}`,
          `सुझाई गई गतिविधि: ${item.suggestedActivityHi} | सावधानी: ${item.cautionHi}`,
          `दैनिक शुद्ध अंक और पंचांग विश्लेषण के लिए dashamarg.com से जुड़ें।`,
        ]
      : [
          `Mulank ${item.mulank} (${item.rulingPlanet}) — Daily Numerology (${item.date})`,
          `Universal Day Number: ${item.universalDayNumber} | Harmony Score: ${item.harmonyScore}/100 | Friction Index: ${item.frictionScore}/100`,
          `Daily Focus: ${item.dailyFocusEn}`,
          `Career Guidance: ${item.careerGuidanceEn}`,
          `Finance Guidance: ${item.financeGuidanceEn}`,
          `Relationships & Wellness: ${item.relationshipGuidanceEn} ${item.wellnessGuidanceEn}`,
          `Lucky Number: ${item.luckyNumber} | Lucky Color: ${item.luckyColorEn}`,
          `Suggested Activity: ${item.suggestedActivityEn} | Caution: ${item.cautionEn}`,
          `Visit dashamarg.com for complete deterministic Vedic Panchang and Rashifal updates.`,
        ];

  const script = lines.join('\n\n');
  return {
    title: lines[0],
    script,
    subtitlesSrt: buildSrtSubtitles(lines, 4),
    templateId: 'TPL_NUMEROLOGY_V1',
    seedHex,
    phraseIds: [],
    hookText: lines[0],
    ctaText: lines[lines.length - 1],
    remedyText: language === 'hi' ? item.suggestedActivityHi : item.suggestedActivityEn,
    contentHash: hashNormalizedText(script),
    interpretations: [],
    inventoryWarnings: [],
    categories10: {
      overall: language === 'hi' ? item.dailyFocusHi : item.dailyFocusEn,
    },
  };
}
