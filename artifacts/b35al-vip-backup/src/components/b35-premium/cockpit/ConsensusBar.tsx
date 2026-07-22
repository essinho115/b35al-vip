import React from "react";

export interface ConsensusSegment {
  label: string;
  value: number;
}

export interface ConsensusBarProps {
  title?: string;
  segments: ConsensusSegment[];
}

export function ConsensusBar({
  title = "Consenso dos Motores",
  segments,
}: ConsensusBarProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <div className="mb-4 text-xs uppercase tracking-[0.25em] text-zinc-400">
        {title}
      </div>

      <div className="space-y-3">
        {segments.map((item) => {
          const safe = Math.max(0, Math.min(100, Math.round(item.value)));

          return (
            <div key={item.label}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-zinc-300">{item.label}</span>
                <span className="font-bold text-white">{safe}%</span>
              </div>

              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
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
