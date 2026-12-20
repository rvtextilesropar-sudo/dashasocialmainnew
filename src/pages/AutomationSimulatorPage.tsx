import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import { apiFetch, buildMediaUrl } from '../services/api';
import {
  DEFAULT_TEMPLATE_ROTATION,
  KEPT_LORD_OPTIONS,
  KeptLordKey,
  TemplateRotationConfig,
  TemplateRotationPool,
} from '../shared/templateRotation';
import type { VideoTemplateId } from '../shared/videoDesignSystem';
import { LiveVideoPreview } from '../components/LiveVideoPreview';
import { AuthenticatedVideoPlayer } from '../components/AuthenticatedVideoPlayer';
import type { PreviewSlideSpec } from '../types/studio';

interface AutomationSimulatorPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

interface ReadinessCheckItem {
  key: string;
  label: string;
  passed: boolean;
  severity: 'ok' | 'warn' | 'blocker';
  detail: string;
}

interface SimulationItem {
  id: string;
  slotIndex: number;
  scheduledIstTime: string;
  scheduledUtcIso: string;
  mediaType: 'video' | 'carousel' | 'image';
  contentType: 'panchang' | 'rashifal' | 'numerology' | 'knowledge';
  signOrNumber: string;
  language: 'hi' | 'en' | 'common';
  format: string;
  platform: 'youtube' | 'instagram' | 'facebook' | 'twitter';
  accountId: number | null;
  accountLabel: string;
  accountHandle: string;
  isVirtualPreview: boolean;
  templateId: VideoTemplateId;
  templateCode: string;
  templateName: string;
  deityKey: string;
  deityName: string;
  backdropKey: string;
  themeTone: 'light' | 'dark';
  accentColor: string;
  bgPrimaryColor: string;
  rotationReason: string;
  poolSize: number;
  title: string;
  caption: string;
  hashtags: string;
  formattedPostText: string;
  hashtagsUsed: string[];
  captionLength: number;
  maxCaptionLength: number;
  hashtagCount: number;
  maxHashtags: number;
  copyCompliant: boolean;
  deckId?: number;
  deckKey?: string;
  slideCount?: number;
  videoJobId?: string;
  videoJobStatus?: string;
  videoJobProgress?: number;
  videoJobError?: string | null;
  previewSlides?: PreviewSlideSpec[];
  status: 'READY' | 'RENDERING' | 'SIMULATED_OK' | 'WOULD_SKIP' | 'NEEDS_SETUP' | 'FAILED';
  statusNote: string;
  readinessChecks: ReadinessCheckItem[];
}

interface SimulationPlan {
  simId: string;
  dryRun: true;
  createdAt: string;
  lastDryRunPublishAt: string | null;
  dateIst: string;
  locationId: string;
  locationName: string;
  rotation: TemplateRotationConfig;
  options?: {
    renderRealVideos?: boolean;
  };
  stats: {
    totalSlots: number;
    carouselCount: number;
    imageCount: number;
    videoCount: number;
    uniqueTemplatesUsed: number;
    lightCount: number;
    darkCount: number;
    simulatedOkCount: number;
    needsSetupCount: number;
    wouldSkipCount: number;
    connectedProfilesCount: number;
    publicHttpsReady: boolean;
  };
  items: SimulationItem[];
}

interface PoolSummary {
  total: number;
  light: number;
  dark: number;
  perLord: Record<KeptLordKey, number>;
}

const PLATFORM_LABELS: Record<SimulationItem['platform'], { label: string; bg: string; text: string }> = {
  youtube: { label: 'YouTube', bg: 'bg-red-50 border-red-200', text: 'text-red-700' },
  instagram: { label: 'Instagram', bg: 'bg-pink-50 border-pink-200', text: 'text-pink-700' },
  facebook: { label: 'Facebook', bg: 'bg-blue-50 border-blue-200', text: 'text-blue-700' },
  twitter: { label: 'X / Twitter', bg: 'bg-stone-100 border-stone-300', text: 'text-stone-800' },
};

