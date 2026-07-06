import React, { useEffect, useState } from "react";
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

/**
 * B35AL VIP HOME v5.5
 *
 * Painel visual: 300 giros.
 * Cerebro/historico/lista/calculadora/auditoria/DNA: ate 10K.
 * Puxadores: ultimas 3h reais por horario do ultimo giro recebido.
 * DNA Pos-Branco: separa leitura ativa de resultado confirmado.
 */
const LIVE_PANEL_DISPLAY_LIMIT = 300;
const LIVE_BRAIN_HISTORY_LIMIT = 10000;

// Compatibilidade com nomes antigos.
const LIVE_HISTORY_LIMIT = LIVE_PANEL_DISPLAY_LIMIT;
const FULL_HISTORY_LIMIT = LIVE_BRAIN_HISTORY_LIMIT;

const HISTORY_REFETCH_INTERVAL = 12000;
const LIVE_PULLERS_WINDOW_MINUTES = 180;
const LIVE_PULLERS_WINDOW_MS = LIVE_PULLERS_WINDOW_MINUTES * 60 * 1000;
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
  if (score >= 55) return "ATENCAO PARA BRANCO";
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
  if (score >= 55) return "Mercado em zona de atencao";
  return "Mercado frio para branco";
}

function getWhite3Label(strength: number) {
  if (strength >= 85) return "💎 Faixa estatistica muito alta";
  if (strength >= 65) return "🟢 Faixa estatistica alta";
  if (strength >= 40) return "🟡 Faixa estatistica intermediaria";
  return "🔴 Faixa estatistica baixa";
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
  if (distance <= 5) return "proximo";
  return "aguardando";
}

function getListStatusClass(status: string) {
  if (status === "ativo agora") {
    return "border-green-500/35 bg-green-500/15 text-green-300";
  }

  if (status === "proximo" || status === "próximo") {
    return "border-yellow-500/35 bg-yellow-500/15 text-yellow-300";
  }

  if (status === "passou") {
    return "border-white/10 bg-white/[0.035] text-muted-foreground";
  }

  return "border-blue-500/25 bg-blue-500/10 text-blue-300";
}

/**
 * Versao segura:
 * sem template string aninhada e sem caractere especial que corrompe no copiar/colar.
 */
function normalizeWhiteCalcMinute(total: number) {
  if (!Number.isFinite(total)) {
    return {
      minute: 0,
      formula: "sem calculo",
    };
  }

  if (total > 100) {
    const raw = total - 120;
    const minute = ((raw % 60) + 60) % 60;

    return {
      minute,
      formula:
        raw < 0
          ? String(total) + " - 120 = " + String(raw) + " -> " + String(minute)
          : String(total) + " - 120 = " + String(raw),
    };
  }

  if (total >= 60) {
    const minute = total - 60;

    return {
      minute,
      formula: String(total) + " - 60 = " + String(minute),
    };
  }

  return {
    minute: total,
    formula: String(total),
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
      label: "ATENCAO PARA BRANCO",
      emoji: "🟡",
      accent: "gold" as const,
      className: "border-yellow-500/35 bg-yellow-500/15 text-yellow-300",
    };
  }

  return {
    label: "SO OBSERVA",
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
  if (distance <= 5) return "proximo";
  if (distance <= 15) return "janela boa";
  if (distance <= 30) return "aguardando";
  return "longe";
}

function isWhiteResult(spin?: any | null) {
  if (!spin) return false;
  return spin.color === "white" || Number(spin.number) === 0;
}

function getSignalStatusClass(status: string) {
  if (
    status === "GREEN BRANCO" ||
    status === "GREEN CONTINUIDADE" ||
    status === "GREEN RETORNO ATE 4 CASAS" ||
    status === "GREEN BRANCO DUPLO"
  ) {
    return "border-white/40 bg-white/15 text-white shadow-[0_0_35px_rgba(255,255,255,0.18)]";
  }

  if (
    status === "SINAL ATIVO - CONFLUENCIA FORTE" ||
    status === "CONFLUENCIA FORTE" ||
    status === "CONFIRMADO COM CONFLUÊNCIA" ||
    status === "CONFIRMADO COM CONFLUENCIA"
  ) {
    return "border-green-500/40 bg-green-500/15 text-green-300 shadow-[0_0_35px_rgba(34,197,94,0.18)]";
  }

  if (
    status === "OBSERVA FORTE" ||
    status === "AGUARDANDO BRANCO ATE 4/4" ||
    status === "VALIDANDO G1" ||
    status === "VALIDANDO G0" ||
    status === "BRANCO DUPLO EM OBSERVACAO" ||
    status === "BRANCO DUPLO EM OBSERVAÇÃO" ||
    status === "POS-BRANCO ATIVO" ||
    status === "PÓS-BRANCO ATIVO"
  ) {
    return "border-yellow-500/40 bg-yellow-500/15 text-yellow-300 shadow-[0_0_35px_rgba(234,179,8,0.16)]";
  }

  if (
    status === "RED" ||
    status === "RED POS-BRANCO" ||
    status === "RED PÓS-BRANCO" ||
    status === "ENCERRADO SEM CONFIRMAÇÃO" ||
    status === "ENCERRADO SEM CONFIRMACAO"
  ) {
    return "border-red-500/40 bg-red-500/15 text-red-300 shadow-[0_0_35px_rgba(239,68,68,0.18)]";
  }

  if (status === "PRÓXIMO" || status === "PROXIMO") {
    return "border-blue-500/35 bg-blue-500/10 text-blue-300 shadow-[0_0_35px_rgba(59,130,246,0.12)]";
  }

  return "border-white/10 bg-white/[0.035] text-muted-foreground";
}

function getSignalAccent(status: string) {
  if (
    status === "GREEN BRANCO" ||
    status === "GREEN CONTINUIDADE" ||
    status === "GREEN RETORNO ATE 4 CASAS" ||
    status === "GREEN BRANCO DUPLO"
  ) {
    return "white" as const;
  }

  if (
    status === "SINAL ATIVO - CONFLUENCIA FORTE" ||
    status === "CONFLUENCIA FORTE" ||
    status === "CONFIRMADO COM CONFLUÊNCIA" ||
    status === "CONFIRMADO COM CONFLUENCIA"
  ) {
    return "green" as const;
  }

  if (
    status === "RED" ||
    status === "RED POS-BRANCO" ||
    status === "RED PÓS-BRANCO" ||
    status === "ENCERRADO SEM CONFIRMAÇÃO" ||
    status === "ENCERRADO SEM CONFIRMACAO"
  ) {
    return "red" as const;
  }

  if (
    status === "VALIDANDO G1" ||
    status === "VALIDANDO G0" ||
    status === "OBSERVA FORTE" ||
    status === "AGUARDANDO BRANCO ATE 4/4" ||
    status === "BRANCO DUPLO EM OBSERVACAO" ||
    status === "BRANCO DUPLO EM OBSERVAÇÃO" ||
    status === "POS-BRANCO ATIVO" ||
    status === "PÓS-BRANCO ATIVO"
  ) {
    return "gold" as const;
  }

  if (status === "PRÓXIMO" || status === "PROXIMO") return "blue" as const;
  return "default" as const;
}

function getMarketQualityAccent(temperature?: string) {
  if (temperature === "premium") return "blue" as const;
  if (temperature === "aquecido") return "green" as const;
  if (temperature === "neutro") return "gold" as const;
  if (temperature === "perigoso") return "red" as const;
  if (temperature === "frio") return "red" as const;
  return "default" as const;
}

