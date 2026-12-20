import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, Film, Palette, Play, RefreshCw, Share2, Sparkles, XCircle } from 'lucide-react';
import { AuthenticatedVideoPlayer } from '../components/AuthenticatedVideoPlayer';
import { LiveVideoPreview } from '../components/LiveVideoPreview';
import { apiFetch, buildMediaUrl, downloadAuthenticatedFile } from '../services/api';
import {
  ANIMATION_LIST,
  AnimationPresetId,
  DEFAULT_ANIMATION_PRESET_ID,
  resolveDefaultTemplateForFormat,
  resolveVideoTemplate,
  TEMPLATE_LIST,
  VideoTemplateConfig,
  VideoTemplateId,
} from '../shared/videoDesignSystem';
import {
  FrameStyleId,
  FrameStyleMeta,
  RenderJobRow,
  VideoDesignCatalogResponse,
  VideoDesignPreviewResponse,
} from '../types/studio';

interface VideoStudioPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

const SIGNS = [
  'mesh',
  'vrishabh',
  'mithun',
  'kark',
  'singh',
  'kanya',
  'tula',
  'vrishchik',
  'dhanu',
  'makar',
  'kumbh',
  'meen',
];

const SIGN_SHORT_NAMES: Record<string, string> = {
  mesh: 'Mesh',
  vrishabh: 'Vrishabh',
  mithun: 'Mithun',
  kark: 'Kark',
  singh: 'Singh',
  kanya: 'Kanya',
  tula: 'Tula',
  vrishchik: 'Vrishchik',
  dhanu: 'Dhanu',
  makar: 'Makar',
  kumbh: 'Kumbh',
  meen: 'Meen',
};

const THREE_RASHI_PRESETS: Array<{ label: string; signs: string[] }> = [
  { label: '1. Mesh · Vrishabh · Mithun', signs: ['mesh', 'vrishabh', 'mithun'] },
  { label: '2. Kark · Singh · Kanya', signs: ['kark', 'singh', 'kanya'] },
  { label: '3. Tula · Vrishchik · Dhanu', signs: ['tula', 'vrishchik', 'dhanu'] },
  { label: '4. Makar · Kumbh · Meen', signs: ['makar', 'kumbh', 'meen'] },
];

