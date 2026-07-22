export type TimelineEventKind = "branco" | "sinal" | "green" | "loss" | "info";

export type TimelineEvent = {
  id: string | number;
  kind: TimelineEventKind;
  title: string;
  description?: string;
  /** Horário já formatado (ex.: "14:32") */
  time?: string;
};

export type SignalTimelineProps = {
  events: TimelineEvent[];
  emptyMessage?: string;
  className?: string;
};

const kindStyles: Record<TimelineEventKind, { dot: string; label: string }> = {
  branco: { dot: "bg-white", label: "Branco" },
  sinal: { dot: "bg-sky-400", label: "Sinal" },
  green: { dot: "bg-emerald-400", label: "Green" },
  loss: { dot: "bg-red-400", label: "Loss" },
  info: { dot: "bg-zinc-500", label: "Info" },
};

export function SignalTimeline({
  events,
  emptyMessage = "Nenhum evento registrado ainda.",
  className,
}: SignalTimelineProps) {
  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-zinc-700/60 bg-zinc-900/60 p-4 ${className ?? ""}`}
      data-testid="timeline-signals"
    >
      <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">
        Linha do tempo
      </h3>
      {events.length === 0 ? (
        <p className="text-sm text-zinc-500">{emptyMessage}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {events.map((event) => {
            const style = kindStyles[event.kind] ?? kindStyles.info;
            return (
              <li key={event.id} className="flex items-start gap-3">
                <span
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`}
                />
                <div className="flex flex-1 flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-zinc-200">
                      {event.title}
                    </span>
                    {event.time ? (
                      <span className="text-xs tabular-nums text-zinc-500">
                        {event.time}
                      </span>
                    ) : null}
                  </div>
                  {event.description ? (
                    <span className="text-xs text-zinc-400">
                      {event.description}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
