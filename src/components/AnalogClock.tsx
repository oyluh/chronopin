import React from 'react';

interface AnalogClockProps {
  hour24: number;
  minute: number;
  second: number;
  millisecond: number;
  showSeconds: boolean;
  smoothSweep: boolean;
  size?: number;
}

export const AnalogClock: React.FC<AnalogClockProps> = React.memo(
  ({ hour24, minute, second, millisecond, showSeconds, smoothSweep, size = 96 }) => {
    const smoothSecond = smoothSweep ? second + millisecond / 1000 : second;
    const secondAngle = smoothSecond * 6;
    const minuteAngle = (minute + smoothSecond / 60) * 6;
    const hourAngle = ((hour24 % 12) + minute / 60) * 30;

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        className="analog-clock"
        aria-hidden="true"
      >
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="var(--border)"
          strokeWidth="2.5"
        />
        {Array.from({ length: 12 }).map((_, i) => {
          const angle = (i * 30 * Math.PI) / 180;
          const isQuarter = i % 3 === 0;
          const r1 = isQuarter ? 37 : 40;
          const r2 = 43.5;
          const x1 = 50 + r1 * Math.sin(angle);
          const y1 = 50 - r1 * Math.cos(angle);
          const x2 = 50 + r2 * Math.sin(angle);
          const y2 = 50 - r2 * Math.cos(angle);
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isQuarter ? 'var(--clock-color)' : 'var(--text-muted)'}
              strokeWidth={isQuarter ? '2.2' : '1.2'}
              strokeLinecap="round"
              opacity={isQuarter ? 0.9 : 0.45}
            />
          );
        })}

        {/* Hour hand */}
        <line
          x1="50"
          y1="50"
          x2="50"
          y2="25"
          stroke="var(--clock-color)"
          strokeWidth="3.4"
          strokeLinecap="round"
          transform={`rotate(${hourAngle} 50 50)`}
        />

        {/* Minute hand */}
        <line
          x1="50"
          y1="50"
          x2="50"
          y2="16"
          stroke="var(--clock-color)"
          strokeWidth="2.4"
          strokeLinecap="round"
          transform={`rotate(${minuteAngle} 50 50)`}
        />

        {/* Second hand */}
        {showSeconds && (
          <line
            x1="50"
            y1="58"
            x2="50"
            y2="13"
            stroke="var(--accent)"
            strokeWidth="1.4"
            strokeLinecap="round"
            transform={`rotate(${secondAngle} 50 50)`}
          />
        )}

        <circle cx="50" cy="50" r="3.2" fill="var(--accent)" />
      </svg>
    );
  }
);
