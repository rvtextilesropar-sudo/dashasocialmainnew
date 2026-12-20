import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Filter,
  FlaskConical,
  HardDrive,
  Layers,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { apiFetch, downloadAuthenticatedFile } from '../services/api';
import { firebaseAuth } from '../lib/firebase';
import {
  loadMediaRetentionFromCloud,
  signInWithGoogleForSync,
  signOutGoogleSync,
  syncFleetSnapshotToCloud,
  syncMediaRetentionToCloud,
} from '../services/firestoreSync';

type ConsoleTab = 'logs' | 'health' | 'simulator' | 'infra';

interface WorkerLaneSnapshot {
  lane: 'render' | 'youtube' | 'facebook' | 'instagram' | 'twitter';
  concurrency: number;
  active: number;
  queued: number;
  completed: number;
  failed: number;
  avgLatencyMs: number;
  lastHeartbeatAt: string;
}

interface DeadLetterJobRow {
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

interface InfrastructureSnapshot {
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

interface MediaRetentionConfig {
  enabled: boolean;
  retentionDays: number;
  cleanGenerated: boolean;
  cleanCarousels: boolean;
  cleanAudio: boolean;
  cleanExports: boolean;
  cleanPreviews: boolean;
  cleanTemporary: boolean;
  lastRunAt: string | null;
  lastDeletedFiles: number;
  lastFreedBytes: number;
}

interface FolderUsageStat {
  key: 'generated' | 'carousels' | 'audio' | 'exports' | 'previews' | 'temporary';
  label: string;
  enabledForCleanup: boolean;
  fileCount: number;
  totalBytes: number;
  eligibleFileCount: number;
  eligibleBytes: number;
}

interface MediaStorageUsageSummary {
  storageMode: 'local_only';
  retentionDays: number;
  totalFiles: number;
  totalBytes: number;
  eligibleFiles: number;
  eligibleBytes: number;
  folders: FolderUsageStat[];
}

interface MediaCleanupResult {
  dryRun: boolean;
  retentionDays: number;
  cutoffIso: string;
  deletedFiles: number;
  freedBytes: number;
  skippedFiles: number;
  foldersScanned: number;
  executedAt: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

interface PublishAttempt {
  id: number;
  correlation_id: string;
  run_id: string | null;
  mode: 'live' | 'dry_run' | 'simulation';
  queue_id: number | null;
  job_id: string;
  account_id: number | null;
  account_label: string;
  account_handle: string;
  platform: 'youtube' | 'instagram' | 'facebook' | 'twitter';
  media_type: string;
  content_type: string;
  language: string;
  template_id: string;
  deity_key: string;
  content_hash: string;
  similarity_score: number;
  title: string;
  caption_preview: string;
  status: 'RUNNING' | 'PUBLISHED' | 'SIMULATED_OK' | 'SKIPPED' | 'RETRYING' | 'FAILED' | 'POLICY_STOPPED';
  api_endpoint: string;
  http_method: string;
  http_status: number | null;
  latency_ms: number;
  rate_limit_headers_json: string;
  remote_post_id: string | null;
  remote_url: string | null;
  error_class: string;
  error_code: string | null;
  error_message: string | null;
  retry_number: number;
  next_retry_at: string | null;
  created_at: string;
  completed_at: string | null;
}

interface PublishStepEvent {
  id: number;
  attempt_id: number;
  correlation_id: string;
  step_name: string;
  step_status: 'ok' | 'warn' | 'error' | 'skipped';
  message: string;
  details_json: string;
  latency_ms: number;
  created_at: string;
}

interface FleetHealthProfile {
  id: number;
  platform: 'youtube' | 'instagram' | 'facebook' | 'twitter';
  accountLabel: string;
  handle: string;
  languageScope: string;
  configured: boolean;
  isEnabled: boolean;
  isPausedByHealth: boolean;
  policyPaused: boolean;
  consecutiveFailures: number;
  dailyCap: number;
  effectiveDailyCap: number;
  warmupEnabled: boolean;
  warmupStage: string;
  accountAgeDays: number;
  postsLast24h: number;
  queuedCount: number;
  minIntervalMinutes: number;
  gcpProjectId: string;
  accountNiche: string;
  watermarkLabel: string;
  restDays: string[];
  rateLimitUsagePct: number;
  tokenDaysLeft: number | null;
  tokenAlertLevel: string;
  lastError: string | null;
  lastPublishedAt: string | null;
  lastPublishedUrl: string | null;
  healthStatus: 'healthy' | 'warning' | 'paused' | 'unconfigured';
}

interface YouTubeProjectQuota {
  gcpProjectId: string;
  unitsUsed: number;
  uploadsCount: number;
  dailyLimit: number;
  remainingUploads: number;
  channelCount: number;
}

interface FleetSimulationSummary {
  runId: string;
  createdAt: string;
  dateIst: string;
  fleetMode: 'virtual_60' | 'real_accounts';
  totalAccounts: number;
  totalAttempts: number;
  simulatedOk: number;
  skipped: number;
  retrying: number;
  failed: number;
  policyStopped: number;
  duplicateAudit: {
    uniqueTemplatesUsed: number;
    uniqueHashesUsed: number;
    duplicateHashCollisions: number;
    avgSimilarityPct: number;
    maxSimilarityPct: number;
  };
  byPlatform: Record<string, { total: number; ok: number; skipped: number; retrying: number; failed: number; policyStopped: number }>;
  durationMs: number;
}

const STATUS_BADGE: Record<string, string> = {
  PUBLISHED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  SIMULATED_OK: 'bg-sky-50 text-sky-800 border-sky-200',
  RUNNING: 'bg-amber-50 text-amber-800 border-amber-200',
  SKIPPED: 'bg-stone-100 text-stone-700 border-stone-200',
  RETRYING: 'bg-amber-50 text-amber-800 border-amber-300',
  FAILED: 'bg-rose-50 text-rose-800 border-rose-200',
  POLICY_STOPPED: 'bg-red-100 text-red-900 border-red-300',
};

const PLATFORM_BADGE: Record<string, string> = {
  youtube: 'bg-red-50 text-red-700 border-red-200',
  facebook: 'bg-blue-50 text-blue-700 border-blue-200',
  instagram: 'bg-pink-50 text-pink-700 border-pink-200',
  twitter: 'bg-stone-100 text-stone-800 border-stone-300',
};

const FAULT_OPTIONS = [
  { key: 'injectRateLimit429', label: 'HTTP 429 Rate Limit', desc: 'Tests backoff & retry scheduling' },
  { key: 'injectMetaUsage90', label: 'Meta Usage 92%', desc: 'Triggers dynamic header throttling warning' },
  { key: 'injectExpiredToken', label: 'Expired OAuth Token', desc: 'Tests immediate account auth pause' },
  { key: 'injectIgFetchTimeout', label: 'IG Media Timeout (504)', desc: 'Simulates slow HTTPS media fetch' },
  { key: 'injectYoutubeQuota', label: 'YT Project Quota Hit', desc: 'Blocks only affected GCP project' },
  { key: 'injectPolicyStrike', label: 'Policy Risk Strike', desc: 'Triggers hard policy lock for review' },
  { key: 'injectCrashRecovery', label: 'Worker Crash Recovery', desc: 'Verifies safe re-queue without duplicates' },
] as const;

export const AutomationConsolePage: React.FC<{ selectedDate: string }> = ({ selectedDate }) => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ConsoleTab>('logs');

