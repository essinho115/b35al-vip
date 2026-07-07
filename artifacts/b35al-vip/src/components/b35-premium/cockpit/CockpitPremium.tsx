import { BrainPanel } from "../brain/BrainPanel";
import { MarketPanel } from "../market/MarketPanel";
import { SignalTimeline, type TimelineEvent } from "../timeline/SignalTimeline";
import { useCockpit, type CockpitInput } from "../hooks/useCockpit";

export type CockpitPremiumProps = {
  input?: CockpitInput | null;
  events?: TimelineEvent[];
  className?: string;
};

export function CockpitPremium({
  input,
  events = [],
  className,
}: CockpitPremiumProps) {
  const cockpit = useCockpit(input);

  const verdictTone =
    cockpit.verdict === "entrar"
      ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
      : cockpit.verdict === "observar"
        ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
        : "border-zinc-700/60 bg-zinc-900/60 text-zinc-400";

  return (
    <section
      className={`flex flex-col gap-4 ${className ?? ""}`}
      data-testid="section-cockpit-premium"
    >
      <div
        className={`flex items-center justify-between rounded-2xl border p-4 ${verdictTone}`}
      >
        <div className="flex flex-col">
          <span className="text-xs uppercase tracking-wide opacity-70">
            Veredito do cockpit
          </span>
          <span className="text-xl font-bold">{cockpit.verdictLabel}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-xs uppercase tracking-wide opacity-70">
            Score combinado
          </span>
          <span className="text-2xl font-bold tabular-nums">
            {cockpit.combinedScore}
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <BrainPanel brain={cockpit.brain} />
        <MarketPanel market={cockpit.market} />
      </div>

      <SignalTimeline events={events} />
    </section>
  );
}
