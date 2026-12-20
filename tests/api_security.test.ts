import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import express from 'express';
import sharp from 'sharp';

const tmpDir = path.join(os.tmpdir(), `dashamarg_api_sec_${Date.now()}`);
const tmpDbPath = path.join(tmpDir, 'api_test.db');

let baseUrl = '';
let server: http.Server;
let resolveConfinedPathFn: (baseDir: string, targetPath: string) => string | null;

before(async () => {
  fs.mkdirSync(tmpDir, { recursive: true });
  process.env.STORAGE_DIR = tmpDir;
  process.env.DATABASE_PATH = tmpDbPath;
  process.env.JWT_SECRET = 'unit_test_jwt_secret_dashamarg_2026_alpha';
  process.env.JWT_REFRESH_SECRET = 'unit_test_refresh_secret_dashamarg_2026_beta';

  const { ensureStorageDirectories } = await import('../src/server/config');
  const { getDb } = await import('../src/server/db/database');
  const { createApiRouter } = await import('../src/server/api/routes');
  const { resolveConfinedPath } = await import('../src/server/core/security');

  resolveConfinedPathFn = resolveConfinedPath;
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
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

function extractCookieMap(res: Response): Record<string, string> {
  const map: Record<string, string> = {};
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const sc of setCookies) {
    const first = sc.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) {
      map[first.slice(0, idx)] = first.slice(idx + 1);
    }
  }
  return map;
}