export const VideoStudioPage: React.FC<VideoStudioPageProps> = ({ selectedDate, selectedLocationId }) => {
  const queryClient = useQueryClient();
  const [contentType, setContentType] = useState<'rashifal' | 'panchang' | 'numerology'>('rashifal');
  const [rashiMode, setRashiMode] = useState<'single' | 'triple'>('single');
  const [tripleSigns, setTripleSigns] = useState<string[]>(['mesh', 'vrishabh', 'mithun']);
  const [selectedHookPhraseId, setSelectedHookPhraseId] = useState<number | null>(null);
  const [signOrNumber, setSignOrNumber] = useState('mesh');
  const [language, setLanguage] = useState<'hi' | 'en'>('hi');
  const [format, setFormat] = useState<'vertical' | 'landscape' | 'square'>('vertical');
  const [templateId, setTemplateId] = useState<VideoTemplateId>('vedic_broadcast_reel');
  const [themeFilter, setThemeFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [deityFilter, setDeityFilter] = useState<string>('all');
  const [templateSearch, setTemplateSearch] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'design' | 'mp4'>('design');
  const [animationPresetId, setAnimationPresetId] = useState<AnimationPresetId>(DEFAULT_ANIMATION_PRESET_ID);
  const [designInitialized, setDesignInitialized] = useState(false);
  const [themeName, setThemeName] = useState('Ganesh Midnight Navy Gold');
  const [frameStyle, setFrameStyle] = useState<FrameStyleId>('nakshatra_chakra');
  const [includeAudio, setIncludeAudio] = useState(true);
  const [voiceProvider, setVoiceProvider] = useState<string>('edge_neural_swara');
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1.3);
  const [voicePitch, setVoicePitch] = useState<number>(7);
  const [voiceTone, setVoiceTone] = useState<string>('calm_spiritual');
  const [voiceAssetId, setVoiceAssetId] = useState<string>('');
  const [slideDurationSec, setSlideDurationSec] = useState(4);

  const [submitting, setSubmitting] = useState(false);
  const [previewJobId, setPreviewJobId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: jobsData } = useQuery({
    queryKey: ['video-jobs'],
    queryFn: () => apiFetch<{ jobs: RenderJobRow[] }>('/videos/jobs'),
    refetchInterval: (query) => {
      const list = query.state.data?.jobs || [];
      const active = list.some((j) => j.status === 'QUEUED' || j.status === 'RUNNING' || j.status === 'PENDING');
      return active ? 1200 : 8000;
    },
  });

  const { data: voiceData } = useQuery({
    queryKey: ['voice-profiles'],
    queryFn: () =>
      apiFetch<{
        tonePresets?: Array<{ id: string; label: string; description: string }>;
        audioAssets: Array<{ id: number; asset_type: string; title: string }>;
      }>('/voice/profiles'),
  });

  const { data: templatesData } = useQuery({
    queryKey: ['video-templates'],
    queryFn: () =>
      apiFetch<{
        frameStyles: FrameStyleMeta[];
      }>('/videos/templates'),
  });

  const { data: designCatalog } = useQuery({
    queryKey: ['video-design-catalog'],
    queryFn: () => apiFetch<VideoDesignCatalogResponse>('/video-design/catalog'),
  });

  const { data: autopilotEnv } = useQuery({
    queryKey: ['autopilot-config'],
    queryFn: () => apiFetch<{ ttsModeEnv?: 'local_only' | 'hybrid' | 'cloud_allowed' }>('/autopilot/config'),
  });
  const isTtsLocalOnly = autopilotEnv?.ttsModeEnv === 'local_only';
  const isCloudVoiceSelected =
    !voiceAssetId &&
    (voiceProvider === 'edge_neural_swara' || voiceProvider === 'edge_neural_madhur' || voiceProvider === 'google_tts');

  useEffect(() => {
    if (designCatalog?.preferences && !designInitialized) {
      const tpl = resolveVideoTemplate(resolveDefaultTemplateForFormat(designCatalog.preferences, format));
      setTemplateId(tpl.id);
      setThemeName(tpl.name);
      setAnimationPresetId(designCatalog.preferences.currentAnimationId);
      setFrameStyle(tpl.defaultFrameStyle);
      setDesignInitialized(true);
    }
  }, [designCatalog, designInitialized, format]);

  const normalizedTripleSignsKey = tripleSigns.join(',');
  const activeRashiMode = contentType === 'rashifal' ? rashiMode : 'single';

  const {
    data: tripleHooksData,
    isLoading: tripleHooksLoading,
    isError: tripleHooksIsError,
    error: tripleHooksError,
    refetch: refetchTripleHooks,
  } = useQuery({
    queryKey: ['triple-rashi-hooks', selectedDate, selectedLocationId, language, normalizedTripleSignsKey],
    enabled: activeRashiMode === 'triple' && tripleSigns.length === 3,
    retry: 1,
    queryFn: () => {
      const qs = new URLSearchParams({
        date: selectedDate,
        locationId: selectedLocationId,
        language,
        signs: normalizedTripleSignsKey,
      });
      return apiFetch<{
        date: string;
        language: 'hi' | 'en';
        signs: string[];
        selectedHookId: number | null;
        hookText: string;
        freshCount: number;
        totalPool: number;
        candidates: Array<{
          id: number;
          phraseKey: string;
          renderedText: string;
          inCooldown: boolean;
        }>;
      }>(`/videos/triple-hooks?${qs.toString()}`, { timeoutMs: 10_000 });
    },
  });

  useEffect(() => {
    setSelectedHookPhraseId(null);
  }, [selectedDate, language, normalizedTripleSignsKey, rashiMode]);

  const effectiveHookId = selectedHookPhraseId ?? tripleHooksData?.selectedHookId ?? null;
  const activeHookCandidate =
    tripleHooksData?.candidates?.find((c) => c.id === effectiveHookId) ||
    tripleHooksData?.candidates?.[0] ||
    null;

  const { data: livePreviewData } = useQuery({
    queryKey: [
      'video-design-preview',
      selectedDate,
      selectedLocationId,
      contentType,
      contentType === 'panchang' ? 'daily' : signOrNumber,
      language,
      format,
      templateId,
      activeRashiMode,
      activeRashiMode === 'triple' ? normalizedTripleSignsKey : '',
      activeRashiMode === 'triple' ? effectiveHookId : null,
    ],
    queryFn: () => {
      const qs = new URLSearchParams({
        date: selectedDate,
        locationId: selectedLocationId,
        contentType,
        signOrNumber: contentType === 'panchang' ? 'daily' : signOrNumber,
        language,
        format,
        templateId,
        rashiMode: activeRashiMode,
      });
      if (activeRashiMode === 'triple' && tripleSigns.length === 3) {
        qs.set('tripleSigns', normalizedTripleSignsKey);
        if (effectiveHookId) qs.set('hookPhraseId', String(effectiveHookId));
      }
      return apiFetch<VideoDesignPreviewResponse>(`/video-design/preview-data?${qs.toString()}`);
    },
  });

  const handleToggleTripleSign = (slug: string) => {
    setTripleSigns((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((s) => s !== slug) : prev;
      }
      if (prev.length < 3) {
        return [...prev, slug];
      }
      return [...prev.slice(1), slug];
    });
  };

  const handleSwapHook = () => {
    const candidates = tripleHooksData?.candidates || [];
    if (candidates.length <= 1) return;
    const currentIdx = candidates.findIndex((c) => c.id === effectiveHookId);
    const next = candidates[(currentIdx + 1) % candidates.length];
    if (next) setSelectedHookPhraseId(next.id);
  };

  const handleSelectDesign = (tpl: VideoTemplateConfig) => {
    setTemplateId(tpl.id);
    setThemeName(tpl.name);
    setFrameStyle(tpl.defaultFrameStyle);
    setPreviewMode('design');
  };

  const handleRender = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeRashiMode === 'triple' && tripleSigns.length !== 3) {
      setErrorMsg('Please select 3 Zodiac signs for 3-Rashi video mode.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ jobId: string; hookInfo?: { hookText?: string } | null }>('/videos/render', {
        method: 'POST',
        body: JSON.stringify({
          date: selectedDate,
          locationId: selectedLocationId,
          contentType,
          signOrNumber: contentType === 'panchang' ? 'daily' : signOrNumber,
          rashiMode: activeRashiMode,
          tripleSigns: activeRashiMode === 'triple' ? tripleSigns : undefined,
          hookPhraseId: activeRashiMode === 'triple' && effectiveHookId ? effectiveHookId : undefined,
          language,
          format,
          templateId,
          animationPresetId,
          themeName,
          frameStyle,
          includeAudio,
          includeBgm: includeAudio,
          voiceProvider: voiceAssetId ? 'manual_upload' : voiceProvider,
          voiceSpeed,
          voicePitch,
          voiceTone,
          voiceAssetId: voiceAssetId ? Number(voiceAssetId) : undefined,
          slideDurationSec,
          enableMotionEffects: true,
          enableParticles: true,
          enableDynamicFrame: false,
          burnSubtitles: false,
          watermarkEnabled: false,
        }),
      });
      setPreviewJobId(res.jobId);
      setPreviewMode('mp4');
      if (res.hookInfo?.hookText) {
        setStatusMsg(`Queued 3-Rashi video (${res.jobId}) with unique hook: "${res.hookInfo.hookText}"`);
      }
      queryClient.invalidateQueries({ queryKey: ['video-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['triple-rashi-hooks'] });
      queryClient.invalidateQueries({ queryKey: ['data-bank'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to queue render');
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleSocial = async (jobId: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ scheduledCount: number; skippedReasons: string[] }>('/social/queue', {
        method: 'POST',
        body: JSON.stringify({ jobId }),
      });
      setStatusMsg(
        res.scheduledCount > 0
          ? `Scheduled ${res.scheduledCount} staggered social upload(s) for ${jobId}.`
          : `No channels queued: ${res.skippedReasons.join(' | ')}`
      );
      queryClient.invalidateQueries({ queryKey: ['social-queue'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to schedule upload');
    }
  };

  const handleCancel = async (jobId: string) => {
    await apiFetch(`/videos/jobs/${jobId}/cancel`, { method: 'POST' });
    queryClient.invalidateQueries({ queryKey: ['video-jobs'] });
  };

  const jobs = jobsData?.jobs || [];
  const spokenAssets = (voiceData?.audioAssets || []).filter((a) => a.asset_type === 'voice_audio');
  const activePreviewJob = jobs.find((j) => j.job_id === previewJobId) || jobs.find((j) => j.status === 'COMPLETED') || null;
  const validation = activePreviewJob?.validation_report ? JSON.parse(activePreviewJob.validation_report) : null;
  const allTemplates = designCatalog?.templates || TEMPLATE_LIST;
  const searchTerm = templateSearch.trim().toLowerCase();
  const filteredTemplates = allTemplates.filter((t) => {
    if (themeFilter === 'light' && !t.colors.isLightTheme) return false;
    if (themeFilter === 'dark' && t.colors.isLightTheme) return false;
    if (deityFilter !== 'all' && t.deityKey !== deityFilter) return false;
    if (
      searchTerm &&
      !t.name.toLowerCase().includes(searchTerm) &&
      !t.deityName.toLowerCase().includes(searchTerm) &&
      !t.code.includes(searchTerm) &&
      !t.tagline.toLowerCase().includes(searchTerm)
    ) {
      return false;
    }
    return true;
  });
  const selectedTemplate = resolveVideoTemplate(templateId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1C1915]">Video Production Studio</h1>
        <p className="text-xs text-[#6E6557] mt-1">
          Programmatic SVG/Sharp slide composition + FFmpeg H.264/AAC MP4 encoding + mov_text subtitles + full decode & black-frame verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleRender} className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#1C1915]">Render Configuration</h2>

          {statusMsg && <div className="p-3 rounded-lg bg-[#EBF5F0] border border-[#C6A45B]/35 text-xs text-[#1C1915]">{statusMsg}</div>}
          {errorMsg && <div className="p-3 rounded-lg bg-red-50 border border-red-500/35 text-xs text-red-800">{errorMsg}</div>}

          <div>
            <label className="block text-xs text-[#4A4236] mb-1.5">Content Type</label>
            <select
              value={contentType}
              onChange={(e) => {
                const v = e.target.value as 'rashifal' | 'panchang' | 'numerology';
                setContentType(v);
                if (v === 'numerology') setSignOrNumber('mulank-1');
                else if (v === 'rashifal') setSignOrNumber('mesh');
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
            >
              <option value="rashifal">Daily Rashifal</option>
              <option value="panchang">Daily Panchang</option>
              <option value="numerology">Daily Numerology</option>
            </select>
          </div>

          {contentType === 'rashifal' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#4A4236] mb-1.5">Rashifal Video Mode</label>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#F4EFE4] p-1 border border-[#C6A45B]/35">
                  <button
                    type="button"
                    onClick={() => setRashiMode('single')}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors ${
                      rashiMode === 'single'
                        ? 'bg-[#C6A45B] text-[#1C1915]'
                        : 'text-[#4A4236] hover:text-[#1C1915]'
                    }`}
                  >
                    Single Rashi
                  </button>
                  <button
                    type="button"
                    onClick={() => setRashiMode('triple')}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors ${
                      rashiMode === 'triple'
                        ? 'bg-[#C6A45B] text-[#1C1915]'
                        : 'text-[#4A4236] hover:text-[#1C1915]'
                    }`}
                  >
                    3 Rashis in 1 Video
                  </button>
                </div>
              </div>

              {rashiMode === 'single' ? (
                <div>
                  <label className="block text-xs text-[#4A4236] mb-1.5">Zodiac Sign</label>
                  <select
                    value={signOrNumber}
                    onChange={(e) => setSignOrNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915] capitalize"
                  >
                    {SIGNS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 space-y-3 text-xs">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#4A4236] mb-1.5">
                      <span>Quick 3-Rashi Presets</span>
                      <span className="font-mono text-[#9A7225]">{tripleSigns.length}/3 signs</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {THREE_RASHI_PRESETS.map((preset) => {
                        const isMatch =
                          tripleSigns.length === 3 &&
                          preset.signs.every((s, idx) => tripleSigns[idx] === s);
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setTripleSigns([...preset.signs])}
                            className={`px-2 py-1.5 rounded text-left text-[11px] font-medium border transition-colors ${
                              isMatch
                                ? 'bg-[#EFE9DC] border-[#D99B32] text-[#1C1915]'
                                : 'bg-white border-[#C6A45B]/35 text-[#4A4236] hover:border-[#C6A45B]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-[#4A4236] mb-1.5">Or Pick Any 3 Zodiac Signs</div>
                    <div className="grid grid-cols-4 gap-1">
                      {SIGNS.map((slug) => {
                        const idx = tripleSigns.indexOf(slug);
                        const selected = idx >= 0;
                        return (
                          <button
                            key={slug}
                            type="button"
                            onClick={() => handleToggleTripleSign(slug)}
                            className={`px-1.5 py-1 rounded text-[11px] font-medium border transition-colors flex items-center justify-between gap-1 ${
                              selected
                                ? 'bg-[#C6A45B] border-[#9A7225] text-[#1C1915]'
                                : 'bg-white border-[#C6A45B]/35 text-[#4A4236] hover:border-[#C6A45B]'
                            }`}
                          >
                            <span className="truncate">{SIGN_SHORT_NAMES[slug]}</span>
                            {selected && <span className="font-mono text-[10px]">{idx + 1}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Unique Anti-Duplicate Hook Preview + Swap */}
                  <div className="p-2.5 rounded-md bg-white border border-[#C6A45B]/45 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9A7225]">
                        <Sparkles className="h-3 w-3 shrink-0" />
                        <span>Hook ({language === 'hi' ? 'Hindi' : 'English'})</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {tripleHooksData && (
                          <span className="text-[10px] font-mono tabular-nums whitespace-nowrap text-[#6E6557]">
                            {tripleHooksData.freshCount}/{tripleHooksData.totalPool} fresh
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleSwapHook}
                          disabled={!tripleHooksData?.candidates?.length || tripleHooksData.candidates.length <= 1}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/45 text-[10px] font-medium whitespace-nowrap text-[#1C1915] disabled:opacity-50"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          <span>Swap Hook</span>
                        </button>
                      </div>
                    </div>
                    {tripleSigns.length !== 3 ? (
                      <p className="text-[11px] text-[#6E6557] leading-snug">
                        Select {3 - tripleSigns.length} more zodiac sign{3 - tripleSigns.length === 1 ? '' : 's'} to load a fresh hook.
                      </p>
                    ) : tripleHooksIsError ? (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-amber-900">
                        <span className="leading-snug">
                          {tripleHooksError instanceof Error ? tripleHooksError.message : 'Unable to load hook.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => refetchTripleHooks()}
                          className="shrink-0 px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-400/60 text-[10px] font-medium text-amber-900"
                        >
                          Retry
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#1C1915] leading-snug">
                        {activeHookCandidate?.renderedText ||
                          tripleHooksData?.hookText ||
                          livePreviewData?.hookInfo?.hookText ||
                          (tripleHooksLoading ? 'Selecting fresh non-duplicate hook...' : 'No hook available for this selection.')}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {contentType === 'numerology' && (
            <div>
              <label className="block text-xs text-[#4A4236] mb-1.5">Mulank (1–9)</label>
              <select
                value={signOrNumber}
                onChange={(e) => setSignOrNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <option key={n} value={`mulank-${n}`}>
                    Mulank {n}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#4A4236] mb-1.5">Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'vertical' | 'landscape' | 'square')}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                <option value="vertical">Vertical (9:16)</option>
                <option value="landscape">Landscape (16:9)</option>
                <option value="square">Square (1:1)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#4A4236] mb-1.5">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'hi' | 'en')}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                <option value="hi">Hindi (Devanagari)</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>

          {/* 16-Design Broadcast Theme & Deity Gallery Picker */}
          <div className="p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#9A7225]">
                <Palette className="h-3.5 w-3.5" />
                <span>Broadcast Designs & Deities ({allTemplates.length})</span>
              </div>
              <span className="text-[10px] font-mono tabular-nums text-[#6E6557]">
                #{selectedTemplate.code} · {selectedTemplate.colors.isLightTheme ? 'Light Gold' : 'Jewel Gold'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="Theme Polarity Filter">
              {[
                { key: 'all' as const, label: `All (${allTemplates.length})` },
                {
                  key: 'light' as const,
                  label: `Light (${allTemplates.filter((t) => t.colors.isLightTheme).length})`,
                },
                {
                  key: 'dark' as const,
                  label: `Gold/Dark (${allTemplates.filter((t) => !t.colors.isLightTheme).length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={themeFilter === tab.key}
                  onClick={() => setThemeFilter(tab.key)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                    themeFilter === tab.key
                      ? 'bg-[#C6A45B] text-[#1C1915] border-[#C6A45B]'
                      : 'bg-white text-[#4A4236] border-[#C6A45B]/45 hover:border-[#C6A45B]/45'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="search"
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
                placeholder="Search template or #..."
                aria-label="Search video templates"
                className="w-full px-2 py-1 rounded-md border border-[#C6A45B]/45 bg-white text-[11px] text-[#1C1915] placeholder:text-[#8C8170] focus:outline-none focus:border-[#D99B32]"
              />
              <select
                value={deityFilter}
                onChange={(e) => setDeityFilter(e.target.value)}
                aria-label="Filter templates by Lord"
                className="w-full px-2 py-1 rounded-md border border-[#C6A45B]/45 bg-white text-[11px] text-[#1C1915] focus:outline-none focus:border-[#D99B32]"
              >
                <option value="all">All Lords (6)</option>
                <option value="ganesh">Ganesh Ji</option>
                <option value="laxmi">Lakshmi Mata</option>
                <option value="hanuman">Hanuman Ji</option>
                <option value="vishnu">Vishnu Ji</option>
                <option value="brahma">Brahma Ji</option>
                <option value="shera_wali">Shera Wali Mata</option>
              </select>
            </div>

            <div
              data-testid="design-gallery-grid"
              className="max-h-[300px] overflow-y-auto space-y-1.5 pr-1"
            >
              {filteredTemplates.length === 0 && (
                <div className="py-4 text-center text-[11px] text-[#6E6557]">
                  No templates match your filter.
                </div>
              )}
              {filteredTemplates.map((tpl) => {
                const active = tpl.id === templateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    data-template-id={tpl.id}
                    onClick={() => handleSelectDesign(tpl)}
                    className={`w-full text-left px-2.5 py-2 rounded-md border transition-colors flex items-center justify-between gap-2.5 ${
                      active
                        ? 'bg-[#EFE9DC] border-[#D99B32] text-[#1C1915]'
                        : 'bg-white border-[#C6A45B]/35 text-[#4A4236] hover:border-[#C6A45B]/45'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[10px] tabular-nums text-[#6E6557] shrink-0">{tpl.code}</span>
                      <div className="flex items-center -space-x-1 shrink-0" aria-hidden="true">
                        <span
                          className="h-3.5 w-3.5 rounded-sm border border-[#1C1915]/20"
                          style={{ backgroundColor: tpl.colors.bgPrimary }}
                        />
                        <span
                          className="h-3.5 w-3.5 rounded-sm border border-[#1C1915]/20"
                          style={{ backgroundColor: tpl.colors.badgeBg }}
                        />
                        <span
                          className="h-3.5 w-3.5 rounded-sm border border-[#1C1915]/20"
                          style={{ backgroundColor: tpl.colors.accent }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium truncate">{tpl.name}</div>
                        <div className="text-[10px] text-[#6E6557] truncate">{tpl.deityName}</div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-mono uppercase tracking-wider border ${
                        tpl.colors.isLightTheme
                          ? 'bg-amber-50 text-amber-900 border-amber-600/30'
                          : 'bg-[#1C1915] text-[#E2BE70] border-[#1C1915]'
                      }`}
                    >
                      {tpl.colors.isLightTheme ? 'Light' : 'Gold'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-1 border-t border-[#C6A45B]/35">
              <label className="block text-[11px] text-[#4A4236] mb-1">Animation Style</label>
              <select
                value={animationPresetId}
                onChange={(e) => setAnimationPresetId(e.target.value as AnimationPresetId)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                {(designCatalog?.animations || ANIMATION_LIST).map((anim) => (
                  <option key={anim.id} value={anim.id}>
                    {anim.code} · {anim.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs text-[#4A4236] mb-1.5">Astrological Frame</label>
              <select
                value={frameStyle}
                onChange={(e) => setFrameStyle(e.target.value as FrameStyleId)}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                {(templatesData?.frameStyles || [
                  { id: 'temple_toran', name: 'Temple Toran Gold' },
                  { id: 'nakshatra_chakra', name: 'Nakshatra Chakra Dial' },
                  { id: 'sacred_yantra', name: 'Sacred Sri Yantra' },
                  { id: 'surya_chandra', name: 'Surya-Chandra Eclipse' },
                  { id: 'navagraha_stars', name: 'Navagraha Constellation' },
                  { id: 'editorial_luxe', name: 'Royal Editorial Minimal' },
                ]).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#4A4236] mb-1.5">Voiceover Narration Engine</label>
            <select
              value={voiceAssetId ? 'manual_upload' : voiceProvider}
              onChange={(e) => {
                setVoiceAssetId('');
                setVoiceProvider(e.target.value);
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
            >
              <option value="edge_neural_swara">Swara Neural (Natural Female Hindi/English + BGM)</option>
              <option value="edge_neural_madhur">Madhur Neural (Deep Male Hindi/English + BGM)</option>
              <option value="google_tts">Google Speech TTS (+ Ducked BGM)</option>
              <option value="synthetic_tanpura_bed">432Hz Tanpura Ambient Only (No Narration)</option>
            </select>
            {isTtsLocalOnly && isCloudVoiceSelected && (
              <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-300/70 rounded-md px-2.5 py-1.5">
                Server environment has <span className="font-mono font-semibold">TTS_MODE=local_only</span>, which blocks
                cloud voices. Set <span className="font-mono">TTS_MODE=hybrid</span> in environment settings (and restart)
                for Neural/Google TTS, or select <span className="font-semibold">432Hz Tanpura Ambient Only</span> / an
                uploaded voiceover below.
              </p>
            )}
          </div>

          <div className="p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 space-y-3 text-xs">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[#4A4236]">Speech Narration Speed</span>
                <span className="font-mono tabular-nums text-[#9A7225] font-semibold">{voiceSpeed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={voiceSpeed}
                onChange={(e) => setVoiceSpeed(Number(e.target.value))}
                className="w-full accent-[#D99B32]"
                aria-label="Speech Narration Speed"
              />
              <div className="flex items-center justify-between gap-1.5 text-[11px]">
                {[
                  { label: '1.00x Calm', val: 1.0 },
                  { label: '1.15x Crisp', val: 1.15 },
                  { label: '1.30x Default', val: 1.3 },
                ].map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => setVoiceSpeed(p.val)}
                    className={`flex-1 py-1 rounded border transition-colors ${
                      Math.abs(voiceSpeed - p.val) < 0.01
                        ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                        : 'bg-white border-[#C6A45B]/35 text-[#6E6557]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-[#C6A45B]/25 space-y-2">
              <div>
                <label className="block text-[#4A4236] mb-1">Human-Like Voice Tone</label>
                <select
                  value={voiceTone}
                  onChange={(e) => setVoiceTone(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                >
                  {(
                    voiceData?.tonePresets || [
                      { id: 'warm_host', label: 'Warm Host (Human-Like)' },
                      { id: 'calm_spiritual', label: 'Calm Spiritual' },
                      { id: 'natural', label: 'Natural Neutral' },
                      { id: 'energetic_hook', label: 'Engaging Reel Host' },
                      { id: 'authoritative', label: 'Deep Broadcast Anchor' },
                    ]
                  ).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#4A4236]">Pitch Trim</span>
                <span className="font-mono tabular-nums text-[#9A7225] font-semibold">
                  {voicePitch >= 0 ? `+${voicePitch}` : voicePitch} Hz
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={1}
                value={voicePitch}
                onChange={(e) => setVoicePitch(Number(e.target.value))}
                className="w-full accent-[#D99B32]"
                aria-label="Voice Pitch Trim"
              />
              <div className="flex items-center justify-between gap-1.5 text-[11px]">
                {[
                  { label: '0Hz Neutral', val: 0 },
                  { label: '+4Hz Warm', val: 4 },
                  { label: '+7Hz Default', val: 7 },
                ].map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => setVoicePitch(p.val)}
                    className={`flex-1 py-1 rounded border transition-colors ${
                      voicePitch === p.val
                        ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                        : 'bg-white border-[#C6A45B]/35 text-[#6E6557]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {spokenAssets.length > 0 && (
            <div>
              <label className="block text-xs text-[#4A4236] mb-1.5">Or Override with Uploaded Studio Audio</label>
              <select
                value={voiceAssetId}
                onChange={(e) => setVoiceAssetId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                <option value="">Use Selected Automated Neural TTS</option>
                {spokenAssets.map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {a.title} (mixed with ducked BGM)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs text-[#4A4236] mb-1.5">
                {activeRashiMode === 'triple' ? 'Fallback Slide Sec (Silent)' : 'Min Slide Sec'}
              </label>
              <input
                type="number"
                min={2}
                max={12}
                value={slideDurationSec}
                onChange={(e) => setSlideDurationSec(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs font-mono text-[#1C1915]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#1C1915] pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAudio}
                onChange={(e) => setIncludeAudio(e.target.checked)}
                className="accent-[#D99B32]"
              />
              <span>Include Audio</span>
            </label>
          </div>
          {activeRashiMode === 'triple' && (
            <div className="px-3 py-2 rounded-lg bg-[#EBF5F0] border border-[#C6A45B]/35 text-[11px] text-[#1C1915]">
              Slide changes automatically when each Rashi speech narration finishes — never fixed to a fixed seconds timer.
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] font-semibold text-xs transition-colors"
          >
            <Film className="h-4 w-4" />
            <span>{submitting ? 'Queueing Render...' : 'Render Validated MP4'}</span>
          </button>
        </form>

        {/* Live Design Preview & Rendered MP4 Player */}
        <div className="lg:col-span-2 bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#1C1915]">
                {previewMode === 'design'
                  ? `Live Preview: #${selectedTemplate.code} ${selectedTemplate.name}`
                  : activePreviewJob
                    ? `Rendered MP4: ${activePreviewJob.job_id}`
                    : 'Video Preview Player'}
              </h2>
              <span className="text-[11px] text-[#9A7225]">· {selectedTemplate.deityName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-[#C6A45B]/35 bg-[#F4EFE4] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode('design')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    previewMode === 'design'
                      ? 'bg-[#C6A45B] text-[#1C1915]'
                      : 'text-[#4A4236] hover:text-[#1C1915]'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>Live Design</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('mp4')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    previewMode === 'mp4'
                      ? 'bg-[#C6A45B] text-[#1C1915]'
                      : 'text-[#4A4236] hover:text-[#1C1915]'
                  }`}
                >
                  <Film className="h-3 w-3" />
                  <span>Rendered MP4</span>
                </button>
              </div>

              {previewMode === 'mp4' && activePreviewJob?.status === 'COMPLETED' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleScheduleSocial(activePreviewJob.job_id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D99B32] text-[#1C1915] font-semibold text-xs"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Schedule to Social</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        setErrorMsg(null);
                        setStatusMsg('Downloading MP4...');
                        await downloadAuthenticatedFile(
                          `/videos/${encodeURIComponent(activePreviewJob.job_id)}/download?download=1`,
                          `${activePreviewJob.job_id}.mp4`
                        );
                        setStatusMsg(`Downloaded ${activePreviewJob.job_id}.mp4`);
                      } catch (err) {
                        setErrorMsg(err instanceof Error ? err.message : 'Download failed');
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#9A7225]" />
                    <span>Download MP4</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {previewMode === 'design' ? (
            <div className="space-y-3">
              {livePreviewData?.slides?.length ? (
                <LiveVideoPreview
                  templateId={templateId}
                  animationPresetId={animationPresetId}
                  format={format}
                  slides={livePreviewData.slides}
                  layoutValidations={livePreviewData.layoutValidations}
                  presenterEnabled={designCatalog?.preferences?.presenterEnabled ?? true}
                  presenterImageUrl={
                    (designCatalog?.preferences?.presenterEnabled ?? true)
                      ? buildMediaUrl(`/video-design/presenter/file?cutout=1&templateId=${encodeURIComponent(templateId)}`)
                      : null
                  }
                />
              ) : (
                <div className="h-72 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 flex items-center justify-center text-xs text-[#6E6557]">
                  Loading live template composition...
                </div>
              )}
            </div>
          ) : activePreviewJob?.status === 'COMPLETED' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <AuthenticatedVideoPlayer
                key={activePreviewJob.job_id}
                playbackUrlEndpoint={`/videos/${encodeURIComponent(activePreviewJob.job_id)}/playback-url`}
                fallbackDownloadEndpoint={`/videos/${encodeURIComponent(activePreviewJob.job_id)}/download`}
                className="w-full max-h-[400px] rounded-lg bg-black border border-[#C6A45B]/35"
              />
              {validation && (
                <div className="p-4 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 space-y-2 text-xs">
                  <div className="font-semibold text-[#9A7225]">FFprobe & Decode Validation Report</div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Resolution</span>
                    <span className="font-mono tabular-nums">{validation.width}×{validation.height}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Codec / FPS</span>
                    <span className="font-mono tabular-nums">{validation.codec} · {validation.fps} fps</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Duration</span>
                    <span className="font-mono tabular-nums">{validation.durationSec}s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">File Size</span>
                    <span className="font-mono tabular-nums">{(validation.fileSizeBytes / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Audio Stream</span>
                    <span className="text-[#1C1915]">{validation.hasAudioStream ? `${validation.audioCodec || 'AAC'} Verified` : 'Video Only'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Subtitles (mov_text)</span>
                    <span className="text-[#1C1915]">{validation.hasSubtitleStream ? 'Muxed' : 'None'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Design Template & Motion</span>
                    <span className="text-[#1C1915]">
                      {validation.templateName || activePreviewJob.theme} · {validation.animationPresetName || 'Cinematic'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Speech Speed / Pitch</span>
                    <span className="font-mono tabular-nums text-[#1C1915]">
                      {(validation.voiceSpeed ?? 1.0).toFixed(2)}× ·{' '}
                      {(validation.voicePitch ?? 0) >= 0
                        ? `+${validation.voicePitch ?? 0}`
                        : validation.voicePitch}{' '}
                      Hz{validation.voiceTone ? ` · ${validation.voiceTone}` : ''}
                    </span>
                  </div>
                  {validation.ttsFallbackUsed && (
                    <div className="col-span-2 px-2 py-1.5 rounded bg-amber-50 border border-amber-300/70 text-[11px] text-amber-900">
                      Neural voice fell back to Google TTS for one or more slides
                      {validation.ttsFallbackReason ? ` (${validation.ttsFallbackReason})` : ''}.
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Full Decode Check</span>
                    <span className={validation.decodeVerified ? 'text-emerald-700' : 'text-red-700'}>
                      {validation.decodeVerified ? 'Zero Errors' : 'Failed'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E6557]">Black Frames</span>
                    <span className={!validation.blackFramesDetected ? 'text-emerald-700' : 'text-red-700'}>
                      {validation.blackFramesDetected ? 'Detected' : 'None'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="h-64 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 flex items-center justify-center text-xs text-[#6E6557]">
              {activePreviewJob
                ? `Job ${activePreviewJob.job_id}: ${activePreviewJob.status} (${activePreviewJob.progress}%)`
                : 'Queue a render on the left to generate and preview a real MP4 video.'}
            </div>
          )}
        </div>
      </div>

      {/* Render Queue Table */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#C6A45B]/35">
          <h2 className="text-sm font-semibold text-[#1C1915]">Render Queue & History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#C6A45B]/35 text-[#6E6557]">
                <th className="py-3 px-4 font-medium">Job ID</th>
                <th className="py-3 px-4 font-medium">Format · Theme</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Progress</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C6A45B]/20">
              {jobs.map((job) => (
                <tr key={job.job_id} className="hover:bg-[#F3EDE0]">
                  <td className="py-2.5 px-4 font-mono text-[#1C1915]">{job.job_id}</td>
                  <td className="py-2.5 px-4 text-[#4A4236]">
                    {job.format} · {job.theme}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className={job.status === 'FAILED' ? 'text-red-700' : 'text-[#9A7225]'}>{job.status}</span>
                    {job.error_message && <div className="text-[11px] text-red-700 mt-0.5">{job.error_message}</div>}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{job.progress}%</td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      {job.status === 'COMPLETED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewJobId(job.job_id);
                              setPreviewMode('mp4');
                            }}
                            className="inline-flex items-center gap-1 text-[#9A7225] hover:underline"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScheduleSocial(job.job_id)}
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            <span>Social</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                setErrorMsg(null);
                                await downloadAuthenticatedFile(
                                  `/videos/${encodeURIComponent(job.job_id)}/download?download=1`,
                                  `${job.job_id}.mp4`
                                );
                              } catch (err) {
                                setErrorMsg(err instanceof Error ? err.message : 'Download failed');
                              }
                            }}
                            className="text-[#1C1915] hover:underline"
                          >
                            MP4
                          </button>
                        </>
                      )}
                      {(job.status === 'QUEUED' || job.status === 'RUNNING') && (
                        <button
                          type="button"
                          onClick={() => handleCancel(job.job_id)}
                          className="inline-flex items-center gap-1 text-red-700 hover:underline"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Cancel</span>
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
  );
};
