import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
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

const router: IRouter = Router();

const TZ = "America/Sao_Paulo";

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

router.get("/status", async (_req, res): Promise<void> => {
  const [status, b35, stats] = await Promise.all([
    getStatus(),
    computeB35(),
    computeStats(),
  ]);

  const statusAny = status as any;
  const white3House = computeWhite3House({
    status: statusAny,
    b35,
    stats,
  });

  res.json({
    ...statusAny,
    ...b35,

    white3House,
    white3HouseStrength: white3House.strength,

    percentageEngine: {
      ...(statusAny.percentageEngine ?? {}),
      white3House,
      white3HouseStrength: white3House.strength,
    },
  });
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

  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const limit = query.data.limit ?? 60;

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

router.get("/stats", async (_req, res): Promise<void> => {
  const stats = await computeStats();
  res.json(GetVipStatsResponse.parse(stats));
});

export default router;
