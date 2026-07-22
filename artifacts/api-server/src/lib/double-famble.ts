import { logger } from "./logger";

export const DOUBLE_FAMBLE_STREAM_URL =
  "https://doublefamble.sortehub.online/api/stream";

export type DoubleFambleColor = "white" | "red" | "black";

export interface DoubleFambleSpin {
  signalId: string | null;
  gameId: string | null;
  number: number;
  color: DoubleFambleColor;
  receivedAt: string;
}

interface CollectorState {
  connected: boolean;
  connecting: boolean;
  lastEventAt: string | null;
  error: string | null;
  spins: DoubleFambleSpin[];
}

const state: CollectorState = {
  connected: false,
  connecting: false,
  lastEventAt: null,
  error: null,
  spins: [],
};

let abortController: AbortController | null = null;

function normalizeColor(value: unknown, number: number): DoubleFambleColor {
  const color = String(value ?? "").toLowerCase();

  if (color === "white" || number === 0) return "white";
  if (color === "red") return "red";
  return "black";
}

function saveSpin(payload: unknown): void {
  if (!payload || typeof payload !== "object") return;

  const record = payload as Record<string, unknown>;
  const number = Number(record.number);

  if (!Number.isInteger(number) || number < 0 || number > 14) return;

  const spin: DoubleFambleSpin = {
    signalId:
      record.signalId == null ? null : String(record.signalId),
    gameId:
      record.gameId == null ? null : String(record.gameId),
    number,
    color: normalizeColor(record.color, number),
    receivedAt: new Date().toISOString(),
  };

  const duplicated = state.spins.some(
    (item) =>
      spin.gameId !== null &&
      item.gameId === spin.gameId,
  );

  if (duplicated) return;

  state.spins.unshift(spin);
  state.spins = state.spins.slice(0, 300);
  state.lastEventAt = spin.receivedAt;

  logger.info(
    {
      gameId: spin.gameId,
      number: spin.number,
      color: spin.color,
    },
    "double-famble: novo giro",
  );
}

function processEvent(eventName: string, rawData: string): void {
  try {
    const payload = JSON.parse(rawData);

    if (eventName === "spin") {
      saveSpin(payload);
      return;
    }

    if (eventName === "snapshot") {
      const records = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.records)
          ? payload.records
          : Array.isArray(payload?.data)
            ? payload.data
            : [];

      for (const record of records) {
        saveSpin(record);
      }
    }
  } catch (error) {
    logger.warn(
      {
        eventName,
        error:
          error instanceof Error
            ? error.message
            : String(error),
      },
      "double-famble: evento inválido",
    );
  }
}

export async function connectDoubleFamble(): Promise<void> {
  if (state.connected || state.connecting) return;

  state.connecting = true;
  state.error = null;
  abortController = new AbortController();

  try {
    const response = await fetch(DOUBLE_FAMBLE_STREAM_URL, {
      headers: {
        Accept: "text/event-stream",
      },
      signal: abortController.signal,
    });

    if (!response.ok || !response.body) {
      throw new Error(
        `Stream respondeu ${response.status} ${response.statusText}`,
      );
    }

    state.connected = true;
    state.connecting = false;

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let eventName = "message";
    let dataLines: string[] = [];

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (line === "") {
          if (dataLines.length > 0) {
            processEvent(eventName, dataLines.join("\n"));
          }

          eventName = "message";
          dataLines = [];
          continue;
        }

        if (line.startsWith(":")) continue;

        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
          continue;
        }

        if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    }

    throw new Error("Conexão SSE encerrada pelo servidor");
  } catch (error) {
    if (abortController?.signal.aborted) {
      state.error = null;
    } else {
      state.error =
        error instanceof Error ? error.message : String(error);

      logger.error(
        { error: state.error },
        "double-famble: falha no stream",
      );
    }
  } finally {
    state.connected = false;
    state.connecting = false;
    abortController = null;
  }
}

export function disconnectDoubleFamble(): void {
  abortController?.abort();
  abortController = null;
  state.connected = false;
  state.connecting = false;
}

export function getDoubleFambleState(): CollectorState {
  return {
    ...state,
    spins: [...state.spins],
  };
}
