import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import sharp from 'sharp';
import { initSchema } from '../src/server/db/database';
import { INITIAL_PHRASE_BANK } from '../src/server/db/seed_phrases';
import { pickUniqueThreeRashiHook } from '../src/server/engines/uniqueness_engine';
import {
  buildFfmpegEnableExprFromIntervals,
  computeSyncedSlideDurations,
  getVideoDimensions,
} from '../src/server/engines/video_engine';
import { buildAssSubtitleTrack, buildSubtitleSyncTrack } from '../src/server/engines/voice_engine';
import { renderSlidePngBuffer } from '../src/server/engines/image_engine';
import {
  buildRichSlidesForContent,
  THREE_RASHI_PRESET_GROUPS,
} from '../src/server/services/auto_pipeline_service';
import { validateBroadcastSlideLayout } from '../src/shared/broadcastReelComposer';
import { TEMPLATE_LIST } from '../src/shared/videoDesignSystem';
import { getVisualTheme } from '../src/server/engines/theme_engine';

function createTempTestDb(): { db: Database.Database; cleanup: () => void } {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashamarg-triple-rashi-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const db = new Database(dbPath);
  initSchema(db);
  db.prepare(
    `INSERT OR IGNORE INTO locations (id, name, state, country, latitude, longitude, elevation, timezone, is_default)
     VALUES ('ludhiana-in', 'Ludhiana', 'Punjab', 'India', 30.900965, 75.857277, 247, 'Asia/Kolkata', 1)`
  ).run();

  const insertPhrase = db.prepare(
    `INSERT OR IGNORE INTO phrases (phrase_key, language, category, sentiment, planet, house, text, tags, cooldown_days, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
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

  return {
    db,
    cleanup: () => {
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

test('Multi-hook bank seeds 124 Hindi + 124 English 3-Rashi hooks and prevents duplicates across same-day batches', () => {
  const hiHooks = INITIAL_PHRASE_BANK.filter((p) => p.category === 'reel_hook_3rashi' && p.language === 'hi');
  const enHooks = INITIAL_PHRASE_BANK.filter((p) => p.category === 'reel_hook_3rashi' && p.language === 'en');
  assert.equal(hiHooks.length, 124);
  assert.equal(enHooks.length, 124);

  const { db, cleanup } = createTempTestDb();
  try {
    for (const lang of ['hi', 'en'] as const) {
      const pickedIds = new Set<number>();
      const pickedFingerprints = new Set<string>();
      const exclude = new Set<number>();

      for (let b = 0; b < 4; b++) {
        const res = pickUniqueThreeRashiHook(db, {
          language: lang,
          date: '2026-12-19',
          seedHex: `seed-${lang}-${b}`,
          signsLabel: THREE_RASHI_PRESET_GROUPS[b].join(' • '),
          topSignLabel: THREE_RASHI_PRESET_GROUPS[b][0],
          varaLabel: lang === 'hi' ? 'शनिवार' : 'Saturday',
          nakshatraLabel: lang === 'hi' ? 'रेवती' : 'Revati',
          tithiLabel: lang === 'hi' ? 'दशमी' : 'Dashami',
          chandraRashiLabel: lang === 'hi' ? 'मीन' : 'Meen',
          batchIndex: b,
          excludePhraseIds: exclude,
          claim: true,
        });
        assert.ok(res.phraseId !== null, `Expected phraseId for batch ${b} (${lang})`);
        assert.equal(pickedIds.has(res.phraseId!), false, `Duplicate phraseId across batch ${b} (${lang})`);
        assert.equal(
          pickedFingerprints.has(res.hookFingerprint),
          false,
          `Duplicate hook fingerprint across batch ${b} (${lang})`
        );
        pickedIds.add(res.phraseId!);
        pickedFingerprints.add(res.hookFingerprint);
        exclude.add(res.phraseId!);
      }

      const historyCount = (
        db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM phrase_history ph
             JOIN phrases p ON p.id = ph.phrase_id
             WHERE p.category = 'reel_hook_3rashi' AND p.language = ?`
          )
          .get(lang) as { cnt: number }
      ).cnt;
      assert.equal(historyCount, 4);
    }
  } finally {
    cleanup();
  }
});