  // Filter state
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [errorClassFilter, setErrorClassFilter] = useState<string>('all');
  const [runIdFilter, setRunIdFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedAttemptId, setSelectedAttemptId] = useState<number | null>(null);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  // Simulator state
  const [fleetMode, setFleetMode] = useState<'virtual_60' | 'real_accounts'>('virtual_60');
  const [faults, setFaults] = useState<Record<string, boolean>>({
    injectRateLimit429: false,
    injectMetaUsage90: false,
    injectExpiredToken: false,
    injectIgFetchTimeout: false,
    injectYoutubeQuota: false,
    injectPolicyStrike: false,
    injectCrashRecovery: false,
  });

  // Media Retention local draft state
  const [retentionDraft, setRetentionDraft] = useState<MediaRetentionConfig | null>(null);
  const [customDaysInput, setCustomDaysInput] = useState<string>('3');
  const [confirmCleanup, setConfirmCleanup] = useState<boolean>(false);
  const [lastCleanupPreview, setLastCleanupPreview] = useState<MediaCleanupResult | null>(null);

  // Firebase Cloud Sync auth state
  const [cloudUser, setCloudUser] = useState<FirebaseUser | null>(null);
  const [cloudBusy, setCloudBusy] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const attemptsQueryString = useMemo(() => {
    const p = new URLSearchParams();
    if (modeFilter !== 'all') p.set('mode', modeFilter);
    if (platformFilter !== 'all') p.set('platform', platformFilter);
    if (statusFilter !== 'all') p.set('status', statusFilter);
    if (errorClassFilter !== 'all') p.set('errorClass', errorClassFilter);
    if (runIdFilter.trim()) p.set('runId', runIdFilter.trim());
    if (searchQuery.trim()) p.set('search', searchQuery.trim());
    p.set('limit', '150');
    return p.toString();
  }, [modeFilter, platformFilter, statusFilter, errorClassFilter, runIdFilter, searchQuery]);

  const { data: attemptsData, isLoading: attemptsLoading, refetch: refetchAttempts } = useQuery({
    queryKey: ['console-attempts', attemptsQueryString],
    queryFn: () =>
      apiFetch<{
        attempts: PublishAttempt[];
        summary: {
          total: number;
          published: number;
          simulatedOk: number;
          skipped: number;
          retrying: number;
          failed: number;
          policyStopped: number;
        };
      }>(`/automation/console/attempts?${attemptsQueryString}`),
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['console-attempt-detail', selectedAttemptId],
    enabled: selectedAttemptId !== null,
    queryFn: () =>
      apiFetch<{ attempt: PublishAttempt; steps: PublishStepEvent[] }>(
        `/automation/console/attempts/${selectedAttemptId}`
      ),
  });

  const { data: healthData, refetch: refetchHealth } = useQuery({
    queryKey: ['console-health-matrix'],
    queryFn: () =>
      apiFetch<{
        profiles: FleetHealthProfile[];
        youtubeQuota: {
          dateUtc: string;
          dailyLimit: number;
          byProject: YouTubeProjectQuota[];
        };
        summary: {
          totalAccounts: number;
          healthy: number;
          warning: number;
          paused: number;
          unconfigured: number;
          policyLocked: number;
          expiringTokens: number;
          inWarmup: number;
        };
      }>('/automation/console/health-matrix'),
  });

  const { data: fleetLatestData, refetch: refetchFleetLatest } = useQuery({
    queryKey: ['fleet-sim-latest'],
    queryFn: () => apiFetch<{ summary: FleetSimulationSummary | null }>('/autopilot/simulator/fleet-latest'),
  });

  const { data: infraData, refetch: refetchInfra } = useQuery({
    queryKey: ['console-infra'],
    queryFn: () => apiFetch<InfrastructureSnapshot>('/automation/console/infrastructure'),
  });

  const { data: dlqData, refetch: refetchDlq, isLoading: dlqLoading } = useQuery({
    queryKey: ['console-dlq'],
    queryFn: () => apiFetch<{ jobs: DeadLetterJobRow[] }>('/automation/console/dlq?limit=100'),
  });

  const { data: retentionData, refetch: refetchRetention } = useQuery({
    queryKey: ['console-media-retention'],
    queryFn: () =>
      apiFetch<{ config: MediaRetentionConfig; usage: MediaStorageUsageSummary }>(
        '/automation/console/media-retention'
      ),
  });

