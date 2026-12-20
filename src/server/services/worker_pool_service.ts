import type Database from 'better-sqlite3';
import { getMediaRetentionConfig, getMediaStorageUsageSummary } from './media_retention_service';

export type WorkerLaneName = 'render' | 'youtube' | 'facebook' | 'instagram' | 'twitter';

interface LaneState {
  lane: WorkerLaneName;
  concurrency: number;
  active: number;
  queued: number;
  completed: number;
  failed: number;
  totalLatencyMs: number;
  lastHeartbeatAt: string;
  queue: Array<() => void>;
}

export interface WorkerLaneSnapshot {
  lane: WorkerLaneName;
  concurrency: number;
  active: number;
  queued: number;
  completed: number;
  failed: number;
  avgLatencyMs: number;
  lastHeartbeatAt: string;
}

export interface DeadLetterJobRow {
  id: number;
  job_id: string;
  account_id: number | null;
  account_label: string | null;
  platform: string;
  media_type: string;
  title: string;
  attempts: number;
  error_class: string;
  error_message: string | null;
  scheduled_date_ist: string;
  created_at: string;
}

export interface InfrastructureSnapshot {
  workerRole: string;
  queueEngine: 'in_process_lanes' | 'redis_ready';
  databaseBackend: 'sqlite_wal' | 'postgres_configured';
  redisConfigured: boolean;
  postgresConfigured: boolean;
  storage: {
    backend: 'local';
    autoDeleteEnabled: boolean;
    retentionDays: number;
    totalFiles: number;
    totalBytes: number;
    eligibleFiles: number;
    eligibleBytes: number;
  };
  lanes: WorkerLaneSnapshot[];
  dlqCount: number;
  leasedCount: number;
  scheduledCount: number;
}

function parseConcurrency(envKey: string, fallback: number, max = 12): number {
  const n = Number(process.env[envKey]);
  if (Number.isFinite(n) && n >= 1) {
    return Math.min(max, Math.floor(n));
  }
  return fallback;
}

class MultiLaneWorkerPool {
  private readonly lanes = new Map<WorkerLaneName, LaneState>();

  constructor() {
    const defs: Array<{ lane: WorkerLaneName; fallback: number; envKey: string }> = [
      { lane: 'render', fallback: 1, envKey: 'RENDER_WORKER_CONCURRENCY' },
      { lane: 'youtube', fallback: 3, envKey: 'YT_WORKER_CONCURRENCY' },
      { lane: 'facebook', fallback: 4, envKey: 'FB_WORKER_CONCURRENCY' },
      { lane: 'instagram', fallback: 3, envKey: 'IG_WORKER_CONCURRENCY' },
      { lane: 'twitter', fallback: 2, envKey: 'X_WORKER_CONCURRENCY' },
    ];
    for (const def of defs) {
      this.lanes.set(def.lane, {
        lane: def.lane,
        concurrency: parseConcurrency(def.envKey, def.fallback),
        active: 0,
        queued: 0,
        completed: 0,
        failed: 0,
        totalLatencyMs: 0,
        lastHeartbeatAt: new Date().toISOString(),
        queue: [],
      });
    }
  }

  private pump(state: LaneState): void {
    while (state.active < state.concurrency && state.queue.length > 0) {
      const next = state.queue.shift();
      if (!next) break;
      state.queued = state.queue.length;
      state.active++;
      state.lastHeartbeatAt = new Date().toISOString();
      next();
    }
  }

  runInLane<T>(lane: WorkerLaneName, task: () => Promise<T>): Promise<T> {
    const state = this.lanes.get(lane);
    if (!state) return task();

    return new Promise<T>((resolve, reject) => {
      const runner = () => {
        const start = Date.now();
        task()
          .then((result) => {
            state.completed++;
            state.totalLatencyMs += Date.now() - start;
            resolve(result);
          })
          .catch((err) => {
            state.failed++;
            state.totalLatencyMs += Date.now() - start;
            reject(err);
          })
          .finally(() => {
            state.active = Math.max(0, state.active - 1);
            state.lastHeartbeatAt = new Date().toISOString();
            this.pump(state);
          });
      };

      state.queue.push(runner);
      state.queued = state.queue.length;
      this.pump(state);
    });
  }

