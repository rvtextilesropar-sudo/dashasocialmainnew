import * as Astronomy from 'astronomy-engine';

export type LunarNodeMode = 'true' | 'mean';

export interface GeoLocation {
  id: string;
  name: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
}

export interface PlanetaryPosition {
  planet: string;
  hindiName: string;
  tropicalLongitude: number;
  siderealLongitude: number;
  rashiIndex: number;
  rashiEnglish: string;
  rashiHindi: string;
  degreeInRashi: number;
  degreeFormatted: string;
  isRetrograde: boolean;
  speedDegPerDay: number;
  declination: number;
  nakshatraIndex: number;
  nakshatraName: string;
  nakshatraHindi: string;
  nakshatraPada: number;
}

export const RASHIS = [
  { index: 0, slug: 'mesh', english: 'Aries', hindi: 'मेष', sanskrit: 'Mesh', ruler: 'Mars', element: 'Fire' },
  { index: 1, slug: 'vrishabh', english: 'Taurus', hindi: 'वृषभ', sanskrit: 'Vrishabh', ruler: 'Venus', element: 'Earth' },
  { index: 2, slug: 'mithun', english: 'Gemini', hindi: 'मिथुन', sanskrit: 'Mithun', ruler: 'Mercury', element: 'Air' },
  { index: 3, slug: 'kark', english: 'Cancer', hindi: 'कर्क', sanskrit: 'Kark', ruler: 'Moon', element: 'Water' },
  { index: 4, slug: 'singh', english: 'Leo', hindi: 'सिंह', sanskrit: 'Singh', ruler: 'Sun', element: 'Fire' },
  { index: 5, slug: 'kanya', english: 'Virgo', hindi: 'कन्या', sanskrit: 'Kanya', ruler: 'Mercury', element: 'Earth' },
  { index: 6, slug: 'tula', english: 'Libra', hindi: 'तुला', sanskrit: 'Tula', ruler: 'Venus', element: 'Air' },
  { index: 7, slug: 'vrishchik', english: 'Scorpio', hindi: 'वृश्चिक', sanskrit: 'Vrishchik', ruler: 'Mars', element: 'Water' },
  { index: 8, slug: 'dhanu', english: 'Sagittarius', hindi: 'धनु', sanskrit: 'Dhanu', ruler: 'Jupiter', element: 'Fire' },
  { index: 9, slug: 'makar', english: 'Capricorn', hindi: 'मकर', sanskrit: 'Makar', ruler: 'Saturn', element: 'Earth' },
  { index: 10, slug: 'kumbh', english: 'Aquarius', hindi: 'कुंभ', sanskrit: 'Kumbh', ruler: 'Saturn', element: 'Air' },
  { index: 11, slug: 'meen', english: 'Pisces', hindi: 'मीन', sanskrit: 'Meen', ruler: 'Jupiter', element: 'Water' },
] as const;

