import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { config } from '../config';
import { calculateAllPlanetaryPositions, computeLahiriAyanamsa } from './ephemeris_engine';

export type EphemerisBackendName = 'swisseph' | 'astronomy_engine';

export interface EphemerisBackendStatus {
  requested: 'auto' | 'swisseph' | 'astronomy_engine';
  activeBackend: EphemerisBackendName;
  swissephInstalled: boolean;
  ephemerisFilesFound: string[];
  ephemerisDir: string;
  ayanamsaSystem: 'LAHIRI_CHITRAPAKSHA';
  licenseNotice: string;
  validationNotes: string;
}

interface SwissEphModule {
  SE_SIDM_LAHIRI: number;
  SE_SUN: number;
  SE_MOON: number;
  SE_MERCURY: number;
  SE_VENUS: number;
  SE_MARS: number;
  SE_JUPITER: number;
  SE_SATURN: number;
  SE_TRUE_NODE: number;
  SE_MEAN_NODE: number;
  SEFLG_SWIEPH: number;
  SEFLG_MOSEPH: number;
  SEFLG_SIDEREAL: number;
  SEFLG_SPEED: number;
  swe_set_ephe_path: (ephePath: string) => void;
  swe_set_sid_mode: (sidMode: number, t0: number, ayanT0: number) => void;
  swe_julday: (year: number, month: number, day: number, hour: number, gregflag: number) => number;
  swe_calc_ut: (
    jd: number,
    ipl: number,
    iflag: number
  ) => { longitude: number; latitude: number; distance: number; longitudeSpeed: number; error?: string };
  swe_get_ayanamsa_ut: (jd: number) => number;
  SE_GREG_CAL: number;
}

const runtimeRequire = createRequire(import.meta.url);
let cachedSwissEph: SwissEphModule | null | undefined;

function tryLoadSwissEph(): SwissEphModule | null {
  if (cachedSwissEph !== undefined) return cachedSwissEph;
  try {
    // Dynamic runtime require via createRequire so ESM builds succeed when optional native swisseph addon is absent
    const mod = runtimeRequire('swisseph') as SwissEphModule;
    if (mod && typeof mod.swe_calc_ut === 'function') {
      if (fs.existsSync(config.ephemerisDir)) {
        mod.swe_set_ephe_path(config.ephemerisDir);
      }
      mod.swe_set_sid_mode(mod.SE_SIDM_LAHIRI, 0, 0);
      cachedSwissEph = mod;
      return mod;
    }
  } catch {
    // Optional native addon not installed or not yet compiled
  }
  cachedSwissEph = null;
  return null;
}

export function listEphemerisFiles(): string[] {
  if (!fs.existsSync(config.ephemerisDir)) return [];
  return fs
    .readdirSync(config.ephemerisDir)
    .filter((f) => f.endsWith('.se1') || f.endsWith('.se2'))
    .sort();
}

export function getEphemerisBackendStatus(): EphemerisBackendStatus {
  const swe = tryLoadSwissEph();
  const files = listEphemerisFiles();
  const requested = config.ephemerisBackend;

  let activeBackend: EphemerisBackendName = 'astronomy_engine';
  if (requested === 'swisseph' && swe) activeBackend = 'swisseph';
  else if (requested === 'auto' && swe && files.length > 0) activeBackend = 'swisseph';

  return {
    requested,
    activeBackend,
    swissephInstalled: Boolean(swe),
    ephemerisFilesFound: files,
    ephemerisDir: config.ephemerisDir,
    ayanamsaSystem: 'LAHIRI_CHITRAPAKSHA',
    licenseNotice:
      activeBackend === 'swisseph'
        ? 'Swiss Ephemeris active — requires AGPL-3.0 open-source compliance OR Astrodienst Professional License for closed-source commercial deployment.'
        : 'Using MIT-licensed astronomy-engine (VSOP87/ELP2000 + Lahiri Chitrapaksha). Install optional swisseph addon + .se1 files in storage/ephemeris after confirming AGPL/Commercial license.',
    validationNotes:
      activeBackend === 'swisseph'
        ? `Native Swiss Ephemeris loaded with ${files.length} .se1 file(s).`
        : swe
          ? 'swisseph native addon is installed, awaiting .se1 files in ephemerisDir (currently using astronomy-engine fallback).'
          : 'swisseph native addon not installed in this container; validated astronomy-engine backend is active with Lahiri precession & nutation.',
  };
}

