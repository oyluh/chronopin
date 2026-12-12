import { CustomThemeOverrides, FontChoice, ThemePalette, ThemePreset } from '../types/clock';

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'midnight',
    name: 'Midnight Obsidian',
    description: 'Deep slate canvas with crisp ice-blue digits',
    palette: {
      bg: '#090d16',
      bgGradient: 'radial-gradient(circle at 18% 0%, #152238 0%, #090d16 58%, #060911 100%)',
      surface: '#111827',
      surfaceHover: '#192338',
      border: 'rgba(148, 163, 184, 0.16)',
      text: '#f1f5f9',
      textMuted: '#94a3b8',
      clockColor: '#f8fafc',
      accent: '#38bdf8',
      accentSoft: 'rgba(56, 189, 248, 0.16)',
      isDark: true,
    },
  },
  {
    id: 'frosted',
    name: 'Frosted Porcelain',
    description: 'Bright airy daylight workspace with cobalt accents',
    palette: {
      bg: '#f1f5f9',
      bgGradient: 'radial-gradient(circle at 12% 0%, #ffffff 0%, #eef2f7 60%, #e2e8f0 100%)',
      surface: '#ffffff',
      surfaceHover: '#f8fafc',
      border: 'rgba(15, 23, 42, 0.1)',
      text: '#0f172a',
      textMuted: '#64748b',
      clockColor: '#0f172a',
      accent: '#2563eb',
      accentSoft: 'rgba(37, 99, 235, 0.12)',
      isDark: false,
    },
  },
  {
    id: 'oled',
    name: 'Pure OLED',
    description: 'True black background for minimal distraction & OLED screens',
    palette: {
      bg: '#000000',
      bgGradient: 'linear-gradient(180deg, #000000 0%, #050507 100%)',
      surface: '#0b0c10',
      surfaceHover: '#14161d',
      border: 'rgba(255, 255, 255, 0.12)',
      text: '#fafafa',
      textMuted: '#8b92a2',
      clockColor: '#ffffff',
      accent: '#a78bfa',
      accentSoft: 'rgba(167, 139, 250, 0.18)',
      isDark: true,
    },
  },
  {
    id: 'amber',
    name: 'Warm Studio',
    description: 'Cozy dark espresso with warm amber clock glow',
    palette: {
      bg: '#120f0d',
      bgGradient: 'radial-gradient(circle at 80% 0%, #2b1e14 0%, #120f0d 62%)',
      surface: '#1c1714',
      surfaceHover: '#26201b',
      border: 'rgba(251, 191, 36, 0.16)',
      text: '#fef3c7',
      textMuted: '#b8a38c',
      clockColor: '#fbbf24',
      accent: '#f59e0b',
      accentSoft: 'rgba(245, 158, 11, 0.18)',
      isDark: true,
    },
  },
  {
    id: 'terminal',
    name: 'Emerald Console',
    description: 'High-legibility dark console with phosphor emerald',
    palette: {
      bg: '#040d0a',
      bgGradient: 'radial-gradient(circle at 20% 0%, #0a261c 0%, #040d0a 65%)',
      surface: '#091813',
      surfaceHover: '#0f241d',
      border: 'rgba(52, 211, 153, 0.18)',
      text: '#ecfdf5',
      textMuted: '#6ee7b7',
      clockColor: '#34d399',
      accent: '#10b981',
      accentSoft: 'rgba(16, 185, 129, 0.18)',
      isDark: true,
    },
  },
  {
    id: 'nordic',
    name: 'Nordic Slate',
    description: 'Calm polar slate with soft frost cyan',
    palette: {
      bg: '#1e2430',
      bgGradient: 'linear-gradient(145deg, #242b38 0%, #1b202b 100%)',
      surface: '#293140',
      surfaceHover: '#323c4e',
      border: 'rgba(136, 192, 208, 0.18)',
      text: '#eceff4',
      textMuted: '#a3b1c6',
      clockColor: '#e5e9f0',
      accent: '#88c0d0',
      accentSoft: 'rgba(136, 192, 208, 0.18)',
      isDark: true,
    },
  },
  {
    id: 'rose',
    name: 'Twilight Rose',
    description: 'Deep plum night sky with luminous rose accents',
    palette: {
      bg: '#140c16',
      bgGradient: 'radial-gradient(circle at 80% 10%, #2d1430 0%, #140c16 62%)',
      surface: '#1f1323',
      surfaceHover: '#2b1a30',
      border: 'rgba(244, 114, 182, 0.18)',
      text: '#fdf2f8',
      textMuted: '#c49cb5',
      clockColor: '#fbcfe8',
      accent: '#f472b6',
      accentSoft: 'rgba(244, 114, 182, 0.18)',
      isDark: true,
    },
  },
  {
    id: 'sand',
    name: 'Paper & Ink',
    description: 'Warm editorial sand with crisp charcoal typography',
    palette: {
      bg: '#f5efe6',
      bgGradient: 'linear-gradient(160deg, #faf6f0 0%, #efe6d8 100%)',
      surface: '#fffcf7',
      surfaceHover: '#f7f1e7',
      border: 'rgba(41, 37, 36, 0.12)',
      text: '#292524',
      textMuted: '#78716c',
      clockColor: '#1c1917',
      accent: '#c2410c',
      accentSoft: 'rgba(194, 65, 12, 0.12)',
      isDark: false,
    },
  },
];