function getHistoryDiagnosticAccent(diagnostic?: any) {
  if (!diagnostic) return "default" as const;
  if (diagnostic?.hasFull10k) return "green" as const;
  if (diagnostic?.usingFallback300 || diagnostic?.backendCutDetected) {
    return "red" as const;
  }
  if (toNumber(diagnostic?.returned, 0) > 300) return "gold" as const;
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
            <span>Indice</span>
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

  /**
   * Historico curto para o painel visual.
   * Este historico deve ficar leve.
   */
  const { data: spins } = useListVipSpins(
    { limit: LIVE_PANEL_DISPLAY_LIMIT },
    {
      query: {
        queryKey: getListVipSpinsQueryKey({ limit: LIVE_PANEL_DISPLAY_LIMIT }),
        refetchInterval: REFETCH_INTERVAL,
      },
    },
  );

  /**
   * Historico completo para o cerebro.
   * Agora carrega sempre, sem depender da aba aberta.
   */
  const { data: historySpins, isFetching: loadingHistory } = useListVipSpins(
    { limit: LIVE_BRAIN_HISTORY_LIMIT },
    {
      query: {
        queryKey: getListVipSpinsQueryKey({ limit: LIVE_BRAIN_HISTORY_LIMIT }),
        refetchInterval: HISTORY_REFETCH_INTERVAL,
        staleTime: 5000,
        refetchOnWindowFocus: false,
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
      alert("JSON invalido");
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

  /**
   * Novos retornos do backend v5.4/v5.4.1.
   * Mantem fallback para nao quebrar se o backend antigo ainda estiver rodando.
   */
  const backendVersion =
    statusAny?.backendVersion ??
    engineAny?.backendVersion ??
    "B35AL VIP HOME v5.5";

  const marketQuality =
    statusAny?.marketQuality ??
    engineAny?.marketQuality ??
    statusAny?.percentageEngine?.marketQuality ??
    {};

  const historyDiagnostic =
    statusAny?.historyDiagnostic ??
    engineAny?.historyDiagnostic ??
    statusAny?.percentageEngine?.historyDiagnostic ??
    {};

  const greenScoreState =
    statusAny?.greenScoreState ??
    engineAny?.greenScoreState ??
    statusAny?.percentageEngine?.greenScoreState ??
    {};

  const marketQualityScore = clampStrength(toNumber(marketQuality?.score, 0));
  const marketQualityLabel =
    marketQuality?.label ?? "Qualidade do mercado aguardando backend";
  const marketQualityTemperature = marketQuality?.temperature ?? "neutro";
  const marketQualityConfluence = marketQuality?.confluenceLevel ?? "baixa";
  const marketQualityBlock = Boolean(marketQuality?.shouldBlockGreen);
  const marketQualityObserve = Boolean(marketQuality?.shouldOnlyObserve);
  const marketQualityReasons = Array.isArray(marketQuality?.reasons)
    ? marketQuality.reasons
    : [];

  const diagnosticReturned = toNumber(historyDiagnostic?.returned, 0);
  const diagnosticTotalSaved = toNumber(historyDiagnostic?.totalSaved, 0);
  const diagnosticMissingTo10k = toNumber(
    historyDiagnostic?.missingTo10k,
    Math.max(0, LIVE_BRAIN_HISTORY_LIMIT - diagnosticReturned),
  );
  const diagnosticHasFull10k = Boolean(historyDiagnostic?.hasFull10k);
  const diagnosticUsingFallback300 = Boolean(
    historyDiagnostic?.usingFallback300,
  );
  const diagnosticBackendCut = Boolean(historyDiagnostic?.backendCutDetected);
  const diagnosticMessage =
    historyDiagnostic?.message ??
    "Diagnostico 10K aguardando retorno do backend";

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
    ? "CEREBRO SEGURANDO"
    : brainShouldRelaxRules
      ? "CEREBRO FLEXIBILIZANDO"
      : brainMode === "agressivo-controlado"
        ? "CEREBRO ATIVO"
        : brainMode === "normal"
          ? "CEREBRO NORMAL"
          : "CEREBRO CONSERVADOR";

  const white3House = statusAny?.white3House ?? engineAny?.white3House ?? {};

  const totalSpins = toNumber(status?.totalSpins ?? statsAny?.totalSpins, 0);
  const whiteCount = toNumber(status?.whiteCount ?? statsAny?.whiteCount, 0);

  const overallWhitePercent =
    toNumber(statsAny?.overallWhitePercent, 0) ||
    (totalSpins > 0 ? (whiteCount / totalSpins) * 100 : 0);

  const currentAbsence = toNumber(
    greenScoreState?.absence ?? statsAny?.currentAbsence,
    0,
  );
  const averageGap = toNumber(
    greenScoreState?.averageGap ?? statsAny?.averageGap,
    14,
  );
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

  /**
   * Separacao oficial:
   * liveSpins: 300 giros para visual.
   * brainHistory: 10K para cerebro.
   */
  const liveSpins = Array.isArray(spins) ? spins : [];
  const brainHistory = Array.isArray(historySpins) ? historySpins : [];
  const displayHistory = liveSpins.slice(0, LIVE_PANEL_DISPLAY_LIMIT);

  const historyRows =
    brainHistory.length > 0
      ? brainHistory.slice(0, LIVE_BRAIN_HISTORY_LIMIT)
      : displayHistory;

  const historyUsingFallback =
    brainHistory.length === 0 && displayHistory.length > 0;

  const loadedBrainHistoryTotal = brainHistory.length;
  const loadedPanelHistoryTotal = displayHistory.length;

  const effectiveBackendReturned =
    diagnosticReturned > 0 ? diagnosticReturned : loadedBrainHistoryTotal;

  const effectiveTotalSaved =
    diagnosticTotalSaved > 0
      ? diagnosticTotalSaved
      : Math.max(loadedBrainHistoryTotal, totalSpins);

  const effectiveMissingTo10k =
    diagnosticMissingTo10k > 0
      ? diagnosticMissingTo10k
      : Math.max(0, LIVE_BRAIN_HISTORY_LIMIT - loadedBrainHistoryTotal);

  const displayedHistoryTotal = Math.max(historyRows.length, totalSpins);

  const displayedHistoryWhiteCount = Math.max(
    historyRows.filter(isWhiteResult).length,
    whiteCount,
  );

  const historyWhitePercent =
    displayedHistoryTotal > 0
      ? (displayedHistoryWhiteCount / displayedHistoryTotal) * 100
      : 0;

  useEffect(() => {
    console.log("[B35 FRONT 10K]", {
      painel300: loadedPanelHistoryTotal,
      cerebro10k: loadedBrainHistoryTotal,
      historyRows: historyRows.length,
      fallback300: historyUsingFallback,
      backendReturned: effectiveBackendReturned,
      totalSaved: effectiveTotalSaved,
      missingTo10k: effectiveMissingTo10k,
      backendVersion,
      marketQuality: marketQualityLabel,
      limitePainel: LIVE_PANEL_DISPLAY_LIMIT,
      limiteCerebro: LIVE_BRAIN_HISTORY_LIMIT,
      observacao:
        loadedBrainHistoryTotal >= LIVE_BRAIN_HISTORY_LIMIT
          ? "OK: frontend recebeu 10K"
          : loadedBrainHistoryTotal > 0
            ? "ATENCAO: frontend pediu 10K, mas recebeu menos. Ver diagnostico backend/API."
            : "AGUARDANDO: historico 10K ainda nao chegou no hook.",
    });
  }, [
    loadedPanelHistoryTotal,
    loadedBrainHistoryTotal,
    historyRows.length,
    historyUsingFallback,
    effectiveBackendReturned,
    effectiveTotalSaved,
    effectiveMissingTo10k,
    backendVersion,
    marketQualityLabel,
  ]);

  const universalPullers = [8, 11, 2, 3];

  const nowMs = Date.now();

  const brainBaseSpins = brainHistory.length > 0 ? brainHistory : liveSpins;

  const sortedBrainSpins = [...brainBaseSpins].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime();
    const timeB = new Date(b.createdAt).getTime();

    return timeA - timeB;
  });

  const sortedLiveSpins = [...liveSpins].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime();
    const timeB = new Date(b.createdAt).getTime();

    return timeA - timeB;
  });

  /**
   * Puxadores 3h reais:
   * usa o horario do ultimo giro recebido como base,
   * volta 180 minutos e filtra brancos dentro dessa janela.
   */
  const lastBrainSpin =
    sortedBrainSpins.length > 0
      ? sortedBrainSpins[sortedBrainSpins.length - 1]
      : null;

  const lastBrainSpinMs = lastBrainSpin
    ? new Date(lastBrainSpin.createdAt).getTime()
    : nowMs;

  const pullerBaseMs =
    Number.isFinite(lastBrainSpinMs) && lastBrainSpinMs > 0
      ? lastBrainSpinMs
      : nowMs;

  const pullerStartMs = pullerBaseMs - LIVE_PULLERS_WINDOW_MS;

  const recentWhiteSpins = sortedBrainSpins.filter((spin) => {
    const time = new Date(spin.createdAt).getTime();

    if (!Number.isFinite(time)) return false;

    return isWhiteResult(spin) && time >= pullerStartMs && time <= pullerBaseMs;
  });

  const preWhitePullerRecords = recentWhiteSpins
    .map((white) => {
      const whiteIndex = sortedBrainSpins.findIndex(
        (spin) => spin.id === white.id,
      );

      const previousSpin =
        whiteIndex > 0 ? sortedBrainSpins[whiteIndex - 1] : null;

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
      ? "horario quente"
      : currentHourWhitePercent > 0 &&
          currentHourWhitePercent <= Math.max(1, overallWhitePercent - 1)
        ? "horario frio"
        : "horario neutro";

  const minuteTemperature =
    currentMinuteWhitePercent >= overallWhitePercent + 1
      ? "minuto quente"
      : currentMinuteWhitePercent > 0 &&
          currentMinuteWhitePercent <= Math.max(1, overallWhitePercent - 1)
        ? "minuto frio"
        : "minuto neutro";

  const nextHourProgression =
    nextHourWhitePercent > currentHourWhitePercent + 0.4
      ? "aquecendo para o proximo horario"
      : nextHourWhitePercent + 0.4 < currentHourWhitePercent
        ? "esfriando no proximo horario"
        : "progressao neutra";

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
        if (status === "proximo" || status === "próximo") return 1;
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
    listMinutes.find(
      (item) => item.status === "proximo" || item.status === "próximo",
    ) ??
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
        id: "grupo-" + String(index) + "-" + minutes.join("-"),
        type: "Grupo de 3 brancos",
        title: "3 brancos dentro de " + String(spanMinutes) + " min",
        source: group.map((spin) => fmtTime(spin.createdAt)).join(" | "),
        calculation: minutes.join(" + ") + " = " + String(sum),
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

  const calculatorConfirmedRows = sortedBrainSpins
    .map((spin, index) => {
      const isWhite = isWhiteResult(spin);

      if (!isWhite) return null;

      const previousSpin = index > 0 ? sortedBrainSpins[index - 1] : null;
      const nextSpin =
        index < sortedBrainSpins.length - 1
          ? sortedBrainSpins[index + 1]
          : null;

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
        id: "confirmado-" + String(spin.id),
        type: "Branco confirmado",
        title:
          String(previousNumber) +
          " + minuto " +
          String(whiteMinute) +
          " + " +
          String(nextNumber),
        source:
          String(previousNumber) +
          " antes | 0 em " +
          fmtTime(spin.createdAt) +
          " | " +
          String(nextNumber) +
          " depois",
        calculation:
          String(previousNumber) +
          " + " +
          String(whiteMinute) +
          " + " +
          String(nextNumber) +
          " = " +
          String(sum),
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
    const key = row.type + "-" + String(row.targetMinute);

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
    window: "ate " + String(GREEN_VALIDATION_HOUSES) + " casas",
    currentHouse: toNumber(activeGreenSignal?.currentHouse, 0),
    housesLeft: toNumber(
      activeGreenSignal?.housesLeft,
      GREEN_VALIDATION_HOUSES,
    ),
    status: activeGreenSignal?.status ?? "sem verde ativo no momento",
    reasons: [
      activeGreenSignal?.reason ?? getSemaphoreLabel(panelScore),
      "Casa atual: " +
        String(toNumber(activeGreenSignal?.currentHouse, 0)) +
        " de " +
        String(GREEN_VALIDATION_HOUSES),
      "Faltam: " +
        String(
          toNumber(activeGreenSignal?.housesLeft, GREEN_VALIDATION_HOUSES),
        ) +
        " casas",
      "Ausencia: " + String(currentAbsence) + " giros",
      "Quadrante: " + String(activeGreenSignal?.quadrant ?? currentQuadrant),
      "Cerebro: " + brainStatusLabel,
      "Modo: " + brainMode,
      "Mercado: " + brainMarketMode,
      "Qualidade: " +
        marketQualityLabel +
        " | " +
        String(marketQualityScore) +
        "/100",
      "Lista ativa: " +
        (activeListItem
          ? String(activeListItem.projectedHour ?? currentHour ?? 0).padStart(
              2,
              "0",
            ) +
            ":" +
            String(activeListItem.minute).padStart(2, "0")
          : "sem faixa ativa"),
      "Puxadores pre-branco 3h reais: " +
        (relevantPullers.length > 0
          ? relevantPullers
              .map(
                (item) =>
                  String(item.number) + " (" + String(item.count) + "x)",
              )
              .join(", ")
          : "sem puxador relevante"),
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
            ? String(relevantPullers[0].number) +
              " (" +
              String(relevantPullers[0].count) +
              "x)"
            : "sem puxador 2x",
        reason: "Nenhuma faixa da Lista B35AL esta ativa ou proxima agora.",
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
        result: "aguardando sincronizar horario do painel",
        targetSpinCount: 0,
        g0: null as any,
        g1: null as any,
        whiteHit: null as any,
        pullerLabel: "aguardando",
        reason:
          "O painel ainda nao sincronizou a hora atual para validar o alvo.",
      };
    }

    const target =
      String(targetHour).padStart(2, "0") +
      ":" +
      String(targetMinute).padStart(2, "0");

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
    let stage = "aguardando horario";
    let currentHouse = "pre-sinal";
    let result = "sem resultado ainda";

    if (whiteHit) {
      status = "GREEN BRANCO";
      stage = whiteHit.id === g0?.id ? "bateu no G0" : "bateu no G1";
      currentHouse = whiteHit.id === g0?.id ? "G0" : "G1";
      result = "branco confirmado as " + fmtTime(whiteHit.createdAt);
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
      result =
        String(g0?.number ?? "—") +
        " " +
        getColorName(g0?.color ?? "unknown") +
        " no G0";
    } else if (validationSpins.length >= 2 && !whiteHit) {
      status = "RED";
      stage = "encerrou sem branco";
      currentHouse = "fechado";
      result =
        "G0 " +
        String(g0?.number ?? "—") +
        " / G1 " +
        String(g1?.number ?? "—");
    } else if (targetPassed && !whiteHit) {
      status = "RED";
      stage = "horario passou";
      currentHouse = "fechado";
      result = "nao confirmou branco na janela";
    } else if (
      activeListItem.status === "proximo" ||
      activeListItem.status === "próximo"
    ) {
      status = "PROXIMO";
      stage = "pre-sinal";
      currentHouse = "aguardando";
      result = "faltam " + String(activeListItem.distance) + " min";
    }

    const pullerLabel =
      relevantPullers.length > 0
        ? relevantPullers
            .slice(0, 3)
            .map(
              (item) => String(item.number) + " (" + String(item.count) + "x)",
            )
            .join(", ")
        : supporterPullers.length > 0
          ? "apoios: " +
            supporterPullers
              .slice(0, 4)
              .map((item) => String(item.number))
              .join(", ")
          : "sem puxador 3h";

    const reason = [
      "Lista B35AL " + activeListItem.status,
      "Alvo " + target,
      "Cerebro " + brainStatusLabel,
      "Modo " + brainMode,
      "Mercado " + brainMarketMode,
      "Qualidade " + marketQualityLabel,
      "Puxadores 3h reais " + pullerLabel,
    ].join(" | ");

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

  const doubleWhiteDNA = (() => {
    const whiteItems = sortedBrainSpins
      .map((spin, index) => ({
        spin,
        index,
      }))
      .filter((item) => isWhiteResult(item.spin));

    const lastWhiteItem =
      whiteItems.length > 0 ? whiteItems[whiteItems.length - 1] : null;

    if (!lastWhiteItem) {
      return {
        active: false,
        status: "AGUARDANDO BRANCO",
        readingStatus: "AGUARDANDO BRANCO",
        resultStatus: "AGUARDANDO",
        title: "Sem branco recente",
        house: "—",
        score: 0,
        confidence: 0,
        lastWhiteTime: "—",
        puller: "sem puxador",
        decision: "aguardando novo branco para ativar o DNA pos-branco",
        resultDetail: "sem janela pos-branco ativa",
        isSignalActive: false,
        isGreen: false,
        isRed: false,
        reasons: [
          "Nenhum branco recente encontrado no historico ao vivo.",
          "O DNA do Branco Duplo so ativa apos um branco real.",
        ],
      };
    }

    const lastWhite = lastWhiteItem.spin;
    const lastWhitePosition = lastWhiteItem.index;
    const spinsAfterWhite = sortedBrainSpins.slice(lastWhitePosition + 1);
    const housesAfterWhite = spinsAfterWhite.length;
    const withinFourHouses = housesAfterWhite <= 4;
    const immediateObservation = housesAfterWhite === 0;
    const returnedWhite = spinsAfterWhite.find(isWhiteResult) ?? null;
    const whiteReturned = Boolean(returnedWhite);

    const previousSpin =
      lastWhitePosition > 0 ? sortedBrainSpins[lastWhitePosition - 1] : null;

    const previousNumber = Number(previousSpin?.number);

    const hasPreviousPuller =
      Number.isFinite(previousNumber) &&
      previousNumber !== 0 &&
      ((pullerCounts[previousNumber] ?? 0) >= 2 ||
        relevantPullers.some((item) => item.number === previousNumber));

    const hasRelevantPuller = hasPreviousPuller || relevantPullers.length > 0;

    const liveMarketStrong =
      panelScore >= 70 ||
      brainScore >= 70 ||
      brainConfidence >= 70 ||
      brainMode === "agressivo-controlado" ||
      brainShouldRelaxRules ||
      marketQualityTemperature === "premium" ||
      marketQualityTemperature === "aquecido";

    const listSupport =
      Boolean(activeListItem) &&
      (activeListItem?.status === "ativo agora" ||
        activeListItem?.status === "proximo" ||
        activeListItem?.status === "próximo" ||
        activeListStrength >= 60);

    const calculatorSupport = whiteCalculatorRows.some(
      (row) => row.inMentorList && row.hasPuller && row.distance <= 8,
    );

    const quadrantSupport =
      currentQuadrant !== "—" &&
      (currentQuadrant === "Q2" ||
        currentQuadrant === "Q3" ||
        currentQuadrant === "Q4");

    const absenceSupport = currentAbsence >= Math.max(8, averageGap * 0.7);

    const qualitySupport =
      marketQualityScore >= 65 &&
      !marketQualityBlock &&
      marketQualityTemperature !== "frio" &&
      marketQualityTemperature !== "perigoso";

    const score = clampStrength(
      (hasRelevantPuller ? 24 : 0) +
        (liveMarketStrong ? 22 : 0) +
        (listSupport ? 14 : 0) +
        (calculatorSupport ? 12 : 0) +
        (quadrantSupport ? 8 : 0) +
        (absenceSupport ? 7 : 0) +
        (qualitySupport ? 9 : 0) +
        (withinFourHouses ? 4 : 0),
    );

    const confidence = clampStrength(
      brainConfidence * 0.42 +
        brainScore * 0.24 +
        panelScore * 0.18 +
        marketQualityScore * 0.08 +
        (hasRelevantPuller ? 8 : 0),
    );

    const houseLabel = withinFourHouses
      ? String(housesAfterWhite) + "/4"
      : "4/4+";

    const returnedHouse = returnedWhite
      ? spinsAfterWhite.findIndex((spin) => spin.id === returnedWhite.id) + 1
      : null;

    const pullerLabel = hasPreviousPuller
      ? String(previousNumber) + " antes do branco"
      : relevantPullers.length > 0
        ? String(relevantPullers[0].number) +
          " (" +
          String(relevantPullers[0].count) +
          "x)"
        : "sem puxador relevante";

    let readingStatus = "POS-BRANCO ATIVO";
    let resultStatus = "AGUARDANDO";
    let status = "POS-BRANCO ATIVO";
    let title = "Observando continuidade";
    let decision = "observar ate 4 casas, sem confirmacao isolada";
    let resultDetail = "aguardando retorno do branco ate 4/4";

    if (whiteReturned) {
      if (returnedHouse === 1) {
        status = "GREEN BRANCO DUPLO";
        readingStatus = "GREEN BRANCO DUPLO";
        resultStatus = "GREEN BRANCO DUPLO";
        title = "Branco duplo imediato confirmado";
        decision = "novo branco veio na primeira casa apos o branco anterior";
        resultDetail =
          "green branco duplo confirmado as " + fmtTime(returnedWhite?.createdAt);
      } else {
        status = "GREEN RETORNO ATE 4 CASAS";
        readingStatus = "GREEN RETORNO ATE 4 CASAS";
        resultStatus = "GREEN RETORNO ATE 4 CASAS";
        title = "Branco retornou na janela";
        decision =
          "branco retornou dentro das 4 casas, casa " +
          String(returnedHouse ?? "-") +
          "/4";
        resultDetail =
          "green retorno confirmado as " + fmtTime(returnedWhite?.createdAt);
      }
    } else if (!withinFourHouses) {
      status = "RED POS-BRANCO";
      readingStatus = "ENCERRADO SEM CONFIRMACAO";
      resultStatus = "RED POS-BRANCO";
      title = "Janela pos-branco fechada";
      decision = "passou de 4 casas sem novo branco";
      resultDetail = "red pos-branco: janela 4/4 encerrada sem retorno";
    } else if (score >= 78 && confidence >= 70 && hasRelevantPuller) {
      status = "SINAL ATIVO - CONFLUENCIA FORTE";
      readingStatus = "CONFLUENCIA FORTE";
      resultStatus = "AGUARDANDO";
      title = "DNA forte para continuidade";
      decision =
        "sinal ativo por puxador + cerebro + mercado/lista/calculadora";
      resultDetail = "aguardando branco ate 4/4";
    } else if (score >= 58 && hasRelevantPuller) {
      status = "OBSERVA FORTE";
      readingStatus = "OBSERVA FORTE";
      resultStatus = "AGUARDANDO";
      title = "Confluencia parcial";
      decision = "tem puxador e contexto, mas ainda precisa confirmacao";
      resultDetail = "aguardando branco ate 4/4";
    } else if (immediateObservation) {
      status = "BRANCO DUPLO EM OBSERVACAO";
      readingStatus = "BRANCO DUPLO EM OBSERVACAO";
      resultStatus = "AGUARDANDO";
      title = "Possivel duplo imediato";
      decision = "aguardando primeira casa apos o branco";
      resultDetail = "aguardando casa 1/4";
    }

    const isSignalActive =
      !whiteReturned &&
      withinFourHouses &&
      (status === "SINAL ATIVO - CONFLUENCIA FORTE" ||
        status === "OBSERVA FORTE" ||
        status === "BRANCO DUPLO EM OBSERVACAO" ||
        status === "POS-BRANCO ATIVO");

    const isGreen =
      status === "GREEN RETORNO ATE 4 CASAS" ||
      status === "GREEN BRANCO DUPLO";

    const isRed = status === "RED POS-BRANCO";

    const reasons = [
      "Ultimo branco: " + fmtTime(lastWhite.createdAt),
      "Casa pos-branco: " + houseLabel,
      "Resultado: " + resultStatus,
      "Puxador: " + pullerLabel,
      "Puxadores 3h reais: " +
        (relevantPullers.length > 0
          ? relevantPullers
              .slice(0, 4)
              .map(
                (item) =>
                  String(item.number) + " (" + String(item.count) + "x)",
              )
              .join(", ")
          : "sem puxador 2x"),
      "Cerebro: " + brainStatusLabel + " | " + String(brainScore) + "/100",
      "Confianca: " + String(confidence) + "/100",
      "Mercado: " + brainMarketMode,
      "Qualidade: " +
        marketQualityLabel +
        " | " +
        String(marketQualityScore) +
        "/100",
      listSupport
        ? "Lista B35AL apoia a janela atual"
        : "Lista B35AL sem apoio forte agora",
      calculatorSupport
        ? "Calculadora do Branco apoia o minuto proximo"
        : "Calculadora sem confirmacao proxima",
      whiteReturned
        ? "Novo branco retornou dentro da janela"
        : withinFourHouses
          ? "Aguardando novo branco ate 4/4"
          : "Janela encerrada sem novo branco",
    ];

    return {
      active: true,
      status,
      readingStatus,
      resultStatus,
      title,
      house: houseLabel,
      score,
      confidence,
      lastWhiteTime: fmtTime(lastWhite.createdAt),
      puller: pullerLabel,
      decision,
      resultDetail,
      isSignalActive,
      isGreen,
      isRed,
      reasons,
    };
  })();

  const analysisReasons = [
    currentAbsence > averageGap
      ? "Ausencia acima da media: " +
        String(currentAbsence) +
        " giros contra media " +
        averageGap.toFixed(1)
      : "Ausencia ainda controlada: " +
        String(currentAbsence) +
        " giros contra media " +
        averageGap.toFixed(1),
    relevantPullers.length > 0
      ? "Puxadores pre-branco 3h reais: " +
        relevantPullers
          .slice(0, 4)
          .map((item) => String(item.number) + " (" + String(item.count) + "x)")
          .join(", ")
      : "Nenhuma pedra antecedeu o branco 2x ou mais nas ultimas 3h reais",
    "Qualidade do Mercado: " +
      marketQualityLabel +
      " | " +
      String(marketQualityScore) +
      "/100 | " +
      marketQualityTemperature,
    "Diagnostico 10K: retornou " +
      fmtNumber(effectiveBackendReturned) +
      " | salvo " +
      fmtNumber(effectiveTotalSaved) +
      " | faltam " +
      fmtNumber(effectiveMissingTo10k),
    "Cerebro: " +
      brainStatusLabel +
      " | " +
      String(brainScore) +
      "/100 | confianca " +
      String(brainConfidence) +
      "/100",
    "Sinal B35AL: " +
      b35alLiveSignal.status +
      " | alvo " +
      b35alLiveSignal.target +
      " | casa " +
      b35alLiveSignal.currentHouse,
    "DNA Branco Duplo: " +
      doubleWhiteDNA.status +
      " | resultado " +
      doubleWhiteDNA.resultStatus +
      " | casa " +
      doubleWhiteDNA.house +
      " | score " +
      String(doubleWhiteDNA.score) +
      "/100",
    "Modo de mercado: " + brainMarketMode,
    "Hora atual " +
      String(currentHour ?? "—") +
      "h em leitura: " +
      hourTemperature,
    "Proxima hora " + String(nextHour ?? "—") + "h: " + nextHourProgression,
    "Minuto atual " +
      String(currentMinute ?? "—") +
      " em leitura: " +
      minuteTemperature,
    "Quadrante atual: " + currentQuadrant,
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
                    Betou Double VIP - Painel Premium do Branco
                  </p>

                  <p className="text-[11px] text-muted-foreground mt-1 font-mono uppercase tracking-widest">
                    Semaforo • Cerebro Adaptativo • Lista B35AL • Calculadora •
                    DNA Pos-Branco • Puxadores 3h reais • Painel 300 • Cerebro
                    10K
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-yellow-500/40 bg-yellow-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-yellow-300 shadow-[0_0_18px_rgba(234,179,8,0.18)]">
                      Premium v5.5
                    </span>

                    <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-green-300">
                      {backendVersion}
                    </span>

                    <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-blue-300">
                      Cerebro Adaptativo
                    </span>

                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-muted-foreground">
                      Base {fmtNumber(loadedBrainHistoryTotal)}/10K + painel{" "}
                      {fmtNumber(loadedPanelHistoryTotal)}/300
                    </span>

                    <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-white">
                      DNA ate 4 casas
                    </span>

                    <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-[10px] font-black font-mono uppercase tracking-widest text-yellow-300">
                      Puxadores {LIVE_PULLERS_WINDOW_MINUTES} min
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <PremiumMiniCard
                  label="Horario de Brasilia"
                  value={fmtTime(currentNow)}
                  detail={fmtDate(currentNow)}
                  accent="blue"
                />

                <PremiumMiniCard
                  label="Conexao 24h"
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
                      : "aguardando conexao"
                  }
                  accent={status?.connected ? "green" : "red"}
                />

                <PremiumMiniCard
                  label="Qualidade"
                  value={String(marketQualityScore) + "/100"}
                  detail={marketQualityLabel}
                  accent={getMarketQualityAccent(marketQualityTemperature)}
                />

                <PremiumMiniCard
                  label="DNA Pos-Branco"
                  value={doubleWhiteDNA.status}
                  detail={"resultado: " + doubleWhiteDNA.resultStatus}
                  accent={getSignalAccent(doubleWhiteDNA.status)}
                />
              </div>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Fonte: Betou / Double VIP
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Fuso: Horario de Brasilia
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Atualizacao: {REFETCH_INTERVAL / 1000}s
                </span>

                <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-yellow-300">
                  Painel: {LIVE_PANEL_DISPLAY_LIMIT} giros
                </span>

                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-300">
                  Cerebro: {fmtNumber(loadedBrainHistoryTotal)}/
                  {fmtNumber(LIVE_BRAIN_HISTORY_LIMIT)}
                </span>

                <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-green-300">
                  Backend retornou: {fmtNumber(effectiveBackendReturned)}
                </span>

                <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-white">
                  Faltam 10K: {fmtNumber(effectiveMissingTo10k)}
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
                          DIAGNOSTICO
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
                          IMPORTACAO
                        </Button>
                      </div>

                      <div className="flex flex-col gap-2 bg-[#0a0a0a] p-3 rounded-md border border-border">
                        <h4 className="text-xs font-semibold font-mono text-muted-foreground uppercase flex items-center justify-between">
                          Diagnostico 10K
                          <span
                            className={
                              diagnosticHasFull10k
                                ? "text-green-500"
                                : diagnosticUsingFallback300 ||
                                    diagnosticBackendCut
                                  ? "text-red-500"
                                  : "text-yellow-300"
                            }
                          >
                            {diagnosticHasFull10k
                              ? "10K OK"
                              : diagnosticUsingFallback300 ||
                                  diagnosticBackendCut
                                ? "VERIFICAR"
                                : "PARCIAL"}
                          </span>
                        </h4>

                        <div className="font-mono text-[10px] text-muted-foreground whitespace-pre-wrap break-all max-h-32 overflow-y-auto custom-scrollbar">
                          {JSON.stringify(
                            {
                              backendVersion,
                              returned: effectiveBackendReturned,
                              totalSaved: effectiveTotalSaved,
                              missingTo10k: effectiveMissingTo10k,
                              hasFull10k: diagnosticHasFull10k,
                              usingFallback300: diagnosticUsingFallback300,
                              backendCutDetected: diagnosticBackendCut,
                              message: diagnosticMessage,
                            },
                            null,
                            2,
                          )}
                        </div>
                      </div>

                      {debugStream && (
                        <div className="flex flex-col gap-2 bg-[#0a0a0a] p-3 rounded-md border border-border">
                          <h4 className="text-xs font-semibold font-mono text-muted-foreground uppercase flex items-center justify-between">
                            Saida de Diagnostico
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
                className={
                  "rounded-3xl border p-5 " + getSemaphoreClass(panelScore)
                }
              >
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-muted-foreground">
                      Semaforo do Branco
                    </div>

                    <h2 className="mt-2 text-3xl md:text-5xl font-black font-mono uppercase tracking-tight">
                      {getSemaphoreEmoji(panelScore)}{" "}
                      {getSemaphoreLabel(panelScore)}
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed max-w-2xl">
                      {getMarketTemperature(panelScore)}. O semaforo recebe
                      influencia do Cerebro Adaptativo, Qualidade do Mercado,
                      Diagnostico 10K, Lista B35AL, puxadores 3h reais,
                      Calculadora e DNA Pos-Branco.
                    </p>
                  </div>

                  <div className="rounded-[2rem] border border-white/15 bg-black/35 p-5 text-center min-w-[170px]">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                      Indice B35AL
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
                          Verde ativo em validacao
                        </div>

                        <div className="mt-1 text-2xl font-black font-mono text-green-300">
                          CASA {currentGreenValidation.currentHouse}/
                          {GREEN_VALIDATION_HOUSES}
                        </div>

                        <div className="mt-1 text-xs text-muted-foreground">
                          {currentGreenValidation.status}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 min-w-[260px]">
                        <PremiumMiniCard
                          label="Casa atual"
                          value={
                            String(currentGreenValidation.currentHouse) +
                            "/" +
                            String(GREEN_VALIDATION_HOUSES)
                          }
                          detail={
                            currentGreenValidation.currentHouse === 0
                              ? "aguardando casa 1"
                              : "validando casa " +
                                String(currentGreenValidation.currentHouse)
                          }
                          accent="blue"
                        />

                        <PremiumMiniCard
                          label="Restam"
                          value={String(currentGreenValidation.housesLeft)}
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
                        Cerebro Adaptativo
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        {brainStatusLabel}
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Modo:{" "}
                        <span className="text-yellow-300">{brainMode}</span> •
                        Mercado:{" "}
                        <span className="text-blue-300">{brainMarketMode}</span>
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                        {brainShouldHold
                          ? "O cerebro esta segurando porque a confirmacao recente ainda esta fraca."
                          : brainShouldRelaxRules
                            ? "O cerebro autorizou flexibilizar porque o mercado mudou e existe confluencia adaptativa."
                            : "O cerebro esta influenciando o semaforo sem soltar verde falso."}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
                      <PremiumMiniCard
                        label="Cerebro"
                        value={String(brainScore) + "/100"}
                        detail="leitura adaptativa"
                        accent={brainAccent as any}
                      />

                      <PremiumMiniCard
                        label="Confianca"
                        value={String(brainConfidence) + "/100"}
                        detail="seguranca da leitura"
                        accent="blue"
                      />

                      <PremiumMiniCard
                        label="Score final"
                        value={String(panelScore) + "/100"}
                        detail="impacto no semaforo"
                        accent="gold"
                      />

                      <PremiumMiniCard
                        label="Aprendizado"
                        value={String(brainLearningScore) + "/100"}
                        detail="auditoria verde"
                        accent="green"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 rounded-3xl border border-purple-500/25 bg-purple-500/10 p-4 shadow-[0_0_35px_rgba(168,85,247,0.10)]">
                  <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-purple-300">
                        Qualidade do Mercado
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        {marketQualityLabel}
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Temperatura:{" "}
                        <span className="text-yellow-300">
                          {marketQualityTemperature}
                        </span>{" "}
                        • Confluencia:{" "}
                        <span className="text-blue-300">
                          {marketQualityConfluence}
                        </span>
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                        {marketQualityBlock
                          ? "Mercado bloqueando verde automatico por falta de confluencia segura."
                          : marketQualityObserve
                            ? "Mercado em observacao forte, ainda sem confirmacao premium."
                            : "Mercado liberado para validacao do motor quando houver sinal."}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
                      <PremiumMiniCard
                        label="Qualidade"
                        value={String(marketQualityScore) + "/100"}
                        detail={marketQualityTemperature}
                        accent={getMarketQualityAccent(marketQualityTemperature)}
                      />

                      <PremiumMiniCard
                        label="Confluencia"
                        value={String(marketQualityConfluence)}
                        detail={marketQualityBlock ? "bloqueando" : "liberada"}
                        accent={marketQualityBlock ? "red" : "green"}
                      />

                      <PremiumMiniCard
                        label="10K retornou"
                        value={fmtNumber(effectiveBackendReturned)}
                        detail={diagnosticMessage}
                        accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                      />

                      <PremiumMiniCard
                        label="Faltam"
                        value={fmtNumber(effectiveMissingTo10k)}
                        detail="para fechar 10K"
                        accent={
                          effectiveMissingTo10k <= 0
                            ? "green"
                            : effectiveMissingTo10k <= 1000
                              ? "gold"
                              : "red"
                        }
                      />
                    </div>
                  </div>
                </div>

                <div
                  className={
                    "mt-5 rounded-3xl border p-4 " +
                    getSignalStatusClass(b35alLiveSignal.status)
                  }
                >
                  <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.28em]">
                        Sinal B35AL ao vivo
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        {b35alLiveSignal.status}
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
                        value={String(b35alLiveSignal.targetSpinCount) + "/2"}
                        detail={
                          b35alLiveSignal.g0
                            ? "G0: " + String(b35alLiveSignal.g0.number)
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

                <div
                  className={
                    "mt-5 rounded-3xl border p-4 " +
                    getSignalStatusClass(doubleWhiteDNA.status)
                  }
                >
                  <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.28em]">
                        DNA do Branco Duplo - Pos-Branco 10K
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        {doubleWhiteDNA.status}
                      </div>

                      <div className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Leitura:{" "}
                        <span className="text-yellow-300">
                          {doubleWhiteDNA.readingStatus}
                        </span>{" "}
                        • Resultado:{" "}
                        <span className="text-white">
                          {doubleWhiteDNA.resultStatus}
                        </span>{" "}
                        • Casa:{" "}
                        <span className="text-blue-300">
                          {doubleWhiteDNA.house}
                        </span>
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                        {doubleWhiteDNA.decision}
                      </div>

                      <div className="mt-1 text-[11px] text-yellow-300 leading-relaxed">
                        {doubleWhiteDNA.resultDetail}
                      </div>

                      <div className="mt-2 text-[10px] text-muted-foreground leading-relaxed">
                        Analisa branco duplo imediato e retorno ate 4 casas,
                        usando historico 10K, ultimos 300 giros, puxadores 3h
                        reais, Lista B35AL, Calculadora, Qualidade do Mercado e
                        Cerebro Adaptativo.
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
                      <PremiumMiniCard
                        label="Score DNA"
                        value={String(doubleWhiteDNA.score) + "/100"}
                        detail={doubleWhiteDNA.status}
                        accent={getSignalAccent(doubleWhiteDNA.status)}
                      />

                      <PremiumMiniCard
                        label="Confianca"
                        value={String(doubleWhiteDNA.confidence) + "/100"}
                        detail="forca do cerebro"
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
                        detail="janela ate 4 casas"
                        accent="blue"
                      />

                      <PremiumMiniCard
                        label="Puxador"
                        value={doubleWhiteDNA.puller}
                        detail="ultimas 3h reais"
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
                        key={reason + "-" + String(index)}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[10px] text-muted-foreground"
                      >
                        <span className="text-white">●</span> {reason}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-2">
                  {analysisReasons.slice(0, 6).map((reason, index) => (
                    <div
                      key={reason + "-" + String(index)}
                      className="rounded-2xl border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-muted-foreground"
                    >
                      <span className="text-yellow-300">●</span> {reason}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <PremiumMiniCard
                  label="Ausencia atual"
                  value={fmtNumber(currentAbsence)}
                  detail={
                    "media " +
                    averageGap.toFixed(1) +
                    " | max. " +
                    fmtNumber(maxGap)
                  }
                  accent="gold"
                />

                <PremiumMiniCard
                  label="Frequencia branco"
                  value={fmtPercent(overallWhitePercent)}
                  detail={fmtNumber(whiteCount) + " brancos"}
                  accent="white"
                />

                <PremiumMiniCard
                  label="Qualidade mercado"
                  value={String(marketQualityScore) + "/100"}
                  detail={marketQualityLabel}
                  accent={getMarketQualityAccent(marketQualityTemperature)}
                />

                <PremiumMiniCard
                  label="Mercado"
                  value={brainMarketMode}
                  detail={String(brainConfidence) + "/100 confianca"}
                  accent="blue"
                />

                <PremiumMiniCard
                  label="Lista B35AL"
                  value={activeListItem ? activeListItem.status : "aguardando"}
                  detail={
                    activeListItem
                      ? String(
                          activeListItem.projectedHour ?? currentHour ?? 0,
                        ).padStart(2, "0") +
                        ":" +
                        String(activeListItem.minute).padStart(2, "0")
                      : "sem faixa ativa"
                  }
                  accent={activeListItem ? "gold" : "default"}
                />

                <PremiumMiniCard
                  label="Puxadores 3h reais"
                  value={fmtNumber(relevantPullers.length)}
                  detail={
                    fmtNumber(supporterPullers.length) + " apoios/contextos"
                  }
                  accent="green"
                />

                <PremiumMiniCard
                  label="Diagnostico 10K"
                  value={
                    fmtNumber(effectiveBackendReturned) +
                    "/" +
                    fmtNumber(LIVE_BRAIN_HISTORY_LIMIT)
                  }
                  detail={diagnosticMessage}
                  accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                />

                <PremiumMiniCard
                  label="Cerebro 10K"
                  value={
                    fmtNumber(loadedBrainHistoryTotal) +
                    "/" +
                    fmtNumber(LIVE_BRAIN_HISTORY_LIMIT)
                  }
                  detail={
                    loadedBrainHistoryTotal >= LIVE_BRAIN_HISTORY_LIMIT
                      ? "10K carregado"
                      : loadedBrainHistoryTotal > 0
                        ? "backend entregou menos"
                        : "aguardando historico"
                  }
                  accent={
                    loadedBrainHistoryTotal >= LIVE_BRAIN_HISTORY_LIMIT
                      ? "green"
                      : loadedBrainHistoryTotal > 0
                        ? "gold"
                        : "red"
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center gap-1 mb-6 border-b border-yellow-500/20 rounded-2xl bg-white/[0.025] px-2 pt-2 overflow-x-auto">
          <button
            onClick={() => setTab("panel")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "panel"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <LayoutGrid className="h-4 w-4" /> Painel
          </button>

          <button
            onClick={() => setTab("list")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "list"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <ListChecks className="h-4 w-4" /> Lista B35AL
          </button>

          <button
            onClick={() => setTab("calculator")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "calculator"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <Calculator className="h-4 w-4" /> Calculadora
          </button>

          <button
            onClick={() => setTab("mentor")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "mentor"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <Activity className="h-4 w-4" /> Mentor
          </button>

          <button
            onClick={() => setTab("brain")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "brain"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <Diamond className="h-4 w-4" /> Cerebro
          </button>

          <button
            onClick={() => setTab("history")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "history"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <Eye className="h-4 w-4" /> Historico 10K
          </button>

          <button
            onClick={() => setTab("audit")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "audit"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <ShieldCheck className="h-4 w-4" /> Auditoria
          </button>

          <button
            onClick={() => setTab("b35")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "b35"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-muted-foreground hover:text-foreground")
            }
          >
            <Boxes className="h-4 w-4" /> Motor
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
                        Indice Adaptativo
                      </p>

                      <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                        B35AL
                      </p>
                    </div>

                    <div className="flex items-center gap-4">
                      <div
                        className={
                          "h-14 w-14 rounded-full flex items-center justify-center shrink-0 transition-all duration-500 " +
                          getSemaphoreClass(panelScore)
                        }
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
                        Frequencia do Branco
                      </p>

                      <p className="text-3xl font-black font-mono text-yellow-300">
                        {fmtPercent(overallWhitePercent)}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="border-border bg-card shadow-sm relative overflow-hidden rounded-3xl">
                    <div
                      className={
                        "absolute inset-0 bg-yellow-400/5 transition-opacity duration-1000 " +
                        (currentAbsence > averageGap
                          ? "opacity-100"
                          : "opacity-0")
                      }
                    />

                    <CardContent className="p-4 flex flex-col justify-center h-full relative z-10">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                        Ausencia Atual
                      </p>

                      <div className="flex items-baseline gap-2">
                        <p className="text-3xl font-black font-mono text-foreground">
                          {currentAbsence}
                        </p>

                        <p className="text-xs font-mono text-muted-foreground">
                          media: {averageGap.toFixed(1)}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>

              <Card className="border-blue-500/20 bg-gradient-to-br from-[#071018] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(59,130,246,0.10)] rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-blue-500/20">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-blue-300 font-mono flex items-center justify-between">
                    <span>Cerebro Adaptativo - Influencia no Semaforo</span>

                    <span className="text-[10px] text-muted-foreground">
                      {brainStatusLabel}
                    </span>
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <PremiumMiniCard
                      label="Cerebro"
                      value={String(brainScore) + "/100"}
                      detail={brainMode}
                      accent={brainAccent as any}
                    />

                    <PremiumMiniCard
                      label="Confianca"
                      value={String(brainConfidence) + "/100"}
                      detail="seguranca"
                      accent="blue"
                    />

                    <PremiumMiniCard
                      label="Aprendizado"
                      value={String(brainLearningScore) + "/100"}
                      detail="auditoria"
                      accent="green"
                    />

                    <PremiumMiniCard
                      label="DNA Pos-Branco"
                      value={String(doubleWhiteDNA.score) + "/100"}
                      detail={doubleWhiteDNA.resultStatus}
                      accent={getSignalAccent(doubleWhiteDNA.status)}
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {(brainReasons.length > 0
                      ? brainReasons.slice(0, 6)
                      : analysisReasons.slice(0, 6)
                    ).map((reason: string, index: number) => (
                      <div
                        key={reason + "-" + String(index)}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                      >
                        <span className="text-blue-300">-</span> {reason}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-purple-500/20 bg-gradient-to-br from-[#100718] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(168,85,247,0.10)] rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-purple-500/20">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-purple-300 font-mono flex items-center justify-between">
                    <span>Qualidade do Mercado + Diagnostico 10K</span>

                    <span className="text-[10px] text-muted-foreground">
                      {backendVersion}
                    </span>
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <PremiumMiniCard
                      label="Qualidade"
                      value={String(marketQualityScore) + "/100"}
                      detail={marketQualityLabel}
                      accent={getMarketQualityAccent(marketQualityTemperature)}
                    />

                    <PremiumMiniCard
                      label="Temperatura"
                      value={String(marketQualityTemperature)}
                      detail={"confluencia " + String(marketQualityConfluence)}
                      accent={getMarketQualityAccent(marketQualityTemperature)}
                    />

                    <PremiumMiniCard
                      label="Retornou"
                      value={fmtNumber(effectiveBackendReturned)}
                      detail="backend 10K"
                      accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                    />

                    <PremiumMiniCard
                      label="Salvos"
                      value={fmtNumber(effectiveTotalSaved)}
                      detail={"faltam " + fmtNumber(effectiveMissingTo10k)}
                      accent={
                        effectiveMissingTo10k <= 0
                          ? "green"
                          : effectiveMissingTo10k <= 1000
                            ? "gold"
                            : "red"
                      }
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {(marketQualityReasons.length > 0
                      ? marketQualityReasons.slice(0, 4)
                      : [
                          diagnosticMessage,
                          "Puxadores usando janela real de " +
                            String(LIVE_PULLERS_WINDOW_MINUTES) +
                            " minutos.",
                          marketQualityBlock
                            ? "Mercado bloqueando verde automatico."
                            : "Mercado sem bloqueio automatico agora.",
                          historyUsingFallback
                            ? "Frontend usando fallback visual."
                            : "Frontend usando base do cerebro quando disponivel.",
                        ]
                    ).map((reason: string, index: number) => (
                      <div
                        key={reason + "-" + String(index)}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                      >
                        <span className="text-purple-300">-</span> {reason}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {tab === "panel" ? (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
                  <div className="xl:col-span-8 flex flex-col gap-4 lg:gap-6">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
                      <Card className="border-yellow-500/30 bg-gradient-to-br from-[#11100b] via-card to-[#050505] lg:col-span-1 shadow-[0_0_28px_rgba(234,179,8,0.10)] rounded-3xl">
                        <CardContent className="p-5 flex flex-col justify-between h-full min-h-[150px]">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                              Indice Adaptativo
                            </p>

                            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest font-mono">
                              B35AL
                            </p>
                          </div>

                          <div className="flex items-center gap-4">
                            <div
                              className={
                                "h-14 w-14 rounded-full flex items-center justify-center shrink-0 transition-all duration-500 " +
                                getSemaphoreClass(panelScore)
                              }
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
                              Frequencia do Branco
                            </p>

                            <p className="text-3xl font-black font-mono text-yellow-300">
                              {fmtPercent(overallWhitePercent)}
                            </p>
                          </CardContent>
                        </Card>

                        <Card className="border-border bg-card shadow-sm relative overflow-hidden rounded-3xl">
                          <div
                            className={
                              "absolute inset-0 bg-yellow-400/5 transition-opacity duration-1000 " +
                              (currentAbsence > averageGap
                                ? "opacity-100"
                                : "opacity-0")
                            }
                          />

                          <CardContent className="p-4 flex flex-col justify-center h-full relative z-10">
                            <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-mono font-bold mb-1">
                              Ausencia Atual
                            </p>

                            <div className="flex items-baseline gap-2">
                              <p className="text-3xl font-black font-mono text-foreground">
                                {currentAbsence}
                              </p>

                              <p className="text-xs font-mono text-muted-foreground">
                                media: {averageGap.toFixed(1)}
                              </p>
                            </div>
                          </CardContent>
                        </Card>
                      </div>
                    </div>

                    <Card className="border-blue-500/20 bg-gradient-to-br from-[#071018] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(59,130,246,0.10)] rounded-3xl">
                      <CardHeader className="pb-3 pt-4 px-4 border-b border-blue-500/20">
                        <CardTitle className="text-xs font-bold uppercase tracking-widest text-blue-300 font-mono flex items-center justify-between">
                          <span>Cerebro Adaptativo - Influencia no Semaforo</span>

                          <span className="text-[10px] text-muted-foreground">
                            {brainStatusLabel}
                          </span>
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="p-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <PremiumMiniCard
                            label="Cerebro"
                            value={String(brainScore) + "/100"}
                            detail={brainMode}
                            accent={brainAccent as any}
                          />

                          <PremiumMiniCard
                            label="Confianca"
                            value={String(brainConfidence) + "/100"}
                            detail="seguranca"
                            accent="blue"
                          />

                          <PremiumMiniCard
                            label="Aprendizado"
                            value={String(brainLearningScore) + "/100"}
                            detail="auditoria"
                            accent="green"
                          />

                          <PremiumMiniCard
                            label="DNA Pos-Branco"
                            value={String(doubleWhiteDNA.score) + "/100"}
                            detail={doubleWhiteDNA.resultStatus}
                            accent={getSignalAccent(doubleWhiteDNA.status)}
                          />
                        </div>

                        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                          {(brainReasons.length > 0
                            ? brainReasons.slice(0, 6)
                            : analysisReasons.slice(0, 6)
                          ).map((reason: string, index: number) => (
                            <div
                              key={reason + "-" + String(index)}
                              className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                            >
                              <span className="text-blue-300">-</span> {reason}
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border-purple-500/20 bg-gradient-to-br from-[#100718] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(168,85,247,0.10)] rounded-3xl">
                      <CardHeader className="pb-3 pt-4 px-4 border-b border-purple-500/20">
                        <CardTitle className="text-xs font-bold uppercase tracking-widest text-purple-300 font-mono flex items-center justify-between">
                          <span>Qualidade do Mercado + Diagnostico 10K</span>

                          <span className="text-[10px] text-muted-foreground">
                            {backendVersion}
                          </span>
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="p-4">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <PremiumMiniCard
                            label="Qualidade"
                            value={String(marketQualityScore) + "/100"}
                            detail={marketQualityLabel}
                            accent={getMarketQualityAccent(marketQualityTemperature)}
                          />

                          <PremiumMiniCard
                            label="Temperatura"
                            value={String(marketQualityTemperature)}
                            detail={"confluencia " + String(marketQualityConfluence)}
                            accent={getMarketQualityAccent(marketQualityTemperature)}
                          />

                          <PremiumMiniCard
                            label="Retornou"
                            value={fmtNumber(effectiveBackendReturned)}
                            detail="backend 10K"
                            accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                          />

                          <PremiumMiniCard
                            label="Salvos"
                            value={fmtNumber(effectiveTotalSaved)}
                            detail={"faltam " + fmtNumber(effectiveMissingTo10k)}
                            accent={
                              effectiveMissingTo10k <= 0
                                ? "green"
                                : effectiveMissingTo10k <= 1000
                                  ? "gold"
                                  : "red"
                            }
                          />
                        </div>

                        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                          {(marketQualityReasons.length > 0
                            ? marketQualityReasons.slice(0, 4)
                            : [
                                diagnosticMessage,
                                "Puxadores usando janela real de " +
                                  String(LIVE_PULLERS_WINDOW_MINUTES) +
                                  " minutos.",
                                marketQualityBlock
                                  ? "Mercado bloqueando verde automatico."
                                  : "Mercado sem bloqueio automatico agora.",
                                historyUsingFallback
                                  ? "Frontend usando fallback visual."
                                  : "Frontend usando base do cerebro quando disponivel.",
                              ]
                          ).map((reason: string, index: number) => (
                            <div
                              key={reason + "-" + String(index)}
                              className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                            >
                              <span className="text-purple-300">-</span> {reason}
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border-yellow-500/20 bg-gradient-to-br from-[#0d0d0f] via-[#080808] to-[#030303] shadow-[0_0_35px_rgba(234,179,8,0.08)] rounded-3xl">
                      <CardHeader className="pb-3 pt-4 px-4 border-b border-yellow-500/20">
                        <CardTitle className="text-xs font-bold uppercase tracking-widest text-yellow-300 font-mono flex items-center justify-between">
                          <span>Historico Ao Vivo - Ultimos 300 Giros</span>

                          <span className="text-[10px] text-muted-foreground">
                            numero - hora:minuto:segundo - minuto
                          </span>
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="p-4">
                        <div className="flex flex-wrap gap-x-[4px] gap-y-2 md:gap-x-1.5 md:gap-y-2 h-[285px] overflow-y-auto content-start items-start pr-2 custom-scrollbar">
                          {liveSpins.map((spin, i) => {
                            const minute = getMinuteFromIso(spin.createdAt);

                            return (
                              <div
                                key={String(spin.id) + "-" + String(i)}
                                className="flex flex-col items-center gap-1"
                                title={
                                  "Giro #" +
                                  String(spin.id) +
                                  " - " +
                                  getColorName(spin.color) +
                                  " - " +
                                  fmtDateTime(spin.createdAt) +
                                  " - minuto " +
                                  String(minute ?? "-")
                                }
                              >
                                <div
                                  className={
                                    "flex items-center justify-center h-8 w-8 md:h-9 md:w-9 rounded-[7px] font-mono text-xs md:text-sm font-black transition-all duration-300 " +
                                    getChipColor(spin.color) +
                                    " " +
                                    (i === 0
                                      ? "ring-2 ring-yellow-400/80 ring-offset-2 ring-offset-background animate-pulse shadow-md z-10 scale-110 md:scale-100"
                                      : "")
                                  }
                                >
                                  {spin.number}
                                </div>

                                <span className="text-[8px] leading-none font-mono text-muted-foreground">
                                  {fmtTime(spin.createdAt)}
                                </span>

                                <span className="text-[8px] leading-none font-mono text-yellow-300">
                                  m{minute ?? "-"}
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
                            label="Comportamento por hora - Brasilia"
                            maxBuckets={24}
                          />
                        </CardContent>
                      </Card>

                      <Card className="border-border bg-card shadow-sm rounded-3xl">
                        <CardContent className="p-4 pt-5">
                          <DistributionChart
                            data={stats?.byMinute}
                            label="Comportamento por minuto - Brasilia"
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
                          Branco em ate 3 Casas
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="p-4">
                        <div className="flex items-center gap-4 mb-4">
                          <div
                            className={
                              "h-12 w-12 rounded-full flex items-center justify-center shrink-0 " +
                              getWhite3Color(white3Strength)
                            }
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
                          Leitura estatistica descritiva da janela Casa 0, Casa +1 e
                          Casa +2.
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="border-white/20 bg-white/[0.06] shadow-sm rounded-3xl">
                      <CardHeader className="pb-3 pt-4 px-4 border-b border-white/10">
                        <CardTitle className="text-xs font-bold uppercase tracking-widest text-white font-mono">
                          DNA Pos-Branco ate 4 Casas
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="p-4">
                        <div className="grid grid-cols-2 gap-2">
                          <PremiumMiniCard
                            label="Status"
                            value={doubleWhiteDNA.status}
                            detail={doubleWhiteDNA.title}
                            accent={getSignalAccent(doubleWhiteDNA.status)}
                          />

                          <PremiumMiniCard
                            label="Resultado"
                            value={doubleWhiteDNA.resultStatus}
                            detail={doubleWhiteDNA.resultDetail}
                            accent={getSignalAccent(doubleWhiteDNA.status)}
                          />

                          <PremiumMiniCard
                            label="Casa"
                            value={doubleWhiteDNA.house}
                            detail="janela pos-branco"
                            accent="blue"
                          />

                          <PremiumMiniCard
                            label="Score"
                            value={String(doubleWhiteDNA.score) + "/100"}
                            detail="DNA do duplo"
                            accent={getSignalAccent(doubleWhiteDNA.status)}
                          />
                        </div>

                        <p className="mt-4 text-[10px] text-muted-foreground leading-relaxed">
                          {doubleWhiteDNA.decision}
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="border-green-500/20 bg-green-500/[0.04] shadow-sm rounded-3xl">
                      <CardHeader className="pb-3 pt-4 px-4 border-b border-green-500/20">
                        <CardTitle className="text-xs font-bold uppercase tracking-widest text-green-300 font-mono">
                          Puxadores Pre-Branco - 3h Reais
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="p-4">
                        <div className="grid grid-cols-2 gap-2">
                          {relevantPullers.slice(0, 8).map((item) => (
                            <div
                              key={String(item.number)}
                              className="rounded-2xl border border-green-500/20 bg-green-500/10 p-3"
                            >
                              <div className="text-[9px] text-muted-foreground font-mono uppercase">
                                Puxador
                              </div>

                              <div className="mt-1 text-2xl font-black font-mono text-green-300">
                                {item.number}
                              </div>

                              <div className="text-[10px] text-muted-foreground">
                                {item.count}x antes do branco
                              </div>
                            </div>
                          ))}

                          {!relevantPullers.length && (
                            <div className="col-span-2 rounded-2xl border border-white/10 bg-white/[0.035] p-5 text-center text-xs text-muted-foreground font-mono">
                              Sem puxador 2x nas ultimas 3h reais.
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border-border bg-card shadow-sm rounded-3xl">
                      <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                        <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                          Ultimos Brancos
                        </CardTitle>
                      </CardHeader>

                      <CardContent className="p-0 flex-1 overflow-hidden relative min-h-[320px]">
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
                      Proxima Janela
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      A lista usa a base historica para marcar zonas quentes. A
                      forca final so e liberada quando o mercado ao vivo confirma
                      com cerebro, qualidade, puxadores 3h reais e DNA Pos-Branco.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <PremiumMiniCard
                        label="Hora atual"
                        value={String(currentHour ?? "-") + "h"}
                        detail={hourTemperature}
                        accent="blue"
                      />

                      <PremiumMiniCard
                        label="Proxima hora"
                        value={String(nextHour ?? "-") + "h"}
                        detail={nextHourProgression}
                        accent="gold"
                      />

                      <PremiumMiniCard
                        label="Decisao lista"
                        value={listDecisionLabel}
                        detail={String(listDecisionScore) + "/100"}
                        accent={
                          listDecisionScore >= 75
                            ? "green"
                            : listDecisionScore >= 55
                              ? "gold"
                              : "red"
                        }
                      />

                      <PremiumMiniCard
                        label="Qualidade"
                        value={String(marketQualityScore) + "/100"}
                        detail={marketQualityLabel}
                        accent={getMarketQualityAccent(marketQualityTemperature)}
                      />

                      <PremiumMiniCard
                        label="DNA Pos-Branco"
                        value={doubleWhiteDNA.resultStatus}
                        detail={"casa " + doubleWhiteDNA.house}
                        accent={getSignalAccent(doubleWhiteDNA.status)}
                      />

                      <PremiumMiniCard
                        label="Puxadores 3h"
                        value={fmtNumber(relevantPullers.length)}
                        detail={
                          relevantPullers.length > 0
                            ? relevantPullers
                                .slice(0, 3)
                                .map(
                                  (item) =>
                                    String(item.number) +
                                    " (" +
                                    String(item.count) +
                                    "x)",
                                )
                                .join(", ")
                            : "sem puxador 2x"
                        }
                        accent={relevantPullers.length > 0 ? "green" : "default"}
                      />
                    </div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                        Diagnostico da lista
                      </div>

                      <div className="mt-3 flex flex-col gap-2 text-[11px] text-muted-foreground leading-relaxed">
                        <div>
                          <span className="text-yellow-300">Base:</span>{" "}
                          {fmtNumber(effectiveBackendReturned)} retornados /{" "}
                          {fmtNumber(effectiveTotalSaved)} salvos.
                        </div>

                        <div>
                          <span className="text-yellow-300">Faltam 10K:</span>{" "}
                          {fmtNumber(effectiveMissingTo10k)} giros.
                        </div>

                        <div>
                          <span className="text-yellow-300">Mercado:</span>{" "}
                          {marketQualityLabel} - {marketQualityTemperature}.
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="xl:col-span-8 rounded-3xl border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between">
                      <span>Lista B35AL - horarios/faixas de observacao</span>

                      <span className="text-yellow-300">
                        {listMinutes.length} faixas
                      </span>
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {listMinutes.map((item) => (
                        <div
                          key={
                            String(item.projectedHour) + "-" + String(item.minute)
                          }
                          className={
                            "rounded-2xl border p-4 " +
                            getListStatusClass(item.status)
                          }
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                                Faixa
                              </div>

                              <div className="mt-1 text-3xl font-black font-mono text-white">
                                {String(
                                  item.projectedHour ?? currentHour ?? 0,
                                ).padStart(2, "0")}
                                :{String(item.minute).padStart(2, "0")}
                              </div>

                              <div className="mt-1 text-[10px] font-mono uppercase tracking-widest">
                                {item.status}
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                                Forca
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
                                Historico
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

                          <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3">
                            <div className="text-[8px] text-muted-foreground font-mono uppercase tracking-widest">
                              Confluencia atual
                            </div>

                            <div className="mt-1 text-[10px] text-muted-foreground leading-relaxed">
                              Cerebro {brainStatusLabel} - Qualidade{" "}
                              {marketQualityScore}/100 - DNA{" "}
                              {doubleWhiteDNA.resultStatus} - Puxadores 3h{" "}
                              {relevantPullers.length}
                            </div>
                          </div>
                        </div>
                      ))}

                      {!listMinutes.length && (
                        <div className="md:col-span-2 p-8 text-center text-xs text-muted-foreground font-mono">
                          LISTA AINDA SEM DADOS. AGUARDANDO HISTORICO OU ESTATISTICA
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
                      Progressao Automatica
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      A calculadora usa historico ao vivo, brancos recentes, Lista
                      B35AL, puxadores 3h reais, Qualidade do Mercado e Cerebro
                      Adaptativo para gerar minutos-alvo.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <PremiumMiniCard
                        label="Calculos gerados"
                        value={fmtNumber(whiteCalculatorRows.length)}
                        detail="lista interna sem duplicar"
                        accent="gold"
                      />

                      <PremiumMiniCard
                        label="Brancos 3h"
                        value={fmtNumber(recentWhiteSpins.length)}
                        detail="base da progressao"
                        accent="white"
                      />

                      <PremiumMiniCard
                        label="Qualidade"
                        value={String(marketQualityScore) + "/100"}
                        detail={marketQualityLabel}
                        accent={getMarketQualityAccent(marketQualityTemperature)}
                      />

                      <PremiumMiniCard
                        label="DNA Pos-Branco"
                        value={String(doubleWhiteDNA.score) + "/100"}
                        detail={doubleWhiteDNA.resultStatus}
                        accent={getSignalAccent(doubleWhiteDNA.status)}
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
                          <span className="text-white">3.</span> DNA pos-branco:
                          branco duplo ou retorno ate 4 casas so ganha forca com
                          puxador + cerebro + confluencia.
                        </div>

                        <div>
                          <span className="text-blue-300">4.</span> Puxadores:
                          leitura feita pela janela real de{" "}
                          {LIVE_PULLERS_WINDOW_MINUTES} minutos.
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
                        Progressao + Lista + Puxador + Cerebro
                      </span>
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {whiteCalculatorRows.map((row) => (
                        <div
                          key={row.id}
                          className={
                            "rounded-2xl border p-4 " + row.status.className
                          }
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
                                  ? String(row.projectedHour).padStart(2, "0") +
                                    ":" +
                                    String(row.targetMinute).padStart(2, "0")
                                  : "minuto " +
                                    String(row.targetMinute).padStart(2, "0")}{" "}
                                - {row.minuteLabel} - {row.distance} min
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                                Lista
                              </div>

                              <div className="mt-1 text-sm font-black font-mono">
                                {row.inMentorList ? "SIM" : "NAO"}
                              </div>

                              <div className="mt-2 text-[9px] font-mono uppercase tracking-widest text-muted-foreground">
                                Puxador
                              </div>

                              <div className="mt-1 text-sm font-black font-mono">
                                {row.hasPuller ? "SIM" : "NAO"}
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
                                Calculo
                              </div>

                              <div className="text-xs font-black font-mono">
                                {row.calculation}
                              </div>
                            </div>

                            <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                              <div className="text-[8px] text-muted-foreground font-mono uppercase">
                                Normalizacao
                              </div>

                              <div className="text-xs font-black font-mono">
                                {row.normalization}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3">
                            <div className="text-[8px] text-muted-foreground font-mono uppercase tracking-widest">
                              Confirmacoes do motor
                            </div>

                            <div className="mt-1 text-[10px] text-muted-foreground leading-relaxed">
                              Qualidade {marketQualityScore}/100 - Cerebro{" "}
                              {brainScore}/100 - DNA {doubleWhiteDNA.resultStatus} -
                              Puxadores 3h {relevantPullers.length}
                            </div>
                          </div>
                        </div>
                      ))}

                      {!whiteCalculatorRows.length && (
                        <div className="md:col-span-2 p-8 text-center text-xs text-muted-foreground font-mono">
                          CALCULADORA AGUARDANDO DADOS. E NECESSARIO HISTORICO AO
                          VIVO COM BRANCOS, PEDRA ANTES E PEDRA DEPOIS PARA GERAR A
                          LISTA.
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
                      mas precisam aparecer como pedra pre-branco para ganhar forca
                      real na janela de 3h.
                    </p>

                    <div className="grid grid-cols-2 gap-3">
                      {universalPullerDetails.map((item) => (
                        <div
                          key={item.number}
                          className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"
                        >
                          <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-widest">
                            Numero
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-yellow-300">
                            {item.number}
                          </div>

                          <div className="mt-1 text-xs text-muted-foreground">
                            {item.count}x antes do branco nas ultimas 3h reais
                          </div>

                          <div
                            className={
                              "mt-2 text-[10px] font-mono uppercase tracking-widest " +
                              (item.label === "relevante"
                                ? "text-green-400"
                                : item.label === "apoio/contexto"
                                  ? "text-yellow-300"
                                  : "text-muted-foreground")
                            }
                          >
                            {item.label}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                        Leitura 3h reais
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                        A janela de puxadores usa os ultimos{" "}
                        {LIVE_PULLERS_WINDOW_MINUTES} minutos a partir do ultimo giro
                        recebido, e nao apenas 180 giros.
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="xl:col-span-7 rounded-3xl border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Leitura do Mentor
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {analysisReasons.map((reason, index) => (
                        <div
                          key={reason + "-" + String(index)}
                          className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                        >
                          <span className="text-yellow-300">-</span> {reason}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="xl:col-span-12 rounded-3xl border-green-500/20 bg-green-500/[0.04] shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-green-500/20">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-green-300 font-mono">
                      Ranking dos Puxadores Pre-Branco - Ultimas 3h Reais
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {relevantPullers.map((item) => (
                        <div
                          key={"mentor-puller-" + String(item.number)}
                          className="rounded-2xl border border-green-500/20 bg-green-500/10 p-4"
                        >
                          <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-widest">
                            Puxador
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-green-300">
                            {item.number}
                          </div>

                          <div className="mt-1 text-xs text-muted-foreground">
                            {item.count}x antes do branco
                          </div>
                        </div>
                      ))}

                      {!relevantPullers.length && (
                        <div className="md:col-span-4 rounded-2xl border border-white/10 bg-white/[0.035] p-8 text-center text-xs text-muted-foreground font-mono">
                          NENHUM PUXADOR 2X ENCONTRADO NAS ULTIMAS 3H REAIS.
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>

            ) : tab === "brain" ? (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
                <Card className="xl:col-span-5 rounded-3xl border-yellow-500/30 bg-gradient-to-br from-[#151107] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(234,179,8,0.14)]">
                  <CardContent className="p-5">
                    <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                      Cerebro B35AL
                    </div>

                    <h2 className="mt-2 text-3xl font-black font-mono uppercase bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                      {brainStatusLabel}
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      O cerebro cruza Lista B35AL, horario atual, progressao para a
                      proxima hora, historico, mercado ao vivo, puxadores 3h reais,
                      auditoria verde, qualidade do mercado e DNA Pos-Branco.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <PremiumMiniCard
                        label="Score final"
                        value={String(panelScore) + "/100"}
                        detail="semaforo com inteligencia"
                        accent={
                          panelScore >= 75
                            ? "green"
                            : panelScore >= 55
                              ? "gold"
                              : "red"
                        }
                      />

                      <PremiumMiniCard
                        label="Modo cerebro"
                        value={brainMode}
                        detail={brainStatusLabel}
                        accent={brainAccent as any}
                      />

                      <PremiumMiniCard
                        label="Qualidade"
                        value={String(marketQualityScore) + "/100"}
                        detail={marketQualityLabel}
                        accent={getMarketQualityAccent(marketQualityTemperature)}
                      />

                      <PremiumMiniCard
                        label="DNA Pos-Branco"
                        value={String(doubleWhiteDNA.score) + "/100"}
                        detail={doubleWhiteDNA.resultStatus}
                        accent={getSignalAccent(doubleWhiteDNA.status)}
                      />
                    </div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                        Controle de seguranca
                      </div>

                      <div className="mt-3 flex flex-col gap-2 text-[11px] text-muted-foreground leading-relaxed">
                        <div>
                          <span className="text-yellow-300">Backend:</span>{" "}
                          {backendVersion}
                        </div>

                        <div>
                          <span className="text-yellow-300">Base:</span>{" "}
                          {fmtNumber(effectiveBackendReturned)} retornados /{" "}
                          {fmtNumber(effectiveTotalSaved)} salvos.
                        </div>

                        <div>
                          <span className="text-yellow-300">Fallback 300:</span>{" "}
                          {historyUsingFallback ? "SIM" : "NAO"}
                        </div>

                        <div>
                          <span className="text-yellow-300">Puxadores:</span>{" "}
                          janela real de {LIVE_PULLERS_WINDOW_MINUTES} minutos.
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="xl:col-span-7 rounded-3xl border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Explicacao do Cerebro Adaptativo
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="flex flex-col gap-2">
                      {(brainReasons.length > 0
                        ? brainReasons
                        : analysisReasons
                      ).map((reason: string, index: number) => (
                        <div
                          key={reason + "-" + String(index)}
                          className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                        >
                          <span className="text-blue-300">-</span> {reason}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="xl:col-span-12 rounded-3xl border-purple-500/20 bg-purple-500/[0.04] shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-purple-500/20">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-purple-300 font-mono">
                      Qualidade do Mercado no Cerebro
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <PremiumMiniCard
                        label="Qualidade"
                        value={String(marketQualityScore) + "/100"}
                        detail={marketQualityLabel}
                        accent={getMarketQualityAccent(marketQualityTemperature)}
                      />

                      <PremiumMiniCard
                        label="Temperatura"
                        value={String(marketQualityTemperature)}
                        detail="leitura operacional"
                        accent={getMarketQualityAccent(marketQualityTemperature)}
                      />

                      <PremiumMiniCard
                        label="Confluencia"
                        value={String(marketQualityConfluence)}
                        detail={marketQualityBlock ? "bloqueando" : "liberada"}
                        accent={marketQualityBlock ? "red" : "green"}
                      />

                      <PremiumMiniCard
                        label="Observacao"
                        value={marketQualityObserve ? "SIM" : "NAO"}
                        detail="modo cautela"
                        accent={marketQualityObserve ? "gold" : "green"}
                      />
                    </div>

                    <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                      {(marketQualityReasons.length > 0
                        ? marketQualityReasons.slice(0, 6)
                        : [
                            marketQualityLabel,
                            "Temperatura " + String(marketQualityTemperature),
                            "Confluencia " + String(marketQualityConfluence),
                            marketQualityBlock
                              ? "Bloqueio de verde ativo."
                              : "Sem bloqueio de verde agora.",
                          ]
                      ).map((reason: string, index: number) => (
                        <div
                          key={reason + "-" + String(index)}
                          className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-muted-foreground"
                        >
                          <span className="text-purple-300">-</span> {reason}
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <Card className="xl:col-span-12 rounded-3xl border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Base Historica 10K carregada para o Cerebro
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                    <PremiumMiniCard
                      label="Cerebro recebido"
                      value={
                        fmtNumber(loadedBrainHistoryTotal) +
                        " / " +
                        fmtNumber(FULL_HISTORY_LIMIT)
                      }
                      detail={
                        loadedBrainHistoryTotal >= FULL_HISTORY_LIMIT
                          ? "10K recebido pelo frontend"
                          : loadedBrainHistoryTotal > 0
                            ? "backend entregou menos que 10K"
                            : "aguardando backend"
                      }
                      accent={
                        loadedBrainHistoryTotal >= FULL_HISTORY_LIMIT
                          ? "green"
                          : loadedBrainHistoryTotal > 0
                            ? "gold"
                            : "red"
                      }
                    />

                    <PremiumMiniCard
                      label="Backend retornou"
                      value={fmtNumber(effectiveBackendReturned)}
                      detail={diagnosticMessage}
                      accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                    />

                    <PremiumMiniCard
                      label="Brancos na base"
                      value={fmtNumber(displayedHistoryWhiteCount)}
                      detail={fmtPercent(historyWhitePercent)}
                      accent="white"
                    />

                    <PremiumMiniCard
                      label="Base usada"
                      value={historyUsingFallback ? "300 fallback" : "10K cerebro"}
                      detail={
                        historyUsingFallback
                          ? "frontend caiu no historico curto"
                          : "cerebro usando historico completo"
                      }
                      accent={historyUsingFallback ? "red" : "green"}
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
                    detail="base historica"
                    accent="gold"
                  />

                  <PremiumMiniCard
                    label="Carregados"
                    value={
                      fmtNumber(loadedBrainHistoryTotal) +
                      " / " +
                      fmtNumber(FULL_HISTORY_LIMIT)
                    }
                    detail={
                      historyUsingFallback
                        ? "tabela usando 300 ao vivo"
                        : "base historica 10K"
                    }
                    accent={
                      loadedBrainHistoryTotal >= FULL_HISTORY_LIMIT
                        ? "green"
                        : loadedBrainHistoryTotal > 0
                          ? "gold"
                          : "red"
                    }
                  />

                  <PremiumMiniCard
                    label="Backend"
                    value={fmtNumber(effectiveBackendReturned)}
                    detail={backendVersion}
                    accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                  />

                  <PremiumMiniCard
                    label="Brancos"
                    value={fmtNumber(displayedHistoryWhiteCount)}
                    detail={fmtPercent(historyWhitePercent)}
                    accent="white"
                  />

                  <PremiumMiniCard
                    label="Faltam 10K"
                    value={fmtNumber(effectiveMissingTo10k)}
                    detail={diagnosticMessage}
                    accent={
                      effectiveMissingTo10k <= 0
                        ? "green"
                        : effectiveMissingTo10k <= 1000
                          ? "gold"
                          : "red"
                    }
                  />
                </div>

                <Card className="border-purple-500/20 bg-purple-500/[0.04] shadow-sm overflow-hidden rounded-3xl">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-purple-500/20">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-purple-300 font-mono flex items-center justify-between gap-3">
                      <span>Diagnostico 10K do Backend</span>

                      <span className="text-muted-foreground">
                        {diagnosticHasFull10k
                          ? "10K OK"
                          : diagnosticUsingFallback300 || diagnosticBackendCut
                            ? "verificar corte/fallback"
                            : "parcial"}
                      </span>
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <PremiumMiniCard
                        label="Total salvo"
                        value={fmtNumber(effectiveTotalSaved)}
                        detail="banco/historico"
                        accent="blue"
                      />

                      <PremiumMiniCard
                        label="Retornado"
                        value={fmtNumber(effectiveBackendReturned)}
                        detail="api /spins"
                        accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                      />

                      <PremiumMiniCard
                        label="Fallback 300"
                        value={diagnosticUsingFallback300 ? "SIM" : "NAO"}
                        detail={historyUsingFallback ? "frontend fallback" : "ok"}
                        accent={
                          diagnosticUsingFallback300 || historyUsingFallback
                            ? "red"
                            : "green"
                        }
                      />

                      <PremiumMiniCard
                        label="Corte backend"
                        value={diagnosticBackendCut ? "SIM" : "NAO"}
                        detail="limite detectado"
                        accent={diagnosticBackendCut ? "red" : "green"}
                      />
                    </div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                        Mensagem
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                        {diagnosticMessage}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-white/10 bg-card shadow-sm overflow-hidden rounded-3xl">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-white/10">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between gap-3">
                      <span>
                        Historico 10K - hora completa, quadrante e horario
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
                        <span>Numero</span>
                        <span>Cor</span>
                        <span>Hora</span>
                        <span>Quadrante</span>
                        <span>Horario Brasilia</span>
                      </div>

                      <div className="h-[650px] overflow-y-auto custom-scrollbar">
                        {loadingHistory && historyRows.length === 0 && (
                          <div className="p-8 text-center text-xs text-muted-foreground font-mono">
                            CARREGANDO HISTORICO...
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
                                className={
                                  "h-8 w-8 rounded-lg flex items-center justify-center font-mono text-sm font-black " +
                                  getChipColor(spin.color)
                                }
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
                            HISTORICO.
                          </div>
                        )}

                        {historyUsingFallback && historyRows.length > 0 && (
                          <div className="p-3 text-center text-[10px] text-yellow-300 font-mono uppercase tracking-widest bg-yellow-500/10 border-t border-yellow-500/20">
                            Base 10K ainda nao retornou a tabela completa. Exibindo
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
                      Auditoria da Forca Verde
                    </div>

                    <h2 className="mt-2 text-3xl font-black font-mono uppercase bg-gradient-to-r from-green-300 via-white to-yellow-100 bg-clip-text text-transparent">
                      Validacao +{GREEN_VALIDATION_HOUSES}
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      Toda forca verde deve ser validada em ate{" "}
                      {GREEN_VALIDATION_HOUSES} casas. Se nao bater branco dentro da
                      janela, registra como verde nao confirmou.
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
                        value={String(currentGreenValidation.score) + "/100"}
                        detail={currentGreenValidation.window}
                        accent={currentGreenValidation.active ? "green" : "gold"}
                      />

                      <PremiumMiniCard
                        label="Qualidade"
                        value={String(marketQualityScore) + "/100"}
                        detail={marketQualityLabel}
                        accent={getMarketQualityAccent(marketQualityTemperature)}
                      />

                      <PremiumMiniCard
                        label="DNA Pos-Branco"
                        value={doubleWhiteDNA.resultStatus}
                        detail={"casa " + doubleWhiteDNA.house}
                        accent={getSignalAccent(doubleWhiteDNA.status)}
                      />
                    </div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
                      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                        Controle do sinal
                      </div>

                      <div className="mt-3 flex flex-col gap-2 text-[11px] text-muted-foreground leading-relaxed">
                        {currentGreenValidation.reasons.slice(0, 6).map(
                          (reason, index) => (
                            <div key={"green-reason-" + String(index)}>
                              <span className="text-green-300">-</span> {reason}
                            </div>
                          ),
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="xl:col-span-8 rounded-3xl border-border bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-border/50">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono flex items-center justify-between">
                      <span>Historico de verdes</span>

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
                                    : "Registro " + String(index + 1)}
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
                                  : "verde nao confirmou"}
                              </Badge>
                            </div>

                            <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
                              <PremiumMiniCard
                                label="Score"
                                value={String(row.score ?? "-")}
                                accent="gold"
                              />

                              <PremiumMiniCard
                                label="Casa"
                                value={String(row.house ?? "-")}
                                accent={row.confirmed ? "green" : "red"}
                              />

                              <PremiumMiniCard
                                label="Minuto"
                                value={String(row.minute ?? "-")}
                                accent="blue"
                              />

                              <PremiumMiniCard
                                label="Quadrante"
                                value={String(row.quadrant ?? "-")}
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
                        <div className="text-4xl">B35</div>

                        <h3 className="mt-3 text-lg font-black font-mono uppercase">
                          Auditoria pronta
                        </h3>

                        <p className="mt-2 text-sm text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                          Ainda nao existe historico salvo de verdes confirmados ou
                          nao confirmados. Quando o verde ativar, esta tela mostra a
                          casa atual, as casas restantes e depois registra se
                          confirmou ou nao confirmou.
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="xl:col-span-12 rounded-3xl border-white/10 bg-card shadow-sm">
                  <CardHeader className="pb-3 pt-4 px-4 border-b border-white/10">
                    <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground font-mono">
                      Auditoria Pos-Branco
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                    <PremiumMiniCard
                      label="Leitura DNA"
                      value={doubleWhiteDNA.readingStatus}
                      detail={doubleWhiteDNA.title}
                      accent={getSignalAccent(doubleWhiteDNA.status)}
                    />

                    <PremiumMiniCard
                      label="Resultado DNA"
                      value={doubleWhiteDNA.resultStatus}
                      detail={doubleWhiteDNA.resultDetail}
                      accent={getSignalAccent(doubleWhiteDNA.status)}
                    />

                    <PremiumMiniCard
                      label="Casa"
                      value={doubleWhiteDNA.house}
                      detail="janela ate 4/4"
                      accent="blue"
                    />

                    <PremiumMiniCard
                      label="Puxador"
                      value={doubleWhiteDNA.puller}
                      detail="ultimas 3h reais"
                      accent={
                        doubleWhiteDNA.puller.includes("sem") ? "default" : "green"
                      }
                    />
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                <div>
                  <h2 className="text-lg font-bold font-mono uppercase tracking-tight">
                    Motor Estatistico B0-B35
                  </h2>

                  <p className="text-xs text-muted-foreground mt-1">
                    Modulos descritivos de leitura historica e estatistica focados
                    no branco do Double VIP Betou.
                  </p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <PremiumMiniCard
                    label="Modulos Ativos"
                    value={fmtNumber(summary?.activeModules ?? 0)}
                    accent="green"
                  />

                  <PremiumMiniCard
                    label="Total de Modulos"
                    value={fmtNumber(summary?.totalModules ?? 0)}
                    accent="blue"
                  />

                  <PremiumMiniCard
                    label="Indice Medio"
                    value={String(summary?.averageStrength?.toFixed(0) ?? 0)}
                    accent="gold"
                  />

                  <PremiumMiniCard
                    label="DNA Pos-Branco"
                    value={String(doubleWhiteDNA.score) + "/100"}
                    detail={doubleWhiteDNA.resultStatus}
                    accent={getSignalAccent(doubleWhiteDNA.status)}
                  />

                  <PremiumMiniCard
                    label="Qualidade"
                    value={String(marketQualityScore) + "/100"}
                    detail={marketQualityLabel}
                    accent={getMarketQualityAccent(marketQualityTemperature)}
                  />

                  <PremiumMiniCard
                    label="Puxadores 3h"
                    value={fmtNumber(relevantPullers.length)}
                    detail="pre-branco"
                    accent={relevantPullers.length > 0 ? "green" : "default"}
                  />

                  <PremiumMiniCard
                    label="Backend"
                    value={fmtNumber(effectiveBackendReturned)}
                    detail={backendVersion}
                    accent={getHistoryDiagnosticAccent(historyDiagnostic)}
                  />

                  <PremiumMiniCard
                    label="Faltam 10K"
                    value={fmtNumber(effectiveMissingTo10k)}
                    detail="base historica"
                    accent={
                      effectiveMissingTo10k <= 0
                        ? "green"
                        : effectiveMissingTo10k <= 1000
                          ? "gold"
                          : "red"
                    }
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
                    Aguardando dados dos modulos B0-B35...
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
          </div>
        </div>
      );
    }