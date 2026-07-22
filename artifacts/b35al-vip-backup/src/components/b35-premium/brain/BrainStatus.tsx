import React from "react";

export interface BrainStatusProps {
  mode?: string;
  market?: string;
  score?: number;
  confidence?: number;
}

export function BrainStatus({
  mode = "Conservador",
  market = "Mercado aguardando",
  score = 0,
  confidence = 0,
}: BrainStatusProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="text-xs uppercase tracking-[0.25em] text-zinc-400">
        Estado do Cérebro
      </div>

      <div className="mt-4 text-2xl font-black text-white">{mode}</div>

      <div className="mt-2 text-sm text-zinc-400">{market}</div>

      <div className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <div className="text-xs text-zinc-500">Score</div>
          <div className="text-3xl font-black text-yellow-300">{score}</div>
        </div>

        <div>
          <div className="text-xs text-zinc-500">Confiança</div>
          <div className="text-3xl font-black text-green-400">
            {confidence}%
          </div>
        </div>
      </div>
    </div>
  );
}
