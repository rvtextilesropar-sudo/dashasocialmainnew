import { DailyPanchangResult } from './panchang_engine';
import { SignRashifalResult } from './transit_engine';

export interface PlatformCaption {
  platform: 'instagram' | 'youtube' | 'facebook' | 'x' | 'linkedin';
  caption: string;
  hashtags: string[];
  characterCount: number;
  maxLength: number;
  suggestedPublishTimeLocal: string;
}

function truncateToLimit(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1).trimEnd()}…`;
}

export function generatePlatformCaptions(params: {
  panchang: DailyPanchangResult;
  rashifal?: SignRashifalResult;
  language: 'hi' | 'en';
  summaryLine: string;
}): Record<PlatformCaption['platform'], PlatformCaption> {
  const { panchang, rashifal, language, summaryLine } = params;
  const subjectHi = rashifal ? `${rashifal.hindiName} राशिफल` : 'दैनिक वैदिक पंचांग';
  const subjectEn = rashifal ? `${rashifal.name} (${rashifal.englishName}) Rashifal` : 'Daily Vedic Panchang';

  const luckyHi = rashifal
    ? `शुभ अंक: ${rashifal.luckyAttributes.luckyNumber} | शुभ रंग: ${rashifal.luckyAttributes.luckyColorHi} | उपाय: ${rashifal.remedy.remedyHi}`
    : `तिथि: ${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi} | नक्षत्र: ${panchang.nakshatra.hindi}`;

  const luckyEn = rashifal
    ? `Lucky Number: ${rashifal.luckyAttributes.luckyNumber} · Color: ${rashifal.luckyAttributes.luckyColorEn} · Hora: ${rashifal.luckyAttributes.luckyTimeWindowLocal}`
    : `Tithi: ${panchang.tithi.paksha} ${panchang.tithi.name} · Nakshatra: ${panchang.nakshatra.name}`;

  const igRaw =
    language === 'hi'
      ? `${subjectHi} (${panchang.date} · ${panchang.location.name})\n\n${summaryLine}\n\n${luckyHi}\n\nराहुकाल: ${panchang.rahuKaal.startLocal.slice(0, 5)} – ${panchang.rahuKaal.endLocal.slice(0, 5)}\nइस पोस्ट को सेव करें और dashamarg.com पर पूर्ण विवरण देखें।`
      : `${subjectEn} (${panchang.date} · ${panchang.location.name})\n\n${summaryLine}\n\n${luckyEn}\n\nRahu Kaal: ${panchang.rahuKaal.startLocal.slice(0, 5)} – ${panchang.rahuKaal.endLocal.slice(0, 5)}\nSave this card and explore full sidereal timings at dashamarg.com.`;
  const igTags = rashifal
    ? ['#Dashamarg', `#${rashifal.name}Rashifal`, '#VedicAstrology', '#DailyHoroscope', '#Panchang']
    : ['#Dashamarg', '#DailyPanchang', '#VedicAstronomy', '#LahiriAyanamsa', '#Muhurat'];

  const ytRaw =
    language === 'hi'
      ? `${subjectHi} | ${panchang.date} | ${panchang.location.name} | दशमार्ग\n\nइस वीडियो में जानिए ${panchang.date} का शुद्ध लाहिड़ी अयनांश आधारित विश्लेषण:\n• सूर्योदय: ${panchang.sunriseLocal.slice(0, 5)} | सूर्यास्त: ${panchang.sunsetLocal.slice(0, 5)}\n• तिथि: ${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi} | नक्षत्र: ${panchang.nakshatra.hindi}\n• मुख्य मार्गदर्शन: ${summaryLine}\n• ${luckyHi}\n\nवेबसाइट: https://dashamarg.com`
      : `${subjectEn} | ${panchang.date} | ${panchang.location.name} | Dashamarg\n\nDeterministic sidereal analysis computed with Lahiri Chitrapaksha Ayanamsa (${panchang.ayanamsa.toFixed(2)}°):\n• Sunrise: ${panchang.sunriseLocal.slice(0, 5)} | Sunset: ${panchang.sunsetLocal.slice(0, 5)}\n• Tithi: ${panchang.tithi.paksha} ${panchang.tithi.name} | Nakshatra: ${panchang.nakshatra.name}\n• Outlook: ${summaryLine}\n• ${luckyEn}\n\nWebsite: https://dashamarg.com`;
  const ytTags = ['#Dashamarg', '#VedicAstrology', '#Panchang', '#SiderealAstrology'];

  const fbRaw =
    language === 'hi'
      ? `दशमार्ग दैनिक अद्यतन (${panchang.date}): ${subjectHi}\n\n${summaryLine}\n\nआज के पंचांग तथ्य — ${panchang.vara.hindi}, ${panchang.tithi.pakshaHindi} ${panchang.tithi.hindi}, ${panchang.nakshatra.hindi} नक्षत्र।\n${luckyHi}\n\nअधिक जानकारी के लिए https://dashamarg.com देखें।`
      : `Dashamarg Daily Update (${panchang.date}): ${subjectEn}\n\n${summaryLine}\n\nPanchang Reference — ${panchang.vara.name}, ${panchang.tithi.paksha} ${panchang.tithi.name}, ${panchang.nakshatra.name} Nakshatra.\n${luckyEn}\n\nRead the full daily briefing at https://dashamarg.com.`;
  const fbTags = ['#Dashamarg', '#VedicWisdom', '#DailyPanchang'];

  const xText = truncateToLimit(
    language === 'hi'
      ? `${subjectHi} (${panchang.date}): ${summaryLine} ${rashifal ? `शुभ अंक ${rashifal.luckyAttributes.luckyNumber}, रंग ${rashifal.luckyAttributes.luckyColorHi}।` : `राहुकाल ${panchang.rahuKaal.startLocal.slice(0, 5)}-${panchang.rahuKaal.endLocal.slice(0, 5)}।`} #Dashamarg`
      : `${subjectEn} (${panchang.date}): ${summaryLine} ${rashifal ? `Lucky #${rashifal.luckyAttributes.luckyNumber}, ${rashifal.luckyAttributes.luckyColorEn}.` : `Rahu Kaal ${panchang.rahuKaal.startLocal.slice(0, 5)}-${panchang.rahuKaal.endLocal.slice(0, 5)}.`} #Dashamarg`,
    275
  );

  const liRaw =
    language === 'hi'
      ? `${subjectHi} — ${panchang.date} (${panchang.location.name})\n\nखगोलीय गणना और वैदिक गोचर नियमों पर आधारित आज का व्यावहारिक दृष्टिकोण:\n${summaryLine}\n\nमहत्वपूर्ण समय प्रबंधन: राहुकाल (${panchang.rahuKaal.startLocal.slice(0, 5)}–${panchang.rahuKaal.endLocal.slice(0, 5)}) को छोड़कर शुभ होरा में प्राथमिकता वाले कार्य निर्धारित करें।\n\nपूर्ण पंचांग एवं लेख: https://dashamarg.com`
      : `${subjectEn} — ${panchang.date} (${panchang.location.name})\n\nPractical scheduling perspective grounded in Lahiri sidereal astronomy and classical Vedic transit principles:\n${summaryLine}\n\nTime Management Note: Prioritize strategic discussions outside Rahu Kaal (${panchang.rahuKaal.startLocal.slice(0, 5)}–${panchang.rahuKaal.endLocal.slice(0, 5)}).\n\nExplore the full daily digest at https://dashamarg.com.`;
  const liTags = ['#Dashamarg', '#VedicTimekeeping', '#DecisionSupport'];

  const build = (
    platform: PlatformCaption['platform'],
    text: string,
    hashtags: string[],
    maxLength: number,
    suggestedPublishTimeLocal: string
  ): PlatformCaption => {
    const caption = truncateToLimit(text, maxLength);
    return {
      platform,
      caption,
      hashtags,
      characterCount: caption.length,
      maxLength,
      suggestedPublishTimeLocal,
    };
  };

  return {
    instagram: build('instagram', igRaw, igTags, 2200, '06:30'),
    youtube: build('youtube', ytRaw, ytTags, 5000, '07:00'),
    facebook: build('facebook', fbRaw, fbTags, 3000, '07:30'),
    x: build('x', xText, ['#Dashamarg'], 280, '08:00'),
    linkedin: build('linkedin', liRaw, liTags, 3000, '08:30'),
  };
}
