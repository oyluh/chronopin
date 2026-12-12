import React from 'react';
import {
  Clock,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Palette,
  X,
} from 'lucide-react';
import { ClockSettings, FormattedZoneTime, LayoutMode, SelectedZone } from '../types/clock';
import { THEME_PRESETS } from '../utils/themes';
import { ClockCard } from './ClockCard';

interface FloatingClockViewProps {
  zones: SelectedZone[];
  formattedMap: Map<string, FormattedZoneTime>;
  settings: ClockSettings;
  onUpdateSettings: (next: ClockSettings) => void;
  onClose: () => void;
  onResizePreset?: (width: number, height: number) => void;
  isScrubbing?: boolean;
  onResetLive?: () => void;
  dragHandleProps?: React.HTMLAttributes<HTMLDivElement>;
}

const LAYOUT_ORDER: LayoutMode[] = ['auto', 'horizontal', 'vertical', 'compact'];

export const FloatingClockView: React.FC<FloatingClockViewProps> = ({
  zones,
  formattedMap,
  settings,
  onUpdateSettings,
  onClose,
  onResizePreset,
  isScrubbing,
  onResetLive,
  dragHandleProps,
}) => {
  const cycleTheme = () => {
    const idx = THEME_PRESETS.findIndex((t) => t.id === settings.themeId);
    const next = THEME_PRESETS[(idx + 1) % THEME_PRESETS.length];
    onUpdateSettings({
      ...settings,
      themeId: next.id,
      customOverrides: { ...settings.customOverrides, enabled: false },
    });
  };

  const cycleLayout = () => {
    const idx = LAYOUT_ORDER.indexOf(settings.pipLayout);
    const next = LAYOUT_ORDER[(idx + 1) % LAYOUT_ORDER.length];
    onUpdateSettings({ ...settings, pipLayout: next });
  };

  const cycleClockStyle = () => {
    const order = ['digital', 'analog', 'hybrid'] as const;
    const idx = order.indexOf(settings.clockStyle);
    onUpdateSettings({ ...settings, clockStyle: order[(idx + 1) % order.length] });
  };

  const isCompact = settings.pipLayout === 'compact';

  return (
    <div className="pip-shell">
      <header className="pip-toolbar" {...dragHandleProps}>
        <div className="pip-toolbar__brand">
          <span className="pip-dot" />
          <span>ChronoPin</span>
          {isScrubbing && onResetLive && (
            <button type="button" className="pip-live-pill" onClick={onResetLive}>
              Preview · Live
            </button>
          )}
        </div>

        <div className="pip-toolbar__actions">
          <button
            type="button"
            className="icon-btn icon-btn--xs"
            onClick={cycleTheme}
            title="Switch theme"
            aria-label="Switch theme"
          >
            <Palette size={13} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--xs"
            onClick={cycleClockStyle}
            title={`Clock style: ${settings.clockStyle}`}
            aria-label="Switch clock style"
          >
            <Clock size={13} />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--xs"
            onClick={cycleLayout}
            title={`Layout: ${settings.pipLayout}`}
            aria-label="Switch layout"
          >
            <LayoutGrid size={13} />
          </button>
          {onResizePreset && (
            <>
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                onClick={() => onResizePreset(300, Math.min(460, 96 + zones.length * 98))}
                title="Compact size"
                aria-label="Compact window size"
              >
                <Minimize2 size={12} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                onClick={() => onResizePreset(560, Math.min(540, 120 + Math.ceil(zones.length / 2) * 168))}
                title="Expanded size"
                aria-label="Expanded window size"
              >
                <Maximize2 size={12} />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-btn icon-btn--xs icon-btn--danger"
            onClick={onClose}
            title="Exit floating clock"
            aria-label="Exit floating clock"
          >
            <X size={14} />
          </button>
        </div>
      </header>

      <main className={`pip-grid pip-grid--${settings.pipLayout}`}>
        {zones.map((zone) => {
          const time = formattedMap.get(zone.id);
          if (!time) return null;
          return (
            <ClockCard
              key={zone.id}
              zone={zone}
              time={time}
              settings={settings}
              isPip
              isCompact={isCompact}
            />
          );
        })}
      </main>
    </div>
  );
};
