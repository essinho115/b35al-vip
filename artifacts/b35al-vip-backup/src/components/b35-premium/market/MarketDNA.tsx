import React from "react";
import { GaugeBar } from "./GaugeBar";
import { PressurePanel } from "./PressurePanel";
import { HeatMap, type HeatMapItem } from "./HeatMap";
import { RadarChart, type RadarPoint } from "./RadarChart";

export interface MarketDNAProps {
  title?: string;
  flow?: number;
  pressure?: number;
  rhythm?: number;
  aggression?: number;
  whiteProbability?: number;
  heatItems?: HeatMapItem[];
  radarPoints?: RadarPoint[];
}

export function MarketDNA({
  title = "DNA do Mercado",
  flow = 0,
  pressure = 0,
  rhythm = 0,
  aggression = 0,
  whiteProbability = 0,
  heatItems = [],
  radarPoints = [],
}: MarketDNAProps) {
  const defaultRadar =
    radarPoints.length > 0
      ? radarPoints
      : [
          { label: "Fluxo", value: flow },
          { label: "Pressão", value: pressure },
          { label: "Ritmo", value: rhythm },
          { label: "Agressividade", value: aggression },
          { label: "Branco", value: whiteProbability },
        ];

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-5 rounded-3xl border border-white/10 bg-white/[0.04] p-5">
        <div className="mb-5 text-xs uppercase tracking-[0.25em] text-zinc-400">
          {title}
        </div>

        <div className="grid gap-4">
          <GaugeBar label="Fluxo" value={flow} />
          <GaugeBar label="Pressão" value={pressure} />
          <GaugeBar label="Ritmo" value={rhythm} />
          <GaugeBar label="Agressividade" value={aggression} />
          <GaugeBar label="Probabilidade do Branco" value={whiteProbability} />
        </div>
      </div>

      <div className="xl:col-span-3">
        <PressurePanel pressure={pressure} />
      </div>

      <div className="xl:col-span-4">
        <RadarChart points={defaultRadar} />
      </div>

      <div className="xl:col-span-12">
        <HeatMap items={heatItems} />
      </div>
    </section>
  );
}
