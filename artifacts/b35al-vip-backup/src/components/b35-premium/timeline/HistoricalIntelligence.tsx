import React from "react";

export type HistoricalStatus = "atrasada" | "aquecida" | "normal" | "sem-base";

export interface HistoricalIntelligenceProps {
  currentHour?: string;
  currentWhites?: number;
  previousAverageWhites?: number;
  previousMaxWhites?: number;
  previousMinWhites?: number;
  status?: HistoricalStatus;
  message?: string;
}

export function HistoricalIntelligence({
  currentHour = "—",
  currentWhites = 0,
  previousAverageWhites = 0,
  previousMaxWhites = 0,
  previousMinWhites = 0,
  status = "sem-base",
  message = "Sem base histórica suficiente.",
}: HistoricalIntelligenceProps) {
  const statusClass =
    status === "aquecida"
      ? "border-green-500/30 bg-green-500/10 text-green-300"
      : status === "atrasada"
        ? "border-yellow-500/30 bg-yellow-500/10 text-yellow-300"
        : status === "normal"
          ? "border-blue-500/30 bg-blue-500/10 text-blue-300"
          : "border-white/10 bg-white/[0.04] text-zinc-300";

  const maxBar = Math.max(
    currentWhites,
    previousAverageWhites,
    previousMaxWhites,
    1,
  );

  return (
    <div className={`rounded-3xl border p-5 ${statusClass}`}>
      <div className="text-xs uppercase tracking-[0.25em] text-zinc-400">
        Inteligência Histórica
      </div>

      <div className="mt-3 flex items-end justify-between gap-4">
        <div>
          <div className="text-sm text-zinc-400">Hora atual</div>
          <div className="text-4xl font-black text-white">{currentHour}</div>
        </div>

        <div className="text-right">
          <div className="text-sm text-zinc-400">Brancos agora</div>
          <div className="text-4xl font-black text-yellow-300">
            {currentWhites}
          </div>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-zinc-300">{message}</p>

      <div className="mt-5 grid gap-3">
        <Bar label="Atual" value={currentWhites} max={maxBar} />
        <Bar
          label="Média anterior"
          value={previousAverageWhites}
          max={maxBar}
        />
        <Bar label="Máximo anterior" value={previousMaxWhites} max={maxBar} />
        <Bar label="Mínimo anterior" value={previousMinWhites} max={maxBar} />
      </div>
    </div>
  );
}

function Bar({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const width = Math.max(4, Math.min(100, (value / max) * 100));

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-zinc-300">{label}</span>
        <span className="font-bold text-white">{value.toFixed(1)}</span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-yellow-400 transition-all duration-500"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}
