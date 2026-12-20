import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch, buildMediaUrl, downloadAuthenticatedFile } from '../services/api';
import { TEMPLATE_LIST, VideoTemplateId } from '../shared/videoDesignSystem';

interface CarouselStudioPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

type CarouselThemeId = VideoTemplateId | 'royal_gold' | 'ivory_temple' | 'surya_saffron' | 'emerald_vedic';
type CarouselFormatId = '4:5' | '1:1' | '16:9';
type CarouselLanguage = 'hi' | 'en' | 'common';
type CarouselContentType = 'panchang' | 'rashifal' | 'numerology' | 'knowledge';

interface CarouselDeck {
  id: number;
  deckKey: string;
  date: string;
  mediaType: 'image' | 'carousel';
  contentType: CarouselContentType;
  language: CarouselLanguage;
  format: CarouselFormatId;
  templateTheme: CarouselThemeId;
  title: string;
  caption: string;
  hashtags: string;
  slideCount: number;
  approvalStatus: 'pending_review' | 'approved' | 'rejected';
}

interface KnowledgeEntry {
  id: number;
  entry_key: string;
  topic_category: string;
  language: CarouselLanguage;
  title: string;
  subtitle: string;
  slides: Array<{ badge: string; heading: string; body: string }>;
}


const TOPIC_LABEL: Record<CarouselContentType, string> = {
  panchang: 'Daily Panchang',
  rashifal: 'Daily Rashifal',
  numerology: 'Daily Numerology',
  knowledge: 'Knowledge Post',
};

const LANG_LABEL: Record<CarouselLanguage, string> = {
  hi: 'Hindi',
  en: 'English',
  common: 'Both (HI + EN)',
};

const RASHI_OPTIONS = [
  { value: 'all12', label: 'All 12 signs (7 slides)' },
  { value: 'mesh', label: 'Mesh (Aries)' },
  { value: 'vrishabh', label: 'Vrishabh (Taurus)' },
  { value: 'mithun', label: 'Mithun (Gemini)' },
  { value: 'kark', label: 'Kark (Cancer)' },
  { value: 'singh', label: 'Singh (Leo)' },
  { value: 'kanya', label: 'Kanya (Virgo)' },
  { value: 'tula', label: 'Tula (Libra)' },
  { value: 'vrishchik', label: 'Vrishchik (Scorpio)' },
  { value: 'dhanu', label: 'Dhanu (Sagittarius)' },
  { value: 'makar', label: 'Makar (Capricorn)' },
  { value: 'kumbh', label: 'Kumbh (Aquarius)' },
  { value: 'meen', label: 'Meen (Pisces)' },
];

const MULANK_OPTIONS = [
  { value: 'all9', label: 'All Mulank 1–9 (5 slides)' },
  ...Array.from({ length: 9 }, (_, i) => ({ value: `mulank-${i + 1}`, label: `Mulank ${i + 1}` })),
];

