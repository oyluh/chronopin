import { ClockSettings, FormattedZoneTime, PinMode, SelectedZone, ThemePalette } from '../types/clock';
import { FONT_FAMILIES } from './themes';
import { formatCityName } from './timezones';

export interface DocumentPiPWindow extends Window {
  document: Document;
}

declare global {
  interface Window {
    documentPictureInPicture?: {
      requestWindow: (options?: {
        width?: number;
        height?: number;
        disallowReturnToOpener?: boolean;
      }) => Promise<DocumentPiPWindow>;
      window: DocumentPiPWindow | null;
    };
  }
}

export interface PinCapabilities {
  docPip: boolean;
  videoPip: boolean;
  popup: boolean;
  recommended: PinMode;
}

export function detectPinCapabilities(): PinCapabilities {
  const docPip =
    typeof window !== 'undefined' &&
    'documentPictureInPicture' in window &&
    typeof window.documentPictureInPicture?.requestWindow === 'function';

  const videoPip =
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    Boolean(document.pictureInPictureEnabled);

  const popup = typeof window !== 'undefined' && typeof window.open === 'function';

  // Prefer Video PiP as default because it has NO browser URL bar and NO scrollbars
  const recommended: PinMode = videoPip
    ? 'video-pip'
    : docPip
      ? 'doc-pip'
      : popup
        ? 'popup'
        : 'overlay';

  return { docPip, videoPip, popup, recommended };
}

/**
 * Copies all loaded stylesheets & inline <style> tags into a Document PiP or Popup window
 * so the persistent screen shares identical styling with zero FOUC.
 */
export function copyStylesToWindow(targetWin: Window): void {
  const targetDoc = targetWin.document;
  targetDoc.head.querySelectorAll('style[data-cloned], link[data-cloned]').forEach((el) => el.remove());

  document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
    const clone = targetDoc.createElement('link');
    clone.rel = 'stylesheet';
    clone.href = (link as HTMLLinkElement).href;
    clone.setAttribute('data-cloned', 'true');
    targetDoc.head.appendChild(clone);
  });

  Array.from(document.styleSheets).forEach((sheet) => {
    try {
      const cssRules = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join('\n');
      if (cssRules) {
        const style = targetDoc.createElement('style');
        style.textContent = cssRules;
        style.setAttribute('data-cloned', 'true');
        targetDoc.head.appendChild(style);
      }
    } catch {
      // Cross-origin stylesheet already copied via <link> above
    }
  });
}

export function applyCssVarsToDocument(doc: Document, vars: Record<string, string>): void {
  const root = doc.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    if (key === 'colorScheme') {
      root.style.colorScheme = value;
    } else {
      root.style.setProperty(key, value);
    }
  }
}

/**
 * Draws the current selected clocks onto a sharp 2x HiDPI canvas for Chromeless
 * Video Picture-in-Picture (no browser URL bar, no scrollbars, always-on-top, resizable).
 */