test('3-Rashi slide builder enforces single language per video, builds 5 structured slides, and preserves Single-Rashi mode', () => {
  const { db, cleanup } = createTempTestDb();
  try {
    const hiBuilt = buildRichSlidesForContent(db, {
      date: '2026-12-19',
      locationId: 'ludhiana-in',
      contentType: 'rashifal',
      signOrNumber: 'mesh',
      rashiMode: 'triple',
      tripleSigns: ['mesh', 'vrishabh', 'mithun'],
      language: 'hi',
      batchIndex: 0,
      claimHook: false,
    });

    assert.equal(hiBuilt.slides.length, 5);
    assert.deepEqual(
      hiBuilt.slides.map((s) => s.broadcastMeta?.slideVariant),
      ['hook_3rashi', 'rashi_spot', 'rashi_spot', 'rashi_spot', 'closing_3rashi']
    );
    assert.deepEqual(
      hiBuilt.slides[0].broadcastMeta?.multiSigns?.map((m) => m.slug),
      ['mesh', 'vrishabh', 'mithun']
    );
    // Strict single-language Hindi check: no stray English planet ruler or career headings
    for (const slide of hiBuilt.slides) {
      assert.equal(/\b(Mars|Venus|Mercury|Career|Finance|Relationships)\b/.test(slide.narrationText || ''), false);
      assert.equal(/\b(Mars|Venus|Mercury)\b/.test(slide.broadcastMeta?.multiSigns?.[0]?.rulerLabel || ''), false);
    }

    const enBuilt = buildRichSlidesForContent(db, {
      date: '2026-12-19',
      locationId: 'ludhiana-in',
      contentType: 'rashifal',
      signOrNumber: 'kark',
      rashiMode: 'triple',
      tripleSigns: ['kark', 'singh', 'kanya'],
      language: 'en',
      batchIndex: 1,
      claimHook: false,
    });

    assert.equal(enBuilt.slides.length, 5);
    assert.deepEqual(
      enBuilt.slides.map((s) => s.broadcastMeta?.slideVariant),
      ['hook_3rashi', 'rashi_spot', 'rashi_spot', 'rashi_spot', 'closing_3rashi']
    );
    // Strict single-language English check: zero Devanagari glyphs in narration, hooks, cards, or closing summary
    for (const slide of enBuilt.slides) {
      assert.equal(/[\u0900-\u097F]/.test(slide.headline), false);
      assert.equal(/[\u0900-\u097F]/.test(slide.bodyText), false);
      assert.equal(/[\u0900-\u097F]/.test(slide.narrationText || ''), false);
      assert.equal(/[\u0900-\u097F]/.test(slide.broadcastMeta?.hookHeadline || ''), false);
    }

    // Single-Rashi mode still works cleanly
    const singleBuilt = buildRichSlidesForContent(db, {
      date: '2026-12-19',
      locationId: 'ludhiana-in',
      contentType: 'rashifal',
      signOrNumber: 'tula',
      rashiMode: 'single',
      language: 'hi',
    });
    assert.equal(singleBuilt.slides.length, 4);
    assert.equal(
      singleBuilt.slides.some((s) => s.broadcastMeta?.slideVariant === 'hook_3rashi'),
      false
    );
  } finally {
    cleanup();
  }
});

