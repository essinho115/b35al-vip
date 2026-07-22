import type { BrainMemoryState } from "./BrainMemory";
import { buildBrainHistory } from "./BrainHistory";
import {
  calculateBrainDecision,
  type BrainDecisionInput,
} from "./BrainDecision";
import { normalizeWeights, type BrainWeights } from "./BrainWeights";

export interface BrainEngineInput extends BrainDecisionInput {
  memory?: BrainMemoryState;
  weights?: Partial<BrainWeights>;
}

export function runBrainEngine(input: BrainEngineInput) {
  const weights = normalizeWeights(input.weights);
  const history = input.memory ? buildBrainHistory(input.memory) : [];

  const decision = calculateBrainDecision({
    ...input,
    weights,
  });

  return {
    weights,
    history,
    decision,
    finalScore: decision.finalScore,
    confidence: decision.confidence,
    verdict: decision.verdict,
    label: decision.label,
    reasons: decision.reasons,
  };
}
