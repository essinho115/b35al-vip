export interface MarketSignature {
  phase: string;
  rotation: string;
  absence: number;
  averageGap: number;
  hour: number | null;
  minute: number | null;
  quadrant: string;
  whitePercent: number;
  averageNumber: number;
  lowNumbers: number;
  highNumbers: number;
  pullers3h: number[];
}

export interface HistoricalMarketSignature {
  phase: string;
  absence: number;
  averageNumber: number;
  lowNumbers: number;
  highNumbers: number;
  pullers3h: number[];
}

export interface SignatureComparison {
  similarity: number;
  matchingPullers3h: number[];
  puller3hBonus: number;
  phaseBonus: number;
  structureBonus: number;
}

const clampScore = (value: number) =>
  Math.max(0, Math.min(100, Math.round(value)));

export function buildMarketSignature(input: MarketSignature): MarketSignature {
  return {
    ...input,
    pullers3h: Array.from(new Set(input.pullers3h)),
  };
}

export function compareMarketSignatures(
  current: MarketSignature,
  historical: HistoricalMarketSignature,
  differences: {
    whiteDifference: number;
    averageDifference: number;
    lowDifference: number;
    highDifference: number;
    absenceDifference: number;
  },
): SignatureComparison {
  const matchingPullers3h = current.pullers3h.filter((number) =>
    historical.pullers3h.includes(number),
  );

  const puller3hBonus =
    matchingPullers3h.length >= 3
      ? 10
      : matchingPullers3h.length === 2
        ? 7
        : matchingPullers3h.length === 1
          ? 4
          : 0;

  const phaseBonus = historical.phase === current.phase ? 8 : 0;

  const structureBonus =
    Math.abs(historical.averageNumber - current.averageNumber) <= 1.5 ? 4 : 0;

  const similarity = clampScore(
    100 -
      differences.whiteDifference * 18 -
      differences.averageDifference * 4 -
      differences.lowDifference * 5 -
      differences.highDifference * 5 -
      differences.absenceDifference * 2 +
      phaseBonus +
      structureBonus +
      puller3hBonus,
  );

  return {
    similarity,
    matchingPullers3h,
    puller3hBonus,
    phaseBonus,
    structureBonus,
  };
}
