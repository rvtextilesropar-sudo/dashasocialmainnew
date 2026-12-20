import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { apiFetch } from '../services/api';
import { SignRashifal } from '../types/studio';

interface RashifalPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

interface RashifalDailyPayload {
  date: string;
  signs: SignRashifal[];
  scripts: Array<{
    zodiac_or_number: string;
    language: 'hi' | 'en';
    id: number;
    title: string;
    script: string;
    approval_status: string;
  }>;
}

export const RashifalPage: React.FC<RashifalPageProps> = ({ selectedDate, selectedLocationId }) => {
  const queryClient = useQueryClient();
  const [activeSlug, setActiveSlug] = useState('mesh');
  const [lang, setLang] = useState<'hi' | 'en'>('hi');
  const [regenerating, setRegenerating] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['rashifal', selectedDate, selectedLocationId],
    queryFn: () =>
      apiFetch<RashifalDailyPayload>(
        `/rashifal/daily?date=${encodeURIComponent(selectedDate)}&locationId=${encodeURIComponent(selectedLocationId)}`
      ),
  });

  const handleRegenerateSign = async () => {
    setRegenerating(true);
    try {
      await apiFetch('/rashifal/generate', {
        method: 'POST',
        body: JSON.stringify({
          date: selectedDate,
          locationId: selectedLocationId,
          sign: activeSlug,
          language: lang,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['rashifal', selectedDate, selectedLocationId] });
    } finally {
      setRegenerating(false);
    }
  };

  if (isLoading || !data) {
    return <div className="h-64 rounded-xl bg-white border border-[#C6A45B]/35 animate-pulse" />;
  }

  const activeSign = data.signs.find((s) => s.slug === activeSlug) || data.signs[0];
  const matchedScript = data.scripts.find((sc) => sc.zodiac_or_number === activeSign.slug && sc.language === lang);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915]">Rashifal Studio — 12 Sidereal Signs</h1>
          <p className="text-xs text-[#6E6557] mt-1">{activeSign.generalizedDisclaimer}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white border border-[#C6A45B]/45 rounded-lg">
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                lang === 'hi' ? 'bg-[#D99B32] text-[#1C1915]' : 'text-[#4A4236] hover:text-[#1C1915]'
              }`}
            >
              Hindi
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                lang === 'en' ? 'bg-[#D99B32] text-[#1C1915]' : 'text-[#4A4236] hover:text-[#1C1915]'
              }`}
            >
              English
            </button>
          </div>
          <button
            type="button"
            onClick={handleRegenerateSign}
            disabled={regenerating}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/35 text-xs font-medium text-[#1C1915] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#9A7225] ${regenerating ? 'animate-spin' : ''}`} />
            <span>Regenerate {activeSign.name}</span>
          </button>
        </div>
      </div>

      {/* 12 Signs Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {data.signs.map((s) => {
          const selected = s.slug === activeSign.slug;
          return (
            <button
              key={s.slug}
              type="button"
              onClick={() => setActiveSlug(s.slug)}
              className={`text-left p-3.5 rounded-xl border transition-colors ${
                selected
                  ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                  : 'bg-white border-[#C6A45B]/35 text-[#4A4236] hover:border-[#C6A45B]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm">{s.name}</span>
                <span className="font-mono tabular-nums text-xs text-[#9A7225]">{s.scores.overall.score}</span>
              </div>
              <div className="text-xs text-[#6E6557] mt-0.5 font-devanagari">
                {s.hindiName} · {s.englishName}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Sign Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Scores & Rule Trace */}
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#1C1915]">
                {activeSign.name} (<span className="font-devanagari">{activeSign.hindiName}</span>) · Ruling Graha:{' '}
                {activeSign.rulingPlanet}
              </h2>
              <span className="text-xs font-mono text-[#6E6557]">{activeSign.rulesetVersion}</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {(['overall', 'career', 'finance', 'love', 'health'] as const).map((cat) => (
                <div key={cat} className="p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35">
                  <div className="text-[11px] text-[#6E6557] capitalize">{cat}</div>
                  <div className="text-xl font-semibold text-[#9A7225] font-mono tabular-nums mt-1">
                    {activeSign.scores[cat].score}
                    <span className="text-xs text-[#6E6557]">/100</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Whole-sign Transits Table */}
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#C6A45B]/35 text-[#6E6557]">
                    <th className="py-2.5 px-3 font-medium">Planet</th>
                    <th className="py-2.5 px-3 font-medium">House</th>
                    <th className="py-2.5 px-3 font-medium">Dignity</th>
                    <th className="py-2.5 px-3 font-medium">Aspects</th>
                    <th className="py-2.5 px-3 font-medium">Gochara</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C6A45B]/20">
                  {activeSign.transits.map((t) => (
                    <tr key={t.planet}>
                      <td className="py-2 px-3 font-medium text-[#1C1915]">
                        {t.planet} {t.isRetrograde ? '(R)' : ''} {t.isCombust ? '(C)' : ''}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#4A4236]">H{t.house}</td>
                      <td className="py-2 px-3 capitalize text-[#4A4236]">{t.dignity.replace('_', ' ')}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[#6E6557]">
                        {t.aspectsHouses.map((h) => `H${h}`).join(', ')}
                      </td>
                      <td className={`py-2 px-3 ${t.isFavorableHouse ? 'text-emerald-700' : 'text-amber-800'}`}>
                        {t.isFavorableHouse ? 'Favorable' : 'Challenging'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Script Preview */}
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1C1915]">
                Generated {lang === 'hi' ? 'Hindi' : 'English'} Voiceover Script
              </h3>
              <span className="text-xs text-[#6E6557]">
                {matchedScript ? `Status: ${matchedScript.approval_status}` : 'Not yet persisted — click Regenerate'}
              </span>
            </div>
            <div className={`p-4 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915] whitespace-pre-wrap leading-relaxed ${lang === 'hi' ? 'font-devanagari' : ''}`}>
              {matchedScript
                ? matchedScript.script
                : 'Click "Regenerate ' + activeSign.name + '" above or run Generate All on Overview to store the full script.'}
            </div>
          </div>
        </div>

        {/* Lucky Attributes & Remedy + Rule Trace */}
        <div className="space-y-6">
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#1C1915]">Lucky Attributes & Vedic Remedy</h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-2 border-b border-[#C6A45B]/45">
                <span className="text-[#6E6557]">Lucky Number</span>
                <span className="font-mono tabular-nums text-[#1C1915] font-semibold">
                  {activeSign.luckyAttributes.luckyNumber}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#C6A45B]/45">
                <span className="text-[#6E6557]">Lucky Color</span>
                <span className="text-[#1C1915]">
                  {lang === 'hi' ? activeSign.luckyAttributes.luckyColorHi : activeSign.luckyAttributes.luckyColorEn}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#C6A45B]/45">
                <span className="text-[#6E6557]">Auspicious Hora</span>
                <span className="font-mono tabular-nums text-[#9A7225]">
                  {activeSign.luckyAttributes.luckyTimeWindowLocal} ({activeSign.luckyAttributes.luckyHoraPlanet})
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 space-y-1.5">
              <div className="text-[11px] text-[#9A7225]">
                {activeSign.remedy.ruleId} · Target: {activeSign.remedy.targetPlanet}
              </div>
              <p className={`text-xs text-[#1C1915] leading-relaxed ${lang === 'hi' ? 'font-devanagari' : ''}`}>
                {lang === 'hi' ? activeSign.remedy.remedyHi : activeSign.remedy.remedyEn}
              </p>
              <div className="text-xs font-devanagari text-[#4A4236] pt-1">{activeSign.remedy.mantraHi}</div>
            </div>
          </div>

          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#1C1915]">Career Score Rule Trace</h3>
            <div className="space-y-2 text-xs">
              {activeSign.scores.career.contributions.map((c) => (
                <div key={c.ruleId} className="flex items-start justify-between gap-2 py-1.5 border-b border-[#C6A45B]/45">
                  <div>
                    <div className="font-mono text-[11px] text-[#9A7225]">{c.ruleId}</div>
                    <div className="text-[#4A4236]">{c.factor}</div>
                  </div>
                  <div className="font-mono tabular-nums text-[#1C1915] shrink-0">+{c.delta}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
