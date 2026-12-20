import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  Database,
  Film,
  FlaskConical,
  Mic,
  Music,
  Play,
  Share2,
  ShieldCheck,
  Sun,
  XCircle,
} from 'lucide-react';
import { apiFetch, buildMediaUrl } from '../services/api';
import { FrameStyleId, FrameStyleMeta } from '../types/studio';

type DiagnosticKey =
  | 'astronomy'
  | 'uniqueness'
  | 'speech_tts'
  | 'bgm_audio'
  | 'video_pipeline'
  | 'database_vault'
  | 'social_channels';

interface DiagnosticCheckResult {
  key: DiagnosticKey;
  title: string;
  ok: boolean;
  durationMs: number;
  summary: string;
  details: Record<string, unknown>;
  mediaAssetId?: number;
  videoJobId?: string;
}

interface DiagnosticSuiteResponse {
  overallOk: boolean;
  ranAtUtc: string;
  results: DiagnosticCheckResult[];
}

interface BrandLogoAsset {
  id: number;
  title: string;
}

interface BrandConfig {
  logoAssetId: number | null;
  watermarkEnabled: boolean;
  watermarkPosition: 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right' | 'center_subtle';
  watermarkOpacity: number;
  watermarkScale: 'small' | 'medium' | 'large';
}

const THEMES = [
  'Royal Saffron',
  'Midnight Gold',
  'Cosmic Indigo',
  'Emerald Vedic',
  'Crimson Sunrise',
  'Deep Copper',
];

const TEST_CATALOG: Array<{
  key: DiagnosticKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'speech_tts',
    label: 'Speech TTS',
    description: 'Synthesize real Hindi/English voiceover, validate WAV & EBU R128 loudness, and play inline.',
    icon: Mic,
  },
  {
    key: 'video_pipeline',
    label: 'Video Reel Pipeline',
    description: 'Render live H.264/AAC MP4 with golden frame, particles, logo watermark, ASS captions & blackdetect.',
    icon: Film,
  },
  {
    key: 'bgm_audio',
    label: '432Hz Audio Bed',
    description: 'Generate Tanpura harmonic audio track, normalize loudness, and validate PCM stream.',
    icon: Music,
  },
  {
    key: 'astronomy',
    label: 'Astronomy & Panchang',
    description: 'Verify Lahiri ayanamsa, 24 planetary horas, sunrise/sunset, Tithi, and Nakshatra math.',
    icon: Sun,
  },
  {
    key: 'uniqueness',
    label: 'Uniqueness Engine',
    description: 'Check active phrase inventory, cooldown tracking, and exact duplicate fingerprint guards.',
    icon: Activity,
  },
  {
    key: 'database_vault',
    label: 'Database & Vault',
    description: 'Verify SQLite WAL integrity, AES-256-GCM encryption round-trip, HMAC tokens, and storage dirs.',
    icon: Database,
  },
  {
    key: 'social_channels',
    label: 'Social & TTS Readiness',
    description: 'Inspect YouTube, Instagram, Facebook, and X account compliance, caps, and HTTPS readiness.',
    icon: Share2,
  },
];

