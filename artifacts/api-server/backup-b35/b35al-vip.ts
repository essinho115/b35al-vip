import { Router, type IRouter } from "express";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db, spinsTable } from "@workspace/db";

import {
  readWhiteHourlyArchive,
  syncWhiteHourlyArchiveFromDays,
} from "../services/white-hourly-archive";
import {
  GetVipStatusResponse,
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

const router: IRouter = Router();

const GREEN_SCORE_LIMIT = 75;
const GREEN_VALIDATION_HOUSES = 2;

const HISTORY_RESPONSE_LIMIT = 3000;
const DEEP_HISTORY_RESPONSE_LIMIT = 50000;
const DEFAULT_SPINS_LIMIT = 60;
const GREEN_AUDIT_BASE_LIMIT = 3000;
const GREEN_AUDIT_OUTPUT_LIMIT = 30;
const LIVE_PULLERS_WINDOW = 180;

/**
 * B35AL VIP v5.4
 *
 * Antes o cerebro operacional ficava em 3000.
 * Agora o painel visual pode continuar em 300,
 * mas o cerebro, auditoria, DNA e diagnostico trabalham com ate 10K.
 */
const BRAIN_CONTEXT_LIMIT = 3000;
const LIVE_BRAIN_WINDOW = 300;

const TZ = "America/Sao_Paulo";

type SpinRow = typeof spinsTable.$inferSelect;

type RelevantPuller = {
  number: number;
  count: number;
};

type BrainMode = "conservador" | "normal" | "agressivo-controlado";

type MarketMode =
  | "mercado frio"
  | "mercado normal"
  | "mercado aquecido"
  | "mercado atrasado"
  | "mercado de retorno"
  | "mercado de branco agrupado";

type BrainInfluence = {
  score: number;
  confidence: number;
  finalScore: number;
  learningScore: number;
  mode: BrainMode;
  marketMode: MarketMode;
  shouldRelaxRules: boolean;
  shouldHold: boolean;
  reasons: string[];
};

type GreenScoreState = {
  score: number;
  baseScore: number;
  adaptiveScore: number;
  reason: string;
  absence: number;
  averageGap: number;
  whitePercent: number;
  minute: number | null;
  quadrant: string;
  relevantPullers: RelevantPuller[];
  hasRelevantPuller: boolean;
  hasAbsencePressure: boolean;
  hasQuadrantPressure: boolean;
  shouldActivateGreen: boolean;
  brainInfluence: BrainInfluence;
};

type GreenAuditRow = {
  id: string;
  createdAt: Date;
  confirmed: boolean;
  score: number;
  house: number | null;
  minute: number | null;
  quadrant: string;
  number: number | null;
  color: string | null;
  whiteAt: Date | null;
  whiteNumber: number | null;
  reason: string;
};

type ActiveGreenSignal = {
  active: boolean;
  id: string | null;
  startedAt: Date | null;
  score: number;
  currentHouse: number;
  housesLeft: number;
  status: string;
  minute: number | null;
  quadrant: string;
  reason: string;
};

type HistoryDiagnostic = {
  requestedLimit: number;
  maxLimit: number;
  returned: number;
  totalSaved: number;
  missingTo10k: number;
  hasFull10k: boolean;
  usingFallback300: boolean;
  backendCutDetected: boolean;
  databaseHasMoreThanReturned: boolean;
  firstReturnedAt: Date | null;
  lastReturnedAt: Date | null;
  oldestSavedAt: Date | null;
  newestSavedAt: Date | null;
  message: string;
};

type HistorySnapshot = {
  rowsDesc: SpinRow[];
  rowsChronological: SpinRow[];
  diagnostic: HistoryDiagnostic;
};

type MarketQuality = {
  label: string;
  score: number;
  temperature: "frio" | "neutro" | "aquecido" | "premium" | "perigoso";
  shouldBlockGreen: boolean;
  shouldOnlyObserve: boolean;
  confluenceLevel: "baixa" | "media" | "alta" | "premium";
  reasons: string[];
  windows: {
    totalBase: number;
    recent300: number;
    recent60: number;
    recent30: number;
    recent15: number;
    whiteCount300: number;
    whiteCount60: number;
    whiteCount30: number;
    whiteCount15: number;
  };
};

const minuteFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  minute: "2-digit",
});

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;

  if (typeof value === "string") {
    const parsed = Number(value.replace("%", "").replace(",", ".").trim());

    if (Number.isFinite(parsed)) return parsed;
  }

  return fallback;
}

