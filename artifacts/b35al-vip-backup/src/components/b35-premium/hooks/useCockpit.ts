import { useMemo } from "react";
import { useBrain, type BrainInput, type BrainState } from "./useBrain";
import { useMarket, type MarketInput, type MarketState } from "./useMarket";

export type CockpitInput = {
  brain?: BrainInput | null;
  market?: MarketInput | null;
};

export type CockpitVerdict = "entrar" | "observar" | "aguardar";

export type CockpitState = {
  brain: BrainState;
  market: MarketState;
  /** Score combinado 0-100 (cérebro + pressão de mercado) */
  combinedScore: number;
  verdict: CockpitVerdict;
  verdictLabel: string;
};

const verdictLabels: Record<CockpitVerdict, string> = {
  entrar: "Sinal favorável",
  observar: "Observar",
  aguardar: "Aguardar",
};

export function useCockpit(input: CockpitInput | null | undefined): CockpitState {
  const brain = useBrain(input?.brain);
  const market = useMarket(input?.market);

  return useMemo(() => {
    const combinedScore = Math.round(
      brain.finalScore * 0.6 + market.pressure * 0.4,
    );

    let verdict: CockpitVerdict = "aguardar";
    if (brain.hasActiveSignal && combinedScore >= 60) verdict = "entrar";
    else if (combinedScore >= 45) verdict = "observar";

    return {
      brain,
      market,
      combinedScore,
      verdict,
      verdictLabel: verdictLabels[verdict],
    };
  }, [brain, market]);
}
