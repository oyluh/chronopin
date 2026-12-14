import { getLocalTimeZone } from './timezones';

export interface TimeSyncResult {
  offsetMs: number; // accurateUtcMs - Date.now()
  detectedTimeZone: string;
  source: 'network' | 'device';
  syncedAt: number;
  provider?: string;
}

function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
    });
  } finally {
    window.clearTimeout(id);
  }
}

async function fetchAccurateUtcOffset(): Promise<{ offsetMs: number; provider: string } | null> {
  // 1. Try timeapi.io (fast, accurate UTC with milliseconds)
  try {
    const t0 = Date.now();
    const res = await fetchWithTimeout('https://timeapi.io/api/time/current/zone?timeZone=UTC');
    const t1 = Date.now();
    if (res.ok) {
      const data = (await res.json()) as {
        year?: number;
        month?: number;
        day?: number;
        hour?: number;
        minute?: number;
        seconds?: number;
        milliSeconds?: number;
        dateTime?: string;
      };
      if (
        typeof data.year === 'number' &&
        typeof data.month === 'number' &&
        typeof data.day === 'number' &&
        typeof data.hour === 'number' &&
        typeof data.minute === 'number' &&
        typeof data.seconds === 'number'
      ) {
        const serverUtcMs = Date.UTC(
          data.year,
          data.month - 1,
          data.day,
          data.hour,
          data.minute,
          data.seconds,
          data.milliSeconds ?? 0
        );
        const rttHalf = (t1 - t0) / 2;
        return {
          offsetMs: Math.round(serverUtcMs + rttHalf - t1),
          provider: 'timeapi.io',
        };
      }
      if (typeof data.dateTime === 'string') {
        const iso = data.dateTime.endsWith('Z') ? data.dateTime : `${data.dateTime}Z`;
        const parsed = Date.parse(iso);
        if (!Number.isNaN(parsed)) {
          const rttHalf = (t1 - t0) / 2;
          return {
            offsetMs: Math.round(parsed + rttHalf - t1),
            provider: 'timeapi.io',
          };
        }
      }
    }
  } catch {
    // Fall through to next provider
  }

  // 2. Try worldtimeapi.org UTC endpoint
  try {
    const t0 = Date.now();
    const res = await fetchWithTimeout('https://worldtimeapi.org/api/timezone/Etc/UTC');
    const t1 = Date.now();
    if (res.ok) {
      const data = (await res.json()) as { utc_datetime?: string; unixtime?: number };
      const parsed = data.utc_datetime
        ? Date.parse(data.utc_datetime)
        : typeof data.unixtime === 'number'
          ? data.unixtime * 1000
          : NaN;
      if (!Number.isNaN(parsed)) {
        const rttHalf = (t1 - t0) / 2;
        return {
          offsetMs: Math.round(parsed + rttHalf - t1),
          provider: 'worldtimeapi.org',
        };
      }
    }
  } catch {
    // Fall through
  }

  return null;
}

async function fetchNetworkTimeZone(): Promise<string | null> {
  const providers: Array<() => Promise<string | null>> = [
    async () => {
      const res = await fetchWithTimeout('https://ipwho.is/');
      if (!res.ok) return null;
      const data = (await res.json()) as { success?: boolean; timezone?: { id?: string } };
      if (data.success !== false && isValidTimeZone(data.timezone?.id)) {
        return data.timezone.id;
      }
      return null;
    },
    async () => {
      const res = await fetchWithTimeout('https://ipapi.co/json/');
      if (!res.ok) return null;
      const data = (await res.json()) as { timezone?: string };
      return isValidTimeZone(data.timezone) ? data.timezone : null;
    },
    async () => {
      const res = await fetchWithTimeout('https://worldtimeapi.org/api/ip');
      if (!res.ok) return null;
      const data = (await res.json()) as { timezone?: string };
      return isValidTimeZone(data.timezone) ? data.timezone : null;
    },
  ];

  for (const attempt of providers) {
    try {
      const tz = await attempt();
      if (tz) return tz;
    } catch {
      // Try next provider
    }
  }

  return null;
}

/**
 * Fetches accurate network UTC time (with RTT/2 compensation) and IP-based IANA timezone,
 * independent of the local device's potentially misconfigured clock or timezone.
 * Gracefully falls back to the device clock/timezone if offline.
 */
export async function syncAccurateTimeAndZone(): Promise<TimeSyncResult> {
  const [timeRes, tzRes] = await Promise.all([
    fetchAccurateUtcOffset(),
    fetchNetworkTimeZone(),
  ]);

  const fallbackTz = getLocalTimeZone();

  return {
    offsetMs: timeRes?.offsetMs ?? 0,
    detectedTimeZone: tzRes ?? fallbackTz,
    source: timeRes || tzRes ? 'network' : 'device',
    syncedAt: Date.now(),
    provider: timeRes?.provider,
  };
}

export function formatSyncOffset(offsetMs: number): string {
  const absSec = Math.round(Math.abs(offsetMs) / 1000);
  if (absSec < 2) return 'Exact (±1s)';
  const sign = offsetMs > 0 ? '+' : '-';
  if (absSec < 60) return `Device off by ${sign}${absSec}s`;
  const mins = Math.floor(absSec / 60);
  const secs = absSec % 60;
  if (mins < 60) return `Device off by ${sign}${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `Device off by ${sign}${hrs}h ${remMins}m`;
}