export const TestLabPage: React.FC = () => {
  const [language, setLanguage] = useState<'hi' | 'en'>('hi');
  const [voiceProvider, setVoiceProvider] = useState('edge_neural_swara');
  const [voiceSpeed, setVoiceSpeed] = useState(1.0);
  const [videoFormat, setVideoFormat] = useState<'vertical' | 'landscape' | 'square'>('vertical');
  const [themeName, setThemeName] = useState('Royal Saffron');
  const [frameStyle, setFrameStyle] = useState<FrameStyleId>('temple_toran');
  const [sampleText, setSampleText] = useState(
    'नमस्कार, दशमार्ग एस्ट्रोलॉजी स्टूडियो सिस्टम टेस्ट में आपका स्वागत है। आज का पंचांग और राशिफल शुभ रहे।'
  );
  const [includeWatermark, setIncludeWatermark] = useState(true);
  const [verifyLiveSocial, setVerifyLiveSocial] = useState(false);

  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [suiteResponse, setSuiteResponse] = useState<DiagnosticSuiteResponse | null>(null);
  const [resultsMap, setResultsMap] = useState<Partial<Record<DiagnosticKey, DiagnosticCheckResult>>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: templatesData } = useQuery({
    queryKey: ['video-templates'],
    queryFn: () => apiFetch<{ frameStyles: FrameStyleMeta[] }>('/videos/templates'),
  });

  const { data: brandingData } = useQuery({
    queryKey: ['branding'],
    queryFn: () => apiFetch<{ config: BrandConfig; logos: BrandLogoAsset[] }>('/branding'),
  });

  const runTests = async (tests?: DiagnosticKey[], label = 'all') => {
    setRunningKey(label);
    setErrorMsg(null);
    try {
      const res = await apiFetch<DiagnosticSuiteResponse>('/diagnostics/run', {
        method: 'POST',
        body: JSON.stringify({
          tests,
          language,
          voiceProvider,
          voiceSpeed,
          sampleText: sampleText.trim() || undefined,
          videoFormat,
          themeName,
          frameStyle,
          watermarkEnabled: includeWatermark,
          verifyLiveSocial,
        }),
      });
      setSuiteResponse(res);
      setResultsMap((prev) => {
        const next = { ...prev };
        for (const r of res.results) {
          next[r.key] = r;
        }
        return next;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Diagnostic execution failed.');
    } finally {
      setRunningKey(null);
    }
  };

  const orderedResults = TEST_CATALOG.map((item) => resultsMap[item.key]).filter(
    (r): r is DiagnosticCheckResult => Boolean(r)
  );
  const passedCount = orderedResults.filter((r) => r.ok).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915]">All-in-One System Test Lab</h1>
          <p className="text-xs text-[#6E6557] mt-1">
            Execute live end-to-end tests across Hindi/English speech synthesis, FFmpeg golden-frame video rendering, 432Hz audio mastering, astronomy, database vault, and social channels.
          </p>
        </div>

        <button
          type="button"
          disabled={runningKey !== null}
          onClick={() => runTests(undefined, 'all')}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] disabled:opacity-60 text-[#1C1915] font-semibold text-xs whitespace-nowrap shrink-0 transition-colors"
        >
          <FlaskConical className="h-4 w-4" />
          <span>{runningKey === 'all' ? 'Running Full System Suite...' : 'Run Full System Test Suite'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-500/35 text-xs text-red-800">{errorMsg}</div>
      )}

      {/* Test Configuration Controls */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#1C1915]">Test Harness Configuration</h2>
          <div className="text-xs text-[#4A4236]">
            Active Watermark:{' '}
            <span className="font-medium text-[#9A7225]">
              {brandingData?.config?.logoAssetId
                ? `Uploaded Logo #${brandingData.config.logoAssetId} (${brandingData.config.watermarkPosition})`
                : `Dashamarg Emblem (${brandingData?.config?.watermarkPosition || 'top_right'})`}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label className="block text-[#4A4236] mb-1">Test Language</label>
            <select
              value={language}
              onChange={(e) => {
                const nextLang = e.target.value as 'hi' | 'en';
                setLanguage(nextLang);
                if (nextLang === 'en') {
                  setSampleText('Welcome to Dashamarg Astrology Studio speech diagnostics check. All audio channels are calibrated.');
                } else {
                  setSampleText('नमस्कार, दशमार्ग एस्ट्रोलॉजी स्टूडियो सिस्टम टेस्ट में आपका स्वागत है। आज का पंचांग और राशिफल शुभ रहे।');
                }
              }}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
            >
              <option value="hi">Hindi (Devanagari)</option>
              <option value="en">English</option>
            </select>
          </div>

          <div>
            <label className="block text-[#4A4236] mb-1">Neural Speech Voice</label>
            <select
              value={voiceProvider}
              onChange={(e) => setVoiceProvider(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
            >
              <option value="edge_neural_swara">Swara Neural (Female)</option>
              <option value="edge_neural_madhur">Madhur Neural (Male)</option>
              <option value="google_tts">Google Speech TTS</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-[#4A4236] mb-1">
              <span>Speech Speed</span>
              <span className="font-mono tabular-nums text-[#9A7225]">{voiceSpeed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={voiceSpeed}
              onChange={(e) => setVoiceSpeed(Number(e.target.value))}
              className="w-full mt-2 accent-[#D99B32]"
              aria-label="Test Speech Speed"
            />
          </div>

          <div>
            <label className="block text-[#4A4236] mb-1">Video Format</label>
            <select
              value={videoFormat}
              onChange={(e) => setVideoFormat(e.target.value as 'vertical' | 'landscape' | 'square')}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
            >
              <option value="vertical">Vertical Reel (1080×1920)</option>
              <option value="landscape">Landscape (1920×1080)</option>
              <option value="square">Square Post (1080×1080)</option>
            </select>
          </div>

          <div>
            <label className="block text-[#4A4236] mb-1">Video Theme</label>
            <select
              value={themeName}
              onChange={(e) => setThemeName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
            >
              {THEMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[#4A4236] mb-1">Astrological Frame</label>
            <select
              value={frameStyle}
              onChange={(e) => setFrameStyle(e.target.value as FrameStyleId)}
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end text-xs">
          <div className="lg:col-span-2">
            <label className="block text-[#4A4236] mb-1">Custom Speech Test Script</label>
            <input
              type="text"
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              placeholder="Enter custom Hindi or English text to test voiceover generation..."
              className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 pb-1.5">
            <label className="flex items-center gap-2 text-[#1C1915] cursor-pointer">
              <input
                type="checkbox"
                checked={includeWatermark}
                onChange={(e) => setIncludeWatermark(e.target.checked)}
                className="accent-[#D99B32]"
              />
              <span>Include Logo Watermark</span>
            </label>
            <label className="flex items-center gap-2 text-[#1C1915] cursor-pointer">
              <input
                type="checkbox"
                checked={verifyLiveSocial}
                onChange={(e) => setVerifyLiveSocial(e.target.checked)}
                className="accent-[#D99B32]"
              />
              <span>Verify Live Social APIs</span>
            </label>
          </div>
        </div>
      </div>

      {/* Individual Test Launchers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {TEST_CATALOG.map((item) => {
          const Icon = item.icon;
          const res = resultsMap[item.key];
          const isRunning = runningKey === item.key || runningKey === 'all';
          return (
            <div
              key={item.key}
              className="bg-white border border-[#C6A45B]/45 rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1C1915]">
                    <Icon className="h-4 w-4 text-[#9A7225] shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {res && (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${res.ok ? 'text-emerald-700' : 'text-red-700'}`}
                    >
                      {res.ok ? 'PASS' : 'FAIL'} · {res.durationMs}ms
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#6E6557] leading-relaxed">{item.description}</p>
              </div>

              <button
                type="button"
                disabled={runningKey !== null}
                onClick={() => runTests([item.key], item.key)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] disabled:opacity-60 border border-[#C6A45B]/45 text-xs font-medium text-[#1C1915] transition-colors"
              >
                <Play className="h-3.5 w-3.5 text-[#9A7225]" />
                <span>{isRunning ? 'Testing...' : `Test ${item.label}`}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Live Output & Playable Media Verification Results */}
      {orderedResults.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white border border-[#C6A45B]/35">
            <div className="flex items-center gap-2.5 text-xs">
              <ShieldCheck className={`h-4 w-4 ${passedCount === orderedResults.length ? 'text-emerald-700' : 'text-amber-700'}`} />
              <span className="font-semibold text-[#1C1915]">
                Diagnostic Results: {passedCount} / {orderedResults.length} Passed
              </span>
            </div>
            {suiteResponse && (
              <span className="text-[11px] font-mono tabular-nums text-[#6E6557]">
                Last run: {suiteResponse.ranAtUtc}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4">
            {orderedResults.map((res) => (
              <div
                key={res.key}
                className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {res.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-700 shrink-0" />
                    )}
                    <h3 className="text-sm font-semibold text-[#1C1915]">{res.title}</h3>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#9A7225]">{res.durationMs} ms</div>
                </div>

                <p className="text-xs text-[#4A4236]">{res.summary}</p>

                {/* Inline Audio Verification Player */}
                {res.mediaAssetId && (
                  <div className="p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 space-y-2">
                    <div className="text-[11px] font-medium text-[#9A7225]">
                      Playable Synthesized Audio Output (Asset #{res.mediaAssetId})
                    </div>
                    <audio
                      key={`diag_audio_${res.mediaAssetId}`}
                      controls
                      className="w-full h-9"
                      src={buildMediaUrl(`/media/${res.mediaAssetId}/stream`)}
                    />
                  </div>
                )}

                {/* Inline Video Verification Player + Pipeline Audit */}
                {res.videoJobId && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start p-4 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45">
                    <video
                      key={`diag_vid_${res.videoJobId}`}
                      controls
                      className="w-full max-h-[380px] rounded-lg bg-black border border-[#C6A45B]/35"
                      src={buildMediaUrl(`/videos/${encodeURIComponent(res.videoJobId)}/download`)}
                    />
                    <div className="space-y-2 text-xs">
                      <div className="font-semibold text-[#9A7225]">
                        Video Pipeline Integrity Audit ({res.videoJobId})
                      </div>
                      <div className="divide-y divide-[#C6A45B]/20">
                        <div className="py-1.5 flex justify-between">
                          <span className="text-[#6E6557]">Resolution & Codec</span>
                          <span className="font-mono tabular-nums text-[#1C1915]">
                            {String(res.details.width)}×{String(res.details.height)} · {String(res.details.codec)} /{' '}
                            {String(res.details.audioCodec || 'none')}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className="text-[#6E6557]">Frame Design & Glint</span>
                          <span className={res.details.dynamicGoldenFrameApplied ? 'text-emerald-700' : 'text-[#6E6557]'}>
                            {res.details.frameStyle ? String(res.details.frameStyle) : 'Default'} ·{' '}
                            {res.details.dynamicGoldenFrameApplied ? 'Applied' : 'Off'}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className="text-[#6E6557]">Celestial Golden Particles</span>
                          <span className={res.details.particleEffectsApplied ? 'text-emerald-700' : 'text-[#6E6557]'}>
                            {res.details.particleEffectsApplied ? 'Active' : 'Off'}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className="text-[#6E6557]">Brand Logo Watermark</span>
                          <span className={res.details.watermarkApplied ? 'text-emerald-700' : 'text-[#6E6557]'}>
                            {res.details.watermarkApplied
                              ? `Applied (${String(res.details.watermarkPosition)})`
                              : 'Disabled'}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className="text-[#6E6557]">Voiceover & Speed</span>
                          <span className="text-[#1C1915] font-mono tabular-nums">
                            {res.details.voiceProviderUsed ? String(res.details.voiceProviderUsed) : 'None'} ·{' '}
                            {typeof res.details.voiceSpeed === 'number' ? `${res.details.voiceSpeed.toFixed(2)}x` : '1.00x'}
                          </span>
                        </div>
                        <div className="py-1.5 flex justify-between">
                          <span className="text-[#6E6557]">Full Decode & Black Frames</span>
                          <span className={res.details.decodeVerified && !res.details.blackFramesDetected ? 'text-emerald-700' : 'text-red-700'}>
                            {res.details.decodeVerified && !res.details.blackFramesDetected
                              ? 'Zero Errors · 0 Black Frames'
                              : 'Issue Detected'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Structured Details Grid for Non-Video Checks */}
                {!res.videoJobId && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {Object.entries(res.details)
                      .filter(([, v]) => typeof v !== 'object' || v === null)
                      .map(([k, v]) => (
                        <div key={k} className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[11px]">
                          <div className="text-[#6E6557] truncate">{k}</div>
                          <div className="font-mono tabular-nums text-[#1C1915] truncate mt-0.5">{String(v)}</div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
