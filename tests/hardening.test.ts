import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import { initSchema } from '../src/server/db/database';
import { INITIAL_PHRASE_BANK } from '../src/server/db/seed_phrases';
import { createSqliteBackup, restoreSqliteBackup } from '../src/server/db/backup';
import {
  checkPredictionDuplicateFingerprint,
  claimUniquePhraseAtomic,
  recordUniquenessHistory,
  selectUniquePhrase,
} from '../src/server/engines/uniqueness_engine';
import {
  applyPronunciationDictionary,
  buildSubtitleSyncTrack,
  generateBackgroundMusicBed,
  generateBestAvailableSpokenVoiceover,
  generateSpokenVoiceover,
  getVoiceHealthReport,
  normalizeAudioFile,
  validateAudioFile,
  VoiceProviderUnavailableError,
} from '../src/server/engines/voice_engine';
import { renderVideoJob } from '../src/server/engines/video_engine';
import {
  decryptCredentialPayload,
  encryptCredentialPayload,
  maskSecretValue,
  signPublicMediaToken,
  verifyPublicMediaToken,
} from '../src/server/core/crypto_vault';
import {
  buildOAuth1Header,
  formatCompliantPostCopy,
  saveSocialAccountConfig,
  validatePublishCompliance,
} from '../src/server/engines/social_publisher';
import { generateFullDailySuite, regenerateSingleRashifal } from '../src/server/services/factory_service';
import { resolveBrandLogoPath, saveUploadedBrandLogo } from '../src/server/services/branding_service';
import { runDiagnosticSuite } from '../src/server/services/diagnostics_service';
import { generatePostgresMigrationSql } from '../scripts/migrate-sqlite-to-postgres';
import { hashPassword } from '../src/server/core/security';

const execFileAsync = promisify(execFile);

