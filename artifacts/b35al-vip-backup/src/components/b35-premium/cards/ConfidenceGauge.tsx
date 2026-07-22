export type ConfidenceGaugeProps = {
  /** Valor de confiança de 0 a 100 */
  value: number;
  label?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
};

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function colorFor(pct: number): string {
  if (pct >= 70) return "#10b981";
  if (pct >= 45) return "#f59e0b";
  return "#ef4444";
}

export function ConfidenceGauge({
  value,
  label = "Confiança",
  size = 96,
  strokeWidth = 10,
  className,
}: ConfidenceGaugeProps) {
  const pct = clampPct(value);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (pct / 100) * circumference;
  const color = colorFor(pct);

  return (
    <div
      className={`flex flex-col items-center gap-1 ${className ?? ""}`}
      data-testid="gauge-confidence"
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
        />
      </svg>
      <div className="-mt-[58%] flex flex-col items-center">
        <span className="text-xl font-bold" style={{ color }}>
          {Math.round(pct)}%
        </span>
      </div>
      <span className="mt-[38%] text-xs uppercase tracking-wide text-zinc-400">
        {label}
      </span>
    </div>
  );
}
