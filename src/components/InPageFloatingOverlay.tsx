import React, { useRef, useState } from 'react';
import { ClockSettings, FormattedZoneTime, SelectedZone } from '../types/clock';
import { FloatingClockView } from './FloatingClockView';

interface InPageFloatingOverlayProps {
  zones: SelectedZone[];
  formattedMap: Map<string, FormattedZoneTime>;
  settings: ClockSettings;
  onUpdateSettings: (next: ClockSettings) => void;
  onClose: () => void;
  isScrubbing?: boolean;
  onResetLive?: () => void;
}

export const InPageFloatingOverlay: React.FC<InPageFloatingOverlayProps> = ({
  zones,
  formattedMap,
  settings,
  onUpdateSettings,
  onClose,
  isScrubbing,
  onResetLive,
}) => {
  const [pos, setPos] = useState({ x: 24, y: 84 });
  const [size, setSize] = useState({ w: 360, h: Math.min(460, 120 + zones.length * 116) });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const maxX = Math.max(12, window.innerWidth - size.w - 12);
    const maxY = Math.max(12, window.innerHeight - 60);
    setPos({
      x: Math.min(maxX, Math.max(12, dragRef.current.origX + dx)),
      y: Math.min(maxY, Math.max(12, dragRef.current.origY + dy)),
    });
  };

  const onDragEnd = () => {
    dragRef.current = null;
  };

  const onResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: size.w,
      origH: size.h,
    };
  };

  const onResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    const dx = e.clientX - resizeRef.current.startX;
    const dy = e.clientY - resizeRef.current.startY;
    setSize({
      w: Math.min(window.innerWidth - 24, Math.max(230, resizeRef.current.origW + dx)),
      h: Math.min(window.innerHeight - 40, Math.max(130, resizeRef.current.origH + dy)),
    });
  };

  const onResizeEnd = () => {
    resizeRef.current = null;
  };

  return (
    <div
      className="overlay-float"
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        width: size.w,
        height: size.h,
      }}
    >
      <FloatingClockView
        zones={zones}
        formattedMap={formattedMap}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onClose={onClose}
        onResizePreset={(w, h) =>
          setSize({
            w: Math.min(window.innerWidth - 24, w),
            h: Math.min(window.innerHeight - 48, h),
          })
        }
        isScrubbing={isScrubbing}
        onResetLive={onResetLive}
        dragHandleProps={{
          onPointerDown: onDragStart,
          onPointerMove: onDragMove,
          onPointerUp: onDragEnd,
          style: { cursor: 'grab' },
        }}
      />
      <div
        className="overlay-float__resize"
        onPointerDown={onResizeStart}
        onPointerMove={onResizeMove}
        onPointerUp={onResizeEnd}
        title="Drag to resize"
        aria-label="Resize floating clock"
      />
    </div>
  );
};
