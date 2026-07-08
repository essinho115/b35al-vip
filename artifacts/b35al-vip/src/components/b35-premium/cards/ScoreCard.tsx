import React from "react";
import { clampScore } from "../utils/score";
import { scoreBadge, scoreColor } from "../utils/colors";

export function ScoreCard({
  label,
  score,
  detail,
}: {
  label: string;
  score: number;
  detail?: React.ReactNode;
}) {
  const safeScore = clampScore(score);

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[10px] uppercase tracking-[0.25em] text-zinc-400">
          {label}
        </div>
        <div className="text-[10px] font-bold text-zinc-300">
          {scoreBadge(safeScore)}
        </div>
      </div>

      <div className={`mt-3 text-4xl font-black ${scoreColor(safeScore)}`}>
        {safeScore}
      </div>

      <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-yellow-400 transition-all"
          style={{ width: `${safeScore}%` }}
        />
      </div>

      {detail ? <div className="mt-2 text-xs text-zinc-400">{detail}</div> : null}
    </div>
  );
}