import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { apiFetch } from '../services/api';
import { DailyPanchang } from '../types/studio';

interface PanchangPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

export const PanchangPage: React.FC<PanchangPageProps> = ({ selectedDate, selectedLocationId }) => {
  const queryClient = useQueryClient();
  const [recalculating, setRecalculating] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['panchang', selectedDate, selectedLocationId],
    queryFn: () =>
      apiFetch<{ panchang: DailyPanchang }>(
        `/panchang/daily?date=${encodeURIComponent(selectedDate)}&locationId=${encodeURIComponent(selectedLocationId)}`
      ),
  });

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      await apiFetch('/panchang/calculate', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate, locationId: selectedLocationId }),
      });
      queryClient.invalidateQueries({ queryKey: ['panchang', selectedDate, selectedLocationId] });
    } finally {
      setRecalculating(false);
    }
  };

  if (isLoading) {
    return <div className="h-64 rounded-xl bg-white border border-[#C6A45B]/35 animate-pulse" />;
  }
  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-red-50 border border-red-500/30 text-sm text-red-800">
        Failed to compute Panchang.
      </div>
    );
  }

  const p = data.panchang;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#C6A45B]/35 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs text-[#9A7225]">
            {p.location.name}, {p.location.state} · Lat {p.location.latitude.toFixed(4)}° · Lon {p.location.longitude.toFixed(4)}°
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1C1915] mt-1">
            Panchang Studio — {p.date} ({p.vara.name} / <span className="font-devanagari">{p.vara.hindi}</span>)
          </h1>
          <div className="text-xs text-[#6E6557] mt-1 font-mono tabular-nums">
            {p.calculationBackend} · Ayanamsa {p.ayanamsa.toFixed(6)}° · Timezone {p.location.timezone}
          </div>
        </div>
        <button
          type="button"
          onClick={handleRecalculate}
          disabled={recalculating}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`h-4 w-4 ${recalculating ? 'animate-spin' : ''}`} />
          <span>{recalculating ? 'Recalculating...' : 'Recalculate Ephemeris'}</span>
        </button>
      </div>

      {/* Sun/Moon Rise & Set + Inauspicious/Auspicious Windows */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-1.5">
          <div className="text-xs text-[#6E6557]">Sun & Moon Timings</div>
          <div className="text-sm text-[#1C1915] font-mono tabular-nums">
            Sunrise: {p.sunriseLocal} · Sunset: {p.sunsetLocal}
          </div>
          <div className="text-xs text-[#4A4236] font-mono tabular-nums">
            Moonrise: {p.moonriseLocal || '—'} · Moonset: {p.moonsetLocal || '—'}
          </div>
        </div>

        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-1.5">
          <div className="text-xs text-[#6E6557]">Panchang Limbs (Sunrise)</div>
          <div className="text-sm text-[#1C1915] font-medium">
            {p.tithi.paksha} {p.tithi.name} ({p.tithi.hindi})
          </div>
          <div className="text-xs text-[#4A4236]">
            {p.nakshatra.name} P{p.nakshatra.pada} · {p.yoga.name} · {p.karana.name}
          </div>
        </div>

        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-1.5">
          <div className="text-xs text-[#6E6557]">Rahu Kaal / Yamaganda / Gulika</div>
          <div className="text-sm text-amber-800 font-mono tabular-nums">
            Rahu Kaal: {p.rahuKaal.startLocal.slice(0, 5)} – {p.rahuKaal.endLocal.slice(0, 5)}
          </div>
          <div className="text-xs text-[#4A4236] font-mono tabular-nums">
            Yama: {p.yamaganda.startLocal.slice(0, 5)}–{p.yamaganda.endLocal.slice(0, 5)} · Gulika:{' '}
            {p.gulikaKaal.startLocal.slice(0, 5)}–{p.gulikaKaal.endLocal.slice(0, 5)}
          </div>
        </div>

        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-1.5">
          <div className="text-xs text-[#6E6557]">Abhijit Muhurat & Lunar Phase</div>
          <div className="text-sm text-emerald-800 font-mono tabular-nums">
            {p.abhijitMuhurat.available
              ? `${p.abhijitMuhurat.startLocal.slice(0, 5)} – ${p.abhijitMuhurat.endLocal.slice(0, 5)}`
              : 'Traditional Wednesday Caution'}
          </div>
          <div className="text-xs text-[#4A4236]">
            {p.moonPhaseLabel} ({p.moonPhasePercent}%)
          </div>
        </div>
      </div>

      {/* Exact Numerical Root-Found Transition Timings */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#C6A45B]/35 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1C1915]">Exact Astronomical Transition Boundaries</h2>
          <span className="text-xs text-[#6E6557]">Numerical root-finding precision ~1s · {p.location.timezone}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#C6A45B]/35 text-[#6E6557]">
                <th className="py-3 px-4 font-medium">Limb</th>
                <th className="py-3 px-4 font-medium">Active</th>
                <th className="py-3 px-4 font-medium">Starts (Local)</th>
                <th className="py-3 px-4 font-medium">Ends (Local)</th>
                <th className="py-3 px-4 font-medium">Next</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C6A45B]/20">
              {p.transitions.map((t) => (
                <tr key={t.type} className="hover:bg-[#F3EDE0]">
                  <td className="py-3 px-4 font-medium text-[#9A7225]">{t.type}</td>
                  <td className="py-3 px-4 text-[#1C1915]">
                    {t.currentName} · <span className="font-devanagari text-[#4A4236]">{t.currentHindi}</span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#4A4236]">{t.startLocal}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-[#1C1915]">{t.endLocal}</td>
                  <td className="py-3 px-4 text-[#4A4236]">
                    {t.nextName} · <span className="font-devanagari">{t.nextHindi}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 24 Planetary Horas */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#C6A45B]/35 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#1C1915]">24 Planetary Horas (Sunrise-to-Sunrise)</h2>
          <span className="text-xs text-[#6E6557]">Chaldean sequence anchored to {p.vara.ruler}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-[#C6A45B]/15">
          {p.planetaryHoras.map((h) => (
            <div key={h.horaNumber} className="bg-white p-3.5 space-y-1">
              <div className="text-[11px] text-[#6E6557] font-mono tabular-nums">
                #{h.horaNumber} · {h.period}
              </div>
              <div className={`text-sm font-semibold ${h.isAuspicious ? 'text-[#9A7225]' : 'text-[#1C1915]'}`}>
                {h.planet}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#4A4236]">
                {h.startLocal.slice(0, 5)} – {h.endLocal.slice(0, 5)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
