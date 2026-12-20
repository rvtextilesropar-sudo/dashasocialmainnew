import { VisualTheme } from './theme_engine';

export type FrameStyleId =
  | 'temple_toran'
  | 'nakshatra_chakra'
  | 'sacred_yantra'
  | 'surya_chandra'
  | 'navagraha_stars'
  | 'editorial_luxe';

export interface FrameStyleMeta {
  id: FrameStyleId;
  name: string;
  hindiName: string;
  description: string;
  optimizedForVerticalReels: boolean;
}

export interface VerticalReelPreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  frameStyle: FrameStyleId;
  themeName: string;
  recommendedFor: 'rashifal' | 'panchang' | 'numerology' | 'all';
  enableParticles: boolean;
  enableDynamicFrame: boolean;
  watermarkPosition: 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right' | 'center_subtle';
}

export const FRAME_STYLES: Record<FrameStyleId, FrameStyleMeta> = {
  temple_toran: {
    id: 'temple_toran',
    name: 'Temple Toran Gold',
    hindiName: 'मंदिर तोरण स्वर्ण',
    description: 'Ornate Vedic temple arch crown, double filigree pillars, and lotus corner medallions.',
    optimizedForVerticalReels: true,
  },
  nakshatra_chakra: {
    id: 'nakshatra_chakra',
    name: 'Nakshatra Chakra Dial',
    hindiName: 'नक्षत्र चक्र मंडला',
    description: 'Calibrated 12-house astronomical dial markings with golden compass perimeter ticks.',
    optimizedForVerticalReels: true,
  },
  sacred_yantra: {
    id: 'sacred_yantra',
    name: 'Sacred Sri Yantra',
    hindiName: 'श्री यंत्र ज्यामिति',
    description: 'Interlocking sacred-geometry yantra corners, stepped lotus brackets, and hairline double frame.',
    optimizedForVerticalReels: true,
  },
  surya_chandra: {
    id: 'surya_chandra',
    name: 'Surya-Chandra Eclipse',
    hindiName: 'सूर्य-चंद्र प्रभा',
    description: 'Radiant solar corona & crescent moon arch centerpiece with warm golden halo rails.',
    optimizedForVerticalReels: true,
  },
  navagraha_stars: {
    id: 'navagraha_stars',
    name: 'Navagraha Constellation',
    hindiName: 'नवग्रह तारामंडल',
    description: 'Golden constellation lines anchoring corners with orbital rings and 4-point Vedic stars.',
    optimizedForVerticalReels: true,
  },
  editorial_luxe: {
    id: 'editorial_luxe',
    name: 'Royal Editorial Minimal',
    hindiName: 'शाही संपादकीय फ्रेम',
    description: 'Ultra-crisp luxury hairline double border with geometric corner brackets for maximum breathing room.',
    optimizedForVerticalReels: true,
  },
};

