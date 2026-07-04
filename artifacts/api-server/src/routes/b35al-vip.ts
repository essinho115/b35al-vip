// B35AL VIP BACKEND — CÉREBRO DO BRANCO V8 WHITE AI
import { Router, type IRouter } from "express";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db, spinsTable } from "@workspace/db";
import {
  ConnectVipStreamResponse,
  DisconnectVipStreamResponse,
  GetVipDebugStreamResponse,
  ImportVipSpinsBody,
  ImportVipSpinsResponse,
  ClearVipSpinsResponse,
  ExportVipSpinsResponse,
  ListVipSpinsQueryParams,
  ListVipSpinsResponse,
  ListVipWhitesQueryParams,
  ListVipWhitesResponse,
  GetVipStatsResponse,
} from "@workspace/api-zod";
import {
  connect,
  disconnect,
  getStatus,
  debugStream,
  persistRecords,
  type RawRecord,
} from "../lib/vip-collector";
import { computeStats } from "../lib/vip-stats";
import { computeB35 } from "../lib/vip-b35";
import { computeWhiteBrain as computeWhiteBrainFromLib } from "../lib/vip-white-brain";

const router: IRouter = Router();

const TZ = "America/Sao_Paulo";

// =====================================================
// B35 WHITE AI — MODO 24H
// =====================================================

const AUTO_START_24H_ON_SERVER_BOOT = true;

const VIP_WATCHDOG_INTERVAL_MS = 15_000;
const VIP_BOOT_CONNECT_DELAY_MS = 1_500;

type Vip24hRuntime = {
  autoConnect: boolean;
  watchdogStarted: boolean;
  connectingLock: boolean;
  reconnectAttempts: number;
  lastWatchdogAt: string | null;
  lastReconnectAt: string | null;
  lastError: string | null;
  timer?: NodeJS.Timeout;
};

const vip24hRuntime: Vip24hRuntime = ((
  globalThis as any
).__b35alVip24hRuntime ??= {
  autoConnect: AUTO_START_24H_ON_SERVER_BOOT,
  watchdogStarted: false,
  connectingLock: false,
  reconnectAttempts: 0,
  lastWatchdogAt: null,
  lastReconnectAt: null,
  lastError: null,
});

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}

async function ensureVipConnected(reason = "watchdog") {
  if (!vip24hRuntime.autoConnect) return;
  if (vip24hRuntime.connectingLock) return;

  vip24hRuntime.connectingLock = true;
  vip24hRuntime.lastWatchdogAt = new Date().toISOString();

  try {
    const status = (await getStatus()) as any;

    if (status?.connected || status?.connecting) {
      vip24hRuntime.lastError = null;
      return;
    }

    vip24hRuntime.reconnectAttempts += 1;
    vip24hRuntime.lastReconnectAt = new Date().toISOString();

    connect();

    console.log(
      `[B35 WHITE AI 24H] reconexão acionada: ${reason} | tentativa ${vip24hRuntime.reconnectAttempts}`,
    );
  } catch (error) {
    vip24hRuntime.lastError = getErrorMessage(error);
    vip24hRuntime.reconnectAttempts += 1;
    vip24hRuntime.lastReconnectAt = new Date().toISOString();

    try {
      connect();

      console.log(
        `[B35 WHITE AI 24H] connect fallback acionado: ${reason} | tentativa ${vip24hRuntime.reconnectAttempts}`,
      );
    } catch (fallbackError) {
      vip24hRuntime.lastError = getErrorMessage(fallbackError);

      console.error(
        "[B35 WHITE AI 24H] erro ao tentar reconectar:",
        vip24hRuntime.lastError,
      );
    }
  } finally {
    vip24hRuntime.connectingLock = false;
  }
}

function startVip24hWatchdog() {
  if (vip24hRuntime.watchdogStarted) return;

  vip24hRuntime.watchdogStarted = true;

  if (AUTO_START_24H_ON_SERVER_BOOT) {
    vip24hRuntime.autoConnect = true;
  }

  setTimeout(() => {
    void ensureVipConnected("server-boot");
  }, VIP_BOOT_CONNECT_DELAY_MS);

  vip24hRuntime.timer = setInterval(() => {
    void ensureVipConnected("watchdog");
  }, VIP_WATCHDOG_INTERVAL_MS);

  vip24hRuntime.timer.unref?.();

  console.log(
    `[B35 WHITE AI 24H] watchdog iniciado | autoConnect=${vip24hRuntime.autoConnect}`,
  );
}

function enableVip24h() {
  vip24hRuntime.autoConnect = true;
  vip24hRuntime.lastError = null;

  void ensureVipConnected("manual-connect");
}

function disableVip24h() {
  vip24hRuntime.autoConnect = false;
  vip24hRuntime.connectingLock = false;
  vip24hRuntime.reconnectAttempts = 0;
  vip24hRuntime.lastError = null;

  disconnect();
}

function getVip24hInfo() {
  return {
    enabled: vip24hRuntime.autoConnect,
    watchdogStarted: vip24hRuntime.watchdogStarted,
    intervalMs: VIP_WATCHDOG_INTERVAL_MS,
    reconnectAttempts: vip24hRuntime.reconnectAttempts,
    lastWatchdogAt: vip24hRuntime.lastWatchdogAt,
    lastReconnectAt: vip24hRuntime.lastReconnectAt,
    lastError: vip24hRuntime.lastError,
  };
}

startVip24hWatchdog();

// =====================================================
// HELPERS
// =====================================================

function clamp(value: number, min = 0, max = 100) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function toNumber(value: unknown, fallback = 0) {
  if (typeof value === "number" && Number.isFinite(value)) return value;

  if (typeof value === "string") {
    const parsed = Number(value.replace("%", "").replace(",", ".").trim());
    if (Number.isFinite(parsed)) return parsed;
  }

  return fallback;
}

function firstPositive(...values: unknown[]) {
  for (const value of values) {
    const parsed = toNumber(value, 0);
    if (parsed > 0) return parsed;
  }

  return 0;
}

