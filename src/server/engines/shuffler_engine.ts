import crypto from 'crypto';

/**
 * Computes a deterministic 32-bit integer seed from:
 * SHA256(content_date + location_id + content_type + zodiac_id + ruleset_version)
 */
export function buildDeterministicSeed(params: {
  contentDate: string;
  locationId: string;
  contentType: string;
  zodiacOrNumber: string;
  rulesetVersion: string;
}): string {
  const raw = `${params.contentDate}|${params.locationId}|${params.contentType}|${params.zodiacOrNumber}|${params.rulesetVersion}`;
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

/**
 * Mulberry32 deterministic PRNG seeded from a SHA-256 hex digest.
 * Never uses Math.random().
 */
export function createSeededRng(hexSeed: string): () => number {
  let state = parseInt(hexSeed.slice(0, 8), 16) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically ranks/orders candidates given a SHA-256 seed.
 */
export function deterministicRank<T>(items: T[], hexSeed: string): T[] {
  const rng = createSeededRng(hexSeed);
  const scored = items.map((item) => ({ item, rank: rng() }));
  scored.sort((a, b) => a.rank - b.rank);
  return scored.map((s) => s.item);
}
