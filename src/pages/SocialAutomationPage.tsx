import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch, buildMediaUrl } from '../services/api';
import { TEMPLATE_LIST, VideoTemplateId } from '../shared/videoDesignSystem';

type SocialPlatform = 'youtube' | 'instagram' | 'facebook' | 'twitter';
type LanguageScope = 'hi' | 'en' | 'common';
type ContentType = 'panchang' | 'rashifal' | 'numerology' | 'knowledge';
type MediaFormat = 'video' | 'carousel' | 'image';

interface SocialProfile {
  id: number;
  platform: SocialPlatform;
  accountLabel: string;
  handle: string;
  languageScope: LanguageScope;
  contentTypes: ContentType[];
  allowedFormats: MediaFormat[];
  configured: boolean;
  dailyCap: number;
  minIntervalMinutes: number;
  windowStartIst: string;
  windowEndIst: string;
  jitterMinutes: number;
  defaultFormat: 'vertical' | 'landscape' | 'square';
  isEnabled: boolean;
  isPausedByHealth: boolean;
  lastError: string | null;
  postsLast24h: number;
  healthStatus: 'healthy' | 'warning' | 'paused' | 'unconfigured';
}

interface AutopilotConfig {
  enabled: boolean;
  emergencyStop: boolean;
  dryRun: boolean;
  requireManualApproval: boolean;
  windowStartIst: string;
  windowEndIst: string;
  generationLeadTimeIst: string;
  autoGenerateVideos: boolean;
  autoGenerateCarousels: boolean;
  autoGenerateImages: boolean;
  enabledLanguages: LanguageScope[];
  enabledContentTypes: ContentType[];
  signMode: 'top3' | 'all12' | 'triple4' | 'none';
  ttsMode: 'local_only' | 'hybrid' | 'cloud_allowed';
  youtubeDailyQuotaLimit: number;
}

interface SandboxResult {
  deck: {
    id: number;
    deckKey: string;
    date: string;
    mediaType: 'image' | 'carousel';
    contentType: ContentType;
    language: LanguageScope;
    title: string;
    caption: string;
    hashtags: string;
    slideCount: number;
  };
  usedSamplePlan: boolean;
  hasRealAccounts: boolean;
  schedulePreview: Array<{
    label: string;
    platform: string;
    language: string;
    istTimeDisplay: string;
    dateIst: string;
    isSample: boolean;
  }>;
  checks: Array<{
    id: string;
    title: string;
    ok: boolean;
    detail: string;
  }>;
}

interface CalendarQueueItem {
  id: number;
  account_label: string | null;
  language_scope: string | null;
  platform: SocialPlatform;
  media_type: string | null;
  title: string;
  status: string;
  approval_status: string | null;
  dry_run: number | null;
  scheduledDateIstResolved: string;
  scheduledTimeIst: string;
  remote_url: string | null;
  error_message: string | null;
}

interface AutomationLogRow {
  id: number;
  level: 'info' | 'warn' | 'error';
  category: string;
  message: string;
  created_at: string;
}

interface EphemerisStatus {
  activeBackend: string;
  licenseNotice: string;
  validationNotes: string;
}

interface YouTubeQuotaStatus {
  unitsUsed: number;
  dailyLimit: number;
  uploadsCount: number;
  remainingUploads: number;
}

const PLATFORM_NAMES: Record<SocialPlatform, string> = {
  instagram: 'Instagram',
  youtube: 'YouTube',
  facebook: 'Facebook Page',
  twitter: 'X (Twitter)',
};

const PLATFORM_HELP: Record<SocialPlatform, string> = {
  instagram: 'Needs an Instagram Professional account linked to a Facebook Page.',
  youtube: 'Connect using Google Cloud OAuth credentials for your YouTube channel.',
  facebook: 'Use your Facebook Page ID and long-lived Page Access Token.',
  twitter: 'Paste your X Developer App OAuth 1.0a keys (Consumer + Access Token).',
};

const CREDENTIAL_FIELDS: Record<SocialPlatform, Array<{ key: string; label: string; secret?: boolean }>> = {
  instagram: [
    { key: 'igUserId', label: 'Instagram Account ID' },
    { key: 'accessToken', label: 'Access Token', secret: true },
  ],
  youtube: [
    { key: 'clientId', label: 'Client ID' },
    { key: 'clientSecret', label: 'Client Secret', secret: true },
    { key: 'refreshToken', label: 'Refresh Token', secret: true },
  ],
  facebook: [
    { key: 'pageId', label: 'Facebook Page ID' },
    { key: 'pageAccessToken', label: 'Page Access Token', secret: true },
  ],
  twitter: [
    { key: 'apiKey', label: 'API Key', secret: true },
    { key: 'apiSecret', label: 'API Secret', secret: true },
    { key: 'accessToken', label: 'Access Token', secret: true },
    { key: 'accessTokenSecret', label: 'Access Token Secret', secret: true },
  ],
};

const LANG_LABELS: Record<LanguageScope, string> = {
  hi: 'Hindi',
  en: 'English',
  common: 'Both (HI + EN)',
};

const TOPIC_LABELS: Record<ContentType, string> = {
  panchang: 'Daily Panchang',
  rashifal: 'Daily Rashifal',
  numerology: 'Daily Numerology',
  knowledge: 'Astrology Knowledge',
};

const FORMAT_LABELS: Record<MediaFormat, string> = {
  carousel: 'Swipe Carousel',
  image: 'Single Image',
  video: 'Video / Reel',
};


