export type BrainWeightKey =
  | "hour"
  | "minute"
  | "quadrant"
  | "absence"
  | "pressure"
  | "marketDNA"
  | "doubleWhite"
  | "postWhite"
  | "pullers"
  | "historical";

export type BrainWeights = Record<BrainWeightKey, number>;

export const DEFAULT_BRAIN_WEIGHTS: BrainWeights = {
  hour: 0.92,
  minute: 0.86,
  quadrant: 0.78,
  absence: 0.94,
  pressure: 0.9,
  marketDNA: 0.88,
  doubleWhite: 0.72,
  postWhite: 0.82,
  pullers: 0.84,
  historical: 0.95,
};

export function clampWeight(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, Number(value.toFixed(3))));
}

export function normalizeWeights(
  weights?: Partial<BrainWeights>,
): BrainWeights {
  return {
    ...DEFAULT_BRAIN_WEIGHTS,
    ...(weights ?? {}),
  };
}

export function adjustWeight(
  current: number,
  success: boolean,
  step = 0.025,
): number {
  const next = success ? current + step : current - step;
  return clampWeight(next);
}