function rowsFromExecute(result: any): any[] {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.rows)) return result.rows;
  return [];
}

function getSaoPauloHourMinute(dateLike?: unknown) {
  const date =
    dateLike instanceof Date
      ? dateLike
      : typeof dateLike === "string" || typeof dateLike === "number"
        ? new Date(dateLike)
        : new Date();

  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(safeDate);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);

  return {
    hour: Number.isFinite(hour) ? hour : 0,
    minute: Number.isFinite(minute) ? minute : 0,
  };
}

function getQuadrantFromMinute(minute: number) {
  if (minute >= 0 && minute <= 14) return "Q1";
  if (minute >= 15 && minute <= 29) return "Q2";
  if (minute >= 30 && minute <= 44) return "Q3";
  return "Q4";
}

function getLevel(strength: number) {
  if (strength >= 85) return "diamond";
  if (strength >= 65) return "green";
  if (strength >= 40) return "yellow";
  return "red";
}

function getWhite3Label(strength: number) {
  if (strength >= 85) return "💎 Pico estatístico até 3 casas";
  if (strength >= 65) return "🟢 Forte até 3 casas";
  if (strength >= 40) return "🟡 Observando até 3 casas";
  return "🔴 Fraco até 3 casas";
}

function scoreFromWhitePercent(whitePercent: number, fallback = 40) {
  if (!Number.isFinite(whitePercent) || whitePercent <= 0) return fallback;

  const expectedWhiteRate = 100 / 15;
  const pressure = whitePercent / expectedWhiteRate;

  return clamp(35 + pressure * 30);
}

function findMinuteScore(stats: any, minute: number) {
  const bucket = stats?.byMinute?.find((item: any) => {
    return Number(item?.bucket) === minute;
  });

  if (!bucket) return 40;

  const totalSpins = toNumber(bucket.totalSpins, 0);
  const whiteCount = toNumber(bucket.whiteCount, 0);

  if (totalSpins <= 0) return 40;

  const whitePercent = (whiteCount / totalSpins) * 100;
  const volumeBonus = Math.min(10, Math.sqrt(totalSpins));

  return clamp(scoreFromWhitePercent(whitePercent, 40) + volumeBonus);
}

function findQuadrantScore(stats: any, quadrant: string) {
  const bucket = stats?.quadrants?.find((item: any) => {
    return (
      item?.quadrant === quadrant ||
      String(item?.label ?? "").includes(quadrant)
    );
  });

  if (!bucket) return 40;

  const whitePercent = toNumber(bucket.whitePercent, 0);
  return scoreFromWhitePercent(whitePercent, 40);
}

// =====================================================
// WHITE 3 HOUSE
// =====================================================

function computeWhite3House({
  status,
  b35,
  stats,
}: {
  status: any;
  b35: any;
  stats: any;
}) {
  const engine = status?.percentageEngine ?? {};

  const baseStrength = toNumber(engine.statisticalStrength, 0);
  const currentAbsence = toNumber(
    stats?.currentAbsence ?? engine.currentAbsence,
    0,
  );
  const averageGap = toNumber(stats?.averageGap ?? engine.averageGap, 14);

  const absenceRatio =
    averageGap > 0 ? currentAbsence / averageGap : currentAbsence / 14;

  const absenceScore = clamp(30 + absenceRatio * 38);

  const b35AverageStrength = toNumber(b35?.b35Summary?.averageStrength, 0);
  const activeModules = toNumber(b35?.b35Summary?.activeModules, 0);

  const lastEventAt = status?.lastEventAt ?? status?.updatedAt ?? new Date();
  const { minute } = getSaoPauloHourMinute(lastEventAt);

  const minute0 = minute;
  const minute1 = (minute + 1) % 60;
  const minute2 = (minute + 2) % 60;

  const quadrant0 = getQuadrantFromMinute(minute0);
  const quadrant1 = getQuadrantFromMinute(minute1);
  const quadrant2 = getQuadrantFromMinute(minute2);

  const minuteScore0 = findMinuteScore(stats, minute0);
  const minuteScore1 = findMinuteScore(stats, minute1);
  const minuteScore2 = findMinuteScore(stats, minute2);

  const quadrantScore0 = findQuadrantScore(stats, quadrant0);
  const quadrantScore1 = findQuadrantScore(stats, quadrant1);
  const quadrantScore2 = findQuadrantScore(stats, quadrant2);

  const moduleScore = clamp(
    b35AverageStrength + Math.min(12, activeModules * 2),
  );

  const casa0 = clamp(
    baseStrength * 0.3 +
      absenceScore * 0.2 +
      minuteScore0 * 0.2 +
      quadrantScore0 * 0.15 +
      moduleScore * 0.15,
  );

  const casa1 = clamp(
    baseStrength * 0.25 +
      absenceScore * 0.22 +
      minuteScore1 * 0.23 +
      quadrantScore1 * 0.15 +
      moduleScore * 0.15,
  );

  const casa2 = clamp(
    baseStrength * 0.22 +
      absenceScore * 0.24 +
      minuteScore2 * 0.24 +
      quadrantScore2 * 0.15 +
      moduleScore * 0.15,
  );

  const strength = clamp(casa0 * 0.45 + casa1 * 0.35 + casa2 * 0.2);

  const audit = {
    total: strength,
    formula: "Força final = Casa 0 × 45% + Casa +1 × 35% + Casa +2 × 20%",
    houses: [
      {
        key: "casa0",
        label: "Casa 0",
        score: casa0,
        weight: 45,
        points: clamp(casa0 * 0.45),
      },
      {
        key: "casa1",
        label: "Casa +1",
        score: casa1,
        weight: 35,
        points: clamp(casa1 * 0.35),
      },
      {
        key: "casa2",
        label: "Casa +2",
        score: casa2,
        weight: 20,
        points: clamp(casa2 * 0.2),
      },
    ],
    components: [
      {
        key: "base",
        label: "Força estatística base",
        score: baseStrength,
        points: clamp(baseStrength * 0.27),
        weight: 27,
        description: "Campo estatístico geral recebido do motor principal.",
      },
      {
        key: "absence",
        label: "Ausência atual",
        score: absenceScore,
        points: clamp(absenceScore * 0.22),
        weight: 22,
        description: `Ausência ${currentAbsence} / média ${averageGap.toFixed(1)}.`,
      },
      {
        key: "minute",
        label: "Minutos analisados",
        score: clamp((minuteScore0 + minuteScore1 + minuteScore2) / 3),
        points: clamp(
          minuteScore0 * 0.2 * 0.45 +
            minuteScore1 * 0.23 * 0.35 +
            minuteScore2 * 0.24 * 0.2,
        ),
        weight: 22,
        description: `Minutos ${minute0}, ${minute1} e ${minute2}.`,
      },
      {
        key: "quadrant",
        label: "Quadrantes",
        score: clamp((quadrantScore0 + quadrantScore1 + quadrantScore2) / 3),
        points: clamp(
          quadrantScore0 * 0.15 * 0.45 +
            quadrantScore1 * 0.15 * 0.35 +
            quadrantScore2 * 0.15 * 0.2,
        ),
        weight: 15,
        description: `${quadrant0}, ${quadrant1} e ${quadrant2}.`,
      },
      {
        key: "modules",
        label: "Módulos B0–B35",
        score: moduleScore,
        points: clamp(moduleScore * 0.15),
        weight: 15,
        description: `${activeModules} módulos ativos / força média ${b35AverageStrength}.`,
      },
    ],
    raw: {
      baseStrength,
      absenceScore,
      minuteScore0,
      minuteScore1,
      minuteScore2,
      quadrantScore0,
      quadrantScore1,
      quadrantScore2,
      moduleScore,
    },
    generatedAt: new Date().toISOString(),
  };

  const factors: string[] = [];

  if (baseStrength >= 65) {
    factors.push("Força estatística geral alta");
  }

  if (currentAbsence >= averageGap && averageGap > 0) {
    factors.push("Ausência atual acima da média histórica");
  }

  if (minuteScore0 >= 60) {
    factors.push(`Minuto atual ${minute0} com histórico positivo para branco`);
  }

  if (minuteScore1 >= 60) {
    factors.push(`Minuto +1 (${minute1}) com histórico positivo para branco`);
  }

  if (minuteScore2 >= 60) {
    factors.push(`Minuto +2 (${minute2}) com histórico positivo para branco`);
  }

  if (quadrantScore0 >= 60) {
    factors.push(`Quadrante atual ${quadrant0} favorável no histórico`);
  }

  if (activeModules > 0) {
    factors.push(`${activeModules} módulos B0–B35 ativos`);
  }

  if (factors.length === 0) {
    factors.push("Leitura estatística em formação");
  }

  return {
    strength,
    casa0,
    casa1,
    casa2,
    level: getLevel(strength),
    label: getWhite3Label(strength),
    factors,
    audit,
    meta: {
      minute0,
      minute1,
      minute2,
      quadrant0,
      quadrant1,
      quadrant2,
      currentAbsence,
      averageGap,
      baseStrength,
      b35AverageStrength,
      activeModules,
    },
  };
}