function formatTime12h(hhmm: string): string {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return hhmm;
  const h = Number(parts[0]);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${parts[1]} ${ampm}`;
}

export const SocialAutomationPage: React.FC = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'test' | 'accounts' | 'schedule' | 'queue'>('test');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Test First (Sandbox) state
  const [testTopic, setTestTopic] = useState<ContentType>('panchang');
  const [testMedia, setTestMedia] = useState<'carousel' | 'image'>('carousel');
  const [testLang, setTestLang] = useState<LanguageScope>('hi');
  const [testTheme, setTestTheme] = useState<VideoTemplateId>('vedic_broadcast_reel');
  const [sandbox, setSandbox] = useState<SandboxResult | null>(null);
  const [sandboxSlide, setSandboxSlide] = useState(1);

  // Add/Edit Account modal state
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [aPlatform, setAPlatform] = useState<SocialPlatform>('instagram');
  const [aLabel, setALabel] = useState('');
  const [aHandle, setAHandle] = useState('');
  const [aLang, setALang] = useState<LanguageScope>('hi');
  const [aTopics, setATopics] = useState<ContentType[]>(['panchang', 'rashifal', 'numerology', 'knowledge']);
  const [aFormats, setAFormats] = useState<MediaFormat[]>(['carousel', 'image', 'video']);
  const [aDailyCap, setADailyCap] = useState(4);
  const [aGapMinutes, setAGapMinutes] = useState(60);
  const [aEnabled, setAEnabled] = useState(true);
  const [aCreds, setACreds] = useState<Record<string, string>>({});
  const [showAdvancedAccount, setShowAdvancedAccount] = useState(false);

  // Schedule & Safety state
  const [draftConfig, setDraftConfig] = useState<AutopilotConfig | null>(null);
  const [showTechnical, setShowTechnical] = useState(false);
  const [validationMsg, setValidationMsg] = useState<string | null>(null);

  // Queue filter state
  const [queueFilter, setQueueFilter] = useState<'waiting' | 'all' | 'history'>('waiting');

  const { data: autopilotData } = useQuery({
    queryKey: ['autopilot-config'],
    queryFn: () =>
      apiFetch<{
        config: AutopilotConfig;
        youtubeQuota: YouTubeQuotaStatus;
        ephemeris: EphemerisStatus;
        encryptionKeyEphemeral: boolean;
        publicAppUrlConfigured: boolean;
      }>('/autopilot/config'),
  });

  const { data: profilesData } = useQuery({
    queryKey: ['social-profiles'],
    queryFn: () => apiFetch<{ profiles: SocialProfile[]; youtubeQuota: YouTubeQuotaStatus }>('/social/profiles'),
  });

  const { data: calendarData } = useQuery({
    queryKey: ['autopilot-calendar'],
    queryFn: () => apiFetch<{ items: CalendarQueueItem[] }>('/autopilot/calendar'),
    refetchInterval: 15000,
  });

  const { data: logsData } = useQuery({
    queryKey: ['autopilot-logs'],
    queryFn: () => apiFetch<{ logs: AutomationLogRow[] }>('/autopilot/logs?limit=60'),
    enabled: tab === 'queue',
  });

  useEffect(() => {
    if (autopilotData?.config && !draftConfig) {
      setDraftConfig(autopilotData.config);
    }
  }, [autopilotData, draftConfig]);

  const activeConfig = draftConfig || autopilotData?.config;
  const profiles = profilesData?.profiles || [];
  const queueItems = calendarData?.items || [];
  const quota = autopilotData?.youtubeQuota || profilesData?.youtubeQuota;

  const waitingItems = useMemo(
    () => queueItems.filter((i) => i.status === 'SCHEDULED' && i.approval_status === 'pending_review'),
    [queueItems]
  );

  const toggleItem = <T extends string>(arr: T[], item: T): T[] =>
    arr.includes(item) ? (arr.length > 1 ? arr.filter((x) => x !== item) : arr) : [...arr, item];

  const handleRunTestPreview = async () => {
    setBusy('test_run');
    setNotice(null);
    setSandboxSlide(1);
    try {
      const res = await apiFetch<SandboxResult>('/autopilot/test-run', {
        method: 'POST',
        body: JSON.stringify({
          contentType: testTopic,
          mediaType: testMedia,
          language: testLang,
          themeId: testTheme,
        }),
      });
      setSandbox(res);
      setNotice({
        ok: true,
        text: 'Practice preview ready. Nothing was posted to any social account.',
      });
      queryClient.invalidateQueries({ queryKey: ['carousels'] });
      queryClient.invalidateQueries({ queryKey: ['autopilot-logs'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not create test preview.' });
    } finally {
      setBusy(null);
    }
  };

  const openNewAccount = (platform: SocialPlatform = 'instagram') => {
    setEditingId(null);
    setAPlatform(platform);
    setALabel('');
    setAHandle('');
    setALang('hi');
    setATopics(['panchang', 'rashifal', 'numerology', 'knowledge']);
    setAFormats(platform === 'youtube' ? ['video'] : ['carousel', 'image', 'video']);
    setADailyCap(platform === 'youtube' ? 3 : 5);
    setAGapMinutes(60);
    setAEnabled(true);
    setACreds({});
    setShowAdvancedAccount(false);
    setShowAccountModal(true);
  };

  const openEditAccount = (p: SocialProfile) => {
    setEditingId(p.id);
    setAPlatform(p.platform);
    setALabel(p.accountLabel);
    setAHandle(p.handle);
    setALang(p.languageScope);
    setATopics(p.contentTypes);
    setAFormats(p.allowedFormats);
    setADailyCap(p.dailyCap);
    setAGapMinutes(p.minIntervalMinutes);
    setAEnabled(p.isEnabled);
    setACreds({});
    setShowAdvancedAccount(false);
    setShowAccountModal(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save_account');
    setNotice(null);
    try {
      const payload = {
        platform: aPlatform,
        accountLabel: aLabel.trim(),
        handle: aHandle.trim(),
        languageScope: aLang,
        contentTypes: aTopics,
        allowedFormats: aFormats,
        credentials: Object.keys(aCreds).length ? aCreds : undefined,
        dailyCap: aDailyCap,
        minIntervalMinutes: aGapMinutes,
        windowStartIst: activeConfig?.windowStartIst || '06:00',
        windowEndIst: activeConfig?.windowEndIst || '20:00',
        jitterMinutes: 8,
        defaultFormat: 'vertical',
        isEnabled: aEnabled,
        tosComplianceAck: true,
      };
      if (editingId) {
        await apiFetch(`/social/profiles/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/social/profiles', { method: 'POST', body: JSON.stringify(payload) });
      }
      setShowAccountModal(false);
      setNotice({ ok: true, text: `Saved ${aLabel.trim()} to your account list.` });
      queryClient.invalidateQueries({ queryKey: ['social-profiles'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not save account.' });
    } finally {
      setBusy(null);
    }
  };

  const handleAccountAction = async (id: number, action: 'test' | 'delete' | 'reset-health') => {
    setBusy(`${action}_${id}`);
    setNotice(null);
    try {
      if (action === 'delete') {
        await apiFetch(`/social/profiles/${id}`, { method: 'DELETE' });
        setNotice({ ok: true, text: 'Account removed.' });
      } else if (action === 'reset-health') {
        await apiFetch(`/social/profiles/${id}/reset-health`, { method: 'POST' });
        setNotice({ ok: true, text: 'Account resumed.' });
      } else {
        const res = await apiFetch<{ ok: boolean; details: string }>(`/social/profiles/${id}/test`, { method: 'POST' });
        setNotice({ ok: res.ok, text: res.details });
      }
      queryClient.invalidateQueries({ queryKey: ['social-profiles'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleSaveSchedule = async () => {
    if (!activeConfig) return;
    setBusy('save_schedule');
    setNotice(null);
    try {
      const res = await apiFetch<{ config: AutopilotConfig }>('/autopilot/config', {
        method: 'PATCH',
        body: JSON.stringify(activeConfig),
      });
      setDraftConfig(res.config);
      setNotice({ ok: true, text: 'Schedule and safety preferences saved.' });
      queryClient.invalidateQueries({ queryKey: ['autopilot-config'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not save settings.' });
    } finally {
      setBusy(null);
    }
  };

  const handleEmergencyToggle = async (stop: boolean) => {
    setBusy('stop');
    setNotice(null);
    try {
      const res = await apiFetch<{ config: AutopilotConfig }>('/autopilot/emergency-stop', {
        method: 'POST',
        body: JSON.stringify({ active: stop }),
      });
      setDraftConfig(res.config);
      setNotice({
        ok: !stop,
        text: stop
          ? 'All automated posting is stopped right now.'
          : 'Pause lifted. Posting only happens if you turn Auto-Posting On.',
      });
      queryClient.invalidateQueries({ queryKey: ['autopilot-config'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not update stop state.' });
    } finally {
      setBusy(null);
    }
  };

  const handleQueueDecision = async (id: number, decision: 'approved' | 'rejected' | 'cancel') => {
    try {
      if (decision === 'cancel') {
        await apiFetch(`/social/queue/${id}/cancel`, { method: 'POST' });
      } else {
        await apiFetch(`/social/queue/${id}/approval`, {
          method: 'POST',
          body: JSON.stringify({ approvalStatus: decision }),
        });
      }
      queryClient.invalidateQueries({ queryKey: ['autopilot-calendar'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not update item.' });
    }
  };

  const handleApproveAll = async () => {
    const res = await apiFetch<{ approvedCount: number }>('/social/queue/bulk-approve', { method: 'POST' });
    setNotice({ ok: true, text: `Approved ${res.approvedCount} waiting post(s).` });
    queryClient.invalidateQueries({ queryKey: ['autopilot-calendar'] });
  };

  const handleCheckAstrology = async () => {
    setBusy('astro_check');
    try {
      const res = await apiFetch<{ validation: { lahiriAyanamsaAstroEngine: number; status: string } }>(
        '/autopilot/ephemeris-validate',
        { method: 'POST' }
      );
      setValidationMsg(
        res.validation.status === 'swisseph_verified'
          ? `Verified against Swiss Ephemeris (Lahiri ${res.validation.lahiriAyanamsaAstroEngine}°).`
          : `Validated with Lahiri Chitrapaksha (${res.validation.lahiriAyanamsaAstroEngine}°).`
      );
    } catch {
      setValidationMsg('Could not run validation right now.');
    } finally {
      setBusy(null);
    }
  };

  const statusLine = activeConfig?.emergencyStop
    ? 'Stopped'
    : activeConfig?.enabled
      ? activeConfig.dryRun
        ? 'Running in Practice Mode'
        : 'Posting Live'
      : 'Paused — safe to explore';

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-12">
      {/* Calm Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#C6A45B]/35 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs text-[#9A7225]">
            Daily Auto-Post · {statusLine}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1915] tracking-tight">
            Automate your daily posts safely
          </h1>
          <p className="text-sm text-[#4A4236] max-w-2xl">
            Try a free practice preview first. Connect your accounts only when you love how the posts look.
          </p>
        </div>

        {isAdmin && activeConfig?.enabled && !activeConfig?.emergencyStop && (
          <button
            type="button"
            disabled={busy === 'stop'}
            onClick={() => handleEmergencyToggle(true)}
            className="inline-flex items-center gap-2 py-2.5 px-4 rounded-lg border border-red-500/45 text-red-800 hover:bg-red-50 text-xs font-medium shrink-0"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Stop all posting</span>
          </button>
        )}
        {isAdmin && activeConfig?.emergencyStop && (
          <button
            type="button"
            disabled={busy === 'stop'}
            onClick={() => handleEmergencyToggle(false)}
            className="inline-flex items-center gap-2 py-2.5 px-4 rounded-lg bg-[#D99B32] text-[#1C1915] text-xs font-semibold shrink-0"
          >
            <span>Resume from stop</span>
          </button>
        )}
      </header>

      {/* Simple 3-Step Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-[#C6A45B]/35 pb-6 text-sm">
        <button
          type="button"
          onClick={() => setTab('test')}
          className="text-left group space-y-1 focus:outline-none"
        >
          <div className={`text-xs font-medium ${tab === 'test' ? 'text-[#9A7225]' : 'text-[#6E6557]'}`}>
            Step 1
          </div>
          <div className={`font-medium ${tab === 'test' ? 'text-[#1C1915]' : 'text-[#4A4236] group-hover:text-[#1C1915]'}`}>
            Test safely first
          </div>
          <p className="text-xs text-[#6E6557] leading-relaxed">
            Preview real slides and a daily timeline without connecting any account.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('accounts')}
          className="text-left group space-y-1 focus:outline-none"
        >
          <div className={`text-xs font-medium ${tab === 'accounts' ? 'text-[#9A7225]' : 'text-[#6E6557]'}`}>
            Step 2
          </div>
          <div className={`font-medium ${tab === 'accounts' ? 'text-[#1C1915]' : 'text-[#4A4236] group-hover:text-[#1C1915]'}`}>
            Connect your accounts ({profiles.length})
          </div>
          <p className="text-xs text-[#6E6557] leading-relaxed">
            Add Hindi, English, or bilingual pages for Instagram, YouTube, Facebook, and X.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('schedule')}
          className="text-left group space-y-1 focus:outline-none"
        >
          <div className={`text-xs font-medium ${tab === 'schedule' ? 'text-[#9A7225]' : 'text-[#6E6557]'}`}>
            Step 3
          </div>
          <div className={`font-medium ${tab === 'schedule' ? 'text-[#1C1915]' : 'text-[#4A4236] group-hover:text-[#1C1915]'}`}>
            Set hours & go live
          </div>
          <p className="text-xs text-[#6E6557] leading-relaxed">
            Choose 6:00 AM – 8:00 PM India time and whether posts wait for your approval.
          </p>
        </button>
      </div>

      {/* Segmented Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white rounded-lg w-fit">
        {[
          { id: 'test', label: 'Test First' },
          { id: 'accounts', label: `My Accounts (${profiles.length})` },
          { id: 'schedule', label: 'Schedule & Safety' },
          { id: 'queue', label: waitingItems.length > 0 ? `Review & History (${waitingItems.length})` : 'Review & History' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#EFE9DC] text-[#1C1915]'
                : 'text-[#6E6557] hover:text-[#1C1915]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-lg text-sm border ${
            notice.ok
              ? 'bg-[#EBF5F0] border-[#C6A45B]/45 text-[#1C1915]'
              : 'bg-red-50 border-red-500/35 text-red-800'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: TEST FIRST (SANDBOX) */}
      {tab === 'test' && (
        <section className="space-y-8">
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-semibold text-[#1C1915]">Practice Preview</h2>
                <p className="text-sm text-[#6E6557] mt-1">
                  Pick a sample post below. We will build the real slides and show exactly when and where it would post — with zero risk.
                </p>
              </div>
              <span className="text-xs text-[#9A7225] shrink-0">100% safe · No live posting</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-2">
                <label className="text-xs text-[#4A4236]">What to test</label>
                <select
                  value={testTopic}
                  onChange={(e) => setTestTopic(e.target.value as ContentType)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915] focus:outline-none focus:border-[#C6A45B]"
                >
                  <option value="panchang">Daily Panchang</option>
                  <option value="rashifal">Daily Rashifal</option>
                  <option value="numerology">Daily Numerology</option>
                  <option value="knowledge">Astrology Knowledge</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-[#4A4236]">Post type</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['carousel', 'image'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTestMedia(m)}
                      className={`py-2.5 px-3 rounded-lg text-xs font-medium border transition-colors ${
                        testMedia === m
                          ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                          : 'bg-[#F4EFE4] border-[#C6A45B]/45 text-[#6E6557] hover:text-[#1C1915]'
                      }`}
                    >
                      {m === 'carousel' ? 'Carousel' : 'Single Image'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-[#4A4236]">Language</label>
                <select
                  value={testLang}
                  onChange={(e) => setTestLang(e.target.value as LanguageScope)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915] focus:outline-none focus:border-[#C6A45B]"
                >
                  <option value="hi">Hindi</option>
                  <option value="en">English</option>
                  <option value="common">Both (Hindi + English)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#4A4236]">
                  Design template (all 16 Video Studio styles)
                </label>
                <span className="text-[11px] text-[#9A7225]">
                  {TEMPLATE_LIST.find((t) => t.id === testTheme)?.name || 'Broadcast Gold'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 max-h-52 overflow-y-auto pr-1">
                {TEMPLATE_LIST.map((tpl) => {
                  const active = testTheme === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setTestTheme(tpl.id)}
                      title={`${tpl.name} · ${tpl.deityName}`}
                      className={`text-left rounded-lg p-2 border transition-all ${
                        active
                          ? 'bg-[#EFE9DC] border-[#D99B32] ring-1 ring-[#D99B32]/60'
                          : 'bg-[#F8F5EE] border-[#C6A45B]/25 hover:border-[#C6A45B]/65 hover:bg-[#EFE9DC]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="text-[10px] font-mono text-[#6E6557]">{tpl.code}</span>
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${
                            tpl.colors.isLightTheme
                              ? 'bg-[#FFFFFF] text-[#7A591A] border border-[#C6A45B]/35'
                              : 'bg-[#1C1915] text-[#F0CF82]'
                          }`}
                        >
                          {tpl.colors.isLightTheme ? 'Light' : 'Gold'}
                        </span>
                      </div>
                      <div className="flex h-3 rounded overflow-hidden border border-black/10 mb-1.5">
                        <span className="flex-1" style={{ backgroundColor: tpl.colors.bgPrimary }} />
                        <span className="flex-1" style={{ backgroundColor: tpl.colors.badgeBg }} />
                        <span className="flex-1" style={{ backgroundColor: tpl.colors.accent }} />
                      </div>
                      <div className="text-[11px] font-medium text-[#1C1915] leading-tight truncate">
                        {tpl.deityName}
                      </div>
                      <div className="text-[10px] text-[#6E6557] leading-tight truncate">
                        {tpl.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={busy === 'test_run'}
                onClick={handleRunTestPreview}
                className="inline-flex items-center gap-2 py-3 px-6 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {busy === 'test_run' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                <span>{busy === 'test_run' ? 'Creating preview...' : 'Run free test preview'}</span>
              </button>
              <span className="text-xs text-[#6E6557]">Takes about 2–4 seconds. Uses today’s real astrology data.</span>
            </div>
          </div>

          {/* Sandbox Results: Real Visual Preview + Safety Checklist + Timeline */}
          {sandbox && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Real Social Post Mockup */}
              <div className="lg:col-span-5 bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between border-b border-[#C6A45B]/35 text-xs">
                  <span className="font-medium text-[#1C1915]">
                    {sandbox.schedulePreview[0]?.label || 'Social Post Preview'}
                  </span>
                  <span className="text-[#6E6557]">
                    Slide {sandboxSlide} of {sandbox.deck.slideCount}
                  </span>
                </div>

                <div className="relative bg-[#F4EFE4] aspect-[4/5] flex items-center justify-center">
                  <img
                    src={buildMediaUrl(`/carousels/${encodeURIComponent(sandbox.deck.deckKey)}/slide/${sandboxSlide}`)}
                    alt={`${sandbox.deck.title} slide ${sandboxSlide}`}
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                  {sandbox.deck.slideCount > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSandboxSlide((s) => (s <= 1 ? sandbox.deck.slideCount : s - 1))
                        }
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 text-[#1C1915] flex items-center justify-center hover:bg-white shadow-md border border-[#C6A45B]/30"
                        aria-label="Previous slide"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSandboxSlide((s) => (s >= sandbox.deck.slideCount ? 1 : s + 1))
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 text-[#1C1915] flex items-center justify-center hover:bg-white shadow-md border border-[#C6A45B]/30"
                        aria-label="Next slide"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                <div className="p-4 space-y-2 text-xs leading-relaxed">
                  <div className="font-medium text-[#1C1915]">{sandbox.deck.title}</div>
                  <p className="text-[#4A4236]">{sandbox.deck.caption}</p>
                  <p className="text-[#6E6557]">{sandbox.deck.hashtags}</p>
                </div>
              </div>

              {/* Right: Plain-English Safety Results & Daily IST Timeline */}
              <div className="lg:col-span-7 space-y-8">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold text-[#1C1915]">Safety check results</h3>
                  <div className="divide-y divide-[#C6A45B]/25 border-t border-b border-[#C6A45B]/35">
                    {sandbox.checks.map((chk) => (
                      <div key={chk.id} className="py-3.5 flex items-start justify-between gap-4">
                        <div className="space-y-0.5">
                          <div className="text-sm font-medium text-[#1C1915]">{chk.title}</div>
                          <div className="text-xs text-[#6E6557]">{chk.detail}</div>
                        </div>
                        <span className={`text-xs font-medium shrink-0 ${chk.ok ? 'text-emerald-700' : 'text-amber-800'}`}>
                          {chk.ok ? 'Passed' : 'Needs attention'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <h3 className="text-lg font-semibold text-[#1C1915]">Planned posting timeline</h3>
                    <span className="text-xs text-[#6E6557]">
                      {sandbox.usedSamplePlan
                        ? 'Example accounts shown — connect your real ones in Step 2'
                        : 'Matched to your connected accounts'}
                    </span>
                  </div>

                  {sandbox.schedulePreview.length === 0 ? (
                    <p className="text-sm text-[#6E6557]">
                      None of your connected accounts are set to receive {LANG_LABELS[testLang]} {TOPIC_LABELS[testTopic]} posts yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#C6A45B]/25 border-t border-b border-[#C6A45B]/35">
                      {sandbox.schedulePreview.map((slot, idx) => (
                        <div key={idx} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                          <div>
                            <div className="text-[#1C1915] font-medium">{slot.label}</div>
                            <div className="text-xs text-[#6E6557]">
                              {PLATFORM_NAMES[slot.platform as SocialPlatform] || slot.platform} · {LANG_LABELS[slot.language as LanguageScope] || slot.language}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums text-xs text-[#9A7225] shrink-0">
                            {slot.istTimeDisplay}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setTab('accounts')}
                    className="inline-flex items-center gap-2 py-2.5 px-5 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/35 text-[#1C1915] text-sm font-medium"
                  >
                    <span>Looks good — connect real accounts</span>
                    <ArrowRight className="h-4 w-4 text-[#9A7225]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('schedule')}
                    className="text-xs text-[#4A4236] hover:text-[#1C1915] underline underline-offset-4"
                  >
                    Adjust posting hours
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: MY ACCOUNTS */}
      {tab === 'accounts' && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[#1C1915]">Your social accounts</h2>
              <p className="text-sm text-[#6E6557] mt-1">
                Connect as many accounts as you need. Assign each one its language and topics.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => openNewAccount('instagram')}
                className="inline-flex items-center gap-2 py-2.5 px-4 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Add account</span>
              </button>
            )}
          </div>

          {profiles.length === 0 ? (
            <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-8 space-y-6">
              <div className="space-y-1 max-w-xl">
                <h3 className="text-base font-medium text-[#1C1915]">No accounts connected yet</h3>
                <p className="text-sm text-[#6E6557]">
                  Choose a platform below to add your first account. We use official APIs only — your password is never asked for.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {(['instagram', 'youtube', 'facebook', 'twitter'] as SocialPlatform[]).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => openNewAccount(plat)}
                    className="p-4 rounded-xl bg-[#F4EFE4] border border-[#C6A45B]/45 hover:border-[#C6A45B]/60 text-left space-y-1.5 transition-colors disabled:opacity-60"
                  >
                    <div className="text-sm font-semibold text-[#1C1915]">{PLATFORM_NAMES[plat]}</div>
                    <p className="text-xs text-[#6E6557] leading-relaxed">
                      {plat === 'instagram'
                        ? 'Reels, single posts, and swipe carousels'
                        : plat === 'youtube'
                          ? 'Shorts and daily video channels'
                          : plat === 'facebook'
                            ? 'Page photos, carousels, and videos'
                            : 'Daily tweets with images or video'}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#C6A45B]/25 border-t border-b border-[#C6A45B]/35">
              {profiles.map((p) => {
                const statusText = p.isPausedByHealth
                  ? 'Paused after errors'
                  : !p.configured
                    ? 'Needs API keys'
                    : p.isEnabled
                      ? 'Ready'
                      : 'Turned off';
                return (
                  <div key={p.id} className="py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-base font-medium text-[#1C1915]">{p.accountLabel}</span>
                        <span className="text-xs text-[#9A7225]">{PLATFORM_NAMES[p.platform]}</span>
                        <span className="text-xs text-[#6E6557]">· {LANG_LABELS[p.languageScope]}</span>
                        {p.handle && <span className="text-xs text-[#6E6557]">· {p.handle}</span>}
                      </div>
                      <div className="text-xs text-[#6E6557]">
                        {statusText} · Max {p.dailyCap} posts/day ({p.postsLast24h} sent in last 24h) · Posts: {p.allowedFormats.map((f) => FORMAT_LABELS[f]).join(', ')}
                      </div>
                      {p.lastError && <div className="text-xs text-amber-800 pt-1">{p.lastError}</div>}
                    </div>

                    {isAdmin && (
                      <div className="flex items-center gap-3 text-xs shrink-0">
                        {p.isPausedByHealth && (
                          <button
                            type="button"
                            onClick={() => handleAccountAction(p.id, 'reset-health')}
                            className="text-emerald-700 hover:underline font-medium"
                          >
                            Resume
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!p.configured || busy === `test_${p.id}`}
                          onClick={() => handleAccountAction(p.id, 'test')}
                          className="py-1.5 px-3 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/35 text-[#1C1915] disabled:opacity-45"
                        >
                          {busy === `test_${p.id}` ? 'Testing...' : 'Test connection'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditAccount(p)}
                          className="text-[#4A4236] hover:text-[#1C1915]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAccountAction(p.id, 'delete')}
                          className="text-[#6E6557] hover:text-red-700"
                          aria-label="Remove account"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: SCHEDULE & SAFETY */}
      {tab === 'schedule' && activeConfig && (
        <section className="max-w-3xl space-y-8">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-[#1C1915]">Schedule & safety settings</h2>
            <p className="text-sm text-[#6E6557]">
              Keep Practice Mode on while you are testing. Turn it off only when your real accounts are ready.
            </p>
          </div>

          <div className="divide-y divide-[#C6A45B]/25 border-t border-b border-[#C6A45B]/35">
            <label className="py-5 flex items-center justify-between gap-6 cursor-pointer">
              <div className="space-y-0.5">
                <div className="text-sm font-medium text-[#1C1915]">Practice Mode (recommended first)</div>
                <div className="text-xs text-[#6E6557]">Simulates every post safely without publishing live.</div>
              </div>
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={activeConfig.dryRun}
                onChange={(e) => setDraftConfig({ ...activeConfig, dryRun: e.target.checked })}
                className="h-5 w-5 accent-[#D99B32] shrink-0"
              />
            </label>

            <label className="py-5 flex items-center justify-between gap-6 cursor-pointer">
              <div className="space-y-0.5">
                <div className="text-sm font-medium text-[#1C1915]">Review before posting</div>
                <div className="text-xs text-[#6E6557]">Every post waits in Review & History until you click Approve.</div>
              </div>
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={activeConfig.requireManualApproval}
                onChange={(e) => setDraftConfig({ ...activeConfig, requireManualApproval: e.target.checked })}
                className="h-5 w-5 accent-[#D99B32] shrink-0"
              />
            </label>

            <label className="py-5 flex items-center justify-between gap-6 cursor-pointer">
              <div className="space-y-0.5">
                <div className="text-sm font-medium text-[#1C1915]">Turn on daily auto-posting</div>
                <div className="text-xs text-[#6E6557]">Automatically prepares and schedules posts every day.</div>
              </div>
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={activeConfig.enabled}
                onChange={(e) => setDraftConfig({ ...activeConfig, enabled: e.target.checked })}
                className="h-5 w-5 accent-[#D99B32] shrink-0"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs text-[#4A4236]">Daily posting starts (India time)</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={activeConfig.windowStartIst}
                onChange={(e) => setDraftConfig({ ...activeConfig, windowStartIst: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg bg-white border border-[#C6A45B]/35 text-sm font-mono text-[#1C1915]"
              />
              <div className="text-xs text-[#6E6557]">{formatTime12h(activeConfig.windowStartIst)} IST</div>
            </div>
            <div className="space-y-2">
              <label className="text-xs text-[#4A4236]">Daily posting ends (India time)</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={activeConfig.windowEndIst}
                onChange={(e) => setDraftConfig({ ...activeConfig, windowEndIst: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg bg-white border border-[#C6A45B]/35 text-sm font-mono text-[#1C1915]"
              />
              <div className="text-xs text-[#6E6557]">{formatTime12h(activeConfig.windowEndIst)} IST</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="text-xs text-[#4A4236]">Languages to create each day</div>
              <div className="flex flex-wrap gap-2">
                {(['hi', 'en', 'common'] as LanguageScope[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() =>
                      setDraftConfig({ ...activeConfig, enabledLanguages: toggleItem(activeConfig.enabledLanguages, l) })
                    }
                    className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                      activeConfig.enabledLanguages.includes(l)
                        ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                        : 'bg-white border-[#C6A45B]/35 text-[#6E6557]'
                    }`}
                  >
                    {LANG_LABELS[l]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs text-[#4A4236]">Topics to include</div>
              <div className="flex flex-wrap gap-2">
                {(['panchang', 'rashifal', 'numerology', 'knowledge'] as ContentType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={!isAdmin}
                    onClick={() =>
                      setDraftConfig({
                        ...activeConfig,
                        enabledContentTypes: toggleItem(activeConfig.enabledContentTypes, t),
                      })
                    }
                    className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                      activeConfig.enabledContentTypes.includes(t)
                        ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                        : 'bg-white border-[#C6A45B]/35 text-[#6E6557]'
                    }`}
                  >
                    {TOPIC_LABELS[t].replace('Daily ', '').replace('Astrology ', '')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="pt-2">
              <button
                type="button"
                disabled={busy === 'save_schedule'}
                onClick={handleSaveSchedule}
                className="py-2.5 px-6 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-sm font-semibold disabled:opacity-50"
              >
                {busy === 'save_schedule' ? 'Saving...' : 'Save settings'}
              </button>
            </div>
          )}

          {/* Optional Technical Setup Drawer (Hidden by default so page stays calm!) */}
          <div className="pt-6 border-t border-[#C6A45B]/35">
            <button
              type="button"
              onClick={() => setShowTechnical((v) => !v)}
              className="flex items-center gap-2 text-xs text-[#6E6557] hover:text-[#1C1915]"
            >
              {showTechnical ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              <span>Advanced setup details (for VPS hosting)</span>
            </button>

            {showTechnical && (
              <div className="mt-4 space-y-4 text-xs text-[#4A4236] bg-white border border-[#C6A45B]/35 rounded-xl p-5">
                <div className="space-y-1">
                  <div className="font-medium text-[#1C1915]">Astrology calculation engine</div>
                  <p className="text-[#6E6557]">
                    Active: {autopilotData?.ephemeris.activeBackend} · {autopilotData?.ephemeris.validationNotes}
                  </p>
                  <button
                    type="button"
                    disabled={busy === 'astro_check'}
                    onClick={handleCheckAstrology}
                    className="mt-1 underline text-[#9A7225] hover:text-[#1C1915]"
                  >
                    {busy === 'astro_check' ? 'Checking...' : 'Check Lahiri calculation accuracy'}
                  </button>
                  {validationMsg && <div className="text-emerald-700">{validationMsg}</div>}
                </div>

                {quota && (
                  <div className="space-y-1 pt-3 border-t border-[#C6A45B]/45">
                    <div className="font-medium text-[#1C1915]">YouTube daily upload allowance</div>
                    <p className="text-[#6E6557] tabular-nums">
                      {quota.uploadsCount} upload(s) used today · About {quota.remainingUploads} remaining ({quota.unitsUsed} / {quota.dailyLimit} units).
                    </p>
                  </div>
                )}

                <div className="space-y-1 pt-3 border-t border-[#C6A45B]/45">
                  <div className="font-medium text-[#1C1915]">Server checklist for live posting</div>
                  <ul className="space-y-1 text-[#6E6557]">
                    <li>
                      Public HTTPS link (needed by Instagram): {autopilotData?.publicAppUrlConfigured ? 'Ready' : 'Set APP_URL on your server'}
                    </li>
                    <li>
                      Permanent encryption key: {!autopilotData?.encryptionKeyEphemeral ? 'Ready' : 'Set SOCIAL_CREDENTIALS_ENCRYPTION_KEY on your server'}
                    </li>
                  </ul>
                </div>

                <div className="space-y-1 pt-3 border-t border-[#C6A45B]/45">
                  <label className="block font-medium text-[#1C1915]">Voice mode for videos</label>
                  <select
                    disabled={!isAdmin}
                    value={activeConfig.ttsMode}
                    onChange={(e) => setDraftConfig({ ...activeConfig, ttsMode: e.target.value as AutopilotConfig['ttsMode'] })}
                    className="mt-1 px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-xs text-[#1C1915]"
                  >
                    <option value="local_only">Local voice only (no cloud TTS)</option>
                    <option value="hybrid">Hybrid (local preferred)</option>
                    <option value="cloud_allowed">Allow online TTS</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 4: REVIEW & HISTORY */}
      {tab === 'queue' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-sm border-b border-transparent">
              {[
                { id: 'waiting', label: `Waiting for review (${waitingItems.length})` },
                { id: 'all', label: `All scheduled (${queueItems.length})` },
                { id: 'history', label: 'Recent activity' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQueueFilter(f.id as typeof queueFilter)}
                  className={`pb-1 text-xs font-medium border-b-2 transition-colors ${
                    queueFilter === f.id
                      ? 'border-[#C6A45B] text-[#1C1915]'
                      : 'border-transparent text-[#6E6557] hover:text-[#1C1915]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {isAdmin && waitingItems.length > 0 && queueFilter !== 'history' && (
              <button
                type="button"
                onClick={handleApproveAll}
                className="py-2 px-4 rounded-lg bg-[#D99B32] text-[#1C1915] text-xs font-semibold"
              >
                Approve all ({waitingItems.length})
              </button>
            )}
          </div>

          {queueFilter === 'history' ? (
            <div className="divide-y divide-[#C6A45B]/25 border-t border-b border-[#C6A45B]/35">
              {(logsData?.logs || []).length === 0 ? (
                <p className="py-10 text-center text-sm text-[#6E6557]">
                  No activity yet. Run a Test Preview in Step 1 to see how actions appear here.
                </p>
              ) : (
                (logsData?.logs || []).map((log) => (
                  <div key={log.id} className="py-3.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-sm">
                    <span className={log.level === 'error' ? 'text-red-700' : 'text-[#1C1915]'}>{log.message}</span>
                    <span className="text-xs font-mono text-[#6E6557] shrink-0">{log.created_at}</span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#C6A45B]/25 border-t border-b border-[#C6A45B]/35">
              {(queueFilter === 'waiting' ? waitingItems : queueItems).length === 0 ? (
                <p className="py-10 text-center text-sm text-[#6E6557]">
                  Nothing waiting here. When you queue a carousel or turn on the daily schedule, posts will show up for your approval.
                </p>
              ) : (
                (queueFilter === 'waiting' ? waitingItems : queueItems).map((item) => (
                  <div key={item.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium text-[#1C1915]">{item.title}</div>
                      <div className="text-xs text-[#6E6557]">
                        {item.scheduledDateIstResolved} at {formatTime12h(item.scheduledTimeIst)} IST · {item.account_label || PLATFORM_NAMES[item.platform]} ·{' '}
                        {item.dry_run === 1
                          ? 'Practice mode'
                          : item.status === 'PUBLISHED'
                            ? 'Posted live'
                            : item.approval_status === 'pending_review'
                              ? 'Waiting for you'
                              : item.status.toLowerCase()}
                      </div>
                      {item.error_message && <div className="text-xs text-amber-800">{item.error_message}</div>}
                    </div>

                    {isAdmin && item.status === 'SCHEDULED' && (
                      <div className="flex items-center gap-3 text-xs shrink-0">
                        {item.approval_status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleQueueDecision(item.id, 'approved')}
                            className="inline-flex items-center gap-1 py-1.5 px-3 rounded-lg bg-[#E4F2EC] text-emerald-800 hover:bg-[#D3EADF]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleQueueDecision(item.id, 'cancel')}
                          className="text-[#6E6557] hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}

      {/* Clean Modal for Adding / Editing an Account */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1915]/45 p-4">
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#1C1915]">
                {editingId ? 'Edit account' : 'Connect a social account'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="text-[#6E6557] hover:text-[#1C1915]"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-[#4A4236]">Platform</label>
                  <select
                    value={aPlatform}
                    onChange={(e) => {
                      setAPlatform(e.target.value as SocialPlatform);
                      setACreds({});
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915]"
                  >
                    <option value="instagram">Instagram</option>
                    <option value="youtube">YouTube</option>
                    <option value="facebook">Facebook Page</option>
                    <option value="twitter">X (Twitter)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#4A4236]">Language</label>
                  <select
                    value={aLang}
                    onChange={(e) => setALang(e.target.value as LanguageScope)}
                    className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915]"
                  >
                    <option value="hi">Hindi</option>
                    <option value="en">English</option>
                    <option value="common">Both (HI + EN)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-[#4A4236]">Nickname for this account</label>
                <input
                  required
                  placeholder="Example: Instagram Hindi"
                  value={aLabel}
                  onChange={(e) => setALabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-[#4A4236]">Handle (optional)</label>
                <input
                  placeholder="@yourhandle"
                  value={aHandle}
                  onChange={(e) => setAHandle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915]"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-[#4A4236]">What should post here?</label>
                <div className="flex flex-wrap gap-2">
                  {(['panchang', 'rashifal', 'numerology', 'knowledge'] as ContentType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setATopics(toggleItem(aTopics, t))}
                      className={`px-3 py-1.5 rounded-lg text-xs border ${
                        aTopics.includes(t)
                          ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                          : 'bg-[#F4EFE4] border-[#C6A45B]/35 text-[#6E6557]'
                      }`}
                    >
                      {TOPIC_LABELS[t].replace('Daily ', '').replace('Astrology ', '')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-[#4A4236]">Post formats</label>
                <div className="flex flex-wrap gap-2">
                  {(['carousel', 'image', 'video'] as MediaFormat[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setAFormats(toggleItem(aFormats, f))}
                      className={`px-3 py-1.5 rounded-lg text-xs border ${
                        aFormats.includes(f)
                          ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                          : 'bg-[#F4EFE4] border-[#C6A45B]/35 text-[#6E6557]'
                      }`}
                    >
                      {FORMAT_LABELS[f]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#C6A45B]/35 space-y-2">
                <div className="text-xs text-[#1C1915] font-medium">Official API keys</div>
                <p className="text-xs text-[#6E6557]">{PLATFORM_HELP[aPlatform]}</p>
                {CREDENTIAL_FIELDS[aPlatform].map((f) => (
                  <input
                    key={f.key}
                    type={f.secret ? 'password' : 'text'}
                    autoComplete="off"
                    placeholder={editingId ? `${f.label} (leave blank to keep saved key)` : f.label}
                    value={aCreds[f.key] || ''}
                    onChange={(e) => setACreds((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedAccount((v) => !v)}
                className="text-xs text-[#6E6557] hover:text-[#1C1915] inline-flex items-center gap-1"
              >
                {showAdvancedAccount ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                <span>Daily limits (defaults: {aDailyCap}/day, {aGapMinutes} min gap)</span>
              </button>

              {showAdvancedAccount && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-xs text-[#6E6557]">Max posts per day</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={aDailyCap}
                      onChange={(e) => setADailyCap(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs font-mono text-[#1C1915]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-[#6E6557]">Minutes between posts</label>
                    <input
                      type="number"
                      min={15}
                      max={720}
                      value={aGapMinutes}
                      onChange={(e) => setAGapMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs font-mono text-[#1C1915]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#C6A45B]/35">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="py-2 px-4 text-xs text-[#4A4236] hover:text-[#1C1915]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === 'save_account'}
                  className="py-2.5 px-5 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold disabled:opacity-50"
                >
                  {busy === 'save_account' ? 'Saving...' : 'Save account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