export interface EphemerisCrossCheckResult {
  dateUtc: string;
  activeBackend: EphemerisBackendName;
  lahiriAyanamsaAstroEngine: number;
  lahiriAyanamsaSwissEph: number | null;
  ayanamsaDiffArcsec: number | null;
  planetsCompared: Array<{
    planet: string;
    astroEngineLon: number;
    swissEphLon: number | null;
    diffArcsec: number | null;
  }>;
  status: 'swisseph_verified' | 'astronomy_engine_only';
}

export function runEphemerisCrossValidation(dateUtc = new Date()): EphemerisCrossCheckResult {
  const astroAyan = computeLahiriAyanamsa(dateUtc);
  const astroPlanets = calculateAllPlanetaryPositions(dateUtc, 'true').planets;
  const swe = tryLoadSwissEph();

  if (!swe) {
    return {
      dateUtc: dateUtc.toISOString(),
      activeBackend: 'astronomy_engine',
      lahiriAyanamsaAstroEngine: Number(astroAyan.toFixed(6)),
      lahiriAyanamsaSwissEph: null,
      ayanamsaDiffArcsec: null,
      planetsCompared: astroPlanets.map((p) => ({
        planet: p.planet,
        astroEngineLon: Number(p.siderealLongitude.toFixed(5)),
        swissEphLon: null,
        diffArcsec: null,
      })),
      status: 'astronomy_engine_only',
    };
  }

  const jd = swe.swe_julday(
    dateUtc.getUTCFullYear(),
    dateUtc.getUTCMonth() + 1,
    dateUtc.getUTCDate(),
    dateUtc.getUTCHours() + dateUtc.getUTCMinutes() / 60 + dateUtc.getUTCSeconds() / 3600,
    swe.SE_GREG_CAL
  );
  const files = listEphemerisFiles();
  const baseFlag = (files.length > 0 ? swe.SEFLG_SWIEPH : swe.SEFLG_MOSEPH) | swe.SEFLG_SIDEREAL | swe.SEFLG_SPEED;
  const sweAyan = swe.swe_get_ayanamsa_ut(jd);
  const bodyMap: Record<string, number> = {
    Sun: swe.SE_SUN,
    Moon: swe.SE_MOON,
    Mars: swe.SE_MARS,
    Mercury: swe.SE_MERCURY,
    Jupiter: swe.SE_JUPITER,
    Venus: swe.SE_VENUS,
    Saturn: swe.SE_SATURN,
    Rahu: swe.SE_TRUE_NODE,
  };

  const compared = astroPlanets.map((p) => {
    const id = bodyMap[p.planet];
    if (id === undefined) {
      // Ketu is exact opposite of Rahu
      const rahuRes = swe.swe_calc_ut(jd, swe.SE_TRUE_NODE, baseFlag);
      const ketuLon = (rahuRes.longitude + 180) % 360;
      const diff = Math.abs((((p.siderealLongitude - ketuLon) + 540) % 360) - 180) * 3600;
      return {
        planet: p.planet,
        astroEngineLon: Number(p.siderealLongitude.toFixed(5)),
        swissEphLon: Number(ketuLon.toFixed(5)),
        diffArcsec: Number(diff.toFixed(2)),
      };
    }
    const res = swe.swe_calc_ut(jd, id, baseFlag);
    const diff = Math.abs((((p.siderealLongitude - res.longitude) + 540) % 360) - 180) * 3600;
    return {
      planet: p.planet,
      astroEngineLon: Number(p.siderealLongitude.toFixed(5)),
      swissEphLon: Number(res.longitude.toFixed(5)),
      diffArcsec: Number(diff.toFixed(2)),
    };
  });

  return {
    dateUtc: dateUtc.toISOString(),
    activeBackend: getEphemerisBackendStatus().activeBackend,
    lahiriAyanamsaAstroEngine: Number(astroAyan.toFixed(6)),
    lahiriAyanamsaSwissEph: Number(sweAyan.toFixed(6)),
    ayanamsaDiffArcsec: Number((Math.abs(astroAyan - sweAyan) * 3600).toFixed(2)),
    planetsCompared: compared,
    status: 'swisseph_verified',
  };
}

export function getEphemerisStorageDirHint(): string {
  return path.relative(process.cwd(), config.ephemerisDir) || config.ephemerisDir;
}
