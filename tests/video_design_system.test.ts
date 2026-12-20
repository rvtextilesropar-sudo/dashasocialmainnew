import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import express from 'express';
import {
  ANIMATION_LIST,
  buildTemplateFrameSvg,
  buildTemplateSlideSvg,
  DEFAULT_VIDEO_DESIGN_PREFERENCES,
  TEMPLATE_LIST,
  VIDEO_TEMPLATES,
} from '../src/shared/videoDesignSystem';

const tmpDir = path.join(os.tmpdir(), `dashamarg_vds_${Date.now()}`);
const tmpDbPath = path.join(tmpDir, 'vds_test.db');

let baseUrl = '';
let server: http.Server;
let cookieHeader = '';

before(async () => {
  fs.mkdirSync(tmpDir, { recursive: true });
  process.env.STORAGE_DIR = tmpDir;
  process.env.DATABASE_PATH = tmpDbPath;
  process.env.JWT_SECRET = 'unit_test_vds_jwt_secret_dashamarg_2026';
  process.env.JWT_REFRESH_SECRET = 'unit_test_vds_refresh_secret_dashamarg_2026';

  const { ensureStorageDirectories } = await import('../src/server/config');
  const { getDb } = await import('../src/server/db/database');
  const { createApiRouter } = await import('../src/server/api/routes');

  ensureStorageDirectories();
  getDb();

  const app = express();
  app.use(express.json());
  app.use('/api/v1', createApiRouter());

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  const bootRes = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'studio-admin@dashamarg.com',
      fullName: 'Studio Admin',
      password: 'StudioAdmin!2026',
    }),
  });
  assert.equal(bootRes.status, 201);
  const setCookies = bootRes.headers.getSetCookie ? bootRes.headers.getSetCookie() : [];
  cookieHeader = setCookies.map((sc) => sc.split(';')[0]).join('; ');
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Video Design catalog exposes only Vedic Broadcast Reel and preserves audio & watermark settings', async () => {
  const { getDb } = await import('../src/server/db/database');
  const { getAppSetting } = await import('../src/server/services/factory_service');

  const db = getDb();
  const initialVoice = getAppSetting<Record<string, unknown>>(db, 'voice', {});
  const initialBrand = getAppSetting<Record<string, unknown>>(db, 'brand', {});

  const catRes = await fetch(`${baseUrl}/api/v1/video-design/catalog`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(catRes.status, 200);
  const catalog = (await catRes.json()) as {
    templates: typeof TEMPLATE_LIST;
    animations: typeof ANIMATION_LIST;
    preferences: typeof DEFAULT_VIDEO_DESIGN_PREFERENCES;
    defaults: typeof DEFAULT_VIDEO_DESIGN_PREFERENCES;
  };

  assert.equal(catalog.templates.length, 72);
  assert.equal(catalog.templates[0].id, 'vedic_broadcast_reel');
  assert.equal(catalog.templates.filter((t) => t.colors.isLightTheme).length, 36);
  assert.equal(catalog.templates.filter((t) => !t.colors.isLightTheme).length, 36);
  assert.equal(catalog.animations.length, 4);
  assert.equal(catalog.preferences.defaultTemplateId, 'vedic_broadcast_reel');
  assert.equal(catalog.preferences.defaultVerticalTemplateId, 'vedic_broadcast_reel');
  assert.equal(catalog.preferences.defaultAnimationId, 'cinematic');
  assert.equal(catalog.preferences.currentTemplateId, 'vedic_broadcast_reel');
  assert.equal(catalog.preferences.currentAnimationId, 'cinematic');
  assert.equal(catalog.preferences.presenterEnabled, true);
  assert.equal(catalog.preferences.showSubscribeCta, true);
  assert.equal(catalog.defaults.defaultTemplateId, 'vedic_broadcast_reel');
  assert.equal(catalog.defaults.defaultVerticalTemplateId, 'vedic_broadcast_reel');
  assert.equal(catalog.defaults.defaultAnimationId, 'cinematic');

  const { resolveDefaultTemplateForFormat, resolveVideoTemplate, VIDEO_TEMPLATES } = await import('../src/shared/videoDesignSystem');
  assert.equal(resolveDefaultTemplateForFormat(catalog.preferences, 'vertical'), 'vedic_broadcast_reel');
  assert.equal(resolveDefaultTemplateForFormat(catalog.preferences, 'landscape'), 'vedic_broadcast_reel');
  assert.equal(resolveDefaultTemplateForFormat(catalog.preferences, 'square'), 'vedic_broadcast_reel');
  // Legacy template names resolve safely to vedic_broadcast_reel
  assert.equal(resolveVideoTemplate('royal_emerald').id, 'vedic_broadcast_reel');
  assert.equal(resolveVideoTemplate('Royal Emerald').id, 'vedic_broadcast_reel');
  // New deity and light templates resolve directly
  assert.equal(resolveVideoTemplate('laxmi_swarna_ivory').deityKey, 'laxmi');
  assert.equal(resolveVideoTemplate('shera_wali_crimson_gold').deityKey, 'shera_wali');
  assert.equal(resolveVideoTemplate('hanuman_sindoor_gold').deityKey, 'hanuman');
  assert.equal(resolveVideoTemplate('vishnu_vaikuntha_pearl').deityKey, 'vishnu');

  // Verify initial DB video settings align with Vedic Broadcast Reel + Cinematic
  const initialVideoSetting = getAppSetting<Record<string, unknown>>(db, 'video', {});
  assert.equal(initialVideoSetting.defaultTheme, 'Vedic Broadcast Reel');
  assert.equal(initialVideoSetting.defaultAnimation, 'cinematic');

  // Update animation preset without altering voice or brand settings
  const patchRes = await fetch(`${baseUrl}/api/v1/video-design/settings`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({
      defaultTemplateId: 'vedic_broadcast_reel',
      defaultAnimationId: 'devotional',
      currentTemplateId: 'vedic_broadcast_reel',
      currentAnimationId: 'dynamic',
    }),
  });
  assert.equal(patchRes.status, 200);
  const patched = (await patchRes.json()) as { preferences: typeof DEFAULT_VIDEO_DESIGN_PREFERENCES };
  assert.equal(patched.preferences.defaultTemplateId, 'vedic_broadcast_reel');
  assert.equal(patched.preferences.defaultAnimationId, 'devotional');
  assert.equal(patched.preferences.currentTemplateId, 'vedic_broadcast_reel');
  assert.equal(patched.preferences.currentAnimationId, 'dynamic');

  assert.deepEqual(getAppSetting<Record<string, unknown>>(db, 'voice', {}), initialVoice);
  assert.deepEqual(getAppSetting<Record<string, unknown>>(db, 'brand', {}), initialBrand);

  // Preview data endpoint builds 4 valid stages with layout validation
  const previewRes = await fetch(
    `${baseUrl}/api/v1/video-design/preview-data?contentType=rashifal&signOrNumber=mesh&language=hi&format=vertical&templateId=vedic_broadcast_reel`,
    { headers: { Cookie: cookieHeader } }
  );
  assert.equal(previewRes.status, 200);
  const previewData = (await previewRes.json()) as {
    slides: Array<{ stage?: string; headline: string; bodyText: string }>;
    layoutValidations: Array<{ valid: boolean; withinSafeMargins: boolean; noOverlapDetected: boolean; devanagariIntegrityOk: boolean }>;
  };
  assert.equal(previewData.slides.length, 4);
  assert.deepEqual(
    previewData.slides.map((s) => s.stage),
    ['opening', 'main', 'info', 'closing']
  );
  for (const v of previewData.layoutValidations) {
    assert.equal(v.valid, true);
    assert.equal(v.withinSafeMargins, true);
    assert.equal(v.noOverlapDetected, true);
    assert.equal(v.devanagariIntegrityOk, true);
  }

  // Reset restores Vedic Broadcast Reel + Cinematic
  const resetRes = await fetch(`${baseUrl}/api/v1/video-design/reset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(resetRes.status, 200);
  const resetJson = (await resetRes.json()) as { preferences: typeof DEFAULT_VIDEO_DESIGN_PREFERENCES };
  assert.equal(resetJson.preferences.defaultTemplateId, 'vedic_broadcast_reel');
  assert.equal(resetJson.preferences.defaultVerticalTemplateId, 'vedic_broadcast_reel');
  assert.equal(resetJson.preferences.defaultAnimationId, 'cinematic');
  assert.equal(resetJson.preferences.currentTemplateId, 'vedic_broadcast_reel');
  assert.equal(resetJson.preferences.currentAnimationId, 'cinematic');

  // Verify default centerpiece image endpoints
  const presListRes = await fetch(`${baseUrl}/api/v1/video-design/presenter/list`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(presListRes.status, 200);
  const presFileRes = await fetch(`${baseUrl}/api/v1/video-design/presenter/file`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(presFileRes.status, 200);
  const fileBuf = await presFileRes.arrayBuffer();
  assert.ok(fileBuf.byteLength > 10_000);

  // Verify deity cutouts and sculpted deities via presenter endpoint
  const laxmiFileRes = await fetch(`${baseUrl}/api/v1/video-design/presenter/file?templateId=laxmi_swarna_ivory`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(laxmiFileRes.status, 200);
  const laxmiBuf = await laxmiFileRes.arrayBuffer();
  assert.ok(laxmiBuf.byteLength > 10_000);

  const hanumanFileRes = await fetch(`${baseUrl}/api/v1/video-design/presenter/file?templateId=hanuman_saffron_ivory`, {
    headers: { Cookie: cookieHeader },
  });
  assert.equal(hanumanFileRes.status, 200);
  const hanumanBuf = await hanumanFileRes.arrayBuffer();
  assert.ok(hanumanBuf.byteLength > 5_000);

  const { buildBroadcastDeityCenterpieceSvg } = await import('../src/shared/broadcastReelComposer');
  for (const deity of ['surya', 'shiva', 'krishna', 'ram'] as const) {
    const deitySvg = buildBroadcastDeityCenterpieceSvg(deity, 360, 420);
    assert.ok(deitySvg.includes('<svg'), `Sculpted deity ${deity} must generate valid SVG`);
  }
});

test('Vedic Broadcast Reel validates zero overlap, safe margins, zero truncation, localization, and Shorts safe zones across HI/EN & all formats', async () => {
  const { getDb } = await import('../src/server/db/database');
  const { buildRichSlidesForContent } = await import('../src/server/services/auto_pipeline_service');
  const { getVideoDimensions } = await import('../src/server/engines/video_engine');
  const { validateSlideLayoutForTemplate } = await import('../src/server/engines/image_engine');
  const { getBroadcastStageGeometry } = await import('../src/shared/broadcastReelComposer');

  const db = getDb();
  const contentCases: Array<{ contentType: 'panchang' | 'rashifal' | 'numerology'; signOrNumber: string }> = [
    { contentType: 'panchang', signOrNumber: 'daily' },
    { contentType: 'rashifal', signOrNumber: 'vrishchik' },
    { contentType: 'rashifal', signOrNumber: 'dhanu' },
    { contentType: 'numerology', signOrNumber: 'mulank-5' },
  ];
  const formats: Array<'vertical' | 'landscape' | 'square'> = ['vertical', 'landscape', 'square'];
  const languages: Array<'hi' | 'en'> = ['hi', 'en'];

  for (const lang of languages) {
    for (const contentCase of contentCases) {
      const built = buildRichSlidesForContent(db, {
        date: '2026-12-18',
        locationId: 'ludhiana-in',
        contentType: contentCase.contentType,
        signOrNumber: contentCase.signOrNumber,
        language: lang,
        slideDurationSec: 4,
      });
      assert.equal(built.slides.length, 4, `${lang}/${contentCase.contentType} must produce 4 stage slides`);

      const meta = built.slides[0].broadcastMeta;
      assert.ok(meta, `${lang}/${contentCase.contentType} must attach broadcastMeta`);

      if (lang === 'en') {
        assert.ok(!/[\u0900-\u097F]/.test(meta.weekdayLabel), `English weekdayLabel mixed script: ${meta.weekdayLabel}`);
        assert.ok(!/[\u0900-\u097F]/.test(meta.ctaTagline), `English ctaTagline mixed script: ${meta.ctaTagline}`);
        assert.equal(meta.titleTop, 'Daily');
        assert.equal(meta.titleMain, 'Panchang');
      } else {
        assert.equal(meta.titleTop, 'दैनिक');
        assert.equal(meta.titleMain, 'पंचांग');
      }

      if (contentCase.contentType === 'numerology' && lang === 'hi') {
        assert.ok(
          meta.guidanceText.includes('। '),
          `Hindi Numerology guidance must join sentences cleanly with '। ': ${meta.guidanceText}`
        );
      }

      for (const format of formats) {
        const dims = getVideoDimensions(format);
        for (let idx = 0; idx < built.slides.length; idx++) {
          const slide = built.slides[idx];
          const report = validateSlideLayoutForTemplate({
            width: dims.width,
            height: dims.height,
            templateId: 'vedic_broadcast_reel',
            slide,
          });
          assert.equal(report.valid, true, `${lang}/${format}/${contentCase.contentType}/stage-${idx} failed: ${report.warnings.join('; ')}`);
          assert.equal(report.withinSafeMargins, true, `${lang}/${format}/stage-${idx} exceeded safe margins`);
          assert.equal(report.noOverlapDetected, true, `${lang}/${format}/stage-${idx} detected text overlap`);
          assert.equal(report.devanagariIntegrityOk, true, `${lang}/${format}/stage-${idx} dropped Devanagari glyphs`);
        }

        const rendered = buildTemplateSlideSvg({
          width: dims.width,
          height: dims.height,
          template: VIDEO_TEMPLATES.vedic_broadcast_reel,
          slide: built.slides[0],
          useRasterAssets: true,
        }).svg;

        // Strip intentional '...' ellipsis in taglines before verifying zero mid-word overflow truncation
        const sanitizedForEllipsis = rendered
          .replace(/Make your day positive\.\.\./g, '')
          .replace(/अपने दिन को सकारात्मक बनाएं\.\.\./g, '')
          .replace(/Know Your Day\.\.\./g, '');
        assert.ok(
          !sanitizedForEllipsis.includes('...') && !sanitizedForEllipsis.includes('…'),
          `${lang}/${format}/${contentCase.contentType} truncated text with ellipsis`
        );
        assert.ok(
          !rendered.includes('fill="#040614" fill-opacity="0.46"'),
          `${lang}/${format}/${contentCase.contentType} must not dim inactive cards`
        );
        assert.ok(
          !/<line\b[^>]*stroke="url\(/i.test(rendered),
          `Zero-height gradient <line> must not be emitted in ${format} (breaks in librsvg)`
        );
        assert.ok(
          rendered.includes('bGoldFocusBright'),
          `${format} must render ornate bGoldFocusBright filigree card borders`
        );
      }
    }
  }

  // Shorts / Reels bottom UI overlay safe zone check on Vertical 1080x1920
  const vGeom = getBroadcastStageGeometry(1080, 1920);
  assert.ok(vGeom.subscribePillBox.y + vGeom.subscribePillBox.h < 1620, 'Subscribe pill must clear bottom Reels UI overlay (>300px safe)');
  assert.ok(vGeom.subscribePillBox.x + vGeom.subscribePillBox.w <= 900, 'Subscribe pill & bell must clear right Reels action buttons');

  assert.equal(
    buildTemplateFrameSvg(1080, 1920, VIDEO_TEMPLATES.vedic_broadcast_reel).trim(),
    '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"></svg>'
  );
});

test('Creative PNG generation and 9:16 FFmpeg MP4 video rendering work for Rashifal, Panchang, and Numerology', async () => {
  const { getDb } = await import('../src/server/db/database');
  const { renderCreativeImage } = await import('../src/server/engines/image_engine');
  const { renderVideoJob } = await import('../src/server/engines/video_engine');
  const { buildRichSlidesForContent } = await import('../src/server/services/auto_pipeline_service');

  const db = getDb();

  // Creative PNG generation
  const out = await renderCreativeImage({
    format: 'zodiac_card',
    themeName: 'Vedic Broadcast Reel',
    templateId: 'vedic_broadcast_reel',
    kicker: '2026-12-18 · Ludhiana',
    headline: 'वृषभ राशिफल (Vrishabha)',
    bodyText: 'आज कार्य और आर्थिक निर्णयों में धैर्य और स्पष्टता से सफलता मिलेगी।',
    metrics: [
      { label: 'कुल स्कोर', value: '86/100' },
      { label: 'शुभ अंक', value: '6' },
    ],
  });
  assert.ok(fs.existsSync(out.filePath));
  assert.ok(out.sizeBytes > 10_000);
  fs.unlinkSync(out.filePath);

  // Real FFmpeg 9:16 Broadcast Reel MP4 verification across all 3 content types (all 4 stages)
  const broadcastCases: Array<{ contentType: 'rashifal' | 'panchang' | 'numerology'; signOrNumber: string }> = [
    { contentType: 'rashifal', signOrNumber: 'mesh' },
    { contentType: 'panchang', signOrNumber: 'daily' },
    { contentType: 'numerology', signOrNumber: 'mulank-5' },
  ];

  for (const bc of broadcastCases) {
    const built = buildRichSlidesForContent(db, {
      date: '2026-12-18',
      locationId: 'ludhiana-in',
      contentType: bc.contentType,
      signOrNumber: bc.signOrNumber,
      language: 'hi',
      slideDurationSec: 2,
    });
    const jobId = `vds_broadcast_${bc.contentType}_${Date.now()}`;
    db.prepare(
      `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest)
       VALUES (?, 'video_render', 'QUEUED', 0, 'vertical', 'Vedic Broadcast Reel', '{}')`
    ).run(jobId);

    const res = await renderVideoJob(db, {
      jobId,
      title: built.title,
      format: 'vertical',
      themeName: 'Vedic Broadcast Reel',
      templateId: 'vedic_broadcast_reel',
      animationPresetId: 'cinematic',
      language: 'hi',
      includeAudio: true,
      includeBgm: true,
      voiceProvider: 'synthetic_tanpura_bed',
      slides: built.slides,
      presenterEnabled: true,
    });

    assert.equal(res.validation.valid, true, `broadcast/${bc.contentType} errors: ${res.validation.errors.join('; ')}`);
    assert.equal(res.validation.width, 1080);
    assert.equal(res.validation.height, 1920);
    assert.equal(res.validation.decodeVerified, true);
    assert.equal(res.validation.blackFramesDetected, false);
    assert.equal(res.validation.hasAudioStream, true);
    assert.equal(res.validation.templateId, 'vedic_broadcast_reel');
    assert.equal(res.validation.layoutValidation?.allSlidesValid, true);
    assert.equal(res.validation.layoutValidation?.devanagariIntegrityOk, true);

    if (bc.contentType === 'rashifal') {
      const dlAttachmentRes = await fetch(`${baseUrl}/api/v1/videos/${encodeURIComponent(jobId)}/download?download=1`, {
        headers: { Cookie: cookieHeader },
      });
      assert.equal(dlAttachmentRes.status, 200);
      assert.ok((dlAttachmentRes.headers.get('content-disposition') || '').startsWith('attachment; filename='));
      const dlBytes = await dlAttachmentRes.arrayBuffer();
      assert.ok(dlBytes.byteLength > 10_000);

      const dlInlineRes = await fetch(`${baseUrl}/api/v1/videos/${encodeURIComponent(jobId)}/download`, {
        headers: { Cookie: cookieHeader },
      });
      assert.equal(dlInlineRes.status, 200);
      assert.ok((dlInlineRes.headers.get('content-disposition') || '').startsWith('inline; filename='));
      assert.equal(dlInlineRes.headers.get('accept-ranges'), 'bytes');
    }

    if (fs.existsSync(res.outputPath)) {
      fs.unlinkSync(res.outputPath);
    }
  }
});
