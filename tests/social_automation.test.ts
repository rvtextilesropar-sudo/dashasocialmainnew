import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import { initSchema } from '../src/server/db/database';
import { INITIAL_KNOWLEDGE_LIBRARY } from '../src/server/db/seed_knowledge';
import { generateCarouselOrImageDeck } from '../src/server/engines/carousel_engine';
import {
  computeStaggeredIstSlot,
  isWithinIstWindow,
  processAutopilotQueue,
  queueDeckToMatchingAccounts,
  saveAutopilotConfig,
  upsertSocialProfile,
} from '../src/server/services/autopilot_service';
import { getEphemerisBackendStatus, runEphemerisCrossValidation } from '../src/server/engines/ephemeris_backend';
import { generateSpokenVoiceover, VoiceProviderUnavailableError } from '../src/server/engines/voice_engine';

function createTempDb(): { db: Database.Database; cleanup: () => void } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashamarg-auto-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const db = new Database(dbPath);
  initSchema(db);
  db.prepare(
    `INSERT OR IGNORE INTO locations (id, name, state, country, latitude, longitude, elevation, timezone, is_default)
     VALUES ('ludhiana-in', 'Ludhiana', 'Punjab', 'India', 30.900965, 75.857277, 247, 'Asia/Kolkata', 1)`
  ).run();
  const insertKnowledge = db.prepare(
    `INSERT OR IGNORE INTO knowledge_entries (
       entry_key, topic_category, language, title, subtitle, slides_json, caption, hashtags_json, is_active
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  for (const k of INITIAL_KNOWLEDGE_LIBRARY) {
    insertKnowledge.run(
      k.entryKey,
      k.topicCategory,
      k.language,
      k.title,
      k.subtitle,
      JSON.stringify(k.slides),
      k.caption,
      JSON.stringify(k.hashtags)
    );
  }
  return {
    db,
    cleanup: () => {
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

test('IST publishing window strictly enforces 06:00 to 20:00 Asia/Kolkata', () => {
  // 00:29 UTC == 05:59 IST (outside)
  assert.equal(isWithinIstWindow(new Date('2026-12-18T00:29:00Z'), '06:00', '20:00'), false);
  // 00:30 UTC == 06:00 IST (inside)
  assert.equal(isWithinIstWindow(new Date('2026-12-18T00:30:00Z'), '06:00', '20:00'), true);
  // 14:30 UTC == 20:00 IST (inside)
  assert.equal(isWithinIstWindow(new Date('2026-12-18T14:30:00Z'), '06:00', '20:00'), true);
  // 14:31 UTC == 20:01 IST (outside)
  assert.equal(isWithinIstWindow(new Date('2026-12-18T14:31:00Z'), '06:00', '20:00'), false);

  for (let i = 0; i < 6; i++) {
    const slot = computeStaggeredIstSlot({
      dateIst: '2026-12-18',
      windowStartIst: '06:00',
      windowEndIst: '20:00',
      slotIndex: i,
      totalSlots: 6,
      minIntervalMinutes: 60,
      jitterMinutes: 8,
      seedKey: `test-slot-${i}`,
    });
    assert.ok(isWithinIstWindow(new Date(slot.utcIso), '06:00', '20:00'), `Slot ${slot.istTime} must stay inside IST window`);
  }
});

test('Carousel & single image engine renders valid PNGs for Panchang, 12-Rashi, Mulank 1-9, and Knowledge', async () => {
  const { db, cleanup } = createTempDb();
  const createdFiles: string[] = [];
  try {
    const panchangImg = await generateCarouselOrImageDeck(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      mediaType: 'image',
      contentType: 'panchang',
      language: 'hi',
      format: '4:5',
      themeId: 'royal_gold',
    });
    assert.equal(panchangImg.slideCount, 1);
    createdFiles.push(...panchangImg.filePaths);
    const meta1 = await sharp(panchangImg.filePaths[0]).metadata();
    assert.equal(meta1.width, 1080);
    assert.equal(meta1.height, 1350);

    const rashiDigest = await generateCarouselOrImageDeck(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      mediaType: 'carousel',
      contentType: 'rashifal',
      signOrNumber: 'all12',
      language: 'en',
      format: '1:1',
      themeId: 'ivory_temple',
    });
    assert.equal(rashiDigest.slideCount, 7);
    createdFiles.push(...rashiDigest.filePaths);
    const meta2 = await sharp(rashiDigest.filePaths[0]).metadata();
    assert.equal(meta2.width, 1080);
    assert.equal(meta2.height, 1080);

    const mulankDigest = await generateCarouselOrImageDeck(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      mediaType: 'carousel',
      contentType: 'numerology',
      signOrNumber: 'all9',
      language: 'common',
      format: '16:9',
      themeId: 'emerald_vedic',
    });
    assert.equal(mulankDigest.slideCount, 5);
    createdFiles.push(...mulankDigest.filePaths);
    const meta3 = await sharp(mulankDigest.filePaths[0]).metadata();
    assert.equal(meta3.width, 1280);
    assert.equal(meta3.height, 720);

    const knowledgeDeck = await generateCarouselOrImageDeck(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      mediaType: 'carousel',
      contentType: 'knowledge',
      language: 'en',
      format: '4:5',
      themeId: 'surya_saffron',
    });
    assert.ok(knowledgeDeck.slideCount >= 2);
    createdFiles.push(...knowledgeDeck.filePaths);
  } finally {
    for (const fp of createdFiles) {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    cleanup();
  }
});

test('Multi-account routing, duplicate blocking, emergency stop, approval gate, and dry-run simulation', async () => {
  const { db, cleanup } = createTempDb();
  const createdFiles: string[] = [];
  try {
    const igHi = upsertSocialProfile(db, {
      platform: 'instagram',
      accountLabel: 'Insta Hindi',
      handle: '@dashamarg_hi',
      languageScope: 'hi',
      contentTypes: ['panchang', 'rashifal'],
      allowedFormats: ['carousel', 'image'],
      dailyCap: 4,
      minIntervalMinutes: 60,
      windowStartIst: '06:00',
      windowEndIst: '20:00',
      jitterMinutes: 5,
      defaultFormat: 'vertical',
      isEnabled: true,
      tosComplianceAck: true,
      credentials: { igUserId: '123456', accessToken: 'test_token_hi' },
    });
    const igEn = upsertSocialProfile(db, {
      platform: 'instagram',
      accountLabel: 'Insta English',
      handle: '@dashamarg_en',
      languageScope: 'en',
      contentTypes: ['panchang', 'rashifal'],
      allowedFormats: ['carousel', 'image'],
      dailyCap: 4,
      minIntervalMinutes: 60,
      windowStartIst: '06:00',
      windowEndIst: '20:00',
      jitterMinutes: 5,
      defaultFormat: 'vertical',
      isEnabled: true,
      tosComplianceAck: true,
      credentials: { igUserId: '654321', accessToken: 'test_token_en' },
    });

    const deckHi = await generateCarouselOrImageDeck(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      mediaType: 'carousel',
      contentType: 'panchang',
      language: 'hi',
      format: '4:5',
      themeId: 'royal_gold',
    });
    createdFiles.push(...deckHi.filePaths);

    saveAutopilotConfig(db, { enabled: true, emergencyStop: false, dryRun: true, requireManualApproval: true });

    const q1 = queueDeckToMatchingAccounts(db, { deckId: deckHi.id, dateIst: '2026-12-18' });
    assert.equal(q1.scheduledCount, 1, 'Hindi deck must route only to Hindi IG account');

    // Confirm duplicate hash blocks second enqueue
    const q2 = queueDeckToMatchingAccounts(db, { deckId: deckHi.id, dateIst: '2026-12-18' });
    assert.equal(q2.scheduledCount, 0);
    assert.equal(q2.skippedReasons.length, 1);

    const row = db
      .prepare(`SELECT id, account_id, approval_status FROM social_publish_queue LIMIT 1`)
      .get() as { id: number; account_id: number; approval_status: string };
    assert.equal(row.account_id, igHi.id);
    assert.notEqual(row.account_id, igEn.id);
    assert.equal(row.approval_status, 'pending_review');

    // Force due immediately
    db.prepare(`UPDATE social_publish_queue SET scheduled_for_utc = datetime('now', '-5 minutes') WHERE id = ?`).run(row.id);

    // Unapproved item must be held when manual approval is required
    const held = await processAutopilotQueue(db, { limit: 5, ignoreWindowForManualTest: true });
    assert.equal(held.published, 0);
    assert.equal(held.dryRunSimulated, 0);

    // Emergency Stop must block even approved items
    db.prepare(`UPDATE social_publish_queue SET approval_status = 'approved' WHERE id = ?`).run(row.id);
    saveAutopilotConfig(db, { emergencyStop: true });
    const stopped = await processAutopilotQueue(db, { limit: 5, ignoreWindowForManualTest: true });
    assert.equal(stopped.blockedEmergencyStop, true);

    // Clearing Emergency Stop allows Dry Run simulation with zero live network calls
    saveAutopilotConfig(db, { emergencyStop: false, enabled: true, dryRun: true });
    const sim = await processAutopilotQueue(db, { limit: 5, ignoreWindowForManualTest: true });
    assert.equal(sim.dryRunSimulated, 1);
    assert.equal(sim.published, 0);
  } finally {
    for (const fp of createdFiles) {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    cleanup();
  }
});

test('Ephemeris backend reports Lahiri system & license notice and cross-check executes cleanly', () => {
  const status = getEphemerisBackendStatus();
  assert.equal(status.ayanamsaSystem, 'LAHIRI_CHITRAPAKSHA');
  assert.ok(status.licenseNotice.length > 20);

  const check = runEphemerisCrossValidation(new Date('2026-12-18T06:00:00Z'));
  assert.equal(check.planetsCompared.length, 9);
  assert.ok(check.lahiriAyanamsaAstroEngine > 24.1 && check.lahiriAyanamsaAstroEngine < 24.3);
});

test('voice_engine rejects cloud TTS providers when TTS_MODE=local_only', async () => {
  const { config } = await import('../src/server/config');
  const prevMode = config.ttsMode;
  try {
    config.ttsMode = 'local_only';
    await assert.rejects(
      () =>
        generateSpokenVoiceover({
          text: 'आज का पंचांग',
          language: 'hi',
          outputFilename: `dashamarg-tts-guard-${Date.now()}.mp3`,
          provider: 'edge_neural_swara',
        }),
      (err: unknown) => err instanceof VoiceProviderUnavailableError && err.message.toLowerCase().includes('local_only')
    );
  } finally {
    config.ttsMode = prevMode;
  }
});