export const VERTICAL_REEL_PRESETS: VerticalReelPreset[] = [
  {
    id: 'vedic_mandir_reel',
    name: 'Vedic Mandir Daily Reel',
    tagline: 'Temple Toran · Royal Saffron',
    description: 'Signature Reels/Shorts look with temple crown arch, high-contrast Devanagari cards, and golden stardust.',
    frameStyle: 'temple_toran',
    themeName: 'Royal Saffron',
    recommendedFor: 'rashifal',
    enableParticles: true,
    enableDynamicFrame: true,
    watermarkPosition: 'top_right',
  },
  {
    id: 'nakshatra_cosmos_reel',
    name: 'Nakshatra Cosmos Wheel',
    tagline: 'Chakra Dial · Cosmic Indigo',
    description: 'Deep indigo celestial vault with astronomical degree ticks and 12-house chakra halo.',
    frameStyle: 'nakshatra_chakra',
    themeName: 'Cosmic Indigo',
    recommendedFor: 'rashifal',
    enableParticles: true,
    enableDynamicFrame: true,
    watermarkPosition: 'top_right',
  },
  {
    id: 'sri_yantra_luxury_reel',
    name: 'Sri Yantra Midnight Gold',
    tagline: 'Sacred Yantra · Midnight Gold',
    description: 'Architectural geometric corner yantras paired with obsidian velvet contrast and champagne gold.',
    frameStyle: 'sacred_yantra',
    themeName: 'Midnight Gold',
    recommendedFor: 'numerology',
    enableParticles: true,
    enableDynamicFrame: true,
    watermarkPosition: 'top_right',
  },
  {
    id: 'surya_eclipse_reel',
    name: 'Surya-Chandra Panchang Reel',
    tagline: 'Eclipse Crown · Crimson Sunrise',
    description: 'Designed specifically for daily Panchang, Sunrise/Sunset, Tithi, and Muhurat vertical reels.',
    frameStyle: 'surya_chandra',
    themeName: 'Crimson Sunrise',
    recommendedFor: 'panchang',
    enableParticles: true,
    enableDynamicFrame: true,
    watermarkPosition: 'top_right',
  },
  {
    id: 'emerald_navagraha_reel',
    name: 'Emerald Navagraha Transit',
    tagline: 'Constellation · Emerald Vedic',
    description: 'Luminous emerald depth with golden star-map corners suited for planetary transit updates.',
    frameStyle: 'navagraha_stars',
    themeName: 'Emerald Vedic',
    recommendedFor: 'all',
    enableParticles: true,
    enableDynamicFrame: true,
    watermarkPosition: 'top_right',
  },
  {
    id: 'editorial_copper_reel',
    name: 'Editorial Vedic Briefing',
    tagline: 'Editorial Minimal · Deep Copper',
    description: 'Clean luxury broadcast frame giving extra visual space for detailed Hindi horoscopes.',
    frameStyle: 'editorial_luxe',
    themeName: 'Deep Copper',
    recommendedFor: 'all',
    enableParticles: true,
    enableDynamicFrame: true,
    watermarkPosition: 'top_right',
  },
];

export function normalizeFrameStyle(style?: string | null): FrameStyleId {
  if (style && style in FRAME_STYLES) return style as FrameStyleId;
  return 'temple_toran';
}

