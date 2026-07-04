import { asc } from "drizzle-orm";
import { db, spinsTable, type Spin } from "@workspace/db";

const TZ = "America/Sao_Paulo";

const spPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Extract hour (0-23) and minute (0-59) in America/Sao_Paulo time. */
function spParts(date: Date): { hour: number; minute: number } {
  const parts = spPartsFormatter.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");

  return {
    hour: Number.isFinite(hour) ? hour : 0,
    minute: Number.isFinite(minute) ? minute : 0,
  };
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 10000) / 100;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function windowStat(label: string, spins: Spin[]) {
  const whiteCount = spins.filter((s) => s.color === "white").length;

  return {
    label,
    totalSpins: spins.length,
    whiteCount,
    whitePercent: pct(whiteCount, spins.length),
  };
}

function getQuadrantFromMinute(minute: number) {
  if (minute >= 0 && minute <= 14) return "Q1";
  if (minute >= 15 && minute <= 29) return "Q2";
  if (minute >= 30 && minute <= 44) return "Q3";
  return "Q4";
}

function semaphore(
  currentAbsence: number,
  averageGap: number,
): { level: string; label: string; score: number; description: string } {
  if (averageGap <= 0) {
    return {
      level: "red",
      label: "Baixa confluência estatística para branco",
      score: 0,
      description: "Dados insuficientes para calcular um estado estatístico.",
    };
  }

  const ratio = currentAbsence / averageGap;
  const score = round2(ratio);

  if (ratio >= 2) {
    return {
      level: "diamond",
      label: "Pico estatístico histórico para branco",
      score,
      description: `A ausência atual é ${score}x a média entre brancos — trecho estatisticamente raro.`,
    };
  }

  if (ratio >= 1.25) {
    return {
      level: "green",
      label: "Alta confluência estatística para branco",
      score,
      description: `A ausência atual supera a média entre brancos em ${score}x.`,
    };
  }

  if (ratio >= 0.6) {
    return {
      level: "yellow",
      label: "Observação estatística para branco",
      score,
      description: `A ausência atual está próxima da média entre brancos (${score}x).`,
    };
  }

  return {
    level: "red",
    label: "Baixa confluência estatística para branco",
    score,
    description: `Um branco apareceu recentemente — a ausência atual é apenas ${score}x a média.`,
  };
}

function countColor(spins: Spin[], color: string) {
  return spins.filter((s) => s.color === color).length;
}

function buildByHour(all: Spin[]) {
  return Array.from({ length: 24 }, (_, hour) => {
    const inHour = all.filter((spin) => {
      const createdAt = new Date(spin.createdAt);
      return spParts(createdAt).hour === hour;
    });

    const whiteCount = countColor(inHour, "white");

    return {
      bucket: hour,
      totalSpins: inHour.length,
      whiteCount,
      whitePercent: pct(whiteCount, inHour.length),
    };
  });
}

function buildByMinute(all: Spin[]) {
  return Array.from({ length: 60 }, (_, minute) => {
    const inMinute = all.filter((spin) => {
      const createdAt = new Date(spin.createdAt);
      return spParts(createdAt).minute === minute;
    });

    const whiteCount = countColor(inMinute, "white");

    return {
      bucket: minute,
      totalSpins: inMinute.length,
      whiteCount,
      whitePercent: pct(whiteCount, inMinute.length),
    };
  });
}

function buildMinuteQuadrants(all: Spin[]) {
  const quadrantDefs = [
    { quadrant: "Q1", label: "Minutos 00–14", from: 0, to: 14 },
    { quadrant: "Q2", label: "Minutos 15–29", from: 15, to: 29 },
    { quadrant: "Q3", label: "Minutos 30–44", from: 30, to: 44 },
    { quadrant: "Q4", label: "Minutos 45–59", from: 45, to: 59 },
  ];

  return quadrantDefs.map((q) => {
    const inQuadrant = all.filter((spin) => {
      const createdAt = new Date(spin.createdAt);
      const minute = spParts(createdAt).minute;
      return minute >= q.from && minute <= q.to;
    });

    const whiteCount = countColor(inQuadrant, "white");

    return {
      quadrant: q.quadrant,
      label: q.label,
      from: q.from,
      to: q.to,
      totalSpins: inQuadrant.length,
      whiteCount,
      whitePercent: pct(whiteCount, inQuadrant.length),
    };
  });
}

function buildStrongMinutes(all: Spin[]) {
  return buildByMinute(all)
    .filter((item) => item.totalSpins > 0)
    .sort((a, b) => {
      if (b.whitePercent !== a.whitePercent) {
        return b.whitePercent - a.whitePercent;
      }

      if (b.whiteCount !== a.whiteCount) {
        return b.whiteCount - a.whiteCount;
      }

      return b.totalSpins - a.totalSpins;
    })
    .slice(0, 12)
    .map((item) => ({
      minute: item.bucket,
      totalSpins: item.totalSpins,
      whiteCount: item.whiteCount,
      whitePercent: item.whitePercent,
      quadrant: getQuadrantFromMinute(item.bucket),
    }));
}

