import React from "react";

export interface HeatMapItem {
  label: string;
  value: number;
  detail?: string;
}

export interface HeatMapProps {
  title?: string;
  items: HeatMapItem[];
}

export function HeatMap({ title = "Mapa de Calor", items }: HeatMapProps) {
  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="mb-4 text-xs uppercase tracking-[0.25em] text-zinc-400">
        {title}
      </div>

      <div className="grid grid-cols-6 gap-2 md:grid-cols-12">
        {items.map((item) => {
          const intensity = Math.max(8, Math.round((item.value / max) * 100));

          return (
            <div
              key={item.label}
              title={item.detail ?? `${item.label}: ${item.value}`}
              className="rounded-xl border border-white/10 p-2 text-center"
              style={{
                background: `rgba(234, 179, 8, ${intensity / 140})`,
              }}
            >
              <div className="text-xs font-bold text-white">{item.label}</div>
              <div className="mt-1 text-[10px] text-zinc-300">{item.value}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