// =====================================================
// WHITE BRAIN FALLBACK GARANTIDO
// =====================================================

type SpinLike = {
  id?: number;
  number?: number | null;
  color?: string | null;
  createdAt?: Date | string | null;
  created_at?: Date | string | null;
};

function getSpinCreatedAt(spin: SpinLike) {
  return (spin as any)?.createdAt ?? (spin as any)?.created_at ?? null;
}

function getSpinMinute(spin: SpinLike) {
  return getSaoPauloHourMinute(getSpinCreatedAt(spin)).minute;
}

function getSpinNumber(spin: SpinLike) {
  const parsed = Number((spin as any)?.number);
  if (!Number.isFinite(parsed)) return null;
  return Math.trunc(parsed);
}

function getSpinColor(spin: SpinLike) {
  return String((spin as any)?.color ?? "").toLowerCase();
}

function computeMemoryWindow(spins: SpinLike[], size: number) {
  const slice = spins.slice(0, size);
  const total = slice.length;
  const whiteCount = slice.filter(
    (spin) => getSpinColor(spin) === "white",
  ).length;
  const redCount = slice.filter((spin) => getSpinColor(spin) === "red").length;
  const blackCount = slice.filter(
    (spin) => getSpinColor(spin) === "black",
  ).length;

  return {
    total,
    whiteCount,
    redCount,
    blackCount,
    whitePercent: total > 0 ? (whiteCount / total) * 100 : 0,
    redPercent: total > 0 ? (redCount / total) * 100 : 0,
    blackPercent: total > 0 ? (blackCount / total) * 100 : 0,
  };
}

function computeAbsenceFromSpins(spins: SpinLike[], stats: any) {
  const index = spins.findIndex((spin) => getSpinColor(spin) === "white");
  const current = index >= 0 ? index : spins.length;

  const whiteIndexes = spins
    .map((spin, index) => ({ spin, index }))
    .filter((item) => getSpinColor(item.spin) === "white")
    .map((item) => item.index);

  const gaps: number[] = [];

  for (let i = 0; i < whiteIndexes.length - 1; i += 1) {
    const gap = Math.abs(whiteIndexes[i + 1] - whiteIndexes[i]);
    if (gap > 0) gaps.push(gap);
  }

  const averageGapFromSpins =
    gaps.length > 0 ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : 0;

  const averageGap = toNumber(stats?.averageGap, averageGapFromSpins || 14);
  const ratio = averageGap > 0 ? current / averageGap : current / 14;

  return {
    current,
    averageGap,
    ratio,
    maxGap: gaps.length > 0 ? Math.max(...gaps) : current,
    minGap: gaps.length > 0 ? Math.min(...gaps) : 0,
    status:
      ratio >= 1.5
        ? "ausência alta"
        : ratio >= 1
          ? "acima da média"
          : ratio >= 0.55
            ? "normal"
            : "baixa",
  };
}

