import React from "react";

export type AuditStatus = "green" | "g1" | "red" | "pending";

export interface AuditEvent {
  id: string;
  time: string;
  status: AuditStatus;
  label: string;
  score?: number;
  reason?: string;
}

export interface AuditTimelineProps {
  title?: string;
  events: AuditEvent[];
}

export function AuditTimeline({
  title = "Auditoria Visual",
  events,
}: AuditTimelineProps) {
  const statusClass: Record<AuditStatus, string> = {
    green: "border-green-500/30 bg-green-500/10 text-green-300",
    g1: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300",
    red: "border-red-500/30 bg-red-500/10 text-red-300",
    pending: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  };

  const statusIcon: Record<AuditStatus, string> = {
    green: "🟢",
    g1: "🟡",
    red: "🔴",
    pending: "🔵",
  };

  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
      <div className="mb-4 text-xs uppercase tracking-[0.25em] text-zinc-400">
        {title}
      </div>

      <div className="space-y-3">
        {events.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-zinc-400">
            Nenhum evento de auditoria ainda.
          </div>
        ) : (
          events.map((event) => (
            <div
              key={event.id}
              className={`rounded-2xl border p-3 ${statusClass[event.status]}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-white">
                    {statusIcon[event.status]} {event.time} — {event.label}
                  </div>

                  {event.reason ? (
                    <div className="mt-1 text-xs text-zinc-400">
                      {event.reason}
                    </div>
                  ) : null}
                </div>

                {typeof event.score === "number" ? (
                  <div className="text-right text-sm font-black text-white">
                    {Math.round(event.score)}%
                  </div>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
