import * as Astronomy from 'astronomy-engine';
import {
  calculateAllPlanetaryPositions,
  GeoLocation,
  getSiderealPosition,
  LunarNodeMode,
  NAKSHATRAS,
  normalizeAngle,
  PlanetaryPosition,
  RASHIS,
} from './ephemeris_engine';

export const TITHI_NAMES = [
  { name: 'Pratipada', hindi: 'प्रतिपदा' },
  { name: 'Dwitiya', hindi: 'द्वितीया' },
  { name: 'Tritiya', hindi: 'तृतीया' },
  { name: 'Chaturthi', hindi: 'चतुर्थी' },
  { name: 'Panchami', hindi: 'पंचमी' },
  { name: 'Shashthi', hindi: 'षष्ठी' },
  { name: 'Saptami', hindi: 'सप्तमी' },
  { name: 'Ashtami', hindi: 'अष्टमी' },
  { name: 'Navami', hindi: 'नवमी' },
  { name: 'Dashami', hindi: 'दशमी' },
  { name: 'Ekadashi', hindi: 'एकादशी' },
  { name: 'Dwadashi', hindi: 'द्वादशी' },
  { name: 'Trayodashi', hindi: 'त्रयोदशी' },
  { name: 'Chaturdashi', hindi: 'चतुर्दशी' },
  { name: 'Purnima', hindi: 'पूर्णिमा' },
  { name: 'Pratipada', hindi: 'प्रतिपदा' },
  { name: 'Dwitiya', hindi: 'द्वितीया' },
  { name: 'Tritiya', hindi: 'तृतीया' },
  { name: 'Chaturthi', hindi: 'चतुर्थी' },
  { name: 'Panchami', hindi: 'पंचमी' },
  { name: 'Shashthi', hindi: 'षष्ठी' },
  { name: 'Saptami', hindi: 'सप्तमी' },
  { name: 'Ashtami', hindi: 'अष्टमी' },
  { name: 'Navami', hindi: 'नवमी' },
  { name: 'Dashami', hindi: 'दशमी' },
  { name: 'Ekadashi', hindi: 'एकादशी' },
  { name: 'Dwadashi', hindi: 'द्वादशी' },
  { name: 'Trayodashi', hindi: 'त्रयोदशी' },
  { name: 'Chaturdashi', hindi: 'चतुर्दशी' },
  { name: 'Amavasya', hindi: 'अमावस्या' },
];

export const YOGA_NAMES = [
  { name: 'Vishkumbha', hindi: 'विष्कुम्भ' },
  { name: 'Priti', hindi: 'प्रीति' },
  { name: 'Ayushman', hindi: 'आयुष्मान' },
  { name: 'Saubhagya', hindi: 'सौभाग्य' },
  { name: 'Shobhana', hindi: 'शोभन' },
  { name: 'Atiganda', hindi: 'अतिगण्ड' },
  { name: 'Sukarma', hindi: 'सुकर्मा' },
  { name: 'Dhriti', hindi: 'धृति' },
  { name: 'Shula', hindi: 'शूल' },
  { name: 'Ganda', hindi: 'गण्ड' },
  { name: 'Vriddhi', hindi: 'वृद्धि' },
  { name: 'Dhruva', hindi: 'ध्रुव' },
  { name: 'Vyaghata', hindi: 'व्याघात' },
  { name: 'Harshana', hindi: 'हर्षण' },
  { name: 'Vajra', hindi: 'वज्र' },
  { name: 'Siddhi', hindi: 'सिद्धि' },
  { name: 'Vyatipata', hindi: 'व्यतीपात' },
  { name: 'Variyan', hindi: 'वरीयान' },
  { name: 'Parigha', hindi: 'परिघ' },
  { name: 'Shiva', hindi: 'शिव' },
  { name: 'Siddha', hindi: 'सिद्ध' },
  { name: 'Sadhya', hindi: 'साध्य' },
  { name: 'Shubha', hindi: 'शुभ' },
  { name: 'Shukla', hindi: 'शुक्ल' },
  { name: 'Brahma', hindi: 'ब्रह्म' },
  { name: 'Indra', hindi: 'इन्द्र' },
  { name: 'Vaidhriti', hindi: 'वैधृति' },
];

