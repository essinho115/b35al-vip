export type ConsensusSegment = {
  label: string;
  /** Peso relativo (qualquer escala; será normalizado) */
  weight: number;
  color?: string;
};

export type ConsensusBarProps = {
  segments: ConsensusSegment[];
  title?: string;
  className?: string;
};

const defaultColors = ["#10b981", "#ef4444", "#3f3f46", "#f59e0b", "#0ea5e9"];

export function ConsensusBar({ segments, title, className }: ConsensusBarProps) {
  const total = segments.reduce(
    (sum, s) => sum + (Number.isFinite(s.weight) && s.weight > 0 ? s.weight : 0),
    0,
  );

  return (
    <div className={`flex flex-col gap-2 ${className ?? ""}`} data-testid="bar-consensus">
      {title ? (
        <div className="text-xs uppercase tracking-wide text-zinc-400">{title}</div>
      ) : null}
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-zinc-800">
        {total > 0
          ? segments.map((segment, index) => {
              const weight =
                Number.isFinite(segment.weight) && segment.weight > 0
                  ? segment.weight
                  : 0;
              const pct = (weight / total) * 100;
              if (pct <= 0) return null;
              return (
                <div
                  key={`${segment.label}-${index}`}
                  style={{
                    width: `${pct}%`,
                    backgroundColor:
                      segment.color ?? defaultColors[index % defaultColors.length],
                  }}
                  title={`${segment.label}: ${pct.toFixed(1)}%`}
                />
              );
            })
          : null}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
        {segments.map((segment, index) => {
          const weight =
            Number.isFinite(segment.weight) && segment.weight > 0
              ? segment.weight
              : 0;
          const pct = total > 0 ? (weight / total) * 100 : 0;
          return (
            <span key={`${segment.label}-legend-${index}`} className="flex items-center gap-1">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{
                  backgroundColor:
                    segment.color ?? defaultColors[index % defaultColors.length],
                }}
              />
              {segment.label} ({pct.toFixed(1)}%)
            </span>
          );
        })}
      </div>
    </div>
  );
}