function computeMinutePressureFromSpins(spins: SpinLike[]) {
  const latest = spins[0];
  const baseMinute = latest
    ? getSpinMinute(latest)
    : getSaoPauloHourMinute(new Date()).minute;

  const minute0 = baseMinute;
  const minute1 = (baseMinute + 1) % 60;
  const minute2 = (baseMinute + 2) % 60;

  const items = [minute0, minute1, minute2].map((minute) => {
    const sameMinute = spins.filter((spin) => getSpinMinute(spin) === minute);
    const total = sameMinute.length;
    const whiteCount = sameMinute.filter(
      (spin) => getSpinColor(spin) === "white",
    ).length;
    const whitePercent = total > 0 ? (whiteCount / total) * 100 : 0;
    const score = clamp(
      scoreFromWhitePercent(whitePercent, 40) + Math.min(10, Math.sqrt(total)),
    );

    return {
      minute,
      total,
      whiteCount,
      whitePercent,
      score,
      quadrant: getQuadrantFromMinute(minute),
    };
  });

  return {
    minute0,
    minute1,
    minute2,
    score: clamp(
      items.reduce((sum, item) => sum + item.score, 0) /
        Math.max(1, items.length),
    ),
    items,
  };
}

function computeWhiteWithin3FromSpins(spins: SpinLike[]) {
  let checked = 0;
  let confirmed = 0;
  let house0 = 0;
  let house1 = 0;
  let house2 = 0;

  for (let i = 3; i < spins.length; i += 1) {
    checked += 1;

    const next0 = spins[i - 1];
    const next1 = spins[i - 2];
    const next2 = spins[i - 3];

    if (getSpinColor(next0) === "white") {
      confirmed += 1;
      house0 += 1;
      continue;
    }

    if (getSpinColor(next1) === "white") {
      confirmed += 1;
      house1 += 1;
      continue;
    }

    if (getSpinColor(next2) === "white") {
      confirmed += 1;
      house2 += 1;
    }
  }

  return {
    checked,
    confirmed,
    notConfirmed: Math.max(0, checked - confirmed),
    rate: checked > 0 ? (confirmed / checked) * 100 : 0,
    house0,
    house1,
    house2,
  };
}

