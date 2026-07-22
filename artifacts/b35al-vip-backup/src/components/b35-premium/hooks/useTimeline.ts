import { useCallback, useMemo, useState } from "react";
import type {
  TimelineEvent,
  TimelineEventKind,
} from "../timeline/SignalTimeline";

export type UseTimelineOptions = {
  /** Máximo de eventos mantidos (os mais antigos são descartados) */
  maxEvents?: number;
  /** Eventos iniciais */
  initialEvents?: TimelineEvent[];
};

export type AddEventInput = {
  kind: TimelineEventKind;
  title: string;
  description?: string;
  /** Horário já formatado; se omitido, usa o horário atual (pt-BR) */
  time?: string;
  id?: string | number;
};

export type TimelineState = {
  /** Eventos do mais recente para o mais antigo */
  events: TimelineEvent[];
  addEvent: (input: AddEventInput) => void;
  clear: () => void;
  /** Contagem por tipo de evento */
  counts: Record<TimelineEventKind, number>;
};

const allKinds: TimelineEventKind[] = [
  "branco",
  "sinal",
  "green",
  "loss",
  "info",
];

function nowTime(): string {
  return new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

let sequence = 0;

export function useTimeline(options?: UseTimelineOptions): TimelineState {
  const maxEvents = options?.maxEvents ?? 50;
  const [events, setEvents] = useState<TimelineEvent[]>(
    options?.initialEvents ?? [],
  );

  const addEvent = useCallback(
    (input: AddEventInput) => {
      const event: TimelineEvent = {
        id: input.id ?? `evt-${Date.now()}-${sequence++}`,
        kind: input.kind,
        title: input.title,
        description: input.description,
        time: input.time ?? nowTime(),
      };
      setEvents((prev) => [event, ...prev].slice(0, maxEvents));
    },
    [maxEvents],
  );

  const clear = useCallback(() => setEvents([]), []);

  const counts = useMemo(() => {
    const result = Object.fromEntries(
      allKinds.map((kind) => [kind, 0]),
    ) as Record<TimelineEventKind, number>;
    for (const event of events) {
      if (event.kind in result) result[event.kind] += 1;
    }
    return result;
  }, [events]);

  return { events, addEvent, clear, counts };
}