export const NAKSHATRAS = [
  { index: 0, name: 'Ashwini', hindi: 'अश्विनी', lord: 'Ketu' },
  { index: 1, name: 'Bharani', hindi: 'भरणी', lord: 'Venus' },
  { index: 2, name: 'Krittika', hindi: 'कृत्तिका', lord: 'Sun' },
  { index: 3, name: 'Rohini', hindi: 'रोहिणी', lord: 'Moon' },
  { index: 4, name: 'Mrigashira', hindi: 'मृगशिरा', lord: 'Mars' },
  { index: 5, name: 'Ardra', hindi: 'आर्द्रा', lord: 'Rahu' },
  { index: 6, name: 'Punarvasu', hindi: 'पुनर्वसु', lord: 'Jupiter' },
  { index: 7, name: 'Pushya', hindi: 'पुष्य', lord: 'Saturn' },
  { index: 8, name: 'Ashlesha', hindi: 'अश्लेषा', lord: 'Mercury' },
  { index: 9, name: 'Magha', hindi: 'मघा', lord: 'Ketu' },
  { index: 10, name: 'Purva Phalguni', hindi: 'पूर्वा फाल्गुनी', lord: 'Venus' },
  { index: 11, name: 'Uttara Phalguni', hindi: 'उत्तरा फाल्गुनी', lord: 'Sun' },
  { index: 12, name: 'Hasta', hindi: 'हस्त', lord: 'Moon' },
  { index: 13, name: 'Chitra', hindi: 'चित्रा', lord: 'Mars' },
  { index: 14, name: 'Swati', hindi: 'स्वाति', lord: 'Rahu' },
  { index: 15, name: 'Vishakha', hindi: 'विशाखा', lord: 'Jupiter' },
  { index: 16, name: 'Anuradha', hindi: 'अनुराधा', lord: 'Saturn' },
  { index: 17, name: 'Jyeshtha', hindi: 'ज्येष्ठा', lord: 'Mercury' },
  { index: 18, name: 'Mula', hindi: 'मूल', lord: 'Ketu' },
  { index: 19, name: 'Purva Ashadha', hindi: 'पूर्वाषाढ़ा', lord: 'Venus' },
  { index: 20, name: 'Uttara Ashadha', hindi: 'उत्तराषाढ़ा', lord: 'Sun' },
  { index: 21, name: 'Shravana', hindi: 'श्रवण', lord: 'Moon' },
  { index: 22, name: 'Dhanishta', hindi: 'धनिष्ठा', lord: 'Mars' },
  { index: 23, name: 'Shatabhisha', hindi: 'शतभिषा', lord: 'Rahu' },
  { index: 24, name: 'Purva Bhadrapada', hindi: 'पूर्व भाद्रपद', lord: 'Jupiter' },
  { index: 25, name: 'Uttara Bhadrapada', hindi: 'उत्तर भाद्रपद', lord: 'Saturn' },
  { index: 26, name: 'Revati', hindi: 'रेवती', lord: 'Mercury' },
] as const;

