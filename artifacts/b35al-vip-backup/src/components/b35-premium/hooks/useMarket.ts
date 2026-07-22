import { useMemo } from "react";

export type MarketRegime = "quente" | "normal" | "frio" | "indefinido";

export type MarketInput = {
  /** Modo/regime de mercado informado pela engine */
  regime?: MarketRegime | string | null;
  /** % de brancos na janela recente (0-100) */
  recentWhitePct?: number | null;
  /** Ausência atual (giros sem branco) */
  currentAbsence?: number | null;
  /** Gap médio entre brancos */
  averageGap?: number | null;
  /** Máxima ausência histórica */
  maxAbsence?: number | null;
};

export type MarketState = {
  regime: string;
  regimeLabel: string;
  recentWhitePct: number;
  currentAbsence: number;
  averageGap: number | null;
  maxAbsence: number | null;
  /** Pressão de 0-100: quão "esticada" está a ausência vs. o gap médio */
  pressure: number;
  pressureLabel: "baixa" | "media" | "alta";
};

const regimeLabels: Record<string, string> = {
  quente: "Mercado quente",
  normal: "Mercado normal",
  frio: "Mercado frio",
  indefinido: "Sem leitura",
};

export function useMarket(input: MarketInput | null | undefined): MarketState {
  return useMemo(() => {
    const regime = (input?.regime ?? "indefinido").toString();
    const recentWhitePct =
      input?.recentWhitePct != null && Number.isFinite(input.recentWhitePct)
        ? Math.min(100, Math.max(0, input.recentWhitePct))
        : 0;
    const currentAbsence =
      input?.currentAbsence != null && Number.isFinite(input.currentAbsence)
        ? Math.max(0, input.currentAbsence)
        : 0;
    const averageGap =
      input?.averageGap != null && Number.isFinite(input.averageGap)
        ? input.averageGap
        : null;
    const maxAbsence =
      input?.maxAbsence != null && Number.isFinite(input.maxAbsence)
        ? input.maxAbsence
        : null;

    const pressure =
      averageGap && averageGap > 0
        ? Math.min(100, Math.round((currentAbsence / averageGap) * 50))
        : 0;

    return {
      regime,
      regimeLabel: regimeLabels[regime] ?? regime,
      recentWhitePct,
      currentAbsence,
      averageGap,
      maxAbsence,
      pressure,
      pressureLabel: pressure >= 70 ? "alta" : pressure >= 40 ? "media" : "baixa",
    };
  }, [input]);
}
