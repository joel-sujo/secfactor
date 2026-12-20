interface CountdownRingProps {
  remainingInt: number;
  fractionRemaining: number;
  size?: number;
  strokeWidth?: number;
}

export function CountdownRing({
  remainingInt,
  fractionRemaining,
  size = 40,
  strokeWidth = 3,
}: CountdownRingProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, fractionRemaining)));

  let strokeColor = '#22d3ee'; // cyan
  let textColor = 'text-slate-300';
  if (remainingInt <= 5) {
    strokeColor = '#ef4444'; // crimson warning
    textColor = 'text-red-400';
  } else if (remainingInt <= 10) {
    strokeColor = '#f59e0b'; // amber caution
    textColor = 'text-amber-300';
  }

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`${remainingInt} seconds remaining`}
      title={`Rotates in ${remainingInt}s`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset,stroke] duration-200 ease-linear"
        />
      </svg>
      <span className={`absolute text-xs font-mono font-semibold tabular-nums ${textColor}`}>
        {remainingInt}
      </span>
    </div>
  );
}
