import { PlanetaryPosition } from './ephemeris_engine';
import { PLANETARY_DIGNITY_RULES } from '../rules/astrology_rules';

export interface HousePlacement {
  planet: string;
  hindiName: string;
  rashiIndex: number;
  rashiName: string;
  rashiHindi: string;
  houseFromMoon: number; // 1..12 whole-sign house
  aspectedHouses: number[]; // Houses aspected by this planet (1..12)
  conjunctPlanets: string[];
  isRetrograde: boolean;
}

export function computeWholeSignHouse(planetRashiIndex: number, baseMoonRashiIndex: number): number {
  return ((planetRashiIndex - baseMoonRashiIndex + 12) % 12) + 1;
}

export function evaluateHousesForRashi(
  baseMoonRashiIndex: number,
  planets: PlanetaryPosition[]
): HousePlacement[] {
  return planets.map((p) => {
    const houseFromMoon = computeWholeSignHouse(p.rashiIndex, baseMoonRashiIndex);
    const rules = PLANETARY_DIGNITY_RULES[p.planet];
    const aspectOffsets = rules?.specialAspects || [7];
    const aspectedHouses = aspectOffsets.map((offset) => ((houseFromMoon - 1 + (offset - 1)) % 12) + 1);
    const conjunctPlanets = planets
      .filter((other) => other.planet !== p.planet && other.rashiIndex === p.rashiIndex)
      .map((other) => other.planet);

    return {
      planet: p.planet,
      hindiName: p.hindiName,
      rashiIndex: p.rashiIndex,
      rashiName: p.rashiEnglish,
      rashiHindi: p.rashiHindi,
      houseFromMoon,
      aspectedHouses,
      conjunctPlanets,
      isRetrograde: p.isRetrograde,
    };
  });
}
