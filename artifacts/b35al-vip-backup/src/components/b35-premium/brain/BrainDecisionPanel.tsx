type Reason = {
  label: string;
  value: number;
};

function humanReasonLabel(label: string) {
  const key = label.trim().toLowerCase();

  const map: Record<string, string> = {
    hour: "Hora forte",
    minute: "Minuto forte",
    quadrant: "Quadrante favorável",
    absence: "Ausência elevada",
    pressure: "Pressão do mercado",
    marketdna: "DNA do mercado",
    doublewhite: "Branco duplo",
    postwhite: "Pós-branco",
    pullers: "Puxadores ativos",
    historical: "Histórico confirma",
  };

  return map[key] ?? label;
}

export interface BrainDecisionPanelProps {
  title?: string;
  verdict: string;
  score: number;
  confidence: number;
  reasons: Reason[];
}

export function BrainDecisionPanel({
  title = "Decisão da IA",
  verdict,
  score,
  confidence,
  reasons,
}: BrainDecisionPanelProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-[0.25em] text-zinc-500">
            {title}
          </div>

          <div className="mt-2 text-2xl font-black text-white">{verdict}</div>
        </div>

        <div className="text-right">
          <div className="text-xs text-zinc-500">Score</div>
          <div className="text-3xl font-black text-yellow-400">{score}</div>

          <div className="mt-2 text-xs text-zinc-500">Confiança</div>

          <div className="text-xl font-bold text-emerald-400">
            {confidence}%
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {reasons.map((reason) => (
          <div
            key={reason.label}
            className="flex items-center justify-between rounded-xl bg-black/20 px-3 py-2"
          >
            <span className="text-sm text-zinc-300">
              ✔ {humanReasonLabel(reason.label)}
            </span>

            <span className="font-bold text-white">{reason.value}/100</span>
          </div>
        ))}
      </div>
    </div>
  );
}
