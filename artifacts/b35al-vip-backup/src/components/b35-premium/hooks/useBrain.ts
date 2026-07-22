import { useMemo } from "react";

export type BrainMode = "conservador" | "moderado" | "agressivo";

export type BrainInput = {
  /** Pontuação final do cérebro (0-100) */
  finalScore?: number | null;
  /** Confiança (0-100) */
  confidence?: number | null;
  /** Modo atual do cérebro */
  mode?: BrainMode | string | null;
  /** Há sinal verde ativo? */
  hasActiveSignal?: boolean | null;
  /** Fatores nomeados que compõem a decisão (peso relativo) */
  factors?: Array<{ label: string; weight: number }> | null;
};

export type BrainState = {
  finalScore: number;
  confidence: number;
  mode: string;
  hasActiveSignal: boolean;
  factors: Array<{ label: string; weight: number }>;
  level: "alto" | "medio" | "baixo";
  levelLabel: string;
};

function clampPct(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function useBrain(input: BrainInput | null | undefined): BrainState {
  return useMemo(() => {
    const finalScore = clampPct(input?.finalScore);
    const confidence = clampPct(input?.confidence);
    const level: BrainState["level"] =
      confidence >= 70 ? "alto" : confidence >= 45 ? "medio" : "baixo";

    return {
      finalScore,
      confidence,
      mode: input?.mode ?? "moderado",
      hasActiveSignal: Boolean(input?.hasActiveSignal),
      factors: input?.factors ?? [],
      level,
      levelLabel:
        level === "alto" ? "Alta" : level === "medio" ? "Média" : "Baixa",
    };
  }, [input]);
}
