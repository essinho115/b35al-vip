import React from "react";

export interface ConfidenceGaugeProps {
  value: number;
  label?: string;
  pullers?: string[];
}

export function ConfidenceGauge({
  value,
  label = "Confiança",
  pullers = [],
}: ConfidenceGaugeProps) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));

  const color =
    safe >= 85
      ? "bg-blue-500"
      : safe >= 70
        ? "bg-green-500"
        : safe >= 50
          ? "bg-yellow-500"
          : "bg-red-500";

  const visiblePullers = pullers.filter(Boolean).slice(0, 4);

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs uppercase tracking-[0.25em] text-zinc-400">
          {label}
        </span>

        <span className="font-black text-xl text-white">{safe}%</span>
      </div>

      <div className="h-3 rounded-full bg-white/10 overflow-hidden">
        <div
          className={`${color} h-full transition-all duration-500`}
          style={{ width: `${safe}%` }}
        />
      </div>

      {visiblePullers.length > 0 && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-3">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
            Puxadores ativos
          </p>

          <div className="mt-2 flex flex-wrap gap-2">
            {visiblePullers.map((puller, index) => (
              <span
                key={`${puller}-${index}`}
                className="rounded-full border border-blue-400/20 bg-blue-500/10 px-2.5 py-1 text-[11px] font-bold text-blue-100"
              >
                {puller}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
