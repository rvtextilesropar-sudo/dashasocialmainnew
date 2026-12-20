import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Film, Play, RefreshCw, Share2 } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch, downloadAuthenticatedFile } from '../services/api';
import {
  AnimationPresetId,
  DEFAULT_ANIMATION_PRESET_ID,
  DEFAULT_VIDEO_TEMPLATE_ID,
  resolveAnimationPreset,
  resolveDefaultTemplateForFormat,
  resolveVideoTemplate,
  VideoTemplateId,
} from '../shared/videoDesignSystem';
import {
  DailyPanchang,
  FrameStyleId,
  FrameStyleMeta,
  GeoLocation,
  RenderJobRow,
  VideoDesignCatalogResponse,
} from '../types/studio';

interface OverviewPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

interface OverviewPayload {
  date: string;
  location: GeoLocation;
  panchang: DailyPanchang;
  contentStats: Array<{ content_type: string; approval_status: string; count: number }>;
  jobStats: Array<{ status: string; count: number }>;
  recentJobs: RenderJobRow[];
  uniquenessSummary: {
    totalPhrases: number;
    availablePhrases: number;
    inCooldownCount: number;
    exactDuplicateContentHashes: number;
  };
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ selectedDate, selectedLocationId }) => {
  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [batchLaunching, setBatchLaunching] = useState(false);
  const [batchLanguage, setBatchLanguage] = useState<'hi' | 'en'>('hi');
  const [batchVoice, setBatchVoice] = useState<'edge_neural_swara' | 'edge_neural_madhur' | 'google_tts'>('edge_neural_swara');
  const [batchFormat, setBatchFormat] = useState<'vertical' | 'landscape' | 'square'>('vertical');
  const [batchTemplateId, setBatchTemplateId] = useState<VideoTemplateId>(DEFAULT_VIDEO_TEMPLATE_ID);
  const [batchAnimId, setBatchAnimId] = useState<AnimationPresetId>(DEFAULT_ANIMATION_PRESET_ID);
  const [designHydrated, setDesignHydrated] = useState(false);
  const [batchFrameStyle, setBatchFrameStyle] = useState<FrameStyleId>('nakshatra_chakra');
  const [batchVoiceSpeed, setBatchVoiceSpeed] = useState<number>(1.0);
  const [batchSignMode, setBatchSignMode] = useState<'top3' | 'all12' | 'triple4' | 'none'>('top3');
  const [autoQueueSocial, setAutoQueueSocial] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: templatesData } = useQuery({
    queryKey: ['video-templates'],
    queryFn: () => apiFetch<{ frameStyles: FrameStyleMeta[] }>('/videos/templates'),
  });

  const { data: designCatalog } = useQuery({
    queryKey: ['video-design-catalog'],
    queryFn: () => apiFetch<VideoDesignCatalogResponse>('/video-design/catalog'),
  });

  useEffect(() => {
    if (designCatalog?.preferences && !designHydrated) {
      const tpl = resolveVideoTemplate(resolveDefaultTemplateForFormat(designCatalog.preferences, batchFormat));
      setBatchTemplateId(tpl.id);
      setBatchAnimId(designCatalog.preferences.currentAnimationId);
      setBatchFrameStyle(tpl.defaultFrameStyle);
      setDesignHydrated(true);
    }
  }, [designCatalog, designHydrated, batchFormat]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['overview', selectedDate, selectedLocationId],
    queryFn: () =>
      apiFetch<OverviewPayload>(
        `/dashboard/overview?date=${encodeURIComponent(selectedDate)}&locationId=${encodeURIComponent(selectedLocationId)}`
      ),
    refetchInterval: (query) => {
      const jobs = query.state.data?.recentJobs || [];
      return jobs.some((j) => j.status === 'QUEUED' || j.status === 'RUNNING') ? 2500 : false;
    },
  });

  const handleGenerateAll = async () => {
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ generatedCount: number; warnings: string[] }>('/content/generate', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate, locationId: selectedLocationId }),
      });
      setFeedback(
        `Generated ${res.generatedCount} deterministic items (Panchang, 12 Rashifal, Mulank 1–9, Captions, Articles) in Hindi & English.${
          res.warnings.length ? ` Warnings: ${res.warnings.length}` : ''
        }`
      );
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['content'] });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportZip = async () => {
    setExporting(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ fileName: string; includedFiles: string[] }>('/exports/daily', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate, locationId: selectedLocationId }),
      });
      setFeedback(`Packaged ${res.includedFiles.length} validated files into ${res.fileName}. Starting download...`);
      await downloadAuthenticatedFile(`/exports/${encodeURIComponent(res.fileName)}/download`, res.fileName);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setExporting(false);
    }
  };

  const handleAutoVideoBatch = async () => {
    setBatchLaunching(true);
    setFeedback(null);
    try {
      const tpl = resolveVideoTemplate(batchTemplateId);
      const anim = resolveAnimationPreset(batchAnimId);
      const res = await apiFetch<{ batchId: string; jobIds: string[] }>('/videos/auto-batch', {
        method: 'POST',
        body: JSON.stringify({
          date: selectedDate,
          locationId: selectedLocationId,
          language: batchLanguage,
          format: batchFormat,
          templateId: batchTemplateId,
          animationPresetId: batchAnimId,
          themeName: tpl.name,
          frameStyle: batchFrameStyle,
          voiceProvider: batchVoice,
          voiceSpeed: batchVoiceSpeed,
          includePanchang: true,
          signMode: batchSignMode,
          autoQueueSocial,
        }),
      });
      setFeedback(
        `Queued ${res.jobIds.length} automated videos (${tpl.name} · ${anim.name}) with Neural TTS narration at ${batchVoiceSpeed.toFixed(2)}x${autoQueueSocial ? ' and staggered social auto-scheduling' : ''}.`
      );
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['video-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['data-bank'] });
      queryClient.invalidateQueries({ queryKey: ['social-queue'] });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to start automated daily video batch.');
    } finally {
      setBatchLaunching(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl bg-white border border-[#C6A45B]/35 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-[#C6A45B]/35 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-red-50 border border-red-500/30 text-sm text-red-800">
        {error instanceof Error ? error.message : 'Unable to load dashboard overview.'}
      </div>
    );
  }

  const { panchang, location, contentStats, recentJobs, uniquenessSummary } = data;
  const totalContent = contentStats.reduce((sum, s) => sum + s.count, 0);
  const completedVideos = data.jobStats.find((j) => j.status === 'COMPLETED')?.count || 0;

  const chartData = [
    { name: 'Panchang', count: contentStats.filter((c) => c.content_type === 'panchang').reduce((a, b) => a + b.count, 0) },
    { name: 'Rashifal', count: contentStats.filter((c) => c.content_type === 'rashifal').reduce((a, b) => a + b.count, 0) },
    { name: 'Numerology', count: contentStats.filter((c) => c.content_type === 'numerology').reduce((a, b) => a + b.count, 0) },
    { name: 'Articles', count: contentStats.filter((c) => c.content_type === 'article').reduce((a, b) => a + b.count, 0) },
  ];

  return (
    <div className="space-y-6">
      {/* Studio Action Header */}
      <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="text-xs text-[#9A7225]">
            {panchang.date} · {location.name}, {location.state} ({location.timezone})
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1915] mt-1">
            Daily Production Overview
          </h1>
          <div className="text-xs text-[#6E6557] mt-1 font-mono tabular-nums">
            {panchang.calculationBackend} · Lahiri Ayanamsa {panchang.ayanamsa.toFixed(4)}° · {panchang.nodeMode} node
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleExportZip}
            disabled={exporting || totalContent === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/35 text-xs font-medium text-[#1C1915] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#9A7225]" />
            <span>{exporting ? 'Packaging ZIP...' : 'Export Daily ZIP'}</span>
          </button>

          <button
            type="button"
            onClick={handleGenerateAll}
            disabled={generating}
            className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {generating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{generating ? 'Generating Suite...' : 'Generate All Daily Content'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-[#EBF5F0] border border-[#C6A45B]/35 text-xs text-[#1C1915]">
          {feedback}
        </div>
      )}

      {/* 1-Click Daily Panchang & Rashifal Video Auto-Pipeline */}
      <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#1C1915]">
              1-Click Daily Panchang & Rashifal Video Factory
            </h2>
            <p className="text-xs text-[#6E6557] mt-0.5">
              Automatically creates Panchang + Rashifal videos with Neural Hindi/English voiceover, 432Hz Tanpura music, motion transitions, burned captions, and schedules staggered uploads to YouTube, Instagram, Facebook & X.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/social"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/45 text-xs text-[#1C1915] whitespace-nowrap"
            >
              <Share2 className="h-3.5 w-3.5 text-[#9A7225]" />
              <span>Social Keys & Queue</span>
            </Link>
            <button
              type="button"
              disabled={batchLaunching}
              onClick={handleAutoVideoBatch}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold whitespace-nowrap disabled:opacity-55"
            >
              {batchLaunching ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
              <span>{batchLaunching ? 'Queueing Batch...' : 'Auto-Create Daily Videos'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 text-xs items-end">
          <div>
            <label className="block text-[#6E6557] mb-1">Language</label>
            <select
              value={batchLanguage}
              onChange={(e) => setBatchLanguage(e.target.value as 'hi' | 'en')}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
            >
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="en">English</option>
            </select>
          </div>
          <div>
            <label className="block text-[#6E6557] mb-1">Neural Voice</label>
            <select
              value={batchVoice}
              onChange={(e) =>
                setBatchVoice(e.target.value as 'edge_neural_swara' | 'edge_neural_madhur' | 'google_tts')
              }
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
            >
              <option value="edge_neural_swara">Swara Neural (Female)</option>
              <option value="edge_neural_madhur">Madhur Neural (Male)</option>
              <option value="google_tts">Google Speech TTS</option>
            </select>
          </div>
          <div>
            <div className="flex justify-between text-[#6E6557] mb-1">
              <span>Speed</span>
              <span className="font-mono tabular-nums text-[#9A7225]">{batchVoiceSpeed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={batchVoiceSpeed}
              onChange={(e) => setBatchVoiceSpeed(Number(e.target.value))}
              className="w-full mb-2 accent-[#D99B32]"
              aria-label="Daily Batch Speech Speed"
            />
          </div>
          <div>
            <label className="block text-[#6E6557] mb-1">Video Format</label>
            <select
              value={batchFormat}
              onChange={(e) => setBatchFormat(e.target.value as 'vertical' | 'landscape' | 'square')}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
            >
              <option value="vertical">Reels / Shorts (9:16)</option>
              <option value="landscape">YouTube (16:9)</option>
              <option value="square">Feed Square (1:1)</option>
            </select>
          </div>
          <div>
            <label className="block text-[#6E6557] mb-1">Frame Design</label>
            <select
              value={batchFrameStyle}
              onChange={(e) => setBatchFrameStyle(e.target.value as FrameStyleId)}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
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
          <div>
            <label className="block text-[#6E6557] mb-1">Daily Batch Scope</label>
            <select
              value={batchSignMode}
              onChange={(e) => setBatchSignMode(e.target.value as 'top3' | 'all12' | 'triple4' | 'none')}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
            >
              <option value="triple4">All 12 in 4 Videos (3 Rashis each + Panchang)</option>
              <option value="top3">Panchang + Top 3 Rashis (4 Videos)</option>
              <option value="all12">Panchang + All 12 Rashis (13 Videos)</option>
              <option value="none">Daily Panchang Only (1 Video)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 cursor-pointer text-[#1C1915]">
            <input
              type="checkbox"
              checked={autoQueueSocial}
              onChange={(e) => setAutoQueueSocial(e.target.checked)}
              className="accent-[#D99B32]"
            />
            <span>Auto-Schedule Social</span>
          </label>
        </div>
      </div>

      {/* 4-Column Key Panchang & Production Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5">
          <div className="text-xs text-[#6E6557]">Sunrise / Sunset ({location.name})</div>
          <div className="mt-2 text-xl font-semibold text-[#1C1915] font-mono tabular-nums">
            {panchang.sunriseLocal.slice(0, 5)} / {panchang.sunsetLocal.slice(0, 5)}
          </div>
          <div className="mt-1.5 text-xs text-[#4A4236]">
            {panchang.vara.name} · {panchang.vara.hindi}
          </div>
        </div>

        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5">
          <div className="text-xs text-[#6E6557]">Tithi & Nakshatra</div>
          <div className="mt-2 text-lg font-semibold text-[#1C1915]">
            {panchang.tithi.paksha} {panchang.tithi.name}
          </div>
          <div className="mt-1.5 text-xs text-[#4A4236]">
            {panchang.nakshatra.name} (Pada {panchang.nakshatra.pada}) · {panchang.chandraRashi.sanskrit} Moon
          </div>
        </div>

        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5">
          <div className="text-xs text-[#6E6557]">Content & Uniqueness</div>
          <div className="mt-2 text-xl font-semibold text-[#1C1915] font-mono tabular-nums">
            {totalContent} Generated Items
          </div>
          <div className="mt-1.5 text-xs text-[#4A4236] tabular-nums">
            {uniquenessSummary.availablePhrases}/{uniquenessSummary.totalPhrases} fresh phrases ·{' '}
            {uniquenessSummary.exactDuplicateContentHashes} exact duplicates
          </div>
        </div>

        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5">
          <div className="text-xs text-[#6E6557]">Video Pipeline</div>
          <div className="mt-2 text-xl font-semibold text-[#1C1915] font-mono tabular-nums">
            {completedVideos} Validated MP4s
          </div>
          <div className="mt-1.5 text-xs text-[#4A4236] tabular-nums">
            Rahu Kaal {panchang.rahuKaal.startLocal.slice(0, 5)}–{panchang.rahuKaal.endLocal.slice(0, 5)}
          </div>
        </div>
      </div>

      {/* Planetary Positions + Content Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#C6A45B]/35 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1C1915]">Sidereal Planetary Positions (Sunrise Reference)</h2>
            <span className="text-xs text-[#6E6557] font-mono tabular-nums">
              {panchang.referenceTimestampUtc.slice(0, 19).replace('T', ' ')} UTC
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#C6A45B]/35 text-[#6E6557]">
                  <th className="py-3 px-4 font-medium">Graha</th>
                  <th className="py-3 px-4 font-medium">Rashi</th>
                  <th className="py-3 px-4 font-medium text-right">Degree</th>
                  <th className="py-3 px-4 font-medium">Nakshatra</th>
                  <th className="py-3 px-4 font-medium text-right">Speed (°/d)</th>
                  <th className="py-3 px-4 font-medium">Motion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C6A45B]/20">
                {panchang.planets.map((p) => (
                  <tr key={p.planet} className="hover:bg-[#F3EDE0]">
                    <td className="py-2.5 px-4 font-medium text-[#1C1915]">
                      {p.planet} · <span className="font-devanagari text-[#4A4236]">{p.hindiName}</span>
                    </td>
                    <td className="py-2.5 px-4 text-[#4A4236]">
                      {p.rashiEnglish} ({p.rashiHindi})
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1C1915]">
                      {p.degreeFormatted}
                    </td>
                    <td className="py-2.5 px-4 text-[#4A4236]">
                      {p.nakshatraName} P{p.nakshatraPada}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4A4236]">
                      {p.speedDegPerDay.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-4 text-[#9A7225]">
                      {p.isRetrograde ? 'Retrograde (V)' : 'Direct'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#1C1915]">Generated Items by Category</h2>
            <p className="text-xs text-[#6E6557] mt-0.5">For {selectedDate} · {location.name}</p>
          </div>
          <div className="h-56 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" stroke="#6E6557" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#6E6557" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#C6A45B',
                    fontSize: '12px',
                    color: '#1C1915',
                    borderRadius: '8px',
                  }}
                />
                <Bar dataKey="count" fill="#C6A45B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-[#C6A45B]/35 text-xs text-[#6E6557]">
            {totalContent === 0
              ? 'No content generated for this date yet. Click Generate All Daily Content.'
              : `${totalContent} deterministic bilingual records stored in database.`}
          </div>
        </div>
      </div>

      {/* Recent Render Jobs */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#C6A45B]/35">
          <h2 className="text-sm font-semibold text-[#1C1915]">Recent Render Jobs</h2>
        </div>
        {recentJobs.length === 0 ? (
          <div className="p-6 text-xs text-[#6E6557]">
            No render jobs queued yet. Open Video Studio to compose and render an H.264/AAC MP4.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#C6A45B]/35 text-[#6E6557]">
                  <th className="py-3 px-4 font-medium">Job ID</th>
                  <th className="py-3 px-4 font-medium">Format · Theme</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Progress</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C6A45B]/20">
                {recentJobs.map((job) => (
                  <tr key={job.job_id} className="hover:bg-[#F3EDE0]">
                    <td className="py-2.5 px-4 font-mono text-[#1C1915]">{job.job_id}</td>
                    <td className="py-2.5 px-4 text-[#4A4236]">
                      {job.format} · {job.theme}
                    </td>
                    <td className="py-2.5 px-4 text-[#9A7225]">{job.status}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1C1915]">{job.progress}%</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-[#6E6557]">{job.created_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
