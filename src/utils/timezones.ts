import { ClockSettings, FormattedZoneTime, ZoneMeta } from '../types/clock';

const FALLBACK_TIMEZONES = [
  'UTC',
  'Pacific/Midway',
  'Pacific/Honolulu',
  'America/Anchorage',
  'America/Los_Angeles',
  'America/Phoenix',
  'America/Denver',
  'America/Chicago',
  'America/Mexico_City',
  'America/New_York',
  'America/Toronto',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Sao_Paulo',
  'America/Argentina/Buenos_Aires',
  'Atlantic/Reykjavik',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Lisbon',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Europe/Stockholm',
  'Europe/Warsaw',
  'Europe/Athens',
  'Europe/Istanbul',
  'Europe/Moscow',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Tehran',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Kathmandu',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Jakarta',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
  'Asia/Manila',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Taipei',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Australia/Perth',
  'Australia/Adelaide',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Pacific/Auckland',
  'Pacific/Fiji',
];

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  let fmt = formatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { ...options, timeZone });
    formatterCache.set(key, fmt);
  }
  return fmt;
}

export function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getAllSupportedTimeZones(): string[] {
  try {
    const intlAny = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intlAny.supportedValuesOf === 'function') {
      const list = intlAny.supportedValuesOf('timeZone');
      if (list.length > 0) {
        return list.includes('UTC') ? list : ['UTC', ...list];
      }
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_TIMEZONES;
}

export function formatCityName(timeZone: string): string {
  if (timeZone === 'UTC' || timeZone === 'Etc/UTC') return 'UTC';
  const parts = timeZone.split('/');
  return parts[parts.length - 1].replace(/_/g, ' ');
}

export function formatRegionName(timeZone: string): string {
  if (timeZone === 'UTC' || timeZone === 'Etc/UTC') return 'Universal';
  const parts = timeZone.split('/');
  return parts.slice(0, -1).join(' / ').replace(/_/g, ' ') || 'Global';
}

export function getOffsetMinutes(date: Date, timeZone: string): number {
  const fmt = getFormatter(timeZone, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = parseInt(p.value, 10);
    }
  }
  const asUtc = Date.UTC(
    map.year,
    (map.month || 1) - 1,
    map.day || 1,
    map.hour || 0,
    map.minute || 0,
    map.second || 0
  );
  // Compare against date truncated to whole seconds
  const baseUtc = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - baseUtc) / 60000);
}

export function formatUtcOffset(offsetMinutes: number): string {
  if (offsetMinutes === 0) return 'UTC+0';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${String(m).padStart(2, '0')}`;
}

export function getZoneAbbreviation(date: Date, timeZone: string): string {
  if (timeZone === 'UTC') return 'UTC';
  try {
    const parts = getFormatter(timeZone, { timeZoneName: 'short' }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    return tzPart?.value ?? '';
  } catch {
    return '';
  }
}

export function getZoneLongName(date: Date, timeZone: string): string {
  if (timeZone === 'UTC') return 'Coordinated Universal Time';
  try {
    const parts = getFormatter(timeZone, { timeZoneName: 'long' }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    return tzPart?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

let cachedCatalog: ZoneMeta[] | null = null;

export function getZoneCatalog(): ZoneMeta[] {
  if (cachedCatalog) return cachedCatalog;
  const now = new Date();
  const zones = getAllSupportedTimeZones();

  cachedCatalog = zones.map((tz) => {
    const city = formatCityName(tz);
    const region = formatRegionName(tz);
    const offsetMinutes = getOffsetMinutes(now, tz);
    const offsetLabel = formatUtcOffset(offsetMinutes);
    const abbr = getZoneAbbreviation(now, tz);
    const longName = getZoneLongName(now, tz);
    const searchText = `${tz} ${city} ${region} ${offsetLabel} ${abbr} ${longName}`.toLowerCase();

    return {
      timeZone: tz,
      city,
      region,
      offsetMinutes,
      offsetLabel,
      abbr,
      longName,
      searchText,
    };
  });

  // Sort by offset, then city name
  cachedCatalog.sort((a, b) => a.offsetMinutes - b.offsetMinutes || a.city.localeCompare(b.city));
  return cachedCatalog;
}

export function formatRelativeDiff(targetOffsetMin: number, baseOffsetMin: number): string {
  const diff = targetOffsetMin - baseOffsetMin;
  if (diff === 0) return 'Local';
  const sign = diff > 0 ? '+' : '-';
  const abs = Math.abs(diff);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h ${m}m`;
}

