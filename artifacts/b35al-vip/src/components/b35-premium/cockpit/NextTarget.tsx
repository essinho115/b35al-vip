import React from "react";

export interface NextTargetProps {
  targetTime?: string;
  score?: number;
  status?: string;
  distanceLabel?: string;
  reasons?: string[];
}

export function NextTarget({
  targetTime = "—",
  score = 0,
  status = "AGUARDANDO",
  distanceLabel = "sem alvo",
  reasons = [],
}: NextTargetProps) {
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));

  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-yellow-500/30 bg-[#070707] p-5 shadow-[0_0_45px_rgba(234,179,8,0.12)]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(234,179,8,0.18),transparent_35%)]" />

      <div className="relative z-10">
        <div className="text-[10px] uppercase tracking-[0.35em] text-yellow-300">
          Próximo Alvo
        </div>

        <div className="mt-3 flex items-end justify-between gap-4">
          <div className="text-6xl font-black text-white font-mono">
            {targetTime}
          </div>

          <div className="text-right">
            <div className="text-xs text-zinc-400">Score</div>
            <div className="text-3xl font-black text-yellow-300">
              {safeScore}%
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-xs font-bold text-yellow-300">
            {status}
          </span>

          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-zinc-300">
            {distanceLabel}
          </span>
        </div>

        {reasons.length > 0 ? (
          <div className="mt-4 grid gap-2">
            {reasons.slice(0, 4).map((reason, index) => (
              <div
                key={`${reason}-${index}`}
                className="rounded-2xl border border-white/10 bg-white/[0.035] px-3 py-2 text-xs text-zinc-300"
              >
                ✔ {reason}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
