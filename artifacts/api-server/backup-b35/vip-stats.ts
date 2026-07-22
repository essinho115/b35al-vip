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

  return { hour, minute };
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;

  return Math.round((part / whole) * 10000) / 100;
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
  const score = Math.round(ratio * 100) / 100;

  if (ratio >= 2) {
    return {
      level: "diamond",
      label: "Pico estatístico histórico para branco",
      score,
      description: `A ausência atual é ${score}x a média entre brancos — um trecho estatisticamente raro.`,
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

type VipStatsBrainBucket = {
  bucket: number;
  totalSpins: number;
  whiteCount: number;
  whitePercent: number;
};

type VipStatsBrainFrequency = {
  label?: string;
  totalSpins: number;
  whiteCount: number;
  whitePercent: number;
};

type VipStatsBrainWeights = {
  hour: number;
  minute: number;
  absence: number;
  pressure: number;
  dna: number;
  doubleWhite: number;
  postWhite: number;
  pullers: number;
  history: number;
};

function clampVipBrain(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min;

  return Math.max(min, Math.min(max, value));
}

function normalizeVipBrainWeights(
  rawWeights: VipStatsBrainWeights,
): VipStatsBrainWeights {
  const safe = {
    hour: Math.max(1, rawWeights.hour),
    minute: Math.max(1, rawWeights.minute),
    absence: Math.max(1, rawWeights.absence),
    pressure: Math.max(1, rawWeights.pressure),
    dna: Math.max(1, rawWeights.dna),
    doubleWhite: Math.max(1, rawWeights.doubleWhite),
    postWhite: Math.max(1, rawWeights.postWhite),
    pullers: Math.max(1, rawWeights.pullers),
    history: Math.max(1, rawWeights.history),
  };

  const total =
    safe.hour +
    safe.minute +
    safe.absence +
    safe.pressure +
    safe.dna +
    safe.doubleWhite +
    safe.postWhite +
    safe.pullers +
    safe.history;

  const weights = {
    hour: Math.round((safe.hour / total) * 100),
    minute: Math.round((safe.minute / total) * 100),
    absence: Math.round((safe.absence / total) * 100),
    pressure: Math.round((safe.pressure / total) * 100),
    dna: Math.round((safe.dna / total) * 100),
    doubleWhite: Math.round((safe.doubleWhite / total) * 100),
    postWhite: Math.round((safe.postWhite / total) * 100),
    pullers: Math.round((safe.pullers / total) * 100),
    history: Math.round((safe.history / total) * 100),
  };

  const diff =
    100 -
    (weights.hour +
      weights.minute +
      weights.absence +
      weights.pressure +
      weights.dna +
      weights.doubleWhite +
      weights.postWhite +
      weights.pullers +
      weights.history);

  weights.history += diff;

  return weights;
}

function buildVipStatsBrainEvolution(input: {
  totalSpins: number;
  whiteCount: number;
  currentAbsence: number;
  averageGap: number;
  last100: VipStatsBrainFrequency;
  last300: VipStatsBrainFrequency;
  byMinute: VipStatsBrainBucket[];
  byHour: VipStatsBrainBucket[];
}) {
  const now = new Date();
  const activeParts = spParts(now);

  const overallWhitePercent =
    input.totalSpins > 0 ? (input.whiteCount / input.totalSpins) * 100 : 0;

  const activeHour = activeParts.hour;
  const activeMinute = activeParts.minute;

  const currentHour =
    input.byHour.find((item) => item.bucket === activeHour) ?? null;

  const currentMinute =
    input.byMinute.find((item) => item.bucket === activeMinute) ?? null;

  const hotHour =
    [...input.byHour].sort((a, b) => b.whitePercent - a.whitePercent)[0] ??
    null;

  const hotMinute =
    [...input.byMinute].sort((a, b) => b.whitePercent - a.whitePercent)[0] ??
    null;

  const hourHeat =
    overallWhitePercent > 0 && currentHour
      ? currentHour.whitePercent / overallWhitePercent
      : 0;

  const minuteHeat =
    overallWhitePercent > 0 && currentMinute
      ? currentMinute.whitePercent / overallWhitePercent
      : 0;

  const absencePressure =
    input.averageGap > 0 ? input.currentAbsence / input.averageGap : 0;

  const recent100Pressure =
    overallWhitePercent > 0
      ? input.last100.whitePercent / overallWhitePercent
      : 0;

  const recent300Pressure =
    overallWhitePercent > 0
      ? input.last300.whitePercent / overallWhitePercent
      : 0;

  const rawWeights: VipStatsBrainWeights = {
    hour:
      10 +
      clampVipBrain(hourHeat * 7, 0, 14) +
      clampVipBrain((currentHour?.whiteCount ?? 0) / 6, 0, 6),

    minute:
      10 +
      clampVipBrain(minuteHeat * 7, 0, 14) +
      clampVipBrain((currentMinute?.whiteCount ?? 0) / 3, 0, 6),

    absence:
      10 +
      clampVipBrain(absencePressure * 12, 0, 20) +
      (input.currentAbsence >= input.averageGap ? 4 : 0),

    pressure:
      10 +
      clampVipBrain(recent100Pressure * 7, 0, 14) +
      clampVipBrain(recent300Pressure * 4, 0, 8),

    dna:
      8 +
      clampVipBrain(
        ((hotMinute?.whitePercent ?? 0) - overallWhitePercent) * 2,
        0,
        14,
      ),

    doubleWhite:
      8 +
      clampVipBrain(input.last100.whiteCount / 2, 0, 10) +
      clampVipBrain(input.last300.whiteCount / 6, 0, 8),

    postWhite: 8 + clampVipBrain(input.last300.whiteCount / 5, 0, 12),

    pullers:
      9 +
      clampVipBrain(
        ((hotHour?.whitePercent ?? 0) - overallWhitePercent) * 2,
        0,
        14,
      ),

    history:
      12 +
      clampVipBrain(input.totalSpins / 1500, 0, 14) +
      clampVipBrain(input.whiteCount / 120, 0, 8),
  };

  const aiWeights = normalizeVipBrainWeights(rawWeights);

  return {
    status:
      input.totalSpins < 300
        ? "base_fraca"
        : input.totalSpins < 1000
          ? "aprendendo"
          : "ativo",

    updatedAt: now.toISOString(),

    baseSize: Math.min(input.totalSpins, 3000),
    baseLimit: 3000,
    totalSpins: input.totalSpins,
    whiteCount: input.whiteCount,

    aiWeights,
    weights: aiWeights,

    diagnostics: {
      activeHour,
      activeMinute,
      overallWhitePercent: Math.round(overallWhitePercent * 100) / 100,
      currentAbsence: input.currentAbsence,
      averageGap: input.averageGap,
      last100: input.last100,
      last300: input.last300,
      currentHour,
      currentMinute,
      hotHour,
      hotMinute,
    },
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

  const whiteIndexes = all
    .map((s, i) => (s.color === "white" ? i : -1))
    .filter((i) => i >= 0);

  let currentAbsence = 0;

  for (let i = all.length - 1; i >= 0; i -= 1) {
    if (all[i]!.color === "white") break;

    currentAbsence += 1;
  }

  const gaps: number[] = [];

  for (let i = 1; i < whiteIndexes.length; i += 1) {
    gaps.push(whiteIndexes[i]! - whiteIndexes[i - 1]! - 1);
  }

  const averageGap =
    gaps.length > 0
      ? Math.round((gaps.reduce((a, b) => a + b, 0) / gaps.length) * 100) / 100
      : 0;

  const maxAbsence = gaps.length > 0 ? Math.max(...gaps) : currentAbsence;

  const lastWhiteAt =
    whites.length > 0 ? new Date(whites[whites.length - 1]!.createdAt) : null;

  const quadrantDefs = [
    { quadrant: "Q1", label: "00:00 – 05:59", from: 0, to: 5 },
    { quadrant: "Q2", label: "06:00 – 11:59", from: 6, to: 11 },
    { quadrant: "Q3", label: "12:00 – 17:59", from: 12, to: 17 },
    { quadrant: "Q4", label: "18:00 – 23:59", from: 18, to: 23 },
  ];

  const quadrants = quadrantDefs.map((q) => {
    const inQ = all.filter((s) => {
      const h = spParts(new Date(s.createdAt)).hour;

      return h >= q.from && h <= q.to;
    });

    const w = inQ.filter((s) => s.color === "white").length;

    return {
      quadrant: q.quadrant,
      label: q.label,
      totalSpins: inQ.length,
      whiteCount: w,
      whitePercent: pct(w, inQ.length),
    };
  });

  const byHour = Array.from({ length: 24 }, (_, h) => {
    const inH = all.filter((s) => spParts(new Date(s.createdAt)).hour === h);
    const w = inH.filter((s) => s.color === "white").length;

    return {
      bucket: h,
      totalSpins: inH.length,
      whiteCount: w,
      whitePercent: pct(w, inH.length),
    };
  });

  const byMinute = Array.from({ length: 60 }, (_, m) => {
    const inM = all.filter((s) => spParts(new Date(s.createdAt)).minute === m);
    const w = inM.filter((s) => s.color === "white").length;

    return {
      bucket: m,
      totalSpins: inM.length,
      whiteCount: w,
      whitePercent: pct(w, inM.length),
    };
  });

  const brainEvolution = buildVipStatsBrainEvolution({
    totalSpins,
    whiteCount,
    currentAbsence,
    averageGap,
    last100,
    last300,
    byMinute,
    byHour,
  });

  return {
    totalSpins,
    whiteCount,
    overallWhitePercent: pct(whiteCount, totalSpins),
    colorCounts: { white: whiteCount, red: reds, black: blacks },
    frequency24h,
    frequency7d,
    frequency30d,
    last100,
    last300,
    currentAbsence,
    averageGap,
    maxAbsence,
    lastWhiteAt,
    quadrants,
    byMinute,
    byHour,
    semaphore: semaphore(currentAbsence, averageGap),

    brainEvolution,
    brainWeights: brainEvolution.aiWeights,

    updatedAt: new Date(),
  };
}
