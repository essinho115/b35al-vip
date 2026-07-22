const COLORS = [
  "bg-emerald-500",
  "bg-blue-500",
  "bg-yellow-500",
  "bg-purple-500",
  "bg-red-500",
];

export interface BrainWeightItem {
  label: string;
  value: number;
}

export interface BrainWeightsPanelProps {
  title?: string;
  weights: BrainWeightItem[];
}

export function BrainWeightsPanel({
  title = "Evolução do Cérebro",
  weights,
}: BrainWeightsPanelProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="mb-5">
        <div className="text-[10px] uppercase tracking-[0.25em] text-zinc-500">
          {title}
        </div>

        <div className="mt-2 text-2xl font-black text-white">Pesos da IA</div>
      </div>

      <div className="space-y-4">
        {weights.map((item, index) => (
          <div key={item.label}>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm text-zinc-300">{item.label}</span>

              <span className="font-bold text-white">{item.value}%</span>
            </div>

            <div className="h-3 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full ${
                  COLORS[index % COLORS.length]
                } transition-all`}
                style={{
                  width: `${item.value}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
