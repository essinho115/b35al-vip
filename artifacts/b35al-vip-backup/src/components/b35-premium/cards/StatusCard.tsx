import React from "react";

type Status = "success" | "warning" | "danger" | "info" | "neutral";

const statusClass: Record<Status, string> = {
  success: "border-green-500/30 bg-green-500/10 text-green-300",
  warning: "border-yellow-500/30 bg-yellow-500/10 text-yellow-300",
  danger: "border-red-500/30 bg-red-500/10 text-red-300",
  info: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  neutral: "border-white/10 bg-white/[0.04] text-zinc-300",
};

export function StatusCard({
  title,
  status,
  description,
  badge,
}: {
  title: string;
  status: Status;
  description?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className={`rounded-3xl border p-4 ${statusClass[status]}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-lg font-black text-white">{title}</div>
        {badge ? <div className="text-xs font-bold">{badge}</div> : null}
      </div>

      {description ? (
        <div className="mt-2 text-xs leading-relaxed text-zinc-300">
          {description}
        </div>
      ) : null}
    </div>
  );
}
