export interface KnowledgeSeedEntry {
  entryKey: string;
  topicCategory: 'panchang' | 'nakshatra' | 'planets' | 'houses' | 'yoga' | 'muhurat' | 'remedy' | 'numerology';
  language: 'hi' | 'en' | 'common';
  title: string;
  subtitle: string;
  slides: Array<{
    badge: string;
    heading: string;
    body: string;
    keyPoint?: string;
  }>;
  caption: string;
  hashtags: string[];
}

export const INITIAL_KNOWLEDGE_LIBRARY: KnowledgeSeedEntry[] = [
  {
    entryKey: 'KN_PANCHANG_5_ANGAS_HI',
    topicCategory: 'panchang',
    language: 'hi',
    title: 'पंचांग के पाँच अंग: सरल परिचय',
    subtitle: 'तिथि, वार, नक्षत्र, योग और करण का सही अर्थ',
    slides: [
      { badge: 'वैदिक ज्ञान', heading: 'पंचांग के 5 मुख्य अंग', body: 'वैदिक पंचांग केवल कैलेंडर नहीं, बल्कि सूर्य और चंद्रमा की सटीक खगोलीय गणना है।', keyPoint: 'तिथि • वार • नक्षत्र • योग • करण' },
      { badge: '1. तिथि', heading: 'सूर्य-चंद्र अंतर से बनती तिथि', body: 'जब चंद्रमा सूर्य से 12° आगे बढ़ता है, तब एक तिथि पूर्ण होती है। शुक्ल पक्ष में 15 और कृष्ण पक्ष में 15 तिथियाँ होती हैं।', keyPoint: '30 तिथियाँ = 1 चंद्र मास' },
      { badge: '2. वार', heading: 'सूर्योदय से तय होता वार', body: 'भारतीय परंपरा में दिन की शुरुआत मध्यरात्रि से नहीं बल्कि स्थानीय सूर्योदय से मानी जाती है।', keyPoint: 'प्रत्येक वार का एक ग्रह स्वामी' },
      { badge: '3. नक्षत्र', heading: '27 नक्षत्रों का चंद्र मार्ग', body: '360° के राशि चक्र को 27 भागों में बाँटने पर प्रत्येक नक्षत्र 13°20′ का होता है।', keyPoint: 'प्रत्येक नक्षत्र में 4 चरण (पाद)' },
      { badge: '4. योग व 5. करण', heading: 'योग और अर्ध-तिथि करण', body: 'सूर्य व चंद्र की रेखांश का योग 27 योग बनाता है। एक तिथि के आधे भाग को करण कहते हैं।', keyPoint: 'दैनिक शुभ कार्य में निर्णय हेतु उपयोगी' },
    ],
    caption: 'वैदिक पंचांग के 5 मुख्य अंग — तिथि, वार, नक्षत्र, योग और करण की प्रामाणिक गणना समझें।',
    hashtags: ['#VedicPanchang', '#Dashamarg', '#JyotishGyan', '#HinduCalendar'],
  },
  {
    entryKey: 'KN_PANCHANG_5_ANGAS_EN',
    topicCategory: 'panchang',
    language: 'en',
    title: 'Five Limbs of Vedic Panchang',
    subtitle: 'Understanding Tithi, Vara, Nakshatra, Yoga & Karana',
    slides: [
      { badge: 'Vedic Knowledge', heading: 'The 5 Limbs of Panchang', body: 'Panchang literally means “five limbs” — a real-time astronomical snapshot computed at local sunrise.', keyPoint: 'Tithi • Vara • Nakshatra • Yoga • Karana' },
      { badge: '1. Tithi', heading: 'Lunar Day (12° Separation)', body: 'Every 12° angular gain of the Moon ahead of the Sun forms one Tithi, totaling 30 Tithis across Shukla and Krishna Paksha.', keyPoint: 'Controls lunar phase timing' },
      { badge: '2. Vara', heading: 'Weekday From Local Sunrise', body: 'Unlike civil midnight changes, each Vedic weekday begins at local sunrise and carries its ruling planetary Hora.', keyPoint: 'Always city-specific' },
      { badge: '3. Nakshatra', heading: '27 Lunar Mansions', body: 'The 360° sidereal zodiac divides into 27 Nakshatras of 13°20′ each, subdivided into 4 Padas.', keyPoint: 'Shapes mind and day rhythm' },
      { badge: '4 & 5. Yoga & Karana', heading: 'Alignment & Action Quality', body: 'Yoga sums sidereal longitudes of Sun and Moon; Karana equals half a Tithi (6° separation) guiding execution tempo.', keyPoint: 'Read together for clean timing' },
    ],
    caption: 'Learn the five astronomical pillars behind every accurate daily Vedic Panchang.',
    hashtags: ['#VedicAstrology', '#Panchang', '#Dashamarg', '#Sidereal'],
  },
  {
    entryKey: 'KN_RAHU_ABHIJIT_COMMON',
    topicCategory: 'muhurat',
    language: 'common',
    title: 'Rahu Kaal vs Abhijit Muhurat | राहुकाल और अभिजीत मुहूर्त',
    subtitle: 'Daily Timing Guide | दैनिक समय मार्गदर्शन',
    slides: [
      { badge: 'Muhurat Guide', heading: 'Rahu Kaal vs Abhijit Muhurat', body: 'दोनों की गणना स्थानीय सूर्योदय और सूर्यास्त के आधार पर प्रतिदिन बदलती है। Both change daily by city sunrise and sunset.', keyPoint: 'City-exact timing matters' },
      { badge: 'Rahu Kaal | राहुकाल', heading: 'Caution Window (1/8th Day)', body: 'दिन की कुल अवधि को 8 भागों में बाँटने पर एक भाग राहुकाल होता है। Avoid launching brand-new contracts or major financial starts.', keyPoint: 'Ideal for routine review & meditation' },
      { badge: 'Abhijit | अभिजीत', heading: 'Midday Auspicious Window', body: 'स्थानीय मध्याह्न के आसपास लगभग 48 मिनट का शुभ मुहूर्त। Widely favored for important tasks when available.', keyPoint: 'Traditionally skipped on Wednesdays' },
      { badge: 'Practical Rule', heading: 'Plan Smartly | सही योजना', body: 'सुबह का समय नियमित कार्यों में, अभिजीत महत्वपूर्ण शुरुआत में और राहुकाल शांत समीक्षा में लगाएँ।', keyPoint: 'Follow Dashamarg daily timings' },
    ],
    caption: 'Rahu Kaal और Abhijit Muhurat को सही तरीके से समझें — city-exact sunrise calculation with Dashamarg.',
    hashtags: ['#RahuKaal', '#AbhijitMuhurat', '#Dashamarg', '#Muhurat'],
  },
  {
    entryKey: 'KN_PLANET_DIGNITY_HI',
    topicCategory: 'planets',
    language: 'hi',
    title: 'ग्रहों की उच्च, नीच और स्वराशि स्थिति',
    subtitle: 'गोचर फल में ग्रह बल क्यों महत्वपूर्ण है?',
    slides: [
      { badge: 'ग्रह बल', heading: 'एक ही ग्रह, अलग-अलग परिणाम', body: 'किसी ग्रह का फल केवल उसके भाव से नहीं, बल्कि उसकी राशि अवस्था (उच्च, स्वराशि, मित्र, शत्रु, नीच) से भी तय होता है।', keyPoint: 'सटीक गोचर का मूल सिद्धांत' },
      { badge: 'उच्च एवं स्वराशि', heading: 'सशक्त ग्रह अवस्था', body: 'जब ग्रह अपनी उच्च या स्वराशि में होता है, तब वह स्पष्ट, संतुलित और मजबूत परिणाम देता है।', keyPoint: 'उदाहरण: सूर्य मेष में उच्च, सिंह में स्वराशि' },
      { badge: 'नीच एवं अस्त', heading: 'सावधानी का संकेत', body: 'नीच राशि या सूर्य के अत्यंत निकट (अस्त) ग्रह के फल में बाधा, देरी या अधिक परिश्रम आवश्यक हो सकता है।', keyPoint: 'धैर्य व सरल उपाय लाभकारी' },
      { badge: 'वक्री ग्रह', heading: 'पुनर्विचार और पुनरावृत्ति', body: 'वक्री ग्रह को केवल अशुभ न मानें — यह अधूरे कार्यों को सुधारने और गहन समीक्षा का अवसर देता है।', keyPoint: 'तथ्यों के साथ निर्णय लें' },
    ],
    caption: 'जानिए उच्च, नीच, स्वराशि और वक्री ग्रह आपके दैनिक राशिफल को कैसे प्रभावित करते हैं।',
    hashtags: ['#GrahGochar', '#VedicAstrology', '#Dashamarg', '#Jyotish'],
  },
  {
    entryKey: 'KN_PLANET_DIGNITY_EN',
    topicCategory: 'planets',
    language: 'en',
    title: 'Planetary Dignity in Vedic Astrology',
    subtitle: 'Exalted, Own Sign, Retrograde & Combust Explained',
    slides: [
      { badge: 'Transit Science', heading: 'Why Dignity Changes Results', body: 'A planet in the same house gives very different results depending on its sidereal sign strength and closeness to the Sun.', keyPoint: 'Strength modifies Gochara scores' },
      { badge: 'Exalted & Own Sign', heading: 'Supportive Expression', body: 'Exalted and own-sign placements allow clearer focus, steady momentum, and dependable results.', keyPoint: 'Example: Saturn in Aquarius (own sign)' },
      { badge: 'Debilitated & Combust', heading: 'Measured Effort Required', body: 'Debilitation or combustion suggests patience, verification, and avoiding rushed commitments.', keyPoint: 'Never panic — adjust pacing' },
      { badge: 'Retrograde Motion', heading: 'Review Over Expansion', body: 'Retrograde periods favor revisiting old work, correcting errors, and strengthening existing foundations.', keyPoint: 'Classical Parashari principle' },
    ],
    caption: 'Understand how planetary dignity shapes accurate daily sidereal horoscopes.',
    hashtags: ['#PlanetaryDignity', '#VedicAstrology', '#Dashamarg', '#Gochara'],
  },
  {
    entryKey: 'KN_MULANK_BASICS_COMMON',
    topicCategory: 'numerology',
    language: 'common',
    title: 'Mulank vs Bhagyank | मूलांक और भाग्यांक में अंतर',
    subtitle: 'Simple Calculation Guide | सरल गणना विधि',
    slides: [
      { badge: 'Numerology Basics', heading: 'Mulank ≠ Bhagyank', body: 'बहुत से लोग दोनों को एक समझते हैं, जबकि दोनों की गणना और अर्थ अलग-अलग होते हैं। Both numbers serve distinct roles.', keyPoint: 'Never mix the two formulas' },
      { badge: 'Mulank | मूलांक', heading: 'Birth Day Only (1–9)', body: 'जन्म की केवल तारीख (1–31) को एक अंक में बदलें। Example: Born on 14th → 1 + 4 = 5 (Mercury).', keyPoint: 'Drives daily nature & habits' },
      { badge: 'Bhagyank | भाग्यांक', heading: 'Full Date of Birth (1–9)', body: 'जन्मदिन + माह + वर्ष के सभी अंकों का योग। Example: 14-05-1994 → 1+4+0+5+1+9+9+4 = 33 → 6 (Venus).', keyPoint: 'Shows long-term life path' },
      { badge: 'Universal Day', heading: 'Daily Compatibility Score', body: 'आज की पूरी तारीख का एकल अंक आपके मूलांक ग्रह से मित्रता/संतुलन दर्शाता है।', keyPoint: 'Updated daily on Dashamarg' },
    ],
    caption: 'Mulank (birth day) और Bhagyank (full DOB) का सही अंतर समझें — deterministic Vedic numerology.',
    hashtags: ['#Mulank', '#Numerology', '#Dashamarg', '#Bhagyank'],
  },
  {
    entryKey: 'KN_NAKSHATRA_PADA_HI',
    topicCategory: 'nakshatra',
    language: 'hi',
    title: 'नक्षत्र चरण (पाद) का वास्तविक महत्व',
    subtitle: '13°20′ के भीतर सूक्ष्म परिवर्तन कैसे काम करता है',
    slides: [
      { badge: 'नक्षत्र विज्ञान', heading: '27 नक्षत्र × 4 चरण = 108 पाद', body: 'हर नक्षत्र चार समान चरणों में विभाजित होता है, जहाँ प्रत्येक चरण 3°20′ का होता है।', keyPoint: '108 संख्या का खगोलीय आधार' },
      { badge: 'प्रभाव', heading: 'नवांश (D9) से सीधा संबंध', body: 'नक्षत्र का प्रत्येक चरण नवांश कुंडली की एक विशेष राशि को दर्शाता है, जिससे फल और अधिक सटीक होता है।', keyPoint: 'सूक्ष्म समय और स्वभाव की पहचान' },
      { badge: 'दैनिक उपयोग', heading: 'चंद्रमा का गोचर लगभग 1 दिन', body: 'चंद्रमा एक नक्षत्र में करीब 24 घंटे रहता है और हर ~6 घंटे में अपना चरण बदलता है।', keyPoint: 'यही कारण है कि दिन का माहौल बदलता है' },
      { badge: 'निष्कर्ष', heading: 'पंचांग के साथ नक्षत्र पढ़ें', body: 'राशिफल के साथ आज का नक्षत्र और चरण देखने से निर्णय अधिक व्यावहारिक बनते हैं।', keyPoint: 'दशमार्ग पर सटीक नक्षत्र समाप्ति समय' },
    ],
    caption: '108 माला के मनकों का असली खगोलीय संबंध — जानिए 27 नक्षत्र और 4 चरण का विज्ञान।',
    hashtags: ['#Nakshatra', '#VedicWisdom', '#Dashamarg', '#Jyotish'],
  },
  {
    entryKey: 'KN_LAHIRI_AYANAMSA_EN',
    topicCategory: 'panchang',
    language: 'en',
    title: 'Why Lahiri Ayanamsa Matters in Vedic Astrology',
    subtitle: 'Sidereal vs Tropical Zodiac Explained',
    slides: [
      { badge: 'Astronomy', heading: 'Tropical vs Sidereal Zodiac', body: 'Western astrology uses the seasonal Tropical zodiac, while Vedic Jyotish uses the star-fixed Sidereal (Nirayana) zodiac.', keyPoint: 'Currently ~24.2° difference' },
      { badge: 'Precession', heading: 'Why Signs Shift Slowly', body: 'Earth’s axis wobbles at ~50.29″ per year, slowly drifting seasonal equinox points backward against fixed stars.', keyPoint: 'Called Ayanamsa in Sanskrit' },
      { badge: 'Chitrapaksha Standard', heading: 'Lahiri (Spica at 180°)', body: 'Adopted by India’s Calendar Reform Committee, Lahiri places Chitra (Spica) opposite 0° Aries at 0° Libra.', keyPoint: 'Official Indian Panchang standard' },
      { badge: 'Accuracy Check', heading: 'Always Verify Your Sign', body: 'Because of ~24° precession, your Vedic Moon sign often differs by one sign from Western sun-sign horoscopes.', keyPoint: 'Dashamarg uses strict Lahiri math' },
    ],
    caption: 'Why your Vedic Moon sign differs from Western astrology — Lahiri Chitrapaksha ayanamsa explained.',
    hashtags: ['#LahiriAyanamsa', '#SiderealAstrology', '#Dashamarg', '#VedicScience'],
  },
];
