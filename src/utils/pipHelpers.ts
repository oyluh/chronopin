import { ClockSettings, FormattedZoneTime, PinMode, SelectedZone, ThemePalette } from '../types/clock';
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

  const recommended: PinMode = docPip
    ? 'doc-pip'
    : videoPip
      ? 'video-pip'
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
  // Clean existing styles if re-syncing
  targetDoc.head.querySelectorAll('style[data-cloned], link[data-cloned]').forEach((el) => el.remove());

  // Copy font preconnect & stylesheet links
  document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
    const clone = targetDoc.createElement('link');
    clone.rel = 'stylesheet';
    clone.href = (link as HTMLLinkElement).href;
    clone.setAttribute('data-cloned', 'true');
    targetDoc.head.appendChild(clone);
  });

  // Copy style sheets (works cleanly in both dev Vite HMR and production build)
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
      // Cross-origin stylesheet (e.g. Google Fonts) already copied via <link> above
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
 * Draws the current selected clocks onto a HiDPI canvas for Video Picture-in-Picture fallback
 * (Safari / browsers where Document PiP isn't available).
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
  const cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);

  const width = cols * 380;
  const height = Math.max(220, rows * 190);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  const pad = 18;
  const gap = 14;
  const cellW = (width - pad * 2 - gap * (cols - 1)) / cols;
  const cellH = (height - pad * 2 - gap * (rows - 1)) / rows;
  const radius = Math.min(22, settings.customOverrides.borderRadius);

  zones.forEach((zone, idx) => {
    const t = formattedMap.get(zone.id);
    if (!t) return;

    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (cellW + gap);
    const y = pad + row * (cellH + gap);

    // Card surface
    ctx.save();
    roundRectPath(ctx, x, y, cellW, cellH, radius);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const title = zone.label?.trim() || formatCityName(zone.timeZone);

    // City label
    ctx.fillStyle = palette.text;
    ctx.font = '600 20px Inter, system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, title, cellW - 110), x + 20, y + 36);

    // Relative diff badge
    if (settings.showRelativeDiff) {
      ctx.fillStyle = palette.accent;
      ctx.font = '600 15px Inter, system-ui, sans-serif';
      const diffW = ctx.measureText(t.relativeDiff).width;
      ctx.fillText(t.relativeDiff, x + cellW - 20 - diffW, y + 34);
    }

    // Main clock digits
    const digitStr = settings.showSeconds ? `${t.timeMain}:${t.seconds}` : t.timeMain;
    ctx.fillStyle = palette.clockColor;
    ctx.font = `700 ${settings.showSeconds ? 44 : 52}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(digitStr, x + 20, y + cellH * 0.62);

    if (!settings.use24Hour && t.period) {
      const mainW = ctx.measureText(digitStr).width;
      ctx.fillStyle = palette.accent;
      ctx.font = '700 18px Inter, system-ui, sans-serif';
      ctx.fillText(t.period, x + 26 + mainW, y + cellH * 0.62);
    }

    // Footer date + offset
    const footerParts: string[] = [];
    if (settings.showDate) {
      footerParts.push(t.dayDiffLabel ? `${t.dateLabel} (${t.dayDiffLabel})` : t.dateLabel);
    }
    if (settings.showOffset) {
      footerParts.push(t.offsetLabel);
    }
    ctx.fillStyle = palette.textMuted;
    ctx.font = '500 14px Inter, system-ui, sans-serif';
    ctx.fillText(footerParts.join('  ·  '), x + 20, y + cellH - 20);
  });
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
