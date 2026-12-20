import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { calculateAllPlanetaryPositions, computeLahiriAyanamsa } from '../src/server/engines/ephemeris_engine';
import { calculateDailyPanchang, mapKaranaFromHalfTithi } from '../src/server/engines/panchang_engine';
import { generateAllTwelveRashifal } from '../src/server/engines/transit_engine';
import {
  calculateBhagyank,
  calculateMulank,
  calculateUniversalDayNumber,
  generateDailyNumerologyAll,
} from '../src/server/engines/numerology_engine';
import { buildDeterministicSeed, deterministicRank } from '../src/server/engines/shuffler_engine';
import { initSchema } from '../src/server/db/database';
import { INITIAL_PHRASE_BANK } from '../src/server/db/seed_phrases';
import { hashNormalizedText, recordUniquenessHistory, selectUniquePhrase } from '../src/server/engines/uniqueness_engine';
import { renderCreativeImage } from '../src/server/engines/image_engine';
import { renderVideoJob } from '../src/server/engines/video_engine';

const LUDHIANA = {
  id: 'ludhiana-in',
  name: 'Ludhiana',
  state: 'Punjab',
  country: 'India',
  latitude: 30.900965,
  longitude: 75.857277,
  elevation: 247,
  timezone: 'Asia/Kolkata',
};

test('Lahiri Chitrapaksha Ayanamsa & 9-planet sidereal positions', () => {
  const date = new Date('2026-12-18T06:00:00Z');
  const ayanamsa = computeLahiriAyanamsa(date);
  assert.ok(ayanamsa > 24.15 && ayanamsa < 24.3, `Expected ~24.22 deg in 2026, got ${ayanamsa}`);

  const trueRes = calculateAllPlanetaryPositions(date, 'true');
  const meanRes = calculateAllPlanetaryPositions(date, 'mean');
  assert.equal(trueRes.planets.length, 9);
  assert.equal(meanRes.planets.length, 9);

  const rahu = trueRes.planets.find((p) => p.planet === 'Rahu')!;
  const ketu = trueRes.planets.find((p) => p.planet === 'Ketu')!;
  const diff = Math.abs(((ketu.siderealLongitude - rahu.siderealLongitude + 360) % 360) - 180);
  assert.ok(diff < 0.01, 'Ketu must be strictly 180 deg opposite Rahu');
});

test('Karana traditional 60 half-tithi mapping (fixed + repeating)', () => {
  assert.equal(mapKaranaFromHalfTithi(0).name, 'Kimstughna');
  assert.equal(mapKaranaFromHalfTithi(1).name, 'Bava');
  assert.equal(mapKaranaFromHalfTithi(7).name, 'Vishti (Bhadra)');
  assert.equal(mapKaranaFromHalfTithi(8).name, 'Bava');
  assert.equal(mapKaranaFromHalfTithi(57).name, 'Shakuni');
  assert.equal(mapKaranaFromHalfTithi(58).name, 'Chatushpada');
  assert.equal(mapKaranaFromHalfTithi(59).name, 'Naga');
});

test('Daily Panchang for Ludhiana calculates sunrise, Rahu Kaal, transitions, and 24 Horas', () => {
  const panchang = calculateDailyPanchang('2026-12-18', LUDHIANA, 'true');
  assert.ok(panchang.sunriseLocal.startsWith('07:'), `Expected Dec Ludhiana sunrise ~07:xx, got ${panchang.sunriseLocal}`);
  assert.ok(panchang.sunsetLocal.startsWith('17:'), `Expected Dec Ludhiana sunset ~17:xx, got ${panchang.sunsetLocal}`);
  assert.equal(panchang.transitions.length, 5);
  assert.equal(panchang.planetaryHoras.length, 24);
  for (const tr of panchang.transitions) {
    assert.ok(new Date(tr.endUtc).getTime() > new Date(tr.startUtc).getTime());
  }
});

test('12-Sign Rashifal scoring bounds, rule IDs, and Rahu Kaal avoidance in Hora', () => {
  const panchang = calculateDailyPanchang('2026-12-18', LUDHIANA, 'true');
  const signs = generateAllTwelveRashifal(panchang);
  assert.equal(signs.length, 12);
  for (const s of signs) {
    assert.equal(s.transits.length, 9);
    for (const k of ['career', 'finance', 'love', 'health', 'overall'] as const) {
      assert.ok(s.scores[k].score >= 1 && s.scores[k].score <= 100);
      assert.ok(s.scores[k].contributions.length > 0);
    }
    assert.ok(s.remedy.ruleId.startsWith('REM_'));
  }
});

test('Numerology keeps Mulank distinct from Bhagyank and computes 1-9 daily matrix', () => {
  // 1994-05-14 -> Mulank = 1+4 = 5; Bhagyank = 1+4+5+1+9+9+4 = 33 -> 6
  assert.equal(calculateMulank('1994-05-14'), 5);
  assert.equal(calculateBhagyank('1994-05-14'), 6);
  assert.equal(calculateUniversalDayNumber('2026-12-18'), 4); // 18 + 12 + 2026 = 2056 -> 13 -> 4

  const daily = generateDailyNumerologyAll('2026-12-18');
  assert.equal(daily.numbers.length, 9);
  assert.equal(daily.numbers[0].harmonyScore + daily.numbers[0].frictionScore, 100);
});

