import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { config, ensureStorageDirectories } from './src/server/config';
import { logStructured } from './src/server/core/logger';
import { securityHeadersMiddleware } from './src/server/core/security';
import { getDb } from './src/server/db/database';
import { createApiRouter } from './src/server/api/routes';
import { getAutopilotConfig } from './src/server/services/autopilot_service';
import { startAutomationScheduler } from './src/server/services/factory_service';
import { detectVoiceProviders } from './src/server/engines/voice_engine';

async function bootstrap() {
  ensureStorageDirectories();
  const db = getDb();
  if (config.socialEncryptionKeyIsEphemeral) {
    logStructured('warn', 'ephemeral_encryption_key', {
      message: 'SOCIAL_CREDENTIALS_ENCRYPTION_KEY is not set; stored social tokens may become unreadable after restart. Set a persistent key in .env on your VPS.',
    });
  }
  if (config.ttsMode === 'local_only') {
    const providers = await detectVoiceProviders();
    const hasLocalSpeech = providers.some(
      (p) => (p.id === 'piper_local' || p.id === 'espeak_ng') && p.available
    );
    if (!hasLocalSpeech) {
      const savedTtsMode = getAutopilotConfig(db).ttsMode;
      const effectiveMode = savedTtsMode === 'local_only' ? 'hybrid' : savedTtsMode;
      config.ttsMode = effectiveMode;
      logStructured('warn', 'tts_mode_fallback_no_local_binary', {
        envMode: 'local_only',
        effectiveMode,
        message: 'No local TTS binary (piper/espeak-ng) found; using hybrid TTS mode so video narration remains functional.',
      });
    }
  }
  startAutomationScheduler(db);

  // Worker recovery: any jobs left RUNNING during an unexpected server crash are cleanly marked FAILED
  const stale = db
    .prepare(
      `UPDATE render_jobs
       SET status = 'FAILED', error_message = 'Recovered stale job after worker restart.', completed_at = datetime('now')
       WHERE status IN ('RUNNING', 'PENDING')`
    )
    .run();
  if (stale.changes > 0) {
    logStructured('warn', 'worker_recovery', { recoveredStaleJobs: stale.changes });
  }

  // Upload queue recovery: recover any social posts left stuck in UPLOADING during a restart
  const staleUploadsRetry = db
    .prepare(
      `UPDATE social_publish_queue
       SET status = 'SCHEDULED',
           next_retry_at = datetime('now'),
           error_message = 'Recovered stale UPLOADING job after server restart — queued for retry.'
       WHERE status = 'UPLOADING' AND attempts < 3`
    )
    .run();
  const staleUploadsFailed = db
    .prepare(
      `UPDATE social_publish_queue
       SET status = 'FAILED',
           error_message = 'Marked FAILED after repeated interrupted uploads during server restart.'
       WHERE status = 'UPLOADING' AND attempts >= 3`
    )
    .run();
  if (staleUploadsRetry.changes > 0 || staleUploadsFailed.changes > 0) {
    logStructured('warn', 'social_upload_recovery', {
      requeued: staleUploadsRetry.changes,
      markedFailed: staleUploadsFailed.changes,
    });
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);

  // Explicit CORS allowlist (never wildcard * with credentials)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.length > 0 && config.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Structured HTTP request timing log
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/')) {
      next();
      return;
    }
    const start = Date.now();
    res.on('finish', () => {
      logStructured('info', 'http_request', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Versioned REST API
  app.use('/api/v1', createApiRouter());

  // Root health aliases required by spec
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'dashamarg-content-factory', runtimeLlmCalls: 0 });
  });
  app.get('/ready', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ ready: true, database: 'connected' });
    } catch (err) {
      res.status(503).json({ ready: false, error: err instanceof Error ? err.message : 'unavailable' });
    }
  });

  if (config.nodeEnv !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    // HMR/WebSockets are disabled in middleware mode behind the preview proxy;
    // serve a minimal no-WS /@vite/client shim so CSS injection works without
    // hanging on `[vite] connecting...` or failing WebSocket reconnect loops.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const hashIdx = url.indexOf('#');
  const searchIdx = url.indexOf('?');
  const search = searchIdx >= 0 ? url.slice(searchIdx + 1, hashIdx >= 0 ? hashIdx : undefined) : '';
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  return pathname + '?' + queryToInject + (search ? '&' + search : '') + hash;
}
export class ErrorOverlay extends HTMLElement {
  close() { this.remove(); }
}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(config.port, '0.0.0.0', () => {
    logStructured('info', 'server_started', {
      port: config.port,
      nodeEnv: config.nodeEnv,
      runtimeLlmCalls: 0,
    });
  });
}

bootstrap().catch((err) => {
  logStructured('error', 'server_boot_failed', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
