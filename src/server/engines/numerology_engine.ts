export interface NumerologyGuidance {
  date: string;
  universalDayNumber: number;
  mulank: number;
  rulingPlanet: string;
  rulingPlanetHindi: string;
  harmonyScore: number;
  frictionScore: number;
  compatibilityLabel: 'High Harmony' | 'Balanced Synergy' | 'Constructive Friction' | 'Measured Caution';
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

export function reduceToSingleDigit(n: number): number {
  let val = Math.abs(Math.trunc(n));
  if (val === 0) return 9;
  while (val > 9) {
    val = String(val)
      .split('')
      .reduce((sum, ch) => sum + Number(ch), 0);
  }
  return val;
}

/**
 * Universal Day Number: Reduce(day + month + year) to 1-9.
 */
export function calculateUniversalDayNumber(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return reduceToSingleDigit(d + m + y);
}

/**
 * Mulank (Birth Day Root Number): Strictly reduces ONLY the day of the month (1-31) to 1-9.
 * Never conflated with Bhagyank.
 */
export function calculateMulank(dobStr: string): number {
  const [, , d] = dobStr.split('-').map(Number);
  return reduceToSingleDigit(d);
}

/**
 * Bhagyank (Life Path / Destiny Number): Reduces full DOB (day + month + year) to 1-9.
 */
export function calculateBhagyank(dobStr: string): number {
  const [y, m, d] = dobStr.split('-').map(Number);
  return reduceToSingleDigit(d + m + y);
}

// Configurable 9x9 harmony matrix (1-100) based on Vedic planetary numerology friendships
// Row = Mulank (1..9), Col = Universal Day Number (1..9)
const HARMONY_MATRIX: Record<number, number[]> = {
  1: [92, 84, 86, 62, 88, 68, 72, 48, 90],
  2: [84, 88, 76, 68, 82, 74, 85, 52, 78],
  3: [86, 78, 94, 66, 80, 62, 76, 64, 89],
  4: [60, 65, 64, 84, 78, 88, 86, 72, 58],
  5: [88, 80, 74, 78, 92, 86, 75, 70, 76],
  6: [66, 76, 62, 86, 88, 94, 78, 84, 72],
  7: [74, 86, 76, 84, 74, 78, 90, 62, 70],
  8: [46, 52, 64, 76, 72, 86, 64, 88, 56],
  9: [90, 78, 88, 58, 76, 70, 72, 56, 94],
};

const NUMBER_PROFILES: Record<
  number,
  {
    planet: string;
    planetHi: string;
    colorEn: string;
    colorHi: string;
    focusEn: string;
    focusHi: string;
    careerEn: string;
    careerHi: string;
    financeEn: string;
    financeHi: string;
    relEn: string;
    relHi: string;
    wellEn: string;
    wellHi: string;
    actEn: string;
    actHi: string;
    cautionEn: string;
    cautionHi: string;
  }
> = {
  1: {
    planet: 'Sun',
    planetHi: 'सूर्य',
    colorEn: 'Saffron Gold',
    colorHi: 'केसरिया स्वर्ण',
    focusEn: 'Decisive initiative and visible leadership',
    focusHi: 'स्पष्ट नेतृत्व और आत्मविश्वास के साथ पहल',
    careerEn: 'Step forward with structured proposals; clarity earns authority.',
    careerHi: 'कार्यक्षेत्र में अपनी योजना स्पष्ट रूप से रखें, नेतृत्व के अवसर बनेंगे।',
    financeEn: 'Favor long-term value creation over impulsive status spending.',
    financeHi: 'दीर्घकालिक निवेश पर ध्यान दें और दिखावे के खर्च से बचें।',
    relEn: 'Balance firmness with patient listening in close bonds.',
    relHi: 'परिवार और साथी के प्रति विनम्रता व धैर्य बनाए रखें।',
    wellEn: 'Morning sunlight and hydration support steady vitality.',
    wellHi: 'प्रातःकाल सूर्य प्रकाश और पर्याप्त जल सेवन से ऊर्जा संतुलित रहेगी।',
    actEn: 'Finalize one pending priority before midday.',
    actHi: 'दोपहर से पहले एक महत्वपूर्ण अधूरा कार्य पूर्ण करें।',
    cautionEn: 'Avoid rigid ego clashes during negotiations.',
    cautionHi: 'बातचीत में अहंकार या जिद से बचें।',
  },
  2: {
    planet: 'Moon',
    planetHi: 'चंद्र',
    colorEn: 'Pearl Ivory',
    colorHi: 'मोती श्वेत',
    focusEn: 'Diplomatic collaboration and emotional steadiness',
    focusHi: 'सौम्य संवाद और भावनात्मक संतुलन',
    careerEn: 'Cooperative partnerships and client care bring quiet progress.',
    careerHi: 'सहयोगियों के साथ मिलकर काम करने से कार्य सुगम होंगे।',
    financeEn: 'Review recurring expenses before committing to new agreements.',
    financeHi: 'नए आर्थिक समझौतों से पहले नियमित खर्चों की समीक्षा करें।',
    relEn: 'Warm empathy strengthens trust across family conversations.',
    relHi: 'स्नेहपूर्ण संवाद से रिश्तों में विश्वास और मधुरता बढ़ेगी।',
    wellEn: 'Prioritize restful sleep and calm breathing breaks.',
    wellHi: 'पर्याप्त नींद लें और मन को शांत रखने के लिए प्राणायाम करें।',
    actEn: 'Reconnect with a trusted mentor or family elder.',
    actHi: 'किसी विश्वसनीय मित्र या परिवार के वरिष्ठ सदस्य से संवाद करें।',
    cautionEn: 'Do not over-absorb others’ anxiety or hesitate too long.',
    cautionHi: 'अति-संवेदनशीलता और निर्णय में अनावश्यक देरी से बचें।',
  },
  3: {
    planet: 'Jupiter',
    planetHi: 'गुरु',
    colorEn: 'Turmeric Gold',
    colorHi: 'हल्दी पीला',
    focusEn: 'Structured learning, teaching, and ethical expansion',
    focusHi: 'ज्ञान, मार्गदर्शन और सार्थक विस्तार',
    careerEn: 'Advisory, education, and strategic planning yield strong clarity.',
    careerHi: 'शिक्षा, परामर्श और योजना निर्माण से जुड़े कार्यों में उत्तम प्रगति होगी।',
    financeEn: 'Prudent budgeting and knowledge investments pay steady dividends.',
    financeHi: 'समझदारीपूर्ण बजट और कौशल विकास में निवेश लाभकारी रहेगा।',
    relEn: 'Share optimistic guidance without lecturing loved ones.',
    relHi: 'परिवार में सकारात्मक दृष्टिकोण साझा करें, उपदेश देने से बचें।',
    wellEn: 'Support digestion with light, timely meals.',
    wellHi: 'हल्का और समय पर भोजन पाचन व ऊर्जा के लिए उत्तम रहेगा।',
    actEn: 'Document an educational idea or long-term roadmap.',
    actHi: 'अपनी किसी नई योजना या अध्ययन सामग्री को व्यवस्थित लिखें।',
    cautionEn: 'Avoid overpromising timelines you cannot personally verify.',
    cautionHi: 'बिना आकलन के बड़े वादे करने से बचें।',
  },
  4: {
    planet: 'Rahu',
    planetHi: 'राहु',
    colorEn: 'Midnight Slate',
    colorHi: 'गहरा स्लेट',
    focusEn: 'Methodical systems, audits, and unconventional problem-solving',
    focusHi: 'व्यवस्थित कार्यप्रणाली और तकनीकी समाधान',
    careerEn: 'Detailed process verification prevents costly technical surprises.',
    careerHi: 'तकनीकी व कागजी जांच पर विशेष ध्यान देने से बड़ी त्रुटियां टलेंगी।',
    financeEn: 'Inspect fine print carefully; avoid speculative shortcuts.',
    financeHi: 'किसी भी वित्तीय कागजात को ध्यान से पढ़ें, शॉर्टकट से बचें।',
    relEn: 'Clear expectations keep misunderstandings from compounding.',
    relHi: 'स्पष्ट और सीधी बात रखने से गलतफहमियां दूर रहेंगी।',
    wellEn: 'Take screen breaks to ground focus and reduce restlessness.',
    wellHi: 'स्क्रीन से नियमित विराम लें और खुली हवा में थोड़ा टहलें।',
    actEn: 'Organize digital records, schedules, or workspace tools.',
    actHi: 'अपने कार्यस्थल या महत्वपूर्ण दस्तावेजों को व्यवस्थित करें।',
    cautionEn: 'Resist sudden contrarian impulses without factual backing.',
    cautionHi: 'बिना प्रमाण के जल्दबाजी में निर्णय न लें।',
  },
  5: {
    planet: 'Mercury',
    planetHi: 'बुध',
    colorEn: 'Emerald Green',
    colorHi: 'पन्ना हरा',
    focusEn: 'Agile communication, commerce, and adaptable thinking',
    focusHi: 'त्वरित संवाद, व्यापार और व्यावहारिक बुद्धि',
    careerEn: 'Meetings, writing, and commercial outreach move briskly today.',
    careerHi: 'व्यापारिक बातचीत, लेखन और नेटवर्किंग के लिए दिन अनुकूल है।',
    financeEn: 'Track cashflow closely amidst active short-term transactions.',
    financeHi: 'नियमित लेन-देन के बीच नकदी प्रवाह का सही हिसाब रखें।',
    relEn: 'Lighthearted conversation refreshes busy domestic routines.',
    relHi: 'हल्के-फुल्के और प्रसन्न संवाद से घर का वातावरण सुखद रहेगा।',
    wellEn: 'Balance mental pace with steady hydration and stretching.',
    wellHi: 'मानसिक व्यस्तता के बीच जल सेवन और हल्का व्यायाम आवश्यक है।',
    actEn: 'Send concise follow-ups on active professional threads.',
    actHi: 'लंबित व्यावसायिक संदेशों का संक्षिप्त और स्पष्ट उत्तर दें।',
    cautionEn: 'Do not scatter attention across too many parallel tasks.',
    cautionHi: 'एक साथ बहुत से कार्यों में ऊर्जा बिखेरने से बचें।',
  },
  6: {
    planet: 'Venus',
    planetHi: 'शुक्र',
    colorEn: 'Ivory Rose',
    colorHi: 'गुलाबी श्वेत',
    focusEn: 'Aesthetic refinement, harmony, and domestic stewardship',
    focusHi: 'सौंदर्य बोध, सामंजस्य और पारिवारिक सुख',
    careerEn: 'Design, hospitality, and client diplomacy stand out favorably.',
    careerHi: 'रचनात्मक कार्य, कला और ग्राहक संबंधों में विशेष निखार आएगा।',
    financeEn: 'Allocate wisely for quality essentials rather than impulse luxury.',
    financeHi: 'सुख-सुविधाओं पर खर्च करते समय बजट की सीमा का ध्यान रखें।',
    relEn: 'Thoughtful gestures deepen mutual appreciation and warmth.',
    relHi: 'छोटी-छोटी संवेदनशील पहल से रिश्तों में प्रेम और सम्मान बढ़ेगा।',
    wellEn: 'Gentle movement and balanced nutrition sustain composure.',
    wellHi: 'संतुलित आहार और शांत संगीत मन को तरोताजा रखेंगे।',
    actEn: 'Polish the presentation of an important creative deliverable.',
    actHi: 'अपने किसी रचनात्मक प्रोजेक्ट की प्रस्तुति को अंतिम रूप दें।',
    cautionEn: 'Avoid people-pleasing at the cost of your core schedule.',
    cautionHi: 'दूसरों को खुश करने के प्रयास में अपनी प्राथमिकताएं न भूलें।',
  },
  7: {
    planet: 'Ketu',
    planetHi: 'केतु',
    colorEn: 'Soft Ochre',
    colorHi: 'सौम्य गेरुआ',
    focusEn: 'Quiet research, introspection, and analytical depth',
    focusHi: 'गहन शोध, चिंतन और आंतरिक स्पष्टता',
    careerEn: 'Deep solo work, auditing, and strategy review outperform noisy meetings.',
    careerHi: 'एकांत में किया गया शोध और विश्लेषण आज श्रेष्ठ परिणाम देगा।',
    financeEn: 'Maintain conservative reserves and review past commitments.',
    financeHi: 'वित्तीय मामलों में सतर्कता रखें और बचत को प्राथमिकता दें।',
    relEn: 'Communicate your need for brief quiet time kindly and clearly.',
    relHi: 'यदि एकांत आवश्यक हो तो अपनों को प्रेमपूर्वक बताएं।',
    wellEn: 'Meditation or an evening walk restores mental clarity.',
    wellHi: 'ध्यान और संध्याकालीन टहलना मानसिक शांति प्रदान करेगा।',
    actEn: 'Verify data accuracy on a complex report before publishing.',
    actHi: 'किसी जटिल कार्य या रिपोर्ट के आंकड़ों की गहन जांच करें।',
    cautionEn: 'Guard against detached withdrawal when clarity is needed.',
    cautionHi: 'अनावश्यक संदेह या संवादहीनता से बचें।',
  },
  8: {
    planet: 'Saturn',
    planetHi: 'शनि',
    colorEn: 'Deep Royal Navy',
    colorHi: 'राजसी नीला',
    focusEn: 'Disciplined execution, endurance, and fair accountability',
    focusHi: 'अनुशासन, परिश्रम और दीर्घकालिक स्थिरता',
    careerEn: 'Steady persistence resolves administrative bottlenecks step by step.',
    careerHi: 'निरंतर परिश्रम और धैर्य से कठिन व्यावसायिक बाधाएं दूर होंगी।',
    financeEn: 'Ideal for debt tracking, compliance checks, and asset protection.',
    financeHi: 'बकाया हिसाब, कर और संपत्ति की सुरक्षा की समीक्षा के लिए उत्तम दिन।',
    relEn: 'Express care through reliable actions, not just brief words.',
    relHi: 'जिम्मेदारियों का निर्वहन करके अपनों का भरोसा मजबूत करें।',
    wellEn: 'Mind posture, joint mobility, and regular meal timing.',
    wellHi: 'शारीरिक मुद्रा, जोड़ों की देखभाल और नियमित दिनचर्या पर ध्यान दें।',
    actEn: 'Complete one demanding administrative or structural task.',
    actHi: 'किसी कठिन या लंबे समय से लंबित प्रशासनिक कार्य को पूरा करें।',
    cautionEn: 'Avoid harshness in tone when correcting delays.',
    cautionHi: 'कठोर शब्दों के प्रयोग और अनावश्यक तनाव से बचें।',
  },
  9: {
    planet: 'Mars',
    planetHi: 'मंगल',
    colorEn: 'Royal Crimson',
    colorHi: 'सिंदूरी लाल',
    focusEn: 'Courageous completion, service, and purposeful momentum',
    focusHi: 'साहसपूर्ण समापन, सेवा भावना और स्पष्ट ऊर्जा',
    careerEn: 'Wrap up lingering action items cleanly and back your team.',
    careerHi: 'अधूरे कार्यों को पूर्ण करने और टीम को प्रेरित करने का उत्तम समय है।',
    financeEn: 'Settle small dues promptly; avoid high-risk emotional bets.',
    financeHi: 'छोटे बकाया चुकाएं और आवेश में आकर बड़ा जोखिम न लें।',
    relEn: 'Channel protective energy into constructive support.',
    relHi: 'अपनी ऊर्जा को परिवार की सुरक्षा और सहयोग में लगाएं।',
    wellEn: 'Brisk physical exercise channels excess heat constructively.',
    wellHi: 'नियमित व्यायाम और योग अतिरिक्त ऊर्जा को सकारात्मक दिशा देंगे।',
    actEn: 'Close out a long-running cycle and prepare tomorrow’s slate.',
    actHi: 'पुराने लंबित अध्याय को समाप्त कर नए लक्ष्य की तैयारी करें।',
    cautionEn: 'Pause before reacting to sudden provocation.',
    cautionHi: 'तात्कालिक क्रोध या जल्दबाजी में प्रतिक्रिया न दें।',
  },
};

const MULANK_COLOR_PALETTES: Record<number, { en: string[]; hi: string[] }> = {
  1: { en: ['Saffron Gold', 'Warm Amber', 'Sunlit Copper'], hi: ['केसरिया स्वर्ण', 'गर्म अंबर', 'सुनहरा ताम्र'] },
  2: { en: ['Pearl Ivory', 'Moonlit Silver', 'Cream White'], hi: ['मोती श्वेत', 'चाँदनी रजत', 'मलाई सफेद'] },
  3: { en: ['Turmeric Gold', 'Saffron Yellow', 'Warm Ochre'], hi: ['हल्दी पीला', 'केसरिया पीत', 'सौम्य गेरुआ'] },
  4: { en: ['Midnight Slate', 'Smoky Blue', 'Charcoal Teal'], hi: ['गहरा स्लेट', 'धूसर नीला', 'चारकोल नील'] },
  5: { en: ['Emerald Green', 'Sage Leaf', 'Mint Jade'], hi: ['पन्ना हरा', 'तुलसी हरा', 'पुदीना हरित'] },
  6: { en: ['Ivory Rose', 'Silky White', 'Blush Pearl'], hi: ['गुलाबी श्वेत', 'रेशमी सफेद', 'कोमल मोती'] },
  7: { en: ['Soft Ochre', 'Dusty Saffron', 'Warm Sand'], hi: ['सौम्य गेरुआ', 'मद्धिम केसरिया', 'रेत पीत'] },
  8: { en: ['Deep Royal Navy', 'Indigo Slate', 'Iron Blue'], hi: ['राजसी नीला', 'गहरा जामुनी नील', 'लौह नीला'] },
  9: { en: ['Royal Crimson', 'Vermilion Red', 'Terracotta'], hi: ['सिंदूरी लाल', 'गहरा लाल', 'टेराकोटा लाल'] },
};

const UDN_THEMES: Record<
  number,
  {
    planet: string;
    planetHi: string;
    energyEn: string;
    energyHi: string;
    careerLensEn: string;
    careerLensHi: string;
    financeLensEn: string;
    financeLensHi: string;
    relLensEn: string;
    relLensHi: string;
    wellLensEn: string;
    wellLensHi: string;
    activityEn: string;
    activityHi: string;
    cautionEn: string;
    cautionHi: string;
  }
> = {
  1: {
    planet: 'Sun',
    planetHi: 'सूर्य',
    energyEn: 'initiative and visibility',
    energyHi: 'नई पहल और स्पष्ट नेतृत्व',
    careerLensEn: 'Day 1 favors initiating decisions and owning accountability clearly.',
    careerLensHi: 'अंक 1 के दिन स्वयं पहल करना और स्पष्ट नेतृत्व लेना लाभकारी है।',
    financeLensEn: 'Prioritize core earning assets over scattered small purchases.',
    financeLensHi: 'छोटे बिखरे खर्चों की बजाय मुख्य आय और दीर्घकालिक संपत्ति पर ध्यान दें।',
    relLensEn: 'Lead discussions with confidence while leaving space for others to speak.',
    relLensHi: 'संवाद में आत्मविश्वास रखें, पर दूसरों की बात भी ध्यान से सुनें।',
    wellLensEn: 'Anchor your energy with sunlight exposure and upright posture.',
    wellLensHi: 'प्रातःकाल की धूप और सीधी शारीरिक मुद्रा ऊर्जा को स्थिर रखेगी।',
    activityEn: 'Kick off one high-priority goal with a written timeline.',
    activityHi: 'एक प्रमुख लक्ष्य की लिखित समय-सीमा तय कर शुरुआत करें।',
    cautionEn: 'Watch for impatience when others move slower than expected.',
    cautionHi: 'दूसरों की धीमी गति पर अधीर होने से बचें।',
  },
  2: {
    planet: 'Moon',
    planetHi: 'चंद्र',
    energyEn: 'cooperation and emotional steadiness',
    energyHi: 'सहयोग और भावनात्मक संतुलन',
    careerLensEn: 'Day 2 rewards patient negotiation, review, and team alignment.',
    careerLensHi: 'अंक 2 के दिन धैर्यपूर्ण संवाद, समीक्षा और टीम तालमेल से लाभ मिलेगा।',
    financeLensEn: 'Double-check payment terms and protect liquid reserves.',
    financeLensHi: 'भुगतान की शर्तें दोबारा जांचें और नकद बचत सुरक्षित रखें।',
    relLensEn: 'Active listening softens lingering misunderstandings today.',
    relLensHi: 'आज ध्यानपूर्वक सुनने से पुरानी गलतफहमियां दूर होंगी।',
    wellLensEn: 'Hydrate well and favor calm evening wind-down routines.',
    wellLensHi: 'पर्याप्त जल पिएं और संध्या समय शांत दिनचर्या अपनाएं।',
    activityEn: 'Align expectations with a key partner or colleague.',
    activityHi: 'किसी महत्वपूर्ण सहयोगी या साथी से आपसी अपेक्षाएं स्पष्ट करें।',
    cautionEn: 'Avoid overthinking small tonal shifts in messages.',
    cautionHi: 'संदेशों के छोटे बदलावों को लेकर अनावश्यक चिंता न करें।',
  },
  3: {
    planet: 'Jupiter',
    planetHi: 'गुरु',
    energyEn: 'learning, wisdom, and constructive growth',
    energyHi: 'सीख, विवेक और सकारात्मक विस्तार',
    careerLensEn: 'Day 3 supports teaching, strategy docs, and sharing clear ideas.',
    careerLensHi: 'अंक 3 के दिन मार्गदर्शन, योजना लेखन और विचार साझा करने में सफलता मिलेगी।',
    financeLensEn: 'Evaluate investments through fundamentals and advisor input.',
    financeLensHi: 'निवेश का निर्णय ठोस आधार और अनुभवी सलाह से ही लें।',
    relLensEn: 'Warm humor and thoughtful encouragement uplift family ties.',
    relLensHi: 'सकारात्मक संवाद और प्रोत्साहन से पारिवारिक माहौल प्रफुल्लित रहेगा।',
    wellLensEn: 'Favor freshly cooked, balanced meals at consistent hours.',
    wellLensHi: 'समय पर ताजा और संतुलित भोजन ऊर्जा व पाचन के लिए उत्तम है।',
    activityEn: 'Study a skill gap or draft a clear quarterly roadmap.',
    activityHi: 'किसी नए कौशल का अभ्यास करें या आगामी तिमाही की रूपरेखा लिखें।',
    cautionEn: 'Do not commit resources on optimism alone without checking numbers.',
    cautionHi: 'बिना आंकड़े जांचे केवल उत्साह में वादा न करें।',
  },
  4: {
    planet: 'Rahu',
    planetHi: 'राहु',
    energyEn: 'systems, structure, and careful verification',
    energyHi: 'व्यवस्थित प्रणाली और सूक्ष्म जांच',
    careerLensEn: 'Day 4 rewards audits, checklists, and fixing root-cause bottlenecks.',
    careerLensHi: 'अंक 4 के दिन तकनीकी जांच, चेकलिस्ट और मूल समस्याओं का समाधान कारगर रहेगा।',
    financeLensEn: 'Audit subscriptions, bills, and compliance deadlines thoroughly.',
    financeLensHi: 'बिलों, सब्सक्रिप्शन और जरूरी देय तिथियों का सूक्ष्म ऑडिट करें।',
    relLensEn: 'State practical plans clearly so nobody feels left guessing.',
    relLensHi: 'व्यावहारिक योजनाएं स्पष्ट रूप से बताएं ताकि भ्रम न रहे।',
    wellLensEn: 'Step away from screens regularly and ground yourself with movement.',
    wellLensHi: 'स्क्रीन से नियमित अंतराल पर विराम लें और हल्का टहलें।',
    activityEn: 'Clean up one messy workflow, folder, or financial ledger.',
    activityHi: 'किसी एक अव्यवस्थित कार्यप्रणाली, फाइल या खाते को व्यवस्थित करें।',
    cautionEn: 'Avoid sudden shortcuts or unverified technical workarounds.',
    cautionHi: 'शॉर्टकट या बिना जांचे उपायों से दूरी बनाए रखें।',
  },
  5: {
    planet: 'Mercury',
    planetHi: 'बुध',
    energyEn: 'agility, communication, and trade',
    energyHi: 'तेज संवाद, व्यापार और अनुकूलनशीलता',
    careerLensEn: 'Day 5 accelerates outreach, deals, writing, and quick problem-solving.',
    careerLensHi: 'अंक 5 के दिन संपर्क, व्यावसायिक चर्चा, लेखन और त्वरित निर्णय तेज रहेंगे।',
    financeLensEn: 'Monitor variable spending closely amidst fast-moving choices.',
    financeLensHi: 'तेज लेन-देन के बीच अस्थिर खर्चों पर कड़ी नजर रखें।',
    relLensEn: 'Refresh routine bonds with honest curiosity and brief catch-ups.',
    relLensHi: 'सहज और सच्ची बातचीत से दैनिक संबंधों में नई ताजगी आएगी।',
    wellLensEn: 'Pace your mental load with short breath breaks between tasks.',
    wellLensHi: 'दो कार्यों के बीच थोड़ा विराम लेकर गहरी सांस लें।',
    activityEn: 'Close three quick follow-ups or pitch a crisp update.',
    activityHi: 'तीन लंबित फॉलो-अप पूरे करें या संक्षिप्त प्रस्ताव साझा करें।',
    cautionEn: 'Prevent scattered focus by limiting concurrent commitments.',
    cautionHi: 'एक साथ बहुत से काम हाथ में लेकर ध्यान न भटकाएं।',
  },
  6: {
    planet: 'Venus',
    planetHi: 'शुक्र',
    energyEn: 'harmony, quality, and stewardship',
    energyHi: 'सामंजस्य, गुणवत्ता और पारिवारिक जिम्मेदारी',
    careerLensEn: 'Day 6 shines for client service, design polish, and resolving friction.',
    careerLensHi: 'अंक 6 के दिन ग्राहक सेवा, रचनात्मक सुधार और विवाद सुलझाने में लाभ मिलेगा।',
    financeLensEn: 'Spend deliberately on durability and comfort within budget.',
    financeLensHi: 'बजट में रहकर गुणवत्ता और दीर्घकालिक उपयोग की वस्तुओं पर ही खर्च करें।',
    relLensEn: 'Small acts of dependability matter more than grand gestures today.',
    relLensHi: 'आज बड़े वादों की बजाय विश्वसनीय सहयोग से प्रेम बढ़ेगा।',
    wellLensEn: 'Restore balance with gentle stretching and pleasant surroundings.',
    wellLensHi: 'हल्की स्ट्रेचिंग और शांत वातावरण मन व शरीर को संतुलित करेगा।',
    activityEn: 'Refine the quality of a deliverable or tend to home priorities.',
    activityHi: 'किसी महत्वपूर्ण कार्य की गुणवत्ता निखारें या घर के जरूरी काम निपटाएं।',
    cautionEn: 'Do not overextend yourself simply to avoid saying no politely.',
    cautionHi: 'केवल मना न करने के डर से अनावश्यक बोझ न उठाएं।',
  },
  7: {
    planet: 'Ketu',
    planetHi: 'केतु',
    energyEn: 'reflection, research, and precision',
    energyHi: 'चिंतन, शोध और सूक्ष्म स्पष्टता',
    careerLensEn: 'Day 7 favors deep analytical work, fact-checking, and quiet planning.',
    careerLensHi: 'अंक 7 के दिन गहन विश्लेषण, तथ्य-जांच और शांत योजना निर्माण श्रेष्ठ रहेगा।',
    financeLensEn: 'Pause speculative bets; verify assumptions behind every quote.',
    financeLensHi: 'जोखिमभरे दावों से रुकें और हर प्रस्ताव की शर्तें जांचें।',
    relLensEn: 'Offer thoughtful presence rather than rushing into quick advice.',
    relLensHi: 'तुरंत सलाह देने के बजाय संवेदनशीलता से साथ निभाएं।',
    wellLensEn: 'Quiet meditation or time outdoors resets overstimulated nerves.',
    wellLensHi: 'ध्यान या प्रकृति के बीच समय बिताने से मानसिक थकान दूर होगी।',
    activityEn: 'Review your assumptions and document what evidence actually shows.',
    activityHi: 'अपनी मान्यताओं की समीक्षा करें और तथ्यों के आधार पर निर्णय लिखें।',
    cautionEn: 'Avoid isolating yourself when a quick clarifying question suffices.',
    cautionHi: 'जहां एक स्पष्ट सवाल से काम बन सकता हो, वहां चुप रहकर दूरी न बनाएं।',
  },
  8: {
    planet: 'Saturn',
    planetHi: 'शनि',
    energyEn: 'accountability, endurance, and tangible results',
    energyHi: 'जिम्मेदारी, धैर्य और ठोस परिणाम',
    careerLensEn: 'Day 8 emphasizes execution discipline, deadlines, and fair standards.',
    careerLensHi: 'अंक 8 के दिन अनुशासन, समयबद्धता और ठोस परिणामों पर जोर दें।',
    financeLensEn: 'Review debts, taxes, contracts, and long-horizon savings ratios.',
    financeLensHi: 'कर्ज, कर, अनुबंध और दीर्घकालिक बचत अनुपात की समीक्षा करें।',
    relLensEn: 'Keep promises faithfully; respect boundaries without stiffness.',
    relLensHi: 'दिए गए वचन निभाएं और मर्यादाओं का सहज सम्मान करें।',
    wellLensEn: 'Support joints, lower back, and sleep consistency today.',
    wellLensHi: 'जोड़ों, कमर और नियमित नींद के समय का विशेष ध्यान रखें।',
    activityEn: 'Tackle the toughest overdue administrative or structural task.',
    activityHi: 'सबसे कठिन लंबित प्रशासनिक या व्यवस्थित कार्य को आज निपटाएं।',
    cautionEn: 'Guard against rigid criticism when feedback needs diplomacy.',
    cautionHi: 'समीक्षा करते समय कठोर भाषा से बचें और संयम रखें।',
  },
  9: {
    planet: 'Mars',
    planetHi: 'मंगल',
    energyEn: 'completion, service, and decisive closure',
    energyHi: 'समापन, सेवा और साहसिक पूर्णता',
    careerLensEn: 'Day 9 favors closing open loops and clearing space for the next cycle.',
    careerLensHi: 'अंक 9 के दिन अधूरे कार्यों को समाप्त कर अगले चक्र की राह साफ करें।',
    financeLensEn: 'Settle minor dues and declutter unproductive commitments.',
    financeLensHi: 'छोटे बकाया चुकाएं और अनुपयोगी खर्चों को बंद करें।',
    relLensEn: 'Forgive minor frictions and support someone who needs a hand.',
    relLensHi: 'छोटी बातों को क्षमा करें और जरूरत पड़ने पर किसी की मदद करें।',
    wellLensEn: 'Channel restlessness through brisk walking or structured exercise.',
    wellLensHi: 'तेज चाल या नियमित व्यायाम से अतिरिक्त ऊर्जा को सही दिशा दें।',
    activityEn: 'Complete one lingering task and formally archive finished work.',
    activityHi: 'किसी पुराने लंबित कार्य को पूर्ण करें और पूर्ण फाइलों को व्यवस्थित करें।',
    cautionEn: 'Pause ten seconds before replying during heated exchanges.',
    cautionHi: 'गरमागरम चर्चा में तुरंत प्रतिक्रिया देने से पहले थोड़ा रुकें।',
  },
};

const COMPATIBILITY_FRAMES: Record<
  NumerologyGuidance['compatibilityLabel'],
  {
    prefixEn: string;
    prefixHi: string;
    cautionPrefixEn: string;
    cautionPrefixHi: string;
  }
> = {
  'High Harmony': {
    prefixEn: 'Strong alignment — lean in:',
    prefixHi: 'उत्तम तालमेल — आगे बढ़ें:',
    cautionPrefixEn: 'Stay grounded:',
    cautionPrefixHi: 'संतुलन बनाए रखें:',
  },
  'Balanced Synergy': {
    prefixEn: 'Steady alignment — pace smartly:',
    prefixHi: 'संतुलित सहयोग — समझदारी से बढ़ें:',
    cautionPrefixEn: 'Minor blind spot:',
    cautionPrefixHi: 'थोड़ी सावधानी:',
  },
  'Constructive Friction': {
    prefixEn: 'Mixed energy — stay deliberate:',
    prefixHi: 'मिश्रित ऊर्जा — संयम से कार्य करें:',
    cautionPrefixEn: 'Key friction point:',
    cautionPrefixHi: 'मुख्य अवरोध:',
  },
  'Measured Caution': {
    prefixEn: 'Low planetary synergy — simplify:',
    prefixHi: 'कम ग्रह-तालमेल — दिन सरल रखें:',
    cautionPrefixEn: 'Primary caution:',
    cautionPrefixHi: 'विशेष सावधानी:',
  },
};

function dateSeed(dateStr: string, salt: number): number {
  let h = salt >>> 0;
  for (let i = 0; i < dateStr.length; i++) {
    h = (Math.imul(31, h) + dateStr.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function generateDailyNumerologyAll(dateStr: string): {
  date: string;
  universalDayNumber: number;
  disclaimer: string;
  numbers: NumerologyGuidance[];
} {
  const universalDay = calculateUniversalDayNumber(dateStr);
  const udnTheme = UDN_THEMES[universalDay];

  const numbers: NumerologyGuidance[] = [];
  for (let mulank = 1; mulank <= 9; mulank++) {
    const harmonyScore = HARMONY_MATRIX[mulank][universalDay - 1];
    const frictionScore = 100 - harmonyScore;
    const compatibilityLabel: NumerologyGuidance['compatibilityLabel'] =
      harmonyScore >= 85
        ? 'High Harmony'
        : harmonyScore >= 72
          ? 'Balanced Synergy'
          : harmonyScore >= 58
            ? 'Constructive Friction'
            : 'Measured Caution';

    const profile = NUMBER_PROFILES[mulank];
    const frame = COMPATIBILITY_FRAMES[compatibilityLabel];
    const palette = MULANK_COLOR_PALETTES[mulank];
    const colorIdx = (dateSeed(dateStr, mulank * 17 + universalDay * 31)) % palette.en.length;
    const luckyNumber = reduceToSingleDigit(mulank + universalDay);

    const mixEn = colorIdx % 2 === 0 ? `${profile.focusEn.toLowerCase()} guided by ${udnTheme.energyEn}` : `${udnTheme.energyEn} grounded in ${profile.focusEn.toLowerCase()}`;
    const mixHi = colorIdx % 2 === 0 ? `${profile.focusHi} और ${udnTheme.energyHi}` : `${udnTheme.energyHi} के साथ ${profile.focusHi}`;

    const useAltOrder = ((mulank + universalDay + dateSeed(dateStr, mulank)) % 2) === 1;

    numbers.push({
      date: dateStr,
      universalDayNumber: universalDay,
      mulank,
      rulingPlanet: profile.planet,
      rulingPlanetHindi: profile.planetHi,
      harmonyScore,
      frictionScore,
      compatibilityLabel,
      explanation: `Mulank ${mulank} (${profile.planet}) meets Universal Day ${universalDay} (${udnTheme.planet}) on ${dateStr} for a ${harmonyScore}/100 (${compatibilityLabel}) rating under Dashamarg's Vedic planetary numerology matrix.`,
      luckyNumber,
      luckyColorEn: palette.en[colorIdx],
      luckyColorHi: palette.hi[colorIdx],
      dailyFocusEn: `${frame.prefixEn} ${mixEn}.`,
      dailyFocusHi: `${frame.prefixHi} ${mixHi}.`,
      careerGuidanceEn: useAltOrder
        ? `${udnTheme.careerLensEn} ${profile.careerEn}`
        : `${profile.careerEn} ${udnTheme.careerLensEn}`,
      careerGuidanceHi: useAltOrder
        ? `${udnTheme.careerLensHi} ${profile.careerHi}`
        : `${profile.careerHi} ${udnTheme.careerLensHi}`,
      financeGuidanceEn:
        compatibilityLabel === 'Measured Caution' || compatibilityLabel === 'Constructive Friction'
          ? `Hold off on risky bets today (${harmonyScore}/100). ${udnTheme.financeLensEn}`
          : `${profile.financeEn} ${udnTheme.financeLensEn}`,
      financeGuidanceHi:
        compatibilityLabel === 'Measured Caution' || compatibilityLabel === 'Constructive Friction'
          ? `आज जोखिमभरे निवेश टालें (${harmonyScore}/100)। ${udnTheme.financeLensHi}`
          : `${profile.financeHi} ${udnTheme.financeLensHi}`,
      relationshipGuidanceEn: useAltOrder
        ? `${udnTheme.relLensEn} ${profile.relEn}`
        : `${profile.relEn} ${udnTheme.relLensEn}`,
      relationshipGuidanceHi: useAltOrder
        ? `${udnTheme.relLensHi} ${profile.relHi}`
        : `${profile.relHi} ${udnTheme.relLensHi}`,
      wellnessGuidanceEn: useAltOrder
        ? `${udnTheme.wellLensEn} ${profile.wellEn}`
        : `${profile.wellEn} ${udnTheme.wellLensEn}`,
      wellnessGuidanceHi: useAltOrder
        ? `${udnTheme.wellLensHi} ${profile.wellHi}`
        : `${profile.wellHi} ${udnTheme.wellLensHi}`,
      suggestedActivityEn:
        colorIdx === 0 ? `${profile.actEn} Also: ${udnTheme.activityEn}` : `${udnTheme.activityEn} Then: ${profile.actEn}`,
      suggestedActivityHi:
        colorIdx === 0 ? `${profile.actHi} साथ ही: ${udnTheme.activityHi}` : `${udnTheme.activityHi} फिर: ${profile.actHi}`,
      cautionEn: `${frame.cautionPrefixEn} ${udnTheme.cautionEn} ${profile.cautionEn}`,
      cautionHi: `${frame.cautionPrefixHi} ${udnTheme.cautionHi} ${profile.cautionHi}`,
    });
  }

  return {
    date: dateStr,
    universalDayNumber: universalDay,
    disclaimer:
      'Numerology Mulank (1–9, derived from birth day of month) and Universal Day Number are computed deterministically via Vedic planetary compatibility rules. Mulank and Bhagyank (full DOB reduction) are kept distinct.',
    numbers,
  };
}

