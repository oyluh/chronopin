import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Clock,
  Compass,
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
  RefreshCw,
  RotateCcw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { ClockSettings, FormattedZoneTime, PinMode, SelectedZone } from './types/clock';
import { formatCityName, formatUtcOffset, formatZoneTime, getLocalTimeZone, getOffsetMinutes } from './utils/timezones';
import { formatSyncOffset, syncAccurateTimeAndZone } from './utils/timeSync';
import { buildThemeCssVars, resolvePalette } from './utils/themes';
import {
  createShareUrl,
  hasSavedZones,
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
import { PickerMode, TimezonePickerModal } from './components/TimezonePickerModal';
import { ThemeCustomizer } from './components/ThemeCustomizer';
import { FloatingClockView } from './components/FloatingClockView';
import { InPageFloatingOverlay } from './components/InPageFloatingOverlay';

export const App: React.FC = () => {
  const initialHadSavedZones = useRef<boolean>(hasSavedZones());
  const [zones, setZones] = useState<SelectedZone[]>(() => loadZones());
  const [settings, setSettings] = useState<ClockSettings>(() => loadSettings());
  const [timeOffsetMs, setTimeOffsetMs] = useState<number>(0);
  const [syncState, setSyncState] = useState<{
    status: 'syncing' | 'network' | 'device';
    detectedTimeZone: string;
    provider?: string;
    syncedAt?: number;
  }>(() => ({
    status: 'syncing',
    detectedTimeZone: getLocalTimeZone(),
  }));
  const [now, setNow] = useState<Date>(() => new Date());
  const [offsetMinutes, setOffsetMinutes] = useState<number>(0);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<PickerMode>('add');
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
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

  const baseTimeZone = settings.baseTimeZone || syncState.detectedTimeZone;
  const capabilities = useMemo(() => detectPinCapabilities(), []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const runTimeSync = useCallback(
    async (manual = false) => {
      setSyncState((prev) => ({ ...prev, status: 'syncing' }));
      const res = await syncAccurateTimeAndZone();
      setTimeOffsetMs(res.offsetMs);
      setNow(new Date(Date.now() + res.offsetMs));
      setSyncState({
        status: res.source,
        detectedTimeZone: res.detectedTimeZone,
        provider: res.provider,
        syncedAt: res.syncedAt,
      });

      // On a fresh session, align the initial auto-primary card to the accurate network timezone
      if (!initialHadSavedZones.current && res.source === 'network') {
        initialHadSavedZones.current = true;
        setZones((prev) => {
          const primaryIdx = prev.findIndex((z) => z.id === 'auto-primary-0');
          if (primaryIdx === -1) return prev;
          if (prev[primaryIdx].timeZone === res.detectedTimeZone) return prev;
          const duplicateIdx = prev.findIndex(
            (z, i) => i !== primaryIdx && z.timeZone === res.detectedTimeZone
          );
          if (duplicateIdx !== -1) {
            return prev.filter((_, i) => i !== primaryIdx);
          }
          return prev.map((z, i) =>
            i === primaryIdx ? { ...z, timeZone: res.detectedTimeZone } : z
          );
        });
      }

      if (manual) {
        showToast(
          res.source === 'network'
            ? `Synced with accurate network time (${formatCityName(res.detectedTimeZone)})`
            : 'Offline — using device clock'
        );
      }
    },
    [showToast]
  );

  useEffect(() => {
    runTimeSync(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        const age = syncState.syncedAt ? Date.now() - syncState.syncedAt : Infinity;
        if (age > 5 * 60 * 1000) {
          runTimeSync(false);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [runTimeSync]);

  // Persist zones & settings
  useEffect(() => saveZones(zones), [zones]);
  useEffect(() => saveSettings(settings), [settings]);

  // Precision aligned clock ticker (synced to network offset, zero drift, ultra-low CPU)
  useEffect(() => {
    const needsRaf = settings.smoothSweep && settings.clockStyle !== 'digital';
    if (needsRaf) {
      let rafId = 0;
      const loop = () => {
        setNow(new Date(Date.now() + timeOffsetMs));
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(rafId);
    }

    let timerId = 0;
    const schedule = () => {
      const current = new Date(Date.now() + timeOffsetMs);
      setNow(current);
      const msUntilNextSecond = 1000 - current.getMilliseconds() + 4;
      timerId = window.setTimeout(schedule, msUntilNextSecond);
    };
    schedule();
    return () => window.clearTimeout(timerId);
  }, [settings.smoothSweep, settings.clockStyle, timeOffsetMs]);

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

  // Only show explicitly pinned zones on the floating screen (or all if none are pinned)
  const explicitlyPinnedZones = useMemo(() => zones.filter((z) => z.pinned), [zones]);
  const pinnedZones = useMemo(
    () => (explicitlyPinnedZones.length > 0 ? explicitlyPinnedZones : zones),
    [explicitlyPinnedZones, zones]
  );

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

  // Keep Video PiP canvas updated whenever active (renders only pinnedZones)
  useEffect(() => {
    if (activePinMode !== 'video-pip' || !canvasRef.current) return;
    renderClocksToCanvas(canvasRef.current, pinnedZones, formattedMap, palette, settings);
  }, [activePinMode, pinnedZones, formattedMap, palette, settings]);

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

  // Launch chosen persistent mode (renders only pinnedZones)
  const launchPinMode = useCallback(
    async (mode: PinMode) => {
      setPinMenuOpen(false);
      await closeFloating();

      const defaultWidth = pinnedZones.length === 1 ? 320 : 480;
      const defaultHeight = Math.min(520, Math.max(180, 108 + Math.ceil(pinnedZones.length / 2) * 164));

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

          renderClocksToCanvas(canvas, pinnedZones, formattedMap, palette, settings);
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
    [capabilities, closeFloating, cssVars, formattedMap, palette, pinnedZones, settings, showToast]
  );

  const handlePrimaryPinClick = useCallback(() => {
    if (activePinMode) {
      closeFloating();
    } else {
      launchPinMode(capabilities.recommended);
    }
  }, [activePinMode, capabilities.recommended, closeFloating, launchPinMode]);

  const openAddPicker = useCallback(() => {
    setPickerMode('add');
    setEditingZoneId(null);
    setPickerOpen(true);
  }, []);

  const openEditPicker = useCallback((id: string) => {
    setPickerMode('replace');
    setEditingZoneId(id);
    setPickerOpen(true);
  }, []);

  const openBasePicker = useCallback(() => {
    setPickerMode('base');
    setEditingZoneId(null);
    setPickerOpen(true);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        openAddPicker();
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
  }, [handlePrimaryPinClick, openAddPicker]);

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

  const handleSelectTimeZone = useCallback(
    (timeZone: string) => {
      if (pickerMode === 'replace' && editingZoneId) {
        setZones((prev) =>
          prev.map((z) => (z.id === editingZoneId ? { ...z, timeZone } : z))
        );
        showToast(`Changed timezone to ${formatCityName(timeZone)}`);
      } else if (pickerMode === 'base') {
        setSettings((prev) => ({ ...prev, baseTimeZone: timeZone }));
        showToast(`Base reference set to ${formatCityName(timeZone)}`);
      }
    },
    [editingZoneId, pickerMode, showToast]
  );

  const handleTogglePin = useCallback(
    (id: string) => {
      setZones((prev) => {
        const target = prev.find((z) => z.id === id);
        if (!target) return prev;
        const nextPinned = !target.pinned;
        const name = target.label?.trim() || formatCityName(target.timeZone);
        showToast(
          nextPinned
            ? `Pinned ${name} to floating screen`
            : `Unpinned ${name} from floating screen`
        );
        return prev.map((z) => (z.id === id ? { ...z, pinned: nextPinned } : z));
      });
    },
    [showToast]
  );

  const handleClearPins = useCallback(() => {
    setZones((prev) => prev.map((z) => ({ ...z, pinned: false })));
    showToast('Cleared screen pins — floating screen will show all clocks');
  }, [showToast]);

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
            onClick={openAddPicker}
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
              <span>
                {isPinned
                  ? 'Unpin Screen'
                  : explicitlyPinnedZones.length > 0
                    ? `Pin to Screen (${explicitlyPinnedZones.length})`
                    : 'Pin to Screen'}
              </span>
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
        <div className="status-strip">
          <div className="status-strip__group">
            <span
              className={`live-dot ${
                syncState.status === 'network'
                  ? 'is-live'
                  : syncState.status === 'syncing'
                    ? 'is-preview'
                    : 'is-offline'
              }`}
            />
            <span className="status-strip__label">
              {syncState.status === 'syncing'
                ? 'Syncing accurate network time…'
                : syncState.status === 'network'
                  ? `Network Time · ${formatSyncOffset(timeOffsetMs)}`
                  : 'Offline · Using device clock'}
            </span>
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              onClick={() => runTimeSync(true)}
              title="Re-sync accurate network time & timezone"
              aria-label="Re-sync network time"
            >
              <RefreshCw size={12} className={syncState.status === 'syncing' ? 'spin' : ''} />
            </button>
          </div>

          <div className="status-strip__group">
            <button
              type="button"
              className="status-pill"
              onClick={openBasePicker}
              title="Change reference (base) timezone"
            >
              <Compass size={13} />
              <span>
                Base: <strong>{formatCityName(baseTimeZone)}</strong> ({formatUtcOffset(getOffsetMinutes(displayDate, baseTimeZone))})
              </span>
            </button>

            {explicitlyPinnedZones.length > 0 ? (
              <div className="status-pill status-pill--accent">
                <Pin size={12} />
                <span>
                  Screen Pin: <strong>{explicitlyPinnedZones.length}</strong> of {zones.length}
                </span>
                <button
                  type="button"
                  className="status-pill__clear"
                  onClick={handleClearPins}
                  title="Clear screen pins (show all clocks)"
                  aria-label="Clear screen pins"
                >
                  ×
                </button>
              </div>
            ) : (
              <span className="status-strip__hint">
                Tap <Pin size={11} style={{ verticalAlign: '-1px' }} /> on any card to pin only selected clocks
              </span>
            )}
          </div>
        </div>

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
                onTogglePin={handleTogglePin}
                onEditTimeZone={openEditPicker}
              />
            );
          })}

          <button
            type="button"
            className="add-zone-card"
            onClick={openAddPicker}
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
        mode={pickerMode}
        editingZone={editingZoneId ? zones.find((z) => z.id === editingZoneId) ?? null : null}
        onSelectTimeZone={handleSelectTimeZone}
        onResetBase={() => {
          setSettings((prev) => ({ ...prev, baseTimeZone: undefined }));
          showToast(`Base reverted to ${formatCityName(syncState.detectedTimeZone)}`);
        }}
        isCustomBase={Boolean(settings.baseTimeZone)}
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
            zones={pinnedZones}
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
          zones={pinnedZones}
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
