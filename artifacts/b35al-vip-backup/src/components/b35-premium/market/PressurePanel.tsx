import { GaugeBar } from "./GaugeBar";

export type PressurePanelProps = {
  pressure: number;
  title?: string;
};

export function PressurePanel({
  pressure,
  title = "Pressão do Mercado",
}: PressurePanelProps) {
  return (
    <div className="rounded-2xl border border-zinc-700/60 bg-zinc-900/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold text-white">{title}</span>

        <span className="text-lg font-bold text-cyan-400">{pressure}%</span>
      </div>

      <GaugeBar label="Pressão" value={pressure} />
    </div>
  );
}
