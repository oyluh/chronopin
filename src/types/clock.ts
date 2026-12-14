export interface SelectedZone {
  id: string;
  timeZone: string;
  label?: string;
  pinned?: boolean;
}

export type ClockStyle = 'digital' | 'analog' | 'hybrid';
export type FontChoice = 'mono' | 'sans' | 'grotesk' | 'serif';
export type LayoutMode = 'auto' | 'horizontal' | 'vertical' | 'compact';
export type PinMode = 'doc-pip' | 'video-pip' | 'popup' | 'overlay';

export interface ThemePalette {
  bg: string;
  bgGradient: string;
  surface: string;
  surfaceHover: string;
  border: string;
  text: string;
  textMuted: string;
  clockColor: string;
  accent: string;
  accentSoft: string;
  isDark: boolean;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  palette: ThemePalette;
}

export interface CustomThemeOverrides {
  enabled: boolean;
  bg?: string;
  surface?: string;
  clockColor?: string;
  accent?: string;
  text?: string;
  borderRadius: number; // 0 - 28 px
  fontScale: number; // 0.75 - 1.4
  cardOpacity: number; // 0.35 - 1
}

export interface ClockSettings {
  use24Hour: boolean;
  showSeconds: boolean;
  showDate: boolean;
  showOffset: boolean;
  showRelativeDiff: boolean;
  showDayNight: boolean;
  showWorkingHours: boolean;
  clockStyle: ClockStyle;
  font: FontChoice;
  themeId: string;
  customOverrides: CustomThemeOverrides;
  pipLayout: LayoutMode;
  smoothSweep: boolean;
  baseTimeZone?: string;
}

export interface ZoneMeta {
  timeZone: string;
  city: string;
  region: string;
  offsetMinutes: number;
  offsetLabel: string;
  abbr: string;
  longName: string;
  searchText: string;
}

export interface FormattedZoneTime {
  timeMain: string; // e.g. "09:42"
  seconds: string; // e.g. "15"
  period: string; // "AM" | "PM" | ""
  hour24: number;
  minute: number;
  second: number;
  millisecond: number;
  dateLabel: string; // e.g. "Sat, Dec 12"
  dayDiffLabel: '' | 'Tomorrow' | 'Yesterday';
  offsetLabel: string; // e.g. "UTC+8"
  abbr: string; // e.g. "PHT"
  relativeDiff: string; // e.g. "Local" | "+13h" | "-5h"
  isDaytime: boolean;
  isWorkingHours: boolean;
  periodOfDay: 'morning' | 'afternoon' | 'evening' | 'night';
}