const STATUS_BADGE: Record<SimulationItem['status'], { label: string; cls: string }> = {
  READY: { label: 'Ready', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  RENDERING: { label: 'Rendering MP4', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  SIMULATED_OK: { label: 'Simulated OK', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  NEEDS_SETUP: { label: 'Needs Setup', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
  WOULD_SKIP: { label: 'Would Skip', cls: 'bg-stone-100 text-stone-700 border-stone-300' },
  FAILED: { label: 'Failed', cls: 'bg-red-50 text-red-700 border-red-200' },
};

const RENDER_REAL_VIDEOS_STORAGE_KEY = 'dashamarg_sim_render_real_videos';

function getItemBadge(item: SimulationItem): { label: string; cls: string } {
  if (item.mediaType === 'video') {
    if (item.status === 'SIMULATED_OK') {
      return STATUS_BADGE.SIMULATED_OK;
    }
    if (item.videoJobStatus === 'COMPLETED') {
      return { label: 'Rendered MP4', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    if (item.videoJobStatus === 'CANCELLED') {
      return { label: 'Stopped', cls: 'bg-stone-100 text-stone-700 border-stone-300' };
    }
    if (item.videoJobStatus === 'FAILED') {
      return STATUS_BADGE.FAILED;
    }
    if (
      item.videoJobId &&
      (item.videoJobStatus === 'QUEUED' ||
        item.videoJobStatus === 'RUNNING' ||
        item.videoJobStatus === 'PENDING' ||
        item.videoJobStatus === 'RETRYING' ||
        item.status === 'RENDERING')
    ) {
      return STATUS_BADGE.RENDERING;
    }
    if (!item.videoJobId) {
      return { label: 'Preview Only', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
    }
  }
  return STATUS_BADGE[item.status];
}

export const AutomationSimulatorPage: React.FC<AutomationSimulatorPageProps> = ({
  selectedDate,
  selectedLocationId,
}) => {
  const [dateIst, setDateIst] = useState(selectedDate);
  const [rotation, setRotation] = useState<TemplateRotationConfig>(DEFAULT_TEMPLATE_ROTATION);
  const [poolSummary, setPoolSummary] = useState<PoolSummary | null>(null);
  const [languages, setLanguages] = useState<Array<'hi' | 'en' | 'common'>>(['hi', 'en']);
  const [contentTypes, setContentTypes] = useState<Array<'panchang' | 'rashifal' | 'numerology'>>([
    'panchang',
    'rashifal',
    'numerology',
  ]);
  const [includeCarousels, setIncludeCarousels] = useState(true);
  const [includeImages, setIncludeImages] = useState(true);
  const [includeVideos, setIncludeVideos] = useState(true);
  const [renderRealVideos, setRenderRealVideos] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(RENDER_REAL_VIDEOS_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [signMode, setSignMode] = useState<'top3' | 'triple4' | 'all12' | 'none'>('top3');

  const [plan, setPlan] = useState<SimulationPlan | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(1);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'carousel' | 'image' | 'video'>('all');

  const [loadingLatest, setLoadingLatest] = useState(true);
  const [running, setRunning] = useState(false);
  const [rerollingId, setRerollingId] = useState<string | null>(null);
  const [renderingItemId, setRenderingItemId] = useState<string | null>(null);
  const [savingRotation, setSavingRotation] = useState(false);
  const [simulatingPublish, setSimulatingPublish] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [stopping, setStopping] = useState(false);
  const [preferLivePreview, setPreferLivePreview] = useState(false);
  const pollInFlightRef = useRef(false);
  const pollBackoffMsRef = useRef(8000);

  useEffect(() => {
    setDateIst(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    setPreferLivePreview(false);
  }, [selectedItemId]);

  const fetchLatest = useCallback(async (syncControls = false) => {
    if (!syncControls && pollInFlightRef.current) return;
    pollInFlightRef.current = true;
    try {
      const res = await apiFetch<{
        plan: SimulationPlan | null;
        productionRotation: TemplateRotationConfig;
        poolSummary: PoolSummary;
      }>('/autopilot/simulator/latest');
      pollBackoffMsRef.current = 8000;
      setPoolSummary(res.poolSummary);
      if (syncControls && res.productionRotation) {
        setRotation(res.productionRotation);
      }
      if (res.plan) {
        setPlan(res.plan);
        if (syncControls && typeof res.plan.options?.renderRealVideos === 'boolean') {
          try {
            if (window.localStorage.getItem(RENDER_REAL_VIDEOS_STORAGE_KEY) === null) {
              setRenderRealVideos(res.plan.options.renderRealVideos);
            }
          } catch {
            // ignore storage errors
          }
        }
        setSelectedItemId((prev) =>
          prev && res.plan!.items.some((i) => i.id === prev) ? prev : res.plan!.items[0]?.id || null
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('429') || /too many requests/i.test(msg)) {
        pollBackoffMsRef.current = Math.min(30_000, pollBackoffMsRef.current * 2);
      }
    } finally {
      pollInFlightRef.current = false;
      setLoadingLatest(false);
    }
  }, []);

  useEffect(() => {
    fetchLatest(true);
  }, [fetchLatest]);

  // Poll live MP4 render progress gently (8s non-overlapping with 429 backoff)
  const hasActiveVideoRender = useMemo(
    () =>
      Boolean(
        plan?.items.some(
          (i) =>
            i.videoJobId &&
            (i.videoJobStatus === 'QUEUED' ||
              i.videoJobStatus === 'RUNNING' ||
              i.videoJobStatus === 'PENDING' ||
              i.videoJobStatus === 'RETRYING' ||
              i.status === 'RENDERING')
        )
      ),
    [plan]
  );

  useEffect(() => {
    if (!hasActiveVideoRender) return;
    let cancelled = false;
    let timer: number | undefined;
    const scheduleNext = () => {
      if (cancelled) return;
      timer = window.setTimeout(async () => {
        await fetchLatest(false);
        scheduleNext();
      }, pollBackoffMsRef.current);
    };
    scheduleNext();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [hasActiveVideoRender, fetchLatest]);

  const filteredItems = useMemo(() => {
    if (!plan) return [];
    if (mediaFilter === 'all') return plan.items;
    return plan.items.filter((i) => i.mediaType === mediaFilter);
  }, [plan, mediaFilter]);

  const selectedItem = useMemo(() => {
    if (!plan || plan.items.length === 0) return null;
    return plan.items.find((i) => i.id === selectedItemId) || filteredItems[0] || plan.items[0];
  }, [plan, selectedItemId, filteredItems]);

  useEffect(() => {
    setActiveSlideIdx(1);
  }, [selectedItem?.id, selectedItem?.deckKey]);

  const toggleLanguage = (lang: 'hi' | 'en' | 'common') => {
    setLanguages((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((l) => l !== lang) : prev;
      }
      return [...prev, lang];
    });
  };

  const toggleContentType = (ct: 'panchang' | 'rashifal' | 'numerology') => {
    setContentTypes((prev) => {
      if (prev.includes(ct)) {
        return prev.length > 1 ? prev.filter((c) => c !== ct) : prev;
      }
      return [...prev, ct];
    });
  };

  const handleRunSimulation = async () => {
    if (!includeCarousels && !includeImages && !includeVideos) {
      setNotice({ type: 'err', text: 'Select at least one media type (Carousels, Images, or Videos).' });
      return;
    }
    setRunning(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ plan: SimulationPlan; poolSummary: PoolSummary }>(
        '/autopilot/simulator/run',
        {
          method: 'POST',
          body: JSON.stringify({
            dateIst,
            locationId: selectedLocationId,
            languages,
            contentTypes,
            includeCarousels,
            includeImages,
            includeVideos,
            renderRealVideos,
            signMode,
            rotation,
          }),
        }
      );
      setPlan(res.plan);
      setPoolSummary(res.poolSummary);
      setSelectedItemId(res.plan.items[0]?.id || null);
      setNotice({
        type: 'ok',
        text: `Simulation ready: generated ${res.plan.stats.totalSlots} slots with ${res.plan.stats.uniqueTemplatesUsed} unique rotated designs (DRY RUN — zero live posts).`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Simulation failed.',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleReroll = async (item: SimulationItem) => {
    setRerollingId(item.id);
    setNotice(null);
    try {
      const res = await apiFetch<{ plan: SimulationPlan }>('/autopilot/simulator/reroll', {
        method: 'POST',
        body: JSON.stringify({ itemId: item.id, rotation }),
      });
      setPlan(res.plan);
      setNotice({
        type: 'ok',
        text:
          item.mediaType === 'video'
            ? 'Design re-rolled in live preview.'
            : 'Design re-rolled and new PNG slides rendered.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not re-roll design.',
      });
    } finally {
      setRerollingId(null);
    }
  };

  const handleSaveRotation = async () => {
    setSavingRotation(true);
    setNotice(null);
    try {
      await apiFetch('/autopilot/simulator/save-rotation', {
        method: 'POST',
        body: JSON.stringify(rotation),
      });
      setNotice({
        type: 'ok',
        text: 'Smart design rotation rules saved to production Daily Auto-Post.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save rotation settings.',
      });
    } finally {
      setSavingRotation(false);
    }
  };

  const handleDryRunPublish = async () => {
    setSimulatingPublish(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        plan: SimulationPlan;
        summary: { total: number; simulatedOk: number; needsSetup: number; wouldSkip: number };
      }>('/autopilot/simulator/dry-run-publish', {
        method: 'POST',
      });
      setPlan(res.plan);
      setNotice({
        type: 'ok',
        text: `Full-day DRY RUN complete: ${res.summary.simulatedOk} simulated OK, ${res.summary.needsSetup} need setup, ${res.summary.wouldSkip} skipped. Zero live API calls were made.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dry-run publish failed.',
      });
    } finally {
      setSimulatingPublish(false);
    }
  };

  const handleStopGenerating = async (onlyJobId?: string) => {
    setStopping(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        plan: SimulationPlan | null;
        cancelledCount: number;
        killedActiveCount: number;
      }>('/autopilot/simulator/stop', {
        method: 'POST',
        body: JSON.stringify(onlyJobId ? { jobId: onlyJobId } : {}),
      });
      if (res.plan) {
        setPlan(res.plan);
      }
      setNotice({
        type: 'ok',
        text: onlyJobId
          ? 'Stopped this video render.'
          : `Stopped video generation (${res.cancelledCount} queued/running job(s) cancelled).`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to stop video generation.',
      });
    } finally {
      setStopping(false);
    }
  };

  const handleToggleRenderRealVideos = (checked: boolean) => {
    setRenderRealVideos(checked);
    try {
      window.localStorage.setItem(RENDER_REAL_VIDEOS_STORAGE_KEY, checked ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  };

  const handleRenderSingleVideo = async (item: SimulationItem) => {
    setRenderingItemId(item.id);
    setPreferLivePreview(false);
    setNotice(null);
    try {
      const res = await apiFetch<{ plan: SimulationPlan; jobId: string }>(
        '/autopilot/simulator/render-item',
        {
          method: 'POST',
          body: JSON.stringify({ itemId: item.id }),
        }
      );
      setPlan(res.plan);
      setNotice({
        type: 'ok',
        text: `Queued MP4 render for #${item.templateCode} (${item.deityName} · ${item.language.toUpperCase()}). Live preview remains active while rendering.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not queue MP4 render.',
      });
    } finally {
      setRenderingItemId(null);
    }
  };

  const renderMediaIcon = (mediaType: SimulationItem['mediaType']) => {
    if (mediaType === 'video') return <Film className="w-3.5 h-3.5" />;
    if (mediaType === 'carousel') return <Layers className="w-3.5 h-3.5" />;
    return <ImageIcon className="w-3.5 h-3.5" />;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-12">
      {/* Safety Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C6A45B]/55 bg-[#FBF6E9] px-4 py-3 text-xs text-[#6E531A]">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#9A7225] shrink-0" />
          <span>
            <strong className="font-semibold text-[#1C1915]">DRY RUN — Safe Preview Mode:</strong>{' '}
            Zero live social posts will be made. Real PNG carousels &amp; images are generated immediately so you can inspect designs, captions, hashtags, timings, and account readiness before going live.
          </span>
        </div>
        {poolSummary && (
          <div className="font-mono tabular-nums text-[11px] text-[#6E6557]">
            Pool: {poolSummary.total} templates ({poolSummary.light} Light · {poolSummary.dark} Gold/Dark · 6 Lords)
          </div>
        )}
      </div>

      {/* Header & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1C1915] tracking-tight">
            Automation Simulator
          </h1>
          <p className="text-sm text-[#6E6557] mt-1">
            Generate a complete day instantly, verify smart random design rotation across all 72 sacred templates, and test posting schedules without touching live accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSaveRotation}
            disabled={savingRotation}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-[#C6A45B]/50 text-xs font-medium text-[#1C1915] hover:bg-[#EFE9DC] transition-colors disabled:opacity-60"
          >
            {savingRotation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-[#9A7225]" />}
            Save Rotation to Production
          </button>

          <button
            type="button"
            onClick={handleDryRunPublish}
            disabled={!plan || simulatingPublish}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white border border-[#C6A45B]/50 text-xs font-medium text-[#1C1915] hover:bg-[#EFE9DC] transition-colors disabled:opacity-50"
          >
            {simulatingPublish ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#9A7225]" />
            )}
            Simulate Full Day Posting
          </button>

          {hasActiveVideoRender && (
            <button
              type="button"
              onClick={() => handleStopGenerating()}
              disabled={stopping}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors shadow-sm disabled:opacity-60"
            >
              {stopping ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Square className="w-3.5 h-3.5 fill-current" />
              )}
              {stopping ? 'Stopping...' : 'Stop Generating'}
            </button>
          )}

          <button
            type="button"
            onClick={handleRunSimulation}
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D99B32] text-[#1C1915] text-xs font-semibold hover:bg-[#C68923] transition-colors shadow-sm disabled:opacity-60"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
            {running ? 'Generating Everything...' : 'Start Simulation Now'}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Configuration Panel */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Column 1: Smart Design Rotation */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9A7225] flex items-center gap-1.5">
              <Shuffle className="w-3.5 h-3.5" />
              Smart Design Rotation
            </h2>
            <label className="inline-flex items-center gap-1.5 text-xs text-[#4A4236] cursor-pointer">
              <input
                type="checkbox"
                checked={rotation.enabled}
                onChange={(e) => setRotation((r) => ({ ...r, enabled: e.target.checked }))}
                className="accent-[#D99B32]"
              />
              Active
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-[#6E6557] mb-1">Rotation Pool</label>
              <select
                value={rotation.pool}
                onChange={(e) =>
                  setRotation((r) => ({ ...r, pool: e.target.value as TemplateRotationPool }))
                }
                className="w-full rounded-lg border border-[#C6A45B]/40 bg-[#F8F5EE] px-2.5 py-1.5 text-xs text-[#1C1915]"
              >
                <option value="all">All 72 Templates</option>
                <option value="light">Light Only (36)</option>
                <option value="dark">Gold / Dark Only (36)</option>
                <option value="lord">Single Lord Focus</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#6E6557] mb-1">Lord Filter</label>
              <select
                value={rotation.lordKey}
                onChange={(e) =>
                  setRotation((r) => ({ ...r, lordKey: e.target.value as 'all' | KeptLordKey }))
                }
                className="w-full rounded-lg border border-[#C6A45B]/40 bg-[#F8F5EE] px-2.5 py-1.5 text-xs text-[#1C1915]"
              >
                <option value="all">All 6 Lords</option>
                {KEPT_LORD_OPTIONS.map((lord) => (
                  <option key={lord.key} value={lord.key}>
                    {lord.label} (12)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[#4A4236] cursor-pointer">
              <input
                type="checkbox"
                checked={rotation.avoidSameDayRepeats}
                onChange={(e) =>
                  setRotation((r) => ({ ...r, avoidSameDayRepeats: e.target.checked }))
                }
                className="accent-[#D99B32]"
              />
              No same-day repeats until pool is exhausted
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-[#4A4236] cursor-pointer">
              <input
                type="checkbox"
                checked={rotation.avoidPreviousDayStreak}
                onChange={(e) =>
                  setRotation((r) => ({ ...r, avoidPreviousDayStreak: e.target.checked }))
                }
                className="accent-[#D99B32]"
              />
              Avoid repeating yesterday&apos;s last design
            </label>
          </div>
        </div>

        {/* Column 2: Date, Languages & Content */}
        <div className="space-y-3 border-t lg:border-t-0 lg:border-l border-[#C6A45B]/25 pt-4 lg:pt-0 lg:pl-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9A7225] flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5" />
            Date &amp; Content Scope
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-[#6E6557] mb-1">Date (IST)</label>
              <input
                type="date"
                value={dateIst}
                onChange={(e) => setDateIst(e.target.value)}
                className="w-full rounded-lg border border-[#C6A45B]/40 bg-[#F8F5EE] px-2.5 py-1.5 text-xs text-[#1C1915]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#6E6557] mb-1">Video Rashifal Mode</label>
              <select
                value={signMode}
                onChange={(e) => setSignMode(e.target.value as 'top3' | 'triple4' | 'all12' | 'none')}
                className="w-full rounded-lg border border-[#C6A45B]/40 bg-[#F8F5EE] px-2.5 py-1.5 text-xs text-[#1C1915]"
              >
                <option value="top3">Top 3 Signs (Fast)</option>
                <option value="triple4">4 Triple-Rashi Reels</option>
                <option value="all12">All 12 Signs</option>
                <option value="none">Panchang Video Only</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-[#6E6557] mr-1">Languages:</span>
            {(['hi', 'en', 'common'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => toggleLanguage(lang)}
                className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                  languages.includes(lang)
                    ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                    : 'bg-white border-[#C6A45B]/30 text-[#6E6557] hover:bg-[#F8F5EE]'
                }`}
              >
                {lang === 'hi' ? 'Hindi' : lang === 'en' ? 'English' : 'Bilingual'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-[#6E6557] mr-1">Topics:</span>
            {(['panchang', 'rashifal', 'numerology'] as const).map((ct) => (
              <button
                key={ct}
                type="button"
                onClick={() => toggleContentType(ct)}
                className={`px-2.5 py-1 rounded border text-[11px] font-medium capitalize transition-colors ${
                  contentTypes.includes(ct)
                    ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                    : 'bg-white border-[#C6A45B]/30 text-[#6E6557] hover:bg-[#F8F5EE]'
                }`}
              >
                {ct}
              </button>
            ))}
          </div>
        </div>

        {/* Column 3: Media Formats & Real MP4 Toggle */}
        <div className="space-y-3 border-t lg:border-t-0 lg:border-l border-[#C6A45B]/25 pt-4 lg:pt-0 lg:pl-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9A7225]">
            Media Types to Generate
          </h2>

          <div className="grid grid-cols-3 gap-2">
            <label className="flex items-center gap-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] px-2.5 py-2 text-xs text-[#1C1915] cursor-pointer">
              <input
                type="checkbox"
                checked={includeCarousels}
                onChange={(e) => setIncludeCarousels(e.target.checked)}
                className="accent-[#D99B32]"
              />
              Carousels
            </label>
            <label className="flex items-center gap-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] px-2.5 py-2 text-xs text-[#1C1915] cursor-pointer">
              <input
                type="checkbox"
                checked={includeImages}
                onChange={(e) => setIncludeImages(e.target.checked)}
                className="accent-[#D99B32]"
              />
              Images
            </label>
            <label className="flex items-center gap-1.5 rounded-lg border border-[#C6A45B]/35 bg-[#F8F5EE] px-2.5 py-2 text-xs text-[#1C1915] cursor-pointer">
              <input
                type="checkbox"
                checked={includeVideos}
                onChange={(e) => setIncludeVideos(e.target.checked)}
                className="accent-[#D99B32]"
              />
              Videos
            </label>
          </div>

          <label
            className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs cursor-pointer transition-colors ${
              renderRealVideos && includeVideos
                ? 'bg-[#FBF6E9] border-[#C6A45B] text-[#1C1915]'
                : 'bg-white border-[#C6A45B]/30 text-[#6E6557]'
            } ${!includeVideos ? 'opacity-50 pointer-events-none' : ''}`}
          >
            <input
              type="checkbox"
              checked={renderRealVideos}
              disabled={!includeVideos}
              onChange={(e) => handleToggleRenderRealVideos(e.target.checked)}
              className="accent-[#D99B32] mt-0.5"
            />
            <span>
              <strong className="font-medium text-[#1C1915] block">Render Real MP4 Videos Now</strong>
              Queues background FFmpeg renders for video slots (takes ~1-2 min each). Leave unchecked for instant live preview only.
            </span>
          </label>
        </div>
      </div>

      {/* KPI Summary Strip */}
      {plan && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-[#C6A45B]/40 rounded-xl px-4 py-3">
            <div className="text-[11px] text-[#6E6557]">Scheduled Slots</div>
            <div className="font-mono text-2xl font-semibold text-[#1C1915] tabular-nums">
              {plan.stats.totalSlots}
            </div>
          </div>
          <div className="bg-white border border-[#C6A45B]/40 rounded-xl px-4 py-3">
            <div className="text-[11px] text-[#6E6557]">Unique Designs</div>
            <div className="font-mono text-2xl font-semibold text-[#9A7225] tabular-nums">
              {plan.stats.uniqueTemplatesUsed}
            </div>
          </div>
          <div className="bg-white border border-[#C6A45B]/40 rounded-xl px-4 py-3">
            <div className="text-[11px] text-[#6E6557]">Light / Dark Mix</div>
            <div className="font-mono text-xl font-semibold text-[#1C1915] tabular-nums">
              {plan.stats.lightCount} / {plan.stats.darkCount}
            </div>
          </div>
          <div className="bg-white border border-[#C6A45B]/40 rounded-xl px-4 py-3">
            <div className="text-[11px] text-[#6E6557]">Carousels · Images · Videos</div>
            <div className="font-mono text-xl font-semibold text-[#1C1915] tabular-nums">
              {plan.stats.carouselCount} · {plan.stats.imageCount} · {plan.stats.videoCount}
            </div>
          </div>
          <div className="bg-white border border-[#C6A45B]/40 rounded-xl px-4 py-3">
            <div className="text-[11px] text-[#6E6557]">Simulated OK</div>
            <div className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {plan.stats.simulatedOkCount}
            </div>
          </div>
          <div className="bg-white border border-[#C6A45B]/40 rounded-xl px-4 py-3">
            <div className="text-[11px] text-[#6E6557]">Needs Setup</div>
            <div className="font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {plan.stats.needsSetupCount}
            </div>
          </div>
        </div>
      )}

      {/* Main Timeline + Inspector */}
      {loadingLatest ? (
        <div className="bg-white border border-[#C6A45B]/40 rounded-xl py-16 text-center text-sm text-[#6E6557]">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#9A7225]" />
          Loading latest simulation...
        </div>
      ) : !plan || plan.items.length === 0 ? (
        <div className="bg-white border border-[#C6A45B]/40 rounded-xl py-16 px-6 text-center space-y-3">
          <Shuffle className="w-8 h-8 text-[#C6A45B] mx-auto" />
          <h3 className="font-display text-2xl font-semibold text-[#1C1915]">
            Ready to test your full daily automation
          </h3>
          <p className="text-sm text-[#6E6557] max-w-xl mx-auto">
            Click <strong>Start Simulation Now</strong> above to instantly generate real carousel &amp; image slides, preview video designs, inspect exact captions &amp; hashtags, and see how smart rotation picks from your 72 sacred templates.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Chronological IST Timeline */}
          <div className="lg:col-span-5 bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#C6A45B]/30 bg-[#F8F5EE] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1C1915]">
                <Clock className="w-3.5 h-3.5 text-[#9A7225]" />
                IST Schedule ({plan.dateIst})
              </div>
              <div className="flex items-center gap-1">
                {(['all', 'carousel', 'image', 'video'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setMediaFilter(tab)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize transition-colors ${
                      mediaFilter === tab
                        ? 'bg-[#D99B32] text-[#1C1915]'
                        : 'text-[#6E6557] hover:bg-[#EFE9DC]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#C6A45B]/20 max-h-[760px] overflow-y-auto">
              {filteredItems.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const pStyle = PLATFORM_LABELS[item.platform];
                const sStyle = getItemBadge(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItemId(item.id)}
                    className={`w-full text-left px-4 py-3 transition-colors hover:bg-[#FBF6E9] ${
                      isSelected ? 'bg-[#EFE9DC]/85 border-l-4 border-[#D99B32]' : 'border-l-4 border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#1C1915] tabular-nums">
                          {item.scheduledIstTime} IST
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${pStyle.bg} ${pStyle.text}`}>
                          {pStyle.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-[#6E6557]">
                          {renderMediaIcon(item.mediaType)}
                          {item.mediaType}
                        </span>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${sStyle.cls}`}>
                        {sStyle.label}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2">
                      <span
                        className="h-4 w-4 rounded border border-[#C6A45B]/60 shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${item.bgPrimaryColor} 50%, ${item.accentColor} 50%)`,
                        }}
                        title={`${item.templateName} (${item.themeTone})`}
                      />
                      <span className="text-xs font-medium text-[#1C1915] truncate">
                        #{item.templateCode} {item.deityName} · {item.contentType} ({item.language.toUpperCase()})
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#6E6557]">
                      <span className="truncate">
                        {item.accountLabel}
                        {item.isVirtualPreview ? ' · Preview' : ''}
                      </span>
                      <span className="capitalize shrink-0 ml-2">{item.themeTone}</span>
                    </div>

                    {item.videoJobId &&
                      (item.videoJobStatus === 'QUEUED' || item.videoJobStatus === 'RUNNING') && (
                        <div className="mt-2 h-1.5 w-full rounded-full bg-[#EFE9DC] overflow-hidden">
                          <div
                            className="h-full bg-[#D99B32] transition-all"
                            style={{ width: `${Math.max(5, item.videoJobProgress || 10)}%` }}
                          />
                        </div>
                      )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Item Inspector */}
          {selectedItem && (
            <div className="lg:col-span-7 space-y-4">
              {/* Visual Preview Card */}
              <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#1C1915] flex items-center gap-2">
                      {renderMediaIcon(selectedItem.mediaType)}
                      {selectedItem.title}
                    </div>
                    <div className="text-[11px] text-[#6E6557] mt-0.5">
                      {selectedItem.scheduledIstTime} IST · {selectedItem.platform.toUpperCase()} · {selectedItem.accountLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReroll(selectedItem)}
                    disabled={rerollingId === selectedItem.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FBF6E9] border border-[#C6A45B]/60 text-xs font-medium text-[#1C1915] hover:bg-[#EFE9DC] transition-colors disabled:opacity-60"
                  >
                    {rerollingId === selectedItem.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-[#9A7225]" />
                    )}
                    Re-roll Design
                  </button>
                </div>

                {/* Actual rendered PNG slides for carousel / image */}
                {(selectedItem.mediaType === 'carousel' || selectedItem.mediaType === 'image') &&
                  selectedItem.deckKey && (
                    <div className="space-y-2.5">
                      <div className="relative flex justify-center bg-[#F4EFE4] rounded-lg border border-[#C6A45B]/30 p-3">
                        <img
                          src={buildMediaUrl(
                            `/carousels/${encodeURIComponent(selectedItem.deckKey)}/slide/${Math.min(
                              activeSlideIdx,
                              selectedItem.slideCount || 1
                            )}`
                          )}
                          alt={selectedItem.title}
                          className="max-h-[430px] rounded-lg shadow-sm border border-[#C6A45B]/35 object-contain"
                        />
                        {(selectedItem.slideCount || 1) > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveSlideIdx((s) =>
                                  s <= 1 ? selectedItem.slideCount || 1 : s - 1
                                )
                              }
                              className="absolute left-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-white/90 border border-[#C6A45B]/50 text-[#1C1915] hover:bg-white shadow"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveSlideIdx((s) =>
                                  s >= (selectedItem.slideCount || 1) ? 1 : s + 1
                                )
                              }
                              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-white/90 border border-[#C6A45B]/50 text-[#1C1915] hover:bg-white shadow"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                      {(selectedItem.slideCount || 1) > 1 && (
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {Array.from({ length: selectedItem.slideCount || 1 }, (_, i) => i + 1).map(
                            (n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setActiveSlideIdx(n)}
                                className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                                  activeSlideIdx === n
                                    ? 'bg-[#D99B32] border-[#C68923] text-[#1C1915] font-semibold'
                                    : 'bg-white border-[#C6A45B]/35 text-[#6E6557]'
                                }`}
                              >
                                {n}
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}

                {/* Video Player (if completed MP4) OR Instant LiveVideoPreview */}
                {selectedItem.mediaType === 'video' && (
                  <div className="bg-[#F4EFE4] rounded-lg border border-[#C6A45B]/30 p-3 flex flex-col items-center gap-2.5">
                    {selectedItem.videoJobId && selectedItem.videoJobStatus === 'COMPLETED' && (
                      <div className="w-full flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreferLivePreview(false)}
                          className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                            !preferLivePreview
                              ? 'bg-[#D99B32] border-[#C68923] text-[#1C1915]'
                              : 'bg-white border-[#C6A45B]/35 text-[#6E6557] hover:bg-[#EFE9DC]'
                          }`}
                        >
                          Rendered MP4
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreferLivePreview(true)}
                          className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors ${
                            preferLivePreview
                              ? 'bg-[#D99B32] border-[#C68923] text-[#1C1915]'
                              : 'bg-white border-[#C6A45B]/35 text-[#6E6557] hover:bg-[#EFE9DC]'
                          }`}
                        >
                          Live Design Preview
                        </button>
                      </div>
                    )}

                    {selectedItem.videoJobId &&
                    selectedItem.videoJobStatus === 'COMPLETED' &&
                    !preferLivePreview ? (
                      <div className="w-full max-w-[320px]">
                        <AuthenticatedVideoPlayer
                          playbackUrlEndpoint={`/videos/${encodeURIComponent(selectedItem.videoJobId)}/playback-url`}
                          fallbackDownloadEndpoint={`/videos/${encodeURIComponent(selectedItem.videoJobId)}/download`}
                          className="w-full rounded-lg border border-[#C6A45B]/45"
                        />
                      </div>
                    ) : (
                      <>
                        <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E531A] bg-[#FBF6E9] border border-[#C6A45B]/40 rounded px-2.5 py-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            {!selectedItem.videoJobId ? (
                              <>
                                <Film className="w-3.5 h-3.5 text-[#9A7225]" />
                                Preview Only — MP4 not rendered yet
                              </>
                            ) : selectedItem.videoJobStatus === 'FAILED' ||
                              selectedItem.videoJobStatus === 'CANCELLED' ? (
                              <>
                                <XCircle className="w-3.5 h-3.5 text-red-600" />
                                MP4 Render: {selectedItem.videoJobStatus === 'CANCELLED' ? 'Stopped' : 'Failed'}
                              </>
                            ) : selectedItem.videoJobStatus === 'COMPLETED' ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                Rendered MP4 Ready
                              </>
                            ) : (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9A7225]" />
                                MP4 Render: {selectedItem.videoJobStatus || 'QUEUED'} ({selectedItem.videoJobProgress || 0}%)
                              </>
                            )}
                          </span>

                          {(!selectedItem.videoJobId ||
                            selectedItem.videoJobStatus === 'CANCELLED' ||
                            selectedItem.videoJobStatus === 'FAILED') && (
                            <button
                              type="button"
                              onClick={() => handleRenderSingleVideo(selectedItem)}
                              disabled={renderingItemId === selectedItem.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#D99B32] text-[#1C1915] text-[11px] font-semibold hover:bg-[#C68923] disabled:opacity-60"
                            >
                              {renderingItemId === selectedItem.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              {selectedItem.videoJobId ? 'Retry MP4' : 'Generate This MP4'}
                            </button>
                          )}

                          {selectedItem.videoJobId &&
                            (selectedItem.videoJobStatus === 'QUEUED' ||
                              selectedItem.videoJobStatus === 'RUNNING' ||
                              selectedItem.videoJobStatus === 'PENDING' ||
                              selectedItem.videoJobStatus === 'RETRYING') && (
                              <button
                                type="button"
                                onClick={() => handleStopGenerating(selectedItem.videoJobId)}
                                disabled={stopping}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-semibold hover:bg-red-700 disabled:opacity-60"
                              >
                                <Square className="w-2.5 h-2.5 fill-current" />
                                Stop
                              </button>
                            )}
                        </div>
                        {selectedItem.previewSlides && selectedItem.previewSlides.length > 0 && (
                          <LiveVideoPreview
                            templateId={selectedItem.templateId}
                            animationPresetId="cinematic"
                            format="vertical"
                            slides={selectedItem.previewSlides}
                          />
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* Rotation Reason Strip */}
                <div className="flex items-start gap-2.5 rounded-lg bg-[#F8F5EE] border border-[#C6A45B]/30 px-3 py-2 text-xs text-[#4A4236]">
                  <span
                    className="h-5 w-5 rounded border border-[#C6A45B]/60 shrink-0 mt-0.5"
                    style={{
                      background: `linear-gradient(135deg, ${selectedItem.bgPrimaryColor} 50%, ${selectedItem.accentColor} 50%)`,
                    }}
                  />
                  <div>
                    <div className="font-medium text-[#1C1915]">
                      #{selectedItem.templateCode} — {selectedItem.templateName} ({selectedItem.deityName} · {selectedItem.themeTone === 'light' ? 'Light' : 'Gold/Dark'} · Backdrop: {selectedItem.backdropKey})
                    </div>
                    <div className="text-[11px] text-[#6E6557] mt-0.5">
                      {selectedItem.rotationReason}
                    </div>
                  </div>
                </div>
              </div>

              {/* Exact Platform Copy & Limit Meters */}
              <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9A7225]">
                    Exact Post Copy ({PLATFORM_LABELS[selectedItem.platform].label})
                  </h3>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                    <span
                      className={
                        selectedItem.captionLength <= selectedItem.maxCaptionLength
                          ? 'text-emerald-700'
                          : 'text-red-700 font-semibold'
                      }
                    >
                      Chars: {selectedItem.captionLength}/{selectedItem.maxCaptionLength}
                    </span>
                    <span
                      className={
                        selectedItem.hashtagCount <= selectedItem.maxHashtags
                          ? 'text-emerald-700'
                          : 'text-red-700 font-semibold'
                      }
                    >
                      Hashtags: {selectedItem.hashtagCount}/{selectedItem.maxHashtags}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-[#C6A45B]/30 bg-[#F8F5EE] p-3 text-xs text-[#1C1915] whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                  {selectedItem.formattedPostText}
                </div>
              </div>

              {/* Account Readiness Checklist */}
              <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9A7225]">
                    Account Readiness Checklist
                  </h3>
                  <span className="text-[11px] text-[#6E6557]">{selectedItem.statusNote}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedItem.readinessChecks.map((check) => (
                    <div
                      key={check.key}
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        check.passed
                          ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                          : check.severity === 'blocker'
                            ? 'bg-red-50/70 border-red-200 text-red-900'
                            : 'bg-amber-50/70 border-amber-200 text-amber-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-medium">
                        {check.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : check.severity === 'blocker' ? (
                          <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        )}
                        {check.label}
                      </div>
                      <div className="text-[11px] opacity-85 mt-0.5">{check.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
