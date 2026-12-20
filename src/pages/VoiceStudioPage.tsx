import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mic, Music, Upload } from 'lucide-react';
import { apiFetch, buildMediaUrl } from '../services/api';

interface VoiceProvider {
  id: string;
  role: 'spoken_voiceover' | 'background_music';
  name: string;
  available: boolean;
  offline: boolean;
  modelCount?: number;
  notes: string;
}

interface VoiceHealthReport {
  automatedTtsReady: boolean;
  manualUploadReady: boolean;
  bgmGeneratorReady: boolean;
  modelsDirectory: string;
  detectedModels: string[];
  providers: VoiceProvider[];
}

export const VoiceStudioPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [sampleText, setSampleText] = useState('दशमार्ग वैदिक पंचांग और दैनिक राशिफल स्टूडियो में आपका स्वागत है।');
  const [language, setLanguage] = useState<'hi' | 'en'>('hi');
  const [provider, setProvider] = useState('edge_neural_swara');
  const [speed, setSpeed] = useState(1.3);
  const [pitch, setPitch] = useState(7);
  const [tone, setTone] = useState('calm_spiritual');
  const [volume, setVolume] = useState(1.0);
  const [bgmDuration, setBgmDuration] = useState(15);
  const [generating, setGenerating] = useState(false);
  const [generatingBgm, setGeneratingBgm] = useState(false);
  const [latestAudioId, setLatestAudioId] = useState<number | null>(null);
  const [latestFallbackWarning, setLatestFallbackWarning] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: healthData } = useQuery({
    queryKey: ['voice-health'],
    queryFn: () => apiFetch<VoiceHealthReport>('/voice/health'),
  });

  const { data: profilesData } = useQuery({
    queryKey: ['voice-profiles'],
    queryFn: () =>
      apiFetch<{
        profiles: Array<{ id: string; name: string; language: string; provider: string; description: string }>;
        tonePresets?: Array<{ id: string; label: string; pitchOffsetHz: number; rateOffsetPct: number; description: string }>;
        settings: { pronunciationDictionary: Record<string, string> };
        audioAssets: Array<{ id: number; asset_type: string; title: string; metadata: string; created_at: string }>;
      }>('/voice/profiles'),
  });

  const handleGenerateVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setStatusMsg(null);
    setLatestFallbackWarning(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        id: number;
        providerUsed: string;
        voiceLabel?: string;
        voiceoverProduced: boolean;
        durationSec: number;
        fallbackUsed?: boolean;
        fallbackReason?: string;
      }>('/voice/generate', {
        method: 'POST',
        body: JSON.stringify({ text: sampleText, language, provider, speed, pitch, tone, volume }),
      });
      setLatestAudioId(res.id);
      if (res.fallbackUsed) {
        setLatestFallbackWarning(
          `Requested Neural TTS was temporarily unavailable; fell back to ${res.voiceLabel || 'Google TTS'}.${res.fallbackReason ? ` (${res.fallbackReason})` : ''}`
        );
      }
      setStatusMsg(
        `Generated ${res.durationSec}s 96kbps mastered voiceover via ${res.voiceLabel || res.providerUsed}.`
      );
      queryClient.invalidateQueries({ queryKey: ['voice-profiles'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Spoken voiceover provider unavailable.');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateBgm = async () => {
    setGeneratingBgm(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ durationSec: number }>('/voice/bgm', {
        method: 'POST',
        body: JSON.stringify({ durationSec: bgmDuration, volume: 0.35 }),
      });
      setStatusMsg(`Generated ${res.durationSec}s separate Vedic harmonic BGM track (not a spoken voiceover).`);
      queryClient.invalidateQueries({ queryKey: ['voice-profiles'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'BGM generation failed.');
    } finally {
      setGeneratingBgm(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('audio', file);
      fd.append('title', file.name);
      const res = await apiFetch<{ validation: { durationSec: number; sampleRate: number } }>('/voice/upload', {
        method: 'POST',
        body: fd,
      });
      setStatusMsg(
        `Validated & normalized manual voiceover (${res.validation.durationSec}s, ${res.validation.sampleRate}Hz): ${file.name}`
      );
      queryClient.invalidateQueries({ queryKey: ['voice-profiles'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio upload validation failed.');
    }
  };

  const providers = healthData?.providers || [];
  const ttsProviders = providers.filter((p) => p.role === 'spoken_voiceover' && p.id !== 'manual_upload');
  const tonePresets = profilesData?.tonePresets || [
    { id: 'warm_host', label: 'Warm Host (Human-Like)', pitchOffsetHz: -3, rateOffsetPct: -4, description: 'Gentle chest warmth & melodic pitch flow.' },
    { id: 'calm_spiritual', label: 'Calm Spiritual', pitchOffsetHz: -5, rateOffsetPct: -8, description: 'Soothing devotional cadence.' },
    { id: 'natural', label: 'Natural Neutral', pitchOffsetHz: 0, rateOffsetPct: 0, description: 'Balanced studio read.' },
    { id: 'energetic_hook', label: 'Engaging Reel Host', pitchOffsetHz: 2, rateOffsetPct: 3, description: 'Brighter pitch swing for Reels.' },
    { id: 'authoritative', label: 'Deep Broadcast Anchor', pitchOffsetHz: -7, rateOffsetPct: -5, description: 'Lower grounded news-anchor pitch.' },
  ];
  const audioAssets = profilesData?.audioAssets || [];
  const dict = profilesData?.settings?.pronunciationDictionary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915]">Voiceover & Audio Track Studio</h1>
          <p className="text-xs text-[#6E6557] mt-1">
            Spoken Hindi/English TTS is strictly separated from harmonic background music beds. Uploaded WAV/MP3 files are validated via ffprobe and loudness-normalized (-16 LUFS).
          </p>
        </div>
        {healthData && (
          <div className="text-xs px-3 py-1.5 rounded-lg bg-white border border-[#C6A45B]/35 text-[#4A4236]">
            Automated TTS: <span className={healthData.automatedTtsReady ? 'text-emerald-700 font-semibold' : 'text-amber-800 font-semibold'}>{healthData.automatedTtsReady ? 'Ready' : 'Not Installed'}</span> · Manual Upload: <span className="text-emerald-700 font-semibold">Ready</span>
          </div>
        )}
      </div>

      {/* Detected Voice Providers */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {providers.map((p) => (
          <div key={p.id} className="bg-white border border-[#C6A45B]/45 rounded-xl p-4 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[#6E6557]">
              {p.role === 'spoken_voiceover' ? 'Spoken Voice' : 'Background Music'}
            </div>
            <div className="text-xs font-semibold text-[#1C1915]">{p.name}</div>
            <div className={`text-[11px] font-medium ${p.available ? 'text-emerald-700' : 'text-amber-800'}`}>
              {p.available ? 'Available' : 'Not Installed'} · {p.offline ? 'Offline' : 'Online'}
            </div>
            <div className="text-[11px] text-[#6E6557] leading-snug">{p.notes}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-5">
          <form onSubmit={handleGenerateVoice} className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1C1915]">Spoken Voiceover Track (TTS / Upload)</h2>
              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/45 text-xs text-[#1C1915] cursor-pointer">
                <Upload className="h-3.5 w-3.5 text-[#9A7225]" />
                <span>Upload WAV/MP3</span>
                <input type="file" accept=".wav,.mp3,.ogg,.m4a" onChange={handleUpload} className="hidden" />
              </label>
            </div>

            {statusMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-600/25 text-xs text-emerald-800 space-y-2">
                <div>{statusMsg}</div>
                {latestFallbackWarning && (
                  <div className="p-2 rounded bg-amber-50 border border-amber-400/50 text-amber-900 text-[11px]">
                    {latestFallbackWarning}
                  </div>
                )}
                {latestAudioId && (
                  <audio controls className="w-full h-8" src={buildMediaUrl(`/media/${latestAudioId}/stream`)} />
                )}
              </div>
            )}
            {errorMsg && <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-600/30 text-xs text-amber-900">{errorMsg}</div>}

            <textarea
              rows={4}
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-sm font-devanagari text-[#1C1915]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[#6E6557] mb-1">TTS Provider</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
                >
                  {ttsProviders.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.available ? '' : '(Unavailable)'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#6E6557] mb-1">Voice Tone Preset</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
                >
                  {tonePresets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#6E6557] mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'hi' | 'en')}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#1C1915]"
                >
                  <option value="hi">Hindi</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[#6E6557] mb-1">Speed ({speed.toFixed(2)}×)</label>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-[#D99B32] mt-1.5"
                />
              </div>
              <div>
                <label className="block text-[#6E6557] mb-1">
                  Pitch Trim ({pitch >= 0 ? `+${pitch}` : pitch} Hz)
                </label>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={pitch}
                  onChange={(e) => setPitch(Number(e.target.value))}
                  className="w-full accent-[#D99B32] mt-1.5"
                />
              </div>
              <div>
                <label className="block text-[#6E6557] mb-1">Gain ({Math.round(volume * 100)}%)</label>
                <input
                  type="range"
                  min={0.2}
                  max={1.2}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="w-full accent-[#D99B32] mt-1.5"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#6E6557]">
              {tonePresets.find((t) => t.id === tone)?.description} Synthesized at 96 kbps with sentence-by-sentence pitch flow and warm broadcast EQ/compression.
            </p>

            <button
              type="submit"
              disabled={generating}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] font-semibold text-xs"
            >
              <Mic className="h-4 w-4" />
              <span>{generating ? 'Synthesizing Voiceover...' : 'Generate Spoken Voiceover'}</span>
            </button>
          </form>

          {/* Separate Background Music Bed Card */}
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#1C1915]">Background Music Bed (Separate Audio Track)</h2>
            <p className="text-xs text-[#6E6557]">
              Generates a pure 432Hz/136.1Hz harmonic tanpura bed explicitly labeled as background music (`voiceoverProduced: false`).
            </p>
            <div className="flex items-center gap-3 text-xs">
              <label className="text-[#4A4236]">Duration (sec)</label>
              <input
                type="number"
                min={4}
                max={180}
                value={bgmDuration}
                onChange={(e) => setBgmDuration(Number(e.target.value))}
                className="w-24 px-2.5 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 font-mono text-[#1C1915]"
              />
              <button
                type="button"
                disabled={generatingBgm}
                onClick={handleGenerateBgm}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/35 text-[#1C1915] font-medium"
              >
                <Music className="h-3.5 w-3.5 text-[#9A7225]" />
                <span>{generatingBgm ? 'Generating BGM...' : 'Generate Harmonic BGM'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Studio Audio Library + Pronunciation Dictionary */}
        <div className="space-y-6">
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#1C1915]">Audio Track Library (Spoken vs BGM)</h2>
            {audioAssets.length === 0 ? (
              <div className="text-xs text-[#6E6557]">No generated or uploaded audio tracks yet.</div>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto">
                {audioAssets.map((a) => {
                  let meta: Record<string, unknown> = {};
                  try {
                    meta = JSON.parse(a.metadata || '{}');
                  } catch {
                    meta = {};
                  }
                  const roleLabel =
                    a.asset_type === 'bgm_audio'
                      ? 'BGM Bed'
                      : meta.fallbackUsed
                        ? 'Google Fallback'
                        : meta.normalized
                          ? 'Spoken · Mastered'
                          : 'Spoken Voice';
                  return (
                    <div key={a.id} className="p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 space-y-2">
                      <div className="flex justify-between items-center text-xs gap-2">
                        <span className="font-medium text-[#1C1915] truncate">{a.title}</span>
                        <span className={`font-mono text-[11px] shrink-0 ${meta.fallbackUsed ? 'text-amber-800' : 'text-[#9A7225]'}`}>{roleLabel}</span>
                      </div>
                      <audio controls className="w-full h-8" src={buildMediaUrl(`/media/${a.id}/stream`)} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-2">
            <h2 className="text-sm font-semibold text-[#1C1915]">Hindi Pronunciation Dictionary</h2>
            <div className="divide-y divide-[#C6A45B]/20 text-xs font-devanagari">
              {Object.entries(dict).map(([k, v]) => (
                <div key={k} className="py-2 flex justify-between">
                  <span className="text-[#1C1915]">{k}</span>
                  <span className="text-[#9A7225]">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