export const REPEATING_KARANAS = [
  { name: 'Bava', hindi: 'बव' },
  { name: 'Balava', hindi: 'बालव' },
  { name: 'Kaulava', hindi: 'कौलव' },
  { name: 'Taitila', hindi: 'तैतिल' },
  { name: 'Gara', hindi: 'गर' },
  { name: 'Vanija', hindi: 'वणिज' },
  { name: 'Vishti (Bhadra)', hindi: 'विष्टि (भद्रा)' },
];

export const VARAS = [
  { index: 0, name: 'Sunday', hindi: 'रविवार', sanskrit: 'Ravivara', ruler: 'Sun' },
  { index: 1, name: 'Monday', hindi: 'सोमवार', sanskrit: 'Somavara', ruler: 'Moon' },
  { index: 2, name: 'Tuesday', hindi: 'मंगलवार', sanskrit: 'Mangalavara', ruler: 'Mars' },
  { index: 3, name: 'Wednesday', hindi: 'बुधवार', sanskrit: 'Budhavara', ruler: 'Mercury' },
  { index: 4, name: 'Thursday', hindi: 'गुरुवार', sanskrit: 'Guruvara', ruler: 'Jupiter' },
  { index: 5, name: 'Friday', hindi: 'शुक्रवार', sanskrit: 'Shukravara', ruler: 'Venus' },
  { index: 6, name: 'Saturday', hindi: 'शनिवार', sanskrit: 'Shanivara', ruler: 'Saturn' },
];

// Traditional 8-segment (1..8) daytime indices for Rahu Kaal, Yamaganda, Gulika by weekday (0=Sun..6=Sat)
const RAHU_KAAL_SEGMENT: Record<number, number> = { 0: 8, 1: 2, 2: 7, 3: 5, 4: 6, 5: 4, 6: 3 };
const YAMAGANDA_SEGMENT: Record<number, number> = { 0: 5, 1: 4, 2: 3, 3: 2, 4: 1, 5: 7, 6: 6 };
const GULIKA_SEGMENT: Record<number, number> = { 0: 7, 1: 6, 2: 5, 3: 4, 4: 3, 5: 2, 6: 1 };

const CHALDEAN_ORDER = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'];

export interface TimeWindow {
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
  note?: string;
}

export interface TransitionEvent {
  type: 'Tithi' | 'Nakshatra' | 'Yoga' | 'Karana' | 'Chandra Rashi' | 'Surya Rashi';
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
  startUtc: string;
  endUtc: string;
  startLocal: string;
  endLocal: string;
  isAuspicious: boolean;
}