export function formatZoneTime(
  date: Date,
  timeZone: string,
  baseTimeZone: string,
  settings: Pick<ClockSettings, 'use24Hour'>
): FormattedZoneTime {
  const fmt = getFormatter(timeZone, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = fmt.formatToParts(date);
  let weekday = '';
  let month = '';
  let day = '';
  let year = '';
  let hour24 = 0;
  let minute = 0;
  let second = 0;

  for (const p of parts) {
    switch (p.type) {
      case 'weekday':
        weekday = p.value;
        break;
      case 'month':
        month = p.value;
        break;
      case 'day':
        day = p.value;
        break;
      case 'year':
        year = p.value;
        break;
      case 'hour':
        hour24 = parseInt(p.value, 10) % 24;
        break;
      case 'minute':
        minute = parseInt(p.value, 10);
        break;
      case 'second':
        second = parseInt(p.value, 10);
        break;
    }
  }

  let displayHour = hour24;
  let period = '';
  if (!settings.use24Hour) {
    period = hour24 >= 12 ? 'PM' : 'AM';
    displayHour = hour24 % 12 || 12;
  }

  const timeMain = `${String(displayHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const seconds = String(second).padStart(2, '0');
  const dateLabel = `${weekday}, ${month} ${day}`;

  // Compare calendar day against base timezone
  const baseFmt = getFormatter(baseTimeZone, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const baseParts = baseFmt.formatToParts(date);
  const bMap: Record<string, number> = {};
  for (const p of baseParts) {
    if (p.type !== 'literal') bMap[p.type] = parseInt(p.value, 10);
  }

  const targetMonthFmt = getFormatter(timeZone, { month: '2-digit' });
  const targetMonthNum = parseInt(targetMonthFmt.format(date), 10);
  const targetDayStamp = Date.UTC(parseInt(year, 10), targetMonthNum - 1, parseInt(day, 10));
  const baseDayStamp = Date.UTC(bMap.year, bMap.month - 1, bMap.day);
  const dayDelta = Math.round((targetDayStamp - baseDayStamp) / 86400000);

  let dayDiffLabel: '' | 'Tomorrow' | 'Yesterday' = '';
  if (dayDelta > 0) dayDiffLabel = 'Tomorrow';
  else if (dayDelta < 0) dayDiffLabel = 'Yesterday';

  const offsetMin = getOffsetMinutes(date, timeZone);
  const baseOffsetMin = getOffsetMinutes(date, baseTimeZone);
  const offsetLabel = formatUtcOffset(offsetMin);
  const abbr = getZoneAbbreviation(date, timeZone);
  const relativeDiff = formatRelativeDiff(offsetMin, baseOffsetMin);

  const isDaytime = hour24 >= 6 && hour24 < 18;
  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const isWorkingHours = !isWeekend && hour24 >= 9 && hour24 < 17;

  let periodOfDay: FormattedZoneTime['periodOfDay'] = 'night';
  if (hour24 >= 5 && hour24 < 12) periodOfDay = 'morning';
  else if (hour24 >= 12 && hour24 < 17) periodOfDay = 'afternoon';
  else if (hour24 >= 17 && hour24 < 21) periodOfDay = 'evening';

  return {
    timeMain,
    seconds,
    period,
    hour24,
    minute,
    second,
    millisecond: date.getMilliseconds(),
    dateLabel,
    dayDiffLabel,
    offsetLabel,
    abbr,
    relativeDiff,
    isDaytime,
    isWorkingHours,
    periodOfDay,
  };
}
