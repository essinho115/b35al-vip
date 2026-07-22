export type WhiteOccurrence = {
  id: string | number;
  /** Horário já formatado (ex.: "14:32") */
  time: string;
  /** Minutos desde o branco anterior (null para o primeiro) */
  gapMinutes?: number | null;
  /** Giros desde o branco anterior (null para o primeiro) */
  gapSpins?: number | null;
};

export type WhiteTimelineProps = {
  /** Brancos do mais recente para o mais antigo */
  whites: WhiteOccurrence[];
  /** Máximo exibido */
  maxItems?: number;
  title?: string;
  emptyMessage?: string;
  className?: string;
};

function gapTone(gapMinutes: number | null | undefined): string {
  if (gapMinutes == null) return "text-zinc-500";
  if (gapMinutes <= 10) return "text-emerald-400";
  if (gapMinutes <= 25) return "text-amber-400";
  return "text-red-400";
}

export function WhiteTimeline({
  whites,
  maxItems = 20,
  title = "Linha do tempo dos brancos",
  emptyMessage = "Nenhum branco registrado ainda.",
  className,
}: WhiteTimelineProps) {
  const visible = whites.slice(0, maxItems);

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-zinc-700/60 bg-zinc-900/60 p-4 ${className ?? ""}`}
      data-testid="timeline-whites"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">
          {title}
        </h3>
        <span className="text-xs tabular-nums text-zinc-400">
          {visible.length > 0 ? `${visible.length} brancos` : ""}
        </span>
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-zinc-500">{emptyMessage}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {visible.map((white, index) => (
            <li key={white.id} className="flex items-center gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-bold text-zinc-900 ring-2 ring-emerald-400/60">
                ⚪
              </span>
              <div className="flex flex-1 items-center justify-between gap-2">
                <span className="text-sm font-medium tabular-nums text-zinc-200">
                  {white.time}
                  {index === 0 ? (
                    <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                      mais recente
                    </span>
                  ) : null}
                </span>
                <span className={`text-xs tabular-nums ${gapTone(white.gapMinutes)}`}>
                  {white.gapMinutes != null ? `+${white.gapMinutes} min` : "—"}
                  {white.gapSpins != null ? ` · ${white.gapSpins} giros` : ""}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
