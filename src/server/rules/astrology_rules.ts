export type DignityLevel =
  | 'exalted'
  | 'own_sign'
  | 'friendly'
  | 'neutral'
  | 'enemy'
  | 'debilitated';

export interface ScoringWeightsConfig {
  version: string;
  career: {
    jupiter: number;
    saturn: number;
    tenth_house: number;
    sun_mercury: number;
    moon: number;
    other_factors: number;
  };
  finance: {
    jupiter: number;
    venus: number;
    second_eleventh_house: number;
    mercury: number;
    moon: number;
    other_factors: number;
  };
  love: {
    venus: number;
    moon: number;
    fifth_seventh_house: number;
    jupiter: number;
    mars_saturn_check: number;
  };
  health: {
    sun: number;
    moon: number;
    first_sixth_house: number;
    mars: number;
    saturn_rahu_check: number;
  };
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeightsConfig = {
  version: 'dashamarg-weights-v1.0',
  career: {
    jupiter: 20,
    saturn: 20,
    tenth_house: 25,
    sun_mercury: 15,
    moon: 10,
    other_factors: 10,
  },
  finance: {
    jupiter: 25,
    venus: 20,
    second_eleventh_house: 25,
    mercury: 15,
    moon: 10,
    other_factors: 5,
  },
  love: {
    venus: 30,
    moon: 20,
    fifth_seventh_house: 25,
    jupiter: 15,
    mars_saturn_check: 10,
  },
  health: {
    sun: 25,
    moon: 25,
    first_sixth_house: 25,
    mars: 15,
    saturn_rahu_check: 10,
  },
};

export const PLANETARY_DIGNITY_RULES: Record<
  string,
  {
    exaltedSign: number | null;
    debilitatedSign: number | null;
    ownSigns: number[];
    friends: string[];
    enemies: string[];
    combustionOrbDeg: number | null;
    naturalNature: 'benefic' | 'malefic' | 'conditional';
    specialAspects: number[]; // Houses aspected from occupied house (all planets aspect 7)
  }
> = {
  Sun: {
    exaltedSign: 0, // Mesh
    debilitatedSign: 6, // Tula
    ownSigns: [4], // Singh
    friends: ['Moon', 'Mars', 'Jupiter'],
    enemies: ['Venus', 'Saturn'],
    combustionOrbDeg: null,
    naturalNature: 'malefic',
    specialAspects: [7],
  },
  Moon: {
    exaltedSign: 1, // Vrishabh
    debilitatedSign: 7, // Vrishchik
    ownSigns: [3], // Kark
    friends: ['Sun', 'Mercury'],
    enemies: [],
    combustionOrbDeg: 12,
    naturalNature: 'benefic',
    specialAspects: [7],
  },
  Mars: {
    exaltedSign: 9, // Makar
    debilitatedSign: 3, // Kark
    ownSigns: [0, 7], // Mesh, Vrishchik
    friends: ['Sun', 'Moon', 'Jupiter'],
    enemies: ['Mercury'],
    combustionOrbDeg: 17,
    naturalNature: 'malefic',
    specialAspects: [4, 7, 8],
  },
  Mercury: {
    exaltedSign: 5, // Kanya
    debilitatedSign: 11, // Meen
    ownSigns: [2, 5], // Mithun, Kanya
    friends: ['Sun', 'Venus'],
    enemies: ['Moon'],
    combustionOrbDeg: 14,
    naturalNature: 'conditional',
    specialAspects: [7],
  },
  Jupiter: {
    exaltedSign: 3, // Kark
    debilitatedSign: 9, // Makar
    ownSigns: [8, 11], // Dhanu, Meen
    friends: ['Sun', 'Moon', 'Mars'],
    enemies: ['Mercury', 'Venus'],
    combustionOrbDeg: 11,
    naturalNature: 'benefic',
    specialAspects: [5, 7, 9],
  },
  Venus: {
    exaltedSign: 11, // Meen
    debilitatedSign: 5, // Kanya
    ownSigns: [1, 6], // Vrishabh, Tula
    friends: ['Mercury', 'Saturn'],
    enemies: ['Sun', 'Moon'],
    combustionOrbDeg: 10,
    naturalNature: 'benefic',
    specialAspects: [7],
  },
  Saturn: {
    exaltedSign: 6, // Tula
    debilitatedSign: 0, // Mesh
    ownSigns: [9, 10], // Makar, Kumbh
    friends: ['Mercury', 'Venus'],
    enemies: ['Sun', 'Moon', 'Mars'],
    combustionOrbDeg: 15,
    naturalNature: 'malefic',
    specialAspects: [3, 7, 10],
  },
  Rahu: {
    exaltedSign: 1, // Traditional Taurus/Gemini schools; documented as Taurus here
    debilitatedSign: 7,
    ownSigns: [10],
    friends: ['Mercury', 'Venus', 'Saturn'],
    enemies: ['Sun', 'Moon', 'Mars'],
    combustionOrbDeg: null,
    naturalNature: 'malefic',
    specialAspects: [5, 7, 9],
  },
  Ketu: {
    exaltedSign: 7,
    debilitatedSign: 1,
    ownSigns: [7],
    friends: ['Mars', 'Jupiter'],
    enemies: ['Sun', 'Moon'],
    combustionOrbDeg: null,
    naturalNature: 'malefic',
    specialAspects: [5, 7, 9],
  },
};

export const BENEFIC_TRANSIT_HOUSES: Record<string, number[]> = {
  Sun: [3, 6, 10, 11],
  Moon: [1, 3, 6, 7, 10, 11], // Classical Gochara Moon benefic houses
  Mars: [3, 6, 11],
  Mercury: [2, 4, 6, 8, 10, 11],
  Jupiter: [2, 5, 7, 9, 11],
  Venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  Saturn: [3, 6, 11],
  Rahu: [3, 6, 11],
  Ketu: [3, 6, 11],
};

export const RASHI_LUCKY_DEFAULTS: Record<
  number,
  {
    rulingPlanet: string;
    baseNumbers: number[];
    colorsEn: string[];
    colorsHi: string[];
    mantraHi: string;
    mantraEn: string;
  }
> = {
  0: {
    rulingPlanet: 'Mars',
    baseNumbers: [1, 9, 5],
    colorsEn: ['Coral Red', 'Saffron Gold', 'Ivory'],
    colorsHi: ['मूंगा लाल', 'केसरिया स्वर्ण', 'हाथीदांत श्वेत'],
    mantraHi: 'ॐ अं अंगारकाय नमः',
    mantraEn: 'Om Am Angarakaya Namah',
  },
  1: {
    rulingPlanet: 'Venus',
    baseNumbers: [2, 6, 8],
    colorsEn: ['Pearl White', 'Emerald Green', 'Soft Cream'],
    colorsHi: ['मोती श्वेत', 'पन्ना हरा', 'मलाई क्रीम'],
    mantraHi: 'ॐ शुं शुक्राय नमः',
    mantraEn: 'Om Shum Shukraya Namah',
  },
  2: {
    rulingPlanet: 'Mercury',
    baseNumbers: [3, 5, 6],
    colorsEn: ['Emerald Green', 'Mint Sage', 'Warm Ochre'],
    colorsHi: ['पन्ना हरा', 'पुदीना हरा', 'हल्का गेरुआ'],
    mantraHi: 'ॐ बुं बुधाय नमः',
    mantraEn: 'Om Bum Budhaya Namah',
  },
  3: {
    rulingPlanet: 'Moon',
    baseNumbers: [2, 7, 9],
    colorsEn: ['Silver Ivory', 'Moonstone Blue', 'Saffron'],
    colorsHi: ['चांदी श्वेत', 'चंद्र नीला', 'केसरिया'],
    mantraHi: 'ॐ सों सोमाय नमः',
    mantraEn: 'Om Som Somaya Namah',
  },
  4: {
    rulingPlanet: 'Sun',
    baseNumbers: [1, 5, 9],
    colorsEn: ['Royal Saffron', 'Antique Gold', 'Ruby Copper'],
    colorsHi: ['राजसी केसरिया', 'प्राचीन स्वर्ण', 'ताम्र लाल'],
    mantraHi: 'ॐ घृणि सूर्याय नमः',
    mantraEn: 'Om Ghrini Suryaya Namah',
  },
  5: {
    rulingPlanet: 'Mercury',
    baseNumbers: [4, 5, 6],
    colorsEn: ['Forest Emerald', 'Olive Gold', 'Ivory'],
    colorsHi: ['वन पन्ना', 'जैतून स्वर्ण', 'हाथीदांत श्वेत'],
    mantraHi: 'ॐ बुं बुधाय नमः',
    mantraEn: 'Om Bum Budhaya Namah',
  },
  6: {
    rulingPlanet: 'Venus',
    baseNumbers: [6, 7, 8],
    colorsEn: ['Royal Blue', 'Diamond White', 'Rose Copper'],
    colorsHi: ['राजसी नीला', 'श्वेत हीरा', 'गुलाबी ताम्र'],
    mantraHi: 'ॐ शुं शुक्राय नमः',
    mantraEn: 'Om Shum Shukraya Namah',
  },
  7: {
    rulingPlanet: 'Mars',
    baseNumbers: [1, 8, 9],
    colorsEn: ['Deep Crimson', 'Terracotta Gold', 'Maroon'],
    colorsHi: ['गहरा सिंदूरी', 'ताम्र स्वर्ण', 'कत्थई लाल'],
    mantraHi: 'ॐ अं अंगारकाय नमः',
    mantraEn: 'Om Am Angarakaya Namah',
  },
  8: {
    rulingPlanet: 'Jupiter',
    baseNumbers: [3, 6, 9],
    colorsEn: ['Turmeric Gold', 'Royal Saffron', 'Cream'],
    colorsHi: ['हल्दी पीला', 'राजसी केसरिया', 'क्रीम श्वेत'],
    mantraHi: 'ॐ बृं बृहस्पतये नमः',
    mantraEn: 'Om Brim Brihaspataye Namah',
  },
  9: {
    rulingPlanet: 'Saturn',
    baseNumbers: [4, 6, 8],
    colorsEn: ['Midnight Navy', 'Steel Blue', 'Antique Brass'],
    colorsHi: ['गहरा नीला', 'इस्पात नीला', 'पीतल स्वर्ण'],
    mantraHi: 'ॐ शं शनैश्चराय नमः',
    mantraEn: 'Om Sham Shanaischaraya Namah',
  },
  10: {
    rulingPlanet: 'Saturn',
    baseNumbers: [4, 8, 11],
    colorsEn: ['Cosmic Indigo', 'Slate Blue', 'Silver'],
    colorsHi: ['आकाशी इंडिगो', 'स्लेट नीला', 'रजत श्वेत'],
    mantraHi: 'ॐ शं शनैश्चराय नमः',
    mantraEn: 'Om Sham Shanaischaraya Namah',
  },
  11: {
    rulingPlanet: 'Jupiter',
    baseNumbers: [3, 7, 9],
    colorsEn: ['Saffron Yellow', 'Sea Emerald', 'Ivory Gold'],
    colorsHi: ['केसरिया पीला', 'समुद्री हरा', 'स्वर्ण श्वेत'],
    mantraHi: 'ॐ बृं बृहस्पतये नमः',
    mantraEn: 'Om Brim Brihaspataye Namah',
  },
};

export interface RemedyRule {
  id: string;
  planet: string;
  condition: string;
  remedyHi: string;
  remedyEn: string;
  mantraHi: string;
}

export const REMEDY_RULES: RemedyRule[] = [
  // SUN (Surya)
  {
    id: 'REM_SUN_01',
    planet: 'Sun',
    condition: 'Challenging solar transit or low vitality',
    remedyHi: 'प्रातः तांबे के लोटे से उगते सूर्य को जल व रोली अर्पित करें और पिता या वरिष्ठों का सम्मान करें।',
    remedyEn: 'Offer water mixed with kumkum from a copper vessel to the rising Sun and honor elders.',
    mantraHi: 'ॐ घृणि सूर्याय नमः',
  },
  {
    id: 'REM_SUN_02',
    planet: 'Sun',
    condition: 'Solar affliction affecting authority or confidence',
    remedyHi: 'आदित्य हृदय स्तोत्र का पाठ करें और गेहूं या गुड़ का जरूरतमंद व्यक्ति को दान करें।',
    remedyEn: 'Recite Aditya Hridaya Stotra and donate wheat or jaggery to someone in need.',
    mantraHi: 'ॐ आदित्याय नमः',
  },
  {
    id: 'REM_SUN_03',
    planet: 'Sun',
    condition: 'Solar house tension or fatigue',
    remedyHi: 'तांबे के पात्र में रखा जल प्रातः पिएं और महत्वपूर्ण कार्य से पूर्व गायत्री मंत्र का 11 बार जप करें।',
    remedyEn: 'Drink water kept in a copper vessel each morning and chant Gayatri Mantra 11 times before key tasks.',
    mantraHi: 'ॐ भूर्भुवः स्वः तत्सवितुर्वरेण्यं',
  },

  // MOON (Chandra)
  {
    id: 'REM_MOON_01',
    planet: 'Moon',
    condition: 'Challenging lunar Gochara (4/8/12) or mental restlessness',
    remedyHi: 'शिवलिंग पर शुद्ध जल व थोड़ा कच्चा दूध अर्पित करें और संध्या समय मन को शांत रखें।',
    remedyEn: 'Offer pure water with a touch of raw milk to Lord Shiva and practice quiet evening calm.',
    mantraHi: 'ॐ नमः शिवाय',
  },
  {
    id: 'REM_MOON_02',
    planet: 'Moon',
    condition: 'Emotional fluctuation or domestic sensitivity',
    remedyHi: 'सफेद चावल, मिश्री या दूध का दान करें और माता या मातृ-तुल्य वरिष्ठों का आशीर्वाद लें।',
    remedyEn: 'Donate white rice, rock sugar, or milk and seek blessings from your mother or maternal elders.',
    mantraHi: 'ॐ सों सोमाय नमः',
  },
  {
    id: 'REM_MOON_03',
    planet: 'Moon',
    condition: 'Lunar house strain affecting sleep or focus',
    remedyHi: 'चांदी के गिलास में जल पिएं और सोने से पूर्व 10 मिनट अनुलोम-विलोम प्राणायाम करें।',
    remedyEn: 'Drink water from a silver tumbler and practice 10 minutes of calming alternate-nostril breathing before sleep.',
    mantraHi: 'ॐ श्रां श्रीं श्रौं सः चंद्रमसे नमः',
  },

  // MARS (Mangal)
  {
    id: 'REM_MARS_01',
    planet: 'Mars',
    condition: 'Challenging Mars transit or haste',
    remedyHi: 'हनुमान चालीसा का पाठ करें, वाणी में संयम रखें और मसूर दाल या गुड़ का दान करें।',
    remedyEn: 'Recite Hanuman Chalisa, speak thoughtfully, and donate red lentils or jaggery.',
    mantraHi: 'ॐ हं हनुमते नमः',
  },
  {
    id: 'REM_MARS_02',
    planet: 'Mars',
    condition: 'Elevated irritability or workplace friction',
    remedyHi: 'हनुमान जी को लाल सिंदूर या चमेली के तेल का दीपक अर्पित करें और आवेश में निर्णय टालें।',
    remedyEn: 'Offer a jasmine-oil lamp to Lord Hanuman and pause before taking reactive decisions.',
    mantraHi: 'ॐ अं अंगारकाय नमः',
  },
  {
    id: 'REM_MARS_03',
    planet: 'Mars',
    condition: 'Physical fatigue or conflict-prone Mars aspect',
    remedyHi: 'पक्षियों को मीठा जल व दाना रखें और किसी भी बहस से पहले धैर्यपूर्वक श्वास लें।',
    remedyEn: 'Place clean water and grain for birds and practice calm breathing before answering disputes.',
    mantraHi: 'ॐ क्रां क्रीं क्रौं सः भौमाय नमः',
  },

  // MERCURY (Budh)
  {
    id: 'REM_MERC_01',
    planet: 'Mercury',
    condition: 'Mercury affliction or communication friction',
    remedyHi: 'तुलसी के पौधे के पास संध्या दीपक जलाएं, हरी मूंग का दान करें और लिखित दस्तावेज दो बार जांचें।',
    remedyEn: 'Light a lamp near a Tulsi plant at dusk, donate green gram, and double-check written documents.',
    mantraHi: 'ॐ नमो भगवते वासुदेवाय',
  },
  {
    id: 'REM_MERC_02',
    planet: 'Mercury',
    condition: 'Mercury retrograde or analytical delay',
    remedyHi: 'भगवान गणेश को दूर्वा घास अर्पित करें और विद्यार्थियों को लेखन सामग्री का सहयोग दें।',
    remedyEn: 'Offer fresh Durva grass to Lord Ganesha and donate stationery or books to students.',
    mantraHi: 'ॐ गं गणपतये नमः',
  },
  {
    id: 'REM_MERC_03',
    planet: 'Mercury',
    condition: 'Commercial or accounting caution',
    remedyHi: 'हरे चारे या पालक की सेवा गाय को करें और वाणी में स्पष्टता व विनम्रता बनाए रखें।',
    remedyEn: 'Offer fresh greens to a cow and keep everyday speech concise, truthful, and polite.',
    mantraHi: 'ॐ बुं बुधाय नमः',
  },

  // JUPITER (Guru / Brihaspati)
  {
    id: 'REM_JUP_01',
    planet: 'Jupiter',
    condition: 'Jupiter challenging transit or guidance need',
    remedyHi: 'माथे पर केसर या हल्दी का तिलक लगाएं, गुरुजनों का आशीर्वाद लें और चने की दाल दान करें।',
    remedyEn: 'Apply a saffron or turmeric tilak, honor mentors, and donate split Bengal gram.',
    mantraHi: 'ॐ बृं बृहस्पतये नमः',
  },
  {
    id: 'REM_JUP_02',
    planet: 'Jupiter',
    condition: 'Advisory or financial expansion caution',
    remedyHi: 'केले के वृक्ष को जल अर्पित करें और पीले फल या धार्मिक पुस्तक का दान करें।',
    remedyEn: 'Water a banana plant and share yellow fruits or an educational book with someone deserving.',
    mantraHi: 'ॐ ग्रां ग्रीं ग्रौं सः गुरवे नमः',
  },
  {
    id: 'REM_JUP_03',
    planet: 'Jupiter',
    condition: 'Study or judgment clarity support',
    remedyHi: 'भगवान विष्णु सहस्रनाम के कुछ श्लोकों का पाठ करें और सुबह 5 मिनट स्वाध्याय करें।',
    remedyEn: 'Recite verses from Vishnu Sahasranama and dedicate 5 morning minutes to quiet study.',
    mantraHi: 'ॐ नमो नारायणाय',
  },

  // VENUS (Shukra)
  {
    id: 'REM_VEN_01',
    planet: 'Venus',
    condition: 'Venus relationship/financial friction',
    remedyHi: 'सफेद चंदन का उपयोग करें, परिवार में मधुर संवाद रखें और जरूरतमंदों को मिश्री या सफेद वस्त्र दें।',
    remedyEn: 'Apply white sandalwood, nurture kind household dialogue, and donate rock sugar or white cloth.',
    mantraHi: 'ॐ श्रीं महालक्ष्म्यै नमः',
  },
  {
    id: 'REM_VEN_02',
    planet: 'Venus',
    condition: 'Discretionary spending or aesthetic imbalance',
    remedyHi: 'मां लक्ष्मी के समक्ष घी का दीपक जलाएं और घर के मुख्य स्थान को स्वच्छ व सुव्यवस्थित रखें।',
    remedyEn: 'Light a ghee lamp before Goddess Lakshmi and keep your living entrance clean and orderly.',
    mantraHi: 'ॐ शुं शुक्राय नमः',
  },
  {
    id: 'REM_VEN_03',
    planet: 'Venus',
    condition: 'Partnership warmth or harmony reinforcement',
    remedyHi: 'दही, खीर या सफेद पुष्प का दान करें और जीवनसाथी या प्रियजनों के प्रति कृतज्ञता व्यक्त करें।',
    remedyEn: 'Share sweet white food such as kheer or white flowers and express gratitude to close partners.',
    mantraHi: 'ॐ द्रां द्रीं द्रौं सः शुक्राय नमः',
  },

  // SATURN (Shani)
  {
    id: 'REM_SAT_01',
    planet: 'Saturn',
    condition: 'Saturn pressure or delay (Sade Sati / Ashtama / 12th)',
    remedyHi: 'संध्या समय पीपल के वृक्ष के नीचे सरसों के तेल का दीपक जलाएं और परिश्रमी व्यक्तियों की सहायता करें।',
    remedyEn: 'Light a mustard oil lamp near a Peepal tree at dusk and assist hardworking laborers.',
    mantraHi: 'ॐ शं शनैश्चराय नमः',
  },
  {
    id: 'REM_SAT_02',
    planet: 'Saturn',
    condition: 'Workload endurance and patience requirement',
    remedyHi: 'काले तिल या सरसों के तेल का दान करें और अपने अधीनस्थों व सहयोगियों के प्रति न्यायपूर्ण व्यवहार रखें।',
    remedyEn: 'Donate black sesame seeds or mustard oil and treat support staff with patience and fairness.',
    mantraHi: 'ॐ प्रां प्रीं प्रौं सः शनैश्चराय नमः',
  },
  {
    id: 'REM_SAT_03',
    planet: 'Saturn',
    condition: 'Persistent obstacles or chronic fatigue',
    remedyHi: 'शाम को दशरथ कृत शनि स्तोत्र या हनुमान चालीसा का पाठ करें और नियमबद्ध दिनचर्या का पालन करें।',
    remedyEn: 'Recite Shani Stotra or Hanuman Chalisa in the evening and maintain disciplined daily routines.',
    mantraHi: 'ॐ नीलांजनसमाभासं रविपुत्रं यमाग्रजम्',
  },

  // RAHU
  {
    id: 'REM_RAHU_01',
    planet: 'Rahu',
    condition: 'Rahu nodal restlessness or confusion',
    remedyHi: 'पक्षियों को सप्तधान्य (सात अनाज) डालें, संध्या समय ध्यान करें और अनावश्यक विवाद से बचें।',
    remedyEn: 'Feed seven-grain mix to birds, practice brief evening meditation, and avoid speculative disputes.',
    mantraHi: 'ॐ रां राहवे नमः',
  },
  {
    id: 'REM_RAHU_02',
    planet: 'Rahu',
    condition: 'Digital distraction or speculative temptation',
    remedyHi: 'मां दुर्गा की आराधना करें और नारियल या काले-नीले वस्त्र का जरूरतमंद को दान करें।',
    remedyEn: 'Offer prayers to Goddess Durga and donate a coconut or dark-blue cloth to someone in need.',
    mantraHi: 'ॐ दुं दुर्गायै नमः',
  },
  {
    id: 'REM_RAHU_03',
    planet: 'Rahu',
    condition: 'Mental overthinking or sudden uncertainty',
    remedyHi: 'कार्यस्थल को अव्यवस्था से मुक्त रखें और रात को सोने से पहले कुछ क्षण शांत मौन में बैठें।',
    remedyEn: 'Declutter your desk and sit in quiet silence for a few minutes before going to sleep.',
    mantraHi: 'ॐ भ्रां भ्रीं भ्रौं सः राहवे नमः',
  },

  // KETU
  {
    id: 'REM_KETU_01',
    planet: 'Ketu',
    condition: 'Ketu detachment or analytical over-isolation',
    remedyHi: 'भगवान गणेश की वंदना करें और किसी आवारा या जरूरतमंद कुत्ते को भोजन कराएं।',
    remedyEn: 'Offer prayers to Lord Ganesha and feed a stray or needy dog with kindness.',
    mantraHi: 'ॐ कें केतवे नमः',
  },
  {
    id: 'REM_KETU_02',
    planet: 'Ketu',
    condition: 'Spiritual restlessness or unclear intuition',
    remedyHi: 'कंबल या दोरंगी वस्त्र का दान करें और प्रातः 10 मिनट शांतिपूर्ण ध्यान का अभ्यास करें।',
    remedyEn: 'Donate a blanket or two-toned cloth and spend 10 calm morning minutes in meditation.',
    mantraHi: 'ॐ स्रां स्रीं स्रौं सः केतवे नमः',
  },
  {
    id: 'REM_KETU_03',
    planet: 'Ketu',
    condition: 'Subtle fatigue or unexpected plan shifts',
    remedyHi: 'मंदिर में हल्के पीले या सफेद तिल अर्पित करें और अपने कार्यों में लचीलापन बनाए रखें।',
    remedyEn: 'Offer light sesame seeds at a temple and stay adaptable if plans shift unexpectedly.',
    mantraHi: 'ॐ गं गणपतये नमः',
  },
];
