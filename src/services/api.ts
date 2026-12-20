const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// Strictly in-memory token holder (never persisted in localStorage or sessionStorage).
// Long-lived refresh sessions rely exclusively on HttpOnly server-managed cookies.
let inMemoryAccessToken: string | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(access: string | null): void {
  inMemoryAccessToken = access;
}

export function clearAuthTokens(): void {
  inMemoryAccessToken = null;
}

export async function refreshSession<TUser = unknown>(timeoutMs = 10_000): Promise<{ user: TUser; accessToken: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'DashamargStudio',
      },
      body: JSON.stringify({}),
      signal: controller.signal,
    });
    if (!res.ok) {
      clearAuthTokens();
      return null;
    }
    const data = (await res.json()) as { user?: TUser; accessToken?: string };
    if (!data || !data.user || !data.accessToken) {
      clearAuthTokens();
      return null;
    }
    setAccessToken(data.accessToken);
    return { user: data.user, accessToken: data.accessToken };
  } catch {
    clearAuthTokens();
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T = unknown>(
  endpoint: string,
  options: RequestInit & { timeoutMs?: number } = {},
  retryOn401 = true
): Promise<T> {
  const { timeoutMs, ...fetchOptions } = options;
  const token = getAccessToken();
  const headers = new Headers(fetchOptions.headers || {});
  if (!(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'DashamargStudio');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (timeoutMs && !fetchOptions.signal) {
    controller = new AbortController();
    timer = setTimeout(() => controller?.abort(), timeoutMs);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      ...fetchOptions,
      credentials: 'include',
      headers,
      signal: fetchOptions.signal || controller?.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (res.status === 401 && retryOn401) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiFetch<T>(endpoint, options, false);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('dashamarg:session-expired'));
    }
  }

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const payload = await res.json();
      if (payload.error) errMsg = payload.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }

  return res.json() as Promise<T>;
}

// Authenticated via HttpOnly cookie automatically; zero ?token= exposure in DOM URLs.
export function buildMediaUrl(endpointPath: string): string {
  return `${API_BASE}${endpointPath}`;
}

export async function downloadAuthenticatedFile(
  endpointPath: string,
  fallbackFileName: string,
  retryOn401 = true
): Promise<void> {
  const isVideoDownload = endpointPath.includes('/videos/') || endpointPath.includes('/media/');
  const CHUNK_BYTES = 4 * 1024 * 1024;

  const fetchWithAuth = async (extraHeaders: Record<string, string> = {}, allowRetry = retryOn401): Promise<Response> => {
    const token = getAccessToken();
    const headers = new Headers(extraHeaders);
    headers.set('X-Requested-With', 'DashamargStudio');
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const res = await fetch(`${API_BASE}${endpointPath}`, {
      method: 'GET',
      credentials: 'include',
      headers,
    });
    if (res.status === 401 && allowRetry) {
      const refreshed = await refreshSession();
      if (refreshed) {
        return fetchWithAuth(extraHeaders, false);
      }
    }
    return res;
  };

  let blob: Blob;
  let disposition = '';

  if (isVideoDownload) {
    const chunks: ArrayBuffer[] = [];
    let offset = 0;
    let totalSize: number | null = null;
    let contentType = 'video/mp4';

    while (true) {
      const res = await fetchWithAuth({ Range: `bytes=${offset}-${offset + CHUNK_BYTES - 1}` });
      if (!res.ok) {
        let errMsg = `Download failed (${res.status})`;
        try {
          const payload = await res.json();
          if (payload.error) errMsg = payload.error;
        } catch {
          // ignore non-json error body
        }
        throw new Error(errMsg);
      }
      if (!disposition) {
        disposition = res.headers.get('Content-Disposition') || '';
        contentType = res.headers.get('Content-Type') || contentType;
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength === 0) break;
      chunks.push(buf);
      offset += buf.byteLength;
      if (res.status === 200) break;
      const match = /bytes\s+\d+-\d+\/(\d+)/i.exec(res.headers.get('Content-Range') || '');
      if (match) totalSize = Number(match[1]);
      if (totalSize !== null && offset >= totalSize) break;
    }
    blob = new Blob(chunks, { type: contentType });
  } else {
    const res = await fetchWithAuth();
    if (!res.ok) {
      let errMsg = `Download failed (${res.status})`;
      try {
        const payload = await res.json();
        if (payload.error) errMsg = payload.error;
      } catch {
        // ignore non-json error body
      }
      throw new Error(errMsg);
    }
    disposition = res.headers.get('Content-Disposition') || '';
    blob = await res.blob();
  }

  const match = disposition.match(/filename="?([^";]+)"?/i);
  const resolvedName = (match?.[1] || fallbackFileName).trim();

  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = resolvedName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}