test('Phase 6 API & Security suite: Auth cookies, CSRF guard, Refresh rotation, RBAC, Rate limit, Voice 503 & Traversal', async () => {
  // 1. Unauthenticated requests are blocked (including ignored ?token= query param)
  const unauthRes = await fetch(`${baseUrl}/api/v1/content?token=fake_jwt_leak`);
  assert.equal(unauthRes.status, 401);

  // 2. Bootstrap initial Admin account -> receives HttpOnly cookies
  const bootStatus1 = await (await fetch(`${baseUrl}/api/v1/auth/bootstrap-status`)).json();
  assert.equal(bootStatus1.needsInitialAdmin, true);

  const bootRes = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'chief@dashamarg.com',
      fullName: 'Chief Astrologer',
      password: 'AdminPassword!2026',
    }),
  });
  assert.equal(bootRes.status, 201);
  const bootCookies = extractCookieMap(bootRes);
  assert.ok(bootCookies.dashamarg_access);
  assert.ok(bootCookies.dashamarg_refresh);
  const rawSetCookie = (bootRes.headers.getSetCookie?.() || []).join('\n');
  assert.ok(rawSetCookie.includes('HttpOnly'));

  // Public bootstrap is permanently closed once admin exists
  const secondBoot = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'attacker@example.com',
      fullName: 'Attacker',
      password: 'Password1234',
    }),
  });
  assert.equal(secondBoot.status, 403);

  const adminCookieHeader = `dashamarg_access=${bootCookies.dashamarg_access}; dashamarg_refresh=${bootCookies.dashamarg_refresh}`;

  // 3. CSRF Guard blocks cookie-authenticated POST without matching Origin or X-Requested-With
  const csrfBlocked = await fetch(`${baseUrl}/api/v1/phrases`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: adminCookieHeader,
      Origin: 'https://evil-attacker.example',
    },
    body: JSON.stringify({
      phraseKey: 'evil_csrf_key',
      language: 'en',
      category: 'hook',
      text: 'Should be rejected by CSRF origin guard',
    }),
  });
  assert.equal(csrfBlocked.status, 403);

  // 4. Refresh token rotation & replay rejection
  const rotRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      Cookie: `dashamarg_refresh=${bootCookies.dashamarg_refresh}`,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(rotRes.status, 200);
  const rotCookies = extractCookieMap(rotRes);
  assert.ok(rotCookies.dashamarg_refresh);
  assert.notEqual(rotCookies.dashamarg_refresh, bootCookies.dashamarg_refresh);

  // Replaying old refresh token MUST fail 401
  const replayRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      Cookie: `dashamarg_refresh=${bootCookies.dashamarg_refresh}`,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(replayRes.status, 401);

  const currentAdminCookie = `dashamarg_access=${rotCookies.dashamarg_access}; dashamarg_refresh=${rotCookies.dashamarg_refresh}`;

  // 5. Admin provisions an Editor account and verifies RBAC isolation
  const createEditorRes = await fetch(`${baseUrl}/api/v1/users`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: currentAdminCookie,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({
      email: 'editor@dashamarg.com',
      fullName: 'Studio Editor',
      password: 'EditorPassword!2026',
      role: 'editor',
    }),
  });
  assert.equal(createEditorRes.status, 201);

  const editorLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'editor@dashamarg.com',
      password: 'EditorPassword!2026',
    }),
  });
  assert.equal(editorLoginRes.status, 200);
  const editorCookies = extractCookieMap(editorLoginRes);
  const editorCookieHeader = `dashamarg_access=${editorCookies.dashamarg_access}; dashamarg_refresh=${editorCookies.dashamarg_refresh}`;

  // Editor denied Admin-only endpoints
  const editorSettingsDenied = await fetch(`${baseUrl}/api/v1/settings/astronomy`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: editorCookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({ nodeMode: 'mean' }),
  });
  assert.equal(editorSettingsDenied.status, 403);

  const editorBackupDenied = await fetch(`${baseUrl}/api/v1/system/backup`, {
    method: 'POST',
    headers: {
      Cookie: editorCookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(editorBackupDenied.status, 403);

  // Admin allowed to trigger online SQLite WAL backup
  const adminBackupOk = await fetch(`${baseUrl}/api/v1/system/backup`, {
    method: 'POST',
    headers: {
      Cookie: currentAdminCookie,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(adminBackupOk.status, 201);
  const backupBody = (await adminBackupOk.json()) as { integrityCheck: string };
  assert.equal(backupBody.integrityCheck, 'ok');

  // 6. Voiceover endpoint returns honest 503 if TTS engine is unavailable (never fakes speech with BGM)
  const healthRes = await (await fetch(`${baseUrl}/api/v1/voice/health`, { headers: { Cookie: editorCookieHeader } })).json();
  if (!healthRes.automatedTtsReady) {
    const ttsRes = await fetch(`${baseUrl}/api/v1/voice/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: editorCookieHeader,
        'X-Requested-With': 'DashamargStudio',
      },
      body: JSON.stringify({
        text: 'आज का शुभ वैदिक पंचांग विवरण',
        language: 'hi',
        provider: 'piper_local',
      }),
    });
    assert.equal(ttsRes.status, 503);
    const ttsErr = (await ttsRes.json()) as { voiceoverProduced: boolean };
    assert.equal(ttsErr.voiceoverProduced, false);
  }

  // 7. File path confinement & export traversal check
  assert.equal(resolveConfinedPathFn(path.join(tmpDir, 'exports'), path.join(tmpDir, 'exports', '../../etc/passwd')), null);
  const traversalDownload = await fetch(`${baseUrl}/api/v1/exports/..%2F..%2Fpackage.json/download`, {
    headers: { Cookie: editorCookieHeader },
  });
  assert.equal(traversalDownload.status, 404);

  // 7B. Encrypted social accounts RBAC & masked non-disclosure + auto-batch video queue
  const editorSocialDenied = await fetch(`${baseUrl}/api/v1/social/accounts/youtube`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: editorCookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({
      accountLabel: 'HackerYT',
      isEnabled: true,
      credentials: { clientId: 'a', clientSecret: 'b', refreshToken: 'c' },
      dailyCap: 4,
      minIntervalMinutes: 60,
      defaultFormat: 'vertical',
      tosComplianceAck: true,
    }),
  });
  assert.equal(editorSocialDenied.status, 403);

  const adminSocialSave = await fetch(`${baseUrl}/api/v1/social/accounts/youtube`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: currentAdminCookie,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({
      accountLabel: 'Dashamarg Official',
      isEnabled: true,
      credentials: {
        clientId: 'client_1234',
        clientSecret: 'GOCSPX_SUPER_SECRET_TOKEN_VALUE',
        refreshToken: '1//REFRESH_SUPER_SECRET_9999',
      },
      dailyCap: 5,
      minIntervalMinutes: 60,
      defaultFormat: 'vertical',
      tosComplianceAck: true,
    }),
  });
  assert.equal(adminSocialSave.status, 200);
  const socialText = await adminSocialSave.text();
  assert.ok(!socialText.includes('GOCSPX_SUPER_SECRET_TOKEN_VALUE'));
  assert.ok(!socialText.includes('1//REFRESH_SUPER_SECRET_9999'));

  // Signed public-media endpoint rejects unsigned requests
  const unsignedMedia = await fetch(`${baseUrl}/api/v1/public-media/nonexistent_job`);
  assert.equal(unsignedMedia.status, 401);

  // 7C. Brand logo upload, watermark settings & system diagnostics lab auth/functionality
  const unauthBranding = await fetch(`${baseUrl}/api/v1/branding`);
  assert.equal(unauthBranding.status, 401);

  const unauthDiag = await fetch(`${baseUrl}/api/v1/diagnostics/run`, { method: 'POST' });
  assert.equal(unauthDiag.status, 401);

  const pngLogoBuf = await sharp({
    create: { width: 96, height: 96, channels: 4, background: { r: 198, g: 164, b: 91, alpha: 1 } },
  })
    .png()
    .toBuffer();

  const logoForm = new FormData();
  logoForm.append('logo', new Blob([new Uint8Array(pngLogoBuf)], { type: 'image/png' }), 'brand.png');
  logoForm.append('activateAsDefault', 'true');

  const logoUploadRes = await fetch(`${baseUrl}/api/v1/branding/logo`, {
    method: 'POST',
    headers: {
      Cookie: currentAdminCookie,
      'X-Requested-With': 'DashamargStudio',
    },
    body: logoForm,
  });
  assert.equal(logoUploadRes.status, 201);
  const logoPayload = (await logoUploadRes.json()) as {
    logo: { id: number; width: number };
    config: { logoAssetId: number | null };
  };
  assert.equal(logoPayload.logo.width, 96);
  assert.equal(logoPayload.config.logoAssetId, logoPayload.logo.id);

  const streamLogoRes = await fetch(`${baseUrl}/api/v1/media/${logoPayload.logo.id}/stream`, {
    headers: { Cookie: currentAdminCookie },
  });
  assert.equal(streamLogoRes.status, 200);

  const downloadLogoRes = await fetch(`${baseUrl}/api/v1/media/${logoPayload.logo.id}/stream?download=1`, {
    headers: { Cookie: currentAdminCookie },
  });
  assert.equal(downloadLogoRes.status, 200);
  assert.ok((downloadLogoRes.headers.get('content-disposition') || '').startsWith('attachment; filename='));

  const wmPatchRes = await fetch(`${baseUrl}/api/v1/branding/settings`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: currentAdminCookie,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({
      watermarkEnabled: true,
      watermarkPosition: 'bottom_left',
      watermarkOpacity: 0.7,
      watermarkScale: 'small',
      logoAssetId: logoPayload.logo.id,
      frameStyle: 'sacred_yantra',
    }),
  });
  assert.equal(wmPatchRes.status, 200);
  const wmUpdated = (await wmPatchRes.json()) as {
    config: { watermarkPosition: string; watermarkOpacity: number; frameStyle: string };
  };
  assert.equal(wmUpdated.config.watermarkPosition, 'bottom_left');
  assert.equal(wmUpdated.config.watermarkOpacity, 0.7);
  assert.equal(wmUpdated.config.frameStyle, 'sacred_yantra');

  // 7D. Frame templates, Vertical Reel presets, Creative frameStyle, and Data Bank RBAC + cleanup
  const unauthDataBank = await fetch(`${baseUrl}/api/v1/data-bank`);
  assert.equal(unauthDataBank.status, 401);

  const tplRes = await fetch(`${baseUrl}/api/v1/videos/templates`, {
    headers: { Cookie: editorCookieHeader },
  });
  assert.equal(tplRes.status, 200);
  const tplPayload = (await tplRes.json()) as {
    frameStyles: Array<{ id: string }>;
    presets: Array<{ id: string; frameStyle: string }>;
  };
  assert.equal(tplPayload.frameStyles.length, 6);
  assert.equal(tplPayload.presets.length, 6);

  const creativeGenRes = await fetch(`${baseUrl}/api/v1/creatives/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: editorCookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({
      format: 'zodiac_card',
      themeName: 'Cosmic Indigo',
      frameStyle: 'navagraha_stars',
      signSlug: 'mesh',
      language: 'hi',
    }),
  });
  assert.equal(creativeGenRes.status, 201);
  const creativePayload = (await creativeGenRes.json()) as { id: number; width: number; height: number };
  assert.equal(creativePayload.width, 1080);
  assert.equal(creativePayload.height, 1080);

  const dataBankRes = await fetch(`${baseUrl}/api/v1/data-bank?type=all`, {
    headers: { Cookie: editorCookieHeader },
  });
  assert.equal(dataBankRes.status, 200);
  const dbBody = (await dataBankRes.json()) as {
    items: Array<{ id: number; assetType: string; frameStyle: string | null; fileExists: boolean }>;
    summary: { total: number; images: number; logos: number };
  };
  assert.ok(dbBody.summary.images >= 1);
  assert.ok(dbBody.summary.logos >= 1);
  const createdGraphic = dbBody.items.find((i) => i.id === creativePayload.id);
  assert.ok(createdGraphic);
  assert.equal(createdGraphic.frameStyle, 'navagraha_stars');
  assert.equal(createdGraphic.fileExists, true);

  // Editor cannot delete Data Bank assets (admin only)
  const editorDeleteBankDenied = await fetch(`${baseUrl}/api/v1/data-bank/${creativePayload.id}`, {
    method: 'DELETE',
    headers: {
      Cookie: editorCookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(editorDeleteBankDenied.status, 403);

  // Admin can safely delete Data Bank asset (disk + DB cleanup)
  const adminDeleteBankOk = await fetch(`${baseUrl}/api/v1/data-bank/${creativePayload.id}`, {
    method: 'DELETE',
    headers: {
      Cookie: currentAdminCookie,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(adminDeleteBankOk.status, 200);

  const diagRes = await fetch(`${baseUrl}/api/v1/diagnostics/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: currentAdminCookie,
      'X-Requested-With': 'DashamargStudio',
    },
    body: JSON.stringify({
      tests: ['astronomy', 'uniqueness', 'database_vault'],
      frameStyle: 'surya_chandra',
      voiceSpeed: 1.15,
    }),
  });
  assert.equal(diagRes.status, 200);
  const diagBody = (await diagRes.json()) as { overallOk: boolean; results: Array<{ key: string; ok: boolean }> };
  assert.equal(diagBody.overallOk, true);
  assert.equal(diagBody.results.length, 3);

  // 8. Logout revokes session cookies
  const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: {
      Cookie: editorCookieHeader,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(logoutRes.status, 200);
  const afterLogoutRefresh = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: {
      Cookie: `dashamarg_refresh=${editorCookies.dashamarg_refresh}`,
      'X-Requested-With': 'DashamargStudio',
    },
  });
  assert.equal(afterLogoutRefresh.status, 401);

  // 9. Login rate limiting kicks in after 10 failures (returns 429)
  for (let i = 0; i < 10; i++) {
    const bad = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ratelimit@dashamarg.com', password: 'WrongPassword' }),
    });
    assert.equal(bad.status, 401);
  }
  const rateLimited = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ratelimit@dashamarg.com', password: 'WrongPassword' }),
  });
  assert.equal(rateLimited.status, 429);
});
