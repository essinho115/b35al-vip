import React from "react";

export interface ConfidenceGaugeProps {
  value: number;
  label?: string;
}

export function ConfidenceGauge({
  value,
  label = "Confiança",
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

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs uppercase tracking-[0.25em] text-zinc-400">
          {label}
        </span>

        <span className="font-black text-xl text-white">
          {safe}%
        </span>
      </div>

      <div className="h-3 rounded-full bg-white/10 overflow-hidden">
        <div
          className={`${color} h-full transition-all duration-500`}
          style={{ width: `${safe}%` }}
        />
      </div>
    </div>
  );
}