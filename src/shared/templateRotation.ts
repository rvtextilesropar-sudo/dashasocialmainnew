import {
  resolveTemplateBackdropKey,
  resolveVideoTemplate,
  TEMPLATE_LIST,
  VideoTemplateConfig,
  VideoTemplateId,
} from './videoDesignSystem';

export type TemplateRotationPool = 'all' | 'light' | 'dark' | 'lord';

export type KeptLordKey = 'ganesh' | 'laxmi' | 'hanuman' | 'vishnu' | 'brahma' | 'shera_wali';

export const KEPT_LORD_OPTIONS: ReadonlyArray<{
  key: KeptLordKey;
  label: string;
  hindiLabel: string;
}> = [
  { key: 'ganesh', label: 'Lord Ganesh', hindiLabel: 'श्री गणेश जी' },
  { key: 'laxmi', label: 'Goddess Laxmi', hindiLabel: 'माँ लक्ष्मी' },
  { key: 'hanuman', label: 'Lord Hanuman', hindiLabel: 'श्री हनुमान जी' },
  { key: 'vishnu', label: 'Lord Vishnu', hindiLabel: 'श्री विष्णु जी' },
  { key: 'brahma', label: 'Lord Brahma', hindiLabel: 'श्री ब्रह्मा जी' },
  { key: 'shera_wali', label: 'Maa Shera Wali', hindiLabel: 'माँ शेरा वाली' },
];

export const KEPT_LORD_KEY_SET: ReadonlySet<string> = new Set(KEPT_LORD_OPTIONS.map((l) => l.key));

export interface TemplateRotationConfig {
  enabled: boolean;
  pool: TemplateRotationPool;
  lordKey: 'all' | KeptLordKey;
  avoidSameDayRepeats: boolean;
  avoidPreviousDayStreak: boolean;
}

export const DEFAULT_TEMPLATE_ROTATION: TemplateRotationConfig = {
  enabled: true,
  pool: 'all',
  lordKey: 'all',
  avoidSameDayRepeats: true,
  avoidPreviousDayStreak: true,
};

export interface RotatedTemplatePick {
  template: VideoTemplateConfig;
  reason: string;
  poolSize: number;
  poolLabel: string;
  backdropKey: string;
  themeTone: 'light' | 'dark';
  exhaustedPoolReset: boolean;
}

/**
 * Pure JS deterministic 53-bit hash (safe in both browser and Node runtimes).
 */
