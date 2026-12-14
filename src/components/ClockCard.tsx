import React, { useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Moon,
  Pencil,
  Pin,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import { ClockSettings, FormattedZoneTime, SelectedZone } from '../types/clock';
import { formatCityName, formatRegionName } from '../utils/timezones';
import { AnalogClock } from './AnalogClock';

interface ClockCardProps {
  zone: SelectedZone;
  time: FormattedZoneTime;
  settings: ClockSettings;
  isPip?: boolean;
  isCompact?: boolean;
  index?: number;
  total?: number;
  onRemove?: (id: string) => void;
  onRename?: (id: string, label: string) => void;
  onMove?: (id: string, direction: -1 | 1) => void;
  onTogglePin?: (id: string) => void;
  onEditTimeZone?: (id: string) => void;
}

export const ClockCard: React.FC<ClockCardProps> = React.memo(
  ({
    zone,
    time,
    settings,
    isPip = false,
    isCompact = false,
    index = 0,
    total = 1,
    onRemove,
    onRename,
    onMove,
    onTogglePin,
    onEditTimeZone,
  }) => {
    const [editing, setEditing] = useState(false);
    const [draftLabel, setDraftLabel] = useState(zone.label || '');

    const city = formatCityName(zone.timeZone);
    const region = formatRegionName(zone.timeZone);
    const displayName = zone.label?.trim() || city;

    const handleSaveLabel = () => {
      onRename?.(zone.id, draftLabel.trim());
      setEditing(false);
    };

    const DayIcon =
      time.periodOfDay === 'morning'
        ? Sunrise
        : time.periodOfDay === 'afternoon'
          ? Sun
          : time.periodOfDay === 'evening'
            ? Sunset
            : Moon;

    const analogSize = isPip ? (isCompact ? 48 : 74) : settings.clockStyle === 'hybrid' ? 76 : 112;

    return (
      <article
        className={`clock-card ${isPip ? 'clock-card--pip' : ''} ${
          isCompact ? 'clock-card--compact' : ''
        } ${zone.pinned && !isPip ? 'clock-card--pinned' : ''} clock-card--${settings.clockStyle}`}
      >
        <div className="clock-card__header">
          <div className="clock-card__title-group">
            {settings.showDayNight && (
              <span
                className={`day-indicator day-indicator--${time.periodOfDay}`}
                title={`${time.periodOfDay[0].toUpperCase()}${time.periodOfDay.slice(1)}`}
              >
                <DayIcon size={isPip ? 13 : 15} />
              </span>
            )}

            {editing && !isPip ? (
              <form
                className="inline-rename"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveLabel();
                }}
              >
                <input
                  type="text"
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  placeholder={city}
                  autoFocus
                  maxLength={28}
                  onBlur={handleSaveLabel}
                />
                <button type="submit" className="icon-btn icon-btn--xs" title="Save label">
                  <Check size={12} />
                </button>
              </form>
            ) : (
              <div className="clock-card__names">
                <span className="clock-card__city" title={`${displayName} (${zone.timeZone})`}>
                  {displayName}
                </span>
                {!isCompact && (
                  <span className="clock-card__sub">
                    {zone.label?.trim() ? `${city} · ${region}` : region}
                  </span>
                )}
              </div>
            )}
          </div>

          {!isPip && (
            <div className="clock-card__actions">
              {onTogglePin && (
                <button
                  type="button"
                  className={`icon-btn icon-btn--xs ${zone.pinned ? 'icon-btn--pinned' : ''}`}
                  onClick={() => onTogglePin(zone.id)}
                  title={
                    zone.pinned
                      ? 'Pinned to floating screen (click to unpin)'
                      : 'Pin only selected timezone(s) to floating screen'
                  }
                  aria-label={zone.pinned ? `Unpin ${displayName}` : `Pin ${displayName} to screen`}
                  aria-pressed={Boolean(zone.pinned)}
                >
                  <Pin size={13} />
                </button>
              )}
              {onEditTimeZone && (
                <button
                  type="button"
                  className="icon-btn icon-btn--xs"
                  onClick={() => onEditTimeZone(zone.id)}
                  title="Change timezone"
                  aria-label={`Change timezone for ${displayName}`}
                >
                  <Globe size={13} />
                </button>
              )}
              {index > 0 && onMove && (
                <button
                  type="button"
                  className="icon-btn icon-btn--xs"
                  onClick={() => onMove(zone.id, -1)}
                  title="Move earlier"
                  aria-label={`Move ${displayName} earlier`}
                >
                  <ChevronLeft size={14} />
                </button>
              )}
              {index < total - 1 && onMove && (
                <button
                  type="button"
                  className="icon-btn icon-btn--xs"
                  onClick={() => onMove(zone.id, 1)}
                  title="Move later"
                  aria-label={`Move ${displayName} later`}
                >
                  <ChevronRight size={14} />
                </button>
              )}
              {onRename && (
                <button
                  type="button"
                  className="icon-btn icon-btn--xs"
                  onClick={() => {
                    setDraftLabel(zone.label || '');
                    setEditing(true);
                  }}
                  title="Rename label"
                  aria-label={`Rename ${displayName}`}
                >
                  <Pencil size={13} />
                </button>
              )}
              {onRemove && total > 1 && (
                <button
                  type="button"
                  className="icon-btn icon-btn--xs icon-btn--danger"
                  onClick={() => onRemove(zone.id)}
                  title="Remove timezone"
                  aria-label={`Remove ${displayName}`}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="clock-card__body">
          {(settings.clockStyle === 'analog' || settings.clockStyle === 'hybrid') && (
            <div className="clock-card__analog-wrap">
              <AnalogClock
                hour24={time.hour24}
                minute={time.minute}
                second={time.second}
                millisecond={time.millisecond}
                showSeconds={settings.showSeconds}
                smoothSweep={settings.smoothSweep}
                size={analogSize}
              />
            </div>
          )}

          {settings.clockStyle !== 'analog' && (
            <div className="clock-card__time-wrap">
              <span className="clock-card__digits">{time.timeMain}</span>
              <span className="clock-card__side-stack">
                {settings.showSeconds && (
                  <span className="clock-card__seconds">:{time.seconds}</span>
                )}
                {!settings.use24Hour && time.period && (
                  <span className="clock-card__period">{time.period}</span>
                )}
              </span>
            </div>
          )}
        </div>

        <div className="clock-card__footer">
          <div className="clock-card__meta">
            {settings.showDate && (
              <span className="meta-item">
                {time.dateLabel}
                {time.dayDiffLabel && (
                  <span className="pill pill--accent">{time.dayDiffLabel}</span>
                )}
              </span>
            )}
            {settings.showOffset && !isCompact && (
              <span className="meta-item meta-item--muted">
                {time.abbr && time.abbr !== time.offsetLabel ? `${time.abbr} · ` : ''}
                {time.offsetLabel}
              </span>
            )}
          </div>

          <div className="clock-card__badges">
            {zone.pinned && !isPip && (
              <span className="pill pill--pinned" title="Included in your pinned floating screen">
                <Pin size={10} />
                Pinned
              </span>
            )}
            {settings.showWorkingHours && time.isWorkingHours && !isCompact && (
              <span className="pill pill--work" title="Standard business hours (9 AM – 5 PM)">
                <Briefcase size={10} />
                Work
              </span>
            )}
            {settings.showRelativeDiff && (
              <span
                className={`pill ${
                  time.relativeDiff === 'Base' || time.relativeDiff === 'Local'
                    ? 'pill--local'
                    : 'pill--neutral'
                }`}
              >
                {time.relativeDiff}
              </span>
            )}
          </div>
        </div>
      </article>
    );
  }
);
