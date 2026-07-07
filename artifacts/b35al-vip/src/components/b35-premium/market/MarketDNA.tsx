export type DnaColor = "white" | "red" | "black";

export type DnaSpin = {
  id: string | number;
  color: DnaColor;
  /** Número do giro (0-14), opcional para exibir no tooltip */
  number?: number;
  /** Horário já formatado (ex.: "14:32"), opcional */
  time?: string;
};

export type MarketDNAProps = {
  /** Sequência de giros, do mais antigo para o mais recente */
  spins: DnaSpin[];
  /** Quantidade máxima exibida (pega os mais recentes) */
  maxItems?: number;
  title?: string;
  emptyMessage?: string;
  className?: string;
};

const colorClasses: Record<DnaColor, string> = {
  white: "bg-white text-zinc-900",
  red: "bg-red-500 text-white",
  black: "bg-zinc-800 text-zinc-200 border border-zinc-600",
};

const colorLabels: Record<DnaColor, string> = {
  white: "Branco",
  red: "Vermelho",
  black: "Preto",
};

export function MarketDNA({
  spins,
  maxItems = 40,
  title = "DNA do mercado",
  emptyMessage = "Sem giros registrados ainda.",
  className,
}: MarketDNAProps) {
  const visible = spins.slice(-maxItems);
  const total = visible.length;
  const whites = visible.filter((spin) => spin.color === "white").length;
  const reds = visible.filter((spin) => spin.color === "red").length;
  const blacks = total - whites - reds;
  const whitePct = total > 0 ? (whites / total) * 100 : 0;

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-zinc-700/60 bg-zinc-900/60 p-4 ${className ?? ""}`}
      data-testid="panel-market-dna"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">
          {title}
        </h3>
        <span className="text-xs tabular-nums text-zinc-400">
          {total > 0
            ? `${whites}⚪ ${reds}🔴 ${blacks}⚫ · branco ${whitePct.toFixed(1)}%`
            : ""}
        </span>
      </div>

      {total === 0 ? (
        <p className="text-sm text-zinc-500">{emptyMessage}</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {visible.map((spin) => (
            <span
              key={spin.id}
              title={`${colorLabels[spin.color]}${spin.number != null ? ` · ${spin.number}` : ""}${spin.time ? ` · ${spin.time}` : ""}`}
              className={`flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold tabular-nums ${colorClasses[spin.color]} ${
                spin.color === "white" ? "ring-2 ring-emerald-400/60" : ""
              }`}
            >
              {spin.number != null ? spin.number : ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
