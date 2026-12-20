import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Image as ImageIcon } from 'lucide-react';
import { apiFetch, buildMediaUrl, downloadAuthenticatedFile } from '../services/api';
import {
  DEFAULT_VIDEO_TEMPLATE_ID,
  resolveVideoTemplate,
  TEMPLATE_LIST,
  VideoTemplateId,
} from '../shared/videoDesignSystem';
import { FrameStyleId, FrameStyleMeta, VideoDesignCatalogResponse } from '../types/studio';

interface CreativeStudioPageProps {
  selectedDate: string;
  selectedLocationId: string;
}

const FORMATS = [
  { id: 'instagram_poster', label: 'Instagram Poster (1080×1350)' },
  { id: 'youtube_thumbnail', label: 'YouTube Thumbnail (1280×720)' },
  { id: 'facebook_creative', label: 'Facebook Creative (1200×630)' },
  { id: 'carousel_slide', label: 'Carousel Slide (1080×1350)' },
  { id: 'zodiac_card', label: 'Zodiac Card (1080×1080)' },
  { id: 'numerology_card', label: 'Numerology Card (1080×1080)' },
  { id: 'panchang_card', label: 'Panchang Card (1080×1080)' },
];

const SIGNS = ['mesh', 'vrishabh', 'mithun', 'kark', 'singh', 'kanya', 'tula', 'vrishchik', 'dhanu', 'makar', 'kumbh', 'meen'];

export const CreativeStudioPage: React.FC<CreativeStudioPageProps> = ({ selectedDate, selectedLocationId }) => {
  const queryClient = useQueryClient();
  const [format, setFormat] = useState('instagram_poster');
  const [templateId, setTemplateId] = useState<VideoTemplateId>(DEFAULT_VIDEO_TEMPLATE_ID);
  const [designHydrated, setDesignHydrated] = useState(false);
  const [frameStyle, setFrameStyle] = useState<FrameStyleId>('nakshatra_chakra');
  const [signSlug, setSignSlug] = useState('mesh');
  const [language, setLanguage] = useState<'hi' | 'en'>('hi');
  const [generating, setGenerating] = useState(false);

  const { data: designCatalog } = useQuery({
    queryKey: ['video-design-catalog'],
    queryFn: () => apiFetch<VideoDesignCatalogResponse>('/video-design/catalog'),
  });

  useEffect(() => {
    if (designCatalog?.preferences && !designHydrated) {
      const tpl = resolveVideoTemplate(designCatalog.preferences.currentTemplateId);
      setTemplateId(tpl.id);
      setFrameStyle(tpl.defaultFrameStyle);
      setDesignHydrated(true);
    }
  }, [designCatalog, designHydrated]);

  const { data: templatesData } = useQuery({
    queryKey: ['video-templates'],
    queryFn: () => apiFetch<{ frameStyles: FrameStyleMeta[] }>('/videos/templates'),
  });

  const { data } = useQuery({
    queryKey: ['creatives'],
    queryFn: () =>
      apiFetch<{ items: Array<{ id: number; title: string; metadata: string; created_at: string }> }>('/creatives'),
  });

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    const tpl = resolveVideoTemplate(templateId);
    try {
      await apiFetch('/creatives/generate', {
        method: 'POST',
        body: JSON.stringify({
          format,
          templateId: tpl.id,
          themeName: tpl.name,
          frameStyle,
          date: selectedDate,
          locationId: selectedLocationId,
          signSlug,
          language,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['creatives'] });
      queryClient.invalidateQueries({ queryKey: ['data-bank'] });
    } finally {
      setGenerating(false);
    }
  };

  const items = data?.items || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1C1915]">Creative Graphics Studio</h1>
        <p className="text-xs text-[#6E6557] mt-1">
          Programmatic PNG poster, thumbnail, and Panchang card rendering in the Vedic Broadcast Reel design.
        </p>
      </div>

      <form onSubmit={handleGenerate} className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-xs text-[#4A4236] mb-1">Creative Format</label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          >
            {FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#4A4236] mb-1">Design Theme & Deity</label>
          <select
            value={templateId}
            onChange={(e) => {
              const tpl = resolveVideoTemplate(e.target.value);
              setTemplateId(tpl.id);
              setFrameStyle(tpl.defaultFrameStyle);
            }}
            className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          >
            {(designCatalog?.templates || TEMPLATE_LIST).map((t) => (
              <option key={t.id} value={t.id}>
                {t.code} · {t.name} ({t.colors.isLightTheme ? 'Light' : 'Gold'})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#4A4236] mb-1">Astrological Frame</label>
          <select
            value={frameStyle}
            onChange={(e) => setFrameStyle(e.target.value as FrameStyleId)}
            className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          >
            {(templatesData?.frameStyles || [
              { id: 'temple_toran', name: 'Temple Toran Gold' },
              { id: 'nakshatra_chakra', name: 'Nakshatra Chakra Dial' },
              { id: 'sacred_yantra', name: 'Sacred Sri Yantra' },
              { id: 'surya_chandra', name: 'Surya-Chandra Eclipse' },
              { id: 'navagraha_stars', name: 'Navagraha Constellation' },
              { id: 'editorial_luxe', name: 'Royal Editorial Minimal' },
            ]).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#4A4236] mb-1">Zodiac Sign</label>
          <select
            value={signSlug}
            onChange={(e) => setSignSlug(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915] capitalize"
          >
            {SIGNS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-[#4A4236] mb-1">Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'hi' | 'en')}
            className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
          >
            <option value="hi">Hindi</option>
            <option value="en">English</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={generating}
          className="flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] font-semibold text-xs"
        >
          <ImageIcon className="h-4 w-4" />
          <span>{generating ? 'Rendering...' : 'Generate PNG'}</span>
        </button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((item) => {
          const meta = JSON.parse(item.metadata || '{}');
          const streamUrl = buildMediaUrl(`/media/${item.id}/stream`);
          return (
            <div key={item.id} className="bg-white border border-[#C6A45B]/45 rounded-xl overflow-hidden flex flex-col">
              <div className="bg-[#F4EFE4] aspect-video flex items-center justify-center overflow-hidden">
                <img
                  src={streamUrl}
                  alt={item.title}
                  className="max-h-full max-w-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#1C1915] truncate">{item.title}</div>
                  <div className="text-[11px] text-[#6E6557] font-mono tabular-nums mt-0.5">
                    {meta.width}×{meta.height} · {meta.theme}
                    {meta.frameStyle ? ` · ${meta.frameStyle}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile(`/media/${item.id}/stream?download=1`, `dashamarg_${item.id}.png`)}
                  className="p-2 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/45 text-[#9A7225] shrink-0 hover:bg-[#E4DAC4]"
                  aria-label="Download PNG"
                >
                  <Download className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