export function normalizeAngle(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/**
 * Computes Lahiri (Chitrapaksha) Ayanamsa in degrees for a given Date.
 * Uses standard IAU precession from J2000.0 (2000-01-01T12:00:00Z):
 * At J2000.0, Lahiri Ayanamsa = 23° 51' 11.76" = 23.8532667°
 * Annual general precession in longitude ~ 50.28796195"/yr + quadratic term.
 * Also includes nutation in longitude approximation for true Lahiri alignment.
 */
export function computeLahiriAyanamsa(date: Date): number {
  const time = Astronomy.MakeTime(date);
  const t = time.tt / 36525.0; // Julian centuries since J2000.0
  // Standard Chitrapaksha / Lahiri ayanamsa polynomial (degrees)
  const meanAyanamsa = 23.85305556 + (5028.796195 * t + 1.1054348 * t * t) / 3600.0;
  // Nutation in longitude (degrees) using primary lunar node terms
  const omega = normalizeAngle(125.04452 - 1934.136261 * t) * (Math.PI / 180);
  const L = normalizeAngle(280.4665 + 36000.7698 * t) * (Math.PI / 180);
  const Lp = normalizeAngle(218.3165 + 481267.8813 * t) * (Math.PI / 180);
  const nutationArcsec = -17.20 * Math.sin(omega) - 1.32 * Math.sin(2 * L) - 0.23 * Math.sin(2 * Lp) + 0.21 * Math.sin(2 * omega);
  return meanAyanamsa + nutationArcsec / 3600.0;
}

export function formatDegMinSec(deg: number): string {
  const d = Math.floor(deg);
  const minFloat = (deg - d) * 60;
  const m = Math.floor(minFloat);
  const s = Math.round((minFloat - m) * 60);
  return `${String(d).padStart(2, '0')}° ${String(m).padStart(2, '0')}' ${String(s).padStart(2, '0')}"`;
}

/**
 * Computes tropical ecliptic longitude (degrees [0, 360)) and declination for Sun..Saturn.
 */
export function getTropicalBodyCoordinates(bodyName: string, date: Date): { longitude: number; declination: number } {
  const time = Astronomy.MakeTime(date);
  if (bodyName === 'Sun') {
    const sunPos = Astronomy.SunPosition(time);
    const eq = Astronomy.Equator(Astronomy.Body.Sun, time, new Astronomy.Observer(0, 0, 0), true, true);
    return { longitude: normalizeAngle(sunPos.elon), declination: eq.dec };
  }
  if (bodyName === 'Moon') {
    const moonEcl = Astronomy.EclipticGeoMoon(time);
    const eq = Astronomy.Equator(Astronomy.Body.Moon, time, new Astronomy.Observer(0, 0, 0), true, true);
    return { longitude: normalizeAngle(moonEcl.lon), declination: eq.dec };
  }
  const bodyMap: Record<string, Astronomy.Body> = {
    Mars: Astronomy.Body.Mars,
    Mercury: Astronomy.Body.Mercury,
    Jupiter: Astronomy.Body.Jupiter,
    Venus: Astronomy.Body.Venus,
    Saturn: Astronomy.Body.Saturn,
  };
  const body = bodyMap[bodyName];
  if (!body) {
    throw new Error(`Unsupported celestial body: ${bodyName}`);
  }
  const vec = Astronomy.GeoVector(body, time, true);
  const ecl = Astronomy.Ecliptic(vec);
  const eq = Astronomy.Equator(body, time, new Astronomy.Observer(0, 0, 0), true, true);
  return { longitude: normalizeAngle(ecl.elon), declination: eq.dec };
}

/**
 * Computes Lunar Ascending Node (Rahu) tropical longitude.
 * - Mean node: Meeus Chapter 47 polynomial.
 * - True node: Instantaneous osculating lunar orbital angular momentum vector cross ecliptic pole.
 */
export function getRahuTropicalLongitude(date: Date, nodeMode: LunarNodeMode = 'true'): number {
  const time = Astronomy.MakeTime(date);
  const t = time.tt / 36525.0;
  if (nodeMode === 'mean') {
    return normalizeAngle(125.04455501 - 1934.1361849 * t + 0.0020762 * t * t + (t * t * t) / 467410.0);
  }
  // True Node via finite-difference instantaneous Moon orbital plane normal in ecliptic frame
  const dtDays = 0.01; // 14.4 minutes
  const t1 = time.AddDays(-dtDays);
  const t2 = time.AddDays(dtDays);
  const m1 = Astronomy.GeoMoon(t1);
  const m2 = Astronomy.GeoMoon(t2);
  // Convert equatorial J2000 / true vectors to ecliptic using Astronomy.Ecliptic?
  // Better: compute ecliptic Cartesian coordinates from EclipticGeoMoon spherical coords
  const s1 = Astronomy.EclipticGeoMoon(t1);
  const s2 = Astronomy.EclipticGeoMoon(t2);
  const toVec = (lonDeg: number, latDeg: number, dist: number) => {
    const lon = (lonDeg * Math.PI) / 180;
    const lat = (latDeg * Math.PI) / 180;
    return [
      dist * Math.cos(lat) * Math.cos(lon),
      dist * Math.cos(lat) * Math.sin(lon),
      dist * Math.sin(lat),
    ];
  };
  const r1 = toVec(s1.lon, s1.lat, m1.Length());
  const r2 = toVec(s2.lon, s2.lat, m2.Length());
  // Angular momentum h = r1 x r2
  const hx = r1[1] * r2[2] - r1[2] * r2[1];
  const hy = r1[2] * r2[0] - r1[0] * r2[2];
  // Ascending node vector n = k x h = (-hy, hx, 0)
  const nodeLon = (Math.atan2(hx, -hy) * 180) / Math.PI;
  return normalizeAngle(nodeLon);
}

export function getSiderealPosition(
  planet: string,
  date: Date,
  nodeMode: LunarNodeMode = 'true'
): { tropical: number; sidereal: number; declination: number } {
  const ayanamsa = computeLahiriAyanamsa(date);
  if (planet === 'Rahu') {
    const tropical = getRahuTropicalLongitude(date, nodeMode);
    return { tropical, sidereal: normalizeAngle(tropical - ayanamsa), declination: 0 };
  }
  if (planet === 'Ketu') {
    const rahuTrop = getRahuTropicalLongitude(date, nodeMode);
    const tropical = normalizeAngle(rahuTrop + 180);
    return { tropical, sidereal: normalizeAngle(tropical - ayanamsa), declination: 0 };
  }
  const coords = getTropicalBodyCoordinates(planet, date);
  return {
    tropical: coords.longitude,
    sidereal: normalizeAngle(coords.longitude - ayanamsa),
    declination: coords.declination,
  };
}

const PLANET_METADATA: Array<{ name: string; hindi: string }> = [
  { name: 'Sun', hindi: 'सूर्य' },
  { name: 'Moon', hindi: 'चंद्र' },
  { name: 'Mars', hindi: 'मंगल' },
  { name: 'Mercury', hindi: 'बुध' },
  { name: 'Jupiter', hindi: 'गुरु' },
  { name: 'Venus', hindi: 'शुक्र' },
  { name: 'Saturn', hindi: 'शनि' },
  { name: 'Rahu', hindi: 'राहु' },
  { name: 'Ketu', hindi: 'केतु' },
];

export function signedAngleDiff(a: number, b: number): number {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export function calculateAllPlanetaryPositions(date: Date, nodeMode: LunarNodeMode = 'true'): {
  ayanamsa: number;
  backend: string;
  ephemerisVersion: string;
  nodeMode: LunarNodeMode;
  planets: PlanetaryPosition[];
} {
  const ayanamsa = computeLahiriAyanamsa(date);
  const dtHours = 2;
  const beforeDate = new Date(date.getTime() - dtHours * 3600 * 1000);
  const afterDate = new Date(date.getTime() + dtHours * 3600 * 1000);

  const planets: PlanetaryPosition[] = PLANET_METADATA.map(({ name, hindi }) => {
    const pos = getSiderealPosition(name, date, nodeMode);
    const posBefore = getSiderealPosition(name, beforeDate, nodeMode);
    const posAfter = getSiderealPosition(name, afterDate, nodeMode);

    const deltaDeg = signedAngleDiff(posAfter.sidereal, posBefore.sidereal);
    const speedDegPerDay = (deltaDeg / (2 * dtHours)) * 24;
    const isRetrograde = name !== 'Sun' && name !== 'Moon' && speedDegPerDay < 0;

    const rashiIndex = Math.floor(pos.sidereal / 30) % 12;
    const rashi = RASHIS[rashiIndex];
    const degreeInRashi = pos.sidereal % 30;

    const nakSpan = 360 / 27;
    const nakshatraIndex = Math.floor(pos.sidereal / nakSpan) % 27;
    const nakshatra = NAKSHATRAS[nakshatraIndex];
    const degInNak = pos.sidereal - nakshatraIndex * nakSpan;
    const nakshatraPada = Math.min(4, Math.floor(degInNak / (nakSpan / 4)) + 1);

    return {
      planet: name,
      hindiName: hindi,
      tropicalLongitude: Number(pos.tropical.toFixed(6)),
      siderealLongitude: Number(pos.sidereal.toFixed(6)),
      rashiIndex,
      rashiEnglish: rashi.sanskrit,
      rashiHindi: rashi.hindi,
      degreeInRashi: Number(degreeInRashi.toFixed(4)),
      degreeFormatted: formatDegMinSec(degreeInRashi),
      isRetrograde,
      speedDegPerDay: Number(speedDegPerDay.toFixed(5)),
      declination: Number(pos.declination.toFixed(4)),
      nakshatraIndex,
      nakshatraName: nakshatra.name,
      nakshatraHindi: nakshatra.hindi,
      nakshatraPada,
    };
  });

  return {
    ayanamsa: Number(ayanamsa.toFixed(6)),
    backend: 'astronomy-engine (VSOP87/ELP2000) + Lahiri Chitrapaksha',
    ephemerisVersion: 'astronomy-engine-2.1',
    nodeMode,
    planets,
  };
}
