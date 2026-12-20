import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, History, RefreshCw, Save } from 'lucide-react';
import { apiFetch } from '../services/api';
import { DailyContentRow } from '../types/studio';

interface ScriptStudioPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

export const ScriptStudioPage: React.FC<ScriptStudioPageProps> = ({ selectedDate, selectedLocationId }) => {
  const queryClient = useQueryClient();
  const [contentType, setContentType] = useState<'all' | 'panchang' | 'rashifal' | 'numerology' | 'article'>('all');
  const [language, setLanguage] = useState<'hi' | 'en'>('hi');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draftScript, setDraftScript] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'script' | 'captions' | 'history'>('script');

  const { data, isLoading } = useQuery({
    queryKey: ['content', selectedDate, selectedLocationId, contentType, language],
    queryFn: () => {
      const qs = new URLSearchParams({
        date: selectedDate,
        locationId: selectedLocationId,
        language,
      });
      if (contentType !== 'all') qs.set('contentType', contentType);
      return apiFetch<{ items: DailyContentRow[] }>(`/content?${qs.toString()}`);
    },
  });

  const items = data?.items || [];
  const activeItem = items.find((i) => i.id === selectedId) || items[0] || null;

  useEffect(() => {
    if (activeItem) {
      setSelectedId(activeItem.id);
      setDraftScript(activeItem.script);
    }
  }, [activeItem?.id, activeItem?.script]);

  const { data: historyData } = useQuery({
    queryKey: ['content-history', activeItem?.id],
    enabled: Boolean(activeItem && activeTab === 'history'),
    queryFn: () =>
      apiFetch<{ versions: Array<{ id: number; version: number; script: string; editor_email: string | null; created_at: string }> }>(
        `/content/${activeItem!.id}/history`
      ),
  });

  const handleSave = async () => {
    if (!activeItem) return;
    setStatusMsg(null);
    await apiFetch(`/content/${activeItem.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ script: draftScript }),
    });
    setStatusMsg('Saved new script version.');
    queryClient.invalidateQueries({ queryKey: ['content'] });
  };

  const handleApprove = async (status: 'approved' | 'published') => {
    if (!activeItem) return;
    await apiFetch(`/content/${activeItem.id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    setStatusMsg(`Marked as ${status}.`);
    queryClient.invalidateQueries({ queryKey: ['content'] });
  };

  const handleRegenerate = async () => {
    if (!activeItem) return;
    await apiFetch(`/content/${activeItem.id}/regenerate`, { method: 'POST' });
    setStatusMsg('Regenerated script from rules & uniqueness engine.');
    queryClient.invalidateQueries({ queryKey: ['content'] });
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(draftScript);
    setStatusMsg('Copied script to clipboard.');
  };

  const captions = activeItem ? (JSON.parse(activeItem.captions_json || '{}') as Record<string, { platform: string; caption: string; hashtags: string[]; characterCount: number; maxLength: number }>) : {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915]">Script & Caption Studio</h1>
          <p className="text-xs text-[#6E6557]">Edit scripts, audit versions, inspect platform captions, and approve for production.</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-white border border-[#C6A45B]/45 rounded-lg">
            {(['all', 'panchang', 'rashifal', 'numerology', 'article'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setContentType(t)}
                className={`px-2.5 py-1 text-xs rounded-md capitalize transition-colors ${
                  contentType === t ? 'bg-[#EFE9DC] text-[#1C1915]' : 'text-[#6E6557] hover:text-[#1C1915]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 p-1 bg-white border border-[#C6A45B]/45 rounded-lg">
            {(['hi', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLanguage(l)}
                className={`px-3 py-1 text-xs rounded-md uppercase transition-colors ${
                  language === l ? 'bg-[#D99B32] text-[#1C1915] font-semibold' : 'text-[#4A4236]'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="h-72 rounded-xl bg-white border border-[#C6A45B]/35 animate-pulse" />
      ) : items.length === 0 ? (
        <div className="p-8 rounded-xl bg-white border border-[#C6A45B]/45 text-center space-y-2">
          <div className="text-sm text-[#1C1915]">No generated scripts found for {selectedDate} ({language.toUpperCase()}).</div>
          <div className="text-xs text-[#6E6557]">Go to Overview Dashboard and click "Generate All Daily Content" first.</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Content List */}
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden max-h-[680px] overflow-y-auto divide-y divide-[#C6A45B]/20">
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setSelectedId(it.id)}
                className={`w-full text-left p-3.5 transition-colors ${
                  activeItem?.id === it.id ? 'bg-[#EFE9DC]' : 'hover:bg-[#F3EDE0]'
                }`}
              >
                <div className="text-xs font-semibold text-[#1C1915] truncate">{it.title}</div>
                <div className="text-[11px] text-[#6E6557] mt-1">
                  {it.content_type} · {it.zodiac_or_number} · v{it.version} · {it.approval_status}
                </div>
              </button>
            ))}
          </div>

          {/* Right Editor & Captions */}
          {activeItem && (
            <div className="lg:col-span-3 bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C6A45B]/35">
                <div>
                  <h2 className="text-base font-semibold text-[#1C1915]">{activeItem.title}</h2>
                  <div className="text-[11px] font-mono text-[#6E6557] mt-0.5">
                    Hash {activeItem.content_hash.slice(0, 16)}… · Ruleset {activeItem.ruleset_version} · Status:{' '}
                    <span className="text-[#9A7225]">{activeItem.approval_status}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#4A4236] hover:text-[#1C1915]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#4A4236] hover:text-[#1C1915]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Regenerate</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/40 text-xs text-[#1C1915]"
                  >
                    <Save className="h-3.5 w-3.5 text-[#9A7225]" />
                    <span>Save Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprove('approved')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D99B32] text-[#1C1915] font-semibold text-xs"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Approve</span>
                  </button>
                </div>
              </div>

              {statusMsg && <div className="text-xs text-emerald-800">{statusMsg}</div>}

              {/* Sub-tabs */}
              <div className="flex items-center gap-1 p-1 bg-[#F4EFE4] border border-[#C6A45B]/35 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setActiveTab('script')}
                  className={`px-3 py-1.5 text-xs rounded-md ${activeTab === 'script' ? 'bg-[#EFE9DC] text-[#1C1915]' : 'text-[#6E6557]'}`}
                >
                  Script Editor
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('captions')}
                  className={`px-3 py-1.5 text-xs rounded-md ${activeTab === 'captions' ? 'bg-[#EFE9DC] text-[#1C1915]' : 'text-[#6E6557]'}`}
                >
                  Platform Captions ({Object.keys(captions).length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`px-3 py-1.5 text-xs rounded-md flex items-center gap-1 ${activeTab === 'history' ? 'bg-[#EFE9DC] text-[#1C1915]' : 'text-[#6E6557]'}`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Versions (v{activeItem.version})</span>
                </button>
              </div>

              {activeTab === 'script' && (
                <textarea
                  value={draftScript}
                  onChange={(e) => setDraftScript(e.target.value)}
                  rows={16}
                  className={`w-full p-4 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-sm text-[#1C1915] leading-relaxed focus:outline-none focus:border-[#C6A45B] ${
                    activeItem.language === 'hi' ? 'font-devanagari' : ''
                  }`}
                />
              )}

              {activeTab === 'captions' && (
                <div className="space-y-3">
                  {Object.keys(captions).length === 0 ? (
                    <div className="text-xs text-[#6E6557]">No platform captions attached to this content type.</div>
                  ) : (
                    Object.entries(captions).map(([plat, cap]) => (
                      <div key={plat} className="p-4 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold uppercase text-[#9A7225]">{plat}</span>
                          <span className="font-mono tabular-nums text-[#6E6557]">
                            {cap.characterCount} / {cap.maxLength} chars
                          </span>
                        </div>
                        <div className={`text-xs text-[#1C1915] whitespace-pre-wrap ${activeItem.language === 'hi' ? 'font-devanagari' : ''}`}>
                          {cap.caption}
                        </div>
                        <div className="text-[11px] text-[#4A4236]">{(cap.hashtags || []).join(' ')}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'history' && (
                <div className="space-y-3">
                  {(historyData?.versions || []).map((v) => (
                    <div key={v.id} className="p-4 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 space-y-1.5">
                      <div className="flex justify-between text-xs text-[#9A7225]">
                        <span>Version {v.version}</span>
                        <span className="font-mono text-[#6E6557]">
                          {v.editor_email || 'system'} · {v.created_at}
                        </span>
                      </div>
                      <pre className="text-xs text-[#4A4236] whitespace-pre-wrap font-sans">{v.script}</pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
