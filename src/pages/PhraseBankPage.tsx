import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch, downloadAuthenticatedFile } from '../services/api';
import { PhraseRow } from '../types/studio';

export const PhraseBankPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [langFilter, setLangFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState('');

  // New phrase form
  const [phraseKey, setPhraseKey] = useState('');
  const [language, setLanguage] = useState<'hi' | 'en'>('hi');
  const [category, setCategory] = useState('career');
  const [sentiment, setSentiment] = useState<'positive' | 'neutral' | 'cautious'>('positive');
  const [cooldownDays, setCooldownDays] = useState(14);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const { data: phrasesData } = useQuery({
    queryKey: ['phrases', langFilter, catFilter, sentimentFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (langFilter) qs.set('language', langFilter);
      if (catFilter) qs.set('category', catFilter);
      if (sentimentFilter) qs.set('sentiment', sentimentFilter);
      return apiFetch<{ phrases: PhraseRow[] }>(`/phrases?${qs.toString()}`);
    },
  });

  const { data: auditData } = useQuery({
    queryKey: ['phrase-cooldowns'],
    queryFn: () =>
      apiFetch<{
        totalPhrases: number;
        availablePhrases: number;
        inCooldownCount: number;
        exactDuplicateContentHashes: number;
        disclaimer: string;
      }>('/phrases/cooldowns'),
  });

  const handleAddPhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch('/phrases', {
        method: 'POST',
        body: JSON.stringify({
          phraseKey,
          language,
          category,
          sentiment,
          cooldownDays,
          text,
          tags: [category, sentiment],
        }),
      });
      setPhraseKey('');
      setText('');
      setMsg('Phrase added to bank.');
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
      queryClient.invalidateQueries({ queryKey: ['phrase-cooldowns'] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to add phrase');
    }
  };

  const handleDelete = async (id: number) => {
    await apiFetch(`/phrases/${id}`, { method: 'DELETE' });
    queryClient.invalidateQueries({ queryKey: ['phrases'] });
    queryClient.invalidateQueries({ queryKey: ['phrase-cooldowns'] });
  };

  const phrases = phrasesData?.phrases || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915]">Phrase Bank & Uniqueness Manager</h1>
          <p className="text-xs text-[#6E6557] mt-1">
            {auditData
              ? `${auditData.availablePhrases}/${auditData.totalPhrases} available · ${auditData.inCooldownCount} in cooldown · ${auditData.exactDuplicateContentHashes} duplicate script hashes`
              : 'Manage deterministic bilingual phrases and cooldown windows.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadAuthenticatedFile('/phrases/export', 'dashamarg_phrases.json')}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
        >
          <Download className="h-3.5 w-3.5 text-[#9A7225]" />
          <span>Export JSON</span>
        </button>
      </div>

      {/* Add Phrase Form */}
      <form onSubmit={handleAddPhrase} className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
        <div className="text-sm font-semibold text-[#1C1915]">Add New Phrase</div>
        {msg && <div className="text-xs text-[#9A7225]">{msg}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            required
            placeholder="Key e.g. CAREER_HI_099"
            value={phraseKey}
            onChange={(e) => setPhraseKey(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'hi' | 'en')}
            className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          >
            <option value="hi">Hindi (hi)</option>
            <option value="en">English (en)</option>
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          >
            {['hook', 'intro', 'career', 'finance', 'love', 'health', 'remedy', 'transition', 'cta'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={sentiment}
            onChange={(e) => setSentiment(e.target.value as 'positive' | 'neutral' | 'cautious')}
            className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          >
            <option value="positive">positive</option>
            <option value="neutral">neutral</option>
            <option value="cautious">cautious</option>
          </select>
          <input
            type="number"
            min={1}
            max={365}
            value={cooldownDays}
            onChange={(e) => setCooldownDays(Number(e.target.value))}
            placeholder="Cooldown days"
            className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs font-mono text-[#1C1915]"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            placeholder="Natural Hindi or English sentence..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="flex-1 px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          />
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#D99B32] text-[#1C1915] font-semibold text-xs whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Phrase</span>
          </button>
        </div>
      </form>

      {/* Filters + Table */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#C6A45B]/35 flex flex-wrap gap-3">
          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-xs text-[#1C1915]"
          >
            <option value="">All Languages</option>
            <option value="hi">Hindi</option>
            <option value="en">English</option>
          </select>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-xs text-[#1C1915]"
          >
            <option value="">All Categories</option>
            {['hook', 'intro', 'career', 'finance', 'love', 'health', 'transition', 'cta'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 text-xs text-[#1C1915]"
          >
            <option value="">All Sentiments</option>
            <option value="positive">Positive</option>
            <option value="neutral">Neutral</option>
            <option value="cautious">Cautious</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#C6A45B]/35 text-[#6E6557]">
                <th className="py-3 px-4 font-medium">Key</th>
                <th className="py-3 px-4 font-medium">Meta</th>
                <th className="py-3 px-4 font-medium">Phrase Text</th>
                <th className="py-3 px-4 font-medium text-right">Cooldown</th>
                {user?.role === 'admin' && <th className="py-3 px-4 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C6A45B]/20">
              {phrases.map((p) => (
                <tr key={p.id} className="hover:bg-[#F3EDE0]">
                  <td className="py-2.5 px-4 font-mono text-[#9A7225]">{p.phrase_key}</td>
                  <td className="py-2.5 px-4 text-[#6E6557] whitespace-nowrap">
                    {p.language.toUpperCase()} · {p.category} · {p.sentiment}
                  </td>
                  <td className={`py-2.5 px-4 text-[#1C1915] ${p.language === 'hi' ? 'font-devanagari' : ''}`}>
                    {p.text}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4A4236]">{p.cooldown_days}d</td>
                  {user?.role === 'admin' && (
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        className="text-red-700 hover:text-red-700 p-1"
                        aria-label="Delete phrase"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
