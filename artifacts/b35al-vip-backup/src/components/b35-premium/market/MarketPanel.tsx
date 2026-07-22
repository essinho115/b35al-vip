import { PremiumMiniCard } from "../cards/PremiumMiniCard";
import type { MarketState } from "../hooks/useMarket";

export type MarketPanelProps = {
  market: MarketState;
  className?: string;
};

export function MarketPanel({ market, className }: MarketPanelProps) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-2xl border border-zinc-700/60 bg-zinc-900/60 p-4 ${className ?? ""}`}
      data-testid="panel-market"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">
          Mercado
        </h3>
        <span className="rounded-full bg-zinc-700/40 px-2 py-0.5 text-xs font-medium text-zinc-300">
          {market.regimeLabel}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <PremiumMiniCard
          label="Brancos recentes"
          value={`${market.recentWhitePct.toFixed(1)}%`}
          tone="info"
        />
        <PremiumMiniCard
          label="Ausência atual"
          value={market.currentAbsence}
          tone={market.pressureLabel === "alta" ? "warning" : "neutral"}
        />
        <PremiumMiniCard
          label="Gap médio"
          value={market.averageGap != null ? market.averageGap.toFixed(1) : "—"}
        />
        <PremiumMiniCard
          label="Máx. ausência"
          value={market.maxAbsence ?? "—"}
        />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex justify-between text-xs text-zinc-400">
          <span>Pressão</span>
          <span className="uppercase">{market.pressureLabel}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full rounded-full ${
              market.pressure >= 70
                ? "bg-emerald-500"
                : market.pressure >= 40
                  ? "bg-amber-500"
                  : "bg-zinc-600"
            }`}
            style={{ width: `${market.pressure}%` }}
          />
        </div>
      </div>
    </div>
  );
}
