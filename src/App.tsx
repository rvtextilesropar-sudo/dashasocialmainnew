import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { apiFetch } from './services/api';
import { GeoLocation } from './types/studio';
import { LoginPage } from './pages/LoginPage';

function isDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk/i.test(msg);
}

function attemptGuardedChunkReload(): boolean {
  try {
    const key = 'dashamarg_chunk_reload_at';
    const last = Number(window.sessionStorage.getItem(key) || '0');
    if (Date.now() - last > 15_000) {
      window.sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err) || attempt === 2) {
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
    if (isDynamicImportError(lastError) && attemptGuardedChunkReload()) {
      return new Promise<{ default: T }>(() => {});
    }
    throw lastError;
  });
}

const StudioLayout = lazyWithRetry(() =>
  import('./layouts/StudioLayout').then((m) => ({ default: m.StudioLayout }))
);
const OverviewPage = lazyWithRetry(() =>
  import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const PanchangPage = lazyWithRetry(() =>
  import('./pages/PanchangPage').then((m) => ({ default: m.PanchangPage }))
);
const RashifalPage = lazyWithRetry(() =>
  import('./pages/RashifalPage').then((m) => ({ default: m.RashifalPage }))
);
const NumerologyPage = lazyWithRetry(() =>
  import('./pages/NumerologyPage').then((m) => ({ default: m.NumerologyPage }))
);
const ScriptStudioPage = lazyWithRetry(() =>
  import('./pages/ScriptStudioPage').then((m) => ({ default: m.ScriptStudioPage }))
);
const VideoStudioPage = lazyWithRetry(() =>
  import('./pages/VideoStudioPage').then((m) => ({ default: m.VideoStudioPage }))
);
const VoiceStudioPage = lazyWithRetry(() =>
  import('./pages/VoiceStudioPage').then((m) => ({ default: m.VoiceStudioPage }))
);
const CreativeStudioPage = lazyWithRetry(() =>
  import('./pages/CreativeStudioPage').then((m) => ({ default: m.CreativeStudioPage }))
);
const CarouselStudioPage = lazyWithRetry(() =>
  import('./pages/CarouselStudioPage').then((m) => ({ default: m.CarouselStudioPage }))
);
const CalendarPage = lazyWithRetry(() =>
  import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage }))
);
const PhraseBankPage = lazyWithRetry(() =>
  import('./pages/PhraseBankPage').then((m) => ({ default: m.PhraseBankPage }))
);
const SettingsPage = lazyWithRetry(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const SocialAutomationPage = lazyWithRetry(() =>
  import('./pages/SocialAutomationPage').then((m) => ({ default: m.SocialAutomationPage }))
);
const AutomationSimulatorPage = lazyWithRetry(() =>
  import('./pages/AutomationSimulatorPage').then((m) => ({ default: m.AutomationSimulatorPage }))
);
const AutomationConsolePage = lazyWithRetry(() =>
  import('./pages/AutomationConsolePage').then((m) => ({ default: m.AutomationConsolePage }))
);
const TestLabPage = lazyWithRetry(() =>
  import('./pages/TestLabPage').then((m) => ({ default: m.TestLabPage }))
);
const DataBankPage = lazyWithRetry(() =>
  import('./pages/DataBankPage').then((m) => ({ default: m.DataBankPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function getDefaultIndiaDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string; isChunkError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error) {
    const isChunkError = isDynamicImportError(error);
    return {
      hasError: true,
      isChunkError,
      message: isChunkError
        ? 'A studio module was updated or temporarily unavailable during reload.'
        : error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error) {
    if (isDynamicImportError(error)) {
      attemptGuardedChunkReload();
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F4EFE4] text-[#1C1915]">
          <div className="w-full max-w-md bg-white border border-[#C6A45B]/45 rounded-xl p-6 text-center space-y-4">
            <h2 className="font-display text-xl font-semibold">
              {this.state.isChunkError ? 'Studio Refresh Required' : 'Studio Render Error'}
            </h2>
            <p className="text-xs text-[#6E6557]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] font-semibold text-xs transition-colors"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const StudioLoadingScreen: React.FC<{ label?: string; onContinue?: () => void }> = ({
  label = 'Initializing Dashamarg Studio...',
  onContinue,
}) => {
  const [showFallback, setShowFallback] = useState(false);

  useEffect(() => {
    if (!onContinue) return;
    const t = window.setTimeout(() => setShowFallback(true), 2_500);
    return () => window.clearTimeout(t);
  }, [onContinue]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-[#F4EFE4] text-sm text-[#9A7225] p-6">
      <div>{label}</div>
      {showFallback && onContinue && (
        <button
          type="button"
          onClick={onContinue}
          className="px-4 py-2 rounded-lg bg-white border border-[#C6A45B]/45 text-xs font-medium text-[#1C1915] hover:bg-[#EFE9DC] transition-colors"
        >
          Continue to Sign In
        </button>
      )}
    </div>
  );
};

const StudioShell: React.FC = () => {
  const { user, loading, bypassLoading } = useAuth();
  const [selectedDate, setSelectedDate] = useState<string>(getDefaultIndiaDate);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('ludhiana-in');

  const { data: locData } = useQuery({
    queryKey: ['locations'],
    enabled: Boolean(user),
    queryFn: () => apiFetch<{ locations: GeoLocation[] }>('/locations'),
  });

  useEffect(() => {
    if (locData?.locations?.length) {
      const def = locData.locations.find((l) => l.is_default === 1) || locData.locations[0];
      if (def && !locData.locations.some((l) => l.id === selectedLocationId)) {
        setSelectedLocationId(def.id);
      }
    }
  }, [locData, selectedLocationId]);

  if (loading) {
    return <StudioLoadingScreen onContinue={bypassLoading} />;
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <Suspense fallback={<StudioLoadingScreen label="Loading Studio Workspace..." />}>
      <StudioLayout
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        selectedLocationId={selectedLocationId}
        onLocationChange={setSelectedLocationId}
        locations={locData?.locations || []}
      >
        <Suspense
          fallback={
            <div className="py-24 flex flex-col items-center justify-center gap-3 bg-[#F4EFE4]/50 rounded-2xl border border-[#C6A45B]/25 my-6">
              <div className="h-7 w-7 rounded-full border-2 border-[#9A7225] border-t-transparent animate-spin" />
              <div className="text-xs font-medium text-[#9A7225] tracking-wide">Loading studio module...</div>
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<OverviewPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/panchang" element={<PanchangPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/rashifal" element={<RashifalPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/numerology" element={<NumerologyPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/scripts" element={<ScriptStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/design-studio" element={<Navigate to="/videos" replace />} />
            <Route path="/videos" element={<VideoStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/carousel-studio" element={<CarouselStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/social" element={<SocialAutomationPage />} />
            <Route path="/automation-preview" element={<AutomationSimulatorPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/automation-console" element={<AutomationConsolePage selectedDate={selectedDate} />} />
            <Route path="/voice" element={<VoiceStudioPage />} />
            <Route path="/creatives" element={<CreativeStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/data-bank" element={<DataBankPage />} />
            <Route path="/test-lab" element={<TestLabPage />} />
            <Route path="/calendar" element={<CalendarPage onSelectDate={setSelectedDate} selectedLocationId={selectedLocationId} />} />
            <Route path="/phrases" element={<PhraseBankPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </StudioLayout>
    </Suspense>
  );
};

export default function App() {
  return (
    <StudioErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <StudioShell />
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </StudioErrorBoundary>
  );
}
