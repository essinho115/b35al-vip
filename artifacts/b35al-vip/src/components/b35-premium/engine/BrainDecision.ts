import { normalizeWeights, type BrainWeights } from "./BrainWeights";

export interface BrainDecisionInput {
  hourScore?: number;
  minuteScore?: number;
  quadrantScore?: number;
  absenceScore?: number;
  pressureScore?: number;
  marketDNAScore?: number;
  doubleWhiteScore?: number;
  postWhiteScore?: number;
  pullerScore?: number;
  historicalScore?: number;
  weights?: Partial<BrainWeights>;
}

export interface BrainDecisionResult {
  finalScore: number;
  confidence: number;
  verdict: "entrar" | "observar" | "aguardar";
  label: string;
  reasons: string[];
}

function clamp(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function calculateBrainDecision(
  input: BrainDecisionInput,
): BrainDecisionResult {
  const weights = normalizeWeights(input.weights);

  const items = [
    { key: "hour", value: input.hourScore ?? 0 },
    { key: "minute", value: input.minuteScore ?? 0 },
    { key: "quadrant", value: input.quadrantScore ?? 0 },
    { key: "absence", value: input.absenceScore ?? 0 },
    { key: "pressure", value: input.pressureScore ?? 0 },
    { key: "marketDNA", value: input.marketDNAScore ?? 0 },
    { key: "doubleWhite", value: input.doubleWhiteScore ?? 0 },
    { key: "postWhite", value: input.postWhiteScore ?? 0 },
    { key: "pullers", value: input.pullerScore ?? 0 },
    { key: "historical", value: input.historicalScore ?? 0 },
  ] as const;

  let total = 0;
  let totalWeight = 0;

  for (const item of items) {
    const weight = weights[item.key];
    total += item.value * weight;
    totalWeight += weight;
  }

  const finalScore = clamp(totalWeight > 0 ? total / totalWeight : 0);

  const confidence = clamp(
    finalScore * 0.7 +
      (input.historicalScore ?? 0) * 0.15 +
      (input.pressureScore ?? 0) * 0.15,
  );

  const verdict =
    finalScore >= 80 && confidence >= 75
      ? "entrar"
      : finalScore >= 58
        ? "observar"
        : "aguardar";

  const label =
    verdict === "entrar"
      ? "ENTRADA LIBERADA"
      : verdict === "observar"
        ? "OBSERVAR FORTE"
        : "AGUARDAR";

  const reasons = items
    .filter((item) => item.value >= 60)
    .sort((a, b) => b.value - a.value)
    .slice(0, 6)
    .map((item) => `${item.key}: ${item.value}/100`);

  return {
    finalScore,
    confidence,
    verdict,
    label,
    reasons,
  };
}
