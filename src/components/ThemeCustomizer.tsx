import React from 'react';
import { Palette, RotateCcw, Sliders, X } from 'lucide-react';
import { ClockSettings, ClockStyle, FontChoice, LayoutMode } from '../types/clock';
import { FONT_FAMILIES, resolvePalette, THEME_PRESETS } from '../utils/themes';
import { DEFAULT_SETTINGS } from '../utils/storage';

interface ThemeCustomizerProps {
  open: boolean;
  onClose: () => void;
  settings: ClockSettings;
  onChange: (next: ClockSettings) => void;
}

export const ThemeCustomizer: React.FC<ThemeCustomizerProps> = ({
  open,
  onClose,
  settings,
  onChange,
}) => {
  if (!open) return null;

  const activePalette = resolvePalette(settings.themeId, settings.customOverrides);

  const update = (patch: Partial<ClockSettings>) => {
    onChange({ ...settings, ...patch });
  };

  const updateCustom = (patch: Partial<ClockSettings['customOverrides']>) => {
    onChange({
      ...settings,
      customOverrides: {
        ...settings.customOverrides,
        ...patch,
      },
    });
  };

  const handleResetTheme = () => {
    onChange({
      ...DEFAULT_SETTINGS,
      use24Hour: settings.use24Hour,
    });
  };

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Customize theme and clock display">
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="modal-title-row">
            <Palette size={18} className="accent-icon" />
            <div>
              <h2>Appearance &amp; Display</h2>
              <p className="muted-caption">Applies live to main view &amp; floating screen</p>
            </div>
          </div>
          <div className="drawer-header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={handleResetTheme}
              title="Reset appearance defaults"
              aria-label="Reset appearance defaults"
            >
              <RotateCcw size={15} />
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close panel">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {/* Theme Presets */}
          <section className="control-section">
            <h3>Theme Presets</h3>
            <div className="theme-grid">
              {THEME_PRESETS.map((preset) => {
                const active = settings.themeId === preset.id && !settings.customOverrides.enabled;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`theme-swatch ${active ? 'theme-swatch--active' : ''}`}
                    onClick={() =>
                      onChange({
                        ...settings,
                        themeId: preset.id,
                        customOverrides: {
                          ...settings.customOverrides,
                          enabled: false,
                        },
                      })
                    }
                  >
                    <span
                      className="theme-swatch__preview"
                      style={{ background: preset.palette.bgGradient }}
                    >
                      <span
                        className="theme-swatch__card"
                        style={{
                          background: preset.palette.surface,
                          borderColor: preset.palette.border,
                        }}
                      >
                        <span style={{ color: preset.palette.clockColor }}>12:00</span>
                        <span
                          className="theme-swatch__dot"
                          style={{ background: preset.palette.accent }}
                        />
                      </span>
                    </span>
                    <span className="theme-swatch__name">{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Custom Colors */}
          <section className="control-section">
            <div className="section-row">
              <h3>Custom Colors</h3>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={settings.customOverrides.enabled}
                  onChange={(e) =>
                    updateCustom({
                      enabled: e.target.checked,
                      bg: settings.customOverrides.bg || activePalette.bg,
                      surface: settings.customOverrides.surface || activePalette.surface,
                      clockColor: settings.customOverrides.clockColor || activePalette.clockColor,
                      accent: settings.customOverrides.accent || activePalette.accent,
                      text: settings.customOverrides.text || activePalette.text,
                    })
                  }
                />
                <span className="switch-track" />
              </label>
            </div>
            <div className={`color-grid ${!settings.customOverrides.enabled ? 'is-dimmed' : ''}`}>
              {(
                [
                  ['bg', 'Background'],
                  ['surface', 'Card Surface'],
                  ['clockColor', 'Clock Digits'],
                  ['accent', 'Accent'],
                  ['text', 'Labels & Text'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="color-field">
                  <span>{label}</span>
                  <input
                    type="color"
                    value={settings.customOverrides[key] || activePalette[key]}
                    onChange={(e) =>
                      updateCustom({
                        enabled: true,
                        [key]: e.target.value,
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Clock Style */}
          <section className="control-section">
            <h3>Clock Style</h3>
            <div className="segmented">
              {(['digital', 'analog', 'hybrid'] as ClockStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  className={`segmented__btn ${settings.clockStyle === style ? 'is-active' : ''}`}
                  onClick={() => update({ clockStyle: style })}
                >
                  {style[0].toUpperCase() + style.slice(1)}
                </button>
              ))}
            </div>
          </section>

          {/* Typography */}
          <section className="control-section">
            <h3>Clock Typography</h3>
            <div className="font-grid">
              {(Object.keys(FONT_FAMILIES) as FontChoice[]).map((fontKey) => (
                <button
                  key={fontKey}
                  type="button"
                  className={`font-option ${settings.font === fontKey ? 'is-active' : ''}`}
                  style={{ fontFamily: FONT_FAMILIES[fontKey].css }}
                  onClick={() => update({ font: fontKey })}
                >
                  <span className="font-option__sample">09:42</span>
                  <span className="font-option__label">{FONT_FAMILIES[fontKey].label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Floating Screen Layout */}
          <section className="control-section">
            <h3>Floating Screen Layout</h3>
            <div className="segmented">
              {(
                [
                  ['auto', 'Auto-Fit'],
                  ['horizontal', 'Row'],
                  ['vertical', 'Stack'],
                  ['compact', 'Compact'],
                ] as [LayoutMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`segmented__btn ${settings.pipLayout === mode ? 'is-active' : ''}`}
                  onClick={() => update({ pipLayout: mode })}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Geometry & Scale */}
          <section className="control-section">
            <h3>
              <Sliders size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              Size &amp; Surface
            </h3>
            <label className="range-field">
              <div className="range-field__top">
                <span>Clock Size Scale</span>
                <span>{Math.round(settings.customOverrides.fontScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={settings.customOverrides.fontScale}
                onChange={(e) => updateCustom({ fontScale: parseFloat(e.target.value) })}
              />
            </label>

            <label className="range-field">
              <div className="range-field__top">
                <span>Corner Roundness</span>
                <span>{settings.customOverrides.borderRadius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={28}
                step={2}
                value={settings.customOverrides.borderRadius}
                onChange={(e) => updateCustom({ borderRadius: parseInt(e.target.value, 10) })}
              />
            </label>

            <label className="range-field">
              <div className="range-field__top">
                <span>Card Opacity</span>
                <span>{Math.round(settings.customOverrides.cardOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1}
                step={0.05}
                value={settings.customOverrides.cardOpacity}
                onChange={(e) => updateCustom({ cardOpacity: parseFloat(e.target.value) })}
              />
            </label>
          </section>

          {/* Display Toggles */}
          <section className="control-section">
            <h3>Visible Details</h3>
            <div className="toggle-list">
              {(
                [
                  ['use24Hour', '24-Hour Time Format'],
                  ['showSeconds', 'Show Seconds'],
                  ['showDate', 'Show Date & Day Delta'],
                  ['showOffset', 'Show UTC Offset & Code'],
                  ['showRelativeDiff', 'Show Relative Time Diff'],
                  ['showDayNight', 'Day / Night Indicator'],
                  ['showWorkingHours', 'Business Hours Badge (9–5)'],
                  ['smoothSweep', 'Smooth Analog Sweep (60fps)'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="toggle-row">
                  <span>{label}</span>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={settings[key]}
                      onChange={(e) => update({ [key]: e.target.checked })}
                    />
                    <span className="switch-track" />
                  </span>
                </label>
              ))}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
