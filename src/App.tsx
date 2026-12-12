import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Clock,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  Monitor,
  Palette,
  PictureInPicture2,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { ClockSettings, FormattedZoneTime, PinMode, SelectedZone } from './types/clock';
import { formatZoneTime, getLocalTimeZone } from './utils/timezones';
import { buildThemeCssVars, resolvePalette } from './utils/themes';
import {
  createShareUrl,
  loadSettings,
  loadZones,
  saveSettings,
  saveZones,
} from './utils/storage';
import {
  applyCssVarsToDocument,
  copyStylesToWindow,
  detectPinCapabilities,
  DocumentPiPWindow,
  renderClocksToCanvas,
} from './utils/pipHelpers';
import { ClockCard } from './components/ClockCard';
import { TimezonePickerModal } from './components/TimezonePickerModal';
import { ThemeCustomizer } from './components/ThemeCustomizer';
import { FloatingClockView } from './components/FloatingClockView';
import { InPageFloatingOverlay } from './components/InPageFloatingOverlay';

export const App: React.FC = () => {
  const [zones, setZones] = useState<SelectedZone[]>(() => loadZones());
  const [settings, setSettings] = useState<ClockSettings>(() => loadSettings());
  const [now, setNow] = useState<Date>(() => new Date());
  const [offsetMinutes, setOffsetMinutes] = useState<number>(0);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const [scrubberOpen, setScrubberOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Active persistent screen state
  const [activePinMode, setActivePinMode] = useState<PinMode | null>(null);
  const [portalWindow, setPortalWindow] = useState<Window | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);

  // Video PiP refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pinMenuRef = useRef<HTMLDivElement | null>(null);

  const baseTimeZone = useMemo(() => getLocalTimeZone(), []);
  const capabilities = useMemo(() => detectPinCapabilities(), []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Persist zones & settings
  useEffect(() => saveZones(zones), [zones]);
  useEffect(() => saveSettings(settings), [settings]);

  // Precision aligned clock ticker (zero drift, ultra-low CPU)
  useEffect(() => {
    const needsRaf = settings.smoothSweep && settings.clockStyle !== 'digital';
    if (needsRaf) {
      let rafId = 0;
      const loop = () => {
        setNow(new Date());
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(rafId);
    }

    let timerId = 0;
    const schedule = () => {
      const current = new Date();
      setNow(current);
      const msUntilNextSecond = 1000 - current.getMilliseconds() + 4;
      timerId = window.setTimeout(schedule, msUntilNextSecond);
    };
    schedule();
    return () => window.clearTimeout(timerId);
  }, [settings.smoothSweep, settings.clockStyle]);

  // Effective date (live or scrubbed for meeting planning)
  const displayDate = useMemo(() => {
    if (offsetMinutes === 0) return now;
    return new Date(now.getTime() + offsetMinutes * 60000);
  }, [now, offsetMinutes]);

  // Pre-format all selected zones once per tick
  const formattedMap = useMemo(() => {
    const map = new Map<string, FormattedZoneTime>();
    for (const z of zones) {
      map.set(z.id, formatZoneTime(displayDate, z.timeZone, baseTimeZone, settings));
    }
    return map;
  }, [zones, displayDate, baseTimeZone, settings.use24Hour]);

  // Resolve theme palette & CSS variables
  const palette = useMemo(
    () => resolvePalette(settings.themeId, settings.customOverrides),
    [settings.themeId, settings.customOverrides]
  );

  const cssVars = useMemo(
    () => buildThemeCssVars(palette, settings.font, settings.customOverrides),
    [palette, settings.font, settings.customOverrides]
  );

  // Sync CSS vars to main document and any open persistent portal window
  useEffect(() => {
    applyCssVarsToDocument(document, cssVars);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', palette.bg);
    if (portalWindow && !portalWindow.closed) {
      applyCssVarsToDocument(portalWindow.document, cssVars);
    }
  }, [cssVars, palette.bg, portalWindow]);

  // Keep Video PiP canvas updated whenever active
  useEffect(() => {
    if (activePinMode !== 'video-pip' || !canvasRef.current) return;
    renderClocksToCanvas(canvasRef.current, zones, formattedMap, palette, settings);
  }, [activePinMode, zones, formattedMap, palette, settings]);

  // Close Pin dropdown on outside click
  useEffect(() => {
    if (!pinMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (pinMenuRef.current && !pinMenuRef.current.contains(e.target as Node)) {
        setPinMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [pinMenuOpen]);

  // Clean up any open floating window
  const closeFloating = useCallback(async () => {
    if (portalWindow && !portalWindow.closed) {
      portalWindow.close();
    }
    setPortalWindow(null);
    setPortalContainer(null);

    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // ignore
      }
    }
    setActivePinMode(null);
  }, [portalWindow]);

  // Launch chosen persistent mode
  const launchPinMode = useCallback(
    async (mode: PinMode) => {
      setPinMenuOpen(false);
      await closeFloating();

      const defaultWidth = zones.length === 1 ? 320 : 480;
      const defaultHeight = Math.min(520, Math.max(180, 108 + Math.ceil(zones.length / 2) * 164));

      if (mode === 'doc-pip') {
        if (!capabilities.docPip || !window.documentPictureInPicture) {
          showToast('Always-on-top Document PiP requires Chrome/Edge — trying Video PiP');
          return launchPinMode(capabilities.videoPip ? 'video-pip' : 'popup');
        }
        try {
          const pipWin: DocumentPiPWindow =
            await window.documentPictureInPicture.requestWindow({
              width: defaultWidth,
              height: defaultHeight,
            });
          pipWin.document.title = 'ChronoPin — Floating Clock';
          copyStylesToWindow(pipWin);
          applyCssVarsToDocument(pipWin.document, cssVars);
          pipWin.document.body.className = 'pip-body';

          const mount = pipWin.document.createElement('div');
          mount.id = 'pip-root';
          pipWin.document.body.appendChild(mount);

          pipWin.addEventListener('pagehide', () => {
            setPortalWindow(null);
            setPortalContainer(null);
            setActivePinMode(null);
          });

          setPortalWindow(pipWin);
          setPortalContainer(mount);
          setActivePinMode('doc-pip');
          showToast('Pinned! Drag edges to resize — stays above all apps');
        } catch {
          showToast('Could not open Always-on-Top PiP — switching to Pop-Out window');
          launchPinMode('popup');
        }
        return;
      }

      if (mode === 'video-pip') {
        if (!capabilities.videoPip) {
          showToast('Video PiP is not supported in this browser — using Pop-Out');
          return launchPinMode('popup');
        }
        try {
          const canvas = canvasRef.current;
          const video = videoRef.current;
          if (!canvas || !video) return;

          renderClocksToCanvas(canvas, zones, formattedMap, palette, settings);
          const stream = canvas.captureStream(10);
          video.srcObject = stream;
          await video.play();
          await video.requestPictureInPicture();

          const onLeave = () => {
            setActivePinMode(null);
            video.removeEventListener('leavepictureinpicture', onLeave);
          };
          video.addEventListener('leavepictureinpicture', onLeave);
          setActivePinMode('video-pip');
          showToast('Pinned via Picture-in-Picture! Drag corners to resize');
        } catch {
          showToast('Video PiP was blocked — opening floating overlay');
          setActivePinMode('overlay');
        }
        return;
      }

      if (mode === 'popup') {
        const popup = window.open(
          '',
          'chronopin-floating',
          `popup=yes,width=${defaultWidth},height=${defaultHeight},resizable=yes`
        );
        if (!popup) {
          showToast('Popup blocked — opening in-page floating widget instead');
          setActivePinMode('overlay');
          return;
        }
        popup.document.title = 'ChronoPin — Floating Clock';
        popup.document.body.innerHTML = '';
        copyStylesToWindow(popup);
        applyCssVarsToDocument(popup.document, cssVars);
        popup.document.body.className = 'pip-body';

        const mount = popup.document.createElement('div');
        mount.id = 'pip-root';
        popup.document.body.appendChild(mount);

        popup.addEventListener('beforeunload', () => {
          setPortalWindow(null);
          setPortalContainer(null);
          setActivePinMode(null);
        });

        setPortalWindow(popup);
        setPortalContainer(mount);
        setActivePinMode('popup');
        showToast('Pop-out clock opened! Drag edges to resize');
        return;
      }

      // In-page floating overlay
      setActivePinMode('overlay');
      showToast('Floating widget active — drag title bar to move, corner to resize');
    },
    [capabilities, closeFloating, cssVars, formattedMap, palette, settings, showToast, zones]
  );

  const handlePrimaryPinClick = useCallback(() => {
    if (activePinMode) {
      closeFloating();
    } else {
      launchPinMode(capabilities.recommended);
    }
  }, [activePinMode, capabilities.recommended, closeFloating, launchPinMode]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        setPickerOpen(true);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        setThemeOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrimaryPinClick();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrimaryPinClick]);

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Fullscreen is not supported in this browser');
    }
  };

  // Zone mutations
  const handleToggleZone = useCallback((timeZone: string) => {
    setZones((prev) => {
      const exists = prev.find((z) => z.timeZone === timeZone);
      if (exists) {
        if (prev.length === 1) return prev; // Keep at least 1 clock
        return prev.filter((z) => z.timeZone !== timeZone);
      }
      return [
        ...prev,
        {
          id: `${timeZone}-${Date.now()}`,
          timeZone,
        },
      ];
    });
  }, []);

  const handleRemoveZone = useCallback((id: string) => {
    setZones((prev) => (prev.length <= 1 ? prev : prev.filter((z) => z.id !== id)));
  }, []);

  const handleRenameZone = useCallback((id: string, label: string) => {
    setZones((prev) =>
      prev.map((z) => (z.id === id ? { ...z, label: label || undefined } : z))
    );
  }, []);

  const handleMoveZone = useCallback((id: string, direction: -1 | 1) => {
    setZones((prev) => {
      const idx = prev.findIndex((z) => z.id === id);
      const nextIdx = idx + direction;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  }, []);

  const handleShareConfig = async () => {
    const url = createShareUrl(zones, settings);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Setup link copied! Open it on any browser to restore your clocks & theme');
    } catch {
      window.prompt('Copy your shareable ChronoPin link:', url);
    }
  };

  const handleResizePortal = useCallback(
    (w: number, h: number) => {
      if (portalWindow && !portalWindow.closed) {
        try {
          portalWindow.resizeTo(w, h);
        } catch {
          // Some browsers restrict resizeTo on PiP windows
        }
      }
    },
    [portalWindow]
  );

  const isPinned = activePinMode !== null;

  return (
    <div className="app-shell">
      {/* Hidden elements for Chromeless Video PiP */}
      <canvas ref={canvasRef} className="sr-only-media" />
      <video ref={videoRef} muted playsInline className="sr-only-media" />

      {/* Top Navigation Bar */}
      <header className="topbar">
        <div className="topbar__brand">
          <div className="brand-mark" aria-hidden="true">
            <Clock size={18} />
          </div>
          <div>
            <h1 className="brand-title">ChronoPin</h1>
            <p className="brand-subtitle">Persistent Worldwide Clock · Zero Install</p>
          </div>
        </div>

        <div className="topbar__controls">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setPickerOpen(true)}
            title="Add or remove worldwide timezones (Shortcut: /)"
          >
            <Plus size={16} />
            <span>Timezones</span>
            <span className="count-pill">{zones.length}</span>
          </button>

          <button
            type="button"
            className={`btn btn--secondary ${scrubberOpen || offsetMinutes !== 0 ? 'is-highlighted' : ''}`}
            onClick={() => setScrubberOpen((v) => !v)}
            title="Preview future or past times across all selected zones"
          >
            <SlidersHorizontal size={15} />
            <span className="hide-sm">Time Planner</span>
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setThemeOpen(true)}
            title="Customize theme, colors, font & layout (Shortcut: T)"
          >
            <Palette size={15} />
            <span className="hide-sm">Theme</span>
          </button>

          <button
            type="button"
            className="btn btn--ghost"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen — hide browser bar (F)'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>

          <button
            type="button"
            className="btn btn--ghost"
            onClick={handleShareConfig}
            title="Copy shareable link with your selected clocks and theme"
            aria-label="Copy shareable setup link"
          >
            <Share2 size={15} />
          </button>

          {/* Split Hero Button: Pin to Screen */}
          <div className="split-btn" ref={pinMenuRef}>
            <button
              type="button"
              className={`btn ${isPinned ? 'btn--active-pin' : 'btn--primary'}`}
              onClick={handlePrimaryPinClick}
              title="Pop out a chromeless, resizable always-on-top clock (Shortcut: P)"
            >
              {isPinned ? <PinOff size={16} /> : <Pin size={16} />}
              <span>{isPinned ? 'Unpin Screen' : 'Pin to Screen'}</span>
            </button>
            <button
              type="button"
              className={`btn split-btn__caret ${isPinned ? 'btn--active-pin' : 'btn--primary'}`}
              onClick={() => setPinMenuOpen((v) => !v)}
              aria-label="Choose floating screen mode"
              aria-expanded={pinMenuOpen}
            >
              <ChevronDown size={15} />
            </button>

            {pinMenuOpen && (
              <div className="dropdown-menu" role="menu">
                <div className="dropdown-menu__heading">Floating Screen Mode</div>

                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => launchPinMode('video-pip')}
                  disabled={!capabilities.videoPip}
                >
                  <Monitor size={16} />
                  <div>
                    <div className="dropdown-item__title">
                      Chromeless Float
                      {capabilities.recommended === 'video-pip' && (
                        <span className="tag">No URL Bar</span>
                      )}
                    </div>
                    <div className="dropdown-item__desc">
                      Pure borderless always-on-top PiP — no URL bar, no scrollbars, resizable
                    </div>
                  </div>
                  {activePinMode === 'video-pip' && <Check size={14} className="accent-icon" />}
                </button>

                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => launchPinMode('doc-pip')}
                  disabled={!capabilities.docPip}
                >
                  <PictureInPicture2 size={16} />
                  <div>
                    <div className="dropdown-item__title">
                      Interactive Window
                      {capabilities.recommended === 'doc-pip' && (
                        <span className="tag">Best</span>
                      )}
                    </div>
                    <div className="dropdown-item__desc">
                      {capabilities.docPip
                        ? 'Clickable theme/layout buttons inside float (browser shows slim origin bar)'
                        : 'Requires Chrome, Edge, or Opera on desktop'}
                    </div>
                  </div>
                  {activePinMode === 'doc-pip' && <Check size={14} className="accent-icon" />}
                </button>

                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => launchPinMode('popup')}
                >
                  <Globe size={16} />
                  <div>
                    <div className="dropdown-item__title">Pop-Out Window</div>
                    <div className="dropdown-item__desc">
                      Clean resizable browser window (works in Firefox &amp; all desktops)
                    </div>
                  </div>
                  {activePinMode === 'popup' && <Check size={14} className="accent-icon" />}
                </button>

                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => launchPinMode('overlay')}
                >
                  <Layers size={16} />
                  <div>
                    <div className="dropdown-item__title">In-Page Floating Widget</div>
                    <div className="dropdown-item__desc">
                      Draggable &amp; resizable overlay inside this tab (great on mobile)
                    </div>
                  </div>
                  {activePinMode === 'overlay' && <Check size={14} className="accent-icon" />}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Optional Time Planner / Scrubber Bar */}
      {(scrubberOpen || offsetMinutes !== 0) && (
        <section className="scrubber-bar" aria-label="Meeting time planner">
          <div className="scrubber-bar__info">
            <span className={`live-dot ${offsetMinutes === 0 ? 'is-live' : 'is-preview'}`} />
            <strong>
              {offsetMinutes === 0
                ? 'Live Time'
                : `Previewing ${offsetMinutes > 0 ? '+' : ''}${(offsetMinutes / 60).toFixed(2).replace(/\.00$/, '')} hours`}
            </strong>
            <span className="muted-caption">
              Drag slider to compare meeting times across all your selected zones
            </span>
          </div>
          <div className="scrubber-bar__controls">
            <input
              type="range"
              min={-720}
              max={720}
              step={15}
              value={offsetMinutes}
              onChange={(e) => setOffsetMinutes(parseInt(e.target.value, 10))}
              aria-label="Time offset in minutes"
            />
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setOffsetMinutes(0)}
              disabled={offsetMinutes === 0}
            >
              <RotateCcw size={13} />
              Back to Live
            </button>
          </div>
        </section>
      )}

      {/* Active Floating Banner */}
      {isPinned && activePinMode !== 'overlay' && (
        <div className="pinned-banner">
          <div className="pinned-banner__text">
            <span className="live-dot is-live" />
            <span>
              Your persistent clock is pinned on screen (
              {activePinMode === 'doc-pip'
                ? 'Always-on-Top Window'
                : activePinMode === 'video-pip'
                  ? 'Video Picture-in-Picture'
                  : 'Pop-Out Window'}
              ). Changes to themes or timezones sync live!
            </span>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={closeFloating}>
            <PinOff size={14} />
            Close Floating Clock
          </button>
        </div>
      )}

      {/* Main Clocks Workspace */}
      <main className="workspace">
        <div className="clocks-grid">
          {zones.map((zone, index) => {
            const time = formattedMap.get(zone.id);
            if (!time) return null;
            return (
              <ClockCard
                key={zone.id}
                zone={zone}
                time={time}
                settings={settings}
                index={index}
                total={zones.length}
                onRemove={handleRemoveZone}
                onRename={handleRenameZone}
                onMove={handleMoveZone}
              />
            );
          })}

          <button
            type="button"
            className="add-zone-card"
            onClick={() => setPickerOpen(true)}
          >
            <Plus size={22} />
            <span>Add Timezone</span>
            <small>400+ worldwide zones</small>
          </button>
        </div>
      </main>

      {/* Subtle Footer with Quick Shortcuts */}
      <footer className="app-footer">
        <span>
          Shortcuts: <kbd>/</kbd> Add Timezone · <kbd>T</kbd> Theme · <kbd>P</kbd> Pin to Screen
        </span>
        <span>
          All settings auto-saved locally · Zero installation required
        </span>
      </footer>

      {/* Modals & Drawers */}
      <TimezonePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        selectedZones={zones}
        onToggleZone={handleToggleZone}
        now={displayDate}
        baseTimeZone={baseTimeZone}
        use24Hour={settings.use24Hour}
      />

      <ThemeCustomizer
        open={themeOpen}
        onClose={() => setThemeOpen(false)}
        settings={settings}
        onChange={setSettings}
      />

      {/* Portal into Document PiP or Pop-Out Window */}
      {portalContainer &&
        (activePinMode === 'doc-pip' || activePinMode === 'popup') &&
        createPortal(
          <FloatingClockView
            zones={zones}
            formattedMap={formattedMap}
            settings={settings}
            onUpdateSettings={setSettings}
            onClose={closeFloating}
            onResizePreset={handleResizePortal}
            isScrubbing={offsetMinutes !== 0}
            onResetLive={() => setOffsetMinutes(0)}
          />,
          portalContainer
        )}

      {/* In-Page Draggable/Resizable Floating Widget */}
      {activePinMode === 'overlay' && (
        <InPageFloatingOverlay
          zones={zones}
          formattedMap={formattedMap}
          settings={settings}
          onUpdateSettings={setSettings}
          onClose={closeFloating}
          isScrubbing={offsetMinutes !== 0}
          onResetLive={() => setOffsetMinutes(0)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
