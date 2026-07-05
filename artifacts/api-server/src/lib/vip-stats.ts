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
  for (let i = all.length - 1; i >= 0; i--) {
    if (all[i]!.color === "white") break;
    currentAbsence += 1;
  }

  const gaps: number[] = [];
  for (let i = 1; i < whiteIndexes.length; i++) {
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
    updatedAt: new Date(),
  };
}