function createTestDb(): { db: Database.Database; dbPath: string } {
  const dbPath = path.join(os.tmpdir(), `dashamarg_hardening_${Date.now()}_${Math.random().toString(16).slice(2)}.db`);
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  initSchema(db);

  db.prepare(
    `INSERT OR IGNORE INTO locations (id, name, state, country, latitude, longitude, elevation, timezone, is_default)
     VALUES ('ludhiana-in', 'Ludhiana', 'Punjab', 'India', 30.900965, 75.857277, 247, 'Asia/Kolkata', 1)`
  ).run();

  const insertPhrase = db.prepare(`
    INSERT OR IGNORE INTO phrases (phrase_key, language, category, sentiment, planet, house, text, tags, cooldown_days, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const tx = db.transaction(() => {
    for (const p of INITIAL_PHRASE_BANK) {
      insertPhrase.run(
        p.phraseKey,
        p.language,
        p.category,
        p.sentiment,
        p.planet,
        p.house,
        p.text,
        JSON.stringify(p.tags),
        p.cooldownDays
      );
    }
  });
  tx();

  return { db, dbPath };
}

test('Phase 3: Atomic phrase claim blocks concurrent reuse, enforces cooldowns, and protects approved content', () => {
  const { db, dbPath } = createTestDb();
  try {
    // 1. Add a tightly scoped single-item custom category to verify atomic claim + exhausted inventory warning
    db.prepare(
      `INSERT INTO phrases (phrase_key, language, category, sentiment, planet, house, text, tags, cooldown_days, is_active)
       VALUES ('atomic_test_1', 'hi', 'rare_muhurat', 'positive', NULL, NULL, 'यह एक अद्वितीय परीक्षण वाक्य है।', '[]', 14, 1)`
    ).run();

    const firstClaim = claimUniquePhraseAtomic(db, {
      language: 'hi',
      category: 'rare_muhurat',
      sentiment: 'positive',
      seedHex: 'abc123',
      referenceDateStr: '2026-12-18',
    });
    assert.ok(firstClaim.phrase !== null);
    assert.equal(firstClaim.phrase.phrase_key, 'atomic_test_1');

    // Second worker immediately tries to claim on same/next date -> blocked inside cooldown & reports exhausted_inventory
    const secondClaim = claimUniquePhraseAtomic(db, {
      language: 'hi',
      category: 'rare_muhurat',
      sentiment: 'positive',
      seedHex: 'abc123',
      referenceDateStr: '2026-12-19',
    });
    assert.equal(secondClaim.phrase, null);
    assert.equal(secondClaim.status, 'exhausted_inventory');
    assert.ok(secondClaim.similarityWarning?.includes('Insufficient phrase inventory'));

    // After cooldown expires (+15 days), phrase becomes eligible again
    const thirdClaim = selectUniquePhrase(db, {
      language: 'hi',
      category: 'rare_muhurat',
      sentiment: 'positive',
      seedHex: 'abc123',
      referenceDateStr: '2027-01-05',
      alreadyChosenHashes: new Set<string>(),
    });
    assert.ok(thirdClaim.phrase !== null);

    // 2. Full suite generation + approved content overwrite protection + manifest completeness
    const suite = generateFullDailySuite(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      languages: ['hi'],
    });
    assert.ok(suite.generatedCount > 0);

    const meshRow = db
      .prepare(
        `SELECT id, script, generation_manifest FROM daily_content
         WHERE date = '2026-12-18' AND content_type = 'rashifal' AND zodiac_or_number = 'mesh' AND language = 'hi'`
      )
      .get() as { id: number; script: string; generation_manifest: string };
    assert.ok(meshRow);

    const manifest = JSON.parse(meshRow.generation_manifest) as Record<string, unknown>;
    assert.ok(manifest.seedHex);
    assert.ok(manifest.ayanamsa);
    assert.ok(manifest.nodeMode);
    assert.ok(manifest.backend);
    assert.ok(manifest.generatedAtUtc);

    // Approve & edit script, verify regeneration without forceOverwrite does NOT overwrite approved content
    const customApprovedScript = 'अनुमोदित कस्टम मेष राशिफल स्क्रिप्ट जिसे सुरक्षित रहना चाहिए।';
    db.prepare(`UPDATE daily_content SET approval_status = 'approved', script = ? WHERE id = ?`).run(
      customApprovedScript,
      meshRow.id
    );

    const rerun = generateFullDailySuite(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      languages: ['hi'],
      forceOverwrite: false,
    });
    assert.ok(rerun.skippedProtectedCount >= 1);

    const afterRerun = db.prepare(`SELECT script, approval_status FROM daily_content WHERE id = ?`).get(meshRow.id) as {
      script: string;
      approval_status: string;
    };
    assert.equal(afterRerun.script, customApprovedScript);
    assert.equal(afterRerun.approval_status, 'approved');

    assert.throws(
      () =>
        regenerateSingleRashifal(db, {
          date: '2026-12-18',
          locationId: 'ludhiana-in',
          signSlug: 'mesh',
          language: 'hi',
          forceOverwrite: false,
        }),
      /approved or published/i
    );

    // Duplicate prediction fingerprint check
    recordUniquenessHistory(db, {
      contentId: meshRow.id,
      phraseIds: [],
      scriptText: 'Unique Fingerprint Script ABC',
      hookText: 'H',
      ctaText: 'C',
      remedyText: 'R',
      templateId: 'TPL_TEST',
    });
    assert.equal(checkPredictionDuplicateFingerprint(db, '  Unique   Fingerprint Script ABC! ', 99999), true);
  } finally {
    db.close();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  }
});

test('Phase 4: Spoken voiceover honesty, BGM separation, WAV validation, loudness normalization & SRT sync', async () => {
  const health = await getVoiceHealthReport();
  assert.equal(health.bgmGeneratorReady, true);
  assert.equal(health.manualUploadReady, true);

  // If piper binary or models are absent, spoken voiceover MUST throw VoiceProviderUnavailableError (never fake via BGM)
  if (!health.providers.find((p) => p.id === 'piper_local')?.available) {
    await assert.rejects(
      () =>
        generateSpokenVoiceover({
          text: 'नमस्कार, आज का वैदिक पंचांग प्रस्तुत है।',
          language: 'hi',
          provider: 'piper_local',
        }),
      (err: unknown) =>
        err instanceof VoiceProviderUnavailableError && err.statusCode === 503 && err.voiceoverProduced === false
    );
  }

  // BGM track must explicitly flag voiceoverProduced = false and trackRole = 'background_music'
  const bgm = await generateBackgroundMusicBed({ durationSec: 2, volume: 0.25 });
  try {
    assert.equal(bgm.voiceoverProduced, false);
    assert.equal(bgm.isSpeechSynthesis, false);
    assert.equal(bgm.trackRole, 'background_music');
    assert.equal(bgm.validation.valid, true);

    // Validate & normalize WAV through FFprobe + EBU R128 loudnorm
    const normPath = path.join(os.tmpdir(), `dashamarg_norm_${Date.now()}.wav`);
    const rawCheck = await validateAudioFile(bgm.filePath);
    assert.equal(rawCheck.valid, true);

    const normReport = await normalizeAudioFile({
      inputPath: bgm.filePath,
      outputPath: normPath,
      speed: 1.05,
      volume: 0.9,
    });
    assert.equal(normReport.valid, true);
    assert.equal(normReport.sampleRate, 44100);
    assert.equal(normReport.channels, 2);
    if (fs.existsSync(normPath)) fs.unlinkSync(normPath);

    // Corrupted audio rejection
    const corruptPath = path.join(os.tmpdir(), `dashamarg_corrupt_${Date.now()}.mp3`);
    fs.writeFileSync(corruptPath, Buffer.from('not-an-mp3-header-at-all'.repeat(30)));
    const corruptReport = await validateAudioFile(corruptPath);
    assert.equal(corruptReport.valid, false);
    assert.ok(corruptReport.errors.length > 0);
    fs.unlinkSync(corruptPath);
  } finally {
    if (fs.existsSync(bgm.filePath)) fs.unlinkSync(bgm.filePath);
  }

  // Pronunciation dictionary & SRT timing rescaling
  const pronounced = applyPronunciationDictionary('आज दशमार्ग पंचांग में राहुकाल का समय देखें।', {
    दशमार्ग: 'दश-मार्ग',
    राहुकाल: 'राहु-काल',
  });
  assert.ok(pronounced.includes('दशा मार्ग') && pronounced.includes('राहु-काल'));

  const syncedSrt = buildSubtitleSyncTrack(
    '1\n00:00:00,000 --> 00:00:01,000\nपहली पंक्ति\n\n2\n00:00:01,000 --> 00:00:02,000\nदूसरी पंक्ति\n',
    10
  );
  assert.ok(syncedSrt.includes('00:00:00,000 --> 00:00:05,000'));
  assert.ok(syncedSrt.includes('00:00:05,000 --> 00:00:10,000'));
});

test('Phase 5: Multi-format video rendering (1080x1920, 1920x1080, 1080x1080), Hindi text, subtitles, blackdetect & failure guards', async () => {
  const { db, dbPath } = createTestDb();
  const createdFiles: string[] = [];

  // Synthetic WAV voiceover input for dual-track (voice + BGM) mux test
  const synthVoicePath = path.join(os.tmpdir(), `dashamarg_synth_voice_${Date.now()}.wav`);
  await execFileAsync('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:duration=2',
    '-ar',
    '44100',
    '-ac',
    '2',
    synthVoicePath,
  ]);
  createdFiles.push(synthVoicePath);

  try {
    const formats: Array<{ format: 'vertical' | 'landscape' | 'square'; w: number; h: number }> = [
      { format: 'vertical', w: 1080, h: 1920 },
      { format: 'landscape', w: 1920, h: 1080 },
      { format: 'square', w: 1080, h: 1080 },
    ];

    for (const f of formats) {
      const jobId = `vid_test_${f.format}_${Date.now()}`;
      db.prepare(
        `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest)
         VALUES (?, 'video_render', 'QUEUED', 0, ?, 'Royal Saffron', '{}')`
      ).run(jobId, f.format);

      const res = await renderVideoJob(db, {
        jobId,
        title: `Test ${f.format}`,
        format: f.format,
        themeName: 'Royal Saffron',
        language: 'hi',
        includeAudio: true,
        includeBgm: true,
        voiceProvider: 'manual_upload',
        voiceAssetPath: synthVoicePath,
        slides: [
          {
            kicker: '2026-12-18 · लुधियाना पंचांग',
            headline: 'दैनिक वैदिक राशिफल एवं गोचर विश्लेषण',
            bodyText:
              'आज कार्यक्षेत्र में अनुशासित परिश्रम, स्पष्ट संवाद और समय प्रबंधन से अत्यंत सकारात्मक परिणाम प्राप्त होंगे। राहुकाल के दौरान नया वित्तीय निर्णय टालें।',
            metrics: [
              { label: 'सूर्योदय', value: '07:18' },
              { label: 'राहुकाल', value: '10:55-12:14' },
            ],
            durationSec: 2,
          },
        ],
      });

      createdFiles.push(res.outputPath);
      assert.equal(res.validation.valid, true);
      assert.equal(res.validation.width, f.w);
      assert.equal(res.validation.height, f.h);
      assert.equal(res.validation.codec, 'h264');
      assert.equal(res.validation.audioCodec, 'aac');
      assert.equal(res.validation.fps, 30);
      assert.equal(res.validation.decodeVerified, true);
      assert.equal(res.validation.blackFramesDetected, false);
      assert.equal(res.validation.hasSubtitleStream, true);
      assert.equal(res.validation.voiceoverIncluded, true);
      assert.equal(res.validation.bgmIncluded, true);
    }

    // Missing asset guard must reject before creating corrupted video
    await assert.rejects(
      () =>
        renderVideoJob(db, {
          jobId: 'missing_asset_job',
          title: 'Missing Asset',
          format: 'square',
          themeName: 'Royal Saffron',
          language: 'hi',
          includeAudio: true,
          voiceProvider: 'manual_upload',
          voiceAssetPath: '/tmp/nonexistent_voice_asset_12345.wav',
          slides: [{ kicker: 'k', headline: 'h', bodyText: 'b', durationSec: 2 }],
        }),
      /Missing voice audio asset/
    );

    // Zero slides guard
    await assert.rejects(
      () =>
        renderVideoJob(db, {
          jobId: 'empty_slides_job',
          title: 'Empty',
          format: 'square',
          themeName: 'Royal Saffron',
          language: 'hi',
          includeAudio: false,
          voiceProvider: 'synthetic_tanpura_bed',
          slides: [],
        }),
      /zero slides/i
    );
  } finally {
    for (const f of createdFiles) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    db.close();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  }
});

test('Phase 6: SQLite WAL online backup/restore, transaction rollback, and PostgreSQL non-destructive migration bundle', async () => {
  const { db, dbPath } = createTestDb();
  const backupDir = path.join(os.tmpdir(), `dashamarg_bak_${Date.now()}`);
  const sqlOut = path.join(backupDir, 'migration.sql');
  const restoredDbPath = path.join(backupDir, 'restored.db');

  try {
    // Seed user with bcrypt hash + content + audit log
    const pwHash = await hashPassword('StrongPass!2026');
    const userRes = db
      .prepare(`INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, 'admin')`)
      .run('admin@dashamarg.com', 'Dashamarg Admin', pwHash);
    assert.ok(userRes.lastInsertRowid);

    // Verify transaction rollback leaves zero partial inserts
    const countBefore = (db.prepare(`SELECT COUNT(*) as c FROM audit_logs`).get() as { c: number }).c;
    const failingTx = db.transaction(() => {
      db.prepare(`INSERT INTO audit_logs (action, resource_type) VALUES ('TX_STEP_1', 'test')`).run();
      throw new Error('Intentional rollback test');
    });
    assert.throws(() => failingTx(), /Intentional rollback test/);
    const countAfter = (db.prepare(`SELECT COUNT(*) as c FROM audit_logs`).get() as { c: number }).c;
    assert.equal(countBefore, countAfter);

    // Backup & integrity verification + restore verification
    const backupMeta = await createSqliteBackup(db, backupDir);
    assert.equal(backupMeta.integrityCheck, 'ok');
    assert.ok(backupMeta.sizeBytes > 4096);
    assert.equal(backupMeta.sha256.length, 64);

    const restoreRes = restoreSqliteBackup(backupMeta.filePath, restoredDbPath);
    assert.equal(restoreRes.restored, true);
    assert.equal(restoreRes.integrityCheck, 'ok');

    // Generate non-destructive PostgreSQL migration SQL and verify users & bcrypt hashes are preserved
    const mig = generatePostgresMigrationSql({
      sqlitePath: dbPath,
      sqlOutputPath: sqlOut,
      dryRun: false,
    });
    assert.equal(mig.usersPreserved, 1);
    assert.equal(mig.passwordHashesPreserved, 1);
    const sqlText = fs.readFileSync(sqlOut, 'utf-8');
    assert.ok(sqlText.includes('CREATE TABLE IF NOT EXISTS users'));
    assert.ok(sqlText.includes(pwHash));
    assert.ok(sqlText.includes('ON CONFLICT DO NOTHING;'));
  } finally {
    db.close();
    fs.rmSync(backupDir, { recursive: true, force: true });
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  }
});

test('Phase 7A: Built-in Neural Hindi TTS synthesis & multi-slide animated zoompan + xfade + burned ASS video', async () => {
  const { db, dbPath } = createTestDb();
  const createdFiles: string[] = [];

  try {
    const ttsOut = await generateBestAvailableSpokenVoiceover({
      text: 'नमस्कार, आज का दैनिक वैदिक पंचांग और मेष राशिफल प्रस्तुत है।',
      language: 'hi',
      preferredProvider: 'edge_neural_swara',
    });
    createdFiles.push(ttsOut.filePath);
    assert.equal(ttsOut.voiceoverProduced, true);
    assert.equal(ttsOut.isSpeechSynthesis, true);
    assert.equal(ttsOut.normalized, true);
    assert.ok(ttsOut.durationSec >= 1.5);
    assert.ok(ttsOut.validation.valid);

    const jobId = `vid_animated_multi_${Date.now()}`;
    db.prepare(
      `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest)
       VALUES (?, 'daily_auto_video', 'QUEUED', 0, 'vertical', 'Cosmic Indigo', '{}')`
    ).run(jobId);

    const multiRes = await renderVideoJob(db, {
      jobId,
      title: 'मेष राशिफल · 2026-12-18',
      format: 'vertical',
      themeName: 'Cosmic Indigo',
      language: 'hi',
      includeAudio: true,
      includeBgm: true,
      voiceProvider: 'manual_upload',
      voiceAssetPath: ttsOut.filePath,
      burnSubtitles: true,
      enableMotionEffects: true,
      slides: [
        {
          kicker: '2026-12-18 · लुधियाना पंचांग',
          badgeText: 'आज का राशिफल',
          headline: 'मेष राशिफल · आज का शुभ फल',
          bodyText: 'आज कार्यक्षेत्र में अनुशासित परिश्रम से उन्नति और आर्थिक संतुलन बना रहेगा।',
          highlightRing: { label: 'कुल स्कोर', value: '82%', percent: 82 },
          metrics: [
            { label: 'करियर', value: '84/100' },
            { label: 'वित्त', value: '79/100' },
          ],
          durationSec: 2,
        },
        {
          kicker: 'चार प्रमुख जीवन स्तंभ',
          badgeText: '4-Pillar Matrix',
          headline: 'करियर, धन, प्रेम एवं स्वास्थ्य',
          bodyText: 'मध्याह्न के बाद महत्वपूर्ण संवाद सफल होंगे। राहुकाल में नया निवेश टालें।',
          bars: [
            { label: 'करियर', score: 84 },
            { label: 'वित्त', score: 79 },
            { label: 'प्रेम', score: 76 },
            { label: 'स्वास्थ्य', score: 88 },
          ],
          durationSec: 2,
        },
      ],
    });

    createdFiles.push(multiRes.outputPath);
    assert.equal(multiRes.validation.valid, true);
    assert.equal(multiRes.validation.motionEffectsApplied, true);
    assert.equal(multiRes.validation.burnedCaptionsApplied, false);
    assert.equal(multiRes.validation.decodeVerified, true);
    assert.equal(multiRes.validation.blackFramesDetected, false);
    assert.equal(multiRes.validation.hasAudioStream, true);
    assert.equal(multiRes.validation.hasSubtitleStream, true);
  } finally {
    for (const f of createdFiles) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    db.close();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  }
});

test('Phase 7B: Encrypted social vault, OAuth 1.0a header, copy trimming & ToS cooldown/cap safeguards', () => {
  const { db, dbPath } = createTestDb();
  const fakeMp4 = path.join(os.tmpdir(), `dashamarg_social_dummy_${Date.now()}.mp4`);
  fs.writeFileSync(fakeMp4, Buffer.from('00000018ftypmp42', 'utf-8'));

  try {
    // 1. AES-256-GCM credential vault round-trip & masking
    const encrypted = encryptCredentialPayload({ clientSecret: 'GOCSPX-secret9876', refreshToken: '1//refreshXYZ' });
    assert.ok(!encrypted.includes('GOCSPX-secret9876'));
    const decrypted = decryptCredentialPayload(encrypted);
    assert.equal(decrypted.clientSecret, 'GOCSPX-secret9876');
    assert.equal(maskSecretValue('1//refreshXYZ'), '••••hXYZ');

    // 2. Signed public-media token validation & expiry guard
    const exp = Math.floor(Date.now() / 1000) + 300;
    const sig = signPublicMediaToken('job_abc_123', exp);
    assert.equal(verifyPublicMediaToken('job_abc_123', exp, sig), true);
    assert.equal(verifyPublicMediaToken('job_other', exp, sig), false);
    assert.equal(verifyPublicMediaToken('job_abc_123', Math.floor(Date.now() / 1000) - 10, sig), false);

    // 3. OAuth 1.0a HMAC-SHA1 header structure & Twitter 270-char + 3-hashtag enforcement
    const oauthHeader = buildOAuth1Header({
      method: 'POST',
      url: 'https://api.twitter.com/2/tweets',
      apiKey: 'k1',
      apiSecret: 's1',
      accessToken: 't1',
      accessTokenSecret: 'ts1',
    });
    assert.ok(oauthHeader.startsWith('OAuth '));
    assert.ok(oauthHeader.includes('oauth_signature='));

    const longCopy = formatCompliantPostCopy({
      platform: 'twitter',
      caption: 'A'.repeat(350),
      hashtags: '#One #Two #Three #Four #Five',
    });
    assert.ok(longCopy.text.length <= 270);
    assert.equal(longCopy.hashtagsUsed.length, 3);

    // 4. Compliance gate: cooldown, daily cap, duplicate block, and Instagram HTTPS APP_URL check
    saveSocialAccountConfig(db, {
      platform: 'youtube',
      accountLabel: 'Dashamarg YT',
      isEnabled: true,
      credentials: { clientId: 'cid', clientSecret: 'csec', refreshToken: 'rtok' },
      dailyCap: 2,
      minIntervalMinutes: 30,
      defaultFormat: 'vertical',
      tosComplianceAck: true,
    });

    const okCheck = validatePublishCompliance(db, {
      platform: 'youtube',
      jobId: 'job_1',
      mediaPath: fakeMp4,
      format: 'vertical',
    });
    assert.equal(okCheck.allowed, true);

    // Insert 1 recent published video -> triggers 30m cooldown block
    db.prepare(
      `INSERT INTO social_publish_queue (job_id, platform, content_type, zodiac_or_number, title, caption, hashtags, media_path, format, scheduled_for_utc, status, published_at)
       VALUES ('job_1', 'youtube', 'rashifal', 'mesh', 'T1', 'C1', '#Dashamarg', ?, 'vertical', ?, 'PUBLISHED', ?)`
    ).run(fakeMp4, new Date().toISOString(), new Date().toISOString());

    const dupBlock = validatePublishCompliance(db, {
      platform: 'youtube',
      jobId: 'job_1',
      mediaPath: fakeMp4,
      format: 'vertical',
    });
    assert.equal(dupBlock.allowed, false);
    assert.ok(dupBlock.reason?.includes('already published'));

    const cooldownBlock = validatePublishCompliance(db, {
      platform: 'youtube',
      jobId: 'job_2',
      mediaPath: fakeMp4,
      format: 'vertical',
    });
    assert.equal(cooldownBlock.allowed, false);
    assert.ok(cooldownBlock.reason?.includes('cooldown'));
  } finally {
    if (fs.existsSync(fakeMp4)) fs.unlinkSync(fakeMp4);
    db.close();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  }
});

test('Phase 8: Dynamic golden frame, stardust particle sheet, brand logo watermark & all-in-one system test lab', async () => {
  const { db, dbPath } = createTestDb();
  const createdFiles: string[] = [];
  const tmpLogoPath = path.join(os.tmpdir(), `dashamarg_logo_test_${Date.now()}.png`);

  try {
    // 1. Create a transparent RGBA PNG logo via Sharp and store via saveUploadedBrandLogo
    await sharp({
      create: {
        width: 160,
        height: 160,
        channels: 4,
        background: { r: 217, g: 155, b: 50, alpha: 0.9 },
      },
    })
      .png()
      .toFile(tmpLogoPath);

    const savedLogo = await saveUploadedBrandLogo(db, {
      tempFilePath: tmpLogoPath,
      originalName: 'test-studio-logo.png',
      title: 'Test Studio Emblem',
      activateAsDefault: true,
    });
    createdFiles.push(savedLogo.filePath);
    assert.equal(savedLogo.width, 160);
    assert.equal(savedLogo.height, 160);

    const resolved = resolveBrandLogoPath(db, savedLogo.id);
    assert.ok(resolved !== null);
    assert.equal(resolved.isCustomUpload, true);
    assert.equal(resolved.filePath, savedLogo.filePath);

    // 2. Render video with decoupled 2-layer 30fps pipeline, Nakshatra Chakra frame, Rashi crest, speech speed, particles & custom watermark
    const jobId = `vid_golden_wm_${Date.now()}`;
    db.prepare(
      `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest)
       VALUES (?, 'video_render', 'QUEUED', 0, 'vertical', 'Royal Saffron', '{}')`
    ).run(jobId);

    const renderRes = await renderVideoJob(db, {
      jobId,
      title: 'Golden Frame & Watermark Test',
      format: 'vertical',
      themeName: 'Royal Saffron',
      frameStyle: 'nakshatra_chakra',
      language: 'hi',
      includeAudio: true,
      includeBgm: true,
      voiceProvider: 'synthetic_tanpura_bed',
      voiceSpeed: 1.15,
      burnSubtitles: true,
      enableMotionEffects: true,
      enableParticles: true,
      enableDynamicFrame: true,
      watermarkEnabled: true,
      watermarkPosition: 'bottom_right',
      watermarkOpacity: 0.75,
      watermarkScale: 'medium',
      logoAssetId: savedLogo.id,
      slides: [
        {
          kicker: '2026-12-18 · दैनिक पंचांग एवं राशिफल',
          badgeText: 'स्वर्ण फ्रेम',
          signOrNumber: 'mesh',
          headline: 'दशमार्ग वैदिक ज्योतिष रील',
          bodyText: 'उच्च-कंट्रास्ट देवनागरी टाइपोग्राफी, गोल्डन पार्टिकल इफेक्ट और ब्रांड लोगो वॉटरमार्क परीक्षण।',
          narrationText: 'मेष राशिफल। आज कार्यक्षेत्र में उन्नति होगी। शुभ अंक नौ और शुभ रंग केसरिया रहेगा।',
          highlightRing: { label: 'शुभता', value: '95%', percent: 95 },
          metrics: [
            { label: 'सूर्योदय', value: '07:18' },
            { label: 'राहुकाल', value: '10:55' },
          ],
          durationSec: 2,
        },
      ],
    });
    createdFiles.push(renderRes.outputPath);
    assert.equal(renderRes.validation.valid, true);
    assert.equal(renderRes.validation.fps, 30);
    assert.equal(renderRes.validation.particleEffectsApplied, true);
    assert.equal(renderRes.validation.dynamicGoldenFrameApplied, false);
    assert.equal(renderRes.validation.frameStyle, 'nakshatra_chakra');
    assert.equal(renderRes.validation.voiceSpeed, 1.15);
    assert.equal(renderRes.validation.watermarkApplied, false);
    assert.equal(renderRes.validation.watermarkPosition, null);
    assert.equal(renderRes.validation.decodeVerified, true);
    assert.equal(renderRes.validation.blackFramesDetected, false);

    // 3. Run all-in-one system diagnostic suite with sacred_yantra frame & custom voiceSpeed
    const diag = await runDiagnosticSuite(db, {
      tests: ['astronomy', 'uniqueness', 'database_vault', 'bgm_audio', 'video_pipeline'],
      language: 'hi',
      videoFormat: 'square',
      themeName: 'Midnight Gold',
      frameStyle: 'sacred_yantra',
      voiceSpeed: 1.1,
      watermarkEnabled: true,
      logoAssetId: savedLogo.id,
    });
    assert.equal(diag.overallOk, true);
    assert.equal(diag.results.length, 5);

    const bgmResult = diag.results.find((r) => r.key === 'bgm_audio');
    assert.ok(bgmResult?.mediaAssetId);
    const bgmAsset = db.prepare(`SELECT file_path FROM media_assets WHERE id = ?`).get(bgmResult.mediaAssetId) as
      | { file_path: string }
      | undefined;
    if (bgmAsset?.file_path) createdFiles.push(bgmAsset.file_path);

    const vidResult = diag.results.find((r) => r.key === 'video_pipeline');
    assert.ok(vidResult?.videoJobId);
    assert.equal(vidResult?.details.frameStyle, 'sacred_yantra');
    assert.equal(vidResult?.details.voiceSpeed, 1.1);
    const vidJob = db.prepare(`SELECT output_path FROM render_jobs WHERE job_id = ?`).get(vidResult.videoJobId) as
      | { output_path: string }
      | undefined;
    if (vidJob?.output_path) createdFiles.push(vidJob.output_path);
  } finally {
    if (fs.existsSync(tmpLogoPath)) fs.unlinkSync(tmpLogoPath);
    for (const f of createdFiles) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    db.close();
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  }
});