export function buildFrameOrnamentSvg(
  width: number,
  height: number,
  theme: VisualTheme,
  frameStyle: FrameStyleId = 'temple_toran'
): string {
  const bx1 = 22;
  const by1 = 22;
  const bx2 = width - 22;
  const by2 = height - 22;
  const wOuter = width - 44;
  const hOuter = height - 44;
  const cx = width / 2;
  const cy = height / 2;

  const baseBorders = `
    <rect x="${bx1}" y="${by1}" width="${wOuter}" height="${hOuter}" rx="20" fill="none" stroke="url(#goldStroke)" stroke-opacity="0.88" stroke-width="2.5"/>
    <rect x="${bx1 + 9}" y="${by1 + 9}" width="${wOuter - 18}" height="${hOuter - 18}" rx="15" fill="none" stroke="${theme.accent}" stroke-opacity="0.36" stroke-width="1.1"/>
  `;

  if (frameStyle === 'editorial_luxe') {
    const cLen = 44;
    return `
      ${baseBorders}
      <path d="M ${bx1} ${by1 + cLen} L ${bx1} ${by1} L ${bx1 + cLen} ${by1}" fill="none" stroke="#FFF4CC" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M ${bx2 - cLen} ${by1} L ${bx2} ${by1} L ${bx2} ${by1 + cLen}" fill="none" stroke="#FFF4CC" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M ${bx1} ${by2 - cLen} L ${bx1} ${by2} L ${bx1 + cLen} ${by2}" fill="none" stroke="#FFF4CC" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M ${bx2 - cLen} ${by2} L ${bx2} ${by2} L ${bx2} ${by2 - cLen}" fill="none" stroke="#FFF4CC" stroke-width="4.2" stroke-linecap="round"/>
      <line x1="${cx - 120}" y1="${by1}" x2="${cx + 120}" y2="${by1}" stroke="#FFF4CC" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="${cx - 120}" y1="${by2}" x2="${cx + 120}" y2="${by2}" stroke="#FFF4CC" stroke-width="3.2" stroke-linecap="round"/>
      <polygon points="${cx},${by1 - 5} ${cx + 9},${by1} ${cx},${by1 + 5} ${cx - 9},${by1}" fill="#FFF4CC"/>
      <polygon points="${cx},${by2 - 5} ${cx + 9},${by2} ${cx},${by2 + 5} ${cx - 9},${by2}" fill="#FFF4CC"/>
    `;
  }

  if (frameStyle === 'nakshatra_chakra') {
    const ticks: string[] = [];
    const topStep = Math.round(wOuter / 16);
    for (let x = bx1 + 48; x <= bx2 - 48; x += topStep) {
      ticks.push(`<line x1="${x}" y1="${by1 + 2}" x2="${x}" y2="${by1 + 10}" stroke="#F8D98B" stroke-opacity="0.6" stroke-width="1.4"/>`);
      ticks.push(`<line x1="${x}" y1="${by2 - 10}" x2="${x}" y2="${by2 - 2}" stroke="#F8D98B" stroke-opacity="0.6" stroke-width="1.4"/>`);
    }
    const sideStep = Math.round(hOuter / 20);
    for (let y = by1 + 60; y <= by2 - 60; y += sideStep) {
      ticks.push(`<line x1="${bx1 + 2}" y1="${y}" x2="${bx1 + 10}" y2="${y}" stroke="#F8D98B" stroke-opacity="0.52" stroke-width="1.4"/>`);
      ticks.push(`<line x1="${bx2 - 10}" y1="${y}" x2="${bx2 - 2}" y2="${y}" stroke="#F8D98B" stroke-opacity="0.52" stroke-width="1.4"/>`);
    }
    const corners = [
      [bx1 + 18, by1 + 18],
      [bx2 - 18, by1 + 18],
      [bx1 + 18, by2 - 18],
      [bx2 - 18, by2 - 18],
    ]
      .map(
        ([px, py]) => `
          <circle cx="${px}" cy="${py}" r="14" fill="#060A17" fill-opacity="0.85" stroke="url(#goldStroke)" stroke-width="1.8"/>
          <circle cx="${px}" cy="${py}" r="5" fill="#FFF0BE"/>
          <circle cx="${px}" cy="${py}" r="21" fill="none" stroke="${theme.accent}" stroke-opacity="0.4" stroke-dasharray="3 4" stroke-width="1.2"/>
        `
      )
      .join('');
    return `
      ${baseBorders}
      ${ticks.join('')}
      ${corners}
      <circle cx="${cx}" cy="${by1}" r="10" fill="#060A17" stroke="#FFF0BE" stroke-width="2"/>
      <circle cx="${cx}" cy="${by1}" r="4" fill="#FFF0BE"/>
      <circle cx="${cx}" cy="${by2}" r="10" fill="#060A17" stroke="#FFF0BE" stroke-width="2"/>
      <circle cx="${cx}" cy="${by2}" r="4" fill="#FFF0BE"/>
    `;
  }

  if (frameStyle === 'sacred_yantra') {
    const cornerBracket = (ox: number, oy: number, sx: number, sy: number) => `
      <g stroke="url(#goldStroke)" fill="none" stroke-linecap="round">
        <path d="M ${ox} ${oy + sy * 54} L ${ox} ${oy} L ${ox + sx * 54} ${oy}" stroke-width="4" stroke="#FFF0BE"/>
        <path d="M ${ox + sx * 14} ${oy + sy * 36} L ${ox + sx * 14} ${oy + sy * 14} L ${ox + sx * 36} ${oy + sy * 14}" stroke-width="2"/>
        <polygon points="${ox + sx * 22},${oy + sy * 8} ${ox + sx * 36},${oy + sy * 22} ${ox + sx * 22},${oy + sy * 36} ${ox + sx * 8},${oy + sy * 22}" fill="#060A17" fill-opacity="0.7" stroke-width="1.6"/>
        <circle cx="${ox + sx * 22}" cy="${oy + sy * 22}" r="3.5" fill="#FFF4CC"/>
      </g>
    `;
    return `
      ${baseBorders}
      ${cornerBracket(bx1, by1, 1, 1)}
      ${cornerBracket(bx2, by1, -1, 1)}
      ${cornerBracket(bx1, by2, 1, -1)}
      ${cornerBracket(bx2, by2, -1, -1)}
      <!-- Top & Bottom Sacred Diamond Yantra Crests -->
      <polygon points="${cx},${by1 - 9} ${cx + 26},${by1} ${cx},${by1 + 9} ${cx - 26},${by1}" fill="#060A17" stroke="#FFF0BE" stroke-width="2"/>
      <polygon points="${cx},${by1 - 4} ${cx + 10},${by1} ${cx},${by1 + 4} ${cx - 10},${by1}" fill="#FFF0BE"/>
      <polygon points="${cx},${by2 - 9} ${cx + 26},${by2} ${cx},${by2 + 9} ${cx - 26},${by2}" fill="#060A17" stroke="#FFF0BE" stroke-width="2"/>
      <polygon points="${cx},${by2 - 4} ${cx + 10},${by2} ${cx},${by2 + 4} ${cx - 10},${by2}" fill="#FFF0BE"/>
    `;
  }

  if (frameStyle === 'surya_chandra') {
    return `
      ${baseBorders}
      <!-- Top Surya Solar Corona Arch -->
      <path d="M ${cx - 90} ${by1} Q ${cx} ${by1 - 16} ${cx + 90} ${by1}" fill="none" stroke="#FFF0BE" stroke-width="3"/>
      <circle cx="${cx}" cy="${by1 + 4}" r="14" fill="#060A17" stroke="#FFF0BE" stroke-width="2.2"/>
      <circle cx="${cx}" cy="${by1 + 4}" r="6" fill="#F8D98B"/>
      <path d="M ${cx - 26} ${by1 + 4} L ${cx - 18} ${by1 + 4} M ${cx + 18} ${by1 + 4} L ${cx + 26} ${by1 + 4}" stroke="#FFF0BE" stroke-width="2.2"/>
      <!-- Bottom Chandra Crescent Emblem -->
      <circle cx="${cx}" cy="${by2 - 2}" r="13" fill="#060A17" stroke="#FFF0BE" stroke-width="2"/>
      <path d="M ${cx - 4} ${by2 - 9} A 8 8 0 1 0 ${cx + 7} ${by2 + 3} A 6 6 0 1 1 ${cx - 4} ${by2 - 9} Z" fill="#FFF0BE"/>
      <!-- Warm Halo Side Brackets -->
      <path d="M ${bx1} ${cy - 80} L ${bx1 + 6} ${cy} L ${bx1} ${cy + 80}" fill="none" stroke="#F8D98B" stroke-width="2.5"/>
      <path d="M ${bx2} ${cy - 80} L ${bx2 - 6} ${cy} L ${bx2} ${cy + 80}" fill="none" stroke="#F8D98B" stroke-width="2.5"/>
      <circle cx="${bx1 + 14}" cy="${by1 + 14}" r="4.5" fill="#FFF0BE"/>
      <circle cx="${bx2 - 14}" cy="${by1 + 14}" r="4.5" fill="#FFF0BE"/>
      <circle cx="${bx1 + 14}" cy="${by2 - 14}" r="4.5" fill="#FFF0BE"/>
      <circle cx="${bx2 - 14}" cy="${by2 - 14}" r="4.5" fill="#FFF0BE"/>
    `;
  }

  if (frameStyle === 'navagraha_stars') {
    const star4 = (sx: number, sy: number, r: number) =>
      `<path d="M ${sx} ${sy - r} L ${sx + r * 0.25} ${sy - r * 0.25} L ${sx + r} ${sy} L ${sx + r * 0.25} ${sy + r * 0.25} L ${sx} ${sy + r} L ${sx - r * 0.25} ${sy + r * 0.25} L ${sx - r} ${sy} L ${sx - r * 0.25} ${sy - r * 0.25} Z" fill="#FFF4CC"/>`;
    return `
      ${baseBorders}
      <!-- Corner Constellation Lines -->
      <polyline points="${bx1 + 18},${by1 + 62} ${bx1 + 18},${by1 + 18} ${bx1 + 66},${by1 + 18} ${bx1 + 36},${by1 + 38}" fill="none" stroke="#F8D98B" stroke-opacity="0.7" stroke-width="1.5"/>
      <polyline points="${bx2 - 18},${by1 + 62} ${bx2 - 18},${by1 + 18} ${bx2 - 66},${by1 + 18} ${bx2 - 36},${by1 + 38}" fill="none" stroke="#F8D98B" stroke-opacity="0.7" stroke-width="1.5"/>
      <polyline points="${bx1 + 18},${by2 - 62} ${bx1 + 18},${by2 - 18} ${bx1 + 66},${by2 - 18} ${bx1 + 36},${by2 - 38}" fill="none" stroke="#F8D98B" stroke-opacity="0.7" stroke-width="1.5"/>
      <polyline points="${bx2 - 18},${by2 - 62} ${bx2 - 18},${by2 - 18} ${bx2 - 66},${by2 - 18} ${bx2 - 36},${by2 - 38}" fill="none" stroke="#F8D98B" stroke-opacity="0.7" stroke-width="1.5"/>
      ${star4(bx1 + 18, by1 + 18, 12)}
      ${star4(bx2 - 18, by1 + 18, 12)}
      ${star4(bx1 + 18, by2 - 18, 12)}
      ${star4(bx2 - 18, by2 - 18, 12)}
      ${star4(bx1 + 66, by1 + 18, 6)}
      ${star4(bx2 - 66, by1 + 18, 6)}
      ${star4(cx, by1, 10)}
      ${star4(cx, by2, 10)}
    `;
  }

  // Default: 'temple_toran' (Ornate Vedic Temple Arch Crown + Twin Filigree Pillars + Lotus Corner Medallions)
  const lotusCorner = (lx: number, ly: number) => `
    <circle cx="${lx}" cy="${ly}" r="14" fill="#060A17" fill-opacity="0.88" stroke="#FFF0BE" stroke-width="1.8"/>
    <circle cx="${lx}" cy="${ly}" r="7" fill="none" stroke="${theme.accent}" stroke-width="1.4"/>
    <circle cx="${lx}" cy="${ly}" r="3.5" fill="#FFF0BE"/>
  `;
  return `
    ${baseBorders}
    <!-- Temple Toran Scalloped Crown Arch -->
    <path d="M ${cx - 140} ${by1} Q ${cx - 70} ${by1 - 16} ${cx} ${by1 - 12} Q ${cx + 70} ${by1 - 16} ${cx + 140} ${by1}" fill="none" stroke="#FFF0BE" stroke-width="3"/>
    <polygon points="${cx},${by1 - 10} ${cx + 18},${by1 + 2} ${cx},${by1 + 12} ${cx - 18},${by1 + 2}" fill="#060A17" stroke="#FFF0BE" stroke-width="2"/>
    <circle cx="${cx}" cy="${by1 + 1}" r="3.5" fill="#FFF0BE"/>
    <!-- Twin Pillar Side Notches -->
    <path d="M ${bx1 - 3} ${cy - 90} L ${bx1 + 12} ${cy - 75} L ${bx1 + 12} ${cy + 75} L ${bx1 - 3} ${cy + 90}" fill="none" stroke="#F8D98B" stroke-width="2"/>
    <path d="M ${bx2 + 3} ${cy - 90} L ${bx2 - 12} ${cy - 75} L ${bx2 - 12} ${cy + 75} L ${bx2 + 3} ${cy + 90}" fill="none" stroke="#F8D98B" stroke-width="2"/>
    <!-- Corner Heavy Golden Brackets & Lotus Medallions -->
    <path d="M ${bx1} ${by1 + 52} L ${bx1} ${by1} L ${bx1 + 52} ${by1}" fill="none" stroke="#FFF0BE" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M ${bx2 - 52} ${by1} L ${bx2} ${by1} L ${bx2} ${by1 + 52}" fill="none" stroke="#FFF0BE" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M ${bx1} ${by2 - 52} L ${bx1} ${by2} L ${bx1 + 52} ${by2}" fill="none" stroke="#FFF0BE" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M ${bx2 - 52} ${by2} L ${bx2} ${by2} L ${bx2} ${by2 - 52}" fill="none" stroke="#FFF0BE" stroke-width="4.5" stroke-linecap="round"/>
    ${lotusCorner(bx1 + 18, by1 + 18)}
    ${lotusCorner(bx2 - 18, by1 + 18)}
    ${lotusCorner(bx1 + 18, by2 - 18)}
    ${lotusCorner(bx2 - 18, by2 - 18)}
    <polygon points="${cx},${by2 - 7} ${cx + 16},${by2} ${cx},${by2 + 7} ${cx - 16},${by2}" fill="#FFF0BE"/>
  `;
}

