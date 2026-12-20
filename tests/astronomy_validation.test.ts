import assert from 'node:assert/strict';
import test from 'node:test';
import * as Astronomy from 'astronomy-engine';
import {
  calculateAllPlanetaryPositions,
  computeLahiriAyanamsa,
  GeoLocation,
  getSiderealPosition,
  normalizeAngle,
  signedAngleDiff,
} from '../src/server/engines/ephemeris_engine';
import {
  calculateDailyPanchang,
  getLocalMidnightUtc,
  getNextDateString,
  mapKaranaFromHalfTithi,
} from '../src/server/engines/panchang_engine';

const LOCATIONS: Record<string, GeoLocation> = {
  ludhiana: {
    id: 'ludhiana-in',
    name: 'Ludhiana',
    state: 'Punjab',
    country: 'India',
    latitude: 30.900965,
    longitude: 75.857277,
    elevation: 247,
    timezone: 'Asia/Kolkata',
  },
  varanasi: {
    id: 'varanasi-in',
    name: 'Varanasi',
    state: 'Uttar Pradesh',
    country: 'India',
    latitude: 25.317645,
    longitude: 82.973914,
    elevation: 81,
    timezone: 'Asia/Kolkata',
  },
  london: {
    id: 'london-uk',
    name: 'London',
    state: 'England',
    country: 'United Kingdom',
    latitude: 51.507351,
    longitude: -0.127758,
    elevation: 11,
    timezone: 'Europe/London',
  },
  newYork: {
    id: 'new-york-us',
    name: 'New York',
    state: 'New York',
    country: 'United States',
    latitude: 40.712775,
    longitude: -74.005973,
    elevation: 10,
    timezone: 'America/New_York',
  },
};

// 32 deterministic dates spanning 2025–2027, solstices, equinoxes, Makar Sankranti, DST boundaries, and lunar extremes
const SEASONAL_32_DATES: Array<{ date: string; location: GeoLocation; note: string }> = [
  { date: '2025-01-14', location: LOCATIONS.ludhiana, note: 'Makar Sankranti window' },
  { date: '2025-02-12', location: LOCATIONS.varanasi, note: 'Magha Purnima window' },
  { date: '2025-03-09', location: LOCATIONS.newYork, note: 'US Spring DST forward transition' },
  { date: '2025-03-20', location: LOCATIONS.ludhiana, note: 'Vernal Equinox 2025' },
  { date: '2025-03-30', location: LOCATIONS.london, note: 'UK Spring DST forward transition' },
  { date: '2025-04-14', location: LOCATIONS.ludhiana, note: 'Mesha Sankranti / Vaisakhi window' },
  { date: '2025-05-12', location: LOCATIONS.varanasi, note: 'Buddha Purnima window' },
  { date: '2025-06-21', location: LOCATIONS.ludhiana, note: 'Summer Solstice 2025' },
  { date: '2025-07-10', location: LOCATIONS.ludhiana, note: 'Guru Purnima window' },
  { date: '2025-08-09', location: LOCATIONS.varanasi, note: 'Shravana Purnima' },
  { date: '2025-09-07', location: LOCATIONS.ludhiana, note: 'Bhadrapada Purnima' },
  { date: '2025-09-22', location: LOCATIONS.ludhiana, note: 'Autumnal Equinox 2025' },
  { date: '2025-10-21', location: LOCATIONS.ludhiana, note: 'Kartika Amavasya' },
  { date: '2025-10-26', location: LOCATIONS.london, note: 'UK Autumn DST fallback' },
  { date: '2025-11-02', location: LOCATIONS.newYork, note: 'US Autumn DST fallback' },
  { date: '2025-12-21', location: LOCATIONS.ludhiana, note: 'Winter Solstice 2025' },
  { date: '2026-01-03', location: LOCATIONS.ludhiana, note: 'Pausha Purnima' },
  { date: '2026-01-18', location: LOCATIONS.varanasi, note: 'Mauni Amavasya' },
  { date: '2026-02-17', location: LOCATIONS.ludhiana, note: 'Phalguna Amavasya' },
  { date: '2026-03-08', location: LOCATIONS.newYork, note: 'US Spring DST 2026' },
  { date: '2026-03-20', location: LOCATIONS.ludhiana, note: 'Vernal Equinox 2026' },
  { date: '2026-04-17', location: LOCATIONS.varanasi, note: 'Chaitra Amavasya' },
  { date: '2026-05-16', location: LOCATIONS.ludhiana, note: 'Adhika Jyeshtha transition' },
  { date: '2026-06-21', location: LOCATIONS.london, note: 'Summer Solstice 2026 (High Lat)' },
  { date: '2026-07-29', location: LOCATIONS.ludhiana, note: 'Ashadha Purnima' },
  { date: '2026-08-28', location: LOCATIONS.varanasi, note: 'Shravana Purnima 2026' },
  { date: '2026-09-23', location: LOCATIONS.ludhiana, note: 'Autumnal Equinox 2026' },
  { date: '2026-10-25', location: LOCATIONS.london, note: 'UK Autumn DST 2026' },
  { date: '2026-11-09', location: LOCATIONS.ludhiana, note: 'Deepavali / Kartika Amavasya 2026' },
  { date: '2026-12-18', location: LOCATIONS.ludhiana, note: 'Primary studio test date' },
  { date: '2026-12-21', location: LOCATIONS.ludhiana, note: 'Winter Solstice 2026' },
  { date: '2027-01-22', location: LOCATIONS.newYork, note: 'Pausha Purnima 2027' },
];

