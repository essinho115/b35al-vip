import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { db, spinsTable } from "@workspace/db";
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

router.get("/status", async (_req, res): Promise<void> => {
  const [status, b35] = await Promise.all([getStatus(), computeB35()]);
  res.json(GetVipStatusResponse.parse({ ...status, ...b35 }));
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