export function renderClocksToCanvas(
  canvas: HTMLCanvasElement,
  zones: SelectedZone[],
  formattedMap: Map<string, FormattedZoneTime>,
  palette: ThemePalette,
  settings: ClockSettings
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const count = Math.max(1, zones.length);
  const isCompact = settings.pipLayout === 'compact';

  let cols = 1;
  if (settings.pipLayout === 'horizontal') {
    cols = count;
  } else if (settings.pipLayout === 'vertical' || isCompact) {
    cols = 1;
  } else {
    cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
  }
  const rows = Math.ceil(count / cols);

  const dpr = 2;
  const logicalCellW = isCompact ? 340 : 370;
  const logicalCellH = isCompact ? 92 : settings.clockStyle === 'analog' ? 210 : 186;
  const pad = 16;
  const gap = 12;

  const logicalW = pad * 2 + cols * logicalCellW + (cols - 1) * gap;
  const logicalH = pad * 2 + rows * logicalCellH + (rows - 1) * gap;

  const targetW = Math.round(logicalW * dpr);
  const targetH = Math.round(logicalH * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // Background fill + subtle radial accent glow
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const glow = ctx.createRadialGradient(
    logicalW * 0.2,
    0,
    10,
    logicalW * 0.2,
    0,
    Math.max(logicalW, logicalH) * 0.85
  );
  glow.addColorStop(0, palette.accentSoft);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const radius = Math.min(24, settings.customOverrides.borderRadius);
  const clockFontCss = FONT_FAMILIES[settings.font].css;
  const uiFont = 'Inter, system-ui, -apple-system, sans-serif';
  const scale = settings.customOverrides.fontScale;

  zones.forEach((zone, idx) => {
    const t = formattedMap.get(zone.id);
    if (!t) return;

    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (logicalCellW + gap);
    const y = pad + row * (logicalCellH + gap);

    // Card surface
    ctx.save();
    roundRectPath(ctx, x, y, logicalCellW, logicalCellH, radius);
    ctx.globalAlpha = settings.customOverrides.cardOpacity;
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();

    const title = zone.label?.trim() || formatCityName(zone.timeZone);

    if (isCompact) {
      // Sleek single-row compact bar
      let leftX = x + 18;
      if (settings.showDayNight) {
        ctx.fillStyle = getDayDotColor(t.periodOfDay);
        ctx.beginPath();
        ctx.arc(leftX + 4, y + logicalCellH / 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
        leftX += 16;
      }

      ctx.fillStyle = palette.text;
      ctx.font = `600 18px ${uiFont}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, title, 140), leftX, y + logicalCellH / 2 - 8);

      if (settings.showOffset || settings.showRelativeDiff) {
        const sub = [settings.showOffset ? t.offsetLabel : '', settings.showRelativeDiff ? t.relativeDiff : '']
          .filter(Boolean)
          .join(' · ');
        ctx.fillStyle = palette.textMuted;
        ctx.font = `500 12px ${uiFont}`;
        ctx.fillText(sub, leftX, y + logicalCellH / 2 + 12);
      }

      const digitStr = settings.showSeconds ? `${t.timeMain}:${t.seconds}` : t.timeMain;
      const periodStr = !settings.use24Hour && t.period ? ` ${t.period}` : '';
      ctx.fillStyle = palette.clockColor;
      ctx.font = `700 ${Math.round(28 * Math.min(1.15, scale))}px ${clockFontCss}`;
      const totalStr = digitStr + periodStr;
      const strW = ctx.measureText(totalStr).width;
      ctx.fillText(totalStr, x + logicalCellW - 18 - strW, y + logicalCellH / 2);
      ctx.textBaseline = 'alphabetic';
      return;
    }

    // Header: Day/Night dot + City + Relative Diff
    let titleX = x + 20;
    if (settings.showDayNight) {
      ctx.fillStyle = getDayDotColor(t.periodOfDay);
      ctx.beginPath();
      ctx.arc(titleX + 5, y + 29, 5, 0, Math.PI * 2);
      ctx.fill();
      titleX += 18;
    }

    ctx.fillStyle = palette.text;
    ctx.font = `700 18px ${uiFont}`;
    ctx.fillText(truncateText(ctx, title, logicalCellW - 125), titleX, y + 35);

    if (settings.showRelativeDiff) {
      ctx.fillStyle = palette.accent;
      ctx.font = `600 13px ${uiFont}`;
      const diffW = ctx.measureText(t.relativeDiff).width;
      ctx.fillText(t.relativeDiff, x + logicalCellW - 20 - diffW, y + 34);
    }

    // Body: Analog, Digital, or Hybrid
    const bodyCenterY = y + logicalCellH * 0.54;

    if (settings.clockStyle === 'analog') {
      drawAnalogFace(
        ctx,
        x + logicalCellW / 2,
        bodyCenterY + 2,
        52,
        t,
        palette,
        settings.showSeconds
      );
    } else {
      let digitX = x + 20;
      if (settings.clockStyle === 'hybrid') {
        drawAnalogFace(ctx, x + 52, bodyCenterY, 30, t, palette, settings.showSeconds);
        digitX = x + 96;
      }

      const baseSize = settings.clockStyle === 'hybrid'
        ? settings.showSeconds ? 32 : 38
        : settings.showSeconds ? 42 : 50;
      const fontSize = Math.round(baseSize * Math.min(1.15, Math.max(0.8, scale)));

      const digitStr = t.timeMain;
      ctx.fillStyle = palette.clockColor;
      ctx.font = `700 ${fontSize}px ${clockFontCss}`;
      ctx.fillText(digitStr, digitX, bodyCenterY + fontSize * 0.34);

      const mainW = ctx.measureText(digitStr).width;
      const sideX = digitX + mainW + 6;
      if (settings.showSeconds) {
        ctx.fillStyle = palette.textMuted;
        ctx.font = `500 ${Math.round(fontSize * 0.44)}px ${clockFontCss}`;
        ctx.fillText(`:${t.seconds}`, sideX, bodyCenterY + fontSize * 0.02);
      }
      if (!settings.use24Hour && t.period) {
        ctx.fillStyle = palette.accent;
        ctx.font = `700 ${Math.round(fontSize * 0.36)}px ${uiFont}`;
        ctx.fillText(t.period, sideX + 2, bodyCenterY + fontSize * 0.34);
      }
    }

    // Footer: Date + Offset + Work Hours
    const footerParts: string[] = [];
    if (settings.showDate) {
      footerParts.push(t.dayDiffLabel ? `${t.dateLabel} (${t.dayDiffLabel})` : t.dateLabel);
    }
    if (settings.showOffset) {
      footerParts.push(t.offsetLabel);
    }
    ctx.fillStyle = palette.textMuted;
    ctx.font = `500 13px ${uiFont}`;
    ctx.fillText(footerParts.join('  ·  '), x + 20, y + logicalCellH - 18);

    if (settings.showWorkingHours && t.isWorkingHours) {
      const label = 'Work';
      ctx.font = `600 11px ${uiFont}`;
      const lw = ctx.measureText(label).width;
      const bx = x + logicalCellW - 20 - lw - 14;
      const by = y + logicalCellH - 31;
      roundRectPath(ctx, bx, by, lw + 14, 18, 9);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.fillText(label, bx + 7, by + 13);
    }
  });

  ctx.restore();
}

function getDayDotColor(period: FormattedZoneTime['periodOfDay']): string {
  switch (period) {
    case 'morning':
      return '#fb923c';
    case 'afternoon':
      return '#facc15';
    case 'evening':
      return '#f472b6';
    default:
      return '#818cf8';
  }
}

function drawAnalogFace(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  t: FormattedZoneTime,
  palette: ThemePalette,
  showSeconds: boolean
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 12 hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 * Math.PI) / 180;
    const isQuarter = i % 3 === 0;
    const r1 = r * (isQuarter ? 0.78 : 0.85);
    const r2 = r * 0.94;
    ctx.beginPath();
    ctx.moveTo(cx + r1 * Math.sin(a), cy - r1 * Math.cos(a));
    ctx.lineTo(cx + r2 * Math.sin(a), cy - r2 * Math.cos(a));
    ctx.strokeStyle = isQuarter ? palette.clockColor : palette.textMuted;
    ctx.lineWidth = isQuarter ? 2 : 1;
    ctx.stroke();
  }

  const hourAngle = (((t.hour24 % 12) + t.minute / 60) * 30 * Math.PI) / 180;
  const minAngle = ((t.minute + t.second / 60) * 6 * Math.PI) / 180;
  const secAngle = (t.second * 6 * Math.PI) / 180;

  // Hour hand
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + r * 0.52 * Math.sin(hourAngle), cy - r * 0.52 * Math.cos(hourAngle));
  ctx.strokeStyle = palette.clockColor;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Minute hand
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + r * 0.74 * Math.sin(minAngle), cy - r * 0.74 * Math.cos(minAngle));
  ctx.strokeStyle = palette.clockColor;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Second hand
  if (showSeconds) {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.16 * Math.sin(secAngle), cy + r * 0.16 * Math.cos(secAngle));
    ctx.lineTo(cx + r * 0.8 * Math.sin(secAngle), cy - r * 0.8 * Math.cos(secAngle));
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = palette.accent;
  ctx.fill();
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
    out = out.slice(0, -1);
  }
  return out + '…';
}
