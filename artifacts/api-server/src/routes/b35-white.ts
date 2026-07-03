import { Router, type IRouter } from "express";

const router: IRouter = Router();

const DOUBLEFAMBLE_STREAM_URL = "https://doublefamble.sortehub.online/api/stream";
const FETCH_TIMEOUT_MS = 8000;
const PREVIEW_LENGTH = 1000;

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

router.get("/test-doublefamble", async (req, res) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(DOUBLEFAMBLE_STREAM_URL, {
      method: "GET",
      headers: {
        accept: "application/json,text/event-stream,text/plain,*/*",
      },
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") ?? "";
    const rawText = await response.text();
    const preview = rawText.slice(0, PREVIEW_LENGTH);

    const result = {
      sourceUrl: DOUBLEFAMBLE_STREAM_URL,
      httpStatus: response.status,
      ok: response.ok,
      contentType,
      preview,
      looksLikeJson: looksLikeJson(rawText),
      looksLikeEventStream: looksLikeEventStream(contentType, rawText),
      looksLikeHtml: looksLikeHtml(contentType, rawText),
      error: response.ok
        ? null
        : `Fonte retornou HTTP ${response.status}`,
    };

    req.log.info(
      { httpStatus: response.status, contentType },
      "b35-white doublefamble test fetch completed",
    );

    res.json(result);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    const message = err instanceof Error ? err.message : String(err);

    req.log.error({ err }, "b35-white doublefamble test fetch failed");

    res.status(502).json({
      sourceUrl: DOUBLEFAMBLE_STREAM_URL,
      httpStatus: null,
      ok: false,
      contentType: null,
      preview: null,
      looksLikeJson: false,
      looksLikeEventStream: false,
      looksLikeHtml: false,
      error: isAbort
        ? `Timeout ao conectar na fonte (${FETCH_TIMEOUT_MS}ms)`
        : `Falha ao conectar na fonte: ${message}`,
    });
  } finally {
    clearTimeout(timeout);
  }
});

export default router;
