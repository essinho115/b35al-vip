import React from "react";

export interface BrainLearningProps {
  reasons?: string[];
}

export function BrainLearning({ reasons = [] }: BrainLearningProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="text-xs uppercase tracking-[0.25em] text-zinc-400">
        Aprendizado Contínuo
      </div>

      <div className="mt-4 space-y-2">
        {reasons.length === 0 && (
          <div className="text-sm text-zinc-500">
            Nenhum aprendizado disponível.
          </div>
        )}

        {reasons.map((item, index) => (
          <div
            key={index}
            className="rounded-xl bg-white/[0.03] border border-white/5 p-3 text-sm text-zinc-300"
          >
            • {item}
          </div>
        ))}
      </div>
    </div>
  );
}