test('Astronomy dataset (32 seasonal dates): Sunrise/Sunset, Moonrise/Moonset clamping, Horas, Rahu Kaal, Yamaganda, Gulika, Abhijit', () => {
  assert.ok(SEASONAL_32_DATES.length >= 30);

  let moonriseNullCount = 0;
  let moonsetNullCount = 0;

  for (const entry of SEASONAL_32_DATES) {
    const p = calculateDailyPanchang(entry.date, entry.location, 'true');
    const dayStart = getLocalMidnightUtc(entry.date, entry.location.timezone).getTime();
    const dayEnd = getLocalMidnightUtc(getNextDateString(entry.date), entry.location.timezone).getTime();

    const sunriseMs = new Date(p.sunriseUtc).getTime();
    const sunsetMs = new Date(p.sunsetUtc).getTime();
    assert.ok(sunriseMs >= dayStart && sunriseMs < dayEnd, `${entry.date} ${entry.location.name}: sunrise inside local day`);
    assert.ok(sunsetMs > sunriseMs && sunsetMs < dayEnd, `${entry.date} ${entry.location.name}: sunset after sunrise`);

    // Moonrise / Moonset must either be strictly within [dayStart, dayEnd) or genuinely null
    if (p.moonriseUtc) {
      const mr = new Date(p.moonriseUtc).getTime();
      assert.ok(mr >= dayStart && mr < dayEnd, `${entry.date} ${entry.location.name}: moonrise outside local calendar window`);
    } else {
      moonriseNullCount++;
    }
    if (p.moonsetUtc) {
      const ms = new Date(p.moonsetUtc).getTime();
      assert.ok(ms >= dayStart && ms < dayEnd, `${entry.date} ${entry.location.name}: moonset outside local calendar window`);
    } else {
      moonsetNullCount++;
    }

    // 8 daytime eighth segments: Rahu Kaal, Yamaganda, Gulika strictly within [sunrise, sunset] and 1/8 day duration
    const dayDur = sunsetMs - sunriseMs;
    for (const [name, win] of [
      ['rahuKaal', p.rahuKaal],
      ['yamaganda', p.yamaganda],
      ['gulikaKaal', p.gulikaKaal],
    ] as const) {
      const ws = new Date(win.startUtc).getTime();
      const we = new Date(win.endUtc).getTime();
      assert.ok(ws >= sunriseMs - 1 && we <= sunsetMs + 1, `${entry.date} ${name} must fall in daytime`);
      assert.ok(Math.abs(we - ws - dayDur / 8) < 1000, `${entry.date} ${name} must equal 1/8th of daytime`);
    }

    // Abhijit Muhurat centered at solar noon (sunrise + sunset)/2 and 1/15th daytime duration
    const solarNoonMs = (sunriseMs + sunsetMs) / 2;
    const abhStart = new Date(p.abhijitMuhurat.startUtc).getTime();
    const abhEnd = new Date(p.abhijitMuhurat.endUtc).getTime();
    const abhMid = (abhStart + abhEnd) / 2;
    assert.ok(Math.abs(abhMid - solarNoonMs) < 1000, `${entry.date} Abhijit midpoint matches solar noon`);
    assert.ok(Math.abs(abhEnd - abhStart - dayDur / 15) < 1000, `${entry.date} Abhijit equals 1/15th of daytime`);
    if (p.vara.index === 3) {
      assert.equal(p.abhijitMuhurat.available, false, 'Wednesday must flag Abhijit Muhurat caution');
    } else {
      assert.equal(p.abhijitMuhurat.available, true);
    }

    // Planetary Horas: 24 contiguous slots, first Hora planet equals Vara ruler
    assert.equal(p.planetaryHoras.length, 24);
    assert.equal(p.planetaryHoras[0].planet, p.vara.ruler);
    assert.equal(p.planetaryHoras[0].startUtc, p.sunriseUtc);
    assert.equal(p.planetaryHoras[11].endUtc, p.sunsetUtc);
    assert.equal(p.planetaryHoras[12].startUtc, p.sunsetUtc);
    for (let i = 1; i < 24; i++) {
      assert.equal(p.planetaryHoras[i].startUtc, p.planetaryHoras[i - 1].endUtc);
    }

    // Nakshatra & Pada bounds
    assert.ok(p.nakshatra.index >= 0 && p.nakshatra.index < 27);
    assert.ok(p.nakshatra.pada >= 1 && p.nakshatra.pada <= 4);
    assert.ok(p.tithi.index >= 0 && p.tithi.index < 30);
    assert.ok(p.yoga.index >= 0 && p.yoga.index < 27);
    assert.equal(p.karana.name, mapKaranaFromHalfTithi(p.karana.halfTithiIndex).name);
  }

  // Across 32 dates across ~2 years, at least 1 date naturally skips moonrise or moonset on a local calendar day
  assert.ok(
    moonriseNullCount + moonsetNullCount >= 1,
    `Expected at least one lunar skip day across 32 dates (got rise=${moonriseNullCount}, set=${moonsetNullCount})`
  );
});