  useEffect(() => {
    if (retentionData?.config && !retentionDraft) {
      setRetentionDraft(retentionData.config);
      setCustomDaysInput(String(retentionData.config.retentionDays));
    }
  }, [retentionData, retentionDraft]);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      setCloudUser(user);
    });
    return unsub;
  }, []);

  // Live SSE updates (HttpOnly cookie authenticated; zero polling storms)
  useEffect(() => {
    let es: EventSource | null = null;
    let refreshTimer: number | null = null;
    try {
      es = new EventSource('/api/v1/automation/console/stream', { withCredentials: true });
      es.onopen = () => setSseConnected(true);
      es.onerror = () => setSseConnected(false);
      es.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data) as { type?: string };
          if (payload.type === 'attempt_completed' || payload.type === 'attempt_started') {
            if (refreshTimer) window.clearTimeout(refreshTimer);
            refreshTimer = window.setTimeout(() => {
              queryClient.invalidateQueries({ queryKey: ['console-attempts'] });
            }, 600);
          }
        } catch {
          // ignore keepalive frames
        }
      };
    } catch {
      setSseConnected(false);
    }
    return () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      es?.close();
    };
  }, [queryClient]);

  const runFleetSimMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ summary: FleetSimulationSummary }>('/autopilot/simulator/fleet-run', {
        method: 'POST',
        body: JSON.stringify({ dateIst: selectedDate, fleetMode, faults }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['fleet-sim-latest'] });
      queryClient.invalidateQueries({ queryKey: ['console-attempts'] });
      showToast(
        `Simulated ${res.summary.totalAttempts} accounts in ${res.summary.durationMs}ms (${res.summary.simulatedOk} OK, ${res.summary.failed + res.summary.policyStopped} flagged).`
      );
    },
    onError: (err: Error) => showToast(`Simulation error: ${err.message}`),
  });

  const resetHealthMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/social/profiles/${id}/reset-health`, { method: 'POST' }),
    onSuccess: () => {
      refetchHealth();
      showToast('Account health counter reset.');
    },
  });

  const clearPolicyMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/social/profiles/${id}/clear-policy-lock`, { method: 'POST' }),
    onSuccess: () => {
      refetchHealth();
      showToast('Policy review lock cleared.');
    },
  });

  const pruneMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ deletedAttempts: number; deletedLegacyLogs: number }>('/automation/console/prune', {
        method: 'POST',
        body: JSON.stringify({ retentionDays: 45 }),
      }),
    onSuccess: (res) => {
      refetchAttempts();
      showToast(`Pruned ${res.deletedAttempts} old trace(s) & ${res.deletedLegacyLogs} legacy log(s).`);
    },
  });

  const recoverLeasesMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean; recovered: number }>('/automation/console/leases/recover', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      refetchInfra();
      refetchDlq();
      showToast(
        res.recovered > 0
          ? `Recovered ${res.recovered} expired worker lease(s).`
          : 'No stale worker leases found.'
      );
    },
    onError: (err: Error) => showToast(`Lease recovery failed: ${err.message}`),
  });

  const requeueDlqMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<{ ok: boolean; queueId: number }>(`/automation/console/dlq/${id}/requeue`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      refetchInfra();
      refetchDlq();
      showToast(`Re-queued dead-letter job #${res.queueId} for publishing.`);
    },
    onError: (err: Error) => showToast(`Requeue failed: ${err.message}`),
  });

  const saveRetentionMutation = useMutation({
    mutationFn: (payload: Partial<MediaRetentionConfig>) =>
      apiFetch<{ ok: boolean; config: MediaRetentionConfig; usage: MediaStorageUsageSummary }>(
        '/automation/console/media-retention',
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      ),
    onSuccess: (res) => {
      setRetentionDraft(res.config);
      setCustomDaysInput(String(res.config.retentionDays));
      queryClient.invalidateQueries({ queryKey: ['console-media-retention'] });
      refetchInfra();
      showToast(
        res.config.enabled
          ? `Auto-delete enabled: files older than ${res.config.retentionDays} day(s) will be removed hourly.`
          : `Retention policy saved (${res.config.retentionDays} days, auto-delete paused).`
      );
    },
    onError: (err: Error) => showToast(`Failed to save retention policy: ${err.message}`),
  });

  const cleanupRetentionMutation = useMutation({
    mutationFn: (vars: { dryRun: boolean; overrideDays?: number }) =>
      apiFetch<{
        ok: boolean;
        result: MediaCleanupResult;
        config: MediaRetentionConfig;
        usage: MediaStorageUsageSummary;
      }>('/automation/console/media-retention/cleanup', {
        method: 'POST',
        body: JSON.stringify(vars),
      }),
    onSuccess: (res) => {
      setLastCleanupPreview(res.result);
      setRetentionDraft(res.config);
      setConfirmCleanup(false);
      queryClient.invalidateQueries({ queryKey: ['console-media-retention'] });
      refetchInfra();
      if (res.result.dryRun) {
        showToast(
          `Preview: ${res.result.deletedFiles} file(s) (${formatBytes(res.result.freedBytes)}) older than ${res.result.retentionDays} day(s) would be deleted.`
        );
      } else {
        showToast(
          `Deleted ${res.result.deletedFiles} old file(s), freeing ${formatBytes(res.result.freedBytes)}.`
        );
      }
    },
    onError: (err: Error) => showToast(`Cleanup failed: ${err.message}`),
  });

  const handleCloudSignIn = async () => {
    setCloudBusy(true);
    try {
      await signInWithGoogleForSync();
      showToast('Connected Google account to Cloud Database.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSyncNow = async () => {
    if (!cloudUser) return;
    setCloudBusy(true);
    try {
      const cfg = retentionDraft || retentionData?.config;
      if (cfg) {
        await syncMediaRetentionToCloud(cfg);
      }
      const synced = await syncFleetSnapshotToCloud({
        accounts: (healthData?.profiles || []).map((p) => ({
          id: String(p.id),
          platform: p.platform,
          accountLabel: p.accountLabel,
          handle: p.handle,
          languageScope: p.languageScope,
          dailyCap: p.dailyCap,
          isEnabled: p.isEnabled,
          healthStatus: p.healthStatus,
        })),
        logs: (attemptsData?.attempts || []).slice(0, 50).map((a) => ({
          correlationId: a.correlation_id,
          mode: a.mode,
          platform: a.platform,
          accountLabel: a.account_label,
          title: a.title,
          status: a.status,
          errorClass: a.error_class,
          latencyMs: a.latency_ms,
        })),
      });
      showToast(`Synced retention policy, ${synced.syncedAccounts} account(s), and ${synced.syncedLogs} log(s) to Cloud Database.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudLoadRetention = async () => {
    if (!cloudUser) return;
    setCloudBusy(true);
    try {
      const cloudPolicy = await loadMediaRetentionFromCloud();
      if (!cloudPolicy) {
        showToast('No saved retention policy found in Cloud Database yet.');
        return;
      }
      saveRetentionMutation.mutate(cloudPolicy);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud load failed.');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleExport = async (format: 'csv' | 'json') => {
    try {
      const qs = attemptsQueryString ? `${attemptsQueryString}&format=${format}` : `format=${format}`;
      await downloadAuthenticatedFile(
        `/automation/console/attempts-export?${qs}`,
        `dashamarg-automation-audit.${format}`
      );
      showToast(`Exported ${format.toUpperCase()} audit log.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const summary = attemptsData?.summary;
  const attempts = attemptsData?.attempts || [];
  const fleetSummary = fleetLatestData?.summary || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915]">
            Automation Console & Audit Center
          </h1>
          <p className="text-sm text-[#6E6557] mt-1">
            Step-by-step publishing logs, anti-ban health matrix, per-project YouTube quotas, and 1:1 60-account fleet simulation.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#C6A45B]/40 text-xs text-[#4A4236]">
            <span className={`h-2 w-2 rounded-full ${sseConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span>{sseConnected ? 'Live Stream' : 'Manual Sync'}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              refetchAttempts();
              refetchHealth();
              refetchFleetLatest();
              refetchInfra();
              refetchDlq();
              refetchRetention();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#EFE9DC] border border-[#C6A45B]/40 text-xs font-medium text-[#1C1915] transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-[#1C1915] text-[#F4EFE4] text-xs font-medium flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#C6A45B]/35 pb-2">
        {[
          { id: 'logs' as const, label: 'Live Logs & Step Trace', icon: Activity },
          { id: 'health' as const, label: 'Fleet Health & YT Quotas', icon: ShieldCheck },
          { id: 'simulator' as const, label: '1:1 Fleet Simulator (60 Accounts)', icon: FlaskConical },
          { id: 'infra' as const, label: 'Workers & Infra', icon: Server },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#1C1915] text-[#F4EFE4]'
                  : 'bg-white text-[#4A4236] border border-[#C6A45B]/35 hover:bg-[#EFE9DC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE LOGS & TRACE */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Traces', value: summary?.total ?? 0, tone: 'text-[#1C1915]' },
              { label: 'Live Published', value: summary?.published ?? 0, tone: 'text-emerald-700' },
              { label: 'Simulated OK', value: summary?.simulatedOk ?? 0, tone: 'text-sky-700' },
              { label: 'Skipped / Cap', value: summary?.skipped ?? 0, tone: 'text-stone-700' },
              { label: 'Retrying', value: summary?.retrying ?? 0, tone: 'text-amber-700' },
              { label: 'Failed / Locked', value: (summary?.failed ?? 0) + (summary?.policyStopped ?? 0), tone: 'text-rose-700' },
            ].map((stat) => (
              <div key={stat.label} className="bg-white border border-[#C6A45B]/35 rounded-xl p-3.5">
                <div className="text-[11px] text-[#6E6557]">{stat.label}</div>
                <div className={`text-xl font-semibold font-mono tabular-nums mt-0.5 ${stat.tone}`}>
                  {stat.value}
                </div>
              </div>
            ))}
          </div>

          {/* Filter Bar */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Filter className="h-4 w-4 text-[#9A7225]" />
              <select
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] text-xs"
              >
                <option value="all">All Modes</option>
                <option value="live">Live Production</option>
                <option value="dry_run">Dry Run</option>
                <option value="simulation">1:1 Simulation</option>
              </select>
              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] text-xs"
              >
                <option value="all">All Platforms</option>
                <option value="youtube">YouTube</option>
                <option value="facebook">Facebook</option>
                <option value="instagram">Instagram</option>
                <option value="twitter">X / Twitter</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="SIMULATED_OK">Simulated OK</option>
                <option value="SKIPPED">Skipped</option>
                <option value="RETRYING">Retrying</option>
                <option value="FAILED">Failed</option>
                <option value="POLICY_STOPPED">Policy Stopped</option>
              </select>
              <select
                value={errorClassFilter}
                onChange={(e) => setErrorClassFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] text-xs"
              >
                <option value="all">All Error Classes</option>
                <option value="RATE_LIMIT">RATE_LIMIT</option>
                <option value="QUOTA_EXCEEDED">QUOTA_EXCEEDED</option>
                <option value="AUTH_EXPIRED">AUTH_EXPIRED</option>
                <option value="POLICY_RISK">POLICY_RISK</option>
                <option value="DUPLICATE_RISK">DUPLICATE_RISK</option>
                <option value="TRANSIENT">TRANSIENT</option>
                <option value="VALIDATION">VALIDATION</option>
              </select>

              <div className="relative flex-1 min-w-[180px]">
                <Search className="h-3.5 w-3.5 text-[#6E6557] absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search account, title, error, correlation ID..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] text-xs"
                />
              </div>

              {runIdFilter && (
                <button
                  type="button"
                  onClick={() => setRunIdFilter('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFE9DC] text-xs font-mono text-[#1C1915]"
                >
                  run: {runIdFilter.slice(0, 18)}…
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#C6A45B]/20">
              <div className="text-[11px] text-[#6E6557]">
                Click any row to inspect the full 9-step API timeline, sanitized payload, and rate-limit headers.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExport('csv')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F8F5EE] hover:bg-[#EFE9DC] border border-[#C6A45B]/35 text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('json')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F8F5EE] hover:bg-[#EFE9DC] border border-[#C6A45B]/35 text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> JSON
                </button>
                <button
                  type="button"
                  onClick={() => pruneMutation.mutate()}
                  disabled={pruneMutation.isPending}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-[#C6A45B]/35 text-xs text-[#6E6557] hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Prune &gt;45d
                </button>
              </div>
            </div>
          </div>

          {/* Table + Drawer */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
            <div className={`${selectedAttemptId ? 'xl:col-span-2' : 'xl:col-span-3'} bg-white border border-[#C6A45B]/35 rounded-xl overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F8F5EE] border-b border-[#C6A45B]/30 text-[#6E6557]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Time</th>
                      <th className="py-2.5 px-3 font-medium">Mode</th>
                      <th className="py-2.5 px-3 font-medium">Account</th>
                      <th className="py-2.5 px-3 font-medium">Format / Design</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 px-3 font-medium">Latency</th>
                      <th className="py-2.5 px-3 font-medium">Error / Note</th>
                      <th className="py-2.5 px-3 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#C6A45B]/15">
                    {attemptsLoading && (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-[#9A7225]">
                          <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                          Loading audit traces...
                        </td>
                      </tr>
                    )}
                    {!attemptsLoading && attempts.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-[#6E6557]">
                          No publishing traces yet. Run the <strong>1:1 Fleet Simulator</strong> tab or process a live Auto-Post queue to inspect full step-by-step logs.
                        </td>
                      </tr>
                    )}
                    {attempts.map((a) => (
                      <tr
                        key={a.id}
                        onClick={() => setSelectedAttemptId(a.id)}
                        className={`cursor-pointer hover:bg-[#F8F5EE] transition-colors ${
                          selectedAttemptId === a.id ? 'bg-[#EFE9DC]/70' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[#4A4236] whitespace-nowrap">
                          {a.created_at.slice(5, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded border border-[#C6A45B]/35 bg-[#F8F5EE] text-[10px] uppercase">
                            {a.mode}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase ${PLATFORM_BADGE[a.platform] || ''}`}>
                              {a.platform.slice(0, 2)}
                            </span>
                            <span className="font-medium text-[#1C1915] truncate max-w-[180px]">{a.account_label}</span>
                          </div>
                          <div className="text-[10px] text-[#6E6557] font-mono truncate max-w-[200px]">{a.account_handle}</div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="text-[#1C1915] capitalize">{a.media_type} · {a.content_type}</div>
                          <div className="text-[10px] text-[#6E6557] font-mono">
                            {a.deity_key || '—'} · sim {Math.round(a.similarity_score * 100)}%
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-medium ${STATUS_BADGE[a.status] || ''}`}>
                            {a.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[#4A4236]">
                          {a.latency_ms}ms
                        </td>
                        <td className="py-2.5 px-3 max-w-[220px]">
                          {a.error_class && a.error_class !== 'NONE' ? (
                            <div className="text-rose-700 truncate" title={a.error_message || ''}>
                              <span className="font-mono font-medium">{a.error_class}</span>: {a.error_message}
                            </div>
                          ) : (
                            <div className="text-[#6E6557] truncate">{a.remote_post_id || 'OK'}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-[#9A7225]">
                          <ChevronRight className="h-4 w-4" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Step Timeline Drawer */}
            {selectedAttemptId !== null && (
              <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-4 space-y-4 sticky top-20">
                <div className="flex items-start justify-between gap-2 border-b border-[#C6A45B]/25 pb-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1C1915] truncate">
                      {detailData?.attempt.account_label || `Trace #${selectedAttemptId}`}
                    </div>
                    <div className="text-[11px] font-mono text-[#6E6557] truncate">
                      {detailData?.attempt.correlation_id}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAttemptId(null)}
                    className="p-1 rounded hover:bg-[#EFE9DC] text-[#6E6557]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {detailLoading && (
                  <div className="py-8 text-center text-xs text-[#9A7225]">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" /> Loading step timeline...
                  </div>
                )}

                {detailData && (
                  <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-lg bg-[#F8F5EE]">
                        <div className="text-[#6E6557]">Status</div>
                        <div className="font-semibold text-[#1C1915]">{detailData.attempt.status}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-[#F8F5EE]">
                        <div className="text-[#6E6557]">HTTP / Latency</div>
                        <div className="font-mono text-[#1C1915]">
                          {detailData.attempt.http_status ?? '—'} · {detailData.attempt.latency_ms}ms
                        </div>
                      </div>
                    </div>

                    {detailData.attempt.api_endpoint && (
                      <div className="text-[11px] p-2.5 rounded-lg bg-[#F8F5EE] break-all">
                        <div className="text-[#6E6557] mb-0.5">Sanitized API Endpoint</div>
                        <div className="font-mono text-[#1C1915]">
                          {detailData.attempt.http_method} {detailData.attempt.api_endpoint}
                        </div>
                      </div>
                    )}

                    {detailData.attempt.remote_url && (
                      <a
                        href={detailData.attempt.remote_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A7225] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open Post URL
                      </a>
                    )}

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6557]">
                        9-Step Execution Timeline
                      </div>
                      {detailData.steps.map((step) => (
                        <div
                          key={step.id}
                          className="p-2.5 rounded-lg border border-[#C6A45B]/25 bg-[#FBF9F4] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1C1915]">
                              {step.step_status === 'ok' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                              {step.step_status === 'warn' && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
                              {step.step_status === 'error' && <XCircle className="h-3.5 w-3.5 text-rose-600" />}
                              {step.step_status === 'skipped' && <Clock className="h-3.5 w-3.5 text-stone-500" />}
                              {step.step_name}
                            </span>
                            <span className="text-[10px] font-mono text-[#6E6557]">{step.latency_ms}ms</span>
                          </div>
                          <div className="text-[11px] text-[#4A4236]">{step.message}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FLEET HEALTH & YT QUOTAS */}
      {activeTab === 'health' && (
        <div className="space-y-5">
          {/* Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Total Accounts', val: healthData?.summary.totalAccounts ?? 0, tone: 'text-[#1C1915]' },
              { label: 'Healthy', val: healthData?.summary.healthy ?? 0, tone: 'text-emerald-700' },
              { label: 'Warning', val: healthData?.summary.warning ?? 0, tone: 'text-amber-700' },
              { label: 'Paused', val: healthData?.summary.paused ?? 0, tone: 'text-rose-700' },
              { label: 'Policy Locked', val: healthData?.summary.policyLocked ?? 0, tone: 'text-red-800' },
              { label: 'Expiring Tokens', val: healthData?.summary.expiringTokens ?? 0, tone: 'text-amber-800' },
              { label: 'In Warm-Up', val: healthData?.summary.inWarmup ?? 0, tone: 'text-sky-700' },
            ].map((s) => (
              <div key={s.label} className="bg-white border border-[#C6A45B]/35 rounded-xl p-3.5">
                <div className="text-[11px] text-[#6E6557]">{s.label}</div>
                <div className={`text-xl font-semibold font-mono tabular-nums ${s.tone}`}>{s.val}</div>
              </div>
            ))}
          </div>

          {/* YouTube Per-Project Quota Breakdown */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#9A7225]" />
                <h2 className="font-semibold text-sm text-[#1C1915]">YouTube Quota Breakdown (Per Google Cloud Project)</h2>
              </div>
              <span className="text-[11px] text-[#6E6557] font-mono">
                UTC {healthData?.youtubeQuota.dateUtc || '—'} · 1,600 units / upload
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {(healthData?.youtubeQuota.byProject || []).map((proj) => {
                const pct = Math.min(100, Math.round((proj.unitsUsed / Math.max(1, proj.dailyLimit)) * 100));
                return (
                  <div key={proj.gcpProjectId} className="p-3 rounded-lg bg-[#F8F5EE] border border-[#C6A45B]/25 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-[#1C1915] truncate">{proj.gcpProjectId}</span>
                      <span className="text-[10px] text-[#6E6557]">{proj.channelCount} ch</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#EFE9DC] overflow-hidden">
                      <div
                        className={`h-full ${pct >= 90 ? 'bg-rose-600' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#4A4236]">
                      <span>{proj.unitsUsed}/{proj.dailyLimit}</span>
                      <span>{proj.remainingUploads} left</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Account Matrix */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F8F5EE] border-b border-[#C6A45B]/30 text-[#6E6557]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Account</th>
                    <th className="py-2.5 px-3 font-medium">Health</th>
                    <th className="py-2.5 px-3 font-medium">Warm-Up / Cap</th>
                    <th className="py-2.5 px-3 font-medium">Token Status</th>
                    <th className="py-2.5 px-3 font-medium">API Usage</th>
                    <th className="py-2.5 px-3 font-medium">GCP / Niche</th>
                    <th className="py-2.5 px-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C6A45B]/15">
                  {(healthData?.profiles || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#6E6557]">
                        No social accounts configured yet. Add YouTube, Facebook, or Instagram accounts in <strong>Daily Auto-Post</strong>, or test 60 virtual accounts in the <strong>1:1 Fleet Simulator</strong> tab.
                      </td>
                    </tr>
                  )}
                  {(healthData?.profiles || []).map((p) => (
                    <tr key={p.id} className="hover:bg-[#F8F5EE]">
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[#1C1915]">{p.accountLabel}</div>
                        <div className="text-[10px] text-[#6E6557] font-mono">
                          {p.platform.toUpperCase()} · {p.handle || 'no handle'} · {p.languageScope}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] uppercase font-medium ${
                            p.policyPaused
                              ? 'bg-red-100 text-red-900 border-red-300'
                              : p.healthStatus === 'healthy'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : p.healthStatus === 'warning'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : p.healthStatus === 'paused'
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-stone-100 text-stone-600 border-stone-200'
                          }`}
                        >
                          {p.policyPaused ? 'POLICY LOCK' : p.healthStatus}
                        </span>
                        {p.consecutiveFailures > 0 && (
                          <div className="text-[10px] text-rose-700 mt-0.5">{p.consecutiveFailures} fail(s)</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        <div>{p.postsLast24h}/{p.effectiveDailyCap} (base {p.dailyCap})</div>
                        <div className="text-[10px] text-[#6E6557]">{p.warmupStage} · {p.accountAgeDays}d old</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[11px] font-mono ${
                            p.tokenAlertLevel === 'expired' || p.tokenAlertLevel === 'critical_2d'
                              ? 'text-rose-700 font-semibold'
                              : p.tokenAlertLevel === 'warn_7d' || p.tokenAlertLevel === 'warn_14d'
                                ? 'text-amber-700'
                                : 'text-[#4A4236]'
                          }`}
                        >
                          {p.tokenDaysLeft !== null ? `${p.tokenDaysLeft}d left` : 'Untracked'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        <span className={p.rateLimitUsagePct >= 90 ? 'text-rose-700 font-semibold' : p.rateLimitUsagePct >= 75 ? 'text-amber-700' : 'text-[#4A4236]'}>
                          {p.rateLimitUsagePct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[#1C1915] truncate max-w-[160px]">{p.accountNiche || 'General'}</div>
                        <div className="text-[10px] text-[#6E6557] font-mono">{p.platform === 'youtube' ? p.gcpProjectId : p.restDays.join(', ') || 'no rest day'}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {p.policyPaused && (
                            <button
                              type="button"
                              onClick={() => clearPolicyMutation.mutate(p.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600 text-white text-[10px] font-medium hover:bg-red-700"
                            >
                              <Lock className="h-3 w-3" /> Clear Lock
                            </button>
                          )}
                          {(p.isPausedByHealth || p.consecutiveFailures > 0) && !p.policyPaused && (
                            <button
                              type="button"
                              onClick={() => resetHealthMutation.mutate(p.id)}
                              className="px-2 py-1 rounded bg-[#EFE9DC] text-[#1C1915] border border-[#C6A45B]/40 text-[10px] font-medium hover:bg-[#E5DEC9]"
                            >
                              Reset Health
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 1:1 FLEET SIMULATOR */}
      {activeTab === 'simulator' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold text-base text-[#1C1915] flex items-center gap-2">
                  <Zap className="h-4 w-4 text-[#9A7225]" />
                  1:1 Production-Parity Fleet Simulator
                </h2>
                <p className="text-xs text-[#6E6557] mt-1">
                  Executes the <strong>exact same 9-step publishing engine</strong>, warm-up caps, YouTube per-project quotas, cross-account similarity guard, and error taxonomy with zero live social API calls.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={fleetMode}
                  onChange={(e) => setFleetMode(e.target.value as 'virtual_60' | 'real_accounts')}
                  className="px-3 py-2 rounded-lg border border-[#C6A45B]/40 bg-[#F8F5EE] text-xs font-medium"
                >
                  <option value="virtual_60">Virtual 60 Accounts (20 YT + 20 FB + 20 IG)</option>
                  <option value="real_accounts">Clone My Connected Accounts</option>
                </select>
                <button
                  type="button"
                  onClick={() => runFleetSimMutation.mutate()}
                  disabled={runFleetSimMutation.isPending}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] font-semibold text-xs transition-colors disabled:opacity-60"
                >
                  {runFleetSimMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FlaskConical className="h-4 w-4" />
                  )}
                  Run 1:1 Fleet Simulation
                </button>
              </div>
            </div>

            {/* Fault Injection Matrix */}
            <div className="space-y-2 pt-3 border-t border-[#C6A45B]/25">
              <div className="text-xs font-semibold text-[#1C1915] flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-[#9A7225]" />
                Fault Injection Toggles (Stress-Test Anti-Ban & Recovery)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {FAULT_OPTIONS.map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                      faults[opt.key]
                        ? 'bg-amber-50 border-amber-400'
                        : 'bg-[#F8F5EE] border-[#C6A45B]/30 hover:bg-[#EFE9DC]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(faults[opt.key])}
                      onChange={(e) => setFaults((prev) => ({ ...prev, [opt.key]: e.target.checked }))}
                      className="mt-0.5 accent-[#9A7225]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#1C1915]">{opt.label}</div>
                      <div className="text-[10px] text-[#6E6557]">{opt.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Latest Summary */}
          {fleetSummary && (
            <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1C1915]">
                    Latest Run: <span className="font-mono">{fleetSummary.runId}</span>
                  </div>
                  <div className="text-[11px] text-[#6E6557]">
                    {fleetSummary.totalAccounts} accounts · {fleetSummary.dateIst} · completed in {fleetSummary.durationMs}ms
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModeFilter('simulation');
                    setRunIdFilter(fleetSummary.runId);
                    setActiveTab('logs');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1C1915] text-[#F4EFE4] text-xs font-medium hover:opacity-90"
                >
                  Inspect All {fleetSummary.totalAttempts} Step Traces
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200">
                  <div className="text-[10px] text-sky-700">Simulated OK</div>
                  <div className="text-lg font-mono font-semibold text-sky-900">{fleetSummary.simulatedOk}</div>
                </div>
                <div className="p-3 rounded-lg bg-stone-100 border border-stone-200">
                  <div className="text-[10px] text-stone-600">Skipped / Cap / Rest</div>
                  <div className="text-lg font-mono font-semibold text-stone-800">{fleetSummary.skipped}</div>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="text-[10px] text-amber-700">Retrying (Backoff)</div>
                  <div className="text-lg font-mono font-semibold text-amber-900">{fleetSummary.retrying}</div>
                </div>
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
                  <div className="text-[10px] text-rose-700">Failed (Auth/Other)</div>
                  <div className="text-lg font-mono font-semibold text-rose-900">{fleetSummary.failed}</div>
                </div>
                <div className="p-3 rounded-lg bg-red-100 border border-red-300">
                  <div className="text-[10px] text-red-800">Policy Locked</div>
                  <div className="text-lg font-mono font-semibold text-red-900">{fleetSummary.policyStopped}</div>
                </div>
              </div>

              {/* Duplicate Audit */}
              <div className="p-3.5 rounded-lg bg-[#F8F5EE] border border-[#C6A45B]/30 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[10px] text-[#6E6557]">Unique Templates</div>
                  <div className="font-mono font-semibold text-[#1C1915]">{fleetSummary.duplicateAudit.uniqueTemplatesUsed} / 72</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#6E6557]">Unique Content Hashes</div>
                  <div className="font-mono font-semibold text-[#1C1915]">{fleetSummary.duplicateAudit.uniqueHashesUsed}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#6E6557]">Duplicate Collisions</div>
                  <div className={`font-mono font-semibold ${fleetSummary.duplicateAudit.duplicateHashCollisions === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {fleetSummary.duplicateAudit.duplicateHashCollisions}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#6E6557]">Avg / Max Similarity</div>
                  <div className="font-mono font-semibold text-[#1C1915]">
                    {fleetSummary.duplicateAudit.avgSimilarityPct}% / {fleetSummary.duplicateAudit.maxSimilarityPct}%
                  </div>
                </div>
              </div>

              {/* Per-Platform Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {Object.entries(fleetSummary.byPlatform).map(([plat, st]) => (
                  <div key={plat} className="p-3 rounded-lg border border-[#C6A45B]/25 bg-[#FBF9F4] text-xs space-y-1">
                    <div className="font-semibold uppercase text-[#1C1915] flex justify-between">
                      <span>{plat}</span>
                      <span className="font-mono text-[#6E6557]">{st.total} accounts</span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px]">
                      <span className="text-sky-700">OK: {st.ok}</span>
                      <span className="text-stone-600">Skip: {st.skipped}</span>
                      <span className="text-amber-700">Retry: {st.retrying}</span>
                      <span className="text-rose-700">Fail: {st.failed}</span>
                      <span className="text-red-800">Lock: {st.policyStopped}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: WORKERS & INFRA */}
      {activeTab === 'infra' && (
        <div className="space-y-5">
          {/* Runtime Readiness Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6E6557]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <HardDrive className="h-3.5 w-3.5 text-[#9A7225]" />
                  Project Storage (Local)
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                    infraData?.storage.autoDeleteEnabled
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-sky-50 text-sky-800 border-sky-200'
                  }`}
                >
                  {infraData?.storage.autoDeleteEnabled ? `Auto ${infraData.storage.retentionDays}d` : 'Keep All'}
                </span>
              </div>
              <div className="text-sm font-semibold text-[#1C1915]">
                {formatBytes(infraData?.storage.totalBytes ?? 0)} ({infraData?.storage.totalFiles ?? 0} files)
              </div>
              <div className="text-[11px] text-[#6E6557]">
                All generated media stays inside your project. {infraData?.storage.eligibleFiles ?? 0} file(s) older than {infraData?.storage.retentionDays ?? 3}d.
              </div>
            </div>

            <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6E6557]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Database className="h-3.5 w-3.5 text-[#9A7225]" />
                  Cloud Database Sync
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                    cloudUser
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {cloudUser ? 'Connected' : 'Ready'}
                </span>
              </div>
              <div className="text-sm font-semibold text-[#1C1915]">
                {cloudUser ? cloudUser.displayName || cloudUser.email : 'Firestore Connected'}
              </div>
              <div className="text-[11px] text-[#6E6557]">
                Sync retention settings, account list &amp; sanitized logs with Google Sign-In.
              </div>
            </div>

            <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6E6557]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Cpu className="h-3.5 w-3.5 text-[#9A7225]" />
                  Queue Engine
                </span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-medium ${
                    infraData?.redisConfigured
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-sky-50 text-sky-800 border-sky-200'
                  }`}
                >
                  {infraData?.queueEngine === 'redis_ready' ? 'Redis Ready' : 'Isolated Lanes'}
                </span>
              </div>
              <div className="text-sm font-semibold text-[#1C1915]">
                {infraData?.redisConfigured ? 'Redis Configured' : 'In-Process Multi-Lane Pool'}
              </div>
              <div className="text-[11px] text-[#6E6557]">
                Per-platform concurrency prevents slow renders from blocking publishing.
              </div>
            </div>

            <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6E6557]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Server className="h-3.5 w-3.5 text-[#9A7225]" />
                  Worker Role
                </span>
                <span className="px-2 py-0.5 rounded border border-[#C6A45B]/35 bg-[#F8F5EE] text-[10px] uppercase font-mono">
                  {infraData?.workerRole || 'all'}
                </span>
              </div>
              <div className="text-sm font-semibold text-[#1C1915]">
                Non-Overlapping Scheduler
              </div>
              <div className="text-[11px] text-[#6E6557]">
                Async streaming video hashing &amp; lease guard active.
              </div>
            </div>
          </div>

          {/* Local Media Auto-Delete Retention Policy */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold text-sm text-[#1C1915] flex items-center gap-2">
                  <Trash2 className="h-4 w-4 text-[#9A7225]" />
                  Auto-Delete Generated Media (Inside Project Storage)
                </h2>
                <p className="text-xs text-[#6E6557] mt-1">
                  All media stays strictly inside your project folder. Choose how many days to keep generated files before automatic hourly cleanup. Your database, backups, branding, and ephemeris files are always protected.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#C6A45B]/40 bg-[#F8F5EE] text-xs font-medium text-[#1C1915] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(retentionDraft?.enabled)}
                  onChange={(e) =>
                    setRetentionDraft((prev) =>
                      prev ? { ...prev, enabled: e.target.checked } : prev
                    )
                  }
                  className="accent-[#9A7225]"
                />
                Enable Auto-Delete
              </label>
            </div>

            {/* Day Presets + Custom Input */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#4A4236] mr-1">Keep generated files for:</span>
              {[2, 3, 5, 7, 14, 30].map((d) => {
                const active = Number(customDaysInput) === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setCustomDaysInput(String(d));
                      setRetentionDraft((prev) => (prev ? { ...prev, retentionDays: d } : prev));
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#1C1915] text-[#F4EFE4] border-[#1C1915]'
                        : 'bg-[#F8F5EE] text-[#4A4236] border-[#C6A45B]/35 hover:bg-[#EFE9DC]'
                    }`}
                  >
                    {d} Days
                  </button>
                );
              })}
              <div className="inline-flex items-center gap-1.5 ml-2">
                <span className="text-xs text-[#6E6557]">Custom:</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDaysInput}
                  onChange={(e) => {
                    setCustomDaysInput(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= 1 && n <= 365) {
                      setRetentionDraft((prev) => (prev ? { ...prev, retentionDays: n } : prev));
                    }
                  }}
                  className="w-20 px-2.5 py-1.5 rounded-lg border border-[#C6A45B]/40 bg-white text-xs font-mono text-[#1C1915]"
                />
                <span className="text-xs text-[#6E6557]">day(s)</span>
              </div>
            </div>

            {/* Managed Folder Selection & Live Usage */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(retentionData?.usage.folders || []).map((folder) => {
                const fieldMap: Record<FolderUsageStat['key'], keyof MediaRetentionConfig> = {
                  generated: 'cleanGenerated',
                  carousels: 'cleanCarousels',
                  audio: 'cleanAudio',
                  exports: 'cleanExports',
                  previews: 'cleanPreviews',
                  temporary: 'cleanTemporary',
                };
                const keyName = fieldMap[folder.key];
                const checked = Boolean(retentionDraft ? retentionDraft[keyName] : folder.enabledForCleanup);
                return (
                  <label
                    key={folder.key}
                    className={`flex items-start justify-between gap-2 p-3 rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#F8F5EE] border-[#C6A45B]/45'
                        : 'bg-white border-[#C6A45B]/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setRetentionDraft((prev) =>
                            prev ? { ...prev, [keyName]: e.target.checked } : prev
                          )
                        }
                        className="mt-0.5 accent-[#9A7225]"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#1C1915] truncate">{folder.label}</div>
                        <div className="text-[11px] font-mono text-[#6E6557]">
                          {folder.fileCount} files · {formatBytes(folder.totalBytes)}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono whitespace-nowrap px-1.5 py-0.5 rounded bg-white border border-[#C6A45B]/25 text-[#9A7225]">
                      {folder.eligibleFileCount} old
                    </span>
                  </label>
                );
              })}
            </div>

            {lastCleanupPreview && (
              <div className="p-3 rounded-lg bg-[#F8F5EE] border border-[#C6A45B]/30 text-xs text-[#4A4236] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {lastCleanupPreview.dryRun ? 'Dry-run preview' : 'Last manual cleanup'}:{' '}
                  <strong className="text-[#1C1915]">{lastCleanupPreview.deletedFiles} file(s)</strong> (
                  {formatBytes(lastCleanupPreview.freedBytes)}) older than {lastCleanupPreview.retentionDays} day(s).
                </span>
                <span className="text-[11px] font-mono text-[#6E6557]">
                  cutoff {lastCleanupPreview.cutoffIso.slice(0, 10)}
                </span>
              </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#C6A45B]/20">
              <div className="text-[11px] text-[#6E6557]">
                {retentionData?.config.lastRunAt
                  ? `Last cleanup: ${retentionData.config.lastRunAt.slice(0, 19).replace('T', ' ')} UTC (${retentionData.config.lastDeletedFiles} deleted, ${formatBytes(retentionData.config.lastFreedBytes)} freed)`
                  : 'No automatic cleanup has run yet.'}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const days = Math.min(365, Math.max(1, Math.round(Number(customDaysInput) || 3)));
                    cleanupRetentionMutation.mutate({ dryRun: true, overrideDays: days });
                  }}
                  disabled={cleanupRetentionMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F5EE] hover:bg-[#EFE9DC] border border-[#C6A45B]/40 text-xs font-medium text-[#1C1915]"
                >
                  Preview Eligible Files
                </button>

                {!confirmCleanup ? (
                  <button
                    type="button"
                    onClick={() => setConfirmCleanup(true)}
                    disabled={cleanupRetentionMutation.isPending}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-medium text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Old Files Now
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const days = Math.min(365, Math.max(1, Math.round(Number(customDaysInput) || 3)));
                        cleanupRetentionMutation.mutate({ dryRun: false, overrideDays: days });
                      }}
                      disabled={cleanupRetentionMutation.isPending}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      {cleanupRetentionMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Confirm Delete (&gt;{customDaysInput}d)
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCleanup(false)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#C6A45B]/35 bg-white text-xs text-[#6E6557]"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const days = Math.min(365, Math.max(1, Math.round(Number(customDaysInput) || 3)));
                    if (!retentionDraft) return;
                    saveRetentionMutation.mutate({
                      enabled: retentionDraft.enabled,
                      retentionDays: days,
                      cleanGenerated: retentionDraft.cleanGenerated,
                      cleanCarousels: retentionDraft.cleanCarousels,
                      cleanAudio: retentionDraft.cleanAudio,
                      cleanExports: retentionDraft.cleanExports,
                      cleanPreviews: retentionDraft.cleanPreviews,
                      cleanTemporary: retentionDraft.cleanTemporary,
                    });
                  }}
                  disabled={saveRetentionMutation.isPending || !retentionDraft}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold disabled:opacity-60"
                >
                  {saveRetentionMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save Retention Policy
                </button>
              </div>
            </div>
          </div>

          {/* Cloud Database Sync (Firestore via Google Sign-In) */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#1C1915] flex items-center gap-2">
                <Cloud className="h-4 w-4 text-[#9A7225]" />
                Cloud Database Sync (Firestore)
              </div>
              <div className="text-xs text-[#6E6557]">
                {cloudUser
                  ? `Signed in as ${cloudUser.email || cloudUser.displayName}. Sync retention policies, social account list (no tokens), and sanitized logs.`
                  : 'Sign in with Google to back up your retention policy, social channel metadata, and audit logs to your cloud database.'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!cloudUser ? (
                <button
                  type="button"
                  onClick={handleCloudSignIn}
                  disabled={cloudBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1C1915] hover:opacity-90 text-[#F4EFE4] text-xs font-medium disabled:opacity-60"
                >
                  {cloudBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Cloud className="h-3.5 w-3.5" />}
                  Sign in with Google
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleCloudSyncNow}
                    disabled={cloudBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold disabled:opacity-60"
                  >
                    {cloudBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    Sync to Cloud
                  </button>
                  <button
                    type="button"
                    onClick={handleCloudLoadRetention}
                    disabled={cloudBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F5EE] hover:bg-[#EFE9DC] border border-[#C6A45B]/40 text-xs font-medium text-[#1C1915] disabled:opacity-60"
                  >
                    Restore Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOutGoogleSync()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-[#C6A45B]/35 text-xs text-[#6E6557] hover:text-rose-700"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Queue Counters + Recover Stale Leases */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <div className="text-[11px] text-[#6E6557]">Scheduled Jobs</div>
                <div className="text-xl font-mono font-semibold tabular-nums text-[#1C1915]">
                  {infraData?.scheduledCount ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6E6557]">Active Leases</div>
                <div className="text-xl font-mono font-semibold tabular-nums text-sky-700">
                  {infraData?.leasedCount ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#6E6557]">Dead-Letter Queue</div>
                <div
                  className={`text-xl font-mono font-semibold tabular-nums ${
                    (infraData?.dlqCount ?? 0) > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {infraData?.dlqCount ?? 0}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => recoverLeasesMutation.mutate()}
              disabled={recoverLeasesMutation.isPending}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1C1915] hover:opacity-90 text-[#F4EFE4] text-xs font-medium disabled:opacity-60 transition-opacity"
            >
              {recoverLeasesMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Recover Stale Leases
            </button>
          </div>

          {/* Isolated Worker Lanes */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#C6A45B]/25 bg-[#F8F5EE] flex items-center justify-between">
              <h2 className="font-semibold text-sm text-[#1C1915]">Isolated Worker Pools</h2>
              <span className="text-[11px] text-[#6E6557]">
                Separate concurrency caps keep YouTube, Meta, and FFmpeg jobs isolated
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FBF9F4] border-b border-[#C6A45B]/20 text-[#6E6557]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Lane</th>
                    <th className="py-2.5 px-3 font-medium">Concurrency Cap</th>
                    <th className="py-2.5 px-3 font-medium">Active</th>
                    <th className="py-2.5 px-3 font-medium">Queued</th>
                    <th className="py-2.5 px-3 font-medium">Completed</th>
                    <th className="py-2.5 px-3 font-medium">Failed</th>
                    <th className="py-2.5 px-3 font-medium">Avg Latency</th>
                    <th className="py-2.5 px-3 font-medium">Last Heartbeat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C6A45B]/15">
                  {(infraData?.lanes || []).map((lane) => (
                    <tr key={lane.lane} className="hover:bg-[#F8F5EE]">
                      <td className="py-2.5 px-3 font-medium uppercase text-[#1C1915]">{lane.lane}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">{lane.concurrency}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        <span className={lane.active > 0 ? 'text-sky-700 font-semibold' : 'text-[#4A4236]'}>
                          {lane.active}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums">
                        <span className={lane.queued > 0 ? 'text-amber-700 font-semibold' : 'text-[#4A4236]'}>
                          {lane.queued}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-emerald-700">{lane.completed}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-rose-700">{lane.failed}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#4A4236]">{lane.avgLatencyMs}ms</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#6E6557]">
                        {lane.lastHeartbeatAt.slice(11, 19)} UTC
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dead-Letter Queue (DLQ) */}
          <div className="bg-white border border-[#C6A45B]/35 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#C6A45B]/25 bg-[#F8F5EE] flex items-center justify-between">
              <h2 className="font-semibold text-sm text-[#1C1915]">Dead-Letter Queue (Failed Jobs)</h2>
              <span className="text-[11px] text-[#6E6557]">
                One-click retry resets attempts &amp; re-schedules cleanly
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FBF9F4] border-b border-[#C6A45B]/20 text-[#6E6557]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">ID</th>
                    <th className="py-2.5 px-3 font-medium">Account</th>
                    <th className="py-2.5 px-3 font-medium">Content</th>
                    <th className="py-2.5 px-3 font-medium">Attempts</th>
                    <th className="py-2.5 px-3 font-medium">Error</th>
                    <th className="py-2.5 px-3 font-medium">Scheduled</th>
                    <th className="py-2.5 px-3 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C6A45B]/15">
                  {dlqLoading && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#9A7225]">
                        <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                        Loading dead-letter queue...
                      </td>
                    </tr>
                  )}
                  {!dlqLoading && (dlqData?.jobs || []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#6E6557]">
                        Dead-letter queue is empty. No permanently failed jobs need manual retry.
                      </td>
                    </tr>
                  )}
                  {(dlqData?.jobs || []).map((job) => (
                    <tr key={job.id} className="hover:bg-[#F8F5EE]">
                      <td className="py-2.5 px-3 font-mono text-[#4A4236]">#{job.id}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] uppercase ${PLATFORM_BADGE[job.platform] || ''}`}>
                            {job.platform.slice(0, 2)}
                          </span>
                          <span className="font-medium text-[#1C1915] truncate max-w-[160px]">
                            {job.account_label || `Account #${job.account_id ?? '—'}`}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[#1C1915] truncate max-w-[200px]">{job.title}</div>
                        <div className="text-[10px] text-[#6E6557] capitalize">{job.media_type}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#4A4236]">{job.attempts}</td>
                      <td className="py-2.5 px-3 max-w-[240px]">
                        <div className="text-rose-700 truncate" title={job.error_message || ''}>
                          <span className="font-mono font-medium">{job.error_class}</span>
                          {job.error_message ? `: ${job.error_message}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#6E6557] whitespace-nowrap">
                        {job.scheduled_date_ist}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => requeueDlqMutation.mutate(job.id)}
                          disabled={requeueDlqMutation.isPending}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-[11px] font-medium disabled:opacity-60"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry Job
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
