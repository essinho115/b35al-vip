import { and, eq, sql } from "drizzle-orm";
import { db, spinsTable, type InsertSpin, type Spin } from "@workspace/db";
import { logger } from "./logger";

export const VIP_SOURCE_URL = "https://doublefamble.sortehub.online/api/stream";

export function colorForNumber(n: number): "white" | "red" | "black" {
  if (n === 0) return "white";
  if (n >= 1 && n <= 7) return "red";
  return "black";
}

export interface RawRecord {
  gameId?: string | null;
  signalId?: string | null;
  number: number;
  parity?: string | null;
  range?: string | null;
  source?: string | null;
  createdAt?: string | null;
  date?: string | null;
  _received_at?: string | null;
  receivedAt?: string | null;
}

interface CollectorState {
  connected: boolean;
  connecting: boolean;
  source: string | null;
  lastEventAt: Date | null;
  connectedAt: Date | null;
  reconnectAttempts: number;
  error: string | null;
}

const state: CollectorState = {
  connected: false,
  connecting: false,
  source: null,
  lastEventAt: null,
  connectedAt: null,
  reconnectAttempts: 0,
  error: null,
};

let abortController: AbortController | null = null;
let manualStop = false;
let reconnectTimer: NodeJS.Timeout | null = null;

function toDate(value: unknown): Date | null {
  if (value == null) return null;
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeRecord(raw: RawRecord): InsertSpin | null {
  const num =
    typeof raw.number === "number" ? raw.number : Number(raw.number);
  if (!Number.isFinite(num)) return null;
  const createdAt =
    toDate(raw.createdAt) ?? toDate(raw.date) ?? toDate(raw.receivedAt) ??
    toDate(raw._received_at) ?? new Date();
  const receivedAt =
    toDate(raw._received_at) ?? toDate(raw.receivedAt) ?? null;
  return {
    gameId: raw.gameId != null ? String(raw.gameId) : null,
    signalId: raw.signalId != null ? String(raw.signalId) : null,
    number: num,
    color: colorForNumber(num),
    parity: raw.parity != null ? String(raw.parity) : null,
    range: raw.range != null ? String(raw.range) : null,
    source: raw.source != null ? String(raw.source) : null,
    createdAt,
    receivedAt,
  };
}

async function fallbackExists(rec: InsertSpin): Promise<boolean> {
  const [row] = await db
    .select({ id: spinsTable.id })
    .from(spinsTable)
    .where(
      and(
        eq(spinsTable.number, rec.number),
        eq(spinsTable.createdAt, rec.createdAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function persistRecords(
  raws: RawRecord[],
): Promise<{ imported: number; skipped: number }> {
  let imported = 0;
  let skipped = 0;
  for (const raw of raws) {
    const rec = normalizeRecord(raw);
    if (!rec) {
      skipped += 1;
      continue;
    }
    try {
      if (rec.gameId || rec.signalId) {
        // Race-safe dedup: unique indexes on gameId/signalId reject duplicates.
        const inserted = await db
          .insert(spinsTable)
          .values(rec)
          .onConflictDoNothing()
          .returning({ id: spinsTable.id });
        if (inserted.length > 0) imported += 1;
        else skipped += 1;
      } else {
        // No stable key: fall back to a number+timestamp read check.
        if (await fallbackExists(rec)) {
          skipped += 1;
          continue;
        }
        await db.insert(spinsTable).values(rec);
        imported += 1;
      }
    } catch (err) {
      logger.error({ err }, "vip: failed to persist record");
      skipped += 1;
    }
  }
  return { imported, skipped };
}

function extractRecords(payload: unknown): RawRecord[] {
  if (payload == null) return [];
  if (Array.isArray(payload)) return payload as RawRecord[];
  if (typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.recent)) return obj.recent as RawRecord[];
    if (Array.isArray(obj.records)) return obj.records as RawRecord[];
    if (Array.isArray(obj.data)) return obj.data as RawRecord[];
    if (typeof obj.number !== "undefined") return [obj as unknown as RawRecord];
  }
  return [];
}

async function handleEvent(eventName: string, dataStr: string): Promise<void> {
  let payload: unknown;
  try {
    payload = JSON.parse(dataStr);
  } catch {
    return;
  }
  const records = extractRecords(payload);
  if (records.length === 0) return;
  const { imported } = await persistRecords(records);
  state.lastEventAt = new Date();
  if (imported > 0) {
    logger.info(
      { eventName, imported, total: records.length },
      "vip: ingested records",
    );
  }
}

async function readStream(): Promise<void> {
  abortController = new AbortController();
  const res = await fetch(VIP_SOURCE_URL, {
    headers: { Accept: "text/event-stream" },
    signal: abortController.signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`Source responded with HTTP ${res.status}`);
  }
  state.connected = true;
  state.connecting = false;
  state.connectedAt = new Date();
  state.reconnectAttempts = 0;
  state.error = null;
  state.source = "Banana Double VIP V1";

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      let eventName = "message";
      const dataLines: string[] = [];
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length > 0) {
        await handleEvent(eventName, dataLines.join("\n"));
      }
    }
  }
}

