export interface MarketMemoryMatch {
  similarity: number;
  futureWhiteWithin6: boolean;
}

export interface MarketMemoryResult {
  matchCount: number;
  averageSimilarity: number;
  futureWhitePercent: number;
  topMatches: MarketMemoryMatch[];
}

export function buildMarketMemory(
  matches: MarketMemoryMatch[],
  limit = 30,
): MarketMemoryResult {
  const topMatches = [...matches]
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);

  const matchCount = topMatches.length;

  const averageSimilarity =
    matchCount > 0
      ? Math.round(
          topMatches.reduce(
            (total, match) => total + match.similarity,
            0,
          ) / matchCount,
        )
      : 0;

  const futureWhiteCount = topMatches.filter(
    (match) => match.futureWhiteWithin6,
  ).length;

  const futureWhitePercent =
    matchCount > 0
      ? Math.round((futureWhiteCount / matchCount) * 100)
      : 0;

  return {
    matchCount,
    averageSimilarity,
    futureWhitePercent,
    topMatches,
  };
}