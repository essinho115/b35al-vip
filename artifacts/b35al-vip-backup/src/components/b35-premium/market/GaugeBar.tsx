import React from "react";

export interface GaugeBarProps {
  label: string;
  value: number;
  detail?: React.ReactNode;
}

export function GaugeBar({ label, value, detail }: GaugeBarProps) {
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
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-zinc-300">{label}</span>
        <span className="font-bold text-white">{safe}%</span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full ${color} transition-all duration-500`}
          style={{ width: `${safe}%` }}
        />
      </div>

      {detail ? (
        <div className="mt-1 text-[11px] text-zinc-500">{detail}</div>
      ) : null}
    </div>
  );
}
