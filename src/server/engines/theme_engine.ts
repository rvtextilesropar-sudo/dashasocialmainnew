import { resolveVideoTemplate, TEMPLATE_LIST, VideoTemplateConfig } from '../../shared/videoDesignSystem';

export interface VisualTheme {
  id: string;
  name: string;
  bgPrimary: string;
  bgSecondary: string;
  accent: string;
  accentMuted: string;
  textPrimary: string;
  textSecondary: string;
  cardBg: string;
  cardBorder: string;
  isLightTheme?: boolean;
}

function toVisualTheme(t: VideoTemplateConfig): VisualTheme {
  return {
    id: t.id,
    name: t.name,
    bgPrimary: t.colors.bgPrimary,
    bgSecondary: t.colors.bgSecondary,
    accent: t.colors.accent,
    accentMuted: t.colors.accentMuted,
    textPrimary: t.colors.textHeading,
    textSecondary: t.colors.textMuted,
    cardBg: t.colors.surfaceCard,
    cardBorder: t.colors.borderPrimary,
    isLightTheme: t.colors.isLightTheme,
  };
}

export const VISUAL_THEMES: Record<string, VisualTheme> = Object.fromEntries(
  TEMPLATE_LIST.map((t) => [t.name, toVisualTheme(t)])
);

export function getVisualTheme(nameOrId?: string): VisualTheme {
  return toVisualTheme(resolveVideoTemplate(nameOrId));
}

