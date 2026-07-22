import React from "react";

export interface RadarPoint {
  label: string;
  value: number;
}

export interface RadarChartProps {
  title?: string;
  points: RadarPoint[];
}

export function RadarChart({
  title = "Radar dos Módulos",
  points,
}: RadarChartProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="mb-4 text-xs uppercase tracking-[0.25em] text-zinc-400">
        {title}
      </div>

      <div className="grid gap-3">
        {points.map((point) => {
          const safe = Math.max(0, Math.min(100, Math.round(point.value)));

          return (
            <div key={point.label}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-zinc-300">{point.label}</span>
                <span className="font-bold text-white">{safe}%</span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-yellow-400 transition-all duration-500"
                  style={{ width: `${safe}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