function computePullersFromSpins(spins: SpinLike[]) {
  const priority = [13, 14, 1, 7, 9, 4, 11, 5, 10];
  const counts = new Map<number, number>();
  let checkedWhites = 0;

  for (let i = 0; i < spins.length; i += 1) {
    if (getSpinColor(spins[i]) !== "white") continue;

    checkedWhites += 1;

    for (let offset = 1; offset <= 5; offset += 1) {
      const previous = spins[i + offset];
      if (!previous) continue;

      const number = getSpinNumber(previous);
      if (number === null) continue;

      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
  }

  const items = Array.from(counts.entries())
    .map(([number, count]) => ({
      number,
      count,
      priority: priority.includes(number),
      strength: clamp(count * 6 + (priority.includes(number) ? 15 : 0)),
    }))
    .sort((a, b) => {
      if (b.strength !== a.strength) return b.strength - a.strength;
      return b.count - a.count;
    });

  const top = items.slice(0, 8);
  const active = top.filter((item) => item.strength >= 45);

  return {
    total: items.length,
    checkedWhites,
    top,
    active,
    priority,
    score: clamp(
      active.reduce((sum, item) => sum + item.strength, 0) /
        Math.max(1, Math.min(5, active.length || 1)),
    ),
  };
}

function computeEcho10FromSpins(spins: SpinLike[]) {
  const whites = spins
    .map((spin, index) => ({
      spin,
      index,
      minute: getSpinMinute(spin),
    }))
    .filter((item) => getSpinColor(item.spin) === "white");

  if (whites.length < 2) {
    return {
      active: false,
      score: 0,
      matches: [],
      lastWhiteMinute: whites[0]?.minute ?? null,
      expectedMinute: whites[0] ? (whites[0].minute + 10) % 60 : null,
    };
  }

  const latestWhite = whites[0];
  const expectedMinute = (latestWhite.minute + 10) % 60;

  const matches = whites.slice(1).filter((item) => {
    const diff = Math.abs(item.minute - latestWhite.minute);
    const circularDiff = Math.min(diff, 60 - diff);
    return circularDiff === 10 || circularDiff === 9 || circularDiff === 11;
  });

  return {
    active: matches.length > 0,
    score: clamp(matches.length * 18),
    matches: matches.slice(0, 5).map((item) => ({
      minute: item.minute,
      index: item.index,
      createdAt: getSpinCreatedAt(item.spin),
    })),
    lastWhiteMinute: latestWhite.minute,
    expectedMinute,
  };
}

function computeFallbackWhiteBrain({
  spins,
  stats,
  b35,
  white3House,
}: {
  spins: SpinLike[];
  status: any;
  stats: any;
  b35: any;
  white3House: any;
}) {
  const safeSpins = Array.isArray(spins) ? spins : [];
  const expectedDepth = 3000;
  const memoryDepth = Math.min(safeSpins.length, expectedDepth);

  const short = computeMemoryWindow(safeSpins, 100);
  const medium = computeMemoryWindow(safeSpins, 300);
  const long = computeMemoryWindow(safeSpins, 3000);

  const absence = computeAbsenceFromSpins(safeSpins, stats);
  const minutePressure = computeMinutePressureFromSpins(safeSpins);
  const whiteWithin3 = computeWhiteWithin3FromSpins(safeSpins);
  const pullers = computePullersFromSpins(safeSpins);
  const echo10 = computeEcho10FromSpins(safeSpins);

  const moduleStrength = toNumber(b35?.b35Summary?.averageStrength, 0);
  const activeModules = toNumber(b35?.b35Summary?.activeModules, 0);
  const white3Strength = toNumber(white3House?.strength, 0);

  const absenceScore = clamp(30 + absence.ratio * 38);
  const memoryScore = scoreFromWhitePercent(long.whitePercent, 40);
  const white3Score = clamp(white3Strength);
  const minuteScore = clamp(minutePressure.score);
  const pullerScore = clamp(pullers.score);
  const moduleScore = clamp(moduleStrength + Math.min(12, activeModules * 2));
  const echoScore = clamp(echo10.score);

  const strength = clamp(
    absenceScore * 0.23 +
      memoryScore * 0.16 +
      white3Score * 0.22 +
      minuteScore * 0.16 +
      pullerScore * 0.13 +
      moduleScore * 0.07 +
      echoScore * 0.03,
  );

  const activePatterns: string[] = [];
  const risks: string[] = [];

  if (absence.current >= absence.averageGap && absence.averageGap > 0) {
    activePatterns.push(
      `Ausência ${absence.current} acima da média ${absence.averageGap.toFixed(1)}`,
    );
  }

  if (minutePressure.score >= 60) {
    activePatterns.push(
      `Minutos ${minutePressure.minute0}/${minutePressure.minute1}/${minutePressure.minute2} com pressão positiva`,
    );
  }

  if (pullers.active.length > 0) {
    activePatterns.push(
      `Puxadores ativos: ${pullers.active
        .slice(0, 5)
        .map((item: any) => item.number)
        .join(", ")}`,
    );
  }

  if (echo10.active) {
    activePatterns.push(
      `Eco vertical/coluna ativo próximo do minuto ${echo10.expectedMinute}`,
    );
  }

  if (whiteWithin3.rate > 0) {
    activePatterns.push(
      `Branco até 3 casas calibrado em ${whiteWithin3.rate.toFixed(2)}%`,
    );
  }

  if (activeModules > 0) {
    activePatterns.push(`${activeModules} módulos do motor estatístico ativos`);
  }

  if (activePatterns.length === 0) {
    activePatterns.push("Leitura em formação com base nos últimos 3000 giros");
  }

  if (absence.current < Math.max(3, absence.averageGap * 0.35)) {
    risks.push("Ausência ainda baixa em relação à média");
  }

  if (safeSpins.length < 3000) {
    risks.push(`Base parcial: ${safeSpins.length}/3000 giros carregados`);
  }

  if (pullers.active.length === 0) {
    risks.push("Nenhum puxador forte ativo na janela atual");
  }

  if (minutePressure.score < 45) {
    risks.push("Minutos próximos ainda sem pressão estatística forte");
  }

  return {
    strength,
    level: getLevel(strength),
    label:
      strength >= 85
        ? "Cérebro do Branco em pico estatístico"
        : strength >= 65
          ? "Cérebro do Branco forte"
          : strength >= 40
            ? "Cérebro do Branco em observação"
            : "Cérebro do Branco fraco",
    marketState:
      strength >= 85
        ? "pressão máxima no branco"
        : strength >= 65
          ? "pressão forte no branco"
          : strength >= 40
            ? "formação em observação"
            : "mercado frio para branco",
    expectedDepth,
    memoryDepth,
    memory: {
      short,
      medium,
      long,
    },
    absence,
    minutePressure,
    whiteWithin3,
    pullers,
    echo10,
    activePatterns,
    risks,
    scoreParts: {
      absenceScore,
      memoryScore,
      white3Score,
      minuteScore,
      pullerScore,
      moduleScore,
      echoScore,
    },
    generatedAt: new Date().toISOString(),
  };
}

function hasPositiveData(value: any) {
  if (!value || typeof value !== "object") return false;

  return Object.values(value).some((item) => {
    if (typeof item === "number") return item > 0;
    if (Array.isArray(item)) return item.length > 0;
    if (item && typeof item === "object") return hasPositiveData(item);
    return false;
  });
}

function normalizeWhiteBrain({
  rawWhiteBrain,
  spins,
  status,
  stats,
  b35,
  white3House,
}: {
  rawWhiteBrain: any;
  spins: SpinLike[];
  status: any;
  stats: any;
  b35: any;
  white3House: any;
}) {
  const fallback = computeFallbackWhiteBrain({
    spins,
    status,
    stats,
    b35,
    white3House,
  });

  const raw =
    rawWhiteBrain && typeof rawWhiteBrain === "object" ? rawWhiteBrain : {};

  const rawMemory = raw?.memory ?? {};
  const rawAbsence = raw?.absence ?? {};
  const rawMinutePressure = raw?.minutePressure ?? {};
  const rawWhiteWithin3 = raw?.whiteWithin3 ?? {};
  const rawPullers = raw?.pullers ?? {};
  const rawEcho10 = raw?.echo10 ?? {};

  const strength = clamp(firstPositive(raw?.strength, fallback.strength));

  return {
    ...fallback,
    ...raw,
    strength,
    level: raw?.level ?? getLevel(strength),
    label: raw?.label ?? fallback.label,
    marketState: raw?.marketState ?? fallback.marketState,
    expectedDepth: toNumber(raw?.expectedDepth, fallback.expectedDepth),
    memoryDepth: Math.min(
      toNumber(raw?.memoryDepth, fallback.memoryDepth),
      toNumber(raw?.expectedDepth, fallback.expectedDepth),
    ),
    memory: {
      short: hasPositiveData(rawMemory?.short)
        ? { ...fallback.memory.short, ...rawMemory.short }
        : fallback.memory.short,
      medium: hasPositiveData(rawMemory?.medium)
        ? { ...fallback.memory.medium, ...rawMemory.medium }
        : fallback.memory.medium,
      long: hasPositiveData(rawMemory?.long)
        ? { ...fallback.memory.long, ...rawMemory.long }
        : fallback.memory.long,
    },
    absence: hasPositiveData(rawAbsence)
      ? { ...fallback.absence, ...rawAbsence }
      : fallback.absence,
    minutePressure: hasPositiveData(rawMinutePressure)
      ? { ...fallback.minutePressure, ...rawMinutePressure }
      : fallback.minutePressure,
    whiteWithin3: hasPositiveData(rawWhiteWithin3)
      ? { ...fallback.whiteWithin3, ...rawWhiteWithin3 }
      : fallback.whiteWithin3,
    pullers: hasPositiveData(rawPullers)
      ? { ...fallback.pullers, ...rawPullers }
      : fallback.pullers,
    echo10: hasPositiveData(rawEcho10)
      ? { ...fallback.echo10, ...rawEcho10 }
      : fallback.echo10,
    activePatterns:
      Array.isArray(raw?.activePatterns) && raw.activePatterns.length > 0
        ? raw.activePatterns
        : fallback.activePatterns,
    risks:
      Array.isArray(raw?.risks) && raw.risks.length > 0
        ? raw.risks
        : fallback.risks,
    generatedAt: raw?.generatedAt ?? fallback.generatedAt,
  };
}

function safeComputeWhiteBrain(args: {
  spins: SpinLike[];
  status: any;
  stats: any;
  b35: any;
  white3House: any;
}) {
  try {
    const rawWhiteBrain = computeWhiteBrainFromLib(args as any);

    return normalizeWhiteBrain({
      rawWhiteBrain,
      ...args,
    });
  } catch (error) {
    console.error(
      "[B35 WHITE AI] erro no computeWhiteBrainFromLib:",
      getErrorMessage(error),
    );

    return normalizeWhiteBrain({
      rawWhiteBrain: null,
      ...args,
    });
  }
}

// =====================================================
// AUDITORIA PERSISTENTE / CALIBRAÇÃO
// =====================================================

type White3AuditSyncResult = {
  ok: boolean;
  saved: boolean;
  latestSpinId: number | null;
  updatedPending: number;
  error: string | null;
};

let auditTableReady = false;
let lastSavedAuditSpinId: number | null = null;

async function ensureWhite3AuditTable() {
  if (auditTableReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS b35al_vip_white3_audits (
      id BIGSERIAL PRIMARY KEY,
      spin_id INTEGER NOT NULL UNIQUE,
      source_created_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      strength INTEGER NOT NULL,
      casa0 INTEGER NOT NULL,
      casa1 INTEGER NOT NULL,
      casa2 INTEGER NOT NULL,
      level TEXT NOT NULL,
      label TEXT NOT NULL,
      active_modules INTEGER NOT NULL DEFAULT 0,
      current_absence INTEGER NOT NULL DEFAULT 0,
      average_gap NUMERIC NOT NULL DEFAULT 0,
      minute0 INTEGER NOT NULL DEFAULT 0,
      minute1 INTEGER NOT NULL DEFAULT 0,
      minute2 INTEGER NOT NULL DEFAULT 0,
      quadrant0 TEXT NOT NULL DEFAULT '',
      quadrant1 TEXT NOT NULL DEFAULT '',
      quadrant2 TEXT NOT NULL DEFAULT '',
      audit_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      observation_status TEXT NOT NULL DEFAULT 'pending',
      confirmed_house INTEGER NULL,
      confirmed_spin_id INTEGER NULL,
      confirmed_at TIMESTAMPTZ NULL,
      checked_at TIMESTAMPTZ NULL
    )
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_b35al_white3_audits_status
    ON b35al_vip_white3_audits (observation_status)
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_b35al_white3_audits_spin_id
    ON b35al_vip_white3_audits (spin_id)
  `);

  auditTableReady = true;
}

async function getLatestSpinForAudit() {
  const [latestSpin] = await db
    .select()
    .from(spinsTable)
    .orderBy(desc(spinsTable.id))
    .limit(1);

  return latestSpin ?? null;
}

async function saveWhite3AuditSnapshot(white3House: any) {
  await ensureWhite3AuditTable();

  const latestSpin = await getLatestSpinForAudit();
  if (!latestSpin) return { saved: false, latestSpinId: null };

  const spinId = Number((latestSpin as any).id ?? 0);
  if (!Number.isFinite(spinId) || spinId <= 0) {
    return { saved: false, latestSpinId: null };
  }

  if (lastSavedAuditSpinId === spinId) {
    return { saved: false, latestSpinId: spinId };
  }

  const meta = white3House?.meta ?? {};
  const audit = white3House?.audit ?? {};
  const sourceCreatedAt = (latestSpin as any).createdAt ?? null;

  await db.execute(sql`
    INSERT INTO b35al_vip_white3_audits (
      spin_id,
      source_created_at,
      strength,
      casa0,
      casa1,
      casa2,
      level,
      label,
      active_modules,
      current_absence,
      average_gap,
      minute0,
      minute1,
      minute2,
      quadrant0,
      quadrant1,
      quadrant2,
      audit_json,
      observation_status,
      checked_at
    ) VALUES (
      ${spinId},
      ${sourceCreatedAt},
      ${clamp(toNumber(white3House?.strength, 0))},
      ${clamp(toNumber(white3House?.casa0, 0))},
      ${clamp(toNumber(white3House?.casa1, 0))},
      ${clamp(toNumber(white3House?.casa2, 0))},
      ${String(white3House?.level ?? "red")},
      ${String(white3House?.label ?? "Leitura estatística em formação")},
      ${Math.trunc(toNumber(meta?.activeModules, 0))},
      ${Math.trunc(toNumber(meta?.currentAbsence, 0))},
      ${toNumber(meta?.averageGap, 0)},
      ${Math.trunc(toNumber(meta?.minute0, 0))},
      ${Math.trunc(toNumber(meta?.minute1, 0))},
      ${Math.trunc(toNumber(meta?.minute2, 0))},
      ${String(meta?.quadrant0 ?? "")},
      ${String(meta?.quadrant1 ?? "")},
      ${String(meta?.quadrant2 ?? "")},
      ${JSON.stringify(audit)}::jsonb,
      'pending',
      NOW()
    )
    ON CONFLICT (spin_id) DO UPDATE SET
      strength = EXCLUDED.strength,
      casa0 = EXCLUDED.casa0,
      casa1 = EXCLUDED.casa1,
      casa2 = EXCLUDED.casa2,
      level = EXCLUDED.level,
      label = EXCLUDED.label,
      active_modules = EXCLUDED.active_modules,
      current_absence = EXCLUDED.current_absence,
      average_gap = EXCLUDED.average_gap,
      minute0 = EXCLUDED.minute0,
      minute1 = EXCLUDED.minute1,
      minute2 = EXCLUDED.minute2,
      quadrant0 = EXCLUDED.quadrant0,
      quadrant1 = EXCLUDED.quadrant1,
      quadrant2 = EXCLUDED.quadrant2,
      audit_json = EXCLUDED.audit_json,
      checked_at = NOW()
  `);

  lastSavedAuditSpinId = spinId;

  return { saved: true, latestSpinId: spinId };
}

async function refreshWhite3AuditConfirmations() {
  await ensureWhite3AuditTable();

  const pendingResult = await db.execute(sql`
    SELECT id, spin_id
    FROM b35al_vip_white3_audits
    WHERE observation_status = 'pending'
    ORDER BY id DESC
    LIMIT 250
  `);

  const pendingRows = rowsFromExecute(pendingResult);
  let updatedPending = 0;

  for (const row of pendingRows) {
    const auditId = Number(row.id);
    const spinId = Number(row.spin_id);

    if (!Number.isFinite(auditId) || !Number.isFinite(spinId)) continue;

    const nextSpins = await db
      .select()
      .from(spinsTable)
      .where(sql`${spinsTable.id} > ${spinId}`)
      .orderBy(asc(spinsTable.id))
      .limit(3);

    const whiteIndex = nextSpins.findIndex(
      (spin: any) => spin.color === "white",
    );

    if (whiteIndex >= 0) {
      const confirmedSpin = nextSpins[whiteIndex] as any;

      await db.execute(sql`
        UPDATE b35al_vip_white3_audits
        SET
          observation_status = 'confirmed',
          confirmed_house = ${whiteIndex},
          confirmed_spin_id = ${Number(confirmedSpin.id)},
          confirmed_at = ${confirmedSpin.createdAt ?? null},
          checked_at = NOW()
        WHERE id = ${auditId}
      `);

      updatedPending += 1;
      continue;
    }

    if (nextSpins.length >= 3) {
      await db.execute(sql`
        UPDATE b35al_vip_white3_audits
        SET
          observation_status = 'not_confirmed',
          confirmed_house = NULL,
          confirmed_spin_id = NULL,
          confirmed_at = NULL,
          checked_at = NOW()
        WHERE id = ${auditId}
      `);

      updatedPending += 1;
    }
  }

  return updatedPending;
}

async function syncWhite3Audit(
  white3House: any,
): Promise<White3AuditSyncResult> {
  try {
    const savedResult = await saveWhite3AuditSnapshot(white3House);
    const updatedPending = await refreshWhite3AuditConfirmations();

    return {
      ok: true,
      saved: savedResult.saved,
      latestSpinId: savedResult.latestSpinId,
      updatedPending,
      error: null,
    };
  } catch (error) {
    return {
      ok: false,
      saved: false,
      latestSpinId: null,
      updatedPending: 0,
      error: getErrorMessage(error),
    };
  }
}

function getStrengthBucket(strength: number) {
  if (strength >= 85) return "85–100";
  if (strength >= 65) return "65–84";
  if (strength >= 40) return "40–64";
  return "0–39";
}

function computeAuditCalibration(rows: any[]) {
  const resolved = rows.filter((row) => row.observation_status !== "pending");
  const confirmed = resolved.filter(
    (row) => row.observation_status === "confirmed",
  );
  const notConfirmed = resolved.filter(
    (row) => row.observation_status === "not_confirmed",
  );
  const pending = rows.filter((row) => row.observation_status === "pending");

  const bucketsMap = new Map<string, any>();

  for (const row of resolved) {
    const strength = toNumber(row.strength, 0);
    const bucket = getStrengthBucket(strength);

    if (!bucketsMap.has(bucket)) {
      bucketsMap.set(bucket, {
        bucket,
        total: 0,
        confirmed: 0,
        notConfirmed: 0,
        house0: 0,
        house1: 0,
        house2: 0,
        confirmationRate: 0,
      });
    }

    const item = bucketsMap.get(bucket);
    item.total += 1;

    if (row.observation_status === "confirmed") {
      item.confirmed += 1;

      const house = Number(row.confirmed_house);
      if (house === 0) item.house0 += 1;
      if (house === 1) item.house1 += 1;
      if (house === 2) item.house2 += 1;
    } else {
      item.notConfirmed += 1;
    }
  }

  const buckets = ["0–39", "40–64", "65–84", "85–100"].map((bucket) => {
    const item = bucketsMap.get(bucket) ?? {
      bucket,
      total: 0,
      confirmed: 0,
      notConfirmed: 0,
      house0: 0,
      house1: 0,
      house2: 0,
      confirmationRate: 0,
    };

    item.confirmationRate =
      item.total > 0 ? (item.confirmed / item.total) * 100 : 0;
    return item;
  });

  return {
    total: rows.length,
    resolved: resolved.length,
    pending: pending.length,
    confirmed: confirmed.length,
    notConfirmed: notConfirmed.length,
    confirmationRate:
      resolved.length > 0 ? (confirmed.length / resolved.length) * 100 : 0,
    buckets,
  };
}

// =====================================================
// ROUTES
// =====================================================

router.get("/status", async (_req, res): Promise<void> => {
  const [status, b35, stats, recent3000] = await Promise.all([
    getStatus(),
    computeB35(),
    computeStats(),
    db
      .select()
      .from(spinsTable)
      .orderBy(desc(spinsTable.createdAt), desc(spinsTable.id))
      .limit(3000),
  ]);

  const statusAny = status as any;

  const white3House = computeWhite3House({
    status: statusAny,
    b35,
    stats,
  });

  const whiteBrain = safeComputeWhiteBrain({
    spins: recent3000,
    status: statusAny,
    stats,
    b35,
    white3House,
  });

  const forcedStrength = white3House.strength;
  const forcedLevel = white3House.level;
  const forcedLabel = white3House.label;
  const auditPersistence = await syncWhite3Audit(white3House);

  res.json({
    ...statusAny,
    ...b35,

    vip24h: getVip24hInfo(),
    auditPersistence,

    statisticalStrength: forcedStrength,
    strength: forcedStrength,
    level: forcedLevel,
    label: forcedLabel,

    white3House,
    white3HouseStrength: forcedStrength,
    white3Audit: white3House.audit,

    whiteBrain,

    percentageEngine: {
      ...(statusAny.percentageEngine ?? {}),

      statisticalStrength: forcedStrength,
      strength: forcedStrength,
      level: forcedLevel,
      label: forcedLabel,

      white3House,
      white3HouseStrength: forcedStrength,
      white3Audit: white3House.audit,

      whiteBrain,
    },
  });
});

router.post("/connect", async (req, res): Promise<void> => {
  enableVip24h();
  req.log.info("vip: connect requested | 24h enabled");

  const status = await getStatus();
  res.json(ConnectVipStreamResponse.parse(status));
});

router.post("/disconnect", async (req, res): Promise<void> => {
  disableVip24h();
  req.log.info("vip: disconnect requested | 24h disabled");

  const status = await getStatus();
  res.json(DisconnectVipStreamResponse.parse(status));
});

router.get("/debug-stream", async (_req, res): Promise<void> => {
  const result = await debugStream();
  res.json(GetVipDebugStreamResponse.parse(result));
});

router.post("/import", async (req, res): Promise<void> => {
  const parsed = ImportVipSpinsBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const records = parsed.data.records as RawRecord[];
  const { imported, skipped } = await persistRecords(records);

  res.json(
    ImportVipSpinsResponse.parse({
      imported,
      skipped,
      total: records.length,
    }),
  );
});

router.post("/clear", async (_req, res): Promise<void> => {
  const [{ count } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(spinsTable);

  await db.delete(spinsTable);

  res.json(ClearVipSpinsResponse.parse({ deleted: count }));
});

router.get("/export", async (_req, res): Promise<void> => {
  const spins = await db
    .select()
    .from(spinsTable)
    .orderBy(desc(spinsTable.createdAt), desc(spinsTable.id));

  res.json(
    ExportVipSpinsResponse.parse({
      count: spins.length,
      exportedAt: new Date(),
      spins,
    }),
  );
});

router.get("/spins", async (req, res): Promise<void> => {
  const query = ListVipSpinsQueryParams.safeParse(req.query);

  let limit = 60;

  if (query.success) {
    limit = query.data.limit ?? 60;
  } else {
    const rawLimit = Array.isArray(req.query.limit)
      ? req.query.limit[0]
      : req.query.limit;

    const parsedLimit = Number(rawLimit);

    if (Number.isFinite(parsedLimit)) {
      limit = parsedLimit;
    }
  }

  limit = Math.max(1, Math.min(3000, Math.trunc(limit)));

  const spins = await db
    .select()
    .from(spinsTable)
    .orderBy(desc(spinsTable.createdAt), desc(spinsTable.id))
    .limit(limit);

  res.json(ListVipSpinsResponse.parse(spins));
});

router.get("/whites", async (req, res): Promise<void> => {
  const query = ListVipWhitesQueryParams.safeParse(req.query);

  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const limit = query.data.limit ?? 60;

  const spins = await db
    .select()
    .from(spinsTable)
    .where(eq(spinsTable.color, "white"))
    .orderBy(desc(spinsTable.createdAt), desc(spinsTable.id))
    .limit(limit);

  res.json(ListVipWhitesResponse.parse(spins));
});

router.get("/audit", async (req, res): Promise<void> => {
  await ensureWhite3AuditTable();
  await refreshWhite3AuditConfirmations();

  const rawLimit = Array.isArray(req.query.limit)
    ? req.query.limit[0]
    : req.query.limit;

  const parsedLimit = Number(rawLimit);
  const limit = Number.isFinite(parsedLimit)
    ? Math.max(1, Math.min(1000, Math.trunc(parsedLimit)))
    : 120;

  const result = await db.execute(sql`
    SELECT
      id,
      spin_id,
      source_created_at,
      created_at,
      strength,
      casa0,
      casa1,
      casa2,
      level,
      label,
      active_modules,
      current_absence,
      average_gap,
      minute0,
      minute1,
      minute2,
      quadrant0,
      quadrant1,
      quadrant2,
      observation_status,
      confirmed_house,
      confirmed_spin_id,
      confirmed_at,
      checked_at,
      audit_json
    FROM b35al_vip_white3_audits
    ORDER BY id DESC
    LIMIT ${limit}
  `);

  const items = rowsFromExecute(result);

  res.json({
    count: items.length,
    calibration: computeAuditCalibration(items),
    items,
  });
});

router.get("/brain", async (_req, res): Promise<void> => {
  const [status, b35, stats, recent3000] = await Promise.all([
    getStatus(),
    computeB35(),
    computeStats(),
    db
      .select()
      .from(spinsTable)
      .orderBy(desc(spinsTable.createdAt), desc(spinsTable.id))
      .limit(3000),
  ]);

  const statusAny = status as any;

  const white3House = computeWhite3House({
    status: statusAny,
    b35,
    stats,
  });

  const whiteBrain = safeComputeWhiteBrain({
    spins: recent3000,
    status: statusAny,
    stats,
    b35,
    white3House,
  });

  res.json({
    whiteBrain,
    count: recent3000.length,
    generatedAt: new Date().toISOString(),
  });
});

router.get("/stats", async (_req, res): Promise<void> => {
  const stats = await computeStats();
  res.json(GetVipStatsResponse.parse(stats));
});

export default router;
