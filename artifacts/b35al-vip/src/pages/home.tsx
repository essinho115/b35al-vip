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
                    className="absolute bottom-0 w-full bg-primary"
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

export default function Home() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"panel" | "b35">("panel");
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

  const white3House = statusAny?.white3House ?? engineAny?.white3House ?? {};

  const white3Strength = clampStrength(
    toNumber(
      statusAny?.white3HouseStrength ??
        engineAny?.white3HouseStrength ??
        white3House?.strength ??
        engineAny?.statisticalStrength ??
        0,
    ),
  );

  const white3Casa0 = white3House?.casa0 ?? white3House?.house0 ?? null;
  const white3Casa1 = white3House?.casa1 ?? white3House?.house1 ?? null;
  const white3Casa2 = white3House?.casa2 ?? white3House?.house2 ?? null;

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
      return "bg-primary text-primary-foreground border-2 border-primary-foreground/20 shadow-[0_0_8px_rgba(255,255,255,0.4)]";
    }

    if (color === "red") {
      return "bg-destructive text-destructive-foreground";
    }

    return "bg-[#111111] border border-white/10 text-white";
  };

  if (loadingStatus && !status) {
    return (
      <div className="min-h-screen bg-background text-foreground p-8 flex flex-col gap-6">
        <Skeleton className="h-16 w-full bg-card" />

        <div className="grid grid-cols-12 gap-6">
          <Skeleton className="h-[400px] col-span-8 bg-card" />
          <Skeleton className="h-[400px] col-span-4 bg-card" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground p-4 md:p-6 font-sans antialiased overflow-x-hidden">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 border-b border-border/50 pb-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-3 uppercase font-mono">
            <Activity className="text-primary h-6 w-6" />
            B35AL VIP ANALYTICS
            <span className="text-muted-foreground font-light ml-2 text-lg">
              — Double VIP Betou
            </span>
          </h1>

          <p className="text-xs text-muted-foreground mt-1">
            Painel estatístico ao vivo focado no branco do Double VIP Betou.
          </p>

          <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-2 font-mono">
            STATUS:
            <span className="flex items-center gap-1.5 font-bold">
              <span
                className={`h-2 w-2 rounded-full ${
                  status?.connected
                    ? "bg-green-500 animate-pulse shadow-[0_0_5px_#22c55e]"
                    : "bg-red-500"
                }`}
              />
              {status?.connected
                ? "CONECTADO"
                : status?.connecting
                  ? "CONECTANDO..."
                  : "DESCONECTADO"}
            </span>
            <span className="mx-2 text-border">/</span>
            TOTAL DE GIROS:
            <span className="text-foreground font-bold">
              {fmtNumber(status?.totalSpins)}
            </span>
            <span className="mx-2 text-border">/</span>
            TOTAL DE BRANCOS:
            <span className="text-foreground font-bold">
              {fmtNumber(status?.whiteCount)}
            </span>
            {status?.lastEventAt && (
              <>
                <span className="mx-2 text-border">/</span>
                ÚLTIMO EVENTO:
                <span className="text-foreground font-bold">
                  {fmtTime(status.lastEventAt)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {status?.connected ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDisconnect}
              disabled={disconnectStream.isPending}
              className="font-mono text-xs font-bold"
            >
              <Square className="h-3.5 w-3.5 mr-2" /> DESCONECTAR
            </Button>
          ) : (
            <Button
              variant="default"
              size="sm"
              onClick={handleConnect}
              disabled={connectStream.isPending}
              className="font-mono text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Play className="h-3.5 w-3.5 mr-2" /> CONECTAR
            </Button>
          )}

          <Dialog>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 bg-card border-border"
              >
                <Terminal className="h-4 w-4 text-muted-foreground" />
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
                    <Upload className="h-4 w-4 mr-2" /> EXECUTAR IMPORTAÇÃO
                  </Button>
                </div>

                {debugStream && (
                  <div className="flex flex-col gap-2 bg-[#0a0a0a] p-3 rounded-md border border-border">
                    <h4 className="text-xs font-semibold font-mono text-muted-foreground uppercase flex items-center justify-between">
                      Saída de Diagnóstico
                      <span
                        className={
                          debugStream.ok ? "text-green-500" : "text-red-500"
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
      </header>

      <div className="flex items-center gap-1 mb-6 border-b border-border/50">
        <button
          onClick={() => setTab("panel")}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors ${
            tab === "panel"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <LayoutGrid className="h-4 w-4" /> Painel
        </button>

        <button
          onClick={() => setTab("b35")}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors ${
            tab === "b35"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Boxes className="h-4 w-4" /> B0–B35
        </button>
      </div>

      {tab === "panel" ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
          <div className="xl:col-span-8 flex flex-col gap-4 lg:gap-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
              <Card className="border-border bg-card lg:col-span-1 shadow-sm">
                <CardContent className="p-5 flex flex-col justify-between h-full min-h-[140px]">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                      Força Estatística
                    </p>
                    <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                      Nível:
                      <span className="text-foreground ml-1">
                        {engine?.statisticalStrength ?? 0}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div
                      className={`h-12 w-12 rounded-full flex items-center justify-center shrink-0 ${getSemaphoreColor(
                        engine?.level,
                      )} transition-all duration-500`}
                    >
                      {engine?.level === "diamond" ||
                      engine?.level === "premium" ? (
                        <Diamond className="h-5 w-5 fill-white" />
                      ) : (
                        <AlertTriangle className="h-5 w-5" />
                      )}
                    </div>

                    <div className="overflow-hidden">
                      <h2 className="text-lg font-bold font-mono leading-tight">
                        {engine?.statisticalStrength ?? 0}
                        <span className="text-sm text-muted-foreground">
                          /100
                        </span>
                      </h2>
                      <p className="text-xs text-muted-foreground line-clamp-2 leading-tight mt-1">
                        {engine?.label || "Aguardando dados"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-2 gap-4 lg:col-span-2">
                <Card className="border-border bg-card shadow-sm">
                  <CardContent className="p-4 flex flex-col justify-center h-full">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                      Frequência do Branco
                    </p>
                    <p className="text-3xl font-black font-mono text-primary">
                      {fmtPercent(stats?.overallWhitePercent)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-sm relative overflow-hidden">
                  <div
                    className={`absolute inset-0 bg-primary/5 transition-opacity duration-1000 ${
                      (stats?.currentAbsence || 0) > (stats?.averageGap || 999)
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

                <p className="text-[10px] text-muted-foreground mt-3 leading-relaxed">
                  Leitura estatística da força do branco na janela Casa 0, Casa
                  +1 e Casa +2.
                </p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between">
                  <span>Ao Vivo — Giros Recentes (120)</span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="flex flex-wrap gap-[4px] md:gap-1.5 h-[160px] overflow-y-auto content-start items-start pr-2 custom-scrollbar">
                  {spins?.map((spin, i) => (
                    <div
                      key={`${spin.id}-${i}`}
                      className={`flex items-center justify-center h-7 w-7 md:h-8 md:w-8 rounded-[4px] font-mono text-xs md:text-sm font-bold transition-all duration-300 ${getChipColor(
                        spin.color,
                      )} ${
                        i === 0
                          ? "ring-2 ring-primary/80 ring-offset-2 ring-offset-background animate-pulse shadow-md z-10 scale-110 md:scale-100"
                          : ""
                      }`}
                      title={`Giro #${spin.id} - ${getColorName(
                        spin.color,
                      )} - ${fmtDateTime(spin.createdAt)}`}
                    >
                      {spin.number}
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
                    label="DISTRIBUIÇÃO POR HORA (0–23) — SÃO PAULO"
                    maxBuckets={24}
                  />
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-sm">
                <CardContent className="p-4 pt-5">
                  <DistributionChart
                    data={stats?.byMinute}
                    label="DISTRIBUIÇÃO POR MINUTO (0–59) — SÃO PAULO"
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
                                ? "text-primary"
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
                            ? "bg-primary"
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
                          <div className="h-6 w-6 rounded bg-primary flex items-center justify-center text-primary-foreground font-bold font-mono text-xs shadow-[0_0_5px_rgba(255,255,255,0.3)]">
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
      ) : (
        <div className="flex flex-col gap-6">
          <div>
            <h2 className="text-lg font-bold font-mono uppercase tracking-tight">
              Estratégias Estatísticas B0–B35
            </h2>
            <p className="text-xs text-muted-foreground mt-1">
              Módulos de leitura histórica e estatística focados no branco do
              Double VIP Betou.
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
                <p className="text-3xl font-black font-mono text-primary">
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
              Aguardando dados dos módulos B0–B35...
            </div>
          )}
        </div>
      )}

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