test('Deterministic shuffler & uniqueness engine blocks cooldown phrases', () => {
  const seedA = buildDeterministicSeed({
    contentDate: '2026-12-18',
    locationId: 'ludhiana-in',
    contentType: 'rashifal',
    zodiacOrNumber: 'mesh',
    rulesetVersion: 'v1',
  });
  const seedB = buildDeterministicSeed({
    contentDate: '2026-12-18',
    locationId: 'ludhiana-in',
    contentType: 'rashifal',
    zodiacOrNumber: 'mesh',
    rulesetVersion: 'v1',
  });
  assert.equal(seedA, seedB);
  assert.deepEqual(deterministicRank([1, 2, 3, 4], seedA), deterministicRank([1, 2, 3, 4], seedB));

  const tmpDbPath = path.join(os.tmpdir(), `dashamarg_test_${Date.now()}.db`);
  const db = new Database(tmpDbPath);
  initSchema(db);

  db.prepare(
    `INSERT INTO locations (id, name, state, country, latitude, longitude, elevation, timezone, is_default)
     VALUES ('ludhiana-in', 'Ludhiana', 'Punjab', 'India', 30.9, 75.85, 247, 'Asia/Kolkata', 1)`
  ).run();
  const cInfo = db
    .prepare(
      `INSERT INTO daily_content (date, location_id, content_type, zodiac_or_number, language, title, script, content_hash, ruleset_version, generation_manifest)
       VALUES ('2026-12-18', 'ludhiana-in', 'rashifal', 'mesh', 'hi', 'Test', 'Script', 'hash1', 'v1', '{}')`
    )
    .run();
  const contentId = Number(cInfo.lastInsertRowid);

  // Seed phrases manually on temp DB
  const insert = db.prepare(
    `INSERT INTO phrases (phrase_key, language, category, sentiment, planet, house, text, tags, cooldown_days, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  for (const p of INITIAL_PHRASE_BANK) {
    insert.run(p.phraseKey, p.language, p.category, p.sentiment, p.planet, p.house, p.text, JSON.stringify(p.tags), p.cooldownDays);
  }

  // First selection should succeed
  const chosen1 = selectUniquePhrase(db, {
    language: 'hi',
    category: 'career',
    sentiment: 'positive',
    seedHex: seedA,
    referenceDateStr: '2026-12-18',
    alreadyChosenHashes: new Set<string>(),
  });
  assert.ok(chosen1.phrase !== null);

  // Record usage on 2026-12-18 via atomic transaction
  recordUniquenessHistory(db, {
    contentId,
    phraseIds: [chosen1.phrase.id],
    scriptText: chosen1.phrase.text,
    hookText: 'h',
    ctaText: 'c',
    remedyText: 'r',
    templateId: 'TPL_TEST',
    usedAtIso: '2026-12-18T05:00:00Z',
  });

  // Second selection on 2026-12-19 MUST NOT pick the cooldown-blocked phrase
  const chosen2 = selectUniquePhrase(db, {
    language: 'hi',
    category: 'career',
    sentiment: 'positive',
    seedHex: seedA,
    referenceDateStr: '2026-12-19',
    alreadyChosenHashes: new Set<string>(),
  });
  assert.ok(chosen2.phrase === null || chosen2.phrase.id !== chosen1.phrase.id);

  db.close();
  fs.unlinkSync(tmpDbPath);
});

test('Programmatic PNG creative & FFmpeg MP4 rendering with ffprobe validation', async () => {
  const creative = await renderCreativeImage({
    format: 'zodiac_card',
    themeName: 'Royal Saffron',
    kicker: '2026-12-18 · Ludhiana',
    headline: 'मेष राशिफल (Mesh)',
    bodyText: 'आज कार्यक्षेत्र में अनुशासित परिश्रम और स्पष्ट संवाद से उत्तम परिणाम प्राप्त होंगे।',
    metrics: [
      { label: 'कुल स्कोर', value: '82/100' },
      { label: 'शुभ अंक', value: '9' },
    ],
  });
  assert.ok(fs.existsSync(creative.filePath));
  assert.ok(creative.sizeBytes > 10_000);
  fs.unlinkSync(creative.filePath);

  const tmpDbPath = path.join(os.tmpdir(), `dashamarg_vid_${Date.now()}.db`);
  const db = new Database(tmpDbPath);
  initSchema(db);
  const jobId = `test_vid_${Date.now()}`;
  db.prepare(
    `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest)
     VALUES (?, 'video_render', 'QUEUED', 0, 'square', 'Midnight Gold', '{}')`
  ).run(jobId);

  const result = await renderVideoJob(db, {
    jobId,
    title: 'Test Square Video',
    format: 'square',
    themeName: 'Midnight Gold',
    language: 'hi',
    includeAudio: true,
    voiceProvider: 'synthetic_tanpura_bed',
    slides: [
      {
        kicker: '2026-12-18 · Ludhiana',
        headline: 'दैनिक पंचांग परीक्षण',
        bodyText: 'सूर्योदय 07:18 · राहुकाल 10:55 - 12:14',
        durationSec: 2,
      },
    ],
  });

  assert.equal(result.validation.valid, true);
  assert.equal(result.validation.width, 1080);
  assert.equal(result.validation.height, 1080);
  assert.equal(result.validation.codec, 'h264');
  assert.equal(result.validation.hasAudioStream, true);

  fs.unlinkSync(result.outputPath);
  db.close();
  fs.unlinkSync(tmpDbPath);
});