test('Astronomy validation: Equinoxes/Solstices solar tropical longitudes match Astronomy.Seasons & Lahiri precession', () => {
  const seasons2026 = Astronomy.Seasons(2026);
  const targets: Array<[Date, number, string]> = [
    [seasons2026.mar_equinox.date, 0, '2026 Vernal Equinox'],
    [seasons2026.jun_solstice.date, 90, '2026 Summer Solstice'],
    [seasons2026.sep_equinox.date, 180, '2026 Autumnal Equinox'],
    [seasons2026.dec_solstice.date, 270, '2026 Winter Solstice'],
  ];

  for (const [instant, expectedTropLon, label] of targets) {
    const sunPos = getSiderealPosition('Sun', instant, 'true');
    const diff = Math.abs(signedAngleDiff(sunPos.tropical, expectedTropLon));
    assert.ok(diff < 0.05, `${label}: expected tropical Sun ${expectedTropLon} deg, got ${sunPos.tropical.toFixed(4)} deg`);
  }

  // Lahiri Ayanamsa IAU precession rate verification (~50.29"/year between 2025 and 2027)
  const a2025 = computeLahiriAyanamsa(new Date('2025-01-01T00:00:00Z'));
  const a2027 = computeLahiriAyanamsa(new Date('2027-01-01T00:00:00Z'));
  const deltaDeg = a2027 - a2025;
  // ~2 years * 50.29 arcsec/yr = ~100.58 arcsec = ~0.0279 deg (plus small nutation variance)
  assert.ok(deltaDeg > 0.01 && deltaDeg < 0.06, `Expected 2-yr Lahiri advance ~0.028 deg, got ${deltaDeg}`);
});

