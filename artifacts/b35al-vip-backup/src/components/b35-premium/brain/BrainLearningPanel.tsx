export interface BrainLearningPanelProps {
  learned: number;
  corrected: number;
  notes: string[];
}

export function BrainLearningPanel({
  learned,
  corrected,
  notes,
}: BrainLearningPanelProps) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="text-[10px] uppercase tracking-[0.25em] text-zinc-500">
        Aprendizado da IA
      </div>

      <div className="mt-2 text-2xl font-black text-white">
        O que a IA aprendeu
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="text-xs text-zinc-400">Reforçou</div>
          <div className="mt-1 text-3xl font-black text-emerald-400">
            {learned}
          </div>
        </div>

        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
          <div className="text-xs text-zinc-400">Corrigiu</div>
          <div className="mt-1 text-3xl font-black text-red-400">
            {corrected}
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-2">
        {notes.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-zinc-400">
            Ainda não há aprendizado registrado.
          </div>
        ) : (
          notes.slice(0, 8).map((note, index) => (
            <div
              key={`${note}-${index}`}
              className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-zinc-300"
            >
              • {note}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