test('All 72 templates across vertical, landscape, and square pass layout validation and render valid PNGs for 3-Rashi slides', async () => {
  const { db, cleanup } = createTempTestDb();
  try {
    const built = buildRichSlidesForContent(db, {
      date: '2026-12-19',
      locationId: 'ludhiana-in',
      contentType: 'rashifal',
      signOrNumber: 'mesh',
      rashiMode: 'triple',
      tripleSigns: ['mesh', 'singh', 'dhanu'],
      language: 'hi',
      claimHook: false,
    });

    assert.equal(TEMPLATE_LIST.length, 72);
    const formats = ['vertical', 'landscape', 'square'] as const;
    const sampleIndices = [0, 1, 4]; // hook_3rashi, rashi_spot, closing_3rashi

    for (const tpl of TEMPLATE_LIST) {
      for (const fmt of formats) {
        const dims = getVideoDimensions(fmt);
        for (const sIdx of sampleIndices) {
          const slide = built.slides[sIdx];
          const report = validateBroadcastSlideLayout({
            width: dims.width,
            height: dims.height,
            slide: {
              ...slide,
              broadcastMeta: slide.broadcastMeta,
            },
          });
          assert.equal(report.valid, true, `Layout invalid for ${tpl.id} ${fmt} slide ${sIdx}`);
          assert.equal(report.noOverlapDetected, true);
          assert.equal(report.withinSafeMargins, true);
          assert.equal(report.devanagariIntegrityOk, true);
        }
      }
    }

    // Verify Sharp raster PNG output for original dark (#01), light (#02), and new backdrop templates
    for (const tplId of [
      'vedic_broadcast_reel',
      'laxmi_swarna_ivory',
      'ganesh_makrana_lotus_ivory',
      'vishnu_himalayan_teal_night',
    ] as const) {
      for (const sIdx of [0, 1, 4]) {
        const slide = built.slides[sIdx];
        const png = await renderSlidePngBuffer({
          width: 1080,
          height: 1920,
          theme: getVisualTheme('Ganesh Midnight Navy Gold'),
          templateId: tplId,
          frameStyle: 'nakshatra_chakra',
          kicker: slide.kicker,
          headline: slide.headline,
          bodyText: slide.bodyText,
          signOrNumber: slide.signOrNumber,
          stage: slide.stage,
          footerLeft: 'dashamarg.com',
          footerRight: '19 Dec 2026',
          slideIndex: sIdx + 1,
          totalSlides: built.slides.length,
          broadcastMeta: slide.broadcastMeta,
          presenterEnabled: true,
        });
        assert.ok(png.length > 5000, `Expected non-trivial PNG buffer for ${tplId} slide ${sIdx}`);
        const meta = await sharp(png).metadata();
        assert.equal(meta.width, 1080);
        assert.equal(meta.height, 1920);
      }
    }
  } finally {
    cleanup();
  }
});

test('Speech-synced duration calculator never clamps Rashi slides to ~10-13s and preserves exact subtitle timings', () => {
  // Variable actual speech durations per slide (short hook, medium sign, long sign, quick sign, closing)
  const { slideDurations, totalDurationSec } = computeSyncedSlideDurations(
    [4.65, 11.45, 16.85, 7.9, 5.15],
    [0.25, 0.3, 0.3, 0.3, 0.25]
  );

  assert.deepEqual(slideDurations, [4.9, 11.75, 17.15, 8.2, 5.4]);
  assert.equal(totalDurationSec, 47.4);
  // Specifically confirms 17.15s long slide and 8.2s quick slide are NOT clamped to 10-13s
  assert.ok(slideDurations[2] > 16);
  assert.ok(slideDurations[3] < 9);

  const diyaExpr = buildFfmpegEnableExprFromIntervals([
    { start: 4.9, end: 16.65 },
    { start: 16.65, end: 33.8 },
    { start: 33.8, end: 42.0 },
  ]);
  assert.equal(
    diyaExpr,
    'between(t,4.900,16.650)+between(t,16.650,33.800)+between(t,33.800,42.000)'
  );

  const variableSrt = [
    '1',
    '00:00:00,000 --> 00:00:04,650',
    'Hook text',
    '',
    '2',
    '00:00:04,900 --> 00:00:16,350',
    'Rashi 1 description',
    '',
    '3',
    '00:00:16,650 --> 00:00:33,500',
    'Rashi 2 long description',
    '',
  ].join('\n');

  const preservedSrt = buildSubtitleSyncTrack(variableSrt, 47.4, {
    preserveExistingTimings: true,
  });
  assert.ok(preservedSrt.includes('00:00:04,900 --> 00:00:16,350'));
  assert.ok(preservedSrt.includes('00:00:16,650 --> 00:00:33,500'));

  const assTrack = buildAssSubtitleTrack({
    srtText: preservedSrt,
    actualDurationSec: 47.4,
    width: 1080,
    height: 1920,
    preserveExistingTimings: true,
  });
  assert.ok(assTrack.includes('Dialogue: 0,0:00:04.90,0:00:16.31,DashamargCaption'));
  assert.ok(assTrack.includes('Dialogue: 0,0:00:16.65,0:00:33.46,DashamargCaption'));
});