type BrainEvolutionWeights = {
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

function brainClamp(value: number, min = 0, max = 100) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function brainRound(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

function brainToNumber(value: any, fallback = 0) {
  return toNumber(value, fallback);
}

function isBrainWhite(spin: any) {
  const color = String(spin?.color ?? "").toLowerCase();
  const number = brainToNumber(spin?.number, -1);

  return (
    color === "white" || color === "branco" || color === "0" || number === 0
  );
}

function clampStrength(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeLimit(
  value: number | undefined | null,
  maxLimit = HISTORY_RESPONSE_LIMIT,
): number {
  const raw = Number(value ?? DEFAULT_SPINS_LIMIT);

  if (!Number.isFinite(raw)) return DEFAULT_SPINS_LIMIT;

  return Math.max(1, Math.min(maxLimit, Math.floor(raw)));
}

function getMinuteFromDate(value?: Date | string | null): number | null {
  if (!value) return null;

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  const minute = Number(minuteFmt.format(date));

  return Number.isFinite(minute) ? minute : null;
}

function getQuadrantFromMinute(minute?: number | null): string {
  if (minute === null || minute === undefined) return "—";
  if (minute <= 14) return "Q1";
  if (minute <= 29) return "Q2";
  if (minute <= 44) return "Q3";
  return "Q4";
}

function isWhiteSpin(spin?: SpinRow | null): boolean {
  if (!spin) return false;

  return spin.color === "white" || Number(spin.number) === 0;
}

function getSpinTime(spin?: SpinRow | null): number {
  if (!spin?.createdAt) return 0;

  const time = new Date(spin.createdAt).getTime();

  return Number.isFinite(time) ? time : 0;
}

function sortChronological(rows: SpinRow[]): SpinRow[] {
  return [...rows].sort((a, b) => {
    const timeDiff = getSpinTime(a) - getSpinTime(b);

    if (timeDiff !== 0) return timeDiff;

    return Number(a.id) - Number(b.id);
  });
}

function computePreWhitePullers(
  contextSpins: SpinRow[],
): Record<number, number> {
  const counts: Record<number, number> = {};

  for (let index = 0; index < contextSpins.length; index += 1) {
    const spin = contextSpins[index];

    if (!isWhiteSpin(spin)) continue;

    const previousSpin = index > 0 ? contextSpins[index - 1] : null;
    const previousNumber = Number(previousSpin?.number);

    if (
      !previousSpin ||
      !Number.isFinite(previousNumber) ||
      previousNumber === 0 ||
      previousSpin.color === "white"
    ) {
      continue;
    }

    counts[previousNumber] = (counts[previousNumber] ?? 0) + 1;
  }

  return counts;
}

function computeAbsence(contextSpins: SpinRow[]): number {
  let absence = 0;

  for (let index = contextSpins.length - 1; index >= 0; index -= 1) {
    if (isWhiteSpin(contextSpins[index])) break;
    absence += 1;
  }

  return absence;
}

function computeAverageGap(contextSpins: SpinRow[]): number {
  const gaps: number[] = [];
  let lastWhiteIndex: number | null = null;

  contextSpins.forEach((spin, index) => {
    if (!isWhiteSpin(spin)) return;

    if (lastWhiteIndex !== null) {
      gaps.push(index - lastWhiteIndex);
    }

    lastWhiteIndex = index;
  });

  return gaps.length > 0
    ? gaps.reduce((acc, gap) => acc + gap, 0) / gaps.length
    : 14;
}

function normalizeBrainWeights(
  rawWeights: BrainEvolutionWeights,
): BrainEvolutionWeights {
  const safeRaw = {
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
    safeRaw.hour +
    safeRaw.minute +
    safeRaw.absence +
    safeRaw.pressure +
    safeRaw.dna +
    safeRaw.doubleWhite +
    safeRaw.postWhite +
    safeRaw.pullers +
    safeRaw.history;

  if (!Number.isFinite(total) || total <= 0) {
    return {
      hour: 12,
      minute: 12,
      absence: 11,
      pressure: 11,
      dna: 10,
      doubleWhite: 9,
      postWhite: 10,
      pullers: 11,
      history: 14,
    };
  }

  const normalized = {
    hour: Math.round((safeRaw.hour / total) * 100),
    minute: Math.round((safeRaw.minute / total) * 100),
    absence: Math.round((safeRaw.absence / total) * 100),
    pressure: Math.round((safeRaw.pressure / total) * 100),
    dna: Math.round((safeRaw.dna / total) * 100),
    doubleWhite: Math.round((safeRaw.doubleWhite / total) * 100),
    postWhite: Math.round((safeRaw.postWhite / total) * 100),
    pullers: Math.round((safeRaw.pullers / total) * 100),
    history: Math.round((safeRaw.history / total) * 100),
  };

  const diff =
    100 -
    (normalized.hour +
      normalized.minute +
      normalized.absence +
      normalized.pressure +
      normalized.dna +
      normalized.doubleWhite +
      normalized.postWhite +
      normalized.pullers +
      normalized.history);

  normalized.history += diff;

  return normalized;
}

function getBrainHourFromSpin(spin?: SpinRow | null): number | null {
  if (!spin?.createdAt) return null;

  const date =
    spin.createdAt instanceof Date ? spin.createdAt : new Date(spin.createdAt);

  if (Number.isNaN(date.getTime())) return null;

  const hour = date.getHours();

  return Number.isFinite(hour) ? hour : null;
}

function buildBrainEvolution(contextSpins: SpinRow[]) {
  const now = new Date();

  const base = sortChronological(contextSpins).slice(-3000);
  const recent300 = base.slice(-300);
  const recent120 = base.slice(-120);
  const recent60 = base.slice(-60);

  const baseSize = base.length;
  const whiteCount = base.filter(isWhiteSpin).length;

  const recent300Whites = recent300.filter(isWhiteSpin).length;
  const recent120Whites = recent120.filter(isWhiteSpin).length;
  const recent60Whites = recent60.filter(isWhiteSpin).length;

  const absenceSpins = computeAbsence(base);
  const averageGap = computeAverageGap(base);

  const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    spins: 0,
    whites: 0,
    minutes: [] as number[],
  }));

  const minuteBuckets = Array.from({ length: 60 }, (_, minute) => ({
    minute,
    spins: 0,
    whites: 0,
  }));

  for (const spin of base) {
    const hour = getBrainHourFromSpin(spin);
    const minute = getMinuteFromDate(spin.createdAt);
    const white = isWhiteSpin(spin);

    if (hour !== null && hour >= 0 && hour <= 23) {
      hourBuckets[hour].spins += 1;

      if (white) {
        hourBuckets[hour].whites += 1;

        if (minute !== null && minute >= 0 && minute <= 59) {
          hourBuckets[hour].minutes.push(minute);
        }
      }
    }

    if (minute !== null && minute >= 0 && minute <= 59) {
      minuteBuckets[minute].spins += 1;

      if (white) {
        minuteBuckets[minute].whites += 1;
      }
    }
  }

  const activeHour = now.getHours();
  const activeMinute = getMinuteFromDate(now) ?? now.getMinutes();

  const currentHourBucket = hourBuckets[activeHour] ?? hourBuckets[0];
  const currentMinuteBucket = minuteBuckets[activeMinute] ?? minuteBuckets[0];

  const hotHour =
    [...hourBuckets]
      .filter((row) => row.spins > 0)
      .sort((a, b) => b.whites - a.whites)[0] ?? hourBuckets[activeHour];

  const coldHour =
    [...hourBuckets]
      .filter((row) => row.spins > 0)
      .sort((a, b) => a.whites - b.whites)[0] ?? hourBuckets[activeHour];

  const hotMinute =
    [...minuteBuckets]
      .filter((row) => row.spins > 0)
      .sort((a, b) => b.whites - a.whites)[0] ?? minuteBuckets[activeMinute];

  const avgWhitesPerHour = whiteCount > 0 ? whiteCount / 24 : 0;
  const avgWhitesPerMinute = whiteCount > 0 ? whiteCount / 60 : 0;

  const hourHeat =
    avgWhitesPerHour > 0 ? currentHourBucket.whites / avgWhitesPerHour : 0;

  const minuteHeat =
    avgWhitesPerMinute > 0
      ? currentMinuteBucket.whites / avgWhitesPerMinute
      : 0;

  const baseWhiteRate = baseSize > 0 ? whiteCount / baseSize : 0;

  const recent300WhiteRate =
    recent300.length > 0 ? recent300Whites / recent300.length : 0;

  const recent120WhiteRate =
    recent120.length > 0 ? recent120Whites / recent120.length : 0;

  const recent60WhiteRate =
    recent60.length > 0 ? recent60Whites / recent60.length : 0;

  const pressureByRecentWhiteRate =
    baseWhiteRate > 0 ? recent120WhiteRate / baseWhiteRate : 0;

  let doubleWhiteCount = 0;
  let postWhiteReturnCount = 0;
  let whiteBaseForPostAnalysis = 0;

  for (let index = 0; index < base.length; index += 1) {
    const spin = base[index];

    if (!isWhiteSpin(spin)) continue;

    whiteBaseForPostAnalysis += 1;

    const next1 = base[index + 1] ?? null;
    const next2 = base[index + 2] ?? null;
    const next3 = base[index + 3] ?? null;
    const next4 = base[index + 4] ?? null;

    if (next1 && isWhiteSpin(next1)) {
      doubleWhiteCount += 1;
    }

    if (
      (next1 && isWhiteSpin(next1)) ||
      (next2 && isWhiteSpin(next2)) ||
      (next3 && isWhiteSpin(next3)) ||
      (next4 && isWhiteSpin(next4))
    ) {
      postWhiteReturnCount += 1;
    }
  }

  const doubleWhiteRate =
    whiteBaseForPostAnalysis > 0
      ? doubleWhiteCount / whiteBaseForPostAnalysis
      : 0;

  const postWhiteReturnRate =
    whiteBaseForPostAnalysis > 0
      ? postWhiteReturnCount / whiteBaseForPostAnalysis
      : 0;

  const pullerCounts = computePreWhitePullers(base);

  const pullers = Object.entries(pullerCounts)
    .map(([number, count]) => ({
      number: Number(number),
      count,
      strength: whiteCount > 0 ? Math.round((count / whiteCount) * 100) : 0,
    }))
    .filter((row) => Number.isFinite(row.number))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const topPullerCount = pullers[0]?.count ?? 0;
  const pullerConcentration = whiteCount > 0 ? topPullerCount / whiteCount : 0;

  let dnaRepeats = 0;
  let dnaBase = 0;

  for (let index = 0; index < base.length - 6; index += 1) {
    const window = base.slice(index, index + 7);
    const numbers = window
      .map((spin) => Number(spin.number))
      .filter((number) => Number.isFinite(number) && number >= 0);

    if (numbers.length < 5) continue;

    dnaBase += 1;

    const uniqueNumbers = new Set(numbers);
    const hasStrongRepetition = uniqueNumbers.size <= numbers.length - 2;
    const hasWhiteNearby = window.some(isWhiteSpin);

    if (hasStrongRepetition && hasWhiteNearby) {
      dnaRepeats += 1;
    }
  }

  const dnaRate = dnaBase > 0 ? dnaRepeats / dnaBase : 0;

  const historyQuality = brainClamp((baseSize / 3000) * 100, 0, 100);
  const whiteSampleQuality = brainClamp((whiteCount / 180) * 100, 0, 100);

  const absencePressure =
    averageGap > 0 ? brainClamp((absenceSpins / averageGap) * 10, 0, 18) : 0;

  const rawWeights: BrainEvolutionWeights = {
    hour:
      10 +
      brainClamp(hourHeat * 5, 0, 12) +
      brainClamp(currentHourBucket.whites, 0, 8),

    minute:
      10 +
      brainClamp(minuteHeat * 5, 0, 12) +
      brainClamp(currentMinuteBucket.whites * 2, 0, 8),

    absence:
      10 +
      absencePressure +
      (absenceSpins >= averageGap ? 4 : 0) +
      (absenceSpins >= averageGap * 1.5 ? 4 : 0),

    pressure:
      10 +
      brainClamp(pressureByRecentWhiteRate * 6, 0, 14) +
      brainClamp(recent60WhiteRate * 100, 0, 6),

    dna: 8 + brainClamp(dnaRate * 40, 0, 18) + (dnaRepeats >= 3 ? 4 : 0),

    doubleWhite:
      7 +
      brainClamp(doubleWhiteRate * 70, 0, 18) +
      (doubleWhiteCount > 0 ? 3 : 0),

    postWhite:
      8 +
      brainClamp(postWhiteReturnRate * 55, 0, 18) +
      (postWhiteReturnCount > 0 ? 3 : 0),

    pullers:
      9 +
      brainClamp(pullerConcentration * 70, 0, 18) +
      brainClamp(pullers.length, 0, 5),

    history:
      12 +
      brainClamp(historyQuality / 8, 0, 12) +
      brainClamp(whiteSampleQuality / 10, 0, 10),
  };

  const aiWeights = normalizeBrainWeights(rawWeights);

  const confidence = brainRound(
    brainClamp(
      historyQuality * 0.35 +
        whiteSampleQuality * 0.25 +
        brainClamp(recent300.length / 300, 0, 1) * 20 +
        brainClamp(pullers.length / 8, 0, 1) * 10 +
        brainClamp(postWhiteReturnRate * 100, 0, 10),
      0,
      100,
    ),
  );

  return {
    status:
      baseSize < 300 ? "base_fraca" : baseSize < 1000 ? "aprendendo" : "ativo",

    updatedAt: now.toISOString(),

    baseSize,
    baseLimit: 3000,
    whiteCount,

    confidence,

    aiWeights,
    weights: aiWeights,

    labels: {
      hour: "Hora",
      minute: "Minuto",
      absence: "Ausência",
      pressure: "Pressão",
      dna: "DNA",
      doubleWhite: "Branco Duplo",
      postWhite: "Pós-Branco",
      pullers: "Puxadores",
      history: "Histórico",
    },

    diagnostics: {
      activeHour,
      activeMinute,

      baseWhiteRate: brainRound(baseWhiteRate * 100),
      recent300WhiteRate: brainRound(recent300WhiteRate * 100),
      recent120WhiteRate: brainRound(recent120WhiteRate * 100),
      recent60WhiteRate: brainRound(recent60WhiteRate * 100),

      absenceSpins,
      averageGap: brainRound(averageGap),

      hotHour,
      coldHour,
      hotMinute,

      doubleWhiteCount,
      doubleWhiteRate: brainRound(doubleWhiteRate * 100),

      postWhiteReturnCount,
      postWhiteReturnRate: brainRound(postWhiteReturnRate * 100),

      dnaRepeats,
      dnaRate: brainRound(dnaRate * 100),

      pullers,
    },
  };
}

async function getHistorySnapshot(
  requestedLimit = HISTORY_RESPONSE_LIMIT,
): Promise<HistorySnapshot> {
  const safeLimit = normalizeLimit(requestedLimit);

  const [{ count } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(spinsTable);

  const totalSaved = Number(count ?? 0);

  const rowsDesc = await db
    .select()
    .from(spinsTable)
    .orderBy(
      sql`${spinsTable.receivedAt} desc nulls last`,
      desc(spinsTable.createdAt),
      desc(spinsTable.id),
    )
    .limit(safeLimit);

  const oldestRows = await db
    .select()
    .from(spinsTable)
    .orderBy(asc(spinsTable.createdAt), asc(spinsTable.id))
    .limit(1);

  const rowsChronological = sortChronological(rowsDesc);

  const newestSavedAt = rowsDesc[0]?.createdAt ?? null;
  const oldestSavedAt = oldestRows[0]?.createdAt ?? null;
  const lastReturnedAt = rowsDesc[0]?.createdAt ?? null;
  const firstReturnedAt = rowsDesc[rowsDesc.length - 1]?.createdAt ?? null;

  const returned = rowsDesc.length;
  const hasFull10k = returned >= HISTORY_RESPONSE_LIMIT;
  const usingFallback300 =
    returned <= 300 && safeLimit >= HISTORY_RESPONSE_LIMIT;
  const databaseHasMoreThanReturned = totalSaved > returned;
  const backendCutDetected = totalSaved >= safeLimit && returned < safeLimit;
  const missingTo10k = Math.max(0, HISTORY_RESPONSE_LIMIT - returned);

  const message = hasFull10k
    ? "OK: backend entregou 10K para o cerebro"
    : backendCutDetected
      ? "ATENCAO: banco tem giros suficientes, mas backend entregou menos que o limite"
      : totalSaved < HISTORY_RESPONSE_LIMIT
        ? "OK parcial: banco ainda nao tem 10K salvos"
        : "ATENCAO: verificar limite da API ou schema";

  return {
    rowsDesc,
    rowsChronological,
    diagnostic: {
      requestedLimit: safeLimit,
      maxLimit: HISTORY_RESPONSE_LIMIT,
      returned,
      totalSaved,
      missingTo10k,
      hasFull10k,
      usingFallback300,
      backendCutDetected,
      databaseHasMoreThanReturned,
      firstReturnedAt,
      lastReturnedAt,
      oldestSavedAt,
      newestSavedAt,
      message,
    },
  };
}

function computeMarketQuality(
  contextSpins: SpinRow[],
  greenState: GreenScoreState,
  brainInfluence: BrainInfluence,
): MarketQuality {
  const totalBase = contextSpins.length;

  const recent300 = contextSpins.slice(-300);
  const recent60 = contextSpins.slice(-60);
  const recent30 = contextSpins.slice(-30);
  const recent15 = contextSpins.slice(-15);

  const whiteCount300 = recent300.filter(isWhiteSpin).length;
  const whiteCount60 = recent60.filter(isWhiteSpin).length;
  const whiteCount30 = recent30.filter(isWhiteSpin).length;
  const whiteCount15 = recent15.filter(isWhiteSpin).length;

  const recent60Percent =
    recent60.length > 0 ? (whiteCount60 / recent60.length) * 100 : 0;

  const recent300Percent =
    recent300.length > 0 ? (whiteCount300 / recent300.length) * 100 : 0;

  const hasLiveWhiteCluster =
    whiteCount15 >= 2 || whiteCount30 >= 3 || whiteCount60 >= 5;

  const hasNoWhitePressure = whiteCount60 === 0 && greenState.absence >= 20;

  const hasGoodAbsence =
    greenState.absence >= Math.max(8, Math.round(greenState.averageGap * 0.85));

  const hasDangerAbsence =
    greenState.absence >= Math.max(22, Math.round(greenState.averageGap * 1.8));

  const hasPuller = greenState.hasRelevantPuller;
  const hasQuadrant = greenState.hasQuadrantPressure;
  const hasBrain =
    brainInfluence.score >= 60 && brainInfluence.confidence >= 60;

  let confluenceCount = 0;

  if (hasPuller) confluenceCount += 1;
  if (hasGoodAbsence) confluenceCount += 1;
  if (hasQuadrant) confluenceCount += 1;
  if (hasBrain) confluenceCount += 1;
  if (hasLiveWhiteCluster) confluenceCount += 1;

  const score = clampStrength(
    25 +
      (hasPuller ? 18 : 0) +
      (hasGoodAbsence ? 15 : 0) +
      (hasQuadrant ? 10 : 0) +
      (hasBrain ? 15 : 0) +
      (hasLiveWhiteCluster ? 12 : 0) +
      (brainInfluence.marketMode === "mercado frio" ? -18 : 0) +
      (hasDangerAbsence ? -8 : 0),
  );

  let temperature: MarketQuality["temperature"] = "neutro";
  let label = "Mercado neutro";
  let confluenceLevel: MarketQuality["confluenceLevel"] = "baixa";

  if (confluenceCount >= 5 && score >= 82) {
    temperature = "premium";
    label = "Mercado premium para branco";
    confluenceLevel = "premium";
  } else if (confluenceCount >= 3 && score >= 68) {
    temperature = "aquecido";
    label = "Mercado aquecido para branco";
    confluenceLevel = "alta";
  } else if (score >= 52) {
    temperature = "neutro";
    label = "Mercado em observacao";
    confluenceLevel = "media";
  } else {
    temperature = "frio";
    label = "Mercado frio para branco";
    confluenceLevel = "baixa";
  }

  if (hasDangerAbsence && !hasPuller && !hasLiveWhiteCluster) {
    temperature = "perigoso";
    label = "Mercado perigoso: ausencia alta sem puxador";
    confluenceLevel = "baixa";
  }

  const shouldBlockGreen =
    temperature === "frio" ||
    temperature === "perigoso" ||
    brainInfluence.shouldHold ||
    (!hasPuller && !hasLiveWhiteCluster && score < 75);

  const shouldOnlyObserve =
    !shouldBlockGreen &&
    (confluenceLevel === "media" || score < GREEN_SCORE_LIMIT);

  const reasons = [
    "qualidade " + String(score) + "/100",
    "confluencia " + confluenceLevel,
    "brancos 15/30/60: " +
      String(whiteCount15) +
      "/" +
      String(whiteCount30) +
      "/" +
      String(whiteCount60),
    "brancos 300: " +
      String(whiteCount300) +
      " (" +
      recent300Percent.toFixed(2) +
      "%)",
    "brancos 60: " + recent60Percent.toFixed(2) + "%",
    "ausencia " +
      String(greenState.absence) +
      " | media " +
      greenState.averageGap.toFixed(1),
    hasPuller ? "tem puxador pre-branco 2x+" : "sem puxador pre-branco 2x+",
    hasQuadrant ? "quadrante com pressao" : "quadrante neutro/fraco",
    hasBrain ? "cerebro apoia" : "cerebro ainda sem apoio forte",
    hasLiveWhiteCluster
      ? "brancos agrupados detectados"
      : "sem agrupamento recente de branco",
  ];

  if (shouldBlockGreen) {
    reasons.push("bloqueio: nao liberar verde sem confluencia suficiente");
  } else if (shouldOnlyObserve) {
    reasons.push("modo: observa forte, ainda sem verde premium");
  } else {
    reasons.push("modo: mercado liberado para validacao do motor");
  }

  return {
    label,
    score,
    temperature,
    shouldBlockGreen,
    shouldOnlyObserve,
    confluenceLevel,
    reasons,
    windows: {
      totalBase,
      recent300: recent300.length,
      recent60: recent60.length,
      recent30: recent30.length,
      recent15: recent15.length,
      whiteCount300,
      whiteCount60,
      whiteCount30,
      whiteCount15,
    },
  };
}

function computeBrainInfluence(
  contextSpins: SpinRow[],
  baseData: {
    baseScore: number;
    absence: number;
    averageGap: number;
    whitePercent: number;
    quadrant: string;
    relevantPullers: RelevantPuller[];
    hasRelevantPuller: boolean;
    hasAbsencePressure: boolean;
    hasQuadrantPressure: boolean;
  },
  auditRows: GreenAuditRow[],
): BrainInfluence {
  const context = contextSpins.slice(-BRAIN_CONTEXT_LIMIT);
  const liveContext = contextSpins.slice(-LIVE_BRAIN_WINDOW);

  const recent60 = liveContext.slice(-60);
  const recent30 = liveContext.slice(-30);
  const recent15 = liveContext.slice(-15);

  const recent60WhiteCount = recent60.filter(isWhiteSpin).length;
  const recent30WhiteCount = recent30.filter(isWhiteSpin).length;
  const recent15WhiteCount = recent15.filter(isWhiteSpin).length;

  const recent60WhitePercent =
    recent60.length > 0 ? (recent60WhiteCount / recent60.length) * 100 : 0;

  const operationalWhiteCount = context.filter(isWhiteSpin).length;
  const operationalWhitePercent =
    context.length > 0 ? (operationalWhiteCount / context.length) * 100 : 0;

  const whiteCluster =
    recent15WhiteCount >= 2 ||
    recent30WhiteCount >= 3 ||
    recent60WhiteCount >= 5;

  const recentReturn =
    baseData.absence >= Math.max(8, Math.round(baseData.averageGap * 0.9)) &&
    baseData.absence <= Math.round(baseData.averageGap * 1.7);

  const delayedMarket =
    baseData.absence >= Math.max(12, Math.round(baseData.averageGap * 1.25));

  let marketMode: MarketMode = "mercado normal";

  if (whiteCluster) {
    marketMode = "mercado de branco agrupado";
  } else if (delayedMarket) {
    marketMode = "mercado atrasado";
  } else if (recentReturn) {
    marketMode = "mercado de retorno";
  } else if (
    recent60WhitePercent >= operationalWhitePercent + 1.2 ||
    recent60WhitePercent >= baseData.whitePercent + 1.2
  ) {
    marketMode = "mercado aquecido";
  } else if (
    recent60.length >= 40 &&
    recent60WhiteCount === 0 &&
    baseData.absence < baseData.averageGap
  ) {
    marketMode = "mercado frio";
  }

  const recentAudit = auditRows.slice(-12);
  const confirmedAudit = recentAudit.filter((row) => row.confirmed);

  const auditWinRate =
    recentAudit.length > 0 ? confirmedAudit.length / recentAudit.length : 0.5;

  const confirmedHouses = confirmedAudit
    .map((row) => row.house)
    .filter((house): house is number => typeof house === "number");

  const averageConfirmedHouse =
    confirmedHouses.length > 0
      ? confirmedHouses.reduce((acc, house) => acc + house, 0) /
        confirmedHouses.length
      : 2;

  const learningScore =
    recentAudit.length >= 4
      ? clampStrength(35 + auditWinRate * 55 + (3 - averageConfirmedHouse) * 5)
      : 55;

  const pullerLearningBoost =
    baseData.hasRelevantPuller && learningScore >= 55 ? 12 : 0;

  const marketBoost =
    marketMode === "mercado de branco agrupado"
      ? 13
      : marketMode === "mercado atrasado"
        ? 12
        : marketMode === "mercado de retorno"
          ? 10
          : marketMode === "mercado aquecido"
            ? 8
            : marketMode === "mercado frio"
              ? -12
              : 0;

  const pressureBoost =
    baseData.hasAbsencePressure && baseData.hasQuadrantPressure
      ? 12
      : baseData.hasAbsencePressure || baseData.hasQuadrantPressure
        ? 7
        : 0;

  const historicalBaseBoost =
    context.length >= 1000 && operationalWhitePercent > 0
      ? clampStrength(
          (operationalWhitePercent / Math.max(baseData.whitePercent || 1, 1)) *
            10,
        )
      : 0;

  const contextScore = clampStrength(
    baseData.baseScore * 0.48 +
      learningScore * 0.22 +
      pullerLearningBoost +
      marketBoost +
      pressureBoost +
      Math.min(8, baseData.relevantPullers.length * 2) +
      Math.min(6, historicalBaseBoost),
  );

  const confidence = clampStrength(
    45 +
      Math.min(25, context.length / 120) +
      Math.min(10, liveContext.length / 30) +
      Math.min(15, recentAudit.length * 2) +
      (baseData.hasRelevantPuller ? 10 : 0) +
      (baseData.hasAbsencePressure ? 5 : 0),
  );

  const strongLiveMarket =
    marketMode === "mercado de branco agrupado" ||
    marketMode === "mercado aquecido" ||
    marketMode === "mercado de retorno" ||
    marketMode === "mercado atrasado";

  let mode: BrainMode = "normal";

  /**
   * REGRA ANTI-TRAVA DO CEREBRO
   *
   * Se o proprio cerebro detectou mercado vivo e o score esta acima de 60,
   * ele nao pode ficar preso em conservador apenas porque a auditoria recente caiu.
   */
  if (strongLiveMarket && confidence >= 70 && contextScore >= 60) {
    mode = "agressivo-controlado";
  } else if (
    confidence >= 62 &&
    marketMode !== "mercado frio" &&
    (baseData.hasRelevantPuller ||
      strongLiveMarket ||
      baseData.hasQuadrantPressure ||
      baseData.hasAbsencePressure) &&
    (learningScore >= 50 || contextScore >= 60)
  ) {
    mode = "agressivo-controlado";
  } else if (
    marketMode === "mercado frio" ||
    (!strongLiveMarket &&
      learningScore <= 35 &&
      !baseData.hasRelevantPuller &&
      !baseData.hasAbsencePressure &&
      !baseData.hasQuadrantPressure)
  ) {
    mode = "conservador";
  }

  const shouldHold =
    mode === "conservador" &&
    learningScore <= 35 &&
    !strongLiveMarket &&
    !baseData.hasRelevantPuller &&
    !baseData.hasAbsencePressure &&
    !baseData.hasQuadrantPressure;

  const shouldRelaxRules =
    !shouldHold &&
    confidence >= 70 &&
    contextScore >= 60 &&
    (mode === "agressivo-controlado" ||
      strongLiveMarket ||
      baseData.hasRelevantPuller ||
      baseData.hasAbsencePressure ||
      baseData.hasQuadrantPressure);

  const finalScore = clampStrength(
    baseData.baseScore * 0.58 + contextScore * 0.28 + learningScore * 0.14,
  );

  const reasons = [
    "modo " + mode,
    "mercado " + marketMode,
    "cerebro " + String(contextScore) + "/100",
    "confianca " + String(confidence) + "/100",
    "aprendizado " + String(learningScore) + "/100",
    "base operacional " + String(context.length) + " giros",
    "janela viva " + String(liveContext.length) + " giros",
    "brancos base operacional " +
      String(operationalWhiteCount) +
      " (" +
      operationalWhitePercent.toFixed(2) +
      "%)",
    "brancos 15/30/60 giros: " +
      String(recent15WhiteCount) +
      "/" +
      String(recent30WhiteCount) +
      "/" +
      String(recent60WhiteCount),
    "winrate auditoria " +
      (recentAudit.length > 0
        ? String(Math.round(auditWinRate * 100)) +
          "% em " +
          String(recentAudit.length)
        : "sem base suficiente"),
  ];

  if (strongLiveMarket) {
    reasons.push("mercado vivo detectado pelo cerebro");
  }

  if (mode === "agressivo-controlado") {
    reasons.push("anti-trava ativada: mercado vivo nao pode ficar conservador");
  }

  if (shouldRelaxRules) {
    reasons.push("cerebro autorizou flexibilizar regra fixa");
  }

  if (shouldHold) {
    reasons.push("cerebro segurou entrada por baixa confirmacao recente");
  }

  return {
    score: contextScore,
    confidence,
    finalScore,
    learningScore,
    mode,
    marketMode,
    shouldRelaxRules,
    shouldHold,
    reasons,
  };
}

function computeGreenScore(
  contextSpins: SpinRow[],
  auditRows: GreenAuditRow[] = [],
): GreenScoreState {
  if (contextSpins.length < 20) {
    const brainInfluence: BrainInfluence = {
      score: 0,
      confidence: 0,
      finalScore: 0,
      learningScore: 0,
      mode: "conservador",
      marketMode: "mercado frio",
      shouldRelaxRules: false,
      shouldHold: true,
      reasons: ["base pequena para o cerebro adaptar"],
    };

    return {
      score: 0,
      baseScore: 0,
      adaptiveScore: 0,
      reason: "Base pequena para auditar verde",
      absence: 0,
      averageGap: 14,
      whitePercent: 0,
      minute: null,
      quadrant: "—",
      relevantPullers: [],
      hasRelevantPuller: false,
      hasAbsencePressure: false,
      hasQuadrantPressure: false,
      shouldActivateGreen: false,
      brainInfluence,
    };
  }

  const totalSpins = contextSpins.length;
  const whiteCount = contextSpins.filter(isWhiteSpin).length;
  const whitePercent = totalSpins > 0 ? (whiteCount / totalSpins) * 100 : 0;

  const absence = computeAbsence(contextSpins);
  const averageGap = computeAverageGap(contextSpins);

  const absenceRatio = averageGap > 0 ? absence / averageGap : 0;
  const absenceScore = clampStrength(30 + absenceRatio * 35);

  const frequencyScore =
    whitePercent > 0
      ? clampStrength(35 + (whitePercent / (100 / 15)) * 30)
      : 35;

  const recentWindow = contextSpins.slice(-LIVE_PULLERS_WINDOW);
  const pullerCounts = computePreWhitePullers(recentWindow);

  const relevantPullers = Object.entries(pullerCounts)
    .map(([number, count]) => ({
      number: Number(number),
      count,
    }))
    .filter((item) => item.count >= 2)
    .sort((a, b) => b.count - a.count);

  const pullerScore =
    relevantPullers.length > 0
      ? clampStrength(45 + relevantPullers.length * 15)
      : 20;

  const lastSpin = contextSpins[contextSpins.length - 1];
  const minute = getMinuteFromDate(lastSpin?.createdAt);
  const quadrant = getQuadrantFromMinute(minute);

  const hasRelevantPuller = relevantPullers.length > 0;
  const hasAbsencePressure = absenceRatio >= 0.9 || absence >= 8;
  const hasQuadrantPressure = quadrant === "Q2" || quadrant === "Q3";

  const quadrantScore =
    quadrant === "Q2" || quadrant === "Q3"
      ? 66
      : quadrant === "Q1" || quadrant === "Q4"
        ? 56
        : 45;

  const baseScore = clampStrength(
    absenceScore * 0.4 +
      frequencyScore * 0.22 +
      pullerScore * 0.25 +
      quadrantScore * 0.13,
  );

  const brainInfluence = computeBrainInfluence(
    contextSpins,
    {
      baseScore,
      absence,
      averageGap,
      whitePercent,
      quadrant,
      relevantPullers,
      hasRelevantPuller,
      hasAbsencePressure,
      hasQuadrantPressure,
    },
    auditRows,
  );

  const adaptiveScore = brainInfluence.finalScore;

  const strictGreen =
    baseScore >= GREEN_SCORE_LIMIT &&
    hasRelevantPuller &&
    (hasAbsencePressure || hasQuadrantPressure);

  const adaptiveGreen =
    adaptiveScore >= 74 &&
    hasRelevantPuller &&
    !brainInfluence.shouldHold &&
    (hasAbsencePressure ||
      hasQuadrantPressure ||
      brainInfluence.shouldRelaxRules);

  const premiumGreen =
    adaptiveScore >= 86 &&
    brainInfluence.confidence >= 70 &&
    !brainInfluence.shouldHold &&
    (hasRelevantPuller || hasAbsencePressure) &&
    (hasQuadrantPressure || brainInfluence.marketMode !== "mercado frio");

  const shouldActivateGreen = strictGreen || adaptiveGreen || premiumGreen;

  const reasonParts = [
    "score base " + String(baseScore),
    "score adaptativo " + String(adaptiveScore),
    "cerebro " + String(brainInfluence.score),
    "modo " + brainInfluence.mode,
    "mercado " + brainInfluence.marketMode,
    "ausencia " + String(absence),
    "media " + averageGap.toFixed(1),
    "freq. branco " + whitePercent.toFixed(2) + "%",
    "quadrante " + quadrant,
  ];

  if (relevantPullers.length > 0) {
    reasonParts.push(
      "puxadores " +
        relevantPullers
          .slice(0, 4)
          .map((item) => String(item.number) + "(" + String(item.count) + "x)")
          .join(", "),
    );
  } else {
    reasonParts.push("sem puxador 2x");
  }

  const normalizeAuditText = (value: unknown): string =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();

  const recentClosedAuditRows = auditRows
    .map((row: any) => {
      const auditText = normalizeAuditText(
        [
          row.status,
          row.result,
          row.validation,
          row.reason,
          row.message,
          row.description,
          row.auditStatus,
          row.greenStatus,
        ]
          .filter(Boolean)
          .join(" "),
      );

      const isRed =
        auditText.includes("RED") ||
        auditText.includes("NAO CONFIRMOU") ||
        auditText.includes("NAO VALIDOU") ||
        auditText.includes("LOSS") ||
        auditText.includes("PERDEU") ||
        auditText.includes("FALHOU") ||
        auditText.includes("ERROU");

      const isGreen =
        !isRed &&
        (auditText.includes("GREEN") ||
          auditText.includes("CONFIRMOU") ||
          auditText.includes("WIN") ||
          auditText.includes("ACERTOU") ||
          auditText.includes("GANHOU"));

      if (isRed) return "RED";
      if (isGreen) return "GREEN";

      return null;
    })
    .filter(Boolean)
    .slice(-12);

  const recentAuditTotal = recentClosedAuditRows.length;
  const recentAuditWins = recentClosedAuditRows.filter(
    (result) => result === "GREEN",
  ).length;
  const recentAuditReds = recentClosedAuditRows.filter(
    (result) => result === "RED",
  ).length;

  const recentAuditWinRate =
    recentAuditTotal > 0
      ? Math.round((recentAuditWins / recentAuditTotal) * 100)
      : 100;

  const auditCold = recentAuditTotal >= 6 && recentAuditWinRate < 45;

  const auditCritical = recentAuditTotal >= 8 && recentAuditWinRate < 35;

  const hasPremiumOverride =
    strictGreen ||
    premiumGreen ||
    (hasRelevantPuller && hasAbsencePressure && hasQuadrantPressure);

  let finalAdaptiveScore = adaptiveScore;
  let finalShouldActivateGreen = shouldActivateGreen;

  if (auditCritical) {
    finalAdaptiveScore = Math.max(0, finalAdaptiveScore - 18);
  } else if (auditCold) {
    finalAdaptiveScore = Math.max(0, finalAdaptiveScore - 10);
  }

  if (auditCritical && !hasPremiumOverride) {
    finalShouldActivateGreen = false;
    reasonParts.push(
      "verde bloqueado pela auditoria recente: " +
        String(recentAuditWinRate) +
        "% em " +
        String(recentAuditTotal) +
        " sinais",
    );
  } else if (auditCold && adaptiveGreen && !hasRelevantPuller) {
    finalShouldActivateGreen = false;
    reasonParts.push(
      "verde adaptativo segurado pela auditoria recente: " +
        String(recentAuditWinRate) +
        "% em " +
        String(recentAuditTotal) +
        " sinais",
    );
  } else if (strictGreen) {
    reasonParts.push("verde real autorizado por regra base");
  } else if (premiumGreen) {
    reasonParts.push("verde premium autorizado pelo cerebro");
  } else if (adaptiveGreen) {
    reasonParts.push("verde real autorizado pelo cerebro adaptativo");
  } else {
    reasonParts.push("verde bloqueado pelo cerebro/sem confluencia suficiente");
  }

  if (recentAuditTotal > 0) {
    reasonParts.push(
      "auditoria recente " +
        String(recentAuditWinRate) +
        "% (" +
        String(recentAuditWins) +
        "G/" +
        String(recentAuditReds) +
        "R em " +
        String(recentAuditTotal) +
        ")",
    );
  }

  return {
    score: finalAdaptiveScore,
    baseScore,
    adaptiveScore: finalAdaptiveScore,
    reason: [...reasonParts, ...brainInfluence.reasons].join(" • "),
    absence,
    averageGap,
    whitePercent,
    minute,
    quadrant,
    relevantPullers,
    hasRelevantPuller,
    hasAbsencePressure,
    hasQuadrantPressure,
    shouldActivateGreen: finalShouldActivateGreen,
    brainInfluence,
  };
}

async function buildGreenAuditState(
  historySnapshot?: HistorySnapshot,
): Promise<{
  greenAudit: GreenAuditRow[];
  activeGreenSignal: ActiveGreenSignal;
  brainInfluence: BrainInfluence;
  greenScoreState: GreenScoreState;
  marketQuality: MarketQuality;
  brainEvolution: ReturnType<typeof buildBrainEvolution>;
  historyDiagnostic: HistoryDiagnostic;
}> {
  const snapshot =
    historySnapshot ?? (await getHistorySnapshot(GREEN_AUDIT_BASE_LIMIT));

  const chronological = snapshot.rowsChronological;

  const brainEvolution = buildBrainEvolution(chronological);

  const auditRows: GreenAuditRow[] = [];

  let activeGreenSignal: ActiveGreenSignal = {
    active: false,
    id: null,
    startedAt: null,
    score: 0,
    currentHouse: 0,
    housesLeft: GREEN_VALIDATION_HOUSES,
    status: "sem verde ativo no momento",
    minute: null,
    quadrant: "—",
    reason: "sem verde ativo",
  };

  let latestBrainInfluence: BrainInfluence = {
    score: 0,
    confidence: 0,
    finalScore: 0,
    learningScore: 0,
    mode: "conservador",
    marketMode: "mercado frio",
    shouldRelaxRules: false,
    shouldHold: true,
    reasons: ["aguardando base do cerebro"],
  };

  let latestGreenScoreState: GreenScoreState = {
    score: 0,
    baseScore: 0,
    adaptiveScore: 0,
    reason: "aguardando base do cerebro",
    absence: 0,
    averageGap: 14,
    whitePercent: 0,
    minute: null,
    quadrant: "—",
    relevantPullers: [],
    hasRelevantPuller: false,
    hasAbsencePressure: false,
    hasQuadrantPressure: false,
    shouldActivateGreen: false,
    brainInfluence: latestBrainInfluence,
  };

  let lastGreenIndex = -999;

  for (let index = 0; index < chronological.length; index += 1) {
    const spin = chronological[index];
    const context = chronological.slice(0, index + 1);

    const greenState = computeGreenScore(context, auditRows);
    const { score, reason, minute, quadrant, brainInfluence } = greenState;

    latestGreenScoreState = greenState;
    latestBrainInfluence = brainInfluence;

    if (!greenState.shouldActivateGreen) continue;

    if (index - lastGreenIndex <= GREEN_VALIDATION_HOUSES) continue;

    const validationWindow = chronological.slice(
      index + 1,
      index + 1 + GREEN_VALIDATION_HOUSES,
    );

    const whiteIndex = validationWindow.findIndex(isWhiteSpin);
    const confirmed = whiteIndex >= 0;
    const whiteSpin = confirmed ? validationWindow[whiteIndex] : null;

    /**
     * Auditoria V6:
     * whiteIndex 0 = confirmou na casa 0 = GREEN seco
     * whiteIndex 1/2/3 = confirmou em G1 operacional
     */
    const house = confirmed ? whiteIndex : null;

    const housesAlreadyPassed = validationWindow.length;
    const housesLeft = Math.max(
      0,
      GREEN_VALIDATION_HOUSES - housesAlreadyPassed,
    );

    const auditResultType = confirmed
      ? house === 0
        ? "GREEN"
        : "GREEN_G1"
      : housesLeft <= 0
        ? "RED"
        : "PENDING";

    const auditResultLabel =
      auditResultType === "GREEN"
        ? "GREEN seco"
        : auditResultType === "GREEN_G1"
          ? "GREEN G1"
          : auditResultType === "RED"
            ? "RED"
            : "PENDENTE";

    const auditFinalMessage = confirmed
      ? "confirmou na casa " + String(house)
      : housesLeft <= 0
        ? "nao confirmou ate +" + String(GREEN_VALIDATION_HOUSES)
        : "aguardando validacao ate +" + String(GREEN_VALIDATION_HOUSES);

    const stillActive =
      !confirmed && housesAlreadyPassed < GREEN_VALIDATION_HOUSES;

    if (stillActive) {
      activeGreenSignal = {
        active: true,
        id: "active-green-" + String(spin.id),
        startedAt: spin.createdAt,
        score,
        currentHouse: housesAlreadyPassed,
        housesLeft,
        status:
          housesAlreadyPassed === 0
            ? "verde ativo - aguardando casa 0 • " + brainInfluence.mode
            : "verde ativo - casa " +
              String(housesAlreadyPassed) +
              " de +" +
              String(GREEN_VALIDATION_HOUSES) +
              " • " +
              brainInfluence.mode,
        minute,
        quadrant,
        reason:
          reason +
          " • status auditoria: " +
          auditResultLabel +
          " • " +
          auditFinalMessage,
      };
    }

    if (!stillActive) {
      auditRows.push({
        id: "green-" + String(spin.id),
        createdAt: spin.createdAt,
        confirmed,
        score,
        house,
        minute,
        quadrant,
        number: Number.isFinite(Number(spin.number))
          ? Number(spin.number)
          : null,
        color: spin.color ?? null,
        whiteAt: whiteSpin?.createdAt ?? null,
        whiteNumber:
          whiteSpin && Number.isFinite(Number(whiteSpin.number))
            ? Number(whiteSpin.number)
            : null,
        reason: confirmed
          ? reason + " • confirmou na casa " + String(house)
          : reason + " • nao confirmou ate +" + String(GREEN_VALIDATION_HOUSES),
      });
    }

    lastGreenIndex = index;
  }

  if (chronological.length > 0) {
    latestGreenScoreState = computeGreenScore(chronological, auditRows);
    latestBrainInfluence = latestGreenScoreState.brainInfluence;
  }

  const greenAudit = auditRows
    .reverse()
    .slice(0, GREEN_AUDIT_OUTPUT_LIMIT)
    .map((row, index) => ({
      ...row,
      id: row.id + "-" + String(index),
    }));

  const marketQuality = computeMarketQuality(
    chronological,
    latestGreenScoreState,
    latestBrainInfluence,
  );

  return {
    greenAudit,
    activeGreenSignal,
    brainInfluence: latestBrainInfluence,
    greenScoreState: latestGreenScoreState,
    marketQuality,
    brainEvolution,
    historyDiagnostic: snapshot.diagnostic,
  };
}

router.get("/brain", async (_req, res): Promise<void> => {
  const historySnapshot = await getHistorySnapshot(GREEN_AUDIT_BASE_LIMIT);
  const greenAuditState = await buildGreenAuditState(historySnapshot);

  res.setHeader("Cache-Control", "no-store");

  res.json({
    ok: true,
    generatedAt: new Date(),
    limits: {
      historicalBase: GREEN_AUDIT_BASE_LIMIT,
      operationalBrain: BRAIN_CONTEXT_LIMIT,
      liveBrain: LIVE_BRAIN_WINDOW,
      pullersWindow: LIVE_PULLERS_WINDOW,
      auditOutput: GREEN_AUDIT_OUTPUT_LIMIT,
      maxHistoryResponse: HISTORY_RESPONSE_LIMIT,
    },
    historyDiagnostic: greenAuditState.historyDiagnostic,
    marketQuality: greenAuditState.marketQuality,
    greenScoreState: greenAuditState.greenScoreState,
    brainInfluence: greenAuditState.brainInfluence,

    brainEvolution: greenAuditState.brainEvolution,
    brainWeights: greenAuditState.brainEvolution.aiWeights,

    activeGreenSignal: greenAuditState.activeGreenSignal,
    greenAudit: greenAuditState.greenAudit,
  });
});

router.get("/history-diagnostic", async (_req, res): Promise<void> => {
  const historySnapshot = await getHistorySnapshot(HISTORY_RESPONSE_LIMIT);

  res.setHeader("Cache-Control", "no-store");

  res.json({
    ok: true,
    generatedAt: new Date(),
    diagnostic: historySnapshot.diagnostic,
    limits: {
      defaultSpinsLimit: DEFAULT_SPINS_LIMIT,
      maxHistoryResponse: HISTORY_RESPONSE_LIMIT,
      brainContextLimit: BRAIN_CONTEXT_LIMIT,
      liveBrainWindow: LIVE_BRAIN_WINDOW,
      greenAuditBaseLimit: GREEN_AUDIT_BASE_LIMIT,
    },
    sample: {
      firstReturnedAt: historySnapshot.diagnostic.firstReturnedAt,
      lastReturnedAt: historySnapshot.diagnostic.lastReturnedAt,
      oldestSavedAt: historySnapshot.diagnostic.oldestSavedAt,
      newestSavedAt: historySnapshot.diagnostic.newestSavedAt,
    },
  });
});

router.get("/status", async (_req, res): Promise<void> => {
  const historySnapshot = await getHistorySnapshot(HISTORY_RESPONSE_LIMIT);

  const [status, b35, greenAuditState] = await Promise.all([
    getStatus(),
    computeB35(),
    buildGreenAuditState(historySnapshot),
  ]);

  const parsedStatus = GetVipStatusResponse.parse({ ...status, ...b35 });

  const baseStatisticalStrength = toNumber(
    (parsedStatus as any).percentageEngine?.statisticalStrength,
    0,
  );

  const marketQuality = greenAuditState.marketQuality;
  const brainInfluence = greenAuditState.brainInfluence;
  const greenScoreState = greenAuditState.greenScoreState;
  const historyDiagnostic = greenAuditState.historyDiagnostic;

  const marketQualityBoost =
    marketQuality.temperature === "premium"
      ? 12
      : marketQuality.temperature === "aquecido"
        ? 8
        : marketQuality.temperature === "neutro"
          ? 2
          : marketQuality.temperature === "perigoso"
            ? -12
            : -8;

  const blockedPenalty =
    marketQuality.shouldBlockGreen || brainInfluence.shouldHold ? -12 : 0;

  const statisticalStrength = clampStrength(
    baseStatisticalStrength * 0.48 +
      brainInfluence.finalScore * 0.32 +
      marketQuality.score * 0.2 +
      marketQualityBoost +
      blockedPenalty,
  );

  const percentageEngine = {
    ...(parsedStatus as any).percentageEngine,
    brainInfluence,
    statisticalStrength,
    marketQuality,
    historyDiagnostic,
    greenScoreState,
  };

  res.setHeader("Cache-Control", "no-store");

  res.json({
    ...parsedStatus,
    percentageEngine,
    brainInfluence,
    marketQuality,
    historyDiagnostic,
    greenScoreState,
    greenAudit: greenAuditState.greenAudit,
    activeGreenSignal: greenAuditState.activeGreenSignal,
    backendVersion: "B35AL VIP v5.4",
    backendLimits: {
      maxHistoryResponse: HISTORY_RESPONSE_LIMIT,
      brainContextLimit: BRAIN_CONTEXT_LIMIT,
      greenAuditBaseLimit: GREEN_AUDIT_BASE_LIMIT,
      liveBrainWindow: LIVE_BRAIN_WINDOW,
      pullersWindow: LIVE_PULLERS_WINDOW,
    },
  });
});

router.get("/white-hourly-archive", async (_req, res) => {
  try {
    const days = await readWhiteHourlyArchive();

    res.json({
      ok: true,
      days,
      totalDays: days.length,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[B35AL VIP] Erro ao ler white-hourly-archive:", error);

    res.status(500).json({
      ok: false,
      days: [],
      error: "Erro ao ler base abreviada do branco.",
    });
  }
});

router.post("/white-hourly-archive/sync", async (req, res) => {
  try {
    const days = Array.isArray(req.body?.days) ? req.body.days : [];

    const savedDays = await syncWhiteHourlyArchiveFromDays(days);

    res.json({
      ok: true,
      days: savedDays,
      totalDays: savedDays.length,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "[B35AL VIP] Erro ao sincronizar white-hourly-archive:",
      error,
    );

    res.status(500).json({
      ok: false,
      error: "Erro ao salvar base abreviada do branco.",
    });
  }
});

router.post("/connect", async (req, res): Promise<void> => {
  connect();

  req.log.info("vip: connect requested");

  const status = await getStatus();

  res.json(ConnectVipStreamResponse.parse(status));
});

router.post("/connect", async (req, res): Promise<void> => {
  connect();

  req.log.info("vip: connect requested");

  const status = await getStatus();

  res.json(ConnectVipStreamResponse.parse(status));
});

router.post("/disconnect", async (req, res): Promise<void> => {
  disconnect();

  req.log.info("vip: disconnect requested");

  const status = await getStatus();

  res.json(DisconnectVipStreamResponse.parse(status));
});

router.get("/debug-stream", async (_req, res): Promise<void> => {
  const result = await debugStream();

  res.json(GetVipDebugStreamResponse.parse(result));
});

router.post("/deep-history/clear-xls", async (_req, res): Promise<void> => {
  try {
    const deletedRows = await db
      .delete(spinsTable)
      .where(eq(spinsTable.source, "B35AL Deep XLS Import"))
      .returning({ id: spinsTable.id });

    res.setHeader("Cache-Control", "no-store");

    res.json({
      ok: true,
      deleted: deletedRows.length,
      source: "B35AL Deep XLS Import",
      message:
        "Registros importados por XLS foram removidos. Os giros ao vivo foram preservados.",
    });
  } catch (error) {
    console.error("[B35AL VIP] Erro ao limpar histórico XLS:", error);

    res.status(500).json({
      ok: false,
      deleted: 0,
      error: "Erro ao limpar registros importados por XLS.",
    });
  }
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
    .orderBy(
      sql`${spinsTable.receivedAt} desc nulls last`,
      desc(spinsTable.createdAt),
      desc(spinsTable.id),
    );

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

  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const requestedLimit = query.data.limit ?? DEFAULT_SPINS_LIMIT;
  const limit = normalizeLimit(requestedLimit, DEEP_HISTORY_RESPONSE_LIMIT);

  const spins = await db
    .select()
    .from(spinsTable)
    .orderBy(
      sql`${spinsTable.receivedAt} desc nulls last`,
      desc(spinsTable.createdAt),
      desc(spinsTable.id),
    )
    .limit(limit);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-B35-Requested-Limit", String(requestedLimit));
  res.setHeader("X-B35-Applied-Limit", String(limit));
  res.setHeader("X-B35-Returned", String(spins.length));
  res.setHeader("X-B35-Max-Limit", String(DEEP_HISTORY_RESPONSE_LIMIT));

  res.json(ListVipSpinsResponse.parse(spins));
});

router.get("/whites", async (req, res): Promise<void> => {
  const query = ListVipWhitesQueryParams.safeParse(req.query);

  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const requestedLimit = query.data.limit ?? DEFAULT_SPINS_LIMIT;
  const limit = normalizeLimit(requestedLimit);

  const spins = await db
    .select()
    .from(spinsTable)
    .where(eq(spinsTable.color, "white"))
    .orderBy(
      sql`${spinsTable.receivedAt} desc nulls last`,
      desc(spinsTable.createdAt),
      desc(spinsTable.id),
    )
    .limit(limit);

  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-B35-Requested-Limit", String(requestedLimit));
  res.setHeader("X-B35-Applied-Limit", String(limit));
  res.setHeader("X-B35-Returned", String(spins.length));
  res.setHeader("X-B35-Max-Limit", String(HISTORY_RESPONSE_LIMIT));

  res.json(ListVipWhitesResponse.parse(spins));
});

router.get("/stats", async (_req, res): Promise<void> => {
  const stats = await computeStats();

  res.setHeader("Cache-Control", "no-store");

  res.json(GetVipStatsResponse.parse(stats));
});

export default router;
