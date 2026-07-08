import React from "react";

type Accent = "default" | "gold" | "green" | "red" | "blue" | "white";

const accentClass: Record<Accent, string> = {
  default: "border-white/10 bg-white/[0.04]",
  gold: "border-yellow-500/30 bg-yellow-500/10",
  green: "border-green-500/30 bg-green-500/10",
  red: "border-red-500/30 bg-red-500/10",
  blue: "border-blue-500/30 bg-blue-500/10",
  white: "border-white/20 bg-white/10",
};

export function StatCard({
  label,
  value,
  detail,
  accent = "default",
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  accent?: Accent;
}) {
  return (
    <div className={`rounded-3xl border p-4 ${accentClass[accent]}`}>
      <div className="text-[10px] uppercase tracking-[0.25em] text-zinc-400">
        {label}
      </div>
      <div className="mt-2 text-2xl font-black text-white">{value}</div>
      {detail ? <div className="mt-1 text-xs text-zinc-400">{detail}</div> : null}
    </div>
  );
}