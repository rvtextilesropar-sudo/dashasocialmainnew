import 'dotenv/config';
import { getDb } from '../db/database';
import { processAutopilotQueue } from '../services/autopilot_service';
import { recoverStaleQueueLeases } from '../services/worker_pool_service';

/**
 * Dedicated standalone worker entrypoint for decoupled production deployments.
 * Usage:
 *   WORKER_ROLE=publish npx tsx src/server/workers/entrypoint.ts
 *   WORKER_ROLE=render  npx tsx src/server/workers/entrypoint.ts
 *   WORKER_ROLE=all     npx tsx src/server/workers/entrypoint.ts
 */
const role = (process.env.WORKER_ROLE || 'publish').toLowerCase();
const pollMs = Math.max(5_000, Number(process.env.WORKER_POLL_MS || 20_000));
let shuttingDown = false;
let busy = false;

async function runPublishCycle(): Promise<void> {
  if (busy || shuttingDown) return;
  busy = true;
  try {
    const db = getDb();
    const recovered = recoverStaleQueueLeases(db);
    if (recovered > 0) {
      console.log(`[worker:${role}] recovered ${recovered} stale queue lease(s)`);
    }
    const result = await processAutopilotQueue(db, { limit: 16 });
    if (result.processed > 0) {
      console.log(`[worker:${role}] processed=${result.processed} published=${result.published} dry=${result.dryRunSimulated} retry=${result.rescheduled} failed=${result.failed}`);
    }
  } catch (err) {
    console.error(`[worker:${role}] cycle error:`, err instanceof Error ? err.message : String(err));
  } finally {
    busy = false;
  }
}

console.log(`[worker:${role}] started (poll=${pollMs}ms)`);
const timer = setInterval(() => {
  if (role === 'publish' || role === 'all') {
    void runPublishCycle();
  }
}, pollMs);

if (role === 'publish' || role === 'all') {
  void runPublishCycle();
}

const shutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(timer);
  console.log(`[worker:${role}] shutting down gracefully`);
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