function buildWhiteGaps(all: Spin[]) {
  const whiteIndexes = all
    .map((spin, index) => (spin.color === "white" ? index : -1))
    .filter((index) => index >= 0);

  const gaps: number[] = [];

  for (let i = 1; i < whiteIndexes.length; i += 1) {
    gaps.push(whiteIndexes[i]! - whiteIndexes[i - 1]! - 1);
  }

  return {
    whiteIndexes,
    gaps,
  };
}

function buildPullers(all: Spin[]) {
  const priority = [13, 14, 1, 7, 9, 4, 11, 5, 10];
  const counts = new Map<number, number>();
  let checkedWhites = 0;

  for (let i = 0; i < all.length; i += 1) {
    if (all[i]?.color !== "white") continue;

    checkedWhites += 1;

    for (let offset = 1; offset <= 5; offset += 1) {
      const previous = all[i - offset];

      if (!previous) continue;

      const number = Number(previous.number);

      if (!Number.isFinite(number)) continue;

      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
  }

  const items = Array.from(counts.entries())
    .map(([number, count]) => ({
      number,
      count,
      priority: priority.includes(number),
      strength: Math.min(
        100,
        Math.round(count * 6 + (priority.includes(number) ? 15 : 0)),
      ),
    }))
    .sort((a, b) => {
      if (b.strength !== a.strength) return b.strength - a.strength;
      return b.count - a.count;
    });

  return {
    checkedWhites,
    total: items.length,
    priority,
    top: items.slice(0, 12),
    active: items.filter((item) => item.strength >= 45).slice(0, 8),
  };
}

export async function computeStats() {
  const all = await db
    .select()
    .from(spinsTable)
    .orderBy(asc(spinsTable.createdAt), asc(spinsTable.id));

  const now = Date.now();
  const totalSpins = all.length;

  const whites = all.filter((s) => s.color === "white");
  const whiteCount = whites.length;
  const reds = all.filter((s) => s.color === "red").length;
  const blacks = all.filter((s) => s.color === "black").length;

  const within = (ms: number) =>
    all.filter((s) => now - new Date(s.createdAt).getTime() <= ms);

  const day = 24 * 60 * 60 * 1000;

  const frequency24h = windowStat("Últimas 24h", within(day));
  const frequency7d = windowStat("Últimos 7 dias", within(7 * day));
  const frequency30d = windowStat("Últimos 30 dias", within(30 * day));

  const last100 = windowStat("Últimos 100", all.slice(-100));
  const last300 = windowStat("Últimos 300", all.slice(-300));
  const last1000 = windowStat("Últimos 1000", all.slice(-1000));
  const last3000 = windowStat("Últimos 3000", all.slice(-3000));

  const { whiteIndexes, gaps } = buildWhiteGaps(all);

  let currentAbsence = 0;

  for (let i = all.length - 1; i >= 0; i -= 1) {
    if (all[i]!.color === "white") break;
    currentAbsence += 1;
  }

  const averageGap =
    gaps.length > 0 ? round2(gaps.reduce((a, b) => a + b, 0) / gaps.length) : 0;

  const maxAbsence = gaps.length > 0 ? Math.max(...gaps) : currentAbsence;
  const minAbsence = gaps.length > 0 ? Math.min(...gaps) : currentAbsence;

  const lastWhiteAt =
    whites.length > 0 ? new Date(whites[whites.length - 1]!.createdAt) : null;

  const lastWhiteIndex =
    whiteIndexes.length > 0 ? whiteIndexes[whiteIndexes.length - 1] : null;

  const lastSpin = all.length > 0 ? all[all.length - 1] : null;

  const currentMinute = lastSpin
    ? spParts(new Date(lastSpin.createdAt)).minute
    : spParts(new Date()).minute;

  const currentQuadrant = getQuadrantFromMinute(currentMinute);

  const quadrants = buildMinuteQuadrants(all);
  const byHour = buildByHour(all);
  const byMinute = buildByMinute(all);
  const strongMinutes = buildStrongMinutes(all);
  const pullers = buildPullers(all);

  const strongestQuadrant =
    [...quadrants].sort((a, b) => {
      if (b.whitePercent !== a.whitePercent)
        return b.whitePercent - a.whitePercent;
      if (b.whiteCount !== a.whiteCount) return b.whiteCount - a.whiteCount;
      return b.totalSpins - a.totalSpins;
    })[0] ?? null;

  return {
    totalSpins,
    whiteCount,
    overallWhitePercent: pct(whiteCount, totalSpins),

    colorCounts: {
      white: whiteCount,
      red: reds,
      black: blacks,
    },

    frequency24h,
    frequency7d,
    frequency30d,

    last100,
    last300,
    last1000,
    last3000,

    currentAbsence,
    averageGap,
    maxAbsence,
    minAbsence,
    lastWhiteAt,
    lastWhiteIndex,

    currentMinute,
    currentQuadrant,
    strongestQuadrant,

    quadrants,
    byMinute,
    byHour,
    strongMinutes,
    pullers,

    semaphore: semaphore(currentAbsence, averageGap),

    whiteEngine: {
      expectedDepth: 3000,
      availableDepth: Math.min(totalSpins, 3000),
      baseStatus: totalSpins >= 3000 ? "base completa" : "base parcial",
      currentAbsence,
      averageGap,
      currentMinute,
      currentQuadrant,
      strongestQuadrant,
      strongMinutes,
      pullers,
    },

    updatedAt: new Date(),
  };
}
