import {
  adjustWeight,
  normalizeWeights,
  type BrainWeights,
} from "./BrainWeights";

export interface BrainLearningSignal {
  key: keyof BrainWeights;
  success: boolean;
  impact?: number;
}

export interface BrainLearningResult {
  weights: BrainWeights;
  learned: number;
  corrected: number;
  notes: string[];
}

export function applyBrainLearning(
  currentWeights: Partial<BrainWeights> | undefined,
  signals: BrainLearningSignal[],
): BrainLearningResult {
  const weights = normalizeWeights(currentWeights);

  let learned = 0;
  let corrected = 0;
  const notes: string[] = [];

  for (const signal of signals) {
    const step = signal.impact ?? 0.025;
    const oldValue = weights[signal.key];

    weights[signal.key] = adjustWeight(oldValue, signal.success, step);

    if (signal.success) {
      learned++;
      notes.push(`${signal.key}: reforçado`);
    } else {
      corrected++;
      notes.push(`${signal.key}: corrigido`);
    }
  }

  return {
    weights,
    learned,
    corrected,
    notes,
  };
}
