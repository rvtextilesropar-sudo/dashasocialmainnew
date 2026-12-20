import { PlanetaryPosition, RASHIS, signedAngleDiff } from './ephemeris_engine';
import { DignityLevel, PLANETARY_DIGNITY_RULES } from '../rules/astrology_rules';

export interface PlanetDignityResult {
  planet: string;
  dignity: DignityLevel;
  dignityScore: number;
  isCombust: boolean;
  naturalNature: 'benefic' | 'malefic' | 'conditional';
  ruleId: string;
}

export function evaluatePlanetaryDignity(
  planetPos: PlanetaryPosition,
  sunPos: PlanetaryPosition
): PlanetDignityResult {
  const rules = PLANETARY_DIGNITY_RULES[planetPos.planet];
  if (!rules) {
    return {
      planet: planetPos.planet,
      dignity: 'neutral',
      dignityScore: 0,
      isCombust: false,
      naturalNature: 'conditional',
      ruleId: `DIG_${planetPos.planet.toUpperCase()}_DEFAULT`,
    };
  }

  let dignity: DignityLevel = 'neutral';
  let dignityScore = 0;

  const rashiIdx = planetPos.rashiIndex;
  const rashiRuler = RASHIS[rashiIdx].ruler;

  if (rules.exaltedSign === rashiIdx) {
    dignity = 'exalted';
    dignityScore = 10;
  } else if (rules.debilitatedSign === rashiIdx) {
    dignity = 'debilitated';
    dignityScore = -10;
  } else if (rules.ownSigns.includes(rashiIdx)) {
    dignity = 'own_sign';
    dignityScore = 8;
  } else if (rules.friends.includes(rashiRuler)) {
    dignity = 'friendly';
    dignityScore = 4;
  } else if (rules.enemies.includes(rashiRuler)) {
    dignity = 'enemy';
    dignityScore = -4;
  } else {
    dignity = 'neutral';
    dignityScore = 0;
  }

  let isCombust = false;
  if (rules.combustionOrbDeg !== null && planetPos.planet !== 'Sun') {
    const angularDist = Math.abs(signedAngleDiff(planetPos.siderealLongitude, sunPos.siderealLongitude));
    if (angularDist <= rules.combustionOrbDeg) {
      isCombust = true;
      dignityScore -= 3;
    }
  }

  return {
    planet: planetPos.planet,
    dignity,
    dignityScore,
    isCombust,
    naturalNature: rules.naturalNature,
    ruleId: `DIG_${planetPos.planet.toUpperCase()}_${dignity.toUpperCase()}${isCombust ? '_COMBUST' : ''}`,
  };
}
