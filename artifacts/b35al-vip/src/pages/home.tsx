// B35 WHITE ANALYTICS — PREMIUM UI V3 COMMAND CENTER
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
  Brain,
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
const HISTORY_LIMIT = 3000;
const HISTORY_REFETCH_INTERVAL = 30000;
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

function firstPositiveNumber(...values: any[]) {
  for (const value of values) {
    const parsed = toNumber(value, 0);
    if (parsed > 0) return parsed;
  }

  return 0;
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
      <div className="h-[80px] flex items-center justify-center text-muted-foreground text-xs">
        Sem dados
      </div>
    );
  }

  const maxSpins = Math.max(...data.map((d) => d.totalSpins), 1);

  return (
    <div className="flex flex-col gap-1 w-full">
      <div className="text-[10px] font-mono text-muted-foreground flex justify-between">
        <span>{label}</span>
      </div>

      <div className="h-[120px] flex items-end gap-[1px] md:gap-[2px] w-full">
        {Array.from({ length: maxBuckets }).map((_, i) => {
          const bucket = data.find((d) => d.bucket === i);
          const heightPct = bucket ? (bucket.totalSpins / maxSpins) * 100 : 0;
          const whiteHeightPct =
            bucket && bucket.totalSpins > 0
              ? (bucket.whiteCount / bucket.totalSpins) * 100
              : 0;

          return (
            <div
              key={i}
              className="relative flex-1 bg-border/30 rounded-t-sm group"
              title={`Faixa ${i}: ${bucket?.totalSpins || 0} giros, ${
                bucket?.whiteCount || 0
              } brancos`}
            >
              {bucket && (
                <div
                  className="absolute bottom-0 w-full bg-secondary transition-all"
                  style={{ height: `${heightPct}%` }}
                >
                  <div
                    className="absolute bottom-0 w-full bg-yellow-400"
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

function moduleStrengthColor(strength: number) {
  if (strength >= 85) return "text-blue-400";
  if (strength >= 65) return "text-green-400";
  if (strength >= 50) return "text-yellow-400";
  return "text-muted-foreground";
}

function ModuleCard({ mod }: { mod: B35Module }) {
  const [open, setOpen] = useState(false);
  const details = (mod.details ?? {}) as Record<string, unknown>;
  const detailEntries = Object.entries(details);

  const borderClass = !mod.active
    ? "border-border"
    : mod.strength >= 85
      ? "border-blue-500/60"
      : mod.strength >= 65
        ? "border-green-500/60"
        : "border-yellow-500/60";

  return (
    <Card className={`bg-card ${borderClass} shadow-sm transition-colors`}>
      <CardContent className="p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-black text-sm bg-secondary text-foreground rounded px-1.5 py-0.5 shrink-0">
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
            <span>Força</span>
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

function TopInfoCard({
  label,
  value,
  icon,
  accent = "default",
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
  accent?: "default" | "green" | "blue" | "yellow" | "white";
}) {
  const accentClass =
    accent === "green"
      ? "border-green-500/30 bg-green-500/10 text-green-400"
      : accent === "blue"
        ? "border-blue-500/30 bg-blue-500/10 text-blue-400"
        : accent === "yellow"
          ? "border-yellow-500/30 bg-yellow-500/10 text-yellow-400"
          : accent === "white"
            ? "border-white/20 bg-white/10 text-white"
            : "border-white/10 bg-white/[0.04] text-muted-foreground";

  return (
    <div
      className={`min-w-[135px] rounded-2xl border px-4 py-3 shadow-[0_0_25px_rgba(0,0,0,0.25)] backdrop-blur ${accentClass}`}
    >
      <div className="flex items-center gap-2">
        {icon && <div className="shrink-0">{icon}</div>}

        <div className="min-w-0">
          <p className="text-[10px] leading-none uppercase tracking-widest font-mono opacity-80">
            {label}
          </p>

          <p className="mt-1 text-sm font-black font-mono text-foreground truncate">
            {value}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"panel" | "history" | "b35">("panel");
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
    { limit: 120 },
    {
      query: {
        queryKey: getListVipSpinsQueryKey({ limit: 120 }),
        refetchInterval: REFETCH_INTERVAL,
      },
    },
  );

  const { data: historySpins, isFetching: loadingHistory } = useListVipSpins(
    { limit: HISTORY_LIMIT },
    {
      query: {
        enabled: tab === "history",
        queryKey: getListVipSpinsQueryKey({ limit: HISTORY_LIMIT }),
        refetchInterval: tab === "history" ? HISTORY_REFETCH_INTERVAL : false,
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
    if (confirm("Limpar todos os dados do B35 WHITE AI?")) {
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
      downloadAnchorNode.setAttribute(
        "download",
        "b35-white-ai-blaze-giros.json",
      );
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

  const currentBrasiliaNow = new Date().toISOString();
  const currentBrasiliaTime = fmtTime(currentBrasiliaNow);
  const currentBrasiliaDate = fmtDate(currentBrasiliaNow);

  const statusAny = status as any;
  const engineAny = engine as any;

  const white3House = statusAny?.white3House ?? engineAny?.white3House ?? {};

  const totalSpinsForStrength = toNumber(
    statusAny?.totalSpins ?? stats?.totalSpins ?? spins?.length ?? 0,
    0,
  );

  const whiteCountForStrength = toNumber(
    statusAny?.whiteCount ?? stats?.whiteCount ?? 0,
    0,
  );

  const overallWhitePercentForStrength =
    toNumber(stats?.overallWhitePercent, 0) ||
    (totalSpinsForStrength > 0
      ? (whiteCountForStrength / totalSpinsForStrength) * 100
      : 0);

  const frequencyScoreForStrength =
    overallWhitePercentForStrength > 0
      ? clampStrength(35 + (overallWhitePercentForStrength / (100 / 15)) * 30)
      : totalSpinsForStrength > 0
        ? 35
        : 0;

  const currentAbsenceForStrength = toNumber(
    stats?.currentAbsence ?? engineAny?.currentAbsence ?? 0,
    0,
  );

  const averageGapForStrength = toNumber(
    stats?.averageGap ?? engineAny?.averageGap ?? 14,
    14,
  );

  const absenceRatioForStrength =
    averageGapForStrength > 0
      ? currentAbsenceForStrength / averageGapForStrength
      : currentAbsenceForStrength / 14;

  const absenceScoreForStrength =
    totalSpinsForStrength > 0
      ? clampStrength(30 + absenceRatioForStrength * 38)
      : 0;

  const moduleScoreForStrength = clampStrength(
    toNumber(summary?.averageStrength, 0) +
      Math.min(12, toNumber(summary?.activeModules, 0) * 2),
  );

  const volumeScoreForStrength =
    totalSpinsForStrength > 0
      ? clampStrength(20 + Math.sqrt(totalSpinsForStrength) * 4)
      : 0;

  const localStatisticalStrength =
    totalSpinsForStrength > 0
      ? clampStrength(
          frequencyScoreForStrength * 0.3 +
            absenceScoreForStrength * 0.35 +
            moduleScoreForStrength * 0.2 +
            volumeScoreForStrength * 0.15,
        )
      : 0;

  const panelStatisticalStrength = clampStrength(
    firstPositiveNumber(
      engineAny?.statisticalStrength,
      statusAny?.statisticalStrength,
      engineAny?.strength,
      statusAny?.strength,
      engineAny?.white3HouseStrength,
      statusAny?.white3HouseStrength,
      white3House?.strength,
      localStatisticalStrength,
    ),
  );

  const panelLevel =
    panelStatisticalStrength >= 85
      ? "diamond"
      : panelStatisticalStrength >= 65
        ? "green"
        : panelStatisticalStrength >= 40
          ? "yellow"
          : "red";

  const panelLabel =
    panelStatisticalStrength >= 85
      ? "💎 Pico estatístico até 3 casas"
      : panelStatisticalStrength >= 65
        ? "🟢 Forte até 3 casas"
        : panelStatisticalStrength >= 40
          ? "🟡 Observando até 3 casas"
          : panelStatisticalStrength > 0
            ? "🔴 Leitura estatística inicial"
            : "Aguardando dados";

  const white3Strength = clampStrength(
    firstPositiveNumber(
      statusAny?.white3HouseStrength,
      engineAny?.white3HouseStrength,
      white3House?.strength,
      panelStatisticalStrength,
      localStatisticalStrength,
    ),
  );

  const white3Casa0Raw = white3House?.casa0 ?? white3House?.house0 ?? null;
  const white3Casa1Raw = white3House?.casa1 ?? white3House?.house1 ?? null;
  const white3Casa2Raw = white3House?.casa2 ?? white3House?.house2 ?? null;

  const absencePressure = toNumber(
    engineAny?.absencePressure,
    panelStatisticalStrength,
  );
  const quadrantPressure = toNumber(
    engineAny?.quadrantPressure,
    panelStatisticalStrength,
  );
  const minutePressure = toNumber(
    engineAny?.minutePressure,
    panelStatisticalStrength,
  );
  const flowPressure = toNumber(
    engineAny?.flowPressure,
    panelStatisticalStrength,
  );

  const fallbackCasa0 = clampStrength(
    white3Strength * 0.55 + absencePressure * 0.25 + minutePressure * 0.2,
  );

  const fallbackCasa1 = clampStrength(
    white3Strength * 0.5 +
      flowPressure * 0.2 +
      minutePressure * 0.2 +
      quadrantPressure * 0.1,
  );

  const fallbackCasa2 = clampStrength(
    white3Strength * 0.45 +
      absencePressure * 0.2 +
      flowPressure * 0.2 +
      quadrantPressure * 0.15,
  );

  const white3Casa0 = white3Casa0Raw ?? fallbackCasa0;
  const white3Casa1 = white3Casa1Raw ?? fallbackCasa1;
  const white3Casa2 = white3Casa2Raw ?? fallbackCasa2;

  const white3Factors = Array.isArray(white3House?.factors)
    ? white3House.factors
    : [];

  const white3Meta = white3House?.meta ?? {};

  const white3Casa0Score = toNumber(white3Casa0, 0);
  const white3Casa1Score = toNumber(white3Casa1, 0);
  const white3Casa2Score = toNumber(white3Casa2, 0);

  const white3HouseScores = [
    { label: "Casa 0", value: white3Casa0Score },
    { label: "Casa +1", value: white3Casa1Score },
    { label: "Casa +2", value: white3Casa2Score },
  ];

  const strongestWhite3House =
    [...white3HouseScores].sort((a, b) => b.value - a.value)[0] ?? null;

  const historyTotal = historySpins?.length ?? 0;

  const historyWhiteCount =
    historySpins?.filter((spin) => spin.color === "white").length ?? 0;

  const historyRedCount =
    historySpins?.filter((spin) => spin.color === "red").length ?? 0;

  const historyBlackCount =
    historySpins?.filter((spin) => spin.color === "black").length ?? 0;

  const historyWhitePercent =
    historyTotal > 0 ? (historyWhiteCount / historyTotal) * 100 : 0;

  const whiteBrain = statusAny?.whiteBrain ?? engineAny?.whiteBrain ?? {};
  const hasWhiteBrain = Boolean(statusAny?.whiteBrain || engineAny?.whiteBrain);

  const brainStrength = clampStrength(
    firstPositiveNumber(
      whiteBrain?.strength,
      panelStatisticalStrength,
      white3Strength,
      localStatisticalStrength,
    ),
  );

  const brainLevel =
    whiteBrain?.level ??
    (brainStrength >= 85
      ? "diamond"
      : brainStrength >= 65
        ? "green"
        : brainStrength >= 40
          ? "yellow"
          : "red");

  const brainLabel =
    whiteBrain?.label ??
    (hasWhiteBrain
      ? "Cérebro do Branco ativo"
      : "Card visual ativo — aguardando whiteBrain do backend");

  const brainMarketState =
    whiteBrain?.marketState ??
    (hasWhiteBrain ? "leitura recebida" : "backend aguardando whiteBrain");

  const brainExpectedDepth = toNumber(whiteBrain?.expectedDepth, 3000);

  const totalSavedSpinsForBrain = toNumber(
    status?.totalSpins ?? stats?.totalSpins ?? spins?.length ?? 0,
    0,
  );

  const rawBrainMemoryDepth = toNumber(
    whiteBrain?.memoryDepth,
    totalSavedSpinsForBrain,
  );

  const brainMemoryDepth = Math.min(rawBrainMemoryDepth, brainExpectedDepth);

  const brainSavedExtra = Math.max(
    0,
    totalSavedSpinsForBrain - brainExpectedDepth,
  );

  const brainMemory = whiteBrain?.memory ?? {};
  const brainShortMemory = brainMemory?.short ?? {};
  const brainMediumMemory = brainMemory?.medium ?? {};
  const brainLongMemory = brainMemory?.long ?? {};
  const brainAbsence = whiteBrain?.absence ?? {};
  const brainMinutePressure = whiteBrain?.minutePressure ?? {};
  const brainWhiteWithin3 = whiteBrain?.whiteWithin3 ?? {};
  const brainPullers = whiteBrain?.pullers ?? {};
  const brainEcho10 = whiteBrain?.echo10 ?? {};

  const brainActivePatterns = Array.isArray(whiteBrain?.activePatterns)
    ? whiteBrain.activePatterns
    : [];

  const brainRisks = Array.isArray(whiteBrain?.risks) ? whiteBrain.risks : [];

  const getSemaphoreColor = (level?: string) => {
    switch (level) {
      case "diamond":
      case "premium":
        return "bg-blue-500 text-white shadow-[0_0_15px_rgba(59,130,246,0.5)]";
      case "green":
        return "bg-green-500 text-white shadow-[0_0_15px_rgba(34,197,94,0.5)]";
      case "yellow":
        return "bg-yellow-500 text-black shadow-[0_0_15px_rgba(234,179,8,0.5)]";
      case "red":
        return "bg-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.5)]";
      default:
        return "bg-gray-800 text-muted-foreground border border-border";
    }
  };

  const getWhite3Label = (strength: number) => {
    if (strength >= 85) return "💎 Pico estatístico até 3 casas";
    if (strength >= 65) return "🟢 Forte até 3 casas";
    if (strength >= 40) return "🟡 Observando até 3 casas";
    return "🔴 Fraco até 3 casas";
  };

  const getWhite3Color = (strength: number) => {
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
  };

  const getChipColor = (color: string) => {
    if (color === "white") {
      return "bg-white text-black border-2 border-yellow-300 shadow-[0_0_16px_rgba(255,255,255,0.65)]";
    }

    if (color === "red") {
      return "bg-gradient-to-br from-red-500 to-red-800 text-white border border-red-300/20 shadow-[0_0_10px_rgba(239,68,68,0.28)]";
    }

    return "bg-gradient-to-br from-[#27272a] to-[#050505] border border-white/15 text-white shadow-[0_0_10px_rgba(255,255,255,0.08)]";
  };

  if (loadingStatus && !status) {
    return (
      <div className="min-h-screen bg-[#030303] text-foreground p-8 flex flex-col gap-6">
        <Skeleton className="h-16 w-full bg-card" />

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

          <div className="relative z-10">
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
                    B35 WHITE ANALYTICS
                  </h1>

                  <p className="text-sm md:text-base text-yellow-300 mt-1 font-semibold">
                    Cérebro do Branco — Blaze Manual
                  </p>

                  <p className="text-[11px] text-muted-foreground mt-1 font-mono uppercase tracking-widest">
                    Análise automática • operação manual • foco exclusivo no
                    branco
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-yellow-500/40 bg-yellow-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-yellow-300 shadow-[0_0_18px_rgba(234,179,8,0.18)]">
                      White AI v3.0
                    </span>

                    <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-green-300">
                      Blaze Manual
                    </span>

                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-muted-foreground">
                      Base 3000 Giros
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <TopInfoCard
                  label="Status"
                  value={
                    status?.connected
                      ? "CONECTADO"
                      : status?.connecting
                        ? "CONECTANDO"
                        : "DESCONECTADO"
                  }
                  accent={status?.connected ? "green" : "default"}
                  icon={
                    <span
                      className={`block h-2.5 w-2.5 rounded-full ${
                        status?.connected
                          ? "bg-green-400 shadow-[0_0_12px_rgba(74,222,128,0.9)]"
                          : "bg-red-500"
                      }`}
                    />
                  }
                />

                <TopInfoCard
                  label="Hora Brasília"
                  value={currentBrasiliaTime}
                  accent="blue"
                  icon={<Activity className="h-4 w-4" />}
                />

                <TopInfoCard
                  label="Total de giros"
                  value={fmtNumber(status?.totalSpins)}
                  accent="blue"
                  icon={<RefreshCw className="h-4 w-4" />}
                />

                <TopInfoCard
                  label="Total de brancos"
                  value={fmtNumber(status?.whiteCount)}
                  accent="white"
                  icon={<Circle className="h-4 w-4 fill-white/80" />}
                />

                <TopInfoCard
                  label="Último evento"
                  value={
                    status?.lastEventAt ? fmtTime(status.lastEventAt) : "—"
                  }
                  accent="yellow"
                  icon={<Activity className="h-4 w-4" />}
                />
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-yellow-500/25 bg-yellow-500/10 px-4 py-3 shadow-[0_0_25px_rgba(234,179,8,0.08)]">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest text-yellow-300 font-black">
                    Modo manual Blaze
                  </p>

                  <p className="text-xs text-muted-foreground mt-1">
                    O painel automatiza análise, histórico, score, ausência,
                    puxadores e sinal visual. A entrada continua sendo feita
                    manualmente pelo usuário.
                  </p>
                </div>

                <div className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-green-300">
                  Sem aposta automática
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Fonte: Blaze / BestBlaze
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Fuso: Brasília
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Atualização: {REFETCH_INTERVAL / 1000}s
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
            <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-4">
              <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4 md:p-5">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                      B35 White AI Command Center
                    </div>

                    <h2 className="mt-2 text-2xl md:text-4xl font-black font-mono uppercase tracking-tight bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                      Central Premium do Branco
                    </h2>

                    <p className="mt-2 max-w-2xl text-xs md:text-sm text-muted-foreground leading-relaxed">
                      Painel automático de leitura do branco para Blaze. O
                      sistema analisa ausência, puxadores, quadrantes, minutos
                      fortes, fluxo recente e base operacional de até 3000
                      giros. A operação continua manual.
                    </p>
                  </div>

                  <div
                    className={`h-20 w-20 rounded-3xl flex items-center justify-center shrink-0 ${getSemaphoreColor(brainLevel)}`}
                  >
                    <Brain className="h-9 w-9" />
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-3">
                    <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                      Força Cerebral
                    </div>
                    <div className="mt-1 text-2xl font-black font-mono text-yellow-300">
                      {brainStrength}
                      <span className="text-xs text-muted-foreground">
                        /100
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-blue-500/20 bg-blue-500/10 p-3">
                    <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                      Base 3000
                    </div>
                    <div className="mt-1 text-2xl font-black font-mono text-blue-300">
                      {fmtNumber(brainMemoryDepth)}
                      <span className="text-xs text-muted-foreground">
                        /{fmtNumber(brainExpectedDepth)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                      Estado
                    </div>
                    <div className="mt-1 text-sm font-black font-mono text-foreground uppercase line-clamp-2">
                      {brainMarketState}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                      Backend
                    </div>
                    <div
                      className={`mt-1 text-sm font-black font-mono uppercase ${hasWhiteBrain ? "text-green-400" : "text-yellow-300"}`}
                    >
                      {hasWhiteBrain ? "whiteBrain ON" : "aguardando"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                    Total salvo
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono">
                    {fmtNumber(totalSavedSpinsForBrain)}
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    giros armazenados no banco
                  </div>
                </div>

                <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                    Extra fora da base
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono">
                    {fmtNumber(brainSavedExtra)}
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    o cérebro usa os últimos 3000
                  </div>
                </div>

                <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                    Ausência
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono">
                    {toNumber(
                      brainAbsence?.current,
                      stats?.currentAbsence ?? 0,
                    )}
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    média{" "}
                    {toNumber(
                      brainAbsence?.averageGap,
                      stats?.averageGap ?? 0,
                    ).toFixed(1)}
                  </div>
                </div>

                <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                    Branco 3 casas
                  </div>
                  <div className="mt-2 text-2xl font-black font-mono">
                    {fmtPercent(toNumber(brainWhiteWithin3?.rate, 0))}
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    calibração cerebral
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center gap-1 mb-6 border-b border-yellow-500/20 rounded-2xl bg-white/[0.025] px-2 pt-2">
          <button
            onClick={() => setTab("panel")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors ${
              tab === "panel"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayoutGrid className="h-4 w-4" /> Painel
          </button>

          <button
            onClick={() => setTab("history")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors ${
              tab === "history"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Activity className="h-4 w-4" /> Histórico 3000
          </button>

          <button
            onClick={() => setTab("b35")}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors ${
              tab === "b35"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Boxes className="h-4 w-4" /> Motor White
          </button>
        </div>

        {tab === "panel" ? (
          <div className="flex flex-col gap-4 lg:gap-6">
            <Card className="border-yellow-500/40 bg-gradient-to-br from-yellow-500/10 via-card to-card shadow-[0_0_35px_rgba(234,179,8,0.12)] overflow-hidden">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-yellow-500/20">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-yellow-300 font-mono flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <Brain className="h-4 w-4 text-yellow-300" />
                    Cérebro do Branco — Blaze Manual
                  </span>
                  <span>
                    Base 3000: {fmtNumber(brainMemoryDepth)}/
                    {fmtNumber(brainExpectedDepth)}
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-4">
                  <div className="rounded-2xl border border-yellow-500/20 bg-black/25 p-4">
                    <div className="flex items-center gap-4">
                      <div
                        className={`h-14 w-14 rounded-full flex items-center justify-center shrink-0 ${getSemaphoreColor(
                          brainLevel,
                        )}`}
                      >
                        <Brain className="h-6 w-6" />
                      </div>

                      <div>
                        <div className="text-3xl font-black font-mono">
                          {brainStrength}
                          <span className="text-sm text-muted-foreground">
                            /100
                          </span>
                        </div>

                        <div className="text-[11px] text-muted-foreground font-mono uppercase">
                          Força cerebral
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-3">
                      <div className="text-[10px] text-muted-foreground font-mono uppercase">
                        Estado do mercado
                      </div>

                      <div className="mt-1 text-sm font-black font-mono text-yellow-300 uppercase">
                        {brainMarketState}
                      </div>
                    </div>

                    <div className="mt-3 text-[11px] text-muted-foreground leading-relaxed">
                      {brainLabel}
                    </div>

                    <div className="mt-3 text-[10px] font-mono uppercase tracking-widest">
                      {hasWhiteBrain ? (
                        <span className="text-green-400">
                          whiteBrain recebido
                        </span>
                      ) : (
                        <span className="text-yellow-300">
                          whiteBrain aguardando backend
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Memória curta
                      </div>

                      <div className="text-lg font-black font-mono">
                        {fmtPercent(
                          toNumber(brainShortMemory?.whitePercent, 0),
                        )}
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        {toNumber(brainShortMemory?.total, 0)} giros
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Memória média
                      </div>

                      <div className="text-lg font-black font-mono">
                        {fmtPercent(
                          toNumber(brainMediumMemory?.whitePercent, 0),
                        )}
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        {toNumber(brainMediumMemory?.total, 0)} giros
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Memória longa
                      </div>

                      <div className="text-lg font-black font-mono">
                        {fmtPercent(toNumber(brainLongMemory?.whitePercent, 0))}
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        {toNumber(brainLongMemory?.total, 0)} giros
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Ausência
                      </div>

                      <div className="text-lg font-black font-mono">
                        {toNumber(
                          brainAbsence?.current,
                          stats?.currentAbsence ?? 0,
                        )}
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        média{" "}
                        {toNumber(
                          brainAbsence?.averageGap,
                          stats?.averageGap ?? 0,
                        ).toFixed(1)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Minutos 0/+1/+2
                      </div>

                      <div className="text-sm font-black font-mono">
                        {brainMinutePressure?.minute0 ?? "—"} /{" "}
                        {brainMinutePressure?.minute1 ?? "—"} /{" "}
                        {brainMinutePressure?.minute2 ?? "—"}
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        Score {toNumber(brainMinutePressure?.score, 0)}/100
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Branco até 3 casas
                      </div>

                      <div className="text-sm font-black font-mono">
                        {fmtPercent(toNumber(brainWhiteWithin3?.rate, 0))}
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        {fmtNumber(toNumber(brainWhiteWithin3?.confirmed, 0))}/
                        {fmtNumber(toNumber(brainWhiteWithin3?.checked, 0))}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Puxadores
                      </div>

                      <div className="text-sm font-black font-mono">
                        {toNumber(brainPullers?.total, 0)}
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        Eco10: {brainEcho10?.active ? "ativo" : "observando"}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[9px] text-muted-foreground font-mono uppercase">
                        Status visual
                      </div>

                      <div className="text-sm font-black font-mono text-yellow-300">
                        OK
                      </div>

                      <div className="text-[10px] text-muted-foreground">
                        White AI v3.0 carregado
                      </div>
                      <div className="text-[9px] text-muted-foreground mt-1">
                        Total salvo: {fmtNumber(totalSavedSpinsForBrain)}
                        {brainSavedExtra > 0
                          ? ` • extra: ${fmtNumber(brainSavedExtra)}`
                          : ""}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mt-4">
                  <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                    <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest mb-2">
                      Padrões ativos
                    </div>

                    {brainActivePatterns.length > 0 ? (
                      <div className="flex flex-col gap-1.5">
                        {brainActivePatterns
                          .slice(0, 5)
                          .map((item: string, index: number) => (
                            <div
                              key={`${item}-${index}`}
                              className="flex items-start gap-2 text-[11px] text-muted-foreground leading-snug"
                            >
                              <span className="text-yellow-300 mt-[1px]">
                                ●
                              </span>
                              <span>{item}</span>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-muted-foreground">
                        Aguardando dados do cérebro. Confira se o backend
                        retorna whiteBrain.
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-[#070707] border border-yellow-500/20">
                    <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest mb-2">
                      Riscos da leitura
                    </div>

                    {brainRisks.length > 0 ? (
                      <div className="flex flex-col gap-1.5">
                        {brainRisks
                          .slice(0, 5)
                          .map((item: string, index: number) => (
                            <div
                              key={`${item}-${index}`}
                              className="flex items-start gap-2 text-[11px] text-muted-foreground leading-snug"
                            >
                              <span className="text-yellow-400 mt-[1px]">
                                ●
                              </span>
                              <span>{item}</span>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-muted-foreground">
                        Sem risco estatístico forte recebido até agora.
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-yellow-500/40 bg-gradient-to-br from-[#151107] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(234,179,8,0.14)] overflow-hidden">
              <CardContent className="p-4 md:p-5">
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-4 items-center">
                  <div>
                    <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em] text-yellow-300 font-black">
                      <Brain className="h-4 w-4" />
                      Leitura White AI
                    </div>

                    <h3 className="mt-2 text-2xl md:text-3xl font-black font-mono uppercase bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                      {brainStrength >= 85
                        ? "🟢 ENTRA"
                        : brainStrength >= 70
                          ? "🟡 OBSERVA FORTE"
                          : brainStrength >= 55
                            ? "🟡 OBSERVA"
                            : "🔴 NÃO ENTRA"}
                    </h3>

                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      {brainStrength >= 85
                        ? "Confluência forte no branco: ausência, fluxo, quadrantes e memória estatística apontam pressão elevada. Operação manual com atenção máxima."
                        : brainStrength >= 70
                          ? "Formação relevante em andamento. Aguardar confirmação visual dos próximos giros antes de executar manualmente."
                          : brainStrength >= 55
                            ? "Mercado em observação. Há sinais parciais, mas ainda falta força para entrada."
                            : "Sem confluência suficiente no momento. Preservar banca e aguardar nova formação."}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-mono uppercase text-muted-foreground">
                        Score: {brainStrength}/100
                      </span>

                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-mono uppercase text-muted-foreground">
                        Ausência:{" "}
                        {toNumber(
                          brainAbsence?.current,
                          stats?.currentAbsence ?? 0,
                        )}
                      </span>

                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-mono uppercase text-muted-foreground">
                        Base: {fmtNumber(brainMemoryDepth)}
                      </span>

                      <span className="rounded-full border border-yellow-500/25 bg-yellow-500/10 px-3 py-1 text-[10px] font-mono uppercase text-yellow-300">
                        Manual Blaze
                      </span>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-yellow-500/25 bg-black/30 p-4 text-center">
                    <div className="mx-auto h-20 w-20 rounded-full bg-white text-black border-4 border-yellow-300 shadow-[0_0_25px_rgba(255,255,255,0.45)] flex items-center justify-center text-4xl font-black font-mono">
                      0
                    </div>

                    <div className="mt-3 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                      Projeção White
                    </div>

                    <div className="mt-1 text-sm font-black font-mono text-yellow-300 uppercase">
                      {brainStrength >= 85
                        ? "Próximas casas"
                        : brainStrength >= 70
                          ? "Aguardar confirmação"
                          : "Sem entrada"}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
              <div className="xl:col-span-8 flex flex-col gap-4 lg:gap-6">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
                  <Card className="border-yellow-500/25 bg-gradient-to-br from-[#11100b] via-card to-[#050505] lg:col-span-1 shadow-[0_0_28px_rgba(234,179,8,0.10)]">
                    <CardContent className="p-5 flex flex-col justify-between h-full min-h-[140px]">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                          Força Estatística
                        </p>
                        <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                          Nível:
                          <span className="text-foreground ml-1">
                            {panelStatisticalStrength}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <div
                          className={`h-12 w-12 rounded-full flex items-center justify-center shrink-0 ${getSemaphoreColor(
                            panelLevel,
                          )} transition-all duration-500`}
                        >
                          {panelLevel === "diamond" ||
                          panelLevel === "premium" ? (
                            <Diamond className="h-5 w-5 fill-white" />
                          ) : (
                            <AlertTriangle className="h-5 w-5" />
                          )}
                        </div>

                        <div className="overflow-hidden">
                          <h2 className="text-lg font-bold font-mono leading-tight">
                            {panelStatisticalStrength}
                            <span className="text-sm text-muted-foreground">
                              /100
                            </span>
                          </h2>
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-tight mt-1">
                            {panelLabel || "Aguardando dados"}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 lg:col-span-2">
                    <Card className="border-border bg-card shadow-sm">
                      <CardContent className="p-4 flex flex-col justify-center h-full">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                          Frequência do Branco
                        </p>
                        <p className="text-3xl font-black font-mono text-yellow-300">
                          {fmtPercent(stats?.overallWhitePercent)}
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="border-border bg-card shadow-sm relative overflow-hidden">
                      <div
                        className={`absolute inset-0 bg-yellow-400/5 transition-opacity duration-1000 ${
                          (stats?.currentAbsence || 0) >
                          (stats?.averageGap || 999)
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
                            {stats?.currentAbsence ?? 0}
                          </p>
                          <p className="text-xs font-mono text-muted-foreground">
                            média: {stats?.averageGap?.toFixed(1) ?? "0.0"}
                          </p>
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border-border bg-card shadow-sm">
                      <CardContent className="p-4 flex flex-col justify-center h-full">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                          Hora Brasília
                        </p>

                        <p className="text-2xl font-black font-mono text-yellow-300">
                          {currentBrasiliaTime}
                        </p>

                        <p className="text-[10px] text-muted-foreground font-mono mt-1 uppercase">
                          {currentBrasiliaDate}
                        </p>
                      </CardContent>
                    </Card>
                  </div>
                </div>

                <Card className="border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Força do Branco em até 3 Casas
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

                    {strongestWhite3House && (
                      <div className="mt-3 p-3 rounded-xl bg-yellow-500/5 border border-yellow-500/20">
                        <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">
                          Casa mais forte no momento
                        </div>

                        <div className="text-sm font-black font-mono text-yellow-300 mt-1">
                          {strongestWhite3House.label} —{" "}
                          {strongestWhite3House.value}/100
                        </div>
                      </div>
                    )}

                    {white3Factors.length > 0 && (
                      <div className="mt-3 p-3 rounded-xl bg-[#070707] border border-white/10">
                        <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest mb-2">
                          Fatores ativos
                        </div>

                        <div className="flex flex-col gap-1.5">
                          {white3Factors.map(
                            (factor: string, index: number) => (
                              <div
                                key={`${factor}-${index}`}
                                className="flex items-start gap-2 text-[11px] text-muted-foreground leading-snug"
                              >
                                <span className="text-yellow-300 mt-[1px]">
                                  ●
                                </span>
                                <span>{factor}</span>
                              </div>
                            ),
                          )}
                        </div>
                      </div>
                    )}

                    <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
                      <div className="p-2 rounded-lg bg-[#070707] border border-white/10">
                        <div className="text-[9px] text-muted-foreground font-mono uppercase">
                          Minutos
                        </div>

                        <div className="text-xs font-bold font-mono">
                          {white3Meta?.minute0 ?? "—"} /{" "}
                          {white3Meta?.minute1 ?? "—"} /{" "}
                          {white3Meta?.minute2 ?? "—"}
                        </div>
                      </div>

                      <div className="p-2 rounded-lg bg-[#070707] border border-white/10">
                        <div className="text-[9px] text-muted-foreground font-mono uppercase">
                          Quadrantes
                        </div>

                        <div className="text-xs font-bold font-mono">
                          {white3Meta?.quadrant0 ?? "—"} /{" "}
                          {white3Meta?.quadrant1 ?? "—"} /{" "}
                          {white3Meta?.quadrant2 ?? "—"}
                        </div>
                      </div>

                      <div className="p-2 rounded-lg bg-[#070707] border border-white/10">
                        <div className="text-[9px] text-muted-foreground font-mono uppercase">
                          Ausência
                        </div>

                        <div className="text-xs font-bold font-mono">
                          {white3Meta?.currentAbsence ??
                            stats?.currentAbsence ??
                            "—"}
                        </div>
                      </div>

                      <div className="p-2 rounded-lg bg-[#070707] border border-white/10">
                        <div className="text-[9px] text-muted-foreground font-mono uppercase">
                          Módulos ativos
                        </div>

                        <div className="text-xs font-bold font-mono">
                          {white3Meta?.activeModules ??
                            summary?.activeModules ??
                            "—"}
                        </div>
                      </div>
                    </div>

                    <p className="text-[10px] text-muted-foreground mt-3 leading-relaxed">
                      Leitura estatística da força do branco na janela Casa 0,
                      Casa +1 e Casa +2 para operação manual na Blaze.
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-yellow-500/20 bg-gradient-to-br from-[#0d0d0f] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(234,179,8,0.08)]">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-yellow-500/20">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-yellow-300 font-mono flex items-center justify-between">
                      <span>Blaze Ao Vivo — Últimos Giros (120)</span>
                      <span className="text-[10px] text-muted-foreground">
                        atualização automática
                      </span>
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="flex flex-wrap gap-x-[4px] gap-y-2 md:gap-x-1.5 md:gap-y-2 h-[240px] overflow-y-auto content-start items-start pr-2 custom-scrollbar">
                      {spins?.map((spin, i) => (
                        <div
                          key={`${spin.id}-${i}`}
                          className="flex flex-col items-center gap-1"
                          title={`Giro #${spin.id} - ${getColorName(
                            spin.color,
                          )} - ${fmtDateTime(spin.createdAt)}`}
                        >
                          <div
                            className={`flex items-center justify-center h-7 w-7 md:h-8 md:w-8 rounded-[6px] font-mono text-xs md:text-sm font-bold transition-all duration-300 ${getChipColor(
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
                        </div>
                      ))}

                      {!spins?.length && (
                        <p className="text-muted-foreground text-xs w-full text-center py-8 font-mono">
                          AGUARDANDO DADOS...
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
                  <Card className="border-border bg-card shadow-sm">
                    <CardContent className="p-4 pt-5">
                      <DistributionChart
                        data={stats?.byHour}
                        label="DISTRIBUIÇÃO POR HORA (0–23) — BRASÍLIA"
                        maxBuckets={24}
                      />
                    </CardContent>
                  </Card>

                  <Card className="border-border bg-card shadow-sm">
                    <CardContent className="p-4 pt-5">
                      <DistributionChart
                        data={stats?.byMinute}
                        label="DISTRIBUIÇÃO POR MINUTO (0–59) — BRASÍLIA"
                        maxBuckets={60}
                      />
                    </CardContent>
                  </Card>
                </div>
              </div>

              <div className="xl:col-span-4 flex flex-col gap-4 lg:gap-6">
                <Card className="border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Janelas de Tempo e Recência
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-0">
                    <div className="divide-y divide-border/50">
                      {[
                        stats?.last100,
                        stats?.last300,
                        stats?.frequency24h,
                        stats?.frequency7d,
                        stats?.frequency30d,
                      ]
                        .filter(Boolean)
                        .map((win, i) => (
                          <div
                            key={i}
                            className="p-3 px-4 flex items-center justify-between hover:bg-white/5 transition-colors group"
                          >
                            <div>
                              <p className="font-bold text-xs font-mono text-foreground/90 group-hover:text-foreground">
                                {win?.label}
                              </p>
                              <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                                B: {win?.whiteCount} / {win?.totalSpins}
                              </p>
                            </div>

                            <div className="text-right flex flex-col items-end">
                              <p
                                className={`font-mono text-sm font-black ${
                                  (win?.whitePercent || 0) > 7.1
                                    ? "text-yellow-300"
                                    : "text-foreground"
                                }`}
                              >
                                {fmtPercent(win?.whitePercent)}
                              </p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Quadrantes de 15 Minutos — Q1/Q2/Q3/Q4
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
                              quad.whitePercent > 7.1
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
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-sm flex-1 flex flex-col">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50 shrink-0">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Últimos Brancos
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-0 flex-1 overflow-hidden relative min-h-[200px]">
                    <div className="absolute inset-0 overflow-y-auto custom-scrollbar p-2">
                      <div className="flex flex-col gap-1">
                        {whites?.map((white) => (
                          <div
                            key={white.id}
                            className="flex items-center justify-between p-2 rounded bg-white/5 hover:bg-white/10 transition-colors border border-transparent hover:border-white/10"
                          >
                            <div className="flex items-center gap-3">
                              <div className="h-6 w-6 rounded bg-white text-black flex items-center justify-center font-bold font-mono text-xs shadow-[0_0_10px_rgba(255,255,255,0.5)] border border-yellow-300">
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
          </div>
        ) : tab === "history" ? (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Card className="border-white/10 bg-card/80 shadow-sm">
                <CardContent className="p-4">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold">
                    Limite
                  </p>
                  <p className="text-2xl font-black font-mono text-yellow-300">
                    {HISTORY_LIMIT}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-card/80 shadow-sm">
                <CardContent className="p-4">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold">
                    Carregados
                  </p>
                  <p className="text-2xl font-black font-mono text-foreground">
                    {fmtNumber(historyTotal)}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-card/80 shadow-sm">
                <CardContent className="p-4">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold">
                    Brancos
                  </p>
                  <p className="text-2xl font-black font-mono text-yellow-300">
                    {fmtNumber(historyWhiteCount)}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-card/80 shadow-sm">
                <CardContent className="p-4">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold">
                    Vermelhos
                  </p>
                  <p className="text-2xl font-black font-mono text-red-400">
                    {fmtNumber(historyRedCount)}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-white/10 bg-card/80 shadow-sm">
                <CardContent className="p-4">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold">
                    Pretos
                  </p>
                  <p className="text-2xl font-black font-mono text-white">
                    {fmtNumber(historyBlackCount)}
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card className="border-white/10 bg-card shadow-sm overflow-hidden">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-white/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between gap-3">
                  <span>Histórico 3000 — base operacional do branco</span>

                  <span className="text-yellow-300">
                    Branco: {historyWhitePercent.toFixed(2)}%
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-0">
                <div className="grid grid-cols-[80px_90px_110px_1fr] gap-2 px-4 py-3 border-b border-white/10 bg-white/[0.03] text-[10px] text-muted-foreground font-mono uppercase tracking-widest">
                  <span>ID</span>
                  <span>Número</span>
                  <span>Cor</span>
                  <span>Horário Brasília</span>
                </div>

                <div className="h-[650px] overflow-y-auto custom-scrollbar">
                  {loadingHistory && !historySpins?.length && (
                    <div className="p-8 text-center text-xs text-muted-foreground font-mono">
                      CARREGANDO HISTÓRICO...
                    </div>
                  )}

                  {historySpins?.map((spin) => (
                    <div
                      key={spin.id}
                      className="grid grid-cols-[80px_90px_110px_1fr] gap-2 px-4 py-2 border-b border-white/5 hover:bg-white/[0.04] transition-colors items-center"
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

                      <span className="text-[11px] font-mono text-foreground">
                        {fmtDateTime(spin.createdAt)}
                      </span>
                    </div>
                  ))}

                  {!loadingHistory && !historySpins?.length && (
                    <div className="p-8 text-center text-xs text-muted-foreground font-mono">
                      NENHUM GIRO ENCONTRADO NO HISTÓRICO
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-lg font-bold font-mono uppercase tracking-tight">
                Motor Estatístico do Branco
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Módulos de leitura histórica e estatística focados no branco da
                Blaze: ausência, puxadores, quadrantes, minutos fortes, branco
                em 4 casas e ciclos.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="border-border bg-card shadow-sm">
                <CardContent className="p-4 flex flex-col justify-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                    Módulos Ativos
                  </p>
                  <p className="text-3xl font-black font-mono text-green-400">
                    {summary?.activeModules ?? 0}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-sm">
                <CardContent className="p-4 flex flex-col justify-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                    Total de Módulos
                  </p>
                  <p className="text-3xl font-black font-mono text-foreground">
                    {summary?.totalModules ?? 0}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-sm">
                <CardContent className="p-4 flex flex-col justify-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                    Força Média
                  </p>
                  <p className="text-3xl font-black font-mono text-yellow-300">
                    {summary?.averageStrength?.toFixed(0) ?? 0}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-sm">
                <CardContent className="p-4 flex flex-col justify-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-2">
                    Mais Fortes
                  </p>

                  <div className="flex flex-wrap gap-1">
                    {summary?.strongestModules?.map((s: any) => (
                      <Badge
                        key={s.id}
                        className="bg-secondary text-foreground border-border text-[9px] font-mono"
                      >
                        {s.id}: {s.strength}
                      </Badge>
                    ))}

                    {!summary?.strongestModules?.length && (
                      <span className="text-xs text-muted-foreground font-mono">
                        —
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {modules.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {modules.map((mod) => (
                  <ModuleCard key={mod.id} mod={mod} />
                ))}
              </div>
            ) : (
              <div className="py-16 text-center text-muted-foreground font-mono text-sm">
                Aguardando dados dos módulos do Motor White...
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
