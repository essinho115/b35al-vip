import React, { useState } from "react";
import {
  useGetVipStatus,
  useGetVipStats,
  useListVipSpins,
  useListVipWhites,
  useConnectVipStream,
  useDisconnectVipStream,
  useImportVipSpins,
  useClearVipSpins,
  useGetVipDebugStream,
  useExportVipSpins,
  getGetVipStatusQueryKey,
  getGetVipStatsQueryKey,
  getListVipSpinsQueryKey,
  getListVipWhitesQueryKey,
  getGetVipDebugStreamQueryKey,
  getExportVipSpinsQueryKey,
} from "@workspace/api-client-react";
import type { B35Module } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Play,
  Square,
  Download,
  Upload,
  Trash2,
  Terminal,
  Diamond,
  AlertTriangle,
  RefreshCw,
  Eye,
  LayoutGrid,
  Boxes,
  CheckCircle2,
  Circle,
  ListChecks,
  ShieldCheck,
  Calculator,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

const REFETCH_INTERVAL = 4000;
const LIVE_HISTORY_LIMIT = 300;
const FULL_HISTORY_LIMIT = 10000;
const LIVE_PULLERS_WINDOW_MS = 3 * 60 * 60 * 1000;
const GREEN_VALIDATION_HOUSES = 3;
const TZ = "America/Sao_Paulo";

const dateFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  day: "2-digit",
  month: "short",
});

const timeFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const minuteFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  minute: "2-digit",
});

const hourFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  hour: "2-digit",
  hour12: false,
});

function fmtDate(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFmt.format(date);
}

function fmtTime(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return timeFmt.format(date);
}

function fmtDateTime(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return dateTimeFmt.format(date);
}

function fmtNumber(value?: number | null) {
  return (value ?? 0).toLocaleString("pt-BR");
}

function fmtPercent(value?: number | null, digits = 2) {
  return `${(value ?? 0).toFixed(digits)}%`;
}

function toNumber(value: any, fallback = 0) {
  if (typeof value === "number" && Number.isFinite(value)) return value;

  if (typeof value === "string") {
    const cleaned = value.replace("%", "").replace(",", ".").trim();
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }

  return fallback;
}

function clampStrength(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function fmtHouseValue(value: any) {
  if (value === null || value === undefined) return "—";

  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }

  return String(value);
}

function getColorName(color?: string | null) {
  if (color === "white") return "branco";
  if (color === "red") return "vermelho";
  if (color === "black") return "preto";
  return "indefinido";
}

function getMinuteFromIso(iso?: string | null) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const minute = Number(minuteFmt.format(date));
  return Number.isFinite(minute) ? minute : null;
}

function getHourFromIso(iso?: string | null) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const hour = Number(hourFmt.format(date));
  return Number.isFinite(hour) ? hour : null;
}

function getQuadrantFromMinute(minute?: number | null) {
  if (minute === null || minute === undefined) return "—";
  if (minute <= 14) return "Q1";
  if (minute <= 29) return "Q2";
  if (minute <= 44) return "Q3";
  return "Q4";
}

function firstPositiveNumber(...values: any[]) {
  for (const value of values) {
    const parsed = toNumber(value, 0);
    if (parsed > 0) return parsed;
  }

  return 0;
}

function getChipColor(color: string) {
  if (color === "white") {
    return "bg-white text-black border-2 border-yellow-300 shadow-[0_0_18px_rgba(255,255,255,0.75)]";
  }

  if (color === "red") {
    return "bg-gradient-to-br from-red-500 to-red-800 text-white border border-red-300/20 shadow-[0_0_10px_rgba(239,68,68,0.25)]";
  }

  return "bg-gradient-to-br from-[#2c2c30] to-[#050505] border border-white/15 text-white shadow-[0_0_10px_rgba(255,255,255,0.08)]";
}

function getSemaphoreLabel(score: number) {
  if (score >= 85) return "VERDE PREMIUM";
  if (score >= 75) return "FORTE PARA BRANCO";
  if (score >= 55) return "ATENÇÃO PARA BRANCO";
  return "FRACO PARA BRANCO";
}

function getSemaphoreEmoji(score: number) {
  if (score >= 85) return "💎";
  if (score >= 75) return "🟢";
  if (score >= 55) return "🟡";
  return "🔴";
}

function getSemaphoreClass(score: number) {
  if (score >= 85) {
    return "border-blue-400/45 bg-blue-500/15 text-blue-300 shadow-[0_0_38px_rgba(59,130,246,0.25)]";
  }

  if (score >= 75) {
    return "border-green-400/40 bg-green-500/15 text-green-300 shadow-[0_0_35px_rgba(34,197,94,0.24)]";
  }

  if (score >= 55) {
    return "border-yellow-400/40 bg-yellow-500/15 text-yellow-300 shadow-[0_0_35px_rgba(234,179,8,0.22)]";
  }

  return "border-red-400/40 bg-red-500/15 text-red-300 shadow-[0_0_35px_rgba(239,68,68,0.20)]";
}

function getMarketTemperature(score: number) {
  if (score >= 85) return "Mercado premium para branco";
  if (score >= 75) return "Mercado aquecido para branco";
  if (score >= 55) return "Mercado em zona de atenção";
  return "Mercado frio para branco";
}

function getWhite3Label(strength: number) {
  if (strength >= 85) return "💎 Faixa estatística muito alta";
  if (strength >= 65) return "🟢 Faixa estatística alta";
  if (strength >= 40) return "🟡 Faixa estatística intermediária";
  return "🔴 Faixa estatística baixa";
}

function getWhite3Color(strength: number) {
  if (strength >= 85) {
    return "bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)]";
  }

  if (strength >= 65) {
    return "bg-green-500 text-white shadow-[0_0_15px_rgba(34,197,94,0.5)]";
  }

  if (strength >= 40) {
    return "bg-yellow-500 text-black shadow-[0_0_15px_rgba(234,179,8,0.5)]";
  }

  return "bg-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.5)]";
}

function moduleStrengthColor(strength: number) {
  if (strength >= 85) return "text-blue-400";
  if (strength >= 65) return "text-green-400";
  if (strength >= 50) return "text-yellow-400";
  return "text-muted-foreground";
}

function getListStatusFromDistance(distance: number) {
  if (distance < 0) return "passou";
  if (distance <= 1) return "ativo agora";
  if (distance <= 5) return "próximo";
  return "aguardando";
}

function getListStatusClass(status: string) {
  if (status === "ativo agora") {
    return "border-green-500/35 bg-green-500/15 text-green-300";
  }

  if (status === "próximo") {
    return "border-yellow-500/35 bg-yellow-500/15 text-yellow-300";
  }

  if (status === "passou") {
    return "border-white/10 bg-white/[0.035] text-muted-foreground";
  }

  return "border-blue-500/25 bg-blue-500/10 text-blue-300";
}

function normalizeWhiteCalcMinute(total: number) {
  if (!Number.isFinite(total)) {
    return {
      minute: 0,
      formula: "sem cálculo",
    };
  }

  if (total > 100) {
    const raw = total - 120;
    const minute = ((raw % 60) + 60) % 60;

    return {
      minute,
      formula: `${total} - 120 = ${raw < 0 ? `${raw} → ${minute}` : raw}`,
    };
  }

  if (total >= 60) {
    const minute = total - 60;

    return {
      minute,
      formula: `${total} - 60 = ${minute}`,
    };
  }

  return {
    minute: total,
    formula: `${total}`,
  };
}

function getCalculatorStatus(inMentorList: boolean, hasPuller: boolean) {
  if (inMentorList && hasPuller) {
    return {
      label: "FORTE PARA BRANCO",
      emoji: "🟢",
      accent: "green" as const,
      className: "border-green-500/35 bg-green-500/15 text-green-300",
    };
  }

  if (inMentorList) {
    return {
      label: "ATENÇÃO PARA BRANCO",
      emoji: "🟡",
      accent: "gold" as const,
      className: "border-yellow-500/35 bg-yellow-500/15 text-yellow-300",
    };
  }

  return {
    label: "SÓ OBSERVA",
    emoji: "🔴",
    accent: "red" as const,
    className: "border-red-500/35 bg-red-500/15 text-red-300",
  };
}

function getMinuteDistanceFromNow(
  targetMinute: number,
  currentMinute?: number | null,
) {
  const current = currentMinute ?? 0;

  if (!Number.isFinite(targetMinute)) return 999;

  return targetMinute >= current
    ? targetMinute - current
    : 60 - current + targetMinute;
}

function getProjectedHourForMinute(
  targetMinute: number,
  currentMinute?: number | null,
  currentHour?: number | null,
) {
  if (currentHour === null || currentHour === undefined) return null;

  const current = currentMinute ?? 0;

  return targetMinute >= current ? currentHour : (currentHour + 1) % 24;
}

function getCalculatorMinuteLabel(distance: number) {
  if (distance <= 1) return "ativo agora";
  if (distance <= 5) return "próximo";
  if (distance <= 15) return "janela boa";
  if (distance <= 30) return "aguardando";
  return "longe";
}

function isWhiteResult(spin?: any | null) {
  if (!spin) return false;
  return spin.color === "white" || Number(spin.number) === 0;
}

function getSignalStatusClass(status: string) {
  if (status === "GREEN BRANCO") {
    return "border-white/40 bg-white/15 text-white shadow-[0_0_35px_rgba(255,255,255,0.18)]";
  }

  if (status === "RED") {
    return "border-red-500/40 bg-red-500/15 text-red-300 shadow-[0_0_35px_rgba(239,68,68,0.18)]";
  }

  if (status === "VALIDANDO G1" || status === "VALIDANDO G0") {
    return "border-yellow-500/40 bg-yellow-500/15 text-yellow-300 shadow-[0_0_35px_rgba(234,179,8,0.16)]";
  }

  if (status === "PRÓXIMO") {
    return "border-blue-500/35 bg-blue-500/10 text-blue-300 shadow-[0_0_35px_rgba(59,130,246,0.12)]";
  }

  return "border-white/10 bg-white/[0.035] text-muted-foreground";
}

function getSignalAccent(status: string) {
  if (status === "GREEN BRANCO") return "white" as const;
  if (status === "RED") return "red" as const;
  if (status === "VALIDANDO G1" || status === "VALIDANDO G0") {
    return "gold" as const;
  }
  if (status === "PRÓXIMO") return "blue" as const;
  return "default" as const;
}

function DistributionChart({
  data,
  label,
  maxBuckets,
}: {
  data?: any[];
  label: string;
  maxBuckets: number;
}) {
  if (!data || data.length === 0) {
    return (
      <div className="h-[110px] flex items-center justify-center text-muted-foreground text-xs">
        Sem dados
      </div>
    );
  }

  const maxSpins = Math.max(...data.map((d) => toNumber(d.totalSpins, 0)), 1);

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="text-[10px] font-mono text-muted-foreground flex justify-between uppercase tracking-widest">
        <span>{label}</span>
      </div>

      <div className="h-[145px] flex items-end gap-[1px] md:gap-[2px] w-full">
        {Array.from({ length: maxBuckets }).map((_, i) => {
          const bucket = data.find((d) => Number(d.bucket) === i);
          const totalSpins = toNumber(bucket?.totalSpins, 0);
          const whiteCount = toNumber(bucket?.whiteCount, 0);
          const heightPct = totalSpins ? (totalSpins / maxSpins) * 100 : 0;
          const whiteHeightPct =
            totalSpins > 0 ? (whiteCount / totalSpins) * 100 : 0;

          return (
            <div
              key={i}
              className="relative flex-1 bg-white/5 rounded-t-sm group overflow-hidden"
              title={`Faixa ${i}: ${totalSpins} giros, ${whiteCount} brancos`}
            >
              {bucket && (
                <div
                  className="absolute bottom-0 w-full bg-yellow-500/25 transition-all"
                  style={{ height: `${heightPct}%` }}
                >
                  <div
                    className="absolute bottom-0 w-full bg-yellow-300 shadow-[0_0_12px_rgba(234,179,8,0.45)]"
                    style={{ height: `${whiteHeightPct}%` }}
                  />
                </div>
              )}

              <div className="absolute inset-0 z-10 opacity-0 group-hover:opacity-100 bg-white/10" />
            </div>
          );
        })}
      </div>

      <div className="flex justify-between text-[10px] text-muted-foreground font-mono mt-1">
        <span>0</span>
        <span>{Math.floor(maxBuckets / 2)}</span>
        <span>{maxBuckets - 1}</span>
      </div>
    </div>
  );
}

