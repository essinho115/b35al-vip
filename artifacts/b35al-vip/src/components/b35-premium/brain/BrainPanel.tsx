import { ConfidenceGauge } from "../cards/ConfidenceGauge";
import { ConsensusBar } from "../cards/ConsensusBar";
import { PremiumMiniCard } from "../cards/PremiumMiniCard";
import type { BrainState } from "../hooks/useBrain";

export type BrainPanelProps = {
  brain: BrainState;
  className?: string;
};

export function BrainPanel({ brain, className }: BrainPanelProps) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-2xl border border-zinc-700/60 bg-zinc-900/60 p-4 ${className ?? ""}`}
      data-testid="panel-brain"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">
          Cérebro
        </h3>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            brain.hasActiveSignal
              ? "bg-emerald-500/15 text-emerald-300"
              : "bg-zinc-700/40 text-zinc-400"
          }`}
        >
          {brain.hasActiveSignal ? "Sinal verde ativo" : "Sem sinal ativo"}
        </span>
      </div>

      <div className="flex items-center gap-4">
        <ConfidenceGauge value={brain.confidence} />
        <div className="grid flex-1 grid-cols-2 gap-2">
          <PremiumMiniCard
            label="Score final"
            value={`${Math.round(brain.finalScore)}`}
            tone={brain.finalScore >= 60 ? "positive" : "neutral"}
          />
          <PremiumMiniCard label="Modo" value={brain.mode} tone="info" />
        </div>
      </div>

      {brain.factors.length > 0 ? (
        <ConsensusBar title="Fatores da decisão" segments={brain.factors} />
      ) : null}
    </div>
  );
}
