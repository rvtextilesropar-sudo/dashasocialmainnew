import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Download, Loader2, RefreshCw } from 'lucide-react';
import { apiFetch, downloadAuthenticatedFile, getAccessToken, refreshSession } from '../services/api';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

interface AuthenticatedVideoPlayerProps {
  playbackUrlEndpoint: string;
  fallbackDownloadEndpoint: string;
  className?: string;
  autoPlay?: boolean;
}

function sleepWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryDelayMs(headerVal: string | null, attempt: number): number {
  if (headerVal) {
    const secs = Number(headerVal);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(10_000, Math.round(secs * 1000));
    }
  }
  // Gentle exponential backoff: 1.5s, 3s, 5s, 8s
  return [1500, 3000, 5000, 8000][Math.min(attempt, 3)];
}

export const AuthenticatedVideoPlayer: React.FC<AuthenticatedVideoPlayerProps> = ({
  playbackUrlEndpoint,
  fallbackDownloadEndpoint,
  className = '',
  autoPlay = false,
}) => {
  const [src, setSrc] = useState<string | null>(null);
  const [mode, setMode] = useState<'signed' | 'blob'>('signed');
  const [loading, setLoading] = useState(true);
  const [loadingLabel, setLoadingLabel] = useState('Loading video stream...');
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const blobUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const revokeBlob = useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  // 10 MB matches server MAX_VIDEO_CHUNK_BYTES (well below Cloud Run's 32 MB limit)
  // so most generated reels load in a single HTTP request instead of bursting multiple requests.
  const CHUNK_BYTES = 10 * 1024 * 1024;
  const MAX_RATE_LIMIT_RETRIES = 4;

  const fetchBlobSource = useCallback(
    async (signal: AbortSignal, allowRefresh = true): Promise<string> => {
      const fetchChunk = async (start: number, attempt = 0): Promise<Response> => {
        const token = getAccessToken();
        const headers = new Headers();
        headers.set('X-Requested-With', 'DashamargStudio');
        headers.set('Range', `bytes=${start}-${start + CHUNK_BYTES - 1}`);
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
        const res = await fetch(`${API_BASE}${fallbackDownloadEndpoint}`, {
          method: 'GET',
          credentials: 'include',
          headers,
          signal,
        });
        if (res.status === 401 && allowRefresh) {
          const refreshed = await refreshSession();
          if (refreshed) {
            return fetchChunk(start, attempt);
          }
        }
        if ((res.status === 429 || res.status === 503) && attempt < MAX_RATE_LIMIT_RETRIES) {
          const delayMs = parseRetryDelayMs(res.headers.get('Retry-After'), attempt);
          setLoadingLabel(`Server busy (${res.status}) — retrying video (${attempt + 1}/${MAX_RATE_LIMIT_RETRIES})...`);
          await sleepWithAbort(delayMs, signal);
          return fetchChunk(start, attempt + 1);
        }
        return res;
      };

      const chunks: ArrayBuffer[] = [];
      let offset = 0;
      let totalSize: number | null = null;

      while (true) {
        const res = await fetchChunk(offset);
        if (!res.ok) {
          let msg = `Video request failed (${res.status})`;
          if (res.status === 429) {
            msg = 'Server temporarily rate-limited video requests (429). Wait a few seconds and click Retry Playback.';
          } else {
            try {
              const payload = await res.json();
              if (payload?.error) msg = payload.error;
            } catch {
              // ignore non-json body
            }
          }
          throw new Error(msg);
        }

        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0) break;
        chunks.push(buf);
        offset += buf.byteLength;

        if (res.status === 200) {
          break;
        }
        const contentRange = res.headers.get('Content-Range') || '';
        const match = /bytes\s+\d+-\d+\/(\d+)/i.exec(contentRange);
        if (match) {
          totalSize = Number(match[1]);
        }
        if (totalSize !== null && offset >= totalSize) {
          break;
        }
        // Small gap between multi-chunk fetches to stay gentle behind proxy rate limiters
        await sleepWithAbort(250, signal);
      }

      const mp4Blob = new Blob(chunks, { type: 'video/mp4' });
      revokeBlob();
      const url = URL.createObjectURL(mp4Blob);
      blobUrlRef.current = url;
      return url;
    },
    [fallbackDownloadEndpoint, revokeBlob]
  );

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    revokeBlob();
    setSrc(null);
    setMode('signed');
    setLoading(true);
    setLoadingLabel('Loading video stream...');
    setError(null);

    const requestPlaybackUrl = async (attempt = 0): Promise<{ url: string }> => {
      try {
        return await apiFetch<{ url: string }>(playbackUrlEndpoint, { signal: controller.signal });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if ((msg.includes('429') || msg.includes('503') || /too many requests/i.test(msg)) && attempt < 3) {
          const delayMs = parseRetryDelayMs(null, attempt);
          setLoadingLabel(`Server busy — preparing video (${attempt + 1}/3)...`);
          await sleepWithAbort(delayMs, controller.signal);
          return requestPlaybackUrl(attempt + 1);
        }
        throw err;
      }
    };

    const init = async () => {
      try {
        const data = await requestPlaybackUrl();
        if (controller.signal.aborted) return;
        setSrc(data.url);
        setMode('signed');
      } catch (err) {
        if (controller.signal.aborted) return;
        try {
          setLoadingLabel('Switching to buffered video playback...');
          await sleepWithAbort(600, controller.signal);
          const blobUrl = await fetchBlobSource(controller.signal);
          if (controller.signal.aborted) return;
          setSrc(blobUrl);
          setMode('blob');
        } catch (blobErr) {
          if (controller.signal.aborted) return;
          setError(
            blobErr instanceof Error
              ? blobErr.message
              : err instanceof Error
                ? err.message
                : 'Unable to load rendered MP4 video.'
          );
          setLoading(false);
        }
      }
    };

    init();

    return () => {
      controller.abort();
      revokeBlob();
    };
  }, [playbackUrlEndpoint, retryToken, fetchBlobSource, revokeBlob]);

  const handleVideoError = async () => {
    const controller = abortRef.current;
    if (!controller || controller.signal.aborted) return;

    if (mode === 'signed') {
      setLoading(true);
      setLoadingLabel('Loading buffered MP4 stream...');
      setError(null);
      try {
        // Brief pause avoids hammering the proxy right after a failed <video> Range request
        await sleepWithAbort(800, controller.signal);
        const blobUrl = await fetchBlobSource(controller.signal);
        if (controller.signal.aborted) return;
        setMode('blob');
        setSrc(blobUrl);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Browser could not decode or load the MP4 video.');
        setLoading(false);
      }
      return;
    }

    setError('Browser could not decode this MP4 file. Try downloading it directly or re-rendering.');
    setLoading(false);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const separator = fallbackDownloadEndpoint.includes('?') ? '&' : '?';
      await downloadAuthenticatedFile(`${fallbackDownloadEndpoint}${separator}download=1`, 'dashamarg-video.mp4');
    } catch {
      setError('Download failed — server may be busy. Please try again in a few seconds.');
    } finally {
      setDownloading(false);
    }
  };

  if (error) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 p-6 rounded-lg bg-[#181512] border border-red-500/40 text-center min-h-[220px] ${className}`}
      >
        <AlertTriangle className="h-6 w-6 text-amber-400" />
        <p className="text-xs text-[#F4EBDD] max-w-sm">{error}</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setRetryToken((t) => t + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D99B32] text-[#1C1915] font-semibold text-xs hover:bg-[#C6A45B]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Playback</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 border border-[#C6A45B]/50 text-[#F4EBDD] font-medium text-xs hover:bg-white/20 disabled:opacity-60"
          >
            {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>Download MP4</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full">
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-lg bg-[#181512]/80 text-[#F4EBDD] text-xs px-3 text-center pointer-events-none">
          <Loader2 className="h-4 w-4 animate-spin text-[#D99B32] shrink-0" />
          <span>{loadingLabel}</span>
        </div>
      )}
      {src ? (
        <video
          key={`${playbackUrlEndpoint}:${mode}:${retryToken}`}
          controls
          playsInline
          autoPlay={autoPlay}
          preload="metadata"
          className={className}
          src={src}
          onLoadedMetadata={() => setLoading(false)}
          onCanPlay={() => setLoading(false)}
          onError={handleVideoError}
        />
      ) : (
        <div className={`min-h-[220px] rounded-lg bg-[#181512] border border-[#C6A45B]/35 ${className}`} />
      )}
    </div>
  );
};
