import { DailyPanchangResult } from './panchang_engine';
import { SignRashifalResult } from './transit_engine';
import { NumerologyGuidance } from './numerology_engine';

export interface StructuredArticle {
  seoTitle: string;
  metaDescription: string;
  urlSlug: string;
  language: 'hi' | 'en';
  date: string;
  locationName: string;
  introduction: string;
  panchangSummary: string;
  signSections: Array<{
    slug: string;
    name: string;
    overallScore: number;
    summary: string;
    remedy: string;
  }>;
  numerologySection: string;
  faqs: Array<{ question: string; answer: string }>;
  closing: string;
  markdownBody: string;
}

export function generateDailyArticle(params: {
  panchang: DailyPanchangResult;
  rashifals: SignRashifalResult[];
  numerology: { universalDayNumber: number; numbers: NumerologyGuidance[] };
  language: 'hi' | 'en';
}): StructuredArticle {
  const { panchang, rashifals, numerology, language } = params;
  const slug = `daily-panchang-rashifal-${panchang.date}-${panchang.location.id}-${language}`;

  if (language === 'hi') {
    const seoTitle = `${panchang.date} आज का पंचांग व 12 राशियों का दैनिक राशिफल (${panchang.location.name}) | दशमार्ग`;
    const metaDescription = `${panchang.date} का शुद्ध लाहिड़ी अयनांश आधारित पंचांग: ${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi}, ${panchang.nakshatra.hindi} नक्षत्र, राहुकाल ${panchang.rahuKaal.startLocal.slice(0, 5)}–${panchang.rahuKaal.endLocal.slice(0, 5)} एवं मेष से मीन तक का संपूर्ण राशिफल।`;
    const introduction = `${panchang.date} (${panchang.vara.hindi}) के लिए दशमार्ग वैदिक पंचांग और दैनिक राशिफल खगोलीय गणनाओं (अयनांश ${panchang.ayanamsa.toFixed(4)}°) तथा शास्त्रीय गोचर नियमों के आधार पर तैयार किया गया है। यह विश्लेषण सामान्य चंद्र राशि आधारित मार्गदर्शन है।`;
    const panchangSummary = `सूर्योदय ${panchang.sunriseLocal.slice(0, 5)} बजे और सूर्यास्त ${panchang.sunsetLocal.slice(0, 5)} बजे होगा। आज ${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi} तिथि, ${panchang.nakshatra.hindi} नक्षत्र (पद ${panchang.nakshatra.pada}), ${panchang.yoga.hindi} योग और ${panchang.karana.hindi} करण प्रभावी रहेंगे। राहुकाल ${panchang.rahuKaal.startLocal.slice(0, 5)} से ${panchang.rahuKaal.endLocal.slice(0, 5)} तक है।`;

    const signSections = rashifals.map((r) => ({
      slug: r.slug,
      name: `${r.hindiName} (${r.name})`,
      overallScore: r.scores.overall.score,
      summary: `करियर स्कोर ${r.scores.career.score}/100, वित्त ${r.scores.finance.score}/100, प्रेम ${r.scores.love.score}/100 तथा स्वास्थ्य ${r.scores.health.score}/100। शुभ अंक ${r.luckyAttributes.luckyNumber}, शुभ रंग ${r.luckyAttributes.luckyColorHi} और शुभ समय ${r.luckyAttributes.luckyTimeWindowLocal} है।`,
      remedy: r.remedy.remedyHi,
    }));

    const numerologySection = `आज का सार्वभौमिक दिवस अंक ${numerology.universalDayNumber} है। मूलांक 1 से 9 तक के जातकों के लिए सामंजस्य व कर्म-संतुलन ग्रह मैत्री सारणी के अनुसार निर्धारित किए गए हैं।`;
    const faqs = [
      {
        question: `${panchang.date} को राहुकाल का समय क्या है?`,
        answer: `${panchang.location.name} के स्थानीय सूर्योदय के अनुसार राहुकाल ${panchang.rahuKaal.startLocal.slice(0, 5)} से ${panchang.rahuKaal.endLocal.slice(0, 5)} बजे तक रहेगा।`,
      },
      {
        question: `आज चंद्रमा किस राशि और नक्षत्र में स्थित हैं?`,
        answer: `सूर्योदय के समय चंद्रमा ${panchang.chandraRashi.hindi} राशि और ${panchang.nakshatra.hindi} नक्षत्र (पद ${panchang.nakshatra.pada}) में संचरण कर रहे हैं।`,
      },
    ];
    const closing = `दैनिक सटीक वैदिक पंचांग और राशिफल अपडेट के लिए dashamarg.com पर नियमित विजिट करें।`;

    const markdownBody = [
      `# ${seoTitle}`,
      '',
      introduction,
      '',
      `## पंचांग सार (${panchang.location.name})`,
      panchangSummary,
      '',
      '## 12 राशियों का दैनिक फल',
      ...signSections.map((s) => `### ${s.name} (कुल स्कोर: ${s.overallScore}/100)\n${s.summary}\n**उपाय:** ${s.remedy}\n`),
      '## दैनिक अंक ज्योतिष',
      numerologySection,
      '',
      '## सामान्य प्रश्न (FAQ)',
      ...faqs.map((f) => `**प्र: ${f.question}**\nउ: ${f.answer}\n`),
      closing,
    ].join('\n');

    return {
      seoTitle,
      metaDescription,
      urlSlug: slug,
      language,
      date: panchang.date,
      locationName: panchang.location.name,
      introduction,
      panchangSummary,
      signSections,
      numerologySection,
      faqs,
      closing,
      markdownBody,
    };
  }

  const seoTitle = `${panchang.date} Daily Panchang & 12-Sign Vedic Rashifal (${panchang.location.name}) | Dashamarg`;
  const metaDescription = `Deterministic Lahiri sidereal Panchang for ${panchang.date} in ${panchang.location.name}: ${panchang.tithi.paksha} ${panchang.tithi.name}, ${panchang.nakshatra.name} Nakshatra, Rahu Kaal ${panchang.rahuKaal.startLocal.slice(0, 5)}–${panchang.rahuKaal.endLocal.slice(0, 5)}, and complete 12-sign Rashifal.`;
  const introduction = `Prepared deterministically using VSOP87/ELP2000 sidereal astronomy (Lahiri Chitrapaksha Ayanamsa ${panchang.ayanamsa.toFixed(4)}°) and documented classical Vedic transit rules for ${panchang.date} (${panchang.vara.name}).`;
  const panchangSummary = `In ${panchang.location.name}, Sunrise is at ${panchang.sunriseLocal.slice(0, 5)} and Sunset at ${panchang.sunsetLocal.slice(0, 5)}. Active Panchang limbs at sunrise: ${panchang.tithi.paksha} ${panchang.tithi.name} Tithi, ${panchang.nakshatra.name} Nakshatra (Pada ${panchang.nakshatra.pada}), ${panchang.yoga.name} Yoga, and ${panchang.karana.name} Karana. Rahu Kaal spans ${panchang.rahuKaal.startLocal.slice(0, 5)} to ${panchang.rahuKaal.endLocal.slice(0, 5)}.`;

  const signSections = rashifals.map((r) => ({
    slug: r.slug,
    name: `${r.name} (${r.englishName})`,
    overallScore: r.scores.overall.score,
    summary: `Career ${r.scores.career.score}/100, Finance ${r.scores.finance.score}/100, Love ${r.scores.love.score}/100, Health ${r.scores.health.score}/100. Lucky #${r.luckyAttributes.luckyNumber}, Color ${r.luckyAttributes.luckyColorEn}, Auspicious Hora ${r.luckyAttributes.luckyTimeWindowLocal}.`,
    remedy: r.remedy.remedyEn,
  }));

  const numerologySection = `Universal Day Number for ${panchang.date} is ${numerology.universalDayNumber}. Mulank 1–9 compatibility indices are derived from the configurable Dashamarg planetary harmony matrix.`;
  const faqs = [
    {
      question: `What is Rahu Kaal on ${panchang.date} in ${panchang.location.name}?`,
      answer: `Computed directly from local sunrise-to-sunset duration, Rahu Kaal runs from ${panchang.rahuKaal.startLocal.slice(0, 5)} to ${panchang.rahuKaal.endLocal.slice(0, 5)} (${panchang.location.timezone}).`,
    },
    {
      question: `Which Moon sign and Nakshatra prevail at sunrise?`,
      answer: `At sunrise, the Moon occupies ${panchang.chandraRashi.sanskrit} (${panchang.chandraRashi.english}) in ${panchang.nakshatra.name} Nakshatra, Pada ${panchang.nakshatra.pada}.`,
    },
  ];
  const closing = `Explore full hourly transition timings and creative downloads at https://dashamarg.com.`;

  const markdownBody = [
    `# ${seoTitle}`,
    '',
    introduction,
    '',
    `## Panchang Summary (${panchang.location.name})`,
    panchangSummary,
    '',
    '## 12 Moon-Sign Rashifal',
    ...signSections.map((s) => `### ${s.name} — Overall ${s.overallScore}/100\n${s.summary}\n**Remedy:** ${s.remedy}\n`),
    '## Daily Numerology',
    numerologySection,
    '',
    '## Frequently Asked Questions',
    ...faqs.map((f) => `**Q: ${f.question}**\nA: ${f.answer}\n`),
    closing,
  ].join('\n');

  return {
    seoTitle,
    metaDescription,
    urlSlug: slug,
    language,
    date: panchang.date,
    locationName: panchang.location.name,
    introduction,
    panchangSummary,
    signSections,
    numerologySection,
    faqs,
    closing,
    markdownBody,
  };
}