function hashSeed53(input: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * Normalize partial/untrusted rotation settings cleanly into a valid config.
 */
export function normalizeTemplateRotationConfig(
  input?: Partial<TemplateRotationConfig> | null
): TemplateRotationConfig {
  const pool: TemplateRotationPool =
    input?.pool === 'light' || input?.pool === 'dark' || input?.pool === 'lord' ? input.pool : 'all';
  const rawLord = input?.lordKey;
  const lordKey: 'all' | KeptLordKey =
    rawLord && KEPT_LORD_KEY_SET.has(rawLord) ? (rawLord as KeptLordKey) : 'all';
  return {
    enabled: typeof input?.enabled === 'boolean' ? input.enabled : DEFAULT_TEMPLATE_ROTATION.enabled,
    pool,
    lordKey,
    avoidSameDayRepeats:
      typeof input?.avoidSameDayRepeats === 'boolean'
        ? input.avoidSameDayRepeats
        : DEFAULT_TEMPLATE_ROTATION.avoidSameDayRepeats,
    avoidPreviousDayStreak:
      typeof input?.avoidPreviousDayStreak === 'boolean'
        ? input.avoidPreviousDayStreak
        : DEFAULT_TEMPLATE_ROTATION.avoidPreviousDayStreak,
  };
}

export function getRotationPoolLabel(config: TemplateRotationConfig): string {
  const norm = normalizeTemplateRotationConfig(config);
  if (norm.pool === 'light') {
    return norm.lordKey !== 'all' ? `Light · ${norm.lordKey}` : 'Light Templates (36)';
  }
  if (norm.pool === 'dark') {
    return norm.lordKey !== 'all' ? `Gold/Dark · ${norm.lordKey}` : 'Gold/Dark Templates (36)';
  }
  if (norm.pool === 'lord') {
    const found = KEPT_LORD_OPTIONS.find((l) => l.key === norm.lordKey);
    return found ? `${found.label} Only (12)` : 'All 6 Lords (72)';
  }
  if (norm.lordKey !== 'all') {
    const found = KEPT_LORD_OPTIONS.find((l) => l.key === norm.lordKey);
    return found ? `${found.label} (12)` : 'All 72 Templates';
  }
  return 'All 72 Templates';
}

/**
 * Returns the eligible template pool strictly from the 72 kept 6-lord designs.
 */
export function getEligibleTemplatesForRotation(
  rawConfig?: Partial<TemplateRotationConfig> | null
): VideoTemplateConfig[] {
  const config = normalizeTemplateRotationConfig(rawConfig);
  const kept = TEMPLATE_LIST.filter((t) => KEPT_LORD_KEY_SET.has(t.deityKey));

  let filtered = kept;
  if (config.pool === 'light') {
    filtered = filtered.filter((t) => t.colors.isLightTheme);
  } else if (config.pool === 'dark') {
    filtered = filtered.filter((t) => !t.colors.isLightTheme);
  }

  if (config.lordKey !== 'all') {
    const byLord = filtered.filter((t) => t.deityKey === config.lordKey);
    if (byLord.length > 0) {
      filtered = byLord;
    }
  }

  // Defensive fallback — never return empty pool
  return filtered.length > 0 ? filtered : kept;
}

/**
 * Picks a smart rotated template deterministically from the configured pool while
 * avoiding same-day repeats until the entire pool is exhausted, and optionally
 * avoiding the previous day's last-used template to prevent back-to-back streaks.
 */
export function pickRotatedTemplate(params: {
  config?: Partial<TemplateRotationConfig> | null;
  seedKey: string;
  usedIdsToday?: Set<string>;
  previousDayLastId?: string | null;
  fallbackTemplateId?: VideoTemplateId | string;
}): RotatedTemplatePick {
  const config = normalizeTemplateRotationConfig(params.config);
  const pool = getEligibleTemplatesForRotation(config);
  const poolLabel = getRotationPoolLabel(config);

  if (!config.enabled) {
    const fallback = resolveVideoTemplate(params.fallbackTemplateId || 'vedic_broadcast_reel');
    if (params.usedIdsToday) {
      params.usedIdsToday.add(fallback.id);
    }
    return {
      template: fallback,
      reason: `Rotation off — using fixed default template #${fallback.code} (${fallback.name}).`,
      poolSize: 1,
      poolLabel: 'Fixed Default',
      backdropKey: resolveTemplateBackdropKey(fallback),
      themeTone: fallback.colors.isLightTheme ? 'light' : 'dark',
      exhaustedPoolReset: false,
    };
  }

  let candidates = pool;
  let exhaustedPoolReset = false;

  if (config.avoidSameDayRepeats && params.usedIdsToday && params.usedIdsToday.size > 0) {
    const fresh = pool.filter((t) => !params.usedIdsToday!.has(t.id));
    if (fresh.length > 0) {
      candidates = fresh;
    } else {
      exhaustedPoolReset = true;
      candidates = pool;
    }
  }

  if (config.avoidPreviousDayStreak && params.previousDayLastId && candidates.length > 1) {
    const withoutPrev = candidates.filter((t) => t.id !== params.previousDayLastId);
    if (withoutPrev.length > 0) {
      candidates = withoutPrev;
    }
  }

  // Prefer rotating lords cleanly when multiple lords exist in remaining candidates
  let lordBalancedCandidates = candidates;
  if (params.usedIdsToday && params.usedIdsToday.size > 0 && config.lordKey === 'all') {
    const usedLordsCount = new Map<string, number>();
    for (const usedId of params.usedIdsToday) {
      const t = pool.find((item) => item.id === usedId);
      if (t) {
        usedLordsCount.set(t.deityKey, (usedLordsCount.get(t.deityKey) || 0) + 1);
      }
    }
    if (usedLordsCount.size > 0) {
      let minCount = Infinity;
      for (const c of candidates) {
        const cnt = usedLordsCount.get(c.deityKey) || 0;
        if (cnt < minCount) minCount = cnt;
      }
      const leastUsedLord = candidates.filter((c) => (usedLordsCount.get(c.deityKey) || 0) === minCount);
      if (leastUsedLord.length > 0) {
        lordBalancedCandidates = leastUsedLord;
      }
    }
  }

  const pickIndex = hashSeed53(`${params.seedKey}|pool:${config.pool}|lord:${config.lordKey}`) % lordBalancedCandidates.length;
  const chosen = lordBalancedCandidates[pickIndex];

  if (params.usedIdsToday) {
    params.usedIdsToday.add(chosen.id);
  }

  const themeTone: 'light' | 'dark' = chosen.colors.isLightTheme ? 'light' : 'dark';
  const backdropKey = resolveTemplateBackdropKey(chosen);
  const usedCountAfter = params.usedIdsToday ? params.usedIdsToday.size : 1;

  const reasonParts: string[] = [
    `Picked #${chosen.code} (${chosen.deityName} · ${themeTone === 'light' ? 'Light' : 'Gold/Dark'}) from ${poolLabel}`,
  ];
  if (exhaustedPoolReset) {
    reasonParts.push('pool exhausted so cycle reset');
  } else if (config.avoidSameDayRepeats) {
    reasonParts.push(`unique #${usedCountAfter}/${pool.length} today`);
  }
  if (config.lordKey === 'all' && lordBalancedCandidates.length < candidates.length) {
    reasonParts.push('balanced lord variety');
  }

  return {
    template: chosen,
    reason: `${reasonParts.join(' · ')}.`,
    poolSize: pool.length,
    poolLabel,
    backdropKey,
    themeTone,
    exhaustedPoolReset,
  };
}

/**
 * Re-rolls a single item's template, avoiding the current design and any other active same-day designs.
 */
export function rerollTemplate(params: {
  config?: Partial<TemplateRotationConfig> | null;
  currentTemplateId: string;
  excludeIds?: Iterable<string>;
  nonce: string;
}): RotatedTemplatePick {
  const config = normalizeTemplateRotationConfig(params.config);
  const pool = getEligibleTemplatesForRotation(config);
  const poolLabel = getRotationPoolLabel(config);
  const excluded = new Set<string>(params.excludeIds ? Array.from(params.excludeIds) : []);
  excluded.add(params.currentTemplateId);

  let candidates = pool.filter((t) => !excluded.has(t.id));
  let exhaustedPoolReset = false;
  if (candidates.length === 0) {
    candidates = pool.filter((t) => t.id !== params.currentTemplateId);
    exhaustedPoolReset = true;
  }
  if (candidates.length === 0) {
    candidates = pool;
  }

  const pickIndex = hashSeed53(`reroll|${params.currentTemplateId}|${params.nonce}`) % candidates.length;
  const chosen = candidates[pickIndex];
  const themeTone: 'light' | 'dark' = chosen.colors.isLightTheme ? 'light' : 'dark';
  const backdropKey = resolveTemplateBackdropKey(chosen);

  return {
    template: chosen,
    reason: `Re-rolled to #${chosen.code} (${chosen.deityName} · ${themeTone === 'light' ? 'Light' : 'Gold/Dark'}) from ${poolLabel}${exhaustedPoolReset ? ' · cycled pool' : ''}.`,
    poolSize: pool.length,
    poolLabel,
    backdropKey,
    themeTone,
    exhaustedPoolReset,
  };
}

export function getRotationPoolSummary(): {
  total: number;
  light: number;
  dark: number;
  perLord: Record<KeptLordKey, number>;
} {
  const kept = TEMPLATE_LIST.filter((t) => KEPT_LORD_KEY_SET.has(t.deityKey));
  const perLord: Record<KeptLordKey, number> = {
    ganesh: 0,
    laxmi: 0,
    hanuman: 0,
    vishnu: 0,
    brahma: 0,
    shera_wali: 0,
  };
  let light = 0;
  let dark = 0;
  for (const t of kept) {
    if (t.colors.isLightTheme) light++;
    else dark++;
    if (t.deityKey in perLord) {
      perLord[t.deityKey as KeptLordKey]++;
    }
  }
  return { total: kept.length, light, dark, perLord };
}