export const FONT_FAMILIES: Record<FontChoice, { label: string; css: string }> = {
  mono: {
    label: 'JetBrains Mono',
    css: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
  grotesk: {
    label: 'Space Grotesk',
    css: "'Space Grotesk', 'Inter', system-ui, -apple-system, sans-serif",
  },
  sans: {
    label: 'Inter Clean',
    css: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
  serif: {
    label: 'Editorial Serif',
    css: "'Playfair Display', Georgia, 'Times New Roman', serif",
  },
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolvePalette(
  themeId: string,
  overrides: CustomThemeOverrides
): ThemePalette {
  const preset = THEME_PRESETS.find((t) => t.id === themeId) ?? THEME_PRESETS[0];
  if (!overrides.enabled) {
    return preset.palette;
  }

  const bg = overrides.bg || preset.palette.bg;
  const surface = overrides.surface || preset.palette.surface;
  const accent = overrides.accent || preset.palette.accent;
  const clockColor = overrides.clockColor || preset.palette.clockColor;
  const text = overrides.text || preset.palette.text;

  return {
    ...preset.palette,
    bg,
    bgGradient: bg,
    surface,
    surfaceHover: surface,
    clockColor,
    accent,
    accentSoft: hexToRgba(accent, 0.18),
    text,
  };
}

export function buildThemeCssVars(
  palette: ThemePalette,
  font: FontChoice,
  overrides: CustomThemeOverrides
): Record<string, string> {
  const surfaceWithOpacity =
    overrides.cardOpacity < 0.99 && palette.surface.startsWith('#')
      ? hexToRgba(palette.surface, overrides.cardOpacity)
      : palette.surface;

  return {
    '--bg': palette.bg,
    '--bg-gradient': palette.bgGradient,
    '--surface': surfaceWithOpacity,
    '--surface-solid': palette.surface,
    '--surface-hover': palette.surfaceHover,
    '--border': palette.border,
    '--text': palette.text,
    '--text-muted': palette.textMuted,
    '--clock-color': palette.clockColor,
    '--accent': palette.accent,
    '--accent-soft': palette.accentSoft,
    '--clock-font': FONT_FAMILIES[font].css,
    '--card-radius': `${overrides.borderRadius}px`,
    '--font-scale': `${overrides.fontScale}`,
    colorScheme: palette.isDark ? 'dark' : 'light',
  };
}
