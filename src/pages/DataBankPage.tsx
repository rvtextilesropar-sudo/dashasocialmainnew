import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Download, Film, Image as ImageIcon, Play, Search, Share2, Sparkles, Trash2, X } from 'lucide-react';
import { AuthenticatedVideoPlayer } from '../components/AuthenticatedVideoPlayer';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch, buildMediaUrl, downloadAuthenticatedFile } from '../services/api';
import { DataBankItem, DataBankResponse } from '../types/studio';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FRAME_LABELS: Record<string, string> = {
  temple_toran: 'Temple Toran Gold',
  nakshatra_chakra: 'Nakshatra Chakra Dial',
  sacred_yantra: 'Sacred Sri Yantra',
  surya_chandra: 'Surya-Chandra Eclipse',
  navagraha_stars: 'Navagraha Constellation',
  editorial_luxe: 'Royal Editorial Minimal',
};

export const DataBankPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [typeFilter, setTypeFilter] = useState<'all' | 'video_mp4' | 'creative_png' | 'brand_logo'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewItem, setPreviewItem] = useState<DataBankItem | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['data-bank', typeFilter, searchQuery],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set('type', typeFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      return apiFetch<DataBankResponse>(`/data-bank?${params.toString()}`);
    },
    refetchInterval: 10_000,
  });

  const handleScheduleSocial = async (item: DataBankItem) => {
    if (!item.jobId) return;
    setBusyId(item.id);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ scheduledCount: number; skippedReasons: string[] }>('/social/queue', {
        method: 'POST',
        body: JSON.stringify({ jobId: item.jobId }),
      });
      setFeedback(
        res.scheduledCount > 0
          ? `Scheduled ${res.scheduledCount} staggered social upload(s) for "${item.title}".`
          : `No social channels queued: ${res.skippedReasons.join(' | ')}`
      );
      queryClient.invalidateQueries({ queryKey: ['data-bank'] });
      queryClient.invalidateQueries({ queryKey: ['social-queue'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to schedule video to social queue.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: DataBankItem) => {
    setBusyId(item.id);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await apiFetch(`/data-bank/${item.id}`, { method: 'DELETE' });
      if (previewItem?.id === item.id) setPreviewItem(null);
      setFeedback(`Removed "${item.title}" from Data Bank and storage.`);
      queryClient.invalidateQueries({ queryKey: ['data-bank'] });
      queryClient.invalidateQueries({ queryKey: ['creatives'] });
      queryClient.invalidateQueries({ queryKey: ['branding'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete asset.');
    } finally {
      setBusyId(null);
    }
  };

  const summary = data?.summary || { total: 0, videos: 0, images: 0, logos: 0 };
  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#9A7225]">
            <Archive className="h-4 w-4" />
            <span>Centralized Studio Media Vault</span>
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915] mt-1">Media Data Bank</h1>
          <p className="text-xs text-[#6E6557] mt-1">
            Inspect, stream, download, publish to social queues, or remove all generated Reels/MP4 videos, astrological PNG graphics, and brand watermarks.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-3 text-center">
          <div className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45">
            <div className="text-[11px] text-[#6E6557]">All Assets</div>
            <div className="text-base font-mono tabular-nums font-semibold text-[#1C1915]">{summary.total}</div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45">
            <div className="text-[11px] text-[#6E6557]">Videos</div>
            <div className="text-base font-mono tabular-nums font-semibold text-[#9A7225]">{summary.videos}</div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45">
            <div className="text-[11px] text-[#6E6557]">Images</div>
            <div className="text-base font-mono tabular-nums font-semibold text-[#1C1915]">{summary.images}</div>
          </div>
          <div className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45">
            <div className="text-[11px] text-[#6E6557]">Logos</div>
            <div className="text-base font-mono tabular-nums font-semibold text-[#1C1915]">{summary.logos}</div>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-[#EBF5F0] border border-[#C6A45B]/35 text-xs text-[#1C1915]">{feedback}</div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-500/35 text-xs text-red-800">{errorMsg}</div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All Media (${summary.total})` },
            { id: 'video_mp4', label: `Videos MP4 (${summary.videos})` },
            { id: 'creative_png', label: `Images PNG (${summary.images})` },
            { id: 'brand_logo', label: `Brand Logos (${summary.logos})` },
          ].map((tab) => {
            const active = typeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id as typeof typeFilter)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                    : 'bg-white border-[#C6A45B]/45 text-[#4A4236] hover:text-[#1C1915]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-3.5 w-3.5 text-[#6E6557] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by title, theme, frame, job..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white border border-[#C6A45B]/35 text-xs text-[#1C1915] placeholder:text-[#847B6D]/70 focus:outline-none focus:border-[#C6A45B]"
          />
        </div>
      </div>

      {/* Asset Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-72 rounded-xl bg-white border border-[#C6A45B]/35 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-10 text-center space-y-2">
          <div className="text-sm font-medium text-[#1C1915]">No generated media assets found</div>
          <p className="text-xs text-[#6E6557]">
            Render a video in Video Studio, create a poster in Creative Studio, or run a Test Lab check to populate your Data Bank.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => {
            const mediaUrl = buildMediaUrl(`/media/${item.id}/stream`);
            const isVideo = item.assetType === 'video_mp4';

            return (
              <div
                key={item.id}
                className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  {/* Media Thumbnail / Inline Video Preview */}
                  <div className="relative bg-[#EFE9DC] aspect-video flex items-center justify-center overflow-hidden border-b border-[#C6A45B]/35">
                    {!item.fileExists ? (
                      <div className="text-xs text-amber-800 px-4 text-center">File missing on local disk</div>
                    ) : isVideo ? (
                      <video
                        controls
                        preload="metadata"
                        className="w-full h-full object-contain bg-black"
                        src={mediaUrl}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="w-full h-full flex items-center justify-center group"
                      >
                        <img
                          src={mediaUrl}
                          alt={item.title}
                          className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                          referrerPolicy="no-referrer"
                        />
                      </button>
                    )}

                    <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#F8F5EE]/90 border border-[#C6A45B]/35 text-[10px] font-medium text-[#9A7225] flex items-center gap-1">
                      {isVideo ? <Film className="h-3 w-3" /> : item.assetType === 'brand_logo' ? <Sparkles className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
                      <span>{isVideo ? 'MP4 Video' : item.assetType === 'brand_logo' ? 'Brand Logo' : 'PNG Graphic'}</span>
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="p-4 space-y-2.5">
                    <div>
                      <h3 className="text-sm font-medium text-[#1C1915] line-clamp-1" title={item.title}>
                        {item.title}
                      </h3>
                      <div className="text-[11px] text-[#6E6557] font-mono tabular-nums mt-0.5 truncate">
                        {item.width && item.height ? `${item.width}×${item.height}` : 'Dimensions N/A'}
                        {item.durationSec ? ` · ${item.durationSec}s` : ''}
                        {` · ${formatBytes(item.sizeBytes)}`}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {item.theme && (
                        <span className="px-2 py-0.5 rounded bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#4A4236]">
                          {item.theme}
                        </span>
                      )}
                      {item.frameStyle && (
                        <span className="px-2 py-0.5 rounded bg-[#F4EFE4] border border-[#C6A45B]/45 text-[#9A7225]">
                          {FRAME_LABELS[item.frameStyle] || item.frameStyle}
                        </span>
                      )}
                      {item.voiceSpeed !== null && item.voiceSpeed !== undefined && (
                        <span className="px-2 py-0.5 rounded bg-[#F4EFE4] border border-[#C6A45B]/45 font-mono tabular-nums text-[#4A4236]">
                          {item.voiceSpeed.toFixed(2)}x TTS
                        </span>
                      )}
                      {item.socialQueueCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-[#EBF5F0] border border-emerald-600/25 text-emerald-800">
                          Social: {item.socialPublishedCount}/{item.socialQueueCount}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-[#6E6557] font-mono tabular-nums">
                      Created: {new Date(item.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-4 py-3 border-t border-[#C6A45B]/35 bg-[#F4EFE4] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      disabled={!item.fileExists}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/45 text-[#1C1915] disabled:opacity-45"
                    >
                      <Play className="h-3.5 w-3.5 text-[#9A7225]" />
                      <span>Inspect</span>
                    </button>

                    <button
                      type="button"
                      disabled={!item.fileExists || busyId === item.id}
                      onClick={async () => {
                        setBusyId(item.id);
                        setErrorMsg(null);
                        setFeedback(null);
                        try {
                          const dlPath =
                            item.assetType === 'video_mp4' && item.jobId
                              ? `/videos/${encodeURIComponent(item.jobId)}/download?download=1`
                              : `/media/${item.id}/stream?download=1`;
                          await downloadAuthenticatedFile(dlPath, item.fileName);
                          setFeedback(`Downloaded ${item.fileName}.`);
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Download failed.');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#C6A45B]/35 text-[#4A4236] hover:text-[#1C1915] disabled:opacity-45"
                    >
                      <Download className="h-3.5 w-3.5 text-[#9A7225]" />
                      <span>Save</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {isVideo && item.jobId && item.fileExists && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleScheduleSocial(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] font-semibold disabled:opacity-50"
                        title="Schedule to Social Queue"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Post</span>
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleDelete(item)}
                        className="p-1.5 rounded-lg bg-white border border-red-500/30 text-red-700 hover:bg-red-50 disabled:opacity-50"
                        aria-label={`Delete ${item.title}`}
                        title="Delete from Data Bank"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox / Inspector Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-[#1C1915]/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white border border-[#C6A45B]/35 rounded-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#C6A45B]/45 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#1C1915] truncate">{previewItem.title}</h2>
                <div className="text-[11px] font-mono text-[#6E6557] truncate">
                  {previewItem.fileName} · {previewItem.width}×{previewItem.height}
                  {previewItem.frameStyle ? ` · ${FRAME_LABELS[previewItem.frameStyle] || previewItem.frameStyle}` : ''}
                  {previewItem.voiceSpeed ? ` · ${previewItem.voiceSpeed.toFixed(2)}x TTS` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!previewItem.fileExists || busyId === previewItem.id}
                  onClick={async () => {
                    setBusyId(previewItem.id);
                    setErrorMsg(null);
                    setFeedback(null);
                    try {
                      const dlPath =
                        previewItem.assetType === 'video_mp4' && previewItem.jobId
                          ? `/videos/${encodeURIComponent(previewItem.jobId)}/download?download=1`
                          : `/media/${previewItem.id}/stream?download=1`;
                      await downloadAuthenticatedFile(dlPath, previewItem.fileName);
                      setFeedback(`Downloaded ${previewItem.fileName}.`);
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : 'Download failed.');
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/35 text-xs text-[#1C1915] disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5 text-[#9A7225]" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#4A4236] hover:text-[#1C1915]"
                  aria-label="Close inspector"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-[#EFE9DC] p-4 flex items-center justify-center overflow-auto">
              {previewItem.assetType === 'video_mp4' ? (
                <AuthenticatedVideoPlayer
                  key={previewItem.id}
                  autoPlay
                  playbackUrlEndpoint={`/media/${previewItem.id}/playback-url`}
                  fallbackDownloadEndpoint={`/media/${previewItem.id}/stream`}
                  className="max-h-[72vh] w-auto rounded-lg border border-[#C6A45B]/35 bg-black"
                />
              ) : (
                <img
                  src={buildMediaUrl(`/media/${previewItem.id}/stream`)}
                  alt={previewItem.title}
                  className="max-h-[72vh] w-auto rounded-lg border border-[#C6A45B]/35 object-contain"
                  referrerPolicy="no-referrer"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
