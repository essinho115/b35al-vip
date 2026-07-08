import type { BrainMemoryState, HourMemory } from "./BrainMemory";

export interface BrainHourSummary {
  hour: number;
  whites: number;
  averageGap: number;
  longestGap: number;
  shortestGap: number;
  hotMinutes: number[];
  score: number;
  status: "quente" | "normal" | "fria" | "sem-dados";
}

export function buildBrainHistory(
  memory: BrainMemoryState,
): BrainHourSummary[] {
  return Array.from({ length: 24 }).map((_, hour) => {
    const data: HourMemory | undefined = memory.hourly[hour];

    if (!data) {
      return {
        hour,
        whites: 0,
        averageGap: 0,
        longestGap: 0,
        shortestGap: 0,
        hotMinutes: [],
        score: 0,
        status: "sem-dados",
      };
    }

    const score = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          data.whites * 8 +
            Math.min(25, data.hotMinutes.length * 3) +
            Math.min(20, data.longestGap / 2),
        ),
      ),
    );

    const status = score >= 80 ? "quente" : score >= 50 ? "normal" : "fria";

    return {
      hour,
      whites: data.whites,
      averageGap: Number(data.averageGap.toFixed(1)),
      longestGap: data.longestGap,
      shortestGap: data.shortestGap === 9999 ? 0 : data.shortestGap,
      hotMinutes: data.hotMinutes,
      score,
      status,
    };
  });
}