function ModuleCard({ mod }: { mod: B35Module }) {
  const [open, setOpen] = useState(false);
  const details = (mod.details ?? {}) as Record<string, unknown>;
  const detailEntries = Object.entries(details);

  const borderClass = !mod.active
    ? "border-white/10"
    : mod.strength >= 85
      ? "border-blue-500/60"
      : mod.strength >= 65
        ? "border-green-500/60"
        : "border-yellow-500/60";

  return (
    <Card
      className={`bg-[#080808]/90 ${borderClass} rounded-2xl shadow-[0_0_25px_rgba(0,0,0,0.25)] transition-colors`}
    >
      <CardContent className="p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-black text-sm bg-yellow-500/10 text-yellow-300 border border-yellow-500/20 rounded px-1.5 py-0.5 shrink-0">
              {mod.id}
            </span>
            <span className="font-bold text-xs leading-tight truncate">
              {mod.name}
            </span>
          </div>

          {mod.active ? (
            <Badge className="bg-green-500/15 text-green-400 border-green-500/30 text-[9px] font-mono uppercase shrink-0 gap-1">
              <CheckCircle2 className="h-3 w-3" /> Ativo
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="text-[9px] font-mono uppercase shrink-0 gap-1 text-muted-foreground border-border"
            >
              <Circle className="h-3 w-3" /> Inativo
            </Badge>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground leading-snug">
          {mod.description}
        </p>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            <span>Índice</span>
            <span className={`font-black ${moduleStrengthColor(mod.strength)}`}>
              {mod.strength}/100
            </span>
          </div>

          <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                mod.strength >= 85
                  ? "bg-blue-500"
                  : mod.strength >= 65
                    ? "bg-green-500"
                    : mod.strength >= 50
                      ? "bg-yellow-500"
                      : "bg-muted-foreground"
              }`}
              style={{ width: `${mod.strength}%` }}
            />
          </div>
        </div>

        {detailEntries.length > 0 && (
          <div className="border-t border-border/50 pt-2">
            <button
              onClick={() => setOpen((v) => !v)}
              className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
            >
              {open ? "Ocultar detalhes" : "Ver detalhes"}
            </button>

            {open && (
              <div className="mt-2 font-mono text-[10px] text-muted-foreground whitespace-pre-wrap break-all bg-[#0a0a0a] rounded p-2 max-h-40 overflow-y-auto custom-scrollbar">
                {JSON.stringify(mod.details, null, 2)}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PremiumMiniCard({
  label,
  value,
  detail,
  accent = "default",
}: {
  label: string;
  value: string;
  detail?: string;
  accent?: "default" | "gold" | "green" | "red" | "blue" | "white";
}) {
  const accentClass =
    accent === "gold"
      ? "border-yellow-500/30 bg-yellow-500/10"
      : accent === "green"
        ? "border-green-500/30 bg-green-500/10"
        : accent === "red"
          ? "border-red-500/30 bg-red-500/10"
          : accent === "blue"
            ? "border-blue-500/30 bg-blue-500/10"
            : accent === "white"
              ? "border-white/25 bg-white/10"
              : "border-white/10 bg-white/[0.035]";

  return (
    <div
      className={`rounded-2xl border ${accentClass} px-4 py-3 shadow-[0_0_25px_rgba(0,0,0,0.22)]`}
    >
      <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-widest">
        {label}
      </div>
      <div className="mt-1 text-xl font-black font-mono text-foreground break-words">
        {value}
      </div>
      {detail && (
        <div className="mt-1 text-[10px] text-muted-foreground leading-snug">
          {detail}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<
    | "panel"
    | "list"
    | "calculator"
    | "mentor"
    | "brain"
    | "history"
    | "audit"
    | "b35"
  >("panel");
  const [importJson, setImportJson] = useState("");

  const { data: status, isLoading: loadingStatus } = useGetVipStatus({
    query: {
      queryKey: getGetVipStatusQueryKey(),
      refetchInterval: REFETCH_INTERVAL,
    },
  });

  const { data: stats } = useGetVipStats({
    query: {
      queryKey: getGetVipStatsQueryKey(),
      refetchInterval: REFETCH_INTERVAL,
    },
  });

  const { data: spins } = useListVipSpins(
    { limit: LIVE_HISTORY_LIMIT },
    {
      query: {
        queryKey: getListVipSpinsQueryKey({ limit: LIVE_HISTORY_LIMIT }),
        refetchInterval: REFETCH_INTERVAL,
      },
    },
  );

  const { data: historySpins, isFetching: loadingHistory } = useListVipSpins(
    { limit: FULL_HISTORY_LIMIT },
    {
      query: {
        enabled:
          tab === "history" ||
          tab === "brain" ||
          tab === "list" ||
          tab === "calculator",
        queryKey: getListVipSpinsQueryKey({ limit: FULL_HISTORY_LIMIT }),
        refetchInterval:
          tab === "history" ||
          tab === "brain" ||
          tab === "list" ||
          tab === "calculator"
            ? REFETCH_INTERVAL * 4
            : false,
      },
    },
  );

  const { data: whites } = useListVipWhites(
    { limit: 20 },
    {
      query: {
        queryKey: getListVipWhitesQueryKey({ limit: 20 }),
        refetchInterval: REFETCH_INTERVAL,
      },
    },
  );

  const {
    data: debugStream,
    refetch: fetchDebug,
    isFetching: loadingDebug,
  } = useGetVipDebugStream({
    query: {
      enabled: false,
      queryKey: getGetVipDebugStreamQueryKey(),
    },
  });

  const { refetch: fetchExport, isFetching: loadingExport } = useExportVipSpins(
    {
      query: {
        enabled: false,
        queryKey: getExportVipSpinsQueryKey(),
      },
    },
  );

  const connectStream = useConnectVipStream();
  const disconnectStream = useDisconnectVipStream();
  const importSpins = useImportVipSpins();
  const clearSpins = useClearVipSpins();

  const handleConnect = () => {
    connectStream.mutate(undefined, {
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: getGetVipStatusQueryKey(),
        }),
    });
  };

  const handleDisconnect = () => {
    disconnectStream.mutate(undefined, {
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: getGetVipStatusQueryKey(),
        }),
    });
  };

  const handleImport = () => {
    try {
      const records = JSON.parse(importJson);

      importSpins.mutate(
        { data: { records } },
        {
          onSuccess: () => {
            setImportJson("");
            queryClient.invalidateQueries();
          },
        },
      );
    } catch {
      alert("JSON inválido");
    }
  };

  const handleClear = () => {
    if (confirm("Limpar todos os dados do B35AL VIP?")) {
      clearSpins.mutate(undefined, {
        onSuccess: () => queryClient.invalidateQueries(),
      });
    }
  };

  const handleExport = async () => {
    const result = await fetchExport();

    if (result.data) {
      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(result.data.spins, null, 2));

      const downloadAnchorNode = document.createElement("a");
      downloadAnchorNode.setAttribute("href", dataStr);
      downloadAnchorNode.setAttribute("download", "b35al-vip-giros.json");
      document.body.appendChild(downloadAnchorNode);
      downloadAnchorNode.click();
      downloadAnchorNode.remove();
    }
  };

  const handleDebug = () => {
    fetchDebug();
  };

  const engine = status?.percentageEngine;
  const summary = status?.b35Summary;
  const modules = status?.b35Modules ?? [];

  const statusAny = status as any;
  const engineAny = engine as any;
  const statsAny = stats as any;

  const currentNow = new Date().toISOString();
  const currentMinute = getMinuteFromIso(currentNow);
  const currentHour = getHourFromIso(currentNow);
  const currentQuadrant = getQuadrantFromMinute(currentMinute);
  const nextHour =
    currentHour === null || currentHour === undefined
      ? null
      : (currentHour + 1) % 24;

  const brainInfluence =
    statusAny?.brainInfluence ??
    engineAny?.brainInfluence ??
    statusAny?.percentageEngine?.brainInfluence ??
    {};

  const brainScore = clampStrength(toNumber(brainInfluence?.score, 0));
  const brainConfidence = clampStrength(
    toNumber(brainInfluence?.confidence, 0),
  );
  const brainFinalScore = clampStrength(
    toNumber(brainInfluence?.finalScore, 0),
  );
  const brainLearningScore = clampStrength(
    toNumber(brainInfluence?.learningScore, 0),
  );

  const brainMode = brainInfluence?.mode ?? "conservador";
  const brainMarketMode = brainInfluence?.marketMode ?? "mercado aguardando";
  const brainShouldRelaxRules = Boolean(brainInfluence?.shouldRelaxRules);
  const brainShouldHold = Boolean(brainInfluence?.shouldHold);

  const brainReasons = Array.isArray(brainInfluence?.reasons)
    ? brainInfluence.reasons
    : [];

  const brainAccent =
    brainMode === "agressivo-controlado"
      ? "green"
      : brainMode === "normal"
        ? "gold"
        : "red";

  const brainStatusLabel = brainShouldHold
    ? "CÉREBRO SEGURANDO"
    : brainShouldRelaxRules
      ? "CÉREBRO FLEXIBILIZANDO"
      : brainMode === "agressivo-controlado"
        ? "CÉREBRO ATIVO"
        : brainMode === "normal"
          ? "CÉREBRO NORMAL"
          : "CÉREBRO CONSERVADOR";

  const white3House = statusAny?.white3House ?? engineAny?.white3House ?? {};

  const totalSpins = toNumber(status?.totalSpins ?? statsAny?.totalSpins, 0);
  const whiteCount = toNumber(status?.whiteCount ?? statsAny?.whiteCount, 0);

  const overallWhitePercent =
    toNumber(statsAny?.overallWhitePercent, 0) ||
    (totalSpins > 0 ? (whiteCount / totalSpins) * 100 : 0);

  const currentAbsence = toNumber(statsAny?.currentAbsence, 0);
  const averageGap = toNumber(statsAny?.averageGap, 14);
  const maxGap = toNumber(statsAny?.maxGap ?? statsAny?.maxAbsence, 0);

  const absenceRatio = averageGap > 0 ? currentAbsence / averageGap : 0;
  const absenceScore = clampStrength(30 + absenceRatio * 35);

  const frequencyScore =
    overallWhitePercent > 0
      ? clampStrength(35 + (overallWhitePercent / (100 / 15)) * 30)
      : totalSpins > 0
        ? 35
        : 0;

  const moduleScore = clampStrength(
    toNumber(summary?.averageStrength, 0) +
      Math.min(12, toNumber(summary?.activeModules, 0) * 2),
  );

  const white3Strength = clampStrength(
    firstPositiveNumber(
      statusAny?.white3HouseStrength,
      engineAny?.white3HouseStrength,
      white3House?.strength,
      engineAny?.statisticalStrength,
      frequencyScore * 0.35 + absenceScore * 0.35 + moduleScore * 0.3,
    ),
  );

  const panelScore = clampStrength(
    firstPositiveNumber(
      brainFinalScore,
      engineAny?.statisticalStrength,
      statusAny?.statisticalStrength,
      white3Strength,
      frequencyScore * 0.25 + absenceScore * 0.35 + moduleScore * 0.25 + 10,
    ),
  );

  const white3Casa0 = white3House?.casa0 ?? white3House?.house0 ?? null;
  const white3Casa1 = white3House?.casa1 ?? white3House?.house1 ?? null;
  const white3Casa2 = white3House?.casa2 ?? white3House?.house2 ?? null;

  const liveSpins = spins ?? [];

  const historyRows =
    historySpins && historySpins.length > 0 ? historySpins : liveSpins;

  const historyUsingFallback =
    (!historySpins || historySpins.length === 0) && liveSpins.length > 0;

  const displayedHistoryTotal = Math.max(historyRows.length, totalSpins);

  const displayedHistoryWhiteCount = Math.max(
    historyRows.filter((spin) => spin.color === "white").length,
    whiteCount,
  );

  const historyWhitePercent =
    displayedHistoryTotal > 0
      ? (displayedHistoryWhiteCount / displayedHistoryTotal) * 100
      : 0;

  const universalPullers = [8, 11, 2, 3];

  const nowMs = Date.now();

  const sortedLiveSpins = [...liveSpins].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime();
    const timeB = new Date(b.createdAt).getTime();

    return timeA - timeB;
  });

  const recentWhiteSpins = sortedLiveSpins.filter((spin) => {
    const time = new Date(spin.createdAt).getTime();

    if (!Number.isFinite(time)) return false;

    return spin.color === "white" && nowMs - time <= LIVE_PULLERS_WINDOW_MS;
  });

  const preWhitePullerRecords = recentWhiteSpins
    .map((white) => {
      const whiteIndex = sortedLiveSpins.findIndex(
        (spin) => spin.id === white.id,
      );

      const previousSpin =
        whiteIndex > 0 ? sortedLiveSpins[whiteIndex - 1] : null;

      const previousNumber = Number(previousSpin?.number);

      if (
        !previousSpin ||
        !Number.isFinite(previousNumber) ||
        previousNumber === 0
      ) {
        return null;
      }

      return {
        whiteId: white.id,
        whiteAt: white.createdAt,
        previousId: previousSpin.id,
        previousAt: previousSpin.createdAt,
        number: previousNumber,
      };
    })
    .filter(Boolean) as Array<{
    whiteId: number | string;
    whiteAt: string;
    previousId: number | string;
    previousAt: string;
    number: number;
  }>;

  const pullerCounts = preWhitePullerRecords.reduce<Record<number, number>>(
    (acc, record) => {
      acc[record.number] = (acc[record.number] ?? 0) + 1;

      return acc;
    },
    {},
  );

  const relevantPullers = Object.entries(pullerCounts)
    .map(([number, count]) => ({
      number: Number(number),
      count,
    }))
    .filter((item) => item.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const supporterPullers = Object.entries(pullerCounts)
    .map(([number, count]) => ({
      number: Number(number),
      count,
    }))
    .filter((item) => item.count === 1)
    .sort((a, b) => a.number - b.number)
    .slice(0, 10);

  const universalPullerDetails = universalPullers.map((number) => {
    const count = pullerCounts[number] ?? 0;

    return {
      number,
      count,
      label:
        count >= 2
          ? "relevante"
          : count === 1
            ? "apoio/contexto"
            : "aguardando contexto",
    };
  });

  const currentHourBucket = statsAny?.byHour?.find(
    (item: any) => Number(item.bucket) === currentHour,
  );

  const nextHourBucket = statsAny?.byHour?.find(
    (item: any) => Number(item.bucket) === nextHour,
  );

  const currentMinuteBucket = statsAny?.byMinute?.find(
    (item: any) => Number(item.bucket) === currentMinute,
  );

  const currentHourWhitePercent = toNumber(
    currentHourBucket?.whitePercent,
    currentHourBucket?.totalSpins > 0
      ? (currentHourBucket.whiteCount / currentHourBucket.totalSpins) * 100
      : 0,
  );

  const nextHourWhitePercent = toNumber(
    nextHourBucket?.whitePercent,
    nextHourBucket?.totalSpins > 0
      ? (nextHourBucket.whiteCount / nextHourBucket.totalSpins) * 100
      : 0,
  );

  const currentMinuteWhitePercent = toNumber(
    currentMinuteBucket?.whitePercent,
    currentMinuteBucket?.totalSpins > 0
      ? (currentMinuteBucket.whiteCount / currentMinuteBucket.totalSpins) * 100
      : 0,
  );

  const hourTemperature =
    currentHourWhitePercent >= overallWhitePercent + 1
      ? "horário quente"
      : currentHourWhitePercent > 0 &&
          currentHourWhitePercent <= Math.max(1, overallWhitePercent - 1)
        ? "horário frio"
        : "horário neutro";

  const minuteTemperature =
    currentMinuteWhitePercent >= overallWhitePercent + 1
      ? "minuto quente"
      : currentMinuteWhitePercent > 0 &&
          currentMinuteWhitePercent <= Math.max(1, overallWhitePercent - 1)
        ? "minuto frio"
        : "minuto neutro";

  const nextHourProgression =
    nextHourWhitePercent > currentHourWhitePercent + 0.4
      ? "aquecendo para o próximo horário"
      : nextHourWhitePercent + 0.4 < currentHourWhitePercent
        ? "esfriando no próximo horário"
        : "progressão neutra";

  const minuteBuckets = (statsAny?.byMinute ?? []) as any[];

  const allListMinutes = minuteBuckets
    .map((item) => {
      const minute = Number(item.bucket);
      const total = toNumber(item.totalSpins, 0);
      const whites = toNumber(item.whiteCount, 0);
      const whitePercent =
        toNumber(item.whitePercent, 0) ||
        (total > 0 ? (whites / total) * 100 : 0);

      const currentMinuteSafe = currentMinute ?? 0;
      const distance =
        minute >= currentMinuteSafe
          ? minute - currentMinuteSafe
          : 60 - currentMinuteSafe + minute;

      const projectedHour =
        currentHour === null || currentHour === undefined
          ? null
          : minute >= currentMinuteSafe
            ? currentHour
            : (currentHour + 1) % 24;

      const historicalStrength = clampStrength(
        whitePercent > 0
          ? 35 + (whitePercent / Math.max(overallWhitePercent || 1, 1)) * 28
          : whites > 0
            ? 45
            : 20,
      );

      const liveBoost = clampStrength(
        panelScore * 0.45 +
          absenceScore * 0.25 +
          Math.min(20, relevantPullers.length * 5),
      );

      const finalStrength = clampStrength(
        historicalStrength * 0.58 + liveBoost * 0.42,
      );

      return {
        minute,
        projectedHour,
        distance,
        total,
        whites,
        whitePercent,
        historicalStrength,
        finalStrength,
        status: getListStatusFromDistance(distance),
      };
    })
    .filter((item) => Number.isFinite(item.minute));

  const listMinutes = [...allListMinutes]
    .sort((a, b) => {
      const statusWeight = (status: string) => {
        if (status === "ativo agora") return 0;
        if (status === "próximo") return 1;
        if (status === "aguardando") return 2;
        return 3;
      };

      const statusDiff = statusWeight(a.status) - statusWeight(b.status);

      if (statusDiff !== 0) return statusDiff;

      if (a.distance !== b.distance) return a.distance - b.distance;

      return b.finalStrength - a.finalStrength;
    })
    .slice(0, 12);

  const activeListItem =
    listMinutes.find((item) => item.status === "ativo agora") ??
    listMinutes.find((item) => item.status === "próximo") ??
    null;

  const activeListStrength = activeListItem?.finalStrength ?? 0;

  const listDecisionScore = clampStrength(
    panelScore * 0.55 + activeListStrength * 0.45,
  );

  const listDecisionLabel = getSemaphoreLabel(listDecisionScore);

  const mentorListMinutes = new Set(allListMinutes.map((item) => item.minute));
  const hasActivePreWhitePuller = relevantPullers.length > 0;

  const calculatorWhiteGroups = recentWhiteSpins
    .slice(-10)
    .flatMap((_, startIndex, source) => {
      const group = source.slice(startIndex, startIndex + 3);

      if (group.length !== 3) return [];

      const firstTime = new Date(group[0]?.createdAt ?? "").getTime();
      const lastTime = new Date(
        group[group.length - 1]?.createdAt ?? "",
      ).getTime();

      if (!Number.isFinite(firstTime) || !Number.isFinite(lastTime)) return [];

      const spanMinutes = Math.round((lastTime - firstTime) / 60000);

      if (spanMinutes > 15) return [];

      return [group];
    })
    .slice(-8);

  const calculatorGroupRows = calculatorWhiteGroups
    .map((group, index) => {
      const minutes = group
        .map((spin) => getMinuteFromIso(spin.createdAt))
        .filter((minute): minute is number => minute !== null);

      const firstTime = new Date(group[0]?.createdAt ?? "").getTime();
      const lastTime = new Date(
        group[group.length - 1]?.createdAt ?? "",
      ).getTime();

      const spanMinutes =
        Number.isFinite(firstTime) && Number.isFinite(lastTime)
          ? Math.round((lastTime - firstTime) / 60000)
          : 0;

      const sum = minutes.reduce((acc, minute) => acc + minute, 0);
      const normalized = normalizeWhiteCalcMinute(sum);
      const distance = getMinuteDistanceFromNow(
        normalized.minute,
        currentMinute,
      );
      const projectedHour = getProjectedHourForMinute(
        normalized.minute,
        currentMinute,
        currentHour,
      );

      const inMentorList = mentorListMinutes.has(normalized.minute);
      const status = getCalculatorStatus(inMentorList, hasActivePreWhitePuller);

      return {
        id: `grupo-${index}-${minutes.join("-")}`,
        type: "Grupo de 3 brancos",
        title: `3 brancos dentro de ${spanMinutes} min`,
        source: group.map((spin) => fmtTime(spin.createdAt)).join(" • "),
        calculation: `${minutes.join(" + ")} = ${sum}`,
        normalization: normalized.formula,
        targetMinute: normalized.minute,
        projectedHour,
        distance,
        minuteLabel: getCalculatorMinuteLabel(distance),
        inMentorList,
        hasPuller: hasActivePreWhitePuller,
        status,
        priorityTime: lastTime,
      };
    })
    .filter((row) => Number.isFinite(row.targetMinute));

  const calculatorConfirmedRows = sortedLiveSpins
    .map((spin, index) => {
      const isWhite = isWhiteResult(spin);

      if (!isWhite) return null;

      const previousSpin = index > 0 ? sortedLiveSpins[index - 1] : null;
      const nextSpin =
        index < sortedLiveSpins.length - 1 ? sortedLiveSpins[index + 1] : null;

      const previousNumber = Number(previousSpin?.number);
      const nextNumber = Number(nextSpin?.number);
      const whiteMinute = getMinuteFromIso(spin.createdAt);

      const previousIsWhite = isWhiteResult(previousSpin);
      const nextIsWhite = isWhiteResult(nextSpin);

      if (
        !previousSpin ||
        !nextSpin ||
        whiteMinute === null ||
        !Number.isFinite(previousNumber) ||
        !Number.isFinite(nextNumber) ||
        previousIsWhite ||
        nextIsWhite
      ) {
        return null;
      }

      const sum = previousNumber + whiteMinute + nextNumber;
      const normalized = normalizeWhiteCalcMinute(sum);
      const distance = getMinuteDistanceFromNow(
        normalized.minute,
        currentMinute,
      );
      const projectedHour = getProjectedHourForMinute(
        normalized.minute,
        currentMinute,
        currentHour,
      );

      const inMentorList = mentorListMinutes.has(normalized.minute);
      const hasSpecificPuller =
        (pullerCounts[previousNumber] ?? 0) >= 2 ||
        relevantPullers.some((item) => item.number === previousNumber);

      const status = getCalculatorStatus(
        inMentorList,
        hasSpecificPuller || hasActivePreWhitePuller,
      );

      return {
        id: `confirmado-${spin.id}`,
        type: "Branco confirmado",
        title: `${previousNumber} + minuto ${whiteMinute} + ${nextNumber}`,
        source: `${previousNumber} antes • 0 em ${fmtTime(
          spin.createdAt,
        )} • ${nextNumber} depois`,
        calculation: `${previousNumber} + ${whiteMinute} + ${nextNumber} = ${sum}`,
        normalization: normalized.formula,
        targetMinute: normalized.minute,
        projectedHour,
        distance,
        minuteLabel: getCalculatorMinuteLabel(distance),
        inMentorList,
        hasPuller: hasSpecificPuller || hasActivePreWhitePuller,
        status,
        priorityTime: new Date(spin.createdAt).getTime(),
      };
    })
    .filter(Boolean)
    .slice(-10) as Array<{
    id: string;
    type: string;
    title: string;
    source: string;
    calculation: string;
    normalization: string;
    targetMinute: number;
    projectedHour: number | null;
    distance: number;
    minuteLabel: string;
    inMentorList: boolean;
    hasPuller: boolean;
    status: {
      label: string;
      emoji: string;
      accent: "default" | "gold" | "green" | "red" | "blue" | "white";
      className: string;
    };
    priorityTime: number;
  }>;

  const calculatorRowsRaw = [...calculatorGroupRows, ...calculatorConfirmedRows]
    .filter((row) => row.distance <= 45)
    .sort((a, b) => {
      const strength = (row: any) => {
        if (row.inMentorList && row.hasPuller) return 0;
        if (row.inMentorList) return 1;
        return 2;
      };

      const diff = strength(a) - strength(b);

      if (diff !== 0) return diff;

      if (a.distance !== b.distance) return a.distance - b.distance;

      return b.priorityTime - a.priorityTime;
    });

  const calculatorUniqueMap = new Map<
    string,
    (typeof calculatorRowsRaw)[number]
  >();

  calculatorRowsRaw.forEach((row) => {
    const key = `${row.type}-${row.targetMinute}`;

    if (!calculatorUniqueMap.has(key)) {
      calculatorUniqueMap.set(key, row);
    }
  });

  const whiteCalculatorRows = Array.from(calculatorUniqueMap.values()).slice(
    0,
    12,
  );

  const greenAuditRows = (statusAny?.greenAudit ?? []) as any[];
  const activeGreenSignal = statusAny?.activeGreenSignal;

  const currentGreenValidation = {
    active: Boolean(activeGreenSignal?.active),
    score: toNumber(activeGreenSignal?.score, panelScore),
    startedAt: activeGreenSignal?.startedAt
      ? fmtDateTime(activeGreenSignal.startedAt)
      : fmtDateTime(currentNow),
    window: `até ${GREEN_VALIDATION_HOUSES} casas`,
    currentHouse: toNumber(activeGreenSignal?.currentHouse, 0),
    housesLeft: toNumber(
      activeGreenSignal?.housesLeft,
      GREEN_VALIDATION_HOUSES,
    ),
    status: activeGreenSignal?.status ?? "sem verde ativo no momento",
    reasons: [
      activeGreenSignal?.reason ?? getSemaphoreLabel(panelScore),
      `Casa atual: ${toNumber(
        activeGreenSignal?.currentHouse,
        0,
      )} de ${GREEN_VALIDATION_HOUSES}`,
      `Faltam: ${toNumber(
        activeGreenSignal?.housesLeft,
        GREEN_VALIDATION_HOUSES,
      )} casas`,
      `Ausência: ${currentAbsence} giros`,
      `Quadrante: ${activeGreenSignal?.quadrant ?? currentQuadrant}`,
      `Cérebro: ${brainStatusLabel}`,
      `Modo: ${brainMode}`,
      `Mercado: ${brainMarketMode}`,
      `Lista ativa: ${
        activeListItem
          ? `${String(activeListItem.projectedHour).padStart(2, "0")}:${String(
              activeListItem.minute,
            ).padStart(2, "0")}`
          : "sem faixa ativa"
      }`,
      `Puxadores pré-branco 3h: ${
        relevantPullers.length > 0
          ? relevantPullers
              .map((item) => `${item.number} (${item.count}x)`)
              .join(", ")
          : "sem puxador relevante"
      }`,
    ],
  };

  const b35alLiveSignal = (() => {
    if (!activeListItem) {
      return {
        active: false,
        target: "—",
        status: "AGUARDANDO LISTA",
        stage: "fora da janela",
        currentHouse: "—",
        result: "sem sinal ativo",
        targetSpinCount: 0,
        g0: null as any,
        g1: null as any,
        whiteHit: null as any,
        pullerLabel:
          relevantPullers.length > 0
            ? `${relevantPullers[0].number} (${relevantPullers[0].count}x)`
            : "sem puxador 2x",
        reason: "Nenhuma faixa da Lista B35AL está ativa ou próxima agora.",
      };
    }

    const targetHour =
      activeListItem.projectedHour === null ||
      activeListItem.projectedHour === undefined
        ? currentHour
        : activeListItem.projectedHour;

    const targetMinute = activeListItem.minute;

    if (targetHour === null || targetHour === undefined) {
      return {
        active: true,
        target: "—",
        status: "AGUARDANDO",
        stage: "sem hora atual",
        currentHouse: "—",
        result: "aguardando sincronizar horário do painel",
        targetSpinCount: 0,
        g0: null as any,
        g1: null as any,
        whiteHit: null as any,
        pullerLabel: "aguardando",
        reason:
          "O painel ainda não sincronizou a hora atual para validar o alvo.",
      };
    }

    const target = `${String(targetHour).padStart(2, "0")}:${String(
      targetMinute,
    ).padStart(2, "0")}`;

    const targetSpins = sortedLiveSpins.filter((spin) => {
      const hour = getHourFromIso(spin.createdAt);
      const minute = getMinuteFromIso(spin.createdAt);

      return hour === targetHour && minute === targetMinute;
    });

    const validationSpins = targetSpins.slice(-2);
    const g0 = validationSpins[0] ?? null;
    const g1 = validationSpins[1] ?? null;
    const whiteHit = validationSpins.find(isWhiteResult) ?? null;

    const currentDistance = getMinuteDistanceFromNow(
      targetMinute,
      currentMinute,
    );

    const targetPassed =
      currentHour !== null &&
      targetHour !== null &&
      ((currentHour === targetHour && (currentMinute ?? 0) > targetMinute) ||
        currentDistance > 55);

    let status = "AGUARDANDO";
    let stage = "aguardando horário";
    let currentHouse = "pré-sinal";
    let result = "sem resultado ainda";

    if (whiteHit) {
      status = "GREEN BRANCO";
      stage = whiteHit.id === g0?.id ? "bateu no G0" : "bateu no G1";
      currentHouse = whiteHit.id === g0?.id ? "G0" : "G1";
      result = `branco confirmado às ${fmtTime(whiteHit.createdAt)}`;
    } else if (
      validationSpins.length === 0 &&
      activeListItem.status === "ativo agora"
    ) {
      status = "VALIDANDO G0";
      stage = "aguardando primeira casa";
      currentHouse = "G0";
      result = "aguardando resultado do minuto";
    } else if (validationSpins.length === 1) {
      status = "VALIDANDO G1";
      stage = "primeira casa sem branco";
      currentHouse = "G1";
      result = `${g0?.number ?? "—"} ${getColorName(
        g0?.color ?? "unknown",
      )} no G0`;
    } else if (validationSpins.length >= 2 && !whiteHit) {
      status = "RED";
      stage = "encerrou sem branco";
      currentHouse = "fechado";
      result = `G0 ${g0?.number ?? "—"} / G1 ${g1?.number ?? "—"}`;
    } else if (targetPassed && !whiteHit) {
      status = "RED";
      stage = "horário passou";
      currentHouse = "fechado";
      result = "não confirmou branco na janela";
    } else if (activeListItem.status === "próximo") {
      status = "PRÓXIMO";
      stage = "pré-sinal";
      currentHouse = "aguardando";
      result = `faltam ${activeListItem.distance} min`;
    }

    const pullerLabel =
      relevantPullers.length > 0
        ? relevantPullers
            .slice(0, 3)
            .map((item) => `${item.number} (${item.count}x)`)
            .join(", ")
        : supporterPullers.length > 0
          ? `apoios: ${supporterPullers
              .slice(0, 4)
              .map((item) => item.number)
              .join(", ")}`
          : "sem puxador 3h";

    const reason = [
      `Lista B35AL ${activeListItem.status}`,
      `Alvo ${target}`,
      `Cérebro ${brainStatusLabel}`,
      `Modo ${brainMode}`,
      `Mercado ${brainMarketMode}`,
      `Puxadores ${pullerLabel}`,
    ].join(" • ");

    return {
      active: true,
      target,
      status,
      stage,
      currentHouse,
      result,
      targetSpinCount: validationSpins.length,
      g0,
      g1,
      whiteHit,
      pullerLabel,
      reason,
    };
  })();

  const analysisReasons = [
    <div className="mt-5 rounded-3xl border border-white/20 bg-white/[0.06] p-4 shadow-[0_0_35px_rgba(255,255,255,0.10)]">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-white">
            DNA do Branco Duplo
          </div>

          <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
            ⚪ {doubleWhiteDNA.status}
          </div>

          <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Último branco:{" "}
            <span className="text-white">
              {doubleWhiteDNA.lastWhiteTime}
            </span>{" "}
            • Casa pós-branco:{" "}
            <span className="text-yellow-300">
              {doubleWhiteDNA.house}
            </span>{" "}
            • {doubleWhiteDNA.title}
          </div>

          <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
            {doubleWhiteDNA.decision}
          </div>

          <div className="mt-2 text-[10px] text-muted-foreground leading-relaxed">
            Confirma somente com puxador + Cérebro Adaptativo +
            mercado/lista/calculadora. Nunca confirma só porque saiu
            branco.
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
          <PremiumMiniCard
            label="Score DNA"
            value={`${doubleWhiteDNA.score}/100`}
            detail={doubleWhiteDNA.status}
            accent={
              doubleWhiteDNA.score >= 78
                ? "green"
                : doubleWhiteDNA.score >= 58
                  ? "gold"
                  : "default"
            }
          />

          <PremiumMiniCard
            label="Confiança"
            value={`${doubleWhiteDNA.confidence}/100`}
            detail="força do cérebro"
            accent={
              doubleWhiteDNA.confidence >= 70
                ? "green"
                : doubleWhiteDNA.confidence >= 55
                  ? "gold"
                  : "red"
            }
          />

          <PremiumMiniCard
            label="Casa"
            value={doubleWhiteDNA.house}
            detail="janela até 4 casas"
            accent="blue"
          />

          <PremiumMiniCard
            label="Puxador"
            value={doubleWhiteDNA.puller}
            detail="pré-branco / 3h"
            accent={
              doubleWhiteDNA.puller.includes("sem")
                ? "default"
                : "green"
            }
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-2">
        {doubleWhiteDNA.reasons.slice(0, 6).map((reason, index) => (
          <div
            key={`${reason}-${index}`}
            className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[10px] text-muted-foreground"
          >
            <span className="text-white">●</span> {reason}
          </div>
        ))}
      </div>
    </div>
    currentAbsence > averageGap
      ? `Ausência acima da média: ${currentAbsence} giros contra média ${averageGap.toFixed(
          1,
        )}`
      : `Ausência ainda controlada: ${currentAbsence} giros contra média ${averageGap.toFixed(
          1,
        )}`,
    relevantPullers.length > 0
      ? `Puxadores pré-branco 3h: ${relevantPullers
          .slice(0, 4)
          .map((item) => `${item.number} (${item.count}x)`)
          .join(", ")}`
      : "Nenhuma pedra antecedeu o branco 2x ou mais nas últimas 3h",
    `Cérebro: ${brainStatusLabel} • ${brainScore}/100 • confiança ${brainConfidence}/100`,
    `Sinal B35AL: ${b35alLiveSignal.status} • alvo ${b35alLiveSignal.target} • casa ${b35alLiveSignal.currentHouse}`,
    `Modo de mercado: ${brainMarketMode}`,
    `Hora atual ${currentHour ?? "—"}h em leitura: ${hourTemperature}`,
    `Próxima hora ${nextHour ?? "—"}h: ${nextHourProgression}`,
    `Minuto atual ${currentMinute ?? "—"} em leitura: ${minuteTemperature}`,
    `Quadrante atual: ${currentQuadrant}`,
  ];

  if (loadingStatus && !status) {
    return (
      <div className="min-h-screen bg-[#030303] text-foreground p-8 flex flex-col gap-6">
        <Skeleton className="h-20 w-full bg-card" />

        <div className="grid grid-cols-12 gap-6">
          <Skeleton className="h-[400px] col-span-8 bg-card" />
          <Skeleton className="h-[400px] col-span-4 bg-card" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#030303] text-foreground p-4 md:p-6 font-sans antialiased overflow-x-hidden">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-32 -left-24 h-96 w-96 rounded-full bg-yellow-500/15 blur-3xl" />
        <div className="absolute top-20 right-0 h-[28rem] w-[28rem] rounded-full bg-yellow-700/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-96 w-96 rounded-full bg-white/5 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(245,197,66,0.08),transparent_35%),linear-gradient(180deg,rgba(255,255,255,0.025),transparent_40%)]" />
      </div>

      <div className="relative z-10">
        <header className="mb-5 rounded-[2rem] border border-yellow-500/30 bg-gradient-to-r from-[#030303] via-[#11100b] to-[#050505] p-4 shadow-[0_0_75px_rgba(234,179,8,0.16)] backdrop-blur overflow-hidden relative">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(234,179,8,0.18),transparent_34%),radial-gradient(circle_at_top_right,rgba(245,197,66,0.10),transparent_30%)]" />

          <div className="relative z-10 flex flex-col gap-4">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 shrink-0 rounded-2xl border border-yellow-500/50 bg-yellow-500/10 shadow-[0_0_35px_rgba(234,179,8,0.28)] flex items-center justify-center">
                  <div className="absolute inset-1 rounded-xl border border-yellow-500/25" />

                  <div className="relative text-center leading-none">
                    <div className="text-lg">👑</div>
                    <div className="mt-1 font-mono text-sm font-black text-yellow-400">
                      B35
                    </div>
                  </div>
                </div>

                <div>
                  <h1 className="text-2xl md:text-3xl font-black tracking-tight uppercase font-mono bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                    B35AL VIP ANALYTICS
                  </h1>

                  <p className="text-sm md:text-base text-yellow-300 mt-1 font-semibold">
                    Betou Double VIP — Painel Premium do Branco
                  </p>

                  <p className="text-[11px] text-muted-foreground mt-1 font-mono uppercase tracking-widest">
                    Semáforo • Cérebro Adaptativo • Lista B35AL • Calculadora •
                    Histórico 300 • Horário de Brasília • Monitoramento 24h
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-yellow-500/40 bg-yellow-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-yellow-300 shadow-[0_0_18px_rgba(234,179,8,0.18)]">
                      Premium v5.1
                    </span>

                    <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-green-300">
                      Betou VIP
                    </span>

                    <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-blue-300">
                      Cérebro Adaptativo
                    </span>

                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-muted-foreground">
                      Base 10K + fallback 300
                    </span>

                    <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-blue-300">
                      Auditoria +3 casas
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <PremiumMiniCard
                  label="Horário de Brasília"
                  value={fmtTime(currentNow)}
                  detail={fmtDate(currentNow)}
                  accent="blue"
                />

                <PremiumMiniCard
                  label="Conexão 24h"
                  value={
                    status?.connected
                      ? "CONECTADO"
                      : status?.connecting
                        ? "CONECTANDO"
                        : "DESCONECTADO"
                  }
                  detail={
                    status?.connected
                      ? "monitoramento ativo"
                      : "aguardando conexão"
                  }
                  accent={status?.connected ? "green" : "red"}
                />

                <PremiumMiniCard
                  label="Cérebro"
                  value={brainStatusLabel}
                  detail={`${brainScore}/100 • ${brainMode}`}
                  accent={brainAccent as any}
                />

                <PremiumMiniCard
                  label="Total de brancos"
                  value={fmtNumber(status?.whiteCount)}
                  detail={`freq. ${fmtPercent(overallWhitePercent)}`}
                  accent="white"
                />
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Fonte: Betou / Double VIP
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Fuso: Horário de Brasília
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Atualização: {REFETCH_INTERVAL / 1000}s
                </span>

                <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-yellow-300">
                  Ao vivo: {LIVE_HISTORY_LIMIT} giros
                </span>

                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-300">
                  Mercado: {brainMarketMode}
                </span>

                <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-green-300">
                  Verde: valida até +{GREEN_VALIDATION_HOUSES} casas
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {status?.connected ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={handleDisconnect}
                    disabled={disconnectStream.isPending}
                    className="h-10 rounded-xl font-mono text-xs font-black shadow-[0_0_22px_rgba(239,68,68,0.25)]"
                  >
                    <Square className="h-3.5 w-3.5 mr-2" /> DESCONECTAR
                  </Button>
                ) : (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleConnect}
                    disabled={connectStream.isPending}
                    className="h-10 rounded-xl font-mono text-xs font-black bg-green-600 text-white hover:bg-green-500 shadow-[0_0_22px_rgba(34,197,94,0.28)]"
                  >
                    <Play className="h-3.5 w-3.5 mr-2" /> CONECTAR
                  </Button>
                )}

                <Dialog>
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10 rounded-xl bg-yellow-500/10 border-yellow-500/30 text-yellow-300 hover:bg-yellow-500/20 font-mono text-xs font-black"
                    >
                      <Terminal className="h-4 w-4 mr-2" />
                      TERMINAL
                    </Button>
                  </DialogTrigger>

                  <DialogContent className="sm:max-w-[700px] bg-card border-border shadow-2xl">
                    <DialogHeader>
                      <DialogTitle className="font-mono uppercase tracking-wider text-sm">
                        Terminal do Sistema
                      </DialogTitle>
                    </DialogHeader>

                    <div className="grid gap-6 py-4">
                      <div className="flex gap-2 border-b border-border/50 pb-6">
                        <Button
                          variant="outline"
                          className="flex-1 font-mono text-xs"
                          onClick={handleExport}
                          disabled={loadingExport}
                        >
                          {loadingExport ? (
                            <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4 mr-2" />
                          )}
                          EXPORTAR JSON
                        </Button>

                        <Button
                          variant="outline"
                          className="flex-1 font-mono text-xs"
                          onClick={handleDebug}
                          disabled={loadingDebug}
                        >
                          {loadingDebug ? (
                            <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <Eye className="h-4 w-4 mr-2" />
                          )}
                          DIAGNÓSTICO
                        </Button>

                        <Button
                          variant="destructive"
                          className="flex-1 font-mono text-xs"
                          onClick={handleClear}
                          disabled={clearSpins.isPending}
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> LIMPAR DADOS
                        </Button>
                      </div>

                      <div className="flex flex-col gap-2">
                        <h4 className="text-xs font-semibold font-mono text-muted-foreground uppercase">
                          Importar JSON
                        </h4>

                        <Textarea
                          value={importJson}
                          onChange={(e) => setImportJson(e.target.value)}
                          placeholder='[{"number": 0, "createdAt": "2026-07-03T17:46:26.231175+00:00"}]'
                          className="font-mono text-xs h-32 bg-[#0a0a0a] border-border text-green-400"
                        />

                        <Button
                          size="sm"
                          onClick={handleImport}
                          disabled={importSpins.isPending || !importJson}
                          className="w-fit font-mono text-xs"
                        >
                          <Upload className="h-4 w-4 mr-2" /> EXECUTAR
                          IMPORTAÇÃO
                        </Button>
                      </div>

                      {debugStream && (
                        <div className="flex flex-col gap-2 bg-[#0a0a0a] p-3 rounded-md border border-border">
                          <h4 className="text-xs font-semibold font-mono text-muted-foreground uppercase flex items-center justify-between">
                            Saída de Diagnóstico
                            <span
                              className={
                                debugStream.ok
                                  ? "text-green-500"
                                  : "text-red-500"
                              }
                            >
                              {debugStream.ok ? "OK" : "ERRO"}
                            </span>
                          </h4>

                          <div className="font-mono text-[10px] text-muted-foreground whitespace-pre-wrap break-all max-h-40 overflow-y-auto custom-scrollbar">
                            {JSON.stringify(debugStream, null, 2)}
                          </div>
                        </div>
                      )}
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </div>
        </header>

        <Card className="mb-5 overflow-hidden rounded-[2rem] border border-yellow-500/30 bg-gradient-to-br from-[#12100a] via-[#070707] to-[#030303] shadow-[0_0_65px_rgba(234,179,8,0.14)]">
          <CardContent className="p-4 md:p-5">
            <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-4">
              <div
                className={`rounded-3xl border p-5 ${getSemaphoreClass(
                  panelScore,
                )}`}
              >
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-muted-foreground">
                      Semáforo do Branco
                    </div>

                    <h2 className="mt-2 text-3xl md:text-5xl font-black font-mono uppercase tracking-tight">
                      {getSemaphoreEmoji(panelScore)}{" "}
                      {getSemaphoreLabel(panelScore)}
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-2xl">
                      {getMarketTemperature(panelScore)}. O semáforo agora
                      recebe influência do Cérebro Adaptativo, cruzando
                      ausência, frequência, Lista B35AL, puxadores pré-branco,
                      quadrante, mercado atual, auditoria de verdes e
                      aprendizado recente.
                    </p>
                  </div>

                  <div className="rounded-[2rem] border border-white/15 bg-black/35 p-5 text-center min-w-[170px]">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                      Índice B35AL
                    </div>

                    <div className="mt-1 text-5xl font-black font-mono text-white">
                      {panelScore}
                    </div>

                    <div className="text-xs text-muted-foreground">/100</div>
                  </div>
                </div>

                {currentGreenValidation.active && (
                  <div className="mt-5 rounded-3xl border border-green-500/35 bg-green-500/15 p-4 shadow-[0_0_35px_rgba(34,197,94,0.18)]">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                      <div>
                        <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-green-300">
                          Verde ativo em validação
                        </div>

                        <div className="mt-1 text-2xl font-black font-mono text-green-300">
                          🟢 CASA {currentGreenValidation.currentHouse}/
                          {GREEN_VALIDATION_HOUSES}
                        </div>

                        <div className="mt-1 text-xs text-muted-foreground">
                          {currentGreenValidation.status}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 min-w-[260px]">
                        <PremiumMiniCard
                          label="Casa atual"
                          value={`${currentGreenValidation.currentHouse}/${GREEN_VALIDATION_HOUSES}`}
                          detail={
                            currentGreenValidation.currentHouse === 0
                              ? "aguardando casa 1"
                              : `validando casa ${currentGreenValidation.currentHouse}`
                          }
                          accent="blue"
                        />

                        <PremiumMiniCard
                          label="Restam"
                          value={`${currentGreenValidation.housesLeft}`}
                          detail="casas para fechar"
                          accent="gold"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-5 rounded-3xl border border-blue-500/30 bg-blue-500/10 p-4 shadow-[0_0_35px_rgba(59,130,246,0.12)]">
                  <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-blue-300">
                        Cérebro Adaptativo
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        🧠 {brainStatusLabel}
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Modo:{" "}
                        <span className="text-yellow-300">{brainMode}</span> •
                        Mercado:{" "}
                        <span className="text-blue-300">{brainMarketMode}</span>
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                        {brainShouldHold
                          ? "O cérebro está segurando o verde porque a confirmação recente ainda está fraca."
                          : brainShouldRelaxRules
                            ? "O cérebro autorizou flexibilizar a regra fixa porque o mercado mudou e existe confluência adaptativa."
                            : "O cérebro está influenciando o semáforo sem soltar verde falso."}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
                      <PremiumMiniCard
                        label="Cérebro"
                        value={`${brainScore}/100`}
                        detail="leitura adaptativa"
                        accent={brainAccent as any}
                      />

                      <PremiumMiniCard
                        label="Confiança"
                        value={`${brainConfidence}/100`}
                        detail="segurança da leitura"
                        accent="blue"
                      />

                      <PremiumMiniCard
                        label="Score final"
                        value={`${panelScore}/100`}
                        detail="impacto no semáforo"
                        accent="gold"
                      />

                      <PremiumMiniCard
                        label="Aprendizado"
                        value={`${brainLearningScore}/100`}
                        detail="auditoria verde"
                        accent="green"
                      />
                    </div>
                  </div>
                </div>

                <div
                  className={`mt-5 rounded-3xl border p-4 ${getSignalStatusClass(
                    b35alLiveSignal.status,
                  )}`}
                >
                  <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.28em]">
                        Sinal B35AL ao vivo
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        🎯 {b35alLiveSignal.status}
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Alvo:{" "}
                        <span className="text-yellow-300">
                          {b35alLiveSignal.target}
                        </span>{" "}
                        • Casa:{" "}
                        <span className="text-blue-300">
                          {b35alLiveSignal.currentHouse}
                        </span>{" "}
                        • {b35alLiveSignal.stage}
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                        {b35alLiveSignal.result}
                      </div>

                      <div className="mt-2 text-[10px] text-muted-foreground leading-relaxed">
                        {b35alLiveSignal.reason}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
                      <PremiumMiniCard
                        label="Alvo"
                        value={b35alLiveSignal.target}
                        detail={
                          activeListItem
                            ? activeListItem.status
                            : "sem faixa ativa"
                        }
                        accent={getSignalAccent(b35alLiveSignal.status)}
                      />

                      <PremiumMiniCard
                        label="Casa"
                        value={String(b35alLiveSignal.currentHouse)}
                        detail={b35alLiveSignal.stage}
                        accent="blue"
                      />

                      <PremiumMiniCard
                        label="G0/G1"
                        value={`${b35alLiveSignal.targetSpinCount}/2`}
                        detail={
                          b35alLiveSignal.g0
                            ? `G0: ${b35alLiveSignal.g0.number}`
                            : "aguardando G0"
                        }
                        accent="gold"
                      />

                      <PremiumMiniCard
                        label="Puxador 3h"
                        value={
                          relevantPullers.length > 0
                            ? String(relevantPullers[0].number)
                            : "—"
                        }
                        detail={b35alLiveSignal.pullerLabel}
                        accent={
                          relevantPullers.length > 0 ? "green" : "default"
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-2">
                  {analysisReasons.slice(0, 4).map((reason, index) => (
                    <div
                      key={`${reason}-${index}`}
                      className="rounded-2xl border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-muted-foreground"
                    >
                      <span className="text-yellow-300">●</span> {reason}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <PremiumMiniCard
                  label="Ausência atual"
                  value={fmtNumber(currentAbsence)}
                  detail={`média ${averageGap.toFixed(1)} | máx. ${fmtNumber(
                    maxGap,
                  )}`}
                  accent="gold"
                />

                <PremiumMiniCard
                  label="Frequência branco"
                  value={fmtPercent(overallWhitePercent)}
                  detail={`${fmtNumber(whiteCount)} brancos`}
                  accent="white"
                />

                <PremiumMiniCard
                  label="Modo cérebro"
                  value={brainMode}
                  detail={brainStatusLabel}
                  accent={brainAccent as any}
                />

                <PremiumMiniCard
                  label="Mercado"
                  value={brainMarketMode}
                  detail={`${brainConfidence}/100 confiança`}
                  accent="blue"
                />

                <PremiumMiniCard
                  label="Lista B35AL"
                  value={activeListItem ? activeListItem.status : "aguardando"}
                  detail={
                    activeListItem
                      ? `${String(activeListItem.projectedHour).padStart(
                          2,
                          "0",
                        )}:${String(activeListItem.minute).padStart(2, "0")}`
                      : "sem faixa ativa"
                  }
                  accent={activeListItem ? "gold" : "default"}
                />

                <PremiumMiniCard
                  label="Puxadores 3h"
                  value={fmtNumber(relevantPullers.length)}
                  detail={`${supporterPullers.length} apoios/contextos`}
                  accent="green"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center gap-1 mb-6 border-b border-yellow-500/20 rounded-2xl bg-white/[0.025] px-2 pt-2 overflow-x-auto">
          <button
            onClick={() => setTab("panel")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "panel"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayoutGrid className="h-4 w-4" /> Painel
          </button>

          <button
            onClick={() => setTab("list")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "list"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <ListChecks className="h-4 w-4" /> Lista B35AL
          </button>

          <button
            onClick={() => setTab("calculator")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "calculator"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Calculator className="h-4 w-4" /> Calculadora do Branco
          </button>

          <button
            onClick={() => setTab("mentor")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "mentor"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Activity className="h-4 w-4" /> Análise Mentor
          </button>

          <button
            onClick={() => setTab("brain")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "brain"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Diamond className="h-4 w-4" /> Cérebro B35AL
          </button>

          <button
            onClick={() => setTab("history")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "history"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Eye className="h-4 w-4" /> Histórico 10K
          </button>

          <button
            onClick={() => setTab("audit")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "audit"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <ShieldCheck className="h-4 w-4" /> Auditoria Verde
          </button>

          <button
            onClick={() => setTab("b35")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap ${
              tab === "b35"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Boxes className="h-4 w-4" /> Motor Estatístico
          </button>
        </div>

        {tab === "panel" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <div className="xl:col-span-8 flex flex-col gap-4 lg:gap-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
                <Card className="border-yellow-500/30 bg-gradient-to-br from-[#11100b] via-card to-[#050505] lg:col-span-1 shadow-[0_0_28px_rgba(234,179,8,0.10)] rounded-3xl">
                  <CardContent className="p-5 flex flex-col justify-between h-full min-h-[150px]">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                        Índice Adaptativo
                      </p>
                      <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                        B35AL
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <div
                        className={`h-14 w-14 rounded-full flex items-center justify-center shrink-0 ${getSemaphoreClass(
                          panelScore,
                        )} transition-all duration-500`}
                      >
                        {panelScore >= 75 ? (
                          <Diamond className="h-6 w-6 fill-current" />
                        ) : (
                          <AlertTriangle className="h-6 w-6" />
                        )}
                      </div>

                      <div className="overflow-hidden">
                        <h2 className="text-3xl font-black font-mono leading-tight">
                          {panelScore}
                          <span className="text-sm text-muted-foreground">
                            /100
                          </span>
                        </h2>
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-tight mt-1">
                          {getSemaphoreLabel(panelScore)}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-2 gap-4 lg:col-span-2">
                  <Card className="border-border bg-card shadow-sm rounded-3xl">
                    <CardContent className="p-4 flex flex-col justify-center h-full">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                        Frequência do Branco
                      </p>
                      <p className="text-3xl font-black font-mono text-yellow-300">
                        {fmtPercent(overallWhitePercent)}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="border-border bg-card shadow-sm relative overflow-hidden rounded-3xl">
                    <div
                      className={`absolute inset-0 bg-yellow-400/5 transition-opacity duration-1000 ${
                        currentAbsence > averageGap
                          ? "opacity-100"
                          : "opacity-0"
                      }`}
                    />
                    <CardContent className="p-4 flex flex-col justify-center h-full relative z-10">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                        Ausência Atual
                      </p>

                      <div className="flex items-baseline gap-2">
                        <p className="text-3xl font-black font-mono text-foreground">
                          {currentAbsence}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground">
                          média: {averageGap.toFixed(1)}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>

              <Card className="border-blue-500/20 bg-gradient-to-br from-[#071018] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(59,130,246,0.10)] rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-blue-500/20">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-blue-300 font-mono flex items-center justify-between">
                    <span>Cérebro Adaptativo — Influência no Semáforo</span>
                    <span className="text-[10px] text-muted-foreground">
                      {brainStatusLabel}
                    </span>
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <PremiumMiniCard
                      label="Cérebro"
                      value={`${brainScore}/100`}
                      detail={brainMode}
                      accent={brainAccent as any}
                    />

                    <PremiumMiniCard
                      label="Confiança"
                      value={`${brainConfidence}/100`}
                      detail="segurança"
                      accent="blue"
                    />

                    <PremiumMiniCard
                      label="Aprendizado"
                      value={`${brainLearningScore}/100`}
                      detail="auditoria"
                      accent="green"
                    />

                    <PremiumMiniCard
                      label="Mercado"
                      value={brainMarketMode}
                      detail="modo atual"
                      accent="gold"
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {(brainReasons.length > 0
                      ? brainReasons.slice(0, 6)
                      : analysisReasons.slice(0, 6)
                    ).map((reason: string, index: number) => (
                      <div
                        key={`${reason}-${index}`}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                      >
                        <span className="text-blue-300">●</span> {reason}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-yellow-500/20 bg-gradient-to-br from-[#0d0d0f] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(234,179,8,0.08)] rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-yellow-500/20">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-yellow-300 font-mono flex items-center justify-between">
                    <span>Histórico Ao Vivo — Últimos 300 Giros</span>
                    <span className="text-[10px] text-muted-foreground">
                      número • hora:minuto:segundo • minuto
                    </span>
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="flex flex-wrap gap-x-[4px] gap-y-2 md:gap-x-1.5 md:gap-y-2 h-[285px] overflow-y-auto content-start items-start pr-2 custom-scrollbar">
                    {liveSpins.map((spin, i) => {
                      const minute = getMinuteFromIso(spin.createdAt);

                      return (
                        <div
                          key={`${spin.id}-${i}`}
                          className="flex flex-col items-center gap-1"
                          title={`Giro #${spin.id} - ${getColorName(
                            spin.color,
                          )} - ${fmtDateTime(spin.createdAt)} - minuto ${
                            minute ?? "—"
                          }`}
                        >
                          <div
                            className={`flex items-center justify-center h-8 w-8 md:h-9 md:w-9 rounded-[7px] font-mono text-xs md:text-sm font-black transition-all duration-300 ${getChipColor(
                              spin.color,
                            )} ${
                              i === 0
                                ? "ring-2 ring-yellow-400/80 ring-offset-2 ring-offset-background animate-pulse shadow-md z-10 scale-110 md:scale-100"
                                : ""
                            }`}
                          >
                            {spin.number}
                          </div>

                          <span className="text-[8px] leading-none font-mono text-muted-foreground">
                            {fmtTime(spin.createdAt)}
                          </span>

                          <span className="text-[8px] leading-none font-mono text-yellow-300">
                            m{minute ?? "—"}
                          </span>
                        </div>
                      );
                    })}

                    {!liveSpins.length && (
                      <p className="text-muted-foreground text-xs w-full text-center py-8 font-mono">
                        AGUARDANDO DADOS...
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
                <Card className="border-border bg-card shadow-sm rounded-3xl">
                  <CardContent className="p-4 pt-5">
                    <DistributionChart
                      data={stats?.byHour}
                      label="Comportamento por hora — Brasília"
                      maxBuckets={24}
                    />
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-sm rounded-3xl">
                  <CardContent className="p-4 pt-5">
                    <DistributionChart
                      data={stats?.byMinute}
                      label="Comportamento por minuto — Brasília"
                      maxBuckets={60}
                    />
                  </CardContent>
                </Card>
              </div>
            </div>

            <div className="xl:col-span-4 flex flex-col gap-4 lg:gap-6">
              <Card className="border-border bg-card shadow-sm rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                    Branco em até 3 Casas
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="flex items-center gap-4 mb-4">
                    <div
                      className={`h-12 w-12 rounded-full flex items-center justify-center shrink-0 ${getWhite3Color(
                        white3Strength,
                      )}`}
                    >
                      {white3Strength >= 85 ? (
                        <Diamond className="h-5 w-5 fill-white" />
                      ) : (
                        <AlertTriangle className="h-5 w-5" />
                      )}
                    </div>

                    <div>
                      <div className="text-2xl font-black font-mono">
                        {white3Strength}
                        <span className="text-sm text-muted-foreground">
                          /100
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {getWhite3Label(white3Strength)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[10px] text-muted-foreground font-mono uppercase">
                        Casa 0
                      </div>
                      <div className="text-lg font-black font-mono">
                        {fmtHouseValue(white3Casa0)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[10px] text-muted-foreground font-mono uppercase">
                        Casa +1
                      </div>
                      <div className="text-lg font-black font-mono">
                        {fmtHouseValue(white3Casa1)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[10px] text-muted-foreground font-mono uppercase">
                        Casa +2
                      </div>
                      <div className="text-lg font-black font-mono">
                        {fmtHouseValue(white3Casa2)}
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-muted-foreground mt-3 leading-relaxed">
                    Leitura estatística descritiva da janela Casa 0, Casa +1 e
                    Casa +2.
                  </p>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-sm rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                    Quadrantes Q1/Q2/Q3/Q4
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4 flex flex-col gap-4">
                  {stats?.quadrants?.map((quad) => (
                    <div key={quad.quadrant} className="group">
                      <div className="flex justify-between text-[10px] font-mono mb-1.5 uppercase">
                        <span className="font-bold text-muted-foreground group-hover:text-foreground transition-colors">
                          {quad.label}
                        </span>
                        <span className="text-muted-foreground">
                          <span className="text-foreground font-bold">
                            {quad.whitePercent.toFixed(1)}%
                          </span>{" "}
                          ({quad.whiteCount})
                        </span>
                      </div>

                      <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            quad.whitePercent > overallWhitePercent
                              ? "bg-yellow-400"
                              : "bg-muted-foreground"
                          }`}
                          style={{
                            width: `${Math.min(quad.whitePercent * 4, 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}

                  {!stats?.quadrants?.length && (
                    <p className="text-xs text-muted-foreground font-mono">
                      Sem quadrantes carregados.
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-sm flex-1 flex flex-col rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50 shrink-0">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                    Últimos Brancos
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-0 flex-1 overflow-hidden relative min-h-[220px]">
                  <div className="absolute inset-0 overflow-y-auto custom-scrollbar p-2">
                    <div className="flex flex-col gap-1">
                      {whites?.map((white) => (
                        <div
                          key={white.id}
                          className="flex items-center justify-between p-2 rounded bg-white/5 hover:bg-white/10 transition-colors border border-transparent hover:border-white/10"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-7 w-7 rounded bg-white text-black flex items-center justify-center font-bold font-mono text-xs shadow-[0_0_10px_rgba(255,255,255,0.5)] border border-yellow-300">
                              {white.number}
                            </div>

                            <div className="flex flex-col">
                              <span className="text-[10px] font-mono text-muted-foreground uppercase">
                                {fmtDate(white.createdAt)}
                              </span>
                              <span className="text-xs font-mono font-bold">
                                {fmtTime(white.createdAt)}
                              </span>
                            </div>
                          </div>

                          <Badge
                            variant="outline"
                            className="text-[9px] font-mono uppercase bg-black/20 text-muted-foreground border-border"
                          >
                            ID: {white.id}
                          </Badge>
                        </div>
                      ))}

                      {!whites?.length && (
                        <div className="h-full w-full flex items-center justify-center p-8">
                          <p className="text-xs text-muted-foreground font-mono">
                            NENHUM BRANCO REGISTRADO
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : tab === "list" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <Card className="xl:col-span-4 rounded-3xl border-yellow-500/30 bg-gradient-to-br from-[#151107] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(234,179,8,0.14)]">
              <CardContent className="p-5">
                <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                  Lista B35AL
                </div>

                <h2 className="mt-2 text-3xl font-black font-mono uppercase bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                  Próxima Janela
                </h2>

                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  A lista usa a base histórica para marcar zonas quentes. A
                  força final só é liberada quando o mercado ao vivo confirma.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <PremiumMiniCard
                    label="Hora atual"
                    value={`${currentHour ?? "—"}h`}
                    detail={hourTemperature}
                    accent="blue"
                  />

                  <PremiumMiniCard
                    label="Próxima hora"
                    value={`${nextHour ?? "—"}h`}
                    detail={nextHourProgression}
                    accent="gold"
                  />

                  <PremiumMiniCard
                    label="Decisão lista"
                    value={listDecisionLabel}
                    detail={`${listDecisionScore}/100`}
                    accent={
                      listDecisionScore >= 75
                        ? "green"
                        : listDecisionScore >= 55
                          ? "gold"
                          : "red"
                    }
                  />

                  <PremiumMiniCard
                    label="Cérebro"
                    value={brainMode}
                    detail={brainStatusLabel}
                    accent={brainAccent as any}
                  />
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                    Regra da lista
                  </div>

                  <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
                    Histórico 10K encontra o horário quente. O horário atual
                    aproxima a faixa. O mercado ao vivo de 300 giros, o cérebro
                    adaptativo e os puxadores pré-branco de 3h liberam ou
                    seguram a força.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-8 rounded-3xl border-border bg-card shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between">
                  <span>Lista B35AL — horários/faixas de observação</span>
                  <span className="text-yellow-300">
                    {listMinutes.length} faixas
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {listMinutes.map((item) => (
                    <div
                      key={`${item.projectedHour}-${item.minute}`}
                      className={`rounded-2xl border p-4 ${getListStatusClass(
                        item.status,
                      )}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                            Faixa
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-white">
                            {String(item.projectedHour).padStart(2, "0")}:
                            {String(item.minute).padStart(2, "0")}
                          </div>

                          <div className="mt-1 text-[10px] font-mono uppercase tracking-widest">
                            {item.status}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                            Força
                          </div>

                          <div className="mt-1 text-2xl font-black font-mono">
                            {item.finalStrength}
                          </div>

                          <div className="text-[10px] text-muted-foreground">
                            /100
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2">
                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-muted-foreground font-mono uppercase">
                            Histórico
                          </div>
                          <div className="text-sm font-black font-mono">
                            {item.historicalStrength}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-muted-foreground font-mono uppercase">
                            Brancos
                          </div>
                          <div className="text-sm font-black font-mono">
                            {item.whites}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-muted-foreground font-mono uppercase">
                            Freq.
                          </div>
                          <div className="text-sm font-black font-mono">
                            {fmtPercent(item.whitePercent, 1)}
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 text-[10px] text-muted-foreground leading-relaxed">
                        Distância do minuto atual: {item.distance} min. A lista
                        marca observação; a força final depende do fluxo ao vivo
                        e da influência do cérebro.
                      </p>
                    </div>
                  ))}

                  {!listMinutes.length && (
                    <div className="md:col-span-2 p-8 text-center text-xs text-muted-foreground font-mono">
                      LISTA AINDA SEM DADOS. AGUARDANDO HISTÓRICO OU ESTATÍSTICA
                      POR MINUTO.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : tab === "calculator" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <Card className="xl:col-span-4 rounded-3xl border-yellow-500/30 bg-gradient-to-br from-[#151107] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(234,179,8,0.14)]">
              <CardContent className="p-5">
                <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                  Calculadora do Branco
                </div>

                <h2 className="mt-2 text-3xl font-black font-mono uppercase bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                  Progressão Automática
                </h2>

                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  A calculadora usa o histórico ao vivo, os brancos recentes, a
                  Lista B35AL e os puxadores pré-branco das últimas 3h para
                  gerar minutos-alvo.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <PremiumMiniCard
                    label="Cálculos gerados"
                    value={fmtNumber(whiteCalculatorRows.length)}
                    detail="lista interna sem duplicar"
                    accent="gold"
                  />

                  <PremiumMiniCard
                    label="Brancos 3h"
                    value={fmtNumber(recentWhiteSpins.length)}
                    detail="base da progressão"
                    accent="white"
                  />

                  <PremiumMiniCard
                    label="Cérebro"
                    value={`${brainScore}/100`}
                    detail={brainStatusLabel}
                    accent={brainAccent as any}
                  />

                  <PremiumMiniCard
                    label="Lista B35AL"
                    value={fmtNumber(allListMinutes.length)}
                    detail="minutos analisados"
                    accent="blue"
                  />
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                    Regras da calculadora
                  </div>

                  <div className="mt-3 flex flex-col gap-2 text-[11px] text-muted-foreground leading-relaxed">
                    <div>
                      <span className="text-yellow-300">1.</span> Grupo de 3
                      brancos dentro de 15 minutos: soma os minutos e normaliza.
                    </div>

                    <div>
                      <span className="text-yellow-300">2.</span> Branco
                      confirmado: pedra antes + minuto do branco + pedra depois.
                    </div>

                    <div>
                      <span className="text-red-300">Filtro novo:</span> branco
                      duplo/triplo não entra como pedra antes ou depois.
                    </div>

                    <div>
                      <span className="text-green-300">Verde:</span> cálculo +
                      Lista B35AL + puxador pré-branco 3h + cérebro adaptativo.
                    </div>

                    <div>
                      <span className="text-blue-300">Filtro:</span> prioriza
                      minuto atual/próximo e remove cálculo duplicado.
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-8 rounded-3xl border-border bg-card shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between">
                  <span>Lista gerada pela Calculadora</span>
                  <span className="text-yellow-300">
                    Progressão + Lista + Puxador + Cérebro
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {whiteCalculatorRows.map((row) => (
                    <div
                      key={row.id}
                      className={`rounded-2xl border p-4 ${row.status.className}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                            {row.type}
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-white">
                            Minuto {String(row.targetMinute).padStart(2, "0")}
                          </div>

                          <div className="mt-1 text-[10px] font-mono uppercase tracking-widest">
                            {row.status.emoji} {row.status.label}
                          </div>

                          <div className="mt-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                            {row.projectedHour !== null
                              ? `${String(row.projectedHour).padStart(
                                  2,
                                  "0",
                                )}:${String(row.targetMinute).padStart(2, "0")}`
                              : `minuto ${String(row.targetMinute).padStart(
                                  2,
                                  "0",
                                )}`}{" "}
                            • {row.minuteLabel} • {row.distance} min
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                            Lista
                          </div>

                          <div className="mt-1 text-sm font-black font-mono">
                            {row.inMentorList ? "SIM" : "NÃO"}
                          </div>

                          <div className="mt-2 text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                            Puxador
                          </div>

                          <div className="mt-1 text-sm font-black font-mono">
                            {row.hasPuller ? "SIM" : "NÃO"}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
                        <div className="text-[8px] text-muted-foreground font-mono uppercase tracking-widest">
                          Base usada
                        </div>

                        <div className="mt-1 text-[11px] text-muted-foreground">
                          {row.source}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-muted-foreground font-mono uppercase">
                            Cálculo
                          </div>
                          <div className="text-xs font-black font-mono">
                            {row.calculation}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-muted-foreground font-mono uppercase">
                            Normalização
                          </div>
                          <div className="text-xs font-black font-mono">
                            {row.normalization}
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 text-[10px] text-muted-foreground leading-relaxed">
                        A força verde só aparece quando o minuto calculado cruza
                        com a Lista B35AL e existe puxador pré-branco ativo. O
                        cérebro ajuda a segurar ou flexibilizar conforme o
                        mercado.
                      </p>
                    </div>
                  ))}

                  {!whiteCalculatorRows.length && (
                    <div className="md:col-span-2 p-8 text-center text-xs text-muted-foreground font-mono">
                      CALCULADORA AGUARDANDO DADOS. É NECESSÁRIO HISTÓRICO AO
                      VIVO COM BRANCOS, PEDRA ANTES E PEDRA DEPOIS PARA GERAR A
                      LISTA. BRANCO DUPLO/TRIPLO NÃO ENTRA COMO PEDRA ANTES OU
                      DEPOIS NO CÁLCULO CONFIRMADO.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : tab === "mentor" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <Card className="xl:col-span-5 rounded-3xl border-yellow-500/25 bg-gradient-to-br from-[#11100b] via-card to-[#050505] shadow-[0_0_35px_rgba(234,179,8,0.10)]">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-yellow-500/20">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-yellow-300 font-mono">
                  Puxadores Universais
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4 flex flex-col gap-3">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Fixos do mentor: 8, 11, 2 e 3. Eles ficam sempre monitorados,
                  mas precisam aparecer como pedra pré-branco para ganhar força
                  real.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  {universalPullerDetails.map((item) => (
                    <div
                      key={item.number}
                      className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"
                    >
                      <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-widest">
                        Número
                      </div>

                      <div className="mt-1 text-3xl font-black font-mono text-yellow-300">
                        {item.number}
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground">
                        {item.count}x antes do branco nas últimas 3h
                      </div>

                      <div
                        className={`mt-2 text-[10px] font-mono uppercase tracking-widest ${
                          item.label === "relevante"
                            ? "text-green-400"
                            : item.label === "apoio/contexto"
                              ? "text-yellow-300"
                              : "text-muted-foreground"
                        }`}
                      >
                        {item.label}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-7 rounded-3xl border-border bg-card shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                  Puxadores Pré-Branco — Últimas 3h
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-green-500/20 bg-green-500/10 p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-green-300">
                    Relevantes
                  </div>

                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Conta somente a pedra imediatamente anterior ao branco. 2x
                    ou mais nas últimas 3h = puxador relevante.
                  </p>

                  <div className="mt-3 flex flex-col gap-2">
                    {relevantPullers.length > 0 ? (
                      relevantPullers.map((item) => (
                        <div
                          key={item.number}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2"
                        >
                          <span className="font-mono font-black text-yellow-300">
                            {item.number}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {item.count}x
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        Nenhuma pedra antecedeu o branco 2x ou mais nas últimas
                        3h.
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-yellow-300">
                    Apoio / Contexto
                  </div>

                  <p className="mt-1 text-[11px] text-muted-foreground">
                    1x antes do branco = apoio/contexto. Não sustenta leitura
                    sozinho.
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {supporterPullers.length > 0 ? (
                      supporterPullers.map((item) => (
                        <span
                          key={item.number}
                          className="rounded-full border border-white/10 bg-black/25 px-3 py-1 text-xs font-mono text-muted-foreground"
                        >
                          {item.number} • {item.count}x
                        </span>
                      ))
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        Nenhuma pedra de apoio/contexto detectada no momento.
                      </div>
                    )}
                  </div>
                </div>

                <div className="md:col-span-2 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                    Leitura do Mentor
                  </div>

                  <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {analysisReasons.map((reason, index) => (
                      <div
                        key={`${reason}-${index}`}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                      >
                        <span className="text-yellow-300">●</span> {reason}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : tab === "brain" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <Card className="xl:col-span-5 rounded-3xl border-yellow-500/30 bg-gradient-to-br from-[#151107] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(234,179,8,0.14)]">
              <CardContent className="p-5">
                <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                  Cérebro B35AL
                </div>

                <h2 className="mt-2 text-3xl font-black font-mono uppercase bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                  {brainStatusLabel}
                </h2>

                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  O cérebro cruza Lista B35AL, horário atual, progressão para a
                  próxima hora, histórico, mercado ao vivo de 300 giros,
                  puxadores pré-branco das últimas 3h, auditoria verde e modo de
                  mercado.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <PremiumMiniCard
                    label="Score final"
                    value={`${panelScore}/100`}
                    detail="semáforo com inteligência"
                    accent={
                      panelScore >= 75
                        ? "green"
                        : panelScore >= 55
                          ? "gold"
                          : "red"
                    }
                  />

                  <PremiumMiniCard
                    label="Modo cérebro"
                    value={brainMode}
                    detail={brainStatusLabel}
                    accent={brainAccent as any}
                  />

                  <PremiumMiniCard
                    label="Mercado"
                    value={brainMarketMode}
                    detail="contexto atual"
                    accent="blue"
                  />

                  <PremiumMiniCard
                    label="Aprendizado"
                    value={`${brainLearningScore}/100`}
                    detail="base da auditoria verde"
                    accent="green"
                  />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <PremiumMiniCard
                    label="Cérebro"
                    value={`${brainScore}/100`}
                    detail="leitura de contexto"
                    accent={brainAccent as any}
                  />

                  <PremiumMiniCard
                    label="Confiança"
                    value={`${brainConfidence}/100`}
                    detail="qualidade da decisão"
                    accent="blue"
                  />

                  <PremiumMiniCard
                    label="Flexibiliza regra"
                    value={brainShouldRelaxRules ? "SIM" : "NÃO"}
                    detail="não fica preso a uma estratégia"
                    accent={brainShouldRelaxRules ? "green" : "default"}
                  />

                  <PremiumMiniCard
                    label="Segura entrada"
                    value={brainShouldHold ? "SIM" : "NÃO"}
                    detail="evita verde falso"
                    accent={brainShouldHold ? "red" : "green"}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-7 rounded-3xl border-border bg-card shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                  Comportamento do Branco por Horário
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-4">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-yellow-300">
                      Hora atual
                    </div>

                    <div className="mt-2 text-3xl font-black font-mono">
                      {currentHour ?? "—"}h
                    </div>

                    <div className="mt-1 text-xs text-muted-foreground">
                      Branco na hora: {fmtPercent(currentHourWhitePercent)}
                    </div>

                    <div className="mt-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                      {hourTemperature}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-blue-500/20 bg-blue-500/10 p-4">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-blue-300">
                      Próxima hora
                    </div>

                    <div className="mt-2 text-3xl font-black font-mono">
                      {nextHour ?? "—"}h
                    </div>

                    <div className="mt-1 text-xs text-muted-foreground">
                      Branco na próxima hora: {fmtPercent(nextHourWhitePercent)}
                    </div>

                    <div className="mt-2 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                      {nextHourProgression}
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-blue-500/20 bg-blue-500/10 p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-blue-300">
                    Explicação do Cérebro Adaptativo
                  </div>

                  <div className="mt-3 flex flex-col gap-2">
                    {(brainReasons.length > 0
                      ? brainReasons
                      : analysisReasons
                    ).map((reason: string, index: number) => (
                      <div
                        key={`${reason}-${index}`}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                      >
                        <span className="text-blue-300">●</span> {reason}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-12 rounded-3xl border-border bg-card shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                  Base Histórica 10K carregada para o Cérebro
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                <PremiumMiniCard
                  label="Giros carregados"
                  value={`${fmtNumber(displayedHistoryTotal)} / ${fmtNumber(
                    FULL_HISTORY_LIMIT,
                  )}`}
                  detail={
                    historyUsingFallback
                      ? "tabela usando 300 ao vivo"
                      : "base histórica"
                  }
                  accent="blue"
                />

                <PremiumMiniCard
                  label="Brancos na base"
                  value={fmtNumber(displayedHistoryWhiteCount)}
                  detail={fmtPercent(historyWhitePercent)}
                  accent="white"
                />

                <PremiumMiniCard
                  label="Ao vivo"
                  value={fmtNumber(liveSpins.length)}
                  detail="últimos 300 giros"
                  accent="gold"
                />

                <PremiumMiniCard
                  label="Brancos 3h"
                  value={fmtNumber(recentWhiteSpins.length)}
                  detail={`${preWhitePullerRecords.length} pedras pré-branco`}
                  accent="green"
                />
              </CardContent>
            </Card>
          </div>
        ) : tab === "history" ? (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <PremiumMiniCard
                label="Limite"
                value={fmtNumber(FULL_HISTORY_LIMIT)}
                detail="base histórica"
                accent="gold"
              />

              <PremiumMiniCard
                label="Carregados"
                value={`${fmtNumber(displayedHistoryTotal)} / ${fmtNumber(
                  FULL_HISTORY_LIMIT,
                )}`}
                detail={
                  historyUsingFallback
                    ? "tabela usando 300 ao vivo"
                    : "base histórica"
                }
                accent="blue"
              />

              <PremiumMiniCard
                label="Brancos"
                value={fmtNumber(displayedHistoryWhiteCount)}
                detail={fmtPercent(historyWhitePercent)}
                accent="white"
              />

              <PremiumMiniCard
                label="Ao vivo"
                value={fmtNumber(liveSpins.length)}
                detail="300 giros"
                accent="green"
              />

              <PremiumMiniCard
                label="Cérebro"
                value={`${brainScore}/100`}
                detail={brainStatusLabel}
                accent={brainAccent as any}
              />
            </div>

            <Card className="border-white/10 bg-card shadow-sm overflow-hidden rounded-3xl">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-white/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between gap-3">
                  <span>
                    Histórico 10K — hora completa, quadrante e horário
                  </span>

                  <span className="text-yellow-300">
                    Branco: {historyWhitePercent.toFixed(2)}%
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-0 overflow-x-auto">
                <div className="min-w-[760px]">
                  <div className="grid grid-cols-[80px_90px_100px_120px_110px_1fr] gap-2 px-4 py-3 border-b border-white/10 bg-white/[0.03] text-[10px] text-muted-foreground font-mono uppercase tracking-widest">
                    <span>ID</span>
                    <span>Número</span>
                    <span>Cor</span>
                    <span>Hora</span>
                    <span>Quadrante</span>
                    <span>Horário Brasília</span>
                  </div>

                  <div className="h-[650px] overflow-y-auto custom-scrollbar">
                    {loadingHistory && historyRows.length === 0 && (
                      <div className="p-8 text-center text-xs text-muted-foreground font-mono">
                        CARREGANDO HISTÓRICO...
                      </div>
                    )}

                    {historyRows.map((spin) => {
                      const minute = getMinuteFromIso(spin.createdAt);
                      const quadrant = getQuadrantFromMinute(minute);
                      const fullTime = fmtTime(spin.createdAt);

                      return (
                        <div
                          key={spin.id}
                          className="grid grid-cols-[80px_90px_100px_120px_110px_1fr] gap-2 px-4 py-2 border-b border-white/5 hover:bg-white/[0.04] transition-colors items-center"
                        >
                          <span className="text-[11px] font-mono text-muted-foreground">
                            #{spin.id}
                          </span>

                          <div
                            className={`h-8 w-8 rounded-lg flex items-center justify-center font-mono text-sm font-black ${getChipColor(
                              spin.color,
                            )}`}
                          >
                            {spin.number}
                          </div>

                          <span className="text-[11px] font-mono uppercase text-muted-foreground">
                            {getColorName(spin.color)}
                          </span>

                          <span className="text-[11px] font-mono text-blue-300">
                            {fullTime}
                          </span>

                          <span className="text-[11px] font-mono text-yellow-300">
                            {quadrant}
                          </span>

                          <span className="text-[11px] font-mono text-foreground">
                            {fmtDateTime(spin.createdAt)}
                          </span>
                        </div>
                      );
                    })}

                    {!loadingHistory && historyRows.length === 0 && (
                      <div className="p-8 text-center text-xs text-muted-foreground font-mono">
                        NENHUM GIRO ENCONTRADO. CONECTE O PAINEL OU IMPORTE UM
                        HISTÓRICO.
                      </div>
                    )}

                    {historyUsingFallback && historyRows.length > 0 && (
                      <div className="p-3 text-center text-[10px] text-yellow-300 font-mono uppercase tracking-widest bg-yellow-500/10 border-t border-yellow-500/20">
                        Base 10K ainda não retornou a tabela completa. Exibindo
                        os 300 giros ao vivo como fallback.
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : tab === "audit" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <Card className="xl:col-span-4 rounded-3xl border-green-500/30 bg-gradient-to-br from-[#07150d] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(34,197,94,0.12)]">
              <CardContent className="p-5">
                <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-green-300">
                  Auditoria da Força Verde
                </div>

                <h2 className="mt-2 text-3xl font-black font-mono uppercase bg-gradient-to-r from-green-300 via-white to-yellow-100 bg-clip-text text-transparent">
                  Validação +{GREEN_VALIDATION_HOUSES}
                </h2>

                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                  Toda força verde deve ser validada em até{" "}
                  {GREEN_VALIDATION_HOUSES} casas. Se não bater branco dentro da
                  janela, registra como verde não confirmou.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-3">
                  <PremiumMiniCard
                    label="Status atual"
                    value={
                      currentGreenValidation.active
                        ? "VERDE ATIVO"
                        : "SEM VERDE"
                    }
                    detail={currentGreenValidation.status}
                    accent={currentGreenValidation.active ? "green" : "default"}
                  />

                  <PremiumMiniCard
                    label="Score atual"
                    value={`${currentGreenValidation.score}/100`}
                    detail={currentGreenValidation.window}
                    accent={currentGreenValidation.active ? "green" : "gold"}
                  />

                  <PremiumMiniCard
                    label="Cérebro"
                    value={brainStatusLabel}
                    detail={`${brainScore}/100 • ${brainMode}`}
                    accent={brainAccent as any}
                  />

                  <PremiumMiniCard
                    label="Mercado"
                    value={brainMarketMode}
                    detail={`${brainConfidence}/100 confiança`}
                    accent="blue"
                  />

                  <PremiumMiniCard
                    label="Casa atual"
                    value={`${currentGreenValidation.currentHouse}/${GREEN_VALIDATION_HOUSES}`}
                    detail={
                      currentGreenValidation.currentHouse === 0
                        ? "aguardando casa 1"
                        : `validando casa ${currentGreenValidation.currentHouse}`
                    }
                    accent={currentGreenValidation.active ? "blue" : "default"}
                  />

                  <PremiumMiniCard
                    label="Casas restantes"
                    value={`${currentGreenValidation.housesLeft}`}
                    detail="até fechar a validação"
                    accent={currentGreenValidation.active ? "gold" : "default"}
                  />
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                    Motivos registrados
                  </div>

                  <div className="mt-3 flex flex-col gap-2">
                    {currentGreenValidation.reasons.map((reason, index) => (
                      <div
                        key={`${reason}-${index}`}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                      >
                        <span className="text-green-300">●</span> {reason}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-8 rounded-3xl border-border bg-card shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between">
                  <span>Histórico de verdes</span>
                  <span className="text-green-300">
                    janela: +{GREEN_VALIDATION_HOUSES} casas
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                {greenAuditRows.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {greenAuditRows.map((row, index) => (
                      <div
                        key={row.id ?? index}
                        className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                              Registro verde
                            </div>
                            <div className="mt-1 text-lg font-black font-mono">
                              {row.createdAt
                                ? fmtDateTime(row.createdAt)
                                : `Registro ${index + 1}`}
                            </div>
                          </div>

                          <Badge
                            className={
                              row.confirmed
                                ? "bg-green-500/15 text-green-300 border-green-500/30"
                                : "bg-red-500/15 text-red-300 border-red-500/30"
                            }
                          >
                            {row.confirmed
                              ? "verde confirmou"
                              : "verde não confirmou"}
                          </Badge>
                        </div>

                        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
                          <PremiumMiniCard
                            label="Score"
                            value={`${row.score ?? "—"}`}
                            accent="gold"
                          />
                          <PremiumMiniCard
                            label="Casa"
                            value={`${row.house ?? "—"}`}
                            accent={row.confirmed ? "green" : "red"}
                          />
                          <PremiumMiniCard
                            label="Minuto"
                            value={`${row.minute ?? "—"}`}
                            accent="blue"
                          />
                          <PremiumMiniCard
                            label="Quadrante"
                            value={`${row.quadrant ?? "—"}`}
                            accent="default"
                          />
                        </div>

                        {row.reason && (
                          <p className="mt-3 text-[10px] text-muted-foreground leading-relaxed">
                            {row.reason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-8 text-center">
                    <div className="text-4xl">🟢</div>
                    <h3 className="mt-3 text-lg font-black font-mono uppercase">
                      Auditoria pronta
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                      Ainda não existe histórico salvo de verdes confirmados ou
                      não confirmados. Quando o verde ativar, esta tela mostra a
                      casa atual, as casas restantes e depois registra se
                      confirmou ou não confirmou até +{GREEN_VALIDATION_HOUSES}.
                    </p>

                    <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
                      <PremiumMiniCard
                        label="Janela"
                        value={`+${GREEN_VALIDATION_HOUSES} casas`}
                        detail="padrão inicial"
                        accent="green"
                      />

                      <PremiumMiniCard
                        label="Confirmação"
                        value="branco até +3"
                        detail="verde confirmou"
                        accent="white"
                      />

                      <PremiumMiniCard
                        label="Falha"
                        value="sem branco"
                        detail="verde não confirmou"
                        accent="red"
                      />
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-lg font-bold font-mono uppercase tracking-tight">
                Motor Estatístico B0–B35
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Módulos descritivos de leitura histórica e estatística focados
                no branco do Double VIP Betou.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <PremiumMiniCard
                label="Módulos Ativos"
                value={fmtNumber(summary?.activeModules ?? 0)}
                accent="green"
              />

              <PremiumMiniCard
                label="Total de Módulos"
                value={fmtNumber(summary?.totalModules ?? 0)}
                accent="blue"
              />

              <PremiumMiniCard
                label="Índice Médio"
                value={`${summary?.averageStrength?.toFixed(0) ?? 0}`}
                accent="gold"
              />

              <PremiumMiniCard
                label="Cérebro"
                value={`${brainScore}/100`}
                detail={brainStatusLabel}
                accent={brainAccent as any}
              />
            </div>

            {modules.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {modules.map((mod) => (
                  <ModuleCard key={mod.id} mod={mod} />
                ))}
              </div>
            ) : (
              <div className="py-16 text-center text-muted-foreground font-mono text-sm">
                Aguardando dados dos módulos B0–B35...
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }

        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }

        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: hsl(var(--border));
          border-radius: 4px;
        }

        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: hsl(var(--muted-foreground));
        }
        `}</style>
    </div>
  );
}
