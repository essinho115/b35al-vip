export interface OracleDecisionInput {
  adjustedFinalScore: number;
  adaptiveFinalScore: number;
  brainConfidence: number;

  hasPuller3h: boolean;
  retentionPressure: boolean;
  calculatorStrong: boolean;
  deepPositive: boolean;
  doubleWhiteStrong: boolean;
  surfBreakCandidate: boolean;
  postWhiteWithContext: boolean;
  liveWhiteContinuation: boolean;
  whiteAbundanceMode: boolean;

  activeWhiteNeighborCount: number;
  historicalInfluence: number;
}

export interface OracleDecisionResult {
  score: number;
  state:
    | "OPORTUNIDADE PREMIUM DO BRANCO"
    | "OPORTUNIDADE FORTE DO BRANCO"
    | "OPORTUNIDADE MODERADA DO BRANCO"
    | "OPORTUNIDADE FRACA DO BRANCO"
    | "SEM OPORTUNIDADE IDENTIFICADA";
  badge:
    | "OPORTUNIDADE PREMIUM"
    | "OPORTUNIDADE FORTE"
    | "OPORTUNIDADE MODERADA"
    | "OPORTUNIDADE FRACA"
    | "DECISÃO MANUAL";
  tone: "green" | "yellow" | "blue" | "purple" | "neutral";
}

const clampStrength = (value: number) =>
  Math.max(0, Math.min(100, Math.round(value)));

export function buildOracleDecision(
  input: OracleDecisionInput,
): OracleDecisionResult {
  const score = clampStrength(
    input.adjustedFinalScore * 0.36 +
      input.adaptiveFinalScore * 0.24 +
      input.brainConfidence * 0.14 +
      (input.hasPuller3h ? 10 : 0) +
      (input.retentionPressure ? 7 : 0) +
      (input.calculatorStrong ? 7 : 0) +
      (input.deepPositive ? 6 : 0) +
      (input.doubleWhiteStrong ? 5 : 0) +
      (input.surfBreakCandidate ? 6 : 0) +
      (input.postWhiteWithContext ? 5 : 0) +
      (input.liveWhiteContinuation ? 5 : 0) +
      (input.whiteAbundanceMode ? 5 : 0) +
      (input.activeWhiteNeighborCount >= 3
        ? 6
        : input.activeWhiteNeighborCount >= 1
          ? 3
          : 0) +
      input.historicalInfluence,
  );

  const premiumReady =
    input.adjustedFinalScore >= 85 &&
    input.adaptiveFinalScore >= 70 &&
    (input.hasPuller3h ||
      input.calculatorStrong ||
      input.deepPositive ||
      input.doubleWhiteStrong ||
      input.whiteAbundanceMode ||
      input.liveWhiteContinuation);

  const strongReady =
    input.adjustedFinalScore >= 75 &&
    input.adaptiveFinalScore >= 60 &&
    (input.hasPuller3h ||
      input.surfBreakCandidate ||
      input.calculatorStrong ||
      input.postWhiteWithContext ||
      input.liveWhiteContinuation);

  const moderateReady =
    input.adjustedFinalScore >= 60 ||
    input.adaptiveFinalScore >= 55 ||
    input.calculatorStrong ||
    input.retentionPressure ||
    input.liveWhiteContinuation;

  if (premiumReady) {
    return {
      score,
      state: "OPORTUNIDADE PREMIUM DO BRANCO",
      badge: "OPORTUNIDADE PREMIUM",
      tone: "green",
    };
  }

  if (strongReady) {
    return {
      score,
      state: "OPORTUNIDADE FORTE DO BRANCO",
      badge: "OPORTUNIDADE FORTE",
      tone: "yellow",
    };
  }

  if (moderateReady) {
    return {
      score,
      state: "OPORTUNIDADE MODERADA DO BRANCO",
      badge: "OPORTUNIDADE MODERADA",
      tone: "blue",
    };
  }

  if (
    input.adjustedFinalScore >= 40 ||
    input.adaptiveFinalScore >= 40
  ) {
    return {
      score,
      state: "OPORTUNIDADE FRACA DO BRANCO",
      badge: "OPORTUNIDADE FRACA",
      tone: "purple",
    };
  }

  return {
    score,
    state: "SEM OPORTUNIDADE IDENTIFICADA",
    badge: "DECISÃO MANUAL",
    tone: "neutral",
  };
}