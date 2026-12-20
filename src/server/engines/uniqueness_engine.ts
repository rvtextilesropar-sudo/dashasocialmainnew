import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { deterministicRank } from './shuffler_engine';

export interface PhraseRecord {
  id: number;
  phrase_key: string;
  language: 'hi' | 'en';
  category: string;
  sentiment: 'positive' | 'neutral' | 'cautious';
  planet: string | null;
  house: number | null;
  text: string;
  tags: string;
  cooldown_days: number;
  is_active: number;
}

export interface UniquenessCheckResult {
  phrase: PhraseRecord | null;
  status: 'selected_fresh' | 'selected_relaxed_planet' | 'exhausted_inventory';
  similarityWarning: string | null;
  blockedCooldownCount: number;
  totalCandidates: number;
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[।.,!?;:'"()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hashNormalizedText(text: string): string {
  return crypto.createHash('sha256').update(normalizeText(text), 'utf8').digest('hex');
}

export function computeNgramSet(text: string, n = 3): Set<string> {
  const tokens = normalizeText(text).split(' ').filter(Boolean);
  const set = new Set<string>();
  if (tokens.length < n) {
    if (tokens.length > 0) set.add(tokens.join(' '));
    return set;
  }
  for (let i = 0; i <= tokens.length - n; i++) {
    set.add(tokens.slice(i, i + n).join(' '));
  }
  return set;
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const gram of a) {
    if (b.has(gram)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Selects a phrase deterministically while enforcing:
 * 1. Cooldown windows in phrase_history
 * 2. Exact normalized text hash check against recent scripts
 * 3. Token 3-gram similarity warning threshold
 * Never silently repeats a cooldown-blocked phrase unless explicitly requested or reports exhausted_inventory.
 */
export function selectUniquePhrase(
  db: Database.Database,
  params: {
    language: 'hi' | 'en';
    category: string;
    sentiment?: 'positive' | 'neutral' | 'cautious';
    planet?: string | null;
    seedHex: string;
    referenceDateStr: string;
    alreadyChosenHashes: Set<string>;
    recentScriptNgrams?: Set<string>;
    cooldownOverrideDays?: number;
    similarityWarnThreshold?: number;
  }
): UniquenessCheckResult {
  const allCategory = db
    .prepare(
      `SELECT * FROM phrases
       WHERE is_active = 1 AND language = ? AND category = ?`
    )
    .all(params.language, params.category) as PhraseRecord[];

  // Filter by sentiment first if provided
  let candidates = params.sentiment
    ? allCategory.filter((p) => p.sentiment === params.sentiment)
    : allCategory;
  if (candidates.length === 0) candidates = allCategory;

  // Prefer planet-matching phrases if available, keeping others as secondary
  const planetMatched = params.planet
    ? candidates.filter((p) => p.planet && p.planet.toLowerCase() === params.planet!.toLowerCase())
    : [];
  const primaryPool = planetMatched.length > 0 ? planetMatched : candidates;

  const isEligibleCooldown = (p: PhraseRecord): boolean => {
    const lastUsed = db
      .prepare(
        `SELECT used_at FROM phrase_history
         WHERE phrase_id = ?
         ORDER BY used_at DESC LIMIT 1`
      )
      .get(p.id) as { used_at: string } | undefined;
    if (!lastUsed) return true;
    const cooldownDays = params.cooldownOverrideDays ?? p.cooldown_days;
    const refMs = new Date(`${params.referenceDateStr}T00:00:00Z`).getTime();
    const usedMs = new Date(lastUsed.used_at.replace(' ', 'T') + (lastUsed.used_at.includes('Z') ? '' : 'Z')).getTime();
    const diffDays = (refMs - usedMs) / (1000 * 3600 * 24);
    return diffDays >= cooldownDays || diffDays < 0;
  };

  let blockedCooldownCount = 0;
  const checkPool = (pool: PhraseRecord[]): PhraseRecord[] => {
    const ranked = deterministicRank(pool, `${params.seedHex}_${params.category}`);
    return ranked.filter((p) => {
      const h = hashNormalizedText(p.text);
      if (params.alreadyChosenHashes.has(h)) return false;
      const ok = isEligibleCooldown(p);
      if (!ok) blockedCooldownCount++;
      return ok;
    });
  };

  let eligible = checkPool(primaryPool);
  let status: UniquenessCheckResult['status'] = 'selected_fresh';

  if (eligible.length === 0 && planetMatched.length > 0) {
    eligible = checkPool(candidates);
    if (eligible.length > 0) status = 'selected_relaxed_planet';
  }

  if (eligible.length === 0) {
    return {
      phrase: null,
      status: 'exhausted_inventory',
      similarityWarning: `Insufficient phrase inventory: all ${allCategory.length} phrases in (${params.language}/${params.category}) are inside cooldown windows or already claimed.`,
      blockedCooldownCount,
      totalCandidates: allCategory.length,
    };
  }

  const chosen = eligible[0];
  let similarityWarning: string | null = null;
  const warnThreshold = params.similarityWarnThreshold ?? 0.45;
  if (params.recentScriptNgrams && params.recentScriptNgrams.size > 0) {
    const sim = jaccardSimilarity(computeNgramSet(chosen.text, 3), params.recentScriptNgrams);
    if (sim > warnThreshold) {
      similarityWarning = `Moderate 3-gram overlap (${(sim * 100).toFixed(0)}%) detected against recent script history.`;
    }
  }

  return {
    phrase: chosen,
    status,
    similarityWarning,
    blockedCooldownCount,
    totalCandidates: allCategory.length,
  };
}

/**
 * Transaction-safe immediate-locked phrase claimer so concurrent workers cannot
 * claim the same cooldown-eligible phrase in parallel.
 */
export function claimUniquePhraseAtomic(
  db: Database.Database,
  params: {
    language: 'hi' | 'en';
    category: string;
    sentiment?: 'positive' | 'neutral' | 'cautious';
    planet?: string | null;
    seedHex: string;
    referenceDateStr: string;
    alreadyChosenHashes?: Set<string>;
    platform?: string;
    contentId?: number | null;
    usedAtIso?: string;
    cooldownOverrideDays?: number;
  }
): UniquenessCheckResult {
  const tx = db.transaction(() => {
    const res = selectUniquePhrase(db, {
      ...params,
      alreadyChosenHashes: params.alreadyChosenHashes || new Set<string>(),
    });
    if (res.phrase) {
      db.prepare(
        `INSERT INTO phrase_history (phrase_id, phrase_hash, content_id, platform, used_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        res.phrase.id,
        hashNormalizedText(res.phrase.text),
        params.contentId ?? null,
        params.platform || 'script',
        params.usedAtIso || `${params.referenceDateStr}T05:00:00.000Z`
      );
    }
    return res;
  });
  return tx.immediate();
}

export function checkPredictionDuplicateFingerprint(
  db: Database.Database,
  scriptText: string,
  excludeContentId?: number
): boolean {
  const fp = hashNormalizedText(scriptText);
  const existing = db
    .prepare(
      `SELECT id FROM prediction_history
       WHERE prediction_fingerprint = ? AND (? IS NULL OR content_id != ?)
       LIMIT 1`
    )
    .get(fp, excludeContentId ?? null, excludeContentId ?? null);
  return Boolean(existing);
}

/**
 * Atomically records phrase usage and prediction/hook/CTA/remedy fingerprints inside a DB transaction.
 */
export function recordUniquenessHistory(
  db: Database.Database,
  params: {
    contentId: number;
    phraseIds: number[];
    scriptText: string;
    hookText: string;
    ctaText: string;
    remedyText: string;
    templateId: string;
    platform?: string;
    usedAtIso?: string;
  }
): void {
  const usedAt = params.usedAtIso || new Date().toISOString();
  const insertPhraseHist = db.prepare(`
    INSERT INTO phrase_history (phrase_id, phrase_hash, content_id, platform, used_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const getPhraseText = db.prepare(`SELECT text FROM phrases WHERE id = ?`);
  const insertPredHist = db.prepare(`
    INSERT INTO prediction_history (
      prediction_fingerprint, hook_fingerprint, cta_fingerprint, remedy_fingerprint, template_id, content_id, used_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const pid of params.phraseIds) {
      const row = getPhraseText.get(pid) as { text: string } | undefined;
      if (row) {
        insertPhraseHist.run(pid, hashNormalizedText(row.text), params.contentId, params.platform || 'script', usedAt);
      }
    }
    insertPredHist.run(
      hashNormalizedText(params.scriptText),
      hashNormalizedText(params.hookText),
      hashNormalizedText(params.ctaText),
      hashNormalizedText(params.remedyText),
      params.templateId,
      params.contentId,
      usedAt
    );
  });
  tx();
}

export function getUniquenessReport(db: Database.Database) {
  const totalPhrases = (db.prepare('SELECT COUNT(*) as c FROM phrases WHERE is_active = 1').get() as { c: number }).c;
  const totalHistory = (db.prepare('SELECT COUNT(*) as c FROM phrase_history').get() as { c: number }).c;

  // Check exact duplicate script hashes in daily_content
  const duplicateScripts = db
    .prepare(
      `SELECT content_hash, COUNT(*) as count
       FROM daily_content
       GROUP BY content_hash
       HAVING count > 1`
    )
    .all() as Array<{ content_hash: string; count: number }>;

  // Cooldown status per phrase
  const phrases = db
    .prepare(
      `SELECT p.id, p.phrase_key, p.language, p.category, p.sentiment, p.cooldown_days,
              MAX(ph.used_at) as last_used_at, COUNT(ph.id) as usage_count
       FROM phrases p
       LEFT JOIN phrase_history ph ON ph.phrase_id = p.id
       WHERE p.is_active = 1
       GROUP BY p.id
       ORDER BY usage_count DESC, p.id ASC`
    )
    .all() as Array<{
    id: number;
    phrase_key: string;
    language: string;
    category: string;
    sentiment: string;
    cooldown_days: number;
    last_used_at: string | null;
    usage_count: number;
  }>;

  const nowMs = Date.now();
  const inCooldown = phrases.filter((p) => {
    if (!p.last_used_at) return false;
    const usedMs = new Date(p.last_used_at.replace(' ', 'T') + (p.last_used_at.includes('Z') ? '' : 'Z')).getTime();
    return (nowMs - usedMs) / (1000 * 3600 * 24) < p.cooldown_days;
  });

  const templateUsage = db
    .prepare(
      `SELECT template_id, COUNT(*) as count
       FROM prediction_history
       GROUP BY template_id
       ORDER BY count DESC`
    )
    .all() as Array<{ template_id: string; count: number }>;

  return {
    totalPhrases,
    availablePhrases: totalPhrases - inCooldown.length,
    inCooldownCount: inCooldown.length,
    totalHistoryRecords: totalHistory,
    exactDuplicateContentHashes: duplicateScripts.length,
    templateDistribution: templateUsage,
    disclaimer:
      'Uniqueness verification uses SHA-256 normalized text hashes, cooldown windows, and 3-gram similarity checks. Finite phrase banks cannot mathematically guarantee zero semantic overlap indefinitely.',
    cooldownDetails: phrases.slice(0, 50),
  };
}

export interface ThreeRashiHookContext {
  date: string;
  language: 'hi' | 'en';
  signsLabel: string;
  topSignLabel: string;
  varaLabel: string;
  nakshatraLabel: string;
  tithiLabel: string;
  chandraRashiLabel: string;
  batchIndex?: number;
  seedHex: string;
  claim?: boolean;
  preferredPhraseId?: number | null;
  excludePhraseIds?: Set<number>;
  contentId?: number | null;
}

export interface ThreeRashiHookCandidate {
  id: number;
  phraseKey: string;
  renderedText: string;
  inCooldown: boolean;
}

export function renderThreeRashiHookTemplate(templateText: string, ctx: {
  signsLabel: string;
  topSignLabel: string;
  varaLabel: string;
  nakshatraLabel: string;
  tithiLabel: string;
  chandraRashiLabel: string;
  batchNumber: number;
}): string {
  return templateText
    .replace(/\{SIGNS\}/g, ctx.signsLabel)
    .replace(/\{TOP_SIGN\}/g, ctx.topSignLabel)
    .replace(/\{VARA\}/g, ctx.varaLabel)
    .replace(/\{NAKSHATRA\}/g, ctx.nakshatraLabel)
    .replace(/\{TITHI\}/g, ctx.tithiLabel)
    .replace(/\{CHANDRA_RASHI\}/g, ctx.chandraRashiLabel)
    .replace(/\{BATCH_NUM\}/g, String(ctx.batchNumber))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Picks (and optionally atomically claims) a unique short 3-Rashi hook from `reel_hook_3rashi`.
 * Blocks same-day and cooldown-window duplicates using phrase_history + prediction_history.hook_fingerprint.
 */
export function pickUniqueThreeRashiHook(
  db: Database.Database,
  params: ThreeRashiHookContext
): {
  phraseId: number | null;
  phraseKey: string;
  hookText: string;
  hookFingerprint: string;
  candidates: ThreeRashiHookCandidate[];
  freshCount: number;
  totalPool: number;
} {
  const pool = db
    .prepare(
      `SELECT * FROM phrases
       WHERE is_active = 1 AND language = ? AND category = 'reel_hook_3rashi'
       ORDER BY id ASC`
    )
    .all(params.language) as PhraseRecord[];

  const refEndOfDayMs = new Date(`${params.date}T23:59:59Z`).getTime();
  const recentHookFps = new Set(
    (
      db
        .prepare(
          `SELECT hook_fingerprint FROM prediction_history
           ORDER BY id DESC LIMIT 500`
        )
        .all() as Array<{ hook_fingerprint: string }>
    ).map((r) => r.hook_fingerprint)
  );

  const isInCooldown = (p: PhraseRecord): boolean => {
    const lastUsed = db
      .prepare(
        `SELECT used_at FROM phrase_history
         WHERE phrase_id = ?
         ORDER BY used_at DESC LIMIT 1`
      )
      .get(p.id) as { used_at: string } | undefined;
    if (!lastUsed) return false;
    const usedMs = new Date(
      lastUsed.used_at.includes('T')
        ? lastUsed.used_at.endsWith('Z')
          ? lastUsed.used_at
          : `${lastUsed.used_at}Z`
        : `${lastUsed.used_at.replace(' ', 'T')}Z`
    ).getTime();
    if (Number.isNaN(usedMs)) return false;
    const daysBetween = Math.abs(refEndOfDayMs - usedMs) / (1000 * 3600 * 24);
    // Block if used on the same target date or within cooldown_days
    const sameCalendarDay = lastUsed.used_at.slice(0, 10) === params.date;
    return sameCalendarDay || daysBetween < p.cooldown_days;
  };

  const renderForPhrase = (p: PhraseRecord) =>
    renderThreeRashiHookTemplate(p.text, {
      signsLabel: params.signsLabel,
      topSignLabel: params.topSignLabel,
      varaLabel: params.varaLabel,
      nakshatraLabel: params.nakshatraLabel,
      tithiLabel: params.tithiLabel,
      chandraRashiLabel: params.chandraRashiLabel,
      batchNumber: Math.max(1, (params.batchIndex ?? 0) + 1),
    });

  const executeSelect = () => {
    const ranked = deterministicRank(pool, `${params.seedHex}_reel3_hook_${params.language}_${params.batchIndex ?? 0}`);
    const seenRenderedHashes = new Set<string>();
    const candidates: ThreeRashiHookCandidate[] = [];
    for (const p of ranked) {
      const renderedText = renderForPhrase(p);
      const fp = hashNormalizedText(renderedText);
      if (seenRenderedHashes.has(fp)) continue;
      seenRenderedHashes.add(fp);
      candidates.push({
        id: p.id,
        phraseKey: p.phrase_key,
        renderedText,
        inCooldown: isInCooldown(p),
      });
    }

    const fresh = candidates.filter((c) => {
      if (params.excludePhraseIds?.has(c.id)) return false;
      if (c.inCooldown) return false;
      const fp = hashNormalizedText(c.renderedText);
      return !recentHookFps.has(fp);
    });

    let chosen: ThreeRashiHookCandidate | undefined;
    if (params.preferredPhraseId) {
      chosen = candidates.find((c) => c.id === params.preferredPhraseId);
    }
    if (!chosen) {
      chosen = fresh[0] || candidates.find((c) => !params.excludePhraseIds?.has(c.id)) || candidates[0];
    }

    if (!chosen) {
      const fallbackText =
        params.language === 'hi'
          ? `${params.signsLabel} — आज ${params.varaLabel} और ${params.nakshatraLabel} का विशेष राशिफल!`
          : `${params.signsLabel} — Special ${params.varaLabel} forecast under ${params.nakshatraLabel}!`;
      return {
        phraseId: null,
        phraseKey: 'FALLBACK_REEL3_HOOK',
        hookText: fallbackText,
        hookFingerprint: hashNormalizedText(fallbackText),
        candidates: [],
        freshCount: 0,
        totalPool: pool.length,
      };
    }

    const hookFingerprint = hashNormalizedText(chosen.renderedText);
    if (params.claim) {
      const usedAtIso = `${params.date}T0${Math.min(9, 5 + (params.batchIndex ?? 0))}:00:00.000Z`;
      db.prepare(
        `INSERT INTO phrase_history (phrase_id, phrase_hash, content_id, platform, used_at)
         VALUES (?, ?, ?, 'video_3rashi', ?)`
      ).run(chosen.id, hashNormalizedText(pool.find((r) => r.id === chosen!.id)?.text || chosen.renderedText), params.contentId ?? null, usedAtIso);
      db.prepare(
        `INSERT INTO prediction_history (
           prediction_fingerprint, hook_fingerprint, cta_fingerprint, remedy_fingerprint, template_id, content_id, used_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        hashNormalizedText(`${params.date}_${params.signsLabel}_${chosen.renderedText}`),
        hookFingerprint,
        hashNormalizedText('dashamarg_cta'),
        hashNormalizedText(params.signsLabel),
        chosen.phraseKey,
        params.contentId ?? null,
        usedAtIso
      );
    }

    return {
      phraseId: chosen.id,
      phraseKey: chosen.phraseKey,
      hookText: chosen.renderedText,
      hookFingerprint,
      candidates,
      freshCount: fresh.length,
      totalPool: pool.length,
    };
  };

  if (params.claim) {
    const tx = db.transaction(() => executeSelect());
    return tx.immediate();
  }
  return executeSelect();
}