  getSnapshots(): WorkerLaneSnapshot[] {
    return Array.from(this.lanes.values()).map((s) => {
      const totalDone = s.completed + s.failed;
      return {
        lane: s.lane,
        concurrency: s.concurrency,
        active: s.active,
        queued: s.queued,
        completed: s.completed,
        failed: s.failed,
        avgLatencyMs: totalDone > 0 ? Math.round(s.totalLatencyMs / totalDone) : 0,
        lastHeartbeatAt: s.lastHeartbeatAt,
      };
    });
  }
}

export const workerPool = new MultiLaneWorkerPool();

/**
 * Releases expired queue leases left behind if a worker crashed or restarted mid-job.
 */
export function recoverStaleQueueLeases(db: Database.Database): number {
  const nowIso = new Date().toISOString();
  const info = db
    .prepare(
      `UPDATE social_publish_queue
       SET locked_by = NULL, locked_until = NULL, status = CASE WHEN status = 'UPLOADING' THEN 'SCHEDULED' ELSE status END
       WHERE locked_until IS NOT NULL AND locked_until < ?`
    )
    .run(nowIso);
  return info.changes;
}

export function listDeadLetterJobs(db: Database.Database, limit = 100): DeadLetterJobRow[] {
  const safeLimit = Math.min(250, Math.max(10, Math.round(limit)));
  return db
    .prepare(
      `SELECT q.id, q.job_id, q.account_id, p.account_label, q.platform, q.media_type,
              q.title, q.attempts, COALESCE(q.error_class, 'NONE') AS error_class,
              q.error_message, q.scheduled_date_ist, q.created_at
       FROM social_publish_queue q
       LEFT JOIN social_account_profiles p ON p.id = q.account_id
       WHERE q.status = 'FAILED'
       ORDER BY q.id DESC
       LIMIT ?`
    )
    .all(safeLimit) as DeadLetterJobRow[];
}

export function requeueDeadLetterJob(db: Database.Database, queueId: number): boolean {
  const info = db
    .prepare(
      `UPDATE social_publish_queue
       SET status = 'SCHEDULED', attempts = 0, next_retry_at = NULL,
           locked_by = NULL, locked_until = NULL, error_message = NULL, error_class = 'NONE'
       WHERE id = ? AND status = 'FAILED'`
    )
    .run(queueId);
  return info.changes > 0;
}

export function getInfrastructureStatus(db: Database.Database): InfrastructureSnapshot {
  const redisConfigured = Boolean(process.env.REDIS_URL && process.env.REDIS_URL.trim().length > 0);
  const postgresConfigured = Boolean(
    (process.env.SQL_HOST && process.env.SQL_DB_NAME) ||
      (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres'))
  );
  const nowIso = new Date().toISOString();

  const dlqCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM social_publish_queue WHERE status = 'FAILED'`).get() as { c: number }
  ).c;
  const leasedCount = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM social_publish_queue WHERE locked_until IS NOT NULL AND locked_until >= ?`)
      .get(nowIso) as { c: number }
  ).c;
  const scheduledCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM social_publish_queue WHERE status = 'SCHEDULED'`).get() as { c: number }
  ).c;

  const retention = getMediaRetentionConfig(db);
  const usage = getMediaStorageUsageSummary(db, retention.retentionDays);

  return {
    workerRole: (process.env.WORKER_ROLE || 'all').toLowerCase(),
    queueEngine: redisConfigured ? 'redis_ready' : 'in_process_lanes',
    databaseBackend: postgresConfigured ? 'postgres_configured' : 'sqlite_wal',
    redisConfigured,
    postgresConfigured,
    storage: {
      backend: 'local',
      autoDeleteEnabled: retention.enabled,
      retentionDays: retention.retentionDays,
      totalFiles: usage.totalFiles,
      totalBytes: usage.totalBytes,
      eligibleFiles: usage.eligibleFiles,
      eligibleBytes: usage.eligibleBytes,
    },
    lanes: workerPool.getSnapshots(),
    dlqCount,
    leasedCount,
    scheduledCount,
  };
}
