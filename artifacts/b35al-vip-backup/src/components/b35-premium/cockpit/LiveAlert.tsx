import React from "react";

export interface LiveAlertProps {
  badge?: string;
  title?: string;
  detail?: string;
  target?: string;
  action?: string;
  progress?: number;
}

export function LiveAlert({
  badge = "AGUARDANDO",
  title = "Sem alerta ativo",
  detail = "",
  target = "—",
  action = "Monitorando",
  progress = 0,
}: LiveAlertProps) {
  const safeProgress = Math.max(0, Math.min(100, progress));

  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-red-500/20 bg-[#080808] p-5 shadow-[0_0_35px_rgba(239,68,68,0.10)]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(239,68,68,0.15),transparent_40%)]" />

      <div className="relative z-10">
        <div className="flex items-center justify-between">
          <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-300">
            {badge}
          </span>

          <span className="text-xs text-zinc-400">{target}</span>
        </div>

        <h3 className="mt-4 text-2xl font-black text-white">{title}</h3>

        <p className="mt-2 text-sm text-zinc-400">{detail}</p>

        <div className="mt-5 h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-red-500 transition-all duration-500"
            style={{
              width: `${safeProgress}%`,
            }}
          />
        </div>

        <div className="mt-4 flex items-center justify-between text-xs">
          <span className="text-zinc-400">Ação</span>

          <span className="font-bold text-red-300">{action}</span>
        </div>
      </div>
    </div>
  );
}
