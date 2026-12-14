import { ClockSettings, SelectedZone } from '../types/clock';
import { getLocalTimeZone } from './timezones';

const STORAGE_KEY_ZONES = 'chronopin.zones.v1';
const STORAGE_KEY_SETTINGS = 'chronopin.settings.v1';

export const DEFAULT_SETTINGS: ClockSettings = {
  use24Hour: false,
  showSeconds: true,
  showDate: true,
  showOffset: true,
  showRelativeDiff: true,
  showDayNight: true,
  showWorkingHours: true,
  clockStyle: 'digital',
  font: 'mono',
  themeId: 'midnight',
  customOverrides: {
    enabled: false,
    borderRadius: 16,
    fontScale: 1,
    cardOpacity: 0.92,
  },
  pipLayout: 'auto',
  smoothSweep: false,
};

export function hasSavedZones(): boolean {
  try {
    if (window.location.hash.startsWith('#s=')) return true;
    return Boolean(localStorage.getItem(STORAGE_KEY_ZONES));
  } catch {
    return false;
  }
}

export function getDefaultZones(detectedTz?: string): SelectedZone[] {
  const local = detectedTz || getLocalTimeZone();
  const candidates = [local, 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
  const seen = new Set<string>();
  const result: SelectedZone[] = [];

  for (const tz of candidates) {
    if (!seen.has(tz)) {
      seen.add(tz);
      result.push({
        id: result.length === 0 ? 'auto-primary-0' : `${tz}-${result.length}`,
        timeZone: tz,
        pinned: result.length === 0,
      });
    }
  }
  return result;
}

export function loadZones(): SelectedZone[] {
  const fromHash = readStateFromHash();
  if (fromHash?.zones && fromHash.zones.length > 0) {
    return fromHash.zones;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ZONES);
    if (!raw) return getDefaultZones();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return getDefaultZones();
}

export function saveZones(zones: SelectedZone[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_ZONES, JSON.stringify(zones));
  } catch {
    // ignore quota errors
  }
}

export function loadSettings(): ClockSettings {
  const fromHash = readStateFromHash();
  if (fromHash?.settings) {
    return mergeSettings(fromHash.settings);
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return mergeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function mergeSettings(partial: Partial<ClockSettings>): ClockSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    customOverrides: {
      ...DEFAULT_SETTINGS.customOverrides,
      ...(partial.customOverrides || {}),
    },
  };
}

export function saveSettings(settings: ClockSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

interface SharePayload {
  zones: SelectedZone[];
  settings: ClockSettings;
}

export function createShareUrl(zones: SelectedZone[], settings: ClockSettings): string {
  const payload: SharePayload = { zones, settings };
  const json = JSON.stringify(payload);
  const encoded = btoa(unescape(encodeURIComponent(json)));
  const url = new URL(window.location.href);
  url.hash = `s=${encoded}`;
  return url.toString();
}

function readStateFromHash(): Partial<SharePayload> | null {
  try {
    const hash = window.location.hash;
    if (!hash.startsWith('#s=')) return null;
    const encoded = hash.slice(3);
    const json = decodeURIComponent(escape(atob(encoded)));
    const parsed = JSON.parse(json) as Partial<SharePayload>;
    // Clean hash after loading so edits aren't confused with old URL
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return parsed;
  } catch {
    return null;
  }
}