test('Astronomy validation: New Moon / Full Moon elongations & True vs Mean Lunar Node bounds', () => {
  // Search exact New Moon and Full Moon after 2026-06-01 via Astronomy.SearchMoonPhase
  const nm = Astronomy.SearchMoonPhase(0, new Date('2026-06-01T00:00:00Z'), 35)!;
  const fm = Astronomy.SearchMoonPhase(180, new Date('2026-06-01T00:00:00Z'), 35)!;
  assert.ok(nm && fm);

  const nmBefore = new Date(nm.date.getTime() - 10 * 60 * 1000);
  const sunNm = getSiderealPosition('Sun', nmBefore, 'true').sidereal;
  const moonNm = getSiderealPosition('Moon', nmBefore, 'true').sidereal;
  const elongNm = normalizeAngle(moonNm - sunNm);
  assert.ok(elongNm > 358 && elongNm < 360, `Just before New Moon must be in Tithi 30 Amavasya (~359°), got ${elongNm}`);

  const fmBefore = new Date(fm.date.getTime() - 10 * 60 * 1000);
  const sunFm = getSiderealPosition('Sun', fmBefore, 'true').sidereal;
  const moonFm = getSiderealPosition('Moon', fmBefore, 'true').sidereal;
  const elongFm = normalizeAngle(moonFm - sunFm);
  assert.ok(elongFm > 178 && elongFm < 180, `Just before Full Moon must be in Tithi 15 Purnima (~179°), got ${elongFm}`);

  // Compare True Node vs Mean Node across 12 months in 2026: difference is bounded (~<= 2.2 degrees)
  for (let m = 1; m <= 12; m++) {
    const dt = new Date(`2026-${String(m).padStart(2, '0')}-15T06:00:00Z`);
    const truePlanets = calculateAllPlanetaryPositions(dt, 'true');
    const meanPlanets = calculateAllPlanetaryPositions(dt, 'mean');
    const trueRahu = truePlanets.planets.find((p) => p.planet === 'Rahu')!;
    const meanRahu = meanPlanets.planets.find((p) => p.planet === 'Rahu')!;
    const nodeDiff = Math.abs(signedAngleDiff(trueRahu.siderealLongitude, meanRahu.siderealLongitude));
    assert.ok(nodeDiff <= 2.3, `Month ${m}: True vs Mean Rahu delta (${nodeDiff.toFixed(2)}°) exceeded 2.3°`);
    assert.ok(truePlanets.backend.includes('astronomy-engine'), 'Backend label must honestly name astronomy-engine');
  }
});

test('Astronomy validation: Exact Transition Boundary continuity (-2s is current, +2s is next)', () => {
  const sampleDates = ['2025-03-20', '2025-09-22', '2026-06-21', '2026-12-18'];
  for (const d of sampleDates) {
    const p = calculateDailyPanchang(d, LOCATIONS.ludhiana, 'true');
    for (const tr of p.transitions) {
      const endMs = new Date(tr.endUtc).getTime();
      const before = new Date(endMs - 2000);
      const after = new Date(endMs + 2000);

      if (tr.type === 'Nakshatra') {
        const idxB = Math.floor(getSiderealPosition('Moon', before, 'true').sidereal / (360 / 27)) % 27;
        const idxA = Math.floor(getSiderealPosition('Moon', after, 'true').sidereal / (360 / 27)) % 27;
        assert.notEqual(idxB, idxA, `${d} Nakshatra boundary did not switch across ${tr.endUtc}`);
      } else if (tr.type === 'Tithi') {
        const tB =
          Math.floor(
            normalizeAngle(getSiderealPosition('Moon', before, 'true').sidereal - getSiderealPosition('Sun', before, 'true').sidereal) /
              12
          ) % 30;
        const tA =
          Math.floor(
            normalizeAngle(getSiderealPosition('Moon', after, 'true').sidereal - getSiderealPosition('Sun', after, 'true').sidereal) /
              12
          ) % 30;
        assert.notEqual(tB, tA, `${d} Tithi boundary did not switch across ${tr.endUtc}`);
      }
    }
  }
});
