import { Router, type IRouter } from "express";
const DOUBLEFAMBLE_STREAM_URL =
  "https://doublefamble.sortehub.online/api/stream";
const router: IRouter = Router();

const GAMELOGIC_URL = "https://gamelogic.double-vip.prod.o-br1.banana.games";

const REALTIME_URL =
  "https://realtime.double-vip.prod.o-br1.banana.games/socket.io/";
const CONNECT_TIMEOUT_MS = 8000;
const STREAM_READ_TIMEOUT_MS = 20000;
const PREVIEW_LENGTH = 1000;
const MAX_READ_BYTES = 256 * 1024;

function looksLikeJson(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (!(trimmed.startsWith("{") || trimmed.startsWith("["))) return false;
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

function looksLikeEventStream(contentType: string, text: string): boolean {
  if (contentType.includes("text/event-stream")) return true;
  return /^data:\s?/m.test(text) && /\n\n/.test(text);
}

function looksLikeHtml(contentType: string, text: string): boolean {
  if (contentType.includes("text/html")) return true;
  return /^\s*<(!doctype|html)/i.test(text);
}

function extractJsonFrom(text: string, startIndex: number): string | null {
  const open = text[startIndex];
  const close = open === "{" ? "}" : open === "[" ? "]" : null;
  if (!close) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(startIndex, i + 1);
    }
  }
  return null;
}

function parseFirstEventName(buffer: string): string | null {
  const match = buffer.match(/^event:\s?(.+)$/m);
  return match ? match[1].trim() : null;
}

function parseFirstSseEvent(buffer: string): string | null {
  const separatorIndex = buffer.search(/\r?\n\r?\n/);
  if (separatorIndex === -1) return null;
  const block = buffer.slice(0, separatorIndex);
  const dataLines = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice("data:".length).trimStart());
  if (dataLines.length === 0) return null;
  return dataLines.join("\n");
}

function extractFirstRecord(buffer: string): string | null {
  const recentIndex = buffer.indexOf('"recent"');
  const searchFrom = recentIndex === -1 ? buffer.indexOf("data:") : recentIndex;
  if (searchFrom === -1) return null;
  const arrayStart = buffer.indexOf("[", searchFrom);
  if (arrayStart === -1) return null;
  const objStart = buffer.indexOf("{", arrayStart);
  if (objStart === -1) return null;
  return extractJsonFrom(buffer, objStart);
}

router.get("/test-doublefamble", async (req, res) => {
  const connectController = new AbortController();
  const connectTimeout = setTimeout(
    () => connectController.abort(),
    CONNECT_TIMEOUT_MS,
  );

  let response: Response;
  try {
    response = await fetch(DOUBLEFAMBLE_STREAM_URL, {
      method: "GET",
      headers: {
        accept: "application/json,text/event-stream,text/plain,*/*",
      },
      signal: connectController.signal,
    });
  } catch (err) {
    clearTimeout(connectTimeout);
    const isAbort = err instanceof Error && err.name === "AbortError";
    const message = err instanceof Error ? err.message : String(err);
    req.log.error({ err }, "b35-white doublefamble connect failed");
    res.status(502).json({
      sourceUrl: DOUBLEFAMBLE_STREAM_URL,
      httpStatus: null,
      ok: false,
      contentType: null,
      preview: null,
      firstSseEvent: null,
      looksLikeJson: false,
      looksLikeEventStream: false,
      looksLikeHtml: false,
      error: isAbort
        ? `Timeout ao conectar na fonte (${CONNECT_TIMEOUT_MS}ms)`
        : `Falha ao conectar na fonte: ${message}`,
    });
    return;
  }
  clearTimeout(connectTimeout);

  const contentType = response.headers.get("content-type") ?? "";

  if (!response.ok) {
    let preview: string | null = null;
    try {
      preview = (await response.text()).slice(0, PREVIEW_LENGTH);
    } catch {
      preview = null;
    }
    res.status(200).json({
      sourceUrl: DOUBLEFAMBLE_STREAM_URL,
      httpStatus: response.status,
      ok: false,
      contentType,
      preview,
      firstSseEvent: null,
      looksLikeJson: preview ? looksLikeJson(preview) : false,
      looksLikeEventStream: false,
      looksLikeHtml: preview ? looksLikeHtml(contentType, preview) : false,
      error: `Fonte retornou HTTP ${response.status}`,
    });
    return;
  }

  if (!response.body) {
    res.status(200).json({
      sourceUrl: DOUBLEFAMBLE_STREAM_URL,
      httpStatus: response.status,
      ok: true,
      contentType,
      preview: "",
      firstSseEvent: null,
      looksLikeJson: false,
      looksLikeEventStream: contentType.includes("text/event-stream"),
      looksLikeHtml: false,
      error: "Resposta sem corpo (body) legível",
    });
    return;
  }

  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  let accumulated = "";
  let timedOut = false;

  const readTimeout = setTimeout(() => {
    timedOut = true;
    reader.cancel().catch(() => {});
  }, STREAM_READ_TIMEOUT_MS);

  try {
    while (accumulated.length < MAX_READ_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) accumulated += decoder.decode(value, { stream: true });
      if (parseFirstSseEvent(accumulated) || extractFirstRecord(accumulated)) {
        break;
      }
    }
  } catch (err) {
    if (!timedOut) {
      clearTimeout(readTimeout);
      const message = err instanceof Error ? err.message : String(err);
      req.log.error({ err }, "b35-white doublefamble stream read failed");
      res.status(502).json({
        sourceUrl: DOUBLEFAMBLE_STREAM_URL,
        httpStatus: response.status,
        ok: false,
        contentType,
        preview: accumulated.slice(0, PREVIEW_LENGTH) || null,
        firstEventName: parseFirstEventName(accumulated),
        firstSseEvent: null,
        firstRecordSample: extractFirstRecord(accumulated),
        looksLikeJson: false,
        looksLikeEventStream: false,
        looksLikeHtml: false,
        error: `Falha ao ler o stream: ${message}`,
      });
      return;
    }
  } finally {
    clearTimeout(readTimeout);
    reader.cancel().catch(() => {});
  }

  const preview = accumulated.slice(0, PREVIEW_LENGTH);
  const firstEventName = parseFirstEventName(accumulated);
  const firstSseEvent = parseFirstSseEvent(accumulated);
  const firstRecordSample = extractFirstRecord(accumulated);
  const isEventStream = looksLikeEventStream(contentType, accumulated);

  req.log.info(
    {
      httpStatus: response.status,
      contentType,
      isEventStream,
      firstEventName,
      hasRecordSample: firstRecordSample !== null,
      timedOut,
    },
    "b35-white doublefamble stream test completed",
  );

  res.status(200).json({
    sourceUrl: DOUBLEFAMBLE_STREAM_URL,
    httpStatus: response.status,
    ok: true,
    contentType,
    preview,
    firstEventName,
    firstSseEvent,
    firstRecordSample,
    looksLikeJson: looksLikeJson(accumulated),
    looksLikeEventStream: isEventStream,
    looksLikeHtml: looksLikeHtml(contentType, accumulated),
    error:
      timedOut && accumulated.length === 0
        ? `Conectou mas nenhum dado recebido em ${STREAM_READ_TIMEOUT_MS}ms`
        : null,
  });
});

export default router;