export interface DailyPanchangResult {
  date: string;
  location: GeoLocation;
  calculationBackend: string;
  ephemerisVersion: string;
  ayanamsa: number;
  nodeMode: LunarNodeMode;
  referenceTimestampUtc: string;
  sunriseUtc: string;
  sunsetUtc: string;
  sunriseLocal: string;
  sunsetLocal: string;
  moonriseUtc: string | null;
  moonsetUtc: string | null;
  moonriseLocal: string | null;
  moonsetLocal: string | null;
  vara: { index: number; name: string; hindi: string; sanskrit: string; ruler: string };
  tithi: { index: number; number: number; name: string; hindi: string; paksha: 'Shukla' | 'Krishna'; pakshaHindi: string };
  nakshatra: { index: number; name: string; hindi: string; lord: string; pada: number };
  yoga: { index: number; name: string; hindi: string };
  karana: { halfTithiIndex: number; name: string; hindi: string; type: 'Fixed' | 'Repeating' };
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

export function mapKaranaFromHalfTithi(halfTithiIndex: number): { name: string; hindi: string; type: 'Fixed' | 'Repeating' } {
  const idx = ((halfTithiIndex % 60) + 60) % 60;
  if (idx === 0) return { name: 'Kimstughna', hindi: 'किंस्तुघ्न', type: 'Fixed' };
  if (idx === 57) return { name: 'Shakuni', hindi: 'शकुनि', type: 'Fixed' };
  if (idx === 58) return { name: 'Chatushpada', hindi: 'चतुष्पद', type: 'Fixed' };
  if (idx === 59) return { name: 'Naga', hindi: 'नाग', type: 'Fixed' };
  const repIdx = (idx - 1) % 7;
  return { ...REPEATING_KARANAS[repIdx], type: 'Repeating' };
}

export function formatTimeInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatDateTimeInTimezone(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: timezone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Finds the UTC Date corresponding to local midnight (00:00:00) for YYYY-MM-DD in `timezone`.
 * Properly handles DST transitions and positive/negative offsets without assuming server TZ.
 */
export function getLocalMidnightUtc(dateStr: string, timezone: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  // Start with UTC guess at 00:00
  let guess = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(guess);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || '0');
    const localYear = get('year');
    const localMonth = get('month');
    const localDay = get('day');
    const localHour = get('hour') === 24 ? 0 : get('hour');
    const localMin = get('minute');
    const localSec = get('second');
    const localAsUtcMs = Date.UTC(localYear, localMonth - 1, localDay, localHour, localMin, localSec);
    const targetMs = Date.UTC(y, m - 1, d, 0, 0, 0);
    const diffMs = targetMs - localAsUtcMs;
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess;
}

function getLocalWeekdayIndex(date: Date, timezone: string): number {
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(date);
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return map[wd] ?? 0;
}

/**
 * Numerical root-finding over monotonic (or piecewise-increasing) sidereal astronomical index.
 * Handles 0°/360° wraparound by tracking forward index change in [0, totalCount).
 */
function findBoundaryCrossing(
  startDate: Date,
  direction: 1 | -1,
  maxHours: number,
  evalIndex: (d: Date) => number,
  targetIndex: number
): Date {
  const stepMs = 30 * 60 * 1000 * direction; // 30-minute coarse scan
  const steps = Math.ceil((maxHours * 60) / 30);
  let prevDate = startDate;
  let prevIdx = evalIndex(prevDate);

  for (let i = 1; i <= steps; i++) {
    const curDate = new Date(startDate.getTime() + i * stepMs);
    const curIdx = evalIndex(curDate);
    if ((direction === 1 && curIdx !== targetIndex) || (direction === -1 && curIdx !== targetIndex)) {
      // Bracket found between prevDate and curDate
      let lo = direction === 1 ? prevDate.getTime() : curDate.getTime();
      let hi = direction === 1 ? curDate.getTime() : prevDate.getTime();
      for (let iter = 0; iter < 32; iter++) {
        const mid = (lo + hi) / 2;
        const midIdx = evalIndex(new Date(mid));
        if (direction === 1) {
          if (midIdx === targetIndex) lo = mid;
          else hi = mid;
        } else {
          if (midIdx === targetIndex) hi = mid;
          else lo = mid;
        }
      }
      return new Date(Math.round((lo + hi) / 2));
    }
    prevDate = curDate;
    prevIdx = curIdx;
  }
  return new Date(startDate.getTime() + maxHours * 3600 * 1000 * direction);
}

export function getNextDateString(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

export function calculateDailyPanchang(
  dateStr: string,
  location: GeoLocation,
  nodeMode: LunarNodeMode = 'true'
): DailyPanchangResult {
  const localMidnightUtc = getLocalMidnightUtc(dateStr, location.timezone);
  const nextLocalMidnightUtc = getLocalMidnightUtc(getNextDateString(dateStr), location.timezone);
  const inLocalCalendarDay = (d: Date | null | undefined): d is Date =>
    Boolean(d && d.getTime() >= localMidnightUtc.getTime() && d.getTime() < nextLocalMidnightUtc.getTime());

  const observer = new Astronomy.Observer(location.latitude, location.longitude, location.elevation);

  // Actual Sunrise & Sunset bounded to the selected local calendar date
  const sunriseRaw = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, +1, Astronomy.MakeTime(localMidnightUtc), 1.2);
  const sunriseDate =
    sunriseRaw && inLocalCalendarDay(sunriseRaw.date)
      ? sunriseRaw.date
      : new Date(localMidnightUtc.getTime() + 6 * 3600 * 1000);

  const sunsetRaw = Astronomy.SearchRiseSet(Astronomy.Body.Sun, observer, -1, Astronomy.MakeTime(sunriseDate), 1.0);
  const sunsetDate =
    sunsetRaw && inLocalCalendarDay(sunsetRaw.date)
      ? sunsetRaw.date
      : new Date(sunriseDate.getTime() + 12 * 3600 * 1000);

  // Next day sunrise for nighttime horas
  const nextSunriseResult = Astronomy.SearchRiseSet(
    Astronomy.Body.Sun,
    observer,
    +1,
    Astronomy.MakeTime(new Date(sunsetDate.getTime() + 60 * 1000)),
    1.5
  );
  const nextSunriseDate = nextSunriseResult ? nextSunriseResult.date : new Date(sunriseDate.getTime() + 24 * 3600 * 1000);

  // Moonrise and Moonset strictly confined to [localMidnightUtc, nextLocalMidnightUtc)
  // On ~1-2 days per lunar month, Moonrise or Moonset occurs >24h later and is genuinely null on this date.
  const moonriseRaw = Astronomy.SearchRiseSet(Astronomy.Body.Moon, observer, +1, Astronomy.MakeTime(localMidnightUtc), 1.1);
  const moonsetRaw = Astronomy.SearchRiseSet(Astronomy.Body.Moon, observer, -1, Astronomy.MakeTime(localMidnightUtc), 1.1);
  const moonriseDate = moonriseRaw && inLocalCalendarDay(moonriseRaw.date) ? moonriseRaw.date : null;
  const moonsetDate = moonsetRaw && inLocalCalendarDay(moonsetRaw.date) ? moonsetRaw.date : null;

  // Traditional Vedic Panchang reference instant: Sunrise (Udaya Tithi / Sunrise Panchang)
  const refDate = sunriseDate;
  const planetData = calculateAllPlanetaryPositions(refDate, nodeMode);
  const sun = planetData.planets.find((p) => p.planet === 'Sun')!;
  const moon = planetData.planets.find((p) => p.planet === 'Moon')!;

  const evalTithiIndex = (d: Date) => {
    const s = getSiderealPosition('Sun', d, nodeMode).sidereal;
    const m = getSiderealPosition('Moon', d, nodeMode).sidereal;
    return Math.floor(normalizeAngle(m - s) / 12) % 30;
  };
  const evalHalfTithiIndex = (d: Date) => {
    const s = getSiderealPosition('Sun', d, nodeMode).sidereal;
    const m = getSiderealPosition('Moon', d, nodeMode).sidereal;
    return Math.floor(normalizeAngle(m - s) / 6) % 60;
  };
  const evalNakshatraIndex = (d: Date) => {
    const m = getSiderealPosition('Moon', d, nodeMode).sidereal;
    return Math.floor(m / (360 / 27)) % 27;
  };
  const evalYogaIndex = (d: Date) => {
    const s = getSiderealPosition('Sun', d, nodeMode).sidereal;
    const m = getSiderealPosition('Moon', d, nodeMode).sidereal;
    return Math.floor(normalizeAngle(s + m) / (360 / 27)) % 27;
  };
  const evalMoonRashiIndex = (d: Date) => {
    const m = getSiderealPosition('Moon', d, nodeMode).sidereal;
    return Math.floor(m / 30) % 12;
  };

  const tithiIndex = evalTithiIndex(refDate);
  const tithiInfo = TITHI_NAMES[tithiIndex];
  const paksha = tithiIndex < 15 ? 'Shukla' : 'Krishna';
  const pakshaHindi = paksha === 'Shukla' ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष';

  const nakshatraIndex = evalNakshatraIndex(refDate);
  const nakInfo = NAKSHATRAS[nakshatraIndex];
  const yogaIndex = evalYogaIndex(refDate);
  const yogaInfo = YOGA_NAMES[yogaIndex];

  const halfTithiIndex = evalHalfTithiIndex(refDate);
  const karanaInfo = mapKaranaFromHalfTithi(halfTithiIndex);

  const weekdayIdx = getLocalWeekdayIndex(sunriseDate, location.timezone);
  const vara = VARAS[weekdayIdx];

  // Exact transition times via numerical boundary refinement
  const tithiStart = findBoundaryCrossing(refDate, -1, 36, evalTithiIndex, tithiIndex);
  const tithiEnd = findBoundaryCrossing(refDate, 1, 36, evalTithiIndex, tithiIndex);
  const nextTithi = TITHI_NAMES[(tithiIndex + 1) % 30];

  const nakStart = findBoundaryCrossing(refDate, -1, 36, evalNakshatraIndex, nakshatraIndex);
  const nakEnd = findBoundaryCrossing(refDate, 1, 36, evalNakshatraIndex, nakshatraIndex);
  const nextNak = NAKSHATRAS[(nakshatraIndex + 1) % 27];

  const yogaStart = findBoundaryCrossing(refDate, -1, 36, evalYogaIndex, yogaIndex);
  const yogaEnd = findBoundaryCrossing(refDate, 1, 36, evalYogaIndex, yogaIndex);
  const nextYoga = YOGA_NAMES[(yogaIndex + 1) % 27];

  const karanaStart = findBoundaryCrossing(refDate, -1, 20, evalHalfTithiIndex, halfTithiIndex);
  const karanaEnd = findBoundaryCrossing(refDate, 1, 20, evalHalfTithiIndex, halfTithiIndex);
  const nextKarana = mapKaranaFromHalfTithi((halfTithiIndex + 1) % 60);

  const chandraStart = findBoundaryCrossing(refDate, -1, 72, evalMoonRashiIndex, moon.rashiIndex);
  const chandraEnd = findBoundaryCrossing(refDate, 1, 72, evalMoonRashiIndex, moon.rashiIndex);
  const nextChandra = RASHIS[(moon.rashiIndex + 1) % 12];

  const transitions: TransitionEvent[] = [
    {
      type: 'Tithi',
      currentName: `${paksha} ${tithiInfo.name}`,
      currentHindi: `${pakshaHindi} ${tithiInfo.hindi}`,
      nextName: `${(tithiIndex + 1) % 30 < 15 ? 'Shukla' : 'Krishna'} ${nextTithi.name}`,
      nextHindi: `${(tithiIndex + 1) % 30 < 15 ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष'} ${nextTithi.hindi}`,
      startUtc: tithiStart.toISOString(),
      endUtc: tithiEnd.toISOString(),
      startLocal: formatDateTimeInTimezone(tithiStart, location.timezone),
      endLocal: formatDateTimeInTimezone(tithiEnd, location.timezone),
      precisionSeconds: 1,
    },
    {
      type: 'Nakshatra',
      currentName: nakInfo.name,
      currentHindi: nakInfo.hindi,
      nextName: nextNak.name,
      nextHindi: nextNak.hindi,
      startUtc: nakStart.toISOString(),
      endUtc: nakEnd.toISOString(),
      startLocal: formatDateTimeInTimezone(nakStart, location.timezone),
      endLocal: formatDateTimeInTimezone(nakEnd, location.timezone),
      precisionSeconds: 1,
    },
    {
      type: 'Yoga',
      currentName: yogaInfo.name,
      currentHindi: yogaInfo.hindi,
      nextName: nextYoga.name,
      nextHindi: nextYoga.hindi,
      startUtc: yogaStart.toISOString(),
      endUtc: yogaEnd.toISOString(),
      startLocal: formatDateTimeInTimezone(yogaStart, location.timezone),
      endLocal: formatDateTimeInTimezone(yogaEnd, location.timezone),
      precisionSeconds: 1,
    },
    {
      type: 'Karana',
      currentName: karanaInfo.name,
      currentHindi: karanaInfo.hindi,
      nextName: nextKarana.name,
      nextHindi: nextKarana.hindi,
      startUtc: karanaStart.toISOString(),
      endUtc: karanaEnd.toISOString(),
      startLocal: formatDateTimeInTimezone(karanaStart, location.timezone),
      endLocal: formatDateTimeInTimezone(karanaEnd, location.timezone),
      precisionSeconds: 1,
    },
    {
      type: 'Chandra Rashi',
      currentName: moon.rashiEnglish,
      currentHindi: moon.rashiHindi,
      nextName: nextChandra.sanskrit,
      nextHindi: nextChandra.hindi,
      startUtc: chandraStart.toISOString(),
      endUtc: chandraEnd.toISOString(),
      startLocal: formatDateTimeInTimezone(chandraStart, location.timezone),
      endLocal: formatDateTimeInTimezone(chandraEnd, location.timezone),
      precisionSeconds: 1,
    },
  ];

  // Sunrise-dependent 8-part segments
  const dayDurationMs = sunsetDate.getTime() - sunriseDate.getTime();
  const eighthMs = dayDurationMs / 8;

  const makeSegmentWindow = (segNum1To8: number, note?: string): TimeWindow => {
    const start = new Date(sunriseDate.getTime() + (segNum1To8 - 1) * eighthMs);
    const end = new Date(sunriseDate.getTime() + segNum1To8 * eighthMs);
    return {
      startUtc: start.toISOString(),
      endUtc: end.toISOString(),
      startLocal: formatTimeInTimezone(start, location.timezone),
      endLocal: formatTimeInTimezone(end, location.timezone),
      note,
    };
  };

  const rahuKaal = makeSegmentWindow(RAHU_KAAL_SEGMENT[weekdayIdx]);
  const yamaganda = makeSegmentWindow(YAMAGANDA_SEGMENT[weekdayIdx]);
  const gulikaKaal = makeSegmentWindow(GULIKA_SEGMENT[weekdayIdx]);

  // Abhijit Muhurat: 8th muhurta of the 15-muhurta daytime (centered on solar noon: midpoint +/- dayDuration/30)
  const muhurtaMs = dayDurationMs / 15;
  const abhijitStart = new Date(sunriseDate.getTime() + 7 * muhurtaMs);
  const abhijitEnd = new Date(sunriseDate.getTime() + 8 * muhurtaMs);
  const isWednesday = weekdayIdx === 3;
  const abhijitMuhurat: TimeWindow & { available: boolean } = {
    startUtc: abhijitStart.toISOString(),
    endUtc: abhijitEnd.toISOString(),
    startLocal: formatTimeInTimezone(abhijitStart, location.timezone),
    endLocal: formatTimeInTimezone(abhijitEnd, location.timezone),
    available: !isWednesday,
    note: isWednesday
      ? 'Traditional Panchang caution: Abhijit Muhurat is generally avoided on Wednesdays (Budhavara).'
      : 'Computed as the 8th of 15 equal daytime Muhurtas centered at local solar noon.',
  };

  // Planetary Horas (12 day horas + 12 night horas)
  const dayHoraMs = dayDurationMs / 12;
  const nightDurationMs = nextSunriseDate.getTime() - sunsetDate.getTime();
  const nightHoraMs = nightDurationMs / 12;
  const startChaldeanIdx = CHALDEAN_ORDER.indexOf(vara.ruler);
  const auspiciousPlanets = new Set(['Jupiter', 'Venus', 'Mercury', 'Moon']);

  const planetaryHoras: PlanetaryHoraSlot[] = [];
  for (let i = 0; i < 24; i++) {
    const isDay = i < 12;
    const start = isDay
      ? new Date(sunriseDate.getTime() + i * dayHoraMs)
      : new Date(sunsetDate.getTime() + (i - 12) * nightHoraMs);
    const end = isDay
      ? new Date(sunriseDate.getTime() + (i + 1) * dayHoraMs)
      : new Date(sunsetDate.getTime() + (i - 11) * nightHoraMs);
    const planet = CHALDEAN_ORDER[(startChaldeanIdx + i) % 7];
    planetaryHoras.push({
      horaNumber: i + 1,
      period: isDay ? 'Day' : 'Night',
      planet,
      startUtc: start.toISOString(),
      endUtc: end.toISOString(),
      startLocal: formatTimeInTimezone(start, location.timezone),
      endLocal: formatTimeInTimezone(end, location.timezone),
      isAuspicious: auspiciousPlanets.has(planet),
    });
  }

  const phaseAngle = Astronomy.MoonPhase(Astronomy.MakeTime(refDate));
  const moonIllum = Astronomy.Illumination(Astronomy.Body.Moon, Astronomy.MakeTime(refDate));
  const moonPhasePercent = Number((moonIllum.phase_fraction * 100).toFixed(1));
  const moonPhaseLabel =
    phaseAngle < 15 || phaseAngle >= 345
      ? 'New Moon (Amavasya)'
      : phaseAngle < 82.5
        ? 'Waxing Crescent'
        : phaseAngle < 97.5
          ? 'First Quarter'
          : phaseAngle < 165
            ? 'Waxing Gibbous'
            : phaseAngle < 195
              ? 'Full Moon (Purnima)'
              : phaseAngle < 262.5
                ? 'Waning Gibbous'
                : phaseAngle < 277.5
                  ? 'Last Quarter'
                  : 'Waning Crescent';

  return {
    date: dateStr,
    location,
    calculationBackend: planetData.backend,
    ephemerisVersion: planetData.ephemerisVersion,
    ayanamsa: planetData.ayanamsa,
    nodeMode,
    referenceTimestampUtc: refDate.toISOString(),
    sunriseUtc: sunriseDate.toISOString(),
    sunsetUtc: sunsetDate.toISOString(),
    sunriseLocal: formatTimeInTimezone(sunriseDate, location.timezone),
    sunsetLocal: formatTimeInTimezone(sunsetDate, location.timezone),
    moonriseUtc: moonriseDate ? moonriseDate.toISOString() : null,
    moonsetUtc: moonsetDate ? moonsetDate.toISOString() : null,
    moonriseLocal: moonriseDate ? formatTimeInTimezone(moonriseDate, location.timezone) : null,
    moonsetLocal: moonsetDate ? formatTimeInTimezone(moonsetDate, location.timezone) : null,
    vara,
    tithi: {
      index: tithiIndex,
      number: (tithiIndex % 15) + 1,
      name: tithiInfo.name,
      hindi: tithiInfo.hindi,
      paksha,
      pakshaHindi,
    },
    nakshatra: {
      index: nakshatraIndex,
      name: nakInfo.name,
      hindi: nakInfo.hindi,
      lord: nakInfo.lord,
      pada: moon.nakshatraPada,
    },
    yoga: { index: yogaIndex, name: yogaInfo.name, hindi: yogaInfo.hindi },
    karana: { halfTithiIndex, ...karanaInfo },
    chandraRashi: {
      index: moon.rashiIndex,
      sanskrit: moon.rashiEnglish,
      hindi: moon.rashiHindi,
      english: RASHIS[moon.rashiIndex].english,
    },
    suryaRashi: {
      index: sun.rashiIndex,
      sanskrit: sun.rashiEnglish,
      hindi: sun.rashiHindi,
      english: RASHIS[sun.rashiIndex].english,
    },
    moonPhasePercent,
    moonPhaseLabel,
    rahuKaal,
    yamaganda,
    gulikaKaal,
    abhijitMuhurat,
    transitions,
    planetaryHoras,
    planets: planetData.planets,
  };
}