export const CarouselStudioPage: React.FC<CarouselStudioPageProps> = ({ selectedDate, selectedLocationId }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'create' | 'topics'>('create');
  const [mediaType, setMediaType] = useState<'carousel' | 'image'>('carousel');
  const [contentType, setContentType] = useState<CarouselContentType>('panchang');
  const [signOrNumber, setSignOrNumber] = useState('all12');
  const [language, setLanguage] = useState<CarouselLanguage>('hi');
  const [format, setFormat] = useState<CarouselFormatId>('4:5');
  const [themeId, setThemeId] = useState<VideoTemplateId>('vedic_broadcast_reel');
  const [knowledgeKey, setKnowledgeKey] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [selectedDeckId, setSelectedDeckId] = useState<number | null>(null);
  const [activeSlide, setActiveSlide] = useState(1);

  // Add knowledge topic modal
  const [showAddTopic, setShowAddTopic] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tLang, setTLang] = useState<CarouselLanguage>('hi');
  const [tHeading, setTHeading] = useState('');
  const [tBody, setTBody] = useState('');

  const { data: decksData, isLoading } = useQuery({
    queryKey: ['carousels'],
    queryFn: () => apiFetch<{ items: CarouselDeck[] }>('/carousels?limit=36'),
  });

  const { data: knowledgeData } = useQuery({
    queryKey: ['knowledge-entries'],
    queryFn: () => apiFetch<{ entries: KnowledgeEntry[] }>('/knowledge'),
  });

  const decks = useMemo(() => decksData?.items || [], [decksData]);
  const entries = useMemo(() => knowledgeData?.entries || [], [knowledgeData]);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) || decks[0] || null,
    [decks, selectedDeckId]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('create');
    setNotice(null);
    try {
      const res = await apiFetch<{ deck: CarouselDeck }>('/carousels/generate', {
        method: 'POST',
        body: JSON.stringify({
          date: selectedDate,
          locationId: selectedLocationId,
          mediaType,
          contentType,
          signOrNumber: contentType === 'rashifal' || contentType === 'numerology' ? signOrNumber : undefined,
          language,
          format,
          themeId,
          knowledgeEntryKey: contentType === 'knowledge' ? knowledgeKey || undefined : undefined,
        }),
      });
      setSelectedDeckId(res.deck.id);
      setActiveSlide(1);
      setNotice({ ok: true, text: `Created "${res.deck.title}". Preview it below.` });
      queryClient.invalidateQueries({ queryKey: ['carousels'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not create post.' });
    } finally {
      setBusy(null);
    }
  };

  const handleDailySet = async () => {
    setBusy('batch');
    setNotice(null);
    try {
      const res = await apiFetch<{ decksCount: number }>('/carousels/batch', {
        method: 'POST',
        body: JSON.stringify({
          date: selectedDate,
          locationId: selectedLocationId,
          languages: ['hi', 'en', 'common'],
          themeId,
          includePanchang: true,
          includeRashifalDigest: true,
          includeNumerologyDigest: true,
          includeKnowledge: true,
          autoQueueMatching: false,
        }),
      });
      setNotice({ ok: true, text: `Created ${res.decksCount} daily posts in Hindi, English, and Bilingual editions.` });
      queryClient.invalidateQueries({ queryKey: ['carousels'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not create daily set.' });
    } finally {
      setBusy(null);
    }
  };

  const handleApprove = async (deck: CarouselDeck, status: 'approved' | 'rejected') => {
    await apiFetch(`/carousels/${deck.id}/approval`, {
      method: 'POST',
      body: JSON.stringify({ approvalStatus: status }),
    });
    setNotice({ ok: true, text: status === 'approved' ? 'Marked as approved.' : 'Marked as skipped.' });
    queryClient.invalidateQueries({ queryKey: ['carousels'] });
  };

  const handleQueue = async (deck: CarouselDeck) => {
    setBusy(`queue_${deck.id}`);
    setNotice(null);
    try {
      const res = await apiFetch<{ scheduledCount: number; skippedReasons?: string[] }>('/social/queue/deck', {
        method: 'POST',
        body: JSON.stringify({ deckId: deck.id, dateIst: selectedDate }),
      });
      setNotice({
        ok: res.scheduledCount > 0,
        text:
          res.scheduledCount > 0
            ? `Added to schedule for ${res.scheduledCount} matching account(s).`
            : 'No matching account connected yet. Go to Daily Auto-Post to test first or add accounts.',
      });
      queryClient.invalidateQueries({ queryKey: ['autopilot-calendar'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not schedule this post.' });
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (deckId: number) => {
    await apiFetch(`/carousels/${deckId}`, { method: 'DELETE' });
    if (selectedDeckId === deckId) setSelectedDeckId(null);
    queryClient.invalidateQueries({ queryKey: ['carousels'] });
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('topic');
    try {
      const key = `CUSTOM_${Date.now()}`;
      await apiFetch('/knowledge', {
        method: 'POST',
        body: JSON.stringify({
          entryKey: key,
          topicCategory: 'panchang',
          language: tLang,
          title: tTitle.trim(),
          subtitle: '',
          slides: [
            { badge: 'Guide', heading: tHeading.trim(), body: tBody.trim() },
            { badge: 'Summary', heading: tTitle.trim(), body: tBody.trim() },
          ],
          caption: tBody.trim().slice(0, 180),
          hashtags: ['#VedicAstrology', '#Dashamarg'],
        }),
      });
      setTTitle('');
      setTHeading('');
      setTBody('');
      setShowAddTopic(false);
      setNotice({ ok: true, text: 'Saved your new topic.' });
      queryClient.invalidateQueries({ queryKey: ['knowledge-entries'] });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not save topic.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#C6A45B]/35 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs text-[#9A7225]">Powered by all 16 Video Studio broadcast templates · Same deity art, Rashi Chakra & Diya design</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#1C1915] tracking-tight">
            Images & carousels
          </h1>
          <p className="text-sm text-[#4A4236]">
            Create broadcast-grade single posts and swipeable carousels matching your Video Studio designs.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white rounded-lg w-fit shrink-0">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`px-4 py-2 text-xs font-medium rounded-md ${
              tab === 'create' ? 'bg-[#EFE9DC] text-[#1C1915]' : 'text-[#6E6557] hover:text-[#1C1915]'
            }`}
          >
            Create & preview
          </button>
          <button
            type="button"
            onClick={() => setTab('topics')}
            className={`px-4 py-2 text-xs font-medium rounded-md ${
              tab === 'topics' ? 'bg-[#EFE9DC] text-[#1C1915]' : 'text-[#6E6557] hover:text-[#1C1915]'
            }`}
          >
            Knowledge topics ({entries.length})
          </button>
        </div>
      </header>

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

      {tab === 'create' ? (
        <div className="space-y-10">
          {/* Simple Creator Bar */}
          <form onSubmit={handleCreate} className="bg-white border border-[#C6A45B]/45 rounded-xl p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-[#4A4236]">Format</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['carousel', 'image'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMediaType(m);
                        if (contentType === 'rashifal') setSignOrNumber(m === 'carousel' ? 'all12' : 'mesh');
                        if (contentType === 'numerology') setSignOrNumber(m === 'carousel' ? 'all9' : 'mulank-1');
                      }}
                      className={`py-2 px-2.5 rounded-lg text-xs font-medium border ${
                        mediaType === m
                          ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                          : 'bg-[#F4EFE4] border-[#C6A45B]/45 text-[#6E6557]'
                      }`}
                    >
                      {m === 'carousel' ? 'Carousel' : 'Image'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#4A4236]">Topic</label>
                <select
                  value={contentType}
                  onChange={(e) => {
                    const next = e.target.value as CarouselContentType;
                    setContentType(next);
                    if (next === 'rashifal') setSignOrNumber(mediaType === 'carousel' ? 'all12' : 'mesh');
                    if (next === 'numerology') setSignOrNumber(mediaType === 'carousel' ? 'all9' : 'mulank-1');
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                >
                  <option value="panchang">Daily Panchang</option>
                  <option value="rashifal">Daily Rashifal</option>
                  <option value="numerology">Daily Numerology</option>
                  <option value="knowledge">Knowledge Post</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#4A4236]">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as CarouselLanguage)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                >
                  <option value="hi">Hindi</option>
                  <option value="en">English</option>
                  <option value="common">Both (HI + EN)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#4A4236]">Shape</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as CarouselFormatId)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                >
                  <option value="4:5">Portrait (4:5)</option>
                  <option value="1:1">Square (1:1)</option>
                  <option value="16:9">Wide (16:9)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#4A4236]">
                  Design template (all 16 Video Studio styles)
                </label>
                <span className="text-[11px] text-[#9A7225]">
                  {TEMPLATE_LIST.find((t) => t.id === themeId)?.name || 'Broadcast Gold'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 max-h-56 overflow-y-auto pr-1">
                {TEMPLATE_LIST.map((tpl) => {
                  const active = themeId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setThemeId(tpl.id)}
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

            {(contentType === 'rashifal' || contentType === 'numerology' || contentType === 'knowledge') && (
              <div className="max-w-xs space-y-1.5">
                <label className="text-xs text-[#4A4236]">
                  {contentType === 'rashifal'
                    ? 'Which sign?'
                    : contentType === 'numerology'
                      ? 'Which Mulank?'
                      : 'Which topic?'}
                </label>
                {contentType === 'rashifal' && (
                  <select
                    value={signOrNumber}
                    onChange={(e) => setSignOrNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                  >
                    {RASHI_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
                {contentType === 'numerology' && (
                  <select
                    value={signOrNumber}
                    onChange={(e) => setSignOrNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                  >
                    {MULANK_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
                {contentType === 'knowledge' && (
                  <select
                    value={knowledgeKey}
                    onChange={(e) => setKnowledgeKey(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
                  >
                    <option value="">Rotate automatically</option>
                    {entries.map((entry) => (
                      <option key={entry.entry_key} value={entry.entry_key}>
                        {entry.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="submit"
                disabled={busy !== null}
                className="py-2.5 px-6 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-sm font-semibold disabled:opacity-50"
              >
                {busy === 'create' ? 'Creating...' : mediaType === 'carousel' ? 'Create carousel' : 'Create image'}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleDailySet}
                className="text-xs text-[#4A4236] hover:text-[#1C1915] underline underline-offset-4 disabled:opacity-50"
              >
                {busy === 'batch' ? 'Creating daily set...' : 'Or create a full daily set (HI, EN & Bilingual)'}
              </button>
            </div>
          </form>

          {/* Featured Large Preview Stage */}
          {isLoading ? (
            <div className="h-96 rounded-xl bg-white animate-pulse" />
          ) : activeDeck ? (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 relative bg-[#F4EFE4] border border-[#C6A45B]/45 rounded-xl overflow-hidden aspect-[4/5] max-h-[600px] flex items-center justify-center">
                <img
                  src={buildMediaUrl(`/carousels/${encodeURIComponent(activeDeck.deckKey)}/slide/${Math.min(activeSlide, activeDeck.slideCount)}`)}
                  alt={`${activeDeck.title} slide ${activeSlide}`}
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
                {activeDeck.slideCount > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveSlide((s) => (s <= 1 ? activeDeck.slideCount : s - 1))}
                      className="absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 text-[#1C1915] flex items-center justify-center hover:bg-white shadow-md border border-[#C6A45B]/30"
                      aria-label="Previous slide"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSlide((s) => (s >= activeDeck.slideCount ? 1 : s + 1))}
                      className="absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 text-[#1C1915] flex items-center justify-center hover:bg-white shadow-md border border-[#C6A45B]/30"
                      aria-label="Next slide"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="lg:col-span-6 space-y-6">
                <div className="space-y-2">
                  <div className="text-xs text-[#9A7225]">
                    {TOPIC_LABEL[activeDeck.contentType]} · {LANG_LABEL[activeDeck.language]} · Slide {Math.min(activeSlide, activeDeck.slideCount)} of {activeDeck.slideCount}
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1915]">
                    {activeDeck.title}
                  </h2>
                  <p className="text-sm text-[#4A4236] leading-relaxed">{activeDeck.caption}</p>
                  <p className="text-xs text-[#6E6557]">{activeDeck.hashtags}</p>
                </div>

                <div className="text-xs text-[#6E6557] border-t border-[#C6A45B]/35 pt-4">
                  Status:{' '}
                  <span
                    className={
                      activeDeck.approvalStatus === 'approved'
                        ? 'text-emerald-700 font-medium'
                        : activeDeck.approvalStatus === 'rejected'
                          ? 'text-red-700'
                          : 'text-[#9A7225]'
                    }
                  >
                    {activeDeck.approvalStatus === 'approved'
                      ? 'Approved'
                      : activeDeck.approvalStatus === 'rejected'
                        ? 'Skipped'
                        : 'Waiting for your review'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleApprove(activeDeck, 'approved')}
                    className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#E4F2EC] hover:bg-[#D3EADF] text-emerald-900 text-xs font-medium"
                  >
                    <Check className="h-4 w-4" />
                    <span>Approve</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busy === `queue_${activeDeck.id}` || activeDeck.approvalStatus === 'rejected'}
                      onClick={() => handleQueue(activeDeck)}
                      className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold disabled:opacity-45"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send to schedule</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      downloadAuthenticatedFile(
                        `/carousels/${encodeURIComponent(activeDeck.deckKey)}/slide/${Math.min(activeSlide, activeDeck.slideCount)}`,
                        `${activeDeck.deckKey}_slide_${activeSlide}.png`
                      )
                    }
                    className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/35 text-[#1C1915] text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download slide</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDelete(activeDeck.id)}
                      className="inline-flex items-center gap-1 py-2 px-2 text-xs text-[#6E6557] hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {activeDeck.slideCount > 1 && (
                  <div className="space-y-2 pt-2">
                    <div className="text-xs text-[#6E6557]">Jump to slide</div>
                    <div className="flex flex-wrap gap-2">
                      {Array.from({ length: activeDeck.slideCount }, (_, idx) => {
                        const num = idx + 1;
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setActiveSlide(num)}
                            className={`h-9 w-9 rounded-lg text-xs font-mono border ${
                              activeSlide === num
                                ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                                : 'bg-white border-[#C6A45B]/35 text-[#6E6557] hover:text-[#1C1915]'
                            }`}
                          >
                            {num}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          ) : (
            <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-12 text-center space-y-2">
              <div className="text-base font-medium text-[#1C1915]">No posts created yet</div>
              <p className="text-sm text-[#6E6557]">
                Choose a topic and color style above, then click Create carousel to see your first preview.
              </p>
            </div>
          )}

          {/* Clean Gallery Strip */}
          {decks.length > 1 && (
            <section className="space-y-4 pt-6 border-t border-[#C6A45B]/35">
              <h3 className="text-base font-semibold text-[#1C1915]">Recent creations ({decks.length})</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5">
                {decks.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSelectedDeckId(d.id);
                      setActiveSlide(1);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`text-left space-y-2 group focus:outline-none`}
                  >
                    <div
                      className={`aspect-[4/5] rounded-lg overflow-hidden bg-[#F4EFE4] border transition-colors ${
                        activeDeck?.id === d.id ? 'border-[#C6A45B]' : 'border-[#C6A45B]/35 group-hover:border-[#C6A45B]/50'
                      }`}
                    >
                      <img
                        src={buildMediaUrl(`/carousels/${encodeURIComponent(d.deckKey)}/slide/1`)}
                        alt={d.title}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-[#1C1915] truncate">{d.title}</div>
                      <div className="text-[11px] text-[#6E6557]">
                        {LANG_LABEL[d.language]} · {d.slideCount} {d.slideCount === 1 ? 'slide' : 'slides'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[#1C1915]">Astrology knowledge topics</h2>
              <p className="text-sm text-[#6E6557] mt-1">
                Ready-made educational posts written cleanly in advance. Zero AI used.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAddTopic(true)}
                className="inline-flex items-center gap-2 py-2.5 px-4 rounded-lg bg-[#D99B32] text-[#1C1915] text-xs font-semibold shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Add your own topic</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-[#C6A45B]/25 border-t border-b border-[#C6A45B]/35">
            {entries.map((entry) => (
              <div key={entry.id} className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="text-base font-medium text-[#1C1915]">{entry.title}</div>
                  <div className="text-xs text-[#6E6557]">
                    {LANG_LABEL[entry.language]} · {entry.slides.length} slides
                    {entry.subtitle ? ` · ${entry.subtitle}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTab('create');
                    setContentType('knowledge');
                    setMediaType('carousel');
                    setLanguage(entry.language);
                    setKnowledgeKey(entry.entry_key);
                  }}
                  className="py-2 px-4 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/35 text-xs text-[#1C1915] hover:bg-[#E4DAC4] shrink-0"
                >
                  Use this topic
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Simple Modal to Add a Topic */}
      {showAddTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1915]/45 p-4">
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#1C1915]">Add a knowledge topic</h3>
              <button type="button" onClick={() => setShowAddTopic(false)} className="text-[#6E6557] hover:text-[#1C1915]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTopic} className="space-y-3 text-sm">
              <select
                value={tLang}
                onChange={(e) => setTLang(e.target.value as CarouselLanguage)}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                <option value="hi">Hindi</option>
                <option value="en">English</option>
                <option value="common">Both (HI + EN)</option>
              </select>
              <input
                required
                placeholder="Topic title"
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              />
              <input
                required
                placeholder="Main slide heading"
                value={tHeading}
                onChange={(e) => setTHeading(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              />
              <textarea
                required
                rows={4}
                placeholder="Write the simple explanation users should read..."
                value={tBody}
                onChange={(e) => setTBody(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              />
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowAddTopic(false)} className="text-xs text-[#4A4236]">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy === 'topic'}
                  className="py-2 px-5 rounded-lg bg-[#D99B32] text-[#1C1915] text-xs font-semibold"
                >
                  Save topic
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