const RASHI_GLYPH_MAP: Record<string, { symbol: string; sanskrit: string }> = {
  mesh: { symbol: '♈', sanskrit: 'मेष' },
  vrishabh: { symbol: '♉', sanskrit: 'वृषभ' },
  mithun: { symbol: '♊', sanskrit: 'मिथुन' },
  kark: { symbol: '♋', sanskrit: 'कर्क' },
  singh: { symbol: '♌', sanskrit: 'सिंह' },
  kanya: { symbol: '♍', sanskrit: 'कन्या' },
  tula: { symbol: '♎', sanskrit: 'तुला' },
  vrishchik: { symbol: '♏', sanskrit: 'वृश्चिक' },
  dhanu: { symbol: '♐', sanskrit: 'धनु' },
  makar: { symbol: '♑', sanskrit: 'मकर' },
  kumbh: { symbol: '♒', sanskrit: 'कुंभ' },
  meen: { symbol: '♓', sanskrit: 'मीन' },
};

/**
 * Generates an intricate concentric astrological medallion crest SVG for Rashifal, Panchang, or Mulank slides.
 */
export function buildAstrologyCrestSvg(params: {
  cx: number;
  cy: number;
  radius: number;
  signOrNumber?: string;
  theme: VisualTheme;
}): string {
  const { cx, cy, radius, signOrNumber, theme } = params;
  const key = (signOrNumber || '').toLowerCase();
  const rashi = RASHI_GLYPH_MAP[key];
  let centerSymbol = 'ॐ';
  if (rashi) {
    centerSymbol = rashi.symbol;
  } else if (key.startsWith('mulank-')) {
    centerSymbol = key.replace('mulank-', '');
  } else if (key === 'daily' || key === 'panchang') {
    centerSymbol = '☀';
  }

  // Generate 12 delicate degree spokes around the medallion
  const spokes = Array.from({ length: 12 }, (_, idx) => {
    const rad = (idx * 30 * Math.PI) / 180;
    const x1 = cx + Math.cos(rad) * (radius - 7);
    const y1 = cy + Math.sin(rad) * (radius - 7);
    const x2 = cx + Math.cos(rad) * (radius + 3);
    const y2 = cy + Math.sin(rad) * (radius + 3);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#F8D98B" stroke-opacity="0.72" stroke-width="1.6"/>`;
  }).join('');

  return `
    <g filter="url(#crispShadow)">
      <circle cx="${cx}" cy="${cy}" r="${radius + 14}" fill="url(#goldGlow)" opacity="0.32"/>
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="#060A17" fill-opacity="0.94" stroke="url(#goldStroke)" stroke-width="2.5"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.max(10, radius - 9)}" fill="none" stroke="${theme.accent}" stroke-opacity="0.45" stroke-dasharray="3 3" stroke-width="1.2"/>
      ${spokes}
      <text x="${cx}" y="${cy + Math.round(radius * 0.25)}" text-anchor="middle" fill="#FFF4CC" font-family="DejaVu Sans, sans-serif" font-weight="bold" font-size="${Math.round(radius * 0.72)}">${centerSymbol}</text>
    </g>
  `;
}
