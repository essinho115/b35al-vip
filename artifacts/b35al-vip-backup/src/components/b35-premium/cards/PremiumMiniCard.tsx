import type { ReactNode } from "react";

export type PremiumMiniCardTone =
  | "neutral"
  | "positive"
  | "negative"
  | "warning"
  | "info";

export type PremiumMiniCardProps = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: PremiumMiniCardTone;
  className?: string;
};

const toneClasses: Record<PremiumMiniCardTone, string> = {
  neutral: "border-zinc-700/60 bg-zinc-900/60 text-zinc-100",
  positive: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  negative: "border-red-500/40 bg-red-500/10 text-red-300",
  warning: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  info: "border-sky-500/40 bg-sky-500/10 text-sky-300",
};

export function PremiumMiniCard({
  label,
  value,
  hint,
  icon,
  tone = "neutral",
  className,
}: PremiumMiniCardProps) {
  return (
    <div
      className={`flex flex-col gap-1 rounded-xl border p-3 ${toneClasses[tone]} ${className ?? ""}`}
      data-testid={`card-premium-mini-${label.toLowerCase().replace(/\s+/g, "-")}`}
    >
      <div className="flex items-center gap-2 text-xs uppercase tracking-wide opacity-70">
        {icon}
        <span>{label}</span>
      </div>
      <div className="text-lg font-semibold leading-tight">{value}</div>
      {hint ? <div className="text-xs opacity-60">{hint}</div> : null}
    </div>
  );
}
