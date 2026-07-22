export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function normalizeScore(
  value: number,
  min = 0,
  max = 100,
): number {
  if (!Number.isFinite(value)) return 0;

  if (max <= min) return clampScore(value);

  return clampScore(((value - min) / (max - min)) * 100);
}

export function averageScore(values: number[]): number {
  if (!values.length) return 0;

  const valid = values.filter((v) => Number.isFinite(v));

  if (!valid.length) return 0;

  return clampScore(
    valid.reduce((a, b) => a + b, 0) / valid.length,
  );
}

export function weightedScore(
  values: Array<{ value: number; weight: number }>,
): number {
  if (!values.length) return 0;

  let totalWeight = 0;
  let total = 0;

  values.forEach((item) => {
    if (!Number.isFinite(item.value)) return;

    totalWeight += item.weight;
    total += item.value * item.weight;
  });

  if (totalWeight === 0) return 0;

  return clampScore(total / totalWeight);
}