function scheduleReconnect(): void {
  if (manualStop) return;
  state.reconnectAttempts += 1;
  const delay = Math.min(30000, 1000 * 2 ** (state.reconnectAttempts - 1));
  logger.info(
    { attempt: state.reconnectAttempts, delay },
    "vip: scheduling reconnect",
  );
  reconnectTimer = setTimeout(() => {
    void runLoop();
  }, delay);
}

async function runLoop(): Promise<void> {
  if (manualStop) return;
  try {
    await readStream();
  } catch (err) {
    if (manualStop) return;
    const message = err instanceof Error ? err.message : String(err);
    state.error = message;
    logger.warn({ err: message }, "vip: stream error");
  } finally {
    state.connected = false;
    state.connecting = false;
    if (!manualStop) {
      scheduleReconnect();
    }
  }
}

export function connect(): void {
  if (state.connected || state.connecting) return;
  manualStop = false;
  state.connecting = true;
  state.error = null;
  void runLoop();
}

export function disconnect(): void {
  manualStop = true;
  state.connecting = false;
  state.connected = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
}

export async function getStatus(): Promise<{
  connected: boolean;
  connecting: boolean;
  source: string | null;
  totalSpins: number;
  whiteCount: number;
  lastSpin: Spin | null;
  lastEventAt: Date | null;
  connectedAt: Date | null;
  reconnectAttempts: number;
  error: string | null;
}> {
  const [{ count } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(spinsTable);
  const [{ count: whiteCount } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(spinsTable)
    .where(eq(spinsTable.color, "white"));
  const [lastSpin] = await db
    .select()
    .from(spinsTable)
    .orderBy(sql`${spinsTable.createdAt} desc`, sql`${spinsTable.id} desc`)
    .limit(1);
  return {
    connected: state.connected,
    connecting: state.connecting,
    source: state.source,
    totalSpins: count,
    whiteCount,
    lastSpin: lastSpin ?? null,
    lastEventAt: state.lastEventAt,
    connectedAt: state.connectedAt,
    reconnectAttempts: state.reconnectAttempts,
    error: state.error,
  };
}

export interface StreamDebug {
  sourceUrl: string;
  httpStatus: number | null;
  ok: boolean;
  contentType: string | null;
  preview: string | null;
  firstEventName: string | null;
  firstSseEvent: string | null;
  firstRecordSample: string | null;
  looksLikeJson: boolean;
  looksLikeEventStream: boolean;
  looksLikeHtml: boolean;
  error: string | null;
}

export async function debugStream(): Promise<StreamDebug> {
  const result: StreamDebug = {
    sourceUrl: VIP_SOURCE_URL,
    httpStatus: null,
    ok: false,
    contentType: null,
    preview: null,
    firstEventName: null,
    firstSseEvent: null,
    firstRecordSample: null,
    looksLikeJson: false,
    looksLikeEventStream: false,
    looksLikeHtml: false,
    error: null,
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(VIP_SOURCE_URL, {
      headers: { Accept: "text/event-stream" },
      signal: controller.signal,
    });
    result.httpStatus = res.status;
    result.ok = res.ok;
    result.contentType = res.headers.get("content-type");
    if (!res.body) {
      result.error = "No response body";
      return result;
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const start = Date.now();
    while (Date.now() - start < 8000) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      if (buffer.includes("\n\n") && buffer.length > 40) break;
      if (buffer.length > 8000) break;
    }
    controller.abort();
    result.preview = buffer.slice(0, 1200);
    result.looksLikeEventStream =
      (result.contentType ?? "").includes("text/event-stream") ||
      /(^|\n)data:/.test(buffer);
    result.looksLikeHtml = /<html|<!doctype html/i.test(buffer);

    const firstFrame = buffer.split("\n\n")[0] ?? "";
    const dataLines: string[] = [];
    for (const line of firstFrame.split("\n")) {
      if (line.startsWith("event:")) {
        result.firstEventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0) {
      const dataStr = dataLines.join("\n");
      result.firstSseEvent = dataStr.slice(0, 800);
      try {
        const parsed = JSON.parse(dataStr);
        result.looksLikeJson = true;
        const records = extractRecords(parsed);
        if (records.length > 0) {
          result.firstRecordSample = JSON.stringify(records[0]).slice(0, 800);
        }
      } catch {
        result.looksLikeJson = false;
      }
    } else {
      try {
        JSON.parse(buffer.trim());
        result.looksLikeJson = true;
      } catch {
        result.looksLikeJson = false;
      }
    }
    return result;
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    return result;
  } finally {
    clearTimeout(timeout);
  }
}
