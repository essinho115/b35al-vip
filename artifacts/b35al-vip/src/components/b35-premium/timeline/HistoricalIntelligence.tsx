export type HistoricalHourStat = {
  /** Hora no formato "14h" */
  hour: string;
  totalWhites: number;
  /** % de brancos nessa hora sobre o total (0-100) */
  sharePct?: number | null;
  averageGapMinutes?: number | null;
  status?: "quente" | "normal" | "fria" | "sem-dados";
};

export type HistoricalInsight = {
  id: string | number;
  text: string;
  tone?: "positive" | "negative" | "neutral";
};

export type HistoricalIntelligenceProps = {
  /** Estatísticas por hora (0h-23h ou apenas as relevantes) */
  hours: HistoricalHourStat[];
  /** Insights em texto livre gerados pela camada de análise */
  insights?: HistoricalInsight[];
  /** Hora atual no formato "14h" para destaque */
  currentHour?: string | null;
  title?: string;
  emptyMessage?: string;
  className?: string;
};

const statusStyles: Record<
  NonNullable<HistoricalHourStat["status"]>,
  { chip: string; label: string }
> = {
  quente: { chip: "bg-emerald-500/15 text-emerald-300", label: "Quente" },
  normal: { chip: "bg-zinc-700/40 text-zinc-300", label: "Normal" },
  fria: { chip: "bg-sky-500/15 text-sky-300", label: "Fria" },
  "sem-dados": { chip: "bg-zinc-800/60 text-zinc-500", label: "Sem dados" },
};

const insightTones: Record<NonNullable<HistoricalInsight["tone"]>, string> = {
  positive: "border-emerald-500/30 bg-emerald-500/5 text-emerald-200",
  negative: "border-red-500/30 bg-red-500/5 text-red-200",
  neutral: "border-zinc-700/60 bg-zinc-900/40 text-zinc-300",
};

export function HistoricalIntelligence({
  hours,
  insights = [],
  currentHour = null,
  title = "Inteligência histórica",
  emptyMessage = "Sem histórico suficiente para análise.",
  className,
}: HistoricalIntelligenceProps) {
  const withData = hours.filter((h) => h.totalWhites > 0);
  const maxWhites = withData.reduce(
    (max, h) => Math.max(max, h.totalWhites),
    0,
  );

  return (
    <div
      className={`flex flex-col gap-4 rounded-2xl border border-zinc-700/60 bg-zinc-900/60 p-4 ${className ?? ""}`}
      data-testid="panel-historical-intelligence"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">
          {title}
        </h3>
        <span className="text-xs tabular-nums text-zinc-400">
          {withData.length > 0 ? `${withData.length} horas com brancos` : ""}
        </span>
      </div>

      {hours.length === 0 ? (
        <p className="text-sm text-zinc-500">{emptyMessage}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {hours.map((hourStat) => {
            const status = hourStat.status ?? "sem-dados";
            const style = statusStyles[status];
            const barPct =
              maxWhites > 0 ? (hourStat.totalWhites / maxWhites) * 100 : 0;
            const isCurrent = currentHour != null && hourStat.hour === currentHour;
            return (
              <div
                key={hourStat.hour}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 ${
                  isCurrent ? "bg-emerald-500/10 ring-1 ring-emerald-500/40" : ""
                }`}
              >
                <span className="w-9 shrink-0 text-xs font-medium tabular-nums text-zinc-300">
                  {hourStat.hour}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-emerald-500/70"
                    style={{ width: `${barPct}%` }}
                  />
                </div>
                <span className="w-8 shrink-0 text-right text-xs tabular-nums text-zinc-300">
                  {hourStat.totalWhites}
                </span>
                {hourStat.sharePct != null ? (
                  <span className="w-12 shrink-0 text-right text-xs tabular-nums text-zinc-500">
                    {hourStat.sharePct.toFixed(1)}%
                  </span>
                ) : null}
                <span
                  className={`w-20 shrink-0 rounded-full px-2 py-0.5 text-center text-[10px] font-medium ${style.chip}`}
                >
                  {style.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {insights.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
            Insights
          </h4>
          {insights.map((insight) => (
            <p
              key={insight.id}
              className={`rounded-lg border px-3 py-2 text-xs ${insightTones[insight.tone ?? "neutral"]}`}
            >
              {insight.text}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
