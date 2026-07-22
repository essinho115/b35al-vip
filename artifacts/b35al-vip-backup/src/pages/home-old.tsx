import {
  CockpitPremium,
  MarketDNA,
  HistoricalIntelligence,
  AuditTimeline,
  BrainPanel,
  BrainDecisionPanel,
  BrainWeightsPanel,
  BrainLearningPanel,
  WhiteTimeline,
  runBrainEngine,
  applyBrainLearning,
  loadBrainWeights,
  saveBrainWeights,
} from "@/components/b35-premium";

import {
  buildMarketSignature,
  compareMarketSignatures,
} from "@/lib/oracle/marketSignature";

import { buildMarketMemory } from "@/lib/oracle/marketMemory";

import { buildOracleDecision } from "@/lib/oracle/oracleDecision";

import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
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

const REFETCH_INTERVAL = 1000;

/**
 * B35AL VIP — HISTÓRICO DUPLO
 *
 * LIVE_PANEL_DISPLAY_LIMIT:
 * usado somente para visual leve do painel, últimos giros e renderização.
 *
 * LIVE_BRAIN_HISTORY_LIMIT:
 * usado para cérebro, histórico, lista, calculadora, auditoria, estatística,
 * puxadores, branco duplo e leitura pós-branco.
 *
 * REGRA:
 * não usar os 300 giros visuais como base do cérebro quando o backend entregar 3000.
 */
const LIVE_PANEL_DISPLAY_LIMIT = 500;

// Cérebro operacional: leitura do momento sem pesar a tela
const LIVE_BRAIN_HISTORY_LIMIT = 3000;

// Cérebro profundo: histórico geral da IA
// Não renderizar esses giros na tela. Usar apenas para cálculo/resumo.
const DEEP_AI_HISTORY_LIMIT = 50000;

const HISTORY_REFETCH_INTERVAL = 1000;
const DEEP_HISTORY_REFETCH_INTERVAL = 12000;

// Compatibilidade com nomes antigos.
const LIVE_HISTORY_LIMIT = LIVE_PANEL_DISPLAY_LIMIT;
const FULL_HISTORY_LIMIT = LIVE_BRAIN_HISTORY_LIMIT;

const LIVE_PULLERS_WINDOW_MS = 3 * 60 * 60 * 1000;
const GREEN_VALIDATION_HOUSES = 2;
const TZ = "Europe/Lisbon";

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

type WhiteHourlyBrainStatus = "quente" | "normal" | "fria" | "sem-dados";

type WhiteHourlyBrainRow = {
  hour: string;
  totalWhites: number;
  whiteMinutes: string[];
  lastWhiteAt: string | null;
  lastWhiteMinute: string | null;
  averageGapMinutes: number | null;
  minGapMinutes: number | null;
  maxGapMinutes: number | null;
  currentAbsenceMinutes: number | null;
  recentSharePct: number;
  status: WhiteHourlyBrainStatus;
};

type WhiteHourlyBrainSummary = {
  totalWhites: number;
  totalHours: number;
  totalSpins: number;
  baseLimit: number;
  averageWhitesPerHour: number;
  hottestHour: WhiteHourlyBrainRow | null;
  coldestHour: WhiteHourlyBrainRow | null;
  currentHour: WhiteHourlyBrainRow | null;
  lastWhiteAt: string | null;
  lastWhiteHour: string | null;
  currentWhiteAbsenceMinutes: number | null;
  rows: WhiteHourlyBrainRow[];
};

function parseSpinTimeToDate(spin: any): Date | null {
  const raw =
    spin?.createdAt ??
    spin?.created_at ??
    spin?.time ??
    spin?.timestamp ??
    spin?.date ??
    spin?.created ??
    null;

  if (!raw) return null;

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed;

  if (typeof raw === "string") {
    const match = raw.match(/(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (match) {
      const now = new Date();
      const d = new Date(now);
      d.setHours(Number(match[1]), Number(match[2]), Number(match[3] ?? 0), 0);
      return d;
    }
  }

  return null;
}

function isWhiteSpin(spin: any): boolean {
  const color = String(
    spin?.color ?? spin?.cor ?? spin?.resultColor ?? "",
  ).toLowerCase();
  const number = Number(
    spin?.number ?? spin?.roll ?? spin?.result ?? spin?.value,
  );

  return (
    number === 0 || color === "white" || color === "branco" || color === "0"
  );
}

function formatHourKey(date: Date): string {
  const parts = hourFmt.formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";

  return `${hour.padStart(2, "0")}h`;
}

function formatMinuteKey(date: Date): string {
  const parts = minuteFmt.formatToParts(date);
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";

  return minute.padStart(2, "0");
}
function minutesBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

function SectionTitle({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="rounded-xl border border-white/10 bg-white/[0.05] p-2">
        <Icon className="h-5 w-5 text-yellow-300" />
      </div>
      <div>
        <CardTitle className="text-lg text-white">{title}</CardTitle>
        {subtitle ? (
          <p className="mt-1 text-xs text-zinc-400">{subtitle}</p>
        ) : null}
      </div>
    </div>
  );
}

function buildWhiteHourlyBrain(history: any[]): WhiteHourlyBrainSummary {
  const now = new Date();

  const source = Array.isArray(history)
    ? history.slice(0, LIVE_BRAIN_HISTORY_LIMIT)
    : [];

  const parsedSpins = source
    .map((spin) => {
      const date = parseSpinTimeToDate(spin);
      return date ? { spin, date } : null;
    })
    .filter(Boolean) as Array<{ spin: any; date: Date }>;

  const orderedSpins = [...parsedSpins].sort(
    (a, b) => a.date.getTime() - b.date.getTime(),
  );

  const whites = orderedSpins.filter((item) => isWhiteSpin(item.spin));

  const grouped = new Map<string, Date[]>();

  for (const item of whites) {
    const hour = formatHourKey(item.date);
    const list = grouped.get(hour) ?? [];
    list.push(item.date);
    grouped.set(hour, list);
  }

  const totalWhites = whites.length;
  const totalHours = Array.from(grouped.values()).filter(
    (list) => list.length > 0,
  ).length;

  /**
   * Média real por hora:
   * divide os brancos pelas 24 horas do dia.
   *
   * Antes estava dividindo só pelas horas que tiveram branco,
   * isso deixava a média mais alta do que deveria.
   */
  const averageWhitesPerHour =
    totalWhites > 0 ? Number((totalWhites / 24).toFixed(2)) : 0;

  const rows: WhiteHourlyBrainRow[] = Array.from({ length: 24 }).map(
    (_, index) => {
      const hour = String(index).padStart(2, "0") + "h";

      const dates = [...(grouped.get(hour) ?? [])].sort(
        (a, b) => a.getTime() - b.getTime(),
      );

      const gaps = dates
        .slice(1)
        .map((date, idx) => minutesBetween(dates[idx], date))
        .filter((gap) => Number.isFinite(gap));

      const totalWhitesInHour = dates.length;
      const lastWhiteDate = dates.length > 0 ? dates[dates.length - 1] : null;

      const averageGapMinutes =
        gaps.length > 0
          ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length)
          : null;

      const minGapMinutes = gaps.length > 0 ? Math.min(...gaps) : null;
      const maxGapMinutes = gaps.length > 0 ? Math.max(...gaps) : null;

      const whiteMinutes = dates.map(formatMinuteKey);

      const currentAbsenceMinutes = lastWhiteDate
        ? minutesBetween(lastWhiteDate, now)
        : null;

      const recentSharePct =
        totalWhites > 0
          ? Number(((totalWhitesInHour / totalWhites) * 100).toFixed(1))
          : 0;

      let status: WhiteHourlyBrainStatus = "sem-dados";

      if (totalWhitesInHour > 0) {
        if (
          averageWhitesPerHour > 0 &&
          totalWhitesInHour >= averageWhitesPerHour * 1.25
        ) {
          status = "quente";
        } else if (
          averageWhitesPerHour > 0 &&
          totalWhitesInHour <= averageWhitesPerHour * 0.55
        ) {
          status = "fria";
        } else {
          status = "normal";
        }
      }

      return {
        hour,
        totalWhites: totalWhitesInHour,
        whiteMinutes,
        lastWhiteAt: lastWhiteDate ? lastWhiteDate.toISOString() : null,
        lastWhiteMinute: lastWhiteDate ? formatMinuteKey(lastWhiteDate) : null,
        averageGapMinutes,
        minGapMinutes,
        maxGapMinutes,
        currentAbsenceMinutes,
        recentSharePct,
        status,
      };
    },
  );

  const rowsWithWhite = rows.filter((row) => row.totalWhites > 0);

  const hottestHour =
    rowsWithWhite.length > 0
      ? [...rowsWithWhite].sort((a, b) => b.totalWhites - a.totalWhites)[0]
      : null;

  const coldestHour =
    rowsWithWhite.length > 0
      ? [...rowsWithWhite].sort((a, b) => a.totalWhites - b.totalWhites)[0]
      : null;

  const nowHour = formatHourKey(now);
  const currentHour = rows.find((row) => row.hour === nowHour) ?? null;

  const lastWhiteDate =
    whites.length > 0 ? whites[whites.length - 1].date : null;

  const lastWhiteHour = lastWhiteDate ? formatHourKey(lastWhiteDate) : null;

  const currentWhiteAbsenceMinutes = lastWhiteDate
    ? minutesBetween(lastWhiteDate, now)
    : null;

  return {
    totalWhites,
    totalHours,
    totalSpins: parsedSpins.length,
    baseLimit: LIVE_BRAIN_HISTORY_LIMIT,
    averageWhitesPerHour,
    hottestHour,
    coldestHour,
    currentHour,
    lastWhiteAt: lastWhiteDate ? lastWhiteDate.toISOString() : null,
    lastWhiteHour,
    currentWhiteAbsenceMinutes,
    rows,
  };
}

const WHITE_HOURLY_ARCHIVE_STORAGE_KEY = "b35al-vip:white-hourly-archive:v1";
const WHITE_HOURLY_ARCHIVE_MAX_DAYS = 30;

type WhiteHourlyArchiveHour = {
  hour: string;
  totalSpins: number;
  totalWhites: number;
  whiteMinutes: string[];
  whitePercent: number;
  averageGapMinutes: number | null;
  minGapMinutes: number | null;
  maxGapMinutes: number | null;
};

type WhiteHourlyArchiveDay = {
  dateKey: string;
  label: string;
  totalSpins: number;
  totalWhites: number;
  whitePercent: number;
  hours: WhiteHourlyArchiveHour[];
  updatedAt: string;
};

type WhiteHourlyHistoricalComparison = {
  currentHour: string;
  previousDaysCount: number;
  previousDaysWithHourData: number;
  previousAverageWhites: number;
  previousMaxWhites: number;
  previousMinWhites: number;
  currentWhites: number;
  status: "atrasada" | "aquecida" | "normal" | "sem-base";
  message: string;
};

function formatArchiveDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatArchiveDateLabel(date: Date): string {
  return date.toLocaleDateString("pt-BR");
}

function calculateWhiteGapStats(dates: Date[]) {
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());

  const gaps = sorted
    .slice(1)
    .map((date, index) => minutesBetween(sorted[index], date))
    .filter((gap) => Number.isFinite(gap));

  return {
    averageGapMinutes:
      gaps.length > 0
        ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length)
        : null,
    minGapMinutes: gaps.length > 0 ? Math.min(...gaps) : null,
    maxGapMinutes: gaps.length > 0 ? Math.max(...gaps) : null,
  };
}

function buildWhiteHourlyArchiveDays(history: any[]): WhiteHourlyArchiveDay[] {
  const groupedByDay = new Map<string, Array<{ spin: any; date: Date }>>();

  for (const spin of history) {
    const date = parseSpinTimeToDate(spin);
    if (!date) continue;

    const dateKey = formatArchiveDateKey(date);
    const list = groupedByDay.get(dateKey) ?? [];

    list.push({ spin, date });
    groupedByDay.set(dateKey, list);
  }

  return Array.from(groupedByDay.entries())
    .map(([dateKey, items]) => {
      const sampleDate = items[0]?.date ?? new Date();

      const hours: WhiteHourlyArchiveHour[] = Array.from({ length: 24 }).map(
        (_, hourIndex) => {
          const hour = String(hourIndex).padStart(2, "0") + "h";

          const hourItems = items.filter(
            (item) =>
              Number(formatHourKey(item.date).replace("h", "")) === hourIndex,
          );

          const whiteItems = hourItems.filter((item) => isWhiteSpin(item.spin));
          const whiteDates = whiteItems.map((item) => item.date);
          const gapStats = calculateWhiteGapStats(whiteDates);

          const totalSpins = hourItems.length;
          const totalWhites = whiteItems.length;

          return {
            hour,
            totalSpins,
            totalWhites,
            whiteMinutes: whiteDates
              .sort((a, b) => a.getTime() - b.getTime())
              .map(formatMinuteKey),
            whitePercent:
              totalSpins > 0
                ? Number(((totalWhites / totalSpins) * 100).toFixed(2))
                : 0,
            averageGapMinutes: gapStats.averageGapMinutes,
            minGapMinutes: gapStats.minGapMinutes,
            maxGapMinutes: gapStats.maxGapMinutes,
          };
        },
      );

      const totalSpins = items.length;
      const totalWhites = items.filter((item) => isWhiteSpin(item.spin)).length;

      return {
        dateKey,
        label: formatArchiveDateLabel(sampleDate),
        totalSpins,
        totalWhites,
        whitePercent:
          totalSpins > 0
            ? Number(((totalWhites / totalSpins) * 100).toFixed(2))
            : 0,
        hours,
        updatedAt: new Date().toISOString(),
      };
    })
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

function readWhiteHourlyArchiveFromStorage(): WhiteHourlyArchiveDay[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(WHITE_HOURLY_ARCHIVE_STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeWhiteHourlyArchiveToStorage(days: WhiteHourlyArchiveDay[]) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      WHITE_HOURLY_ARCHIVE_STORAGE_KEY,
      JSON.stringify(days),
    );
  } catch {
    // Evita quebrar o painel caso o navegador bloqueie localStorage.
  }
}

function mergeWhiteHourlyArchiveDays(
  previous: WhiteHourlyArchiveDay[],
  incoming: WhiteHourlyArchiveDay[],
): WhiteHourlyArchiveDay[] {
  const map = new Map<string, WhiteHourlyArchiveDay>();

  for (const day of previous) {
    map.set(day.dateKey, day);
  }

  for (const day of incoming) {
    const existing = map.get(day.dateKey);

    if (!existing || day.totalSpins >= existing.totalSpins) {
      map.set(day.dateKey, day);
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, WHITE_HOURLY_ARCHIVE_MAX_DAYS);
}

function buildWhiteHourlyHistoricalComparison(
  archiveDays: WhiteHourlyArchiveDay[],
  currentHourRow: WhiteHourlyBrainRow | null,
): WhiteHourlyHistoricalComparison {
  const currentHour = currentHourRow?.hour ?? formatHourKey(new Date());
  const todayKey = formatArchiveDateKey(new Date());

  const previousDays = archiveDays.filter((day) => day.dateKey !== todayKey);

  const previousHourRows = previousDays
    .map((day) => day.hours.find((hour) => hour.hour === currentHour) ?? null)
    .filter(Boolean) as WhiteHourlyArchiveHour[];

  const rowsWithData = previousHourRows.filter((row) => row.totalSpins > 0);

  if (rowsWithData.length === 0) {
    return {
      currentHour,
      previousDaysCount: previousDays.length,
      previousDaysWithHourData: 0,
      previousAverageWhites: 0,
      previousMaxWhites: 0,
      previousMinWhites: 0,
      currentWhites: currentHourRow?.totalWhites ?? 0,
      status: "sem-base",
      message:
        "Ainda não existe base anterior suficiente para comparar esta hora.",
    };
  }

  const whites = rowsWithData.map((row) => row.totalWhites);
  const previousAverageWhites = Number(
    (whites.reduce((sum, value) => sum + value, 0) / whites.length).toFixed(2),
  );

  const previousMaxWhites = Math.max(...whites);
  const previousMinWhites = Math.min(...whites);
  const currentWhites = currentHourRow?.totalWhites ?? 0;

  let status: WhiteHourlyHistoricalComparison["status"] = "normal";
  let message = "Hora atual está dentro do comportamento médio anterior.";

  if (currentWhites === 0 && previousAverageWhites >= 1.5) {
    status = "atrasada";
    message =
      "Hora atual ainda sem branco, mas os dias anteriores tinham média relevante. Pressão horária aumentando.";
  } else if (currentWhites < previousAverageWhites - 1) {
    status = "atrasada";
    message =
      "Hora atual abaixo da média histórica abreviada. Observar retorno do branco.";
  } else if (currentWhites > previousAverageWhites + 1) {
    status = "aquecida";
    message =
      "Hora atual acima da média histórica. Possível retenção/aquecimento de branco.";
  }

  return {
    currentHour,
    previousDaysCount: previousDays.length,
    previousDaysWithHourData: rowsWithData.length,
    previousAverageWhites,
    previousMaxWhites,
    previousMinWhites,
    currentWhites,
    status,
    message,
  };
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
  return "text-zinc-400";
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
    return "border-white/10 bg-white/[0.035] text-zinc-400";
  }

  return "border-blue-500/25 bg-blue-500/10 text-blue-300";
}

/**
 * Versão segura:
 * sem template string aninhada e sem caractere especial que corrompe no copiar/colar.
 */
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
  if (distance <= 5) return "proximo";
  if (distance <= 15) return "janela boa";
  if (distance <= 30) return "aguardando";
  return "longe";
}

function isWhiteResult(spin?: any | null) {
  if (!spin) return false;

  const color = String(
    spin?.color ?? spin?.cor ?? spin?.resultColor ?? "",
  ).toLowerCase();

  const number = Number(
    spin?.number ?? spin?.roll ?? spin?.result ?? spin?.value,
  );

  return (
    number === 0 || color === "white" || color === "branco" || color === "0"
  );
}

function getSignalStatusClass(status: string) {
  if (status === "GREEN BRANCO") {
    return "border-white/40 bg-white/15 text-white shadow-[0_0_35px_rgba(255,255,255,0.18)]";
  }

  if (status === "GREEN CONTINUIDADE") {
    return "border-white/40 bg-white/15 text-white shadow-[0_0_35px_rgba(255,255,255,0.18)]";
  }

  if (status === "CONFIRMADO COM CONFLUÊNCIA") {
    return "border-green-500/40 bg-green-500/15 text-green-300 shadow-[0_0_35px_rgba(34,197,94,0.18)]";
  }

  if (status === "OBSERVA FORTE") {
    return "border-yellow-500/40 bg-yellow-500/15 text-yellow-300 shadow-[0_0_35px_rgba(234,179,8,0.16)]";
  }

  if (status === "RED" || status === "ENCERRADO SEM CONFIRMAÇÃO") {
    return "border-red-500/40 bg-red-500/15 text-red-300 shadow-[0_0_35px_rgba(239,68,68,0.18)]";
  }

  if (
    status === "VALIDANDO G1" ||
    status === "VALIDANDO G0" ||
    status === "BRANCO DUPLO EM OBSERVAÇÃO" ||
    status === "PÓS-BRANCO ATIVO"
  ) {
    return "border-yellow-500/40 bg-yellow-500/15 text-yellow-300 shadow-[0_0_35px_rgba(234,179,8,0.16)]";
  }

  if (status === "PRÓXIMO") {
    return "border-blue-500/35 bg-blue-500/10 text-blue-300 shadow-[0_0_35px_rgba(59,130,246,0.12)]";
  }

  return "border-white/10 bg-white/[0.035] text-zinc-400";
}

function getSignalAccent(status: string) {
  const normalizedStatus = (status ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  if (normalizedStatus.includes("GREEN")) {
    return "white" as const;
  }

  if (
    normalizedStatus.includes("RED") ||
    normalizedStatus.includes("ENCERRADO SEM CONFIRMACAO")
  ) {
    return "red" as const;
  }

  if (
    normalizedStatus.includes("CONFIRMADO COM CONFLUENCIA") ||
    normalizedStatus.includes("SINAL ATIVO") ||
    normalizedStatus.includes("CONFLUENCIA FORTE")
  ) {
    return "green" as const;
  }

  if (
    normalizedStatus.includes("VALIDANDO") ||
    normalizedStatus.includes("OBSERVA FORTE") ||
    normalizedStatus.includes("BRANCO DUPLO EM OBSERVACAO") ||
    normalizedStatus.includes("POS-BRANCO ATIVO") ||
    normalizedStatus.includes("JANELA POS-BRANCO") ||
    normalizedStatus.includes("AGUARDANDO BRANCO ATE")
  ) {
    return "gold" as const;
  }

  if (normalizedStatus.includes("PROXIMO")) {
    return "blue" as const;
  }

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
      <div className="h-[110px] flex items-center justify-center text-zinc-400 text-xs">
        Sem dados
      </div>
    );
  }

  const maxSpins = Math.max(...data.map((d) => toNumber(d.totalSpins, 0)), 1);

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="text-[10px] font-mono text-zinc-400 flex justify-between uppercase tracking-widest">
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

      <div className="flex justify-between text-[10px] text-zinc-400 font-mono mt-1">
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
              className="text-[9px] font-mono uppercase shrink-0 gap-1 text-zinc-400 border-border"
            >
              <Circle className="h-3 w-3" /> Inativo
            </Badge>
          )}
        </div>

        <p className="text-[11px] text-zinc-400 leading-snug">
          {mod.description}
        </p>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-zinc-400">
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
              className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 hover:text-foreground transition-colors"
            >
              {open ? "Ocultar detalhes" : "Ver detalhes"}
            </button>

            {open && (
              <div className="mt-2 font-mono text-[10px] text-zinc-400 whitespace-pre-wrap break-all bg-[#0a0a0a] rounded p-2 max-h-40 overflow-y-auto custom-scrollbar">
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
      <div className="text-[9px] text-zinc-400 font-mono uppercase tracking-widest">
        {label}
      </div>

      <div className="mt-1 text-xl font-black font-mono text-foreground break-words">
        {value}
      </div>

      {detail && (
        <div className="mt-1 text-[10px] text-zinc-400 leading-snug">
          {detail}
        </div>
      )}
    </div>
  );
}
function WhiteConfettiOverlay({ burstKey }: { burstKey: number }) {
  if (burstKey <= 0) return null;

  const particles = Array.from({ length: 90 }, (_, index) => {
    const left = Math.round((index * 37) % 100);
    const delay = ((index * 11) % 38) / 100;
    const duration = 1.9 + ((index * 7) % 9) / 10;
    const size = 5 + ((index * 5) % 10);
    const drift = (index % 2 === 0 ? 1 : -1) * (18 + ((index * 13) % 62));

    const color =
      index % 5 === 0
        ? "bg-white"
        : index % 5 === 1
          ? "bg-yellow-300"
          : index % 5 === 2
            ? "bg-amber-400"
            : index % 5 === 3
              ? "bg-emerald-300"
              : "bg-zinc-200";

    return (
      <span
        key={`${burstKey}-${index}`}
        className={
          "absolute top-[-24px] rounded-sm opacity-0 shadow-[0_0_14px_rgba(251,191,36,0.35)] " +
          color
        }
        style={{
          left: `${left}%`,
          width: `${size}px`,
          height: `${Math.max(4, Math.round(size * 0.55))}px`,
          animation: `b35WhiteConfettiFall ${duration}s ease-out ${delay}s forwards`,
          ["--b35-confetti-drift" as any]: `${drift}px`,
          transform: `rotate(${index * 17}deg)`,
        }}
      />
    );
  });

  return (
    <div
      key={burstKey}
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
      aria-hidden="true"
    >
      <style>
        {`
          @keyframes b35WhiteConfettiFall {
            0% {
              opacity: 0;
              transform: translate3d(0, -40px, 0) rotate(0deg) scale(0.8);
            }

            8% {
              opacity: 1;
            }

            78% {
              opacity: 1;
            }

            100% {
              opacity: 0;
              transform: translate3d(var(--b35-confetti-drift), 110vh, 0) rotate(760deg) scale(1);
            }
          }
        `}
      </style>

      <div className="absolute inset-x-0 top-6 flex justify-center">
        <div className="rounded-full border border-amber-300/30 bg-black/55 px-5 py-2 text-xs font-black uppercase tracking-[0.26em] text-amber-100 shadow-[0_0_45px_rgba(251,191,36,0.24)] backdrop-blur-md">
          Branco confirmado
        </div>
      </div>

      {particles}
    </div>
  );
}

export default function Home() {
  const [whiteConfettiBurst, setWhiteConfettiBurst] = useState(0);
  const [lastCelebratedWhiteKey, setLastCelebratedWhiteKey] = useState("");
  const [whiteConfettiReady, setWhiteConfettiReady] = useState(false);
  const queryClient = useQueryClient();

  const [deepHistoryImportStatus, setDeepHistoryImportStatus] = useState<
    "idle" | "reading" | "importing" | "success" | "error"
  >("idle");

  const [deepHistoryImportMessage, setDeepHistoryImportMessage] = useState(
    "Nenhuma planilha importada ainda.",
  );

  const [deepHistoryImportSummary, setDeepHistoryImportSummary] = useState({
    totalRows: 0,
    validRows: 0,
    imported: 0,
    skipped: 0,
  });

  const [tab, setTab] = useState<
    | "panel"
    | "list"
    | "calculator"
    | "bestTimes"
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
   * Histórico curto para o painel visual.
   * Este histórico deve ficar leve.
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

  const { data: brainHistorySpins } = useListVipSpins(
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

  const {
    data: deepHistorySpins,
    isLoading: deepHistoryLoading,
    isFetching: deepHistoryFetching,
  } = useListVipSpins(
    { limit: DEEP_AI_HISTORY_LIMIT },
    {
      query: {
        queryKey: getListVipSpinsQueryKey({ limit: DEEP_AI_HISTORY_LIMIT }),
        refetchInterval: DEEP_HISTORY_REFETCH_INTERVAL,
        staleTime: 30000,
        refetchOnWindowFocus: false,
      },
    },
  );

  const extractVipSpinRows = (source: any) => {
    const candidates = [
      source,
      source?.spins,
      source?.items,
      source?.rows,
      source?.results,
      source?.history,
      source?.data,
      source?.data?.spins,
      source?.data?.items,
      source?.data?.rows,
      source?.data?.results,
      source?.data?.history,
    ];

    const found = candidates.find((candidate) => Array.isArray(candidate));

    return found ?? [];
  };

  const deepHistoryRows = useMemo(() => {
    const deepRows = extractVipSpinRows(deepHistorySpins);

    if (deepRows.length > 0) {
      return deepRows.slice(0, DEEP_AI_HISTORY_LIMIT);
    }

    const brainRows = extractVipSpinRows(brainHistorySpins);

    if (brainRows.length > 0) {
      return brainRows.slice(0, LIVE_BRAIN_HISTORY_LIMIT);
    }

    const panelRows = extractVipSpinRows(spins);

    return panelRows.slice(0, LIVE_PANEL_DISPLAY_LIMIT);
  }, [deepHistorySpins, brainHistorySpins, spins]);

  const deepAiBrain = useMemo(() => {
    const rows = deepHistoryRows;

    const getSpinNumber = (spin: any) => {
      const raw =
        spin?.number ??
        spin?.roll ??
        spin?.value ??
        spin?.result ??
        spin?.colorNumber ??
        -1;

      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : -1;
    };

    const getSpinColor = (spin: any) => {
      return String(
        spin?.color ?? spin?.colour ?? spin?.resultColor ?? "",
      ).toLowerCase();
    };

    const isWhiteSpin = (spin: any) => {
      const number = getSpinNumber(spin);
      const color = getSpinColor(spin);

      return number === 0 || color === "white" || color === "branco";
    };

    const getSpinDate = (spin: any) => {
      const raw =
        spin?.createdAt ??
        spin?.created_at ??
        spin?.time ??
        spin?.timestamp ??
        spin?.date ??
        spin?.created;

      if (!raw) return null;

      const date = new Date(raw);
      if (!Number.isNaN(date.getTime())) return date;

      return null;
    };

    const totalSpins = rows.length;
    const whiteRows = rows.filter(isWhiteSpin);
    const totalWhites = whiteRows.length;
    const whitePercent = totalSpins > 0 ? (totalWhites / totalSpins) * 100 : 0;

    const hourMap = new Map<
      number,
      {
        hour: number;
        totalSpins: number;
        totalWhites: number;
        minutes: number[];
        pullers: Record<string, number>;
      }
    >();

    for (let hour = 0; hour < 24; hour += 1) {
      hourMap.set(hour, {
        hour,
        totalSpins: 0,
        totalWhites: 0,
        minutes: [],
        pullers: {},
      });
    }

    rows.forEach((spin: any, index: number) => {
      const date = getSpinDate(spin);
      if (!date) return;

      const hour = Number(formatHourKey(date).replace("h", ""));
      const minute = Number(formatMinuteKey(date));

      const bucket = hourMap.get(hour);
      if (!bucket) return;

      bucket.totalSpins += 1;

      if (isWhiteSpin(spin)) {
        bucket.totalWhites += 1;
        bucket.minutes.push(minute);

        const previousSpin = rows[index + 1];
        const puller = getSpinNumber(previousSpin);

        if (puller >= 0) {
          const key = String(puller);
          bucket.pullers[key] = (bucket.pullers[key] ?? 0) + 1;
        }
      }
    });

    const hourlyRows = Array.from(hourMap.values()).map((row) => {
      const whitePercentByHour =
        row.totalSpins > 0 ? (row.totalWhites / row.totalSpins) * 100 : 0;

      const topPullers = Object.entries(row.pullers)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([number, count]) => ({
          number,
          count,
        }));

      return {
        ...row,
        whitePercent: whitePercentByHour,
        topPullers,
      };
    });

    const hottestHours = [...hourlyRows]
      .filter((row) => row.totalSpins > 0)
      .sort((a, b) => b.totalWhites - a.totalWhites)
      .slice(0, 3);

    const coldestHours = [...hourlyRows]
      .filter((row) => row.totalSpins > 0)
      .sort((a, b) => a.totalWhites - b.totalWhites)
      .slice(0, 3);

    const minuteMap = new Map<number, number>();

    whiteRows.forEach((spin: any) => {
      const date = getSpinDate(spin);
      if (!date) return;

      const minute = Number(formatMinuteKey(date));
      minuteMap.set(minute, (minuteMap.get(minute) ?? 0) + 1);
    });

    const strongestMinutes = Array.from(minuteMap.entries())
      .map(([minute, count]) => ({
        minute,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    let postWhiteUntil4 = 0;

    rows.forEach((spin: any, index: number) => {
      if (!isWhiteSpin(spin)) return;

      const nextFour = rows.slice(Math.max(0, index - 4), index);
      const foundReturn = nextFour.some(isWhiteSpin);

      if (foundReturn) postWhiteUntil4 += 1;
    });

    const postWhiteReturnPercent =
      totalWhites > 0 ? (postWhiteUntil4 / totalWhites) * 100 : 0;

    let strength = 0;

    if (totalSpins >= 10000) strength += 20;
    if (totalSpins >= 30000) strength += 20;
    if (totalSpins >= 50000) strength += 20;
    if (totalWhites >= 500) strength += 15;
    if (strongestMinutes.length >= 5) strength += 10;
    if (hottestHours.length >= 3) strength += 10;
    if (postWhiteReturnPercent >= 8) strength += 5;

    strength = Math.min(100, strength);

    return {
      totalSpins,
      totalWhites,
      whitePercent,
      hourlyRows,
      hottestHours,
      coldestHours,
      strongestMinutes,
      postWhiteUntil4,
      postWhiteReturnPercent,
      strength,
      ready: totalSpins >= 10000,
      updating: deepHistoryLoading || deepHistoryFetching,
    };
  }, [deepHistoryRows, deepHistoryLoading, deepHistoryFetching]);

  const deepWhiteHistoryMap = useMemo(() => {
    const rows = deepHistoryRows;

    const getSpinNumber = (spin: any) => {
      const raw =
        spin?.number ??
        spin?.roll ??
        spin?.value ??
        spin?.result ??
        spin?.colorNumber ??
        -1;

      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : -1;
    };

    const getSpinColor = (spin: any) => {
      return String(
        spin?.color ?? spin?.colour ?? spin?.resultColor ?? "",
      ).toLowerCase();
    };

    const isWhite = (spin: any) => {
      const number = getSpinNumber(spin);
      const color = getSpinColor(spin);

      return number === 0 || color === "white" || color === "branco";
    };

    const getSpinDate = (spin: any) => {
      const raw =
        spin?.createdAt ??
        spin?.created_at ??
        spin?.time ??
        spin?.timestamp ??
        spin?.date ??
        spin?.created;

      if (!raw) return null;

      const date = new Date(raw);
      if (Number.isNaN(date.getTime())) return null;

      return date;
    };

    const hourMap = new Map<
      number,
      {
        hour: number;
        totalSpins: number;
        totalWhites: number;
        whitePercent: number;
        minutes: number[];
      }
    >();

    const minuteMap = new Map<number, number>();
    const pullerMap = new Map<number, number>();

    for (let hour = 0; hour < 24; hour += 1) {
      hourMap.set(hour, {
        hour,
        totalSpins: 0,
        totalWhites: 0,
        whitePercent: 0,
        minutes: [],
      });
    }

    for (let minute = 0; minute < 60; minute += 1) {
      minuteMap.set(minute, 0);
    }

    rows.forEach((spin: any, index: number) => {
      const date = getSpinDate(spin);
      if (!date) return;

      const hour = Number(formatHourKey(date).replace("h", ""));
      const minute = Number(formatMinuteKey(date));

      const hourBucket = hourMap.get(hour);
      if (hourBucket) {
        hourBucket.totalSpins += 1;
      }

      if (!isWhite(spin)) return;

      if (hourBucket) {
        hourBucket.totalWhites += 1;
        hourBucket.minutes.push(minute);
      }

      minuteMap.set(minute, (minuteMap.get(minute) ?? 0) + 1);

      // A API vem em ordem decrescente: newest first.
      // Então index + 1 representa a pedra anterior no tempo.
      const previousSpin = rows[index + 1];
      const previousNumber = getSpinNumber(previousSpin);

      if (previousNumber > 0 && previousNumber <= 14) {
        pullerMap.set(previousNumber, (pullerMap.get(previousNumber) ?? 0) + 1);
      }
    });

    const hourlyRows = Array.from(hourMap.values()).map((row) => ({
      ...row,
      whitePercent:
        row.totalSpins > 0 ? (row.totalWhites / row.totalSpins) * 100 : 0,
    }));

    const strongestHours = [...hourlyRows]
      .filter((row) => row.totalSpins > 0)
      .sort((a, b) => b.totalWhites - a.totalWhites)
      .slice(0, 6);

    const weakestHours = [...hourlyRows]
      .filter((row) => row.totalSpins > 0)
      .sort((a, b) => a.totalWhites - b.totalWhites)
      .slice(0, 6);

    const strongestMinutes = Array.from(minuteMap.entries())
      .map(([minute, count]) => ({
        minute,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const weakestMinutes = Array.from(minuteMap.entries())
      .map(([minute, count]) => ({
        minute,
        count,
      }))
      .sort((a, b) => a.count - b.count)
      .slice(0, 12);

    const topPullers = Array.from(pullerMap.entries())
      .map(([number, count]) => ({
        number,
        count,
        percent:
          deepAiBrain.totalWhites > 0
            ? (count / deepAiBrain.totalWhites) * 100
            : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const now = new Date();
    const currentHour = Number(formatHourKey(now).replace("h", ""));

    const currentHourProfile = hourlyRows.find(
      (row) => row.hour === currentHour,
    );

    const averageWhitesPerHour =
      deepAiBrain.totalWhites > 0 ? deepAiBrain.totalWhites / 24 : 0;

    const currentHourPressure =
      currentHourProfile && averageWhitesPerHour > 0
        ? (currentHourProfile.totalWhites / averageWhitesPerHour) * 100
        : 0;

    let currentHourLabel = "hora sem leitura suficiente";

    if (currentHourPressure >= 135) {
      currentHourLabel = "hora historicamente muito forte";
    } else if (currentHourPressure >= 110) {
      currentHourLabel = "hora acima da média histórica";
    } else if (currentHourPressure >= 85) {
      currentHourLabel = "hora dentro da média histórica";
    } else if (currentHourPressure > 0) {
      currentHourLabel = "hora abaixo da média histórica";
    }

    return {
      totalBase: rows.length,
      strongestHours,
      weakestHours,
      strongestMinutes,
      weakestMinutes,
      topPullers,
      currentHour,
      currentHourProfile,
      averageWhitesPerHour,
      currentHourPressure,
      currentHourLabel,
    };
  }, [deepHistoryRows, deepAiBrain.totalWhites]);

  const deepBrainInfluence = useMemo(() => {
    const panelRows = extractVipSpinRows(spins);
    const latestSpin = panelRows[0] ?? null;

    const getSpinNumber = (spin: any) => {
      const raw =
        spin?.number ??
        spin?.roll ??
        spin?.value ??
        spin?.result ??
        spin?.colorNumber ??
        -1;

      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : -1;
    };

    const getSpinDate = (spin: any) => {
      const raw =
        spin?.createdAt ??
        spin?.created_at ??
        spin?.time ??
        spin?.timestamp ??
        spin?.date ??
        spin?.created;

      if (!raw) return null;

      const date = new Date(raw);
      if (Number.isNaN(date.getTime())) return null;

      return date;
    };

    const now = new Date();
    const latestDate = getSpinDate(latestSpin);

    const currentHour =
      latestDate != null
        ? Number(formatHourKey(latestDate).replace("h", ""))
        : Number(formatHourKey(now).replace("h", ""));

    const currentMinute =
      latestDate != null
        ? Number(formatMinuteKey(latestDate))
        : Number(formatMinuteKey(now));
    const currentNumber = getSpinNumber(latestSpin);

    const strongestHourHit = deepWhiteHistoryMap.strongestHours.find(
      (row) => row.hour === currentHour,
    );

    const weakestHourHit = deepWhiteHistoryMap.weakestHours.find(
      (row) => row.hour === currentHour,
    );

    const strongestMinuteHit = deepWhiteHistoryMap.strongestMinutes.find(
      (row) => row.minute === currentMinute,
    );

    const weakestMinuteHit = deepWhiteHistoryMap.weakestMinutes.find(
      (row) => row.minute === currentMinute,
    );

    const pullerHit = deepWhiteHistoryMap.topPullers.find(
      (row) => row.number === currentNumber,
    );

    const baseScore =
      deepAiBrain.totalSpins >= 50000
        ? 85
        : deepAiBrain.totalSpins >= 30000
          ? 75
          : deepAiBrain.totalSpins >= 10000
            ? 62
            : deepAiBrain.totalSpins >= 3000
              ? 45
              : 25;

    const hourScore = strongestHourHit
      ? 82
      : weakestHourHit
        ? 38
        : deepWhiteHistoryMap.currentHourPressure >= 120
          ? 72
          : deepWhiteHistoryMap.currentHourPressure >= 90
            ? 58
            : 45;

    const minuteScore = strongestMinuteHit ? 78 : weakestMinuteHit ? 35 : 52;

    const pullerScore = pullerHit
      ? Math.min(90, 55 + pullerHit.count * 2)
      : currentNumber > 0
        ? 44
        : 50;

    const postWhiteScore =
      deepAiBrain.postWhiteReturnPercent >= 18
        ? 78
        : deepAiBrain.postWhiteReturnPercent >= 12
          ? 66
          : deepAiBrain.postWhiteReturnPercent >= 8
            ? 55
            : 42;

    const score = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          baseScore * 0.22 +
            hourScore * 0.28 +
            minuteScore * 0.2 +
            pullerScore * 0.18 +
            postWhiteScore * 0.12,
        ),
      ),
    );

    let decision: "premium" | "reforca" | "neutro" | "reduz" = "neutro";
    let label = "Histórico neutro";
    let modifier = 0;

    const hasStrongHistoricalPuller = Boolean(pullerHit) && pullerScore >= 75;
    const hasStrongPostWhite = postWhiteScore >= 72;
    const hasHistoricalConfluence =
      hasStrongHistoricalPuller ||
      (hasStrongPostWhite && score >= 60) ||
      (strongestHourHit && (strongestMinuteHit || pullerHit));

    if (score >= 82 && strongestHourHit && (strongestMinuteHit || pullerHit)) {
      decision = "premium";
      label = "Confluência histórica premium";
      modifier = 14;
    } else if (score >= 68 || (score >= 62 && hasHistoricalConfluence)) {
      decision = "reforca";
      label = "Histórico profundo reforça";
      modifier = score >= 68 ? 9 : 7;
    } else if (score <= 42 || (weakestHourHit && weakestMinuteHit)) {
      decision = "reduz";
      label = "Histórico profundo reduz";
      modifier = -8;
    } else {
      decision = "neutro";
      label = "Histórico profundo neutro";
      modifier = 0;
    }

    const reasons: string[] = [];

    reasons.push(
      `base profunda com ${deepAiBrain.totalSpins.toLocaleString("pt-BR")} giros`,
    );

    if (strongestHourHit) {
      reasons.push(
        `hora ${String(currentHour).padStart(2, "0")}h está entre as mais fortes`,
      );
    } else if (weakestHourHit) {
      reasons.push(
        `hora ${String(currentHour).padStart(2, "0")}h está entre as mais frias`,
      );
    } else {
      reasons.push(
        `hora ${String(currentHour).padStart(2, "0")}h fora dos extremos históricos`,
      );
    }

    if (strongestMinuteHit) {
      reasons.push(
        `minuto ${String(currentMinute).padStart(2, "0")} aparece forte no histórico`,
      );
    } else if (weakestMinuteHit) {
      reasons.push(
        `minuto ${String(currentMinute).padStart(2, "0")} aparece frio no histórico`,
      );
    } else {
      reasons.push(
        `minuto ${String(currentMinute).padStart(2, "0")} sem destaque forte`,
      );
    }

    if (pullerHit) {
      reasons.push(
        `pedra ${currentNumber} é puxador histórico com ${pullerHit.count.toLocaleString(
          "pt-BR",
        )} ocorrências`,
      );
    } else if (currentNumber > 0) {
      reasons.push(`pedra ${currentNumber} sem força histórica relevante`);
    } else {
      reasons.push("última pedra branca/neutra para leitura de puxador");
    }

    reasons.push(
      `pós-branco até 4 casas em ${deepAiBrain.postWhiteReturnPercent.toFixed(
        1,
      )}% da base`,
    );

    const strategy =
      decision === "premium"
        ? "Pode transformar leitura forte em confluência premium, desde que o ao vivo também confirme."
        : decision === "reforca"
          ? "Aumenta a confiança da leitura atual, mas não libera sozinho."
          : decision === "reduz"
            ? "Segura leitura fraca ou reduz confiança quando o ao vivo não confirma."
            : "Mantém leitura neutra; decisão depende mais do ao vivo.";

    return {
      score,
      decision,
      label,
      modifier,
      weight: 20,
      currentHour,
      currentMinute,
      currentNumber,
      baseScore,
      hourScore,
      minuteScore,
      pullerScore,
      postWhiteScore,
      reasons,
      strategy,
      strongestHourHit,
      weakestHourHit,
      strongestMinuteHit,
      weakestMinuteHit,
      pullerHit,
    };
  }, [deepAiBrain, deepWhiteHistoryMap, spins]);

  const deepAdjustedWhiteDecision = useMemo(() => {
    const historicalScore = Number(deepBrainInfluence?.score ?? 0);
    const safeHistoricalScore = Number.isFinite(historicalScore)
      ? Math.max(0, Math.min(100, Math.round(historicalScore)))
      : 0;

    const rawModifier = Number(deepBrainInfluence?.modifier ?? 0);

    const historicalModifier = Number.isFinite(rawModifier)
      ? Math.max(-12, Math.min(14, Math.round(rawModifier)))
      : 0;

    const finalScore = Math.max(
      0,
      Math.min(100, Math.round(safeHistoricalScore + historicalModifier)),
    );

    let label = "AGUARDAR";

    if (finalScore >= 85 && historicalModifier > 0) {
      label = "CONFLUÊNCIA PREMIUM";
    } else if (finalScore >= 75) {
      label = "OBSERVAÇÃO FORTE";
    } else if (finalScore >= 60) {
      label = "OBSERVAR";
    } else if (historicalModifier < 0) {
      label = "SEGURAR";
    }

    const modifierLabel =
      historicalModifier > 0
        ? `+${historicalModifier}`
        : String(historicalModifier);

    return {
      historicalScore: safeHistoricalScore,
      historicalModifier,
      modifierLabel,
      finalScore,
      label,
    };
  }, [deepBrainInfluence]);

  const normalizeDeepHistoryKey = (value: unknown) =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const getDeepHistoryValue = (row: Record<string, any>, keys: string[]) => {
    const normalizedEntries = Object.entries(row).map(([key, value]) => ({
      key: normalizeDeepHistoryKey(key),
      value,
    }));

    for (const wantedKey of keys) {
      const normalizedWantedKey = normalizeDeepHistoryKey(wantedKey);
      const found = normalizedEntries.find(
        (entry) => entry.key === normalizedWantedKey,
      );

      if (found) return found.value;
    }

    return null;
  };

  const inferDeepHistoryColor = (number: number, rawColor?: unknown) => {
    const color = String(rawColor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

    if (
      color === "white" ||
      color === "branco" ||
      color === "0" ||
      color === "⚪"
    ) {
      return "white";
    }

    if (color === "red" || color === "vermelho" || color === "🔴") {
      return "red";
    }

    if (color === "black" || color === "preto" || color === "⚫") {
      return "black";
    }

    if (number === 0) return "white";
    if (number >= 1 && number <= 7) return "red";
    if (number >= 8 && number <= 14) return "black";

    return "unknown";
  };

  const parseDeepHistoryTimeParts = (value: unknown) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      const parts = new Intl.DateTimeFormat("pt-BR", {
        timeZone: TZ,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).formatToParts(value);

      return {
        hours: Number(
          parts.find((part) => part.type === "hour")?.value ?? 0,
        ),
        minutes: Number(
          parts.find((part) => part.type === "minute")?.value ?? 0,
        ),
        seconds: Number(
          parts.find((part) => part.type === "second")?.value ?? 0,
        ),
      };
    }

    if (typeof value === "number") {
      const excelDate = XLSX.SSF.parse_date_code(value);

      if (excelDate) {
        return {
          hours: excelDate.H ?? 0,
          minutes: excelDate.M ?? 0,
          seconds: Math.floor(excelDate.S ?? 0),
        };
      }
    }

    const raw = String(value ?? "").trim();

    const timeMatch = raw.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);

    if (timeMatch) {
      return {
        hours: Number(timeMatch[1] ?? 0),
        minutes: Number(timeMatch[2] ?? 0),
        seconds: Number(timeMatch[3] ?? 0),
      };
    }

    return null;
  };

  const parseDeepHistoryDateOnly = (value: unknown) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return new Date(value);
    }

    if (typeof value === "number") {
      const excelDate = XLSX.SSF.parse_date_code(value);

      if (excelDate) {
        return new Date(
          excelDate.y,
          excelDate.m - 1,
          excelDate.d,
          excelDate.H ?? 0,
          excelDate.M ?? 0,
          Math.floor(excelDate.S ?? 0),
        );
      }
    }

    const raw = String(value ?? "").trim();

    if (!raw) return null;

    const brDateMatch = raw.match(
      /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/,
    );

    if (brDateMatch) {
      const day = Number(brDateMatch[1]);
      const month = Number(brDateMatch[2]);
      const yearRaw = Number(brDateMatch[3]);
      const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;

      const hours = Number(brDateMatch[4] ?? 0);
      const minutes = Number(brDateMatch[5] ?? 0);
      const seconds = Number(brDateMatch[6] ?? 0);

      const date = new Date(year, month - 1, day, hours, minutes, seconds);

      if (!Number.isNaN(date.getTime())) return date;
    }

    const parsed = new Date(raw);

    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }

    return null;
  };

  const parseDeepHistoryDate = (
    dateValue: unknown,
    timeValue: unknown,
    rowIndex: number,
  ) => {
    const parsedDate = parseDeepHistoryDateOnly(dateValue);
    const timeParts =
      parseDeepHistoryTimeParts(timeValue) ??
      parseDeepHistoryTimeParts(dateValue);

    if (parsedDate) {
      if (timeParts) {
        parsedDate.setHours(
          timeParts.hours,
          timeParts.minutes,
          timeParts.seconds,
          0,
        );
      }

      return parsedDate.toISOString();
    }

    const fallbackDate = new Date();
    fallbackDate.setSeconds(fallbackDate.getSeconds() - rowIndex);

    return fallbackDate.toISOString();
  };

  const handleDeepHistoryFileImport = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    try {
      setDeepHistoryImportStatus("reading");
      setDeepHistoryImportMessage("Lendo planilha do histórico profundo...");

      const buffer = await file.arrayBuffer();

      const workbook = XLSX.read(buffer, {
        type: "array",
        cellDates: true,
      });

      const firstSheetName = workbook.SheetNames[0];
      const firstSheet = workbook.Sheets[firstSheetName];

      if (!firstSheet) {
        throw new Error("Nenhuma aba encontrada na planilha.");
      }

      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet, {
        defval: "",
        raw: true,
      });

      const records = rows
        .map((row, index) => {
          const rawNumber = getDeepHistoryValue(row, [
            "number",
            "numero",
            "número",
            "roll",
            "resultado",
            "result",
            "pedra",
          ]);

          const number = Number(
            String(rawNumber ?? "")
              .replace(",", ".")
              .trim(),
          );

          if (!Number.isFinite(number) || number < 0 || number > 14) {
            return null;
          }

          const rawColor = getDeepHistoryValue(row, [
            "color",
            "cor",
            "colour",
            "resultColor",
            "resultadoCor",
          ]);

          const rawDate = getDeepHistoryValue(row, [
            "createdAt",
            "created_at",
            "date",
            "data",
            "dia",
            "timestamp",
          ]);

          const rawTime = getDeepHistoryValue(row, [
            "hora",
            "horario",
            "horário",
            "time",
            "createdTime",
            "created_time",
          ]);

          const createdAt = parseDeepHistoryDate(rawDate, rawTime, index);
          const color = inferDeepHistoryColor(number, rawColor);

          if (color === "unknown") return null;

          return {
            id: String(
              getDeepHistoryValue(row, ["id", "gameId", "game_id"]) ??
                `deep-xls-${file.name}-${index}-${createdAt}`,
            ),
            gameId: String(
              getDeepHistoryValue(row, ["gameId", "game_id"]) ??
                `deep-xls-${file.name}-${index}`,
            ),
            number,
            color,
            createdAt,
            source: "B35AL Deep XLS Import",
          };
        })
        .filter((record): record is NonNullable<typeof record> =>
          Boolean(record),
        );

      setDeepHistoryImportSummary({
        totalRows: rows.length,
        validRows: records.length,
        imported: 0,
        skipped: 0,
      });

      if (records.length === 0) {
        throw new Error(
          "Nenhum giro válido encontrado. Use colunas como number/numero, color/cor e createdAt/data.",
        );
      }

      setDeepHistoryImportStatus("importing");

      const chunkSize = 500;
      let importedTotal = 0;
      let skippedTotal = 0;

      for (let start = 0; start < records.length; start += chunkSize) {
        const chunk = records.slice(start, start + chunkSize);
        const currentChunk = Math.floor(start / chunkSize) + 1;
        const totalChunks = Math.ceil(records.length / chunkSize);

        setDeepHistoryImportMessage(
          `Importando lote ${currentChunk}/${totalChunks}... ${start.toLocaleString(
            "pt-BR",
          )} de ${records.length.toLocaleString("pt-BR")} giros processados.`,
        );

        const response = await fetch("/api/b35al-vip/import", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            records: chunk,
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(
            errorText ||
              `Erro ao importar lote ${currentChunk}/${totalChunks}.`,
          );
        }

        const result = await response.json();

        importedTotal += Number(result?.imported ?? 0);
        skippedTotal += Number(result?.skipped ?? 0);

        setDeepHistoryImportSummary({
          totalRows: rows.length,
          validRows: records.length,
          imported: importedTotal,
          skipped: skippedTotal,
        });
      }

      setDeepHistoryImportStatus("success");
      setDeepHistoryImportMessage(
        `Importação concluída: ${importedTotal.toLocaleString(
          "pt-BR",
        )} giros adicionados e ${skippedTotal.toLocaleString(
          "pt-BR",
        )} ignorados.`,
      );

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListVipSpinsQueryKey({
            limit: LIVE_PANEL_DISPLAY_LIMIT,
          }),
        }),
        queryClient.invalidateQueries({
          queryKey: getListVipSpinsQueryKey({
            limit: LIVE_BRAIN_HISTORY_LIMIT,
          }),
        }),
        queryClient.invalidateQueries({
          queryKey: getListVipSpinsQueryKey({
            limit: DEEP_AI_HISTORY_LIMIT,
          }),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetVipStatsQueryKey(),
        }),
        queryClient.invalidateQueries({
          queryKey: getGetVipStatusQueryKey(),
        }),
      ]);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao importar planilha.";

      setDeepHistoryImportStatus("error");
      setDeepHistoryImportMessage(message);
    }
  };

  /**
   * Histórico completo para o cérebro.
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

  const normalizeVipSpinRows = (payload: unknown): any[] => {
    let rows: any[] = [];

    if (Array.isArray(payload)) {
      rows = payload;
    } else {
      const maybePayload = payload as {
        data?: unknown;
        items?: unknown;
        rows?: unknown;
        spins?: unknown;
        results?: unknown;
      } | null;

      if (!maybePayload) return [];

      if (Array.isArray(maybePayload.data)) {
        rows = maybePayload.data;
      } else if (Array.isArray(maybePayload.items)) {
        rows = maybePayload.items;
      } else if (Array.isArray(maybePayload.rows)) {
        rows = maybePayload.rows;
      } else if (Array.isArray(maybePayload.spins)) {
        rows = maybePayload.spins;
      } else if (Array.isArray(maybePayload.results)) {
        rows = maybePayload.results;
      }
    }

    const getSpinTime = (spin: any): number => {
      const rawTime =
        spin?.createdAt ??
        spin?.created_at ??
        spin?.timestamp ??
        spin?.time ??
        spin?.date ??
        spin?.updatedAt ??
        spin?.updated_at;

      const parsedTime = new Date(rawTime).getTime();

      return Number.isFinite(parsedTime) ? parsedTime : 0;
    };

    return [...rows].sort((a, b) => {
      const timeDifference = getSpinTime(b) - getSpinTime(a);

      if (timeDifference !== 0) {
        return timeDifference;
      }

      const idA = Number(a?.id ?? a?.spinId ?? 0);
      const idB = Number(b?.id ?? b?.spinId ?? 0);

      return idB - idA;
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

  /**
   * Separação oficial:
   * liveSpins: 500 giros para visual.
   * brainHistory: 3000 para cérebro.
   */
  const liveSpins = useMemo(() => {
    return normalizeVipSpinRows(spins).slice(0, LIVE_PANEL_DISPLAY_LIMIT);
  }, [spins]);

  const brainHistory = useMemo(() => {
    return normalizeVipSpinRows(historySpins).slice(
      0,
      LIVE_BRAIN_HISTORY_LIMIT,
    );
  }, [historySpins]);

  const displayHistory = useMemo(
    () => liveSpins.slice(0, LIVE_PANEL_DISPLAY_LIMIT),
    [liveSpins],
  );

  /**
   * B36 — Motor independente de Pós-Branco
   *
   * A posição do último branco na lista ao vivo representa a casa atual:
   * índice 0 = branco acabou de sair / Casa 0;
   * índice 1 = Casa 1;
   * índice 2 = Casa 2;
   * índice 3 = Casa 3;
   * índice 4 = Casa 4;
   * acima de 4 = janela encerrada.
   */
  const postWhiteCurrentHouse = useMemo(() => {
    console.log("========== B36 ==========");
    console.log("Total liveSpins:", liveSpins.length);

    console.log(
      "Primeiros 15 giros:",
      liveSpins.slice(0, 15).map((g: any, index: number) => ({
        index,
        number: g.number,
        color: g.color,
        id: g.id,
      })),
    );

    const whiteIndex = liveSpins.findIndex((g: any) => isWhiteSpin(g));

    console.table(
      liveSpins.slice(0, 20).map((g: any, index: number) => ({
        index,
        number: g.number,
        color: g.color,
        result: g.result,
        value: g.value,
        roll: g.roll,
        isWhite: isWhiteSpin(g),
      })),
    );

    console.log("Índice do branco:", whiteIndex);

    if (whiteIndex >= 0) {
      console.log("Branco encontrado:", liveSpins[whiteIndex]);
    } else {
      console.log("Nenhum branco encontrado nos 300 giros.");
    }

    if (!Array.isArray(liveSpins) || liveSpins.length === 0) {
      return null;
    }

    return whiteIndex >= 0 ? whiteIndex : null;
  }, [liveSpins]);

  const postWhiteWindowOpen =
    postWhiteCurrentHouse !== null && postWhiteCurrentHouse <= 4;

  const postWhiteWindowFinished =
    postWhiteCurrentHouse !== null && postWhiteCurrentHouse > 4;

  const postWhiteRemainingHouses =
    postWhiteCurrentHouse === null
      ? null
      : Math.max(0, 4 - postWhiteCurrentHouse);

  const postWhiteHouseStrength =
    postWhiteCurrentHouse === null
      ? 0
      : postWhiteCurrentHouse === 0
        ? 94
        : postWhiteCurrentHouse === 1
          ? 88
          : postWhiteCurrentHouse === 2
            ? 80
            : postWhiteCurrentHouse === 3
              ? 69
              : postWhiteCurrentHouse === 4
                ? 58
                : 0;

  /**
   * Score próprio do Pós-Branco.
   *
   * Ele usa o contexto do cérebro, mas não se mistura com o sinal principal.
   */
  const postWhiteScore = clampStrength(
    postWhiteWindowOpen
      ? postWhiteHouseStrength * 0.45 +
          brainConfidence * 0.3 +
          panelScore * 0.25
      : 0,
  );

  const postWhiteConfidence = clampStrength(
    postWhiteWindowOpen
      ? brainConfidence * 0.55 +
          brainLearningScore * 0.25 +
          postWhiteHouseStrength * 0.2
      : 0,
  );

  const postWhiteOpportunity =
    postWhiteCurrentHouse === null
      ? "SEM JANELA ATIVA"
      : postWhiteCurrentHouse === 0
        ? "BRANCO DUPLO IMEDIATO"
        : postWhiteCurrentHouse === 1
          ? "RETORNO RÁPIDO — CASA 1"
          : postWhiteCurrentHouse === 2
            ? "RETORNO FORTE — CASA 2"
            : postWhiteCurrentHouse <= 4
              ? "PERSISTÊNCIA PÓS-BRANCO"
              : "JANELA FINALIZADA";

  const postWhiteStatus =
    postWhiteCurrentHouse === null
      ? "AGUARDANDO BRANCO"
      : postWhiteWindowFinished
        ? "JANELA ENCERRADA"
        : postWhiteScore >= 82 && postWhiteConfidence >= 68
          ? "ENTRADA LIBERADA"
          : postWhiteScore >= 68
            ? "OBSERVAR FORTE"
            : "JANELA ABERTA";

  const postWhiteAction =
    postWhiteCurrentHouse === null
      ? "Aguardar novo branco"
      : postWhiteWindowFinished
        ? "Não entrar — janela encerrada"
        : postWhiteStatus === "ENTRADA LIBERADA"
          ? postWhiteCurrentHouse === 0
            ? "Preparar proteção para branco duplo"
            : `Entrada Pós-Branco na Casa ${postWhiteCurrentHouse}`
          : postWhiteStatus === "OBSERVAR FORTE"
            ? postWhiteCurrentHouse === 0
              ? "Observar possível branco duplo"
              : `Observar forte a Casa ${postWhiteCurrentHouse}`
            : "Aguardar confirmação do contexto";

  const postWhiteProtection =
    postWhiteCurrentHouse === null || postWhiteWindowFinished
      ? "Sem proteção ativa"
      : postWhiteCurrentHouse === 0
        ? "Proteção sugerida: Casas 1 e 2"
        : postWhiteCurrentHouse === 1
          ? "Proteção sugerida: Casa 2"
          : postWhiteCurrentHouse === 2
            ? "Proteção curta até Casa 3"
            : postWhiteCurrentHouse === 3
              ? "Última proteção na Casa 4"
              : "Casa 4 — limite da janela";

  const postWhiteAccentClass =
    postWhiteStatus === "ENTRADA LIBERADA"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.12)]"
      : postWhiteStatus === "OBSERVAR FORTE"
        ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-300 shadow-[0_0_30px_rgba(234,179,8,0.10)]"
        : postWhiteStatus === "JANELA ABERTA"
          ? "border-violet-500/40 bg-violet-500/10 text-violet-300 shadow-[0_0_30px_rgba(139,92,246,0.10)]"
          : postWhiteStatus === "JANELA ENCERRADA"
            ? "border-red-500/30 bg-red-500/10 text-red-300"
            : "border-zinc-700/80 bg-zinc-900/70 text-zinc-400";

  const historyRows = useMemo(
    () =>
      brainHistory.length > 0
        ? brainHistory.slice(0, LIVE_BRAIN_HISTORY_LIMIT)
        : displayHistory,
    [brainHistory, displayHistory],
  );

  const historyUsingFallback =
    brainHistory.length === 0 && displayHistory.length > 0;

  const loadedBrainHistoryTotal = brainHistory.length;
  const loadedPanelHistoryTotal = displayHistory.length;

  const displayedHistoryTotal = Math.max(historyRows.length, totalSpins);

  const displayedHistoryWhiteCount = Math.max(
    historyRows.filter(isWhiteResult).length,
    whiteCount,
  );

  const historyWhitePercent =
    displayedHistoryTotal > 0
      ? (displayedHistoryWhiteCount / displayedHistoryTotal) * 100
      : 0;

  const whiteHourlyBrain = useMemo(() => {
    return buildWhiteHourlyBrain(historyRows);
  }, [historyRows]);

  const whiteHourlyFullRows = useMemo(() => {
    return whiteHourlyBrain.rows;
  }, [whiteHourlyBrain]);

  const [whiteHourlyArchiveDays, setWhiteHourlyArchiveDays] = useState<
    WhiteHourlyArchiveDay[]
  >([]);

  const currentArchiveDays = useMemo(() => {
    return buildWhiteHourlyArchiveDays(historyRows);
  }, [historyRows]);

  useEffect(() => {
    const storedDays = readWhiteHourlyArchiveFromStorage();
    setWhiteHourlyArchiveDays(storedDays);
  }, []);

  useEffect(() => {
    if (currentArchiveDays.length === 0) return;

    setWhiteHourlyArchiveDays((previous) => {
      const merged = mergeWhiteHourlyArchiveDays(previous, currentArchiveDays);

      if (JSON.stringify(merged) === JSON.stringify(previous)) {
        return previous;
      }

      writeWhiteHourlyArchiveToStorage(merged);
      return merged;
    });
  }, [currentArchiveDays]);

  const whiteHourlyHistoricalComparison = useMemo(() => {
    return buildWhiteHourlyHistoricalComparison(
      whiteHourlyArchiveDays,
      whiteHourlyBrain.currentHour,
    );
  }, [whiteHourlyArchiveDays, whiteHourlyBrain.currentHour]);

  useEffect(() => {
    console.log("[B35 FRONT 3000]", {
      painel300: loadedPanelHistoryTotal,
      cerebro3000: loadedBrainHistoryTotal,
      historyRows: historyRows.length,
      fallback300: historyUsingFallback,
      limitePainel: LIVE_PANEL_DISPLAY_LIMIT,
      limiteCerebro: LIVE_BRAIN_HISTORY_LIMIT,
      observacao:
        loadedBrainHistoryTotal >= LIVE_BRAIN_HISTORY_LIMIT
          ? "OK: frontend recebeu 3000 giros"
          : loadedBrainHistoryTotal > 0
            ? "ATENCAO: frontend pediu 3000 giros, mas recebeu menos. Ver backend/API."
            : "AGUARDANDO: histórico 3000 ainda nao chegou no hook.",
    });
  }, [
    loadedPanelHistoryTotal,
    loadedBrainHistoryTotal,
    historyRows.length,
    historyUsingFallback,
  ]);

  const universalPullers = [8, 11, 2, 3];

  const browserNowMs = Date.now();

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
   * PUXADORES 3H REAIS
   *
   * Agora a base da janela nao e mais o horario do navegador.
   * A base passa a ser o horario do ultimo giro recebido.
   *
   * Isso evita erro quando:
   * - a API atrasa
   * - o painel fica aberto parado
   * - o histórico vem com horario diferente
   * - voce importa histórico antigo
   */
  const lastBrainSpin =
    sortedBrainSpins.length > 0
      ? sortedBrainSpins[sortedBrainSpins.length - 1]
      : null;

  const lastBrainSpinMs = lastBrainSpin
    ? new Date(lastBrainSpin.createdAt).getTime()
    : browserNowMs;

  const pullerBaseMs =
    Number.isFinite(lastBrainSpinMs) && lastBrainSpinMs > 0
      ? lastBrainSpinMs
      : browserNowMs;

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

  const confidencePullers3h = [
    ...relevantPullers.slice(0, 4).map((item) => {
      return `Puxador ${item.number} • ${item.count}x nas últimas 3h`;
    }),
    ...supporterPullers.slice(0, 2).map((item) => {
      return `Apoiador ${item.number} • ${item.count}x nas últimas 3h`;
    }),
  ].slice(0, 4);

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

  const postWhiteCockpitCard = (
    <div
      className={
        "rounded-3xl border p-4 shadow-lg transition-all duration-300 " +
        postWhiteAccentClass
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[9px] font-mono uppercase tracking-[0.24em] opacity-80">
              B36 • Inteligência de continuidade
            </div>

            <div className="mt-1 text-base font-black font-mono uppercase text-white">
              ⚪ Pós-Branco IA
            </div>
          </div>

          <div className="shrink-0 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-right">
            <div className="text-[8px] uppercase tracking-[0.2em] text-zinc-400">
              Força
            </div>

            <div className="text-xl font-black font-mono text-white">
              {postWhiteScore}/100
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-current/30 bg-black/20 px-3 py-1 text-[9px] font-black uppercase tracking-wider">
            {postWhiteStatus}
          </span>

          <span className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[9px] font-mono text-zinc-300">
            {postWhiteCurrentHouse === null
              ? "Sem casa ativa"
              : postWhiteCurrentHouse <= 4
                ? `Casa ${postWhiteCurrentHouse} de 4`
                : "Passou da Casa 4"}
          </span>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/20 p-3">
          <div className="text-[8px] uppercase tracking-[0.18em] text-zinc-500">
            Leitura atual
          </div>

          <div className="mt-1 text-[11px] font-black uppercase leading-snug text-white">
            {postWhiteOpportunity}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-[8px] font-mono uppercase tracking-wider text-zinc-400">
            <span>Linha da janela</span>

            <span>
              {postWhiteWindowOpen ? "Janela viva" : "Janela inativa"}
            </span>
          </div>

          {(() => {
            /*
             * LINHA REAL DO PÓS-BRANCO
             *
             * Procura o último branco recebido e pega:
             * - Casa 0: o próprio branco
             * - Casa 1: primeira pedra após o branco
             * - Casa 2: segunda pedra após o branco
             * - Casa 3: terceira pedra após o branco
             * - Casa 4: quarta pedra após o branco
             */
            const timelineSpins = [...liveSpins].sort((a, b) => {
              const timeA = new Date(a.createdAt).getTime();
              const timeB = new Date(b.createdAt).getTime();

              return timeA - timeB;
            });

            let latestWhiteIndex = -1;

            for (let index = timelineSpins.length - 1; index >= 0; index -= 1) {
              if (isWhiteResult(timelineSpins[index])) {
                latestWhiteIndex = index;
                break;
              }
            }

            const latestWhiteSpin =
              latestWhiteIndex >= 0 ? timelineSpins[latestWhiteIndex] : null;

            const postWhiteHouseSpins = [0, 1, 2, 3, 4].map((house) => {
              if (latestWhiteIndex < 0) {
                return null;
              }

              if (house === 0) {
                return latestWhiteSpin;
              }

              return timelineSpins[latestWhiteIndex + house] ?? null;
            });

            const getHouseStoneNumber = (spin: any) => {
              if (!spin) return null;

              if (isWhiteResult(spin)) {
                return 0;
              }

              const number = Number(spin.number);

              return Number.isFinite(number) ? number : null;
            };

            const getStoneContext = (stoneNumber: number | null) => {
              if (stoneNumber === null) {
                return {
                  type: "aguardando",
                  label: "SEM RESULTADO",
                  count: 0,
                  isPuller: false,
                  className: "text-zinc-500",
                };
              }

              if (stoneNumber === 0) {
                return {
                  type: "white",
                  label: "BRANCO",
                  count: 0,
                  isPuller: false,
                  className: "text-cyan-300",
                };
              }

              const pullerCount = pullerCounts[stoneNumber] ?? 0;

              const isRelevantPuller = relevantPullers.some(
                (item) => item.number === stoneNumber,
              );

              const isSupporterPuller = supporterPullers.some(
                (item) => item.number === stoneNumber,
              );

              const isUniversalPuller = universalPullers.includes(stoneNumber);

              if (isRelevantPuller) {
                return {
                  type: "relevant",
                  label: `PUXADOR ${pullerCount}X`,
                  count: pullerCount,
                  isPuller: true,
                  className: "text-emerald-300",
                };
              }

              if (isUniversalPuller && pullerCount >= 1) {
                return {
                  type: "universal-active",
                  label:
                    pullerCount >= 2
                      ? `UNIVERSAL ${pullerCount}X`
                      : "UNIVERSAL • APOIO",
                  count: pullerCount,
                  isPuller: true,
                  className: "text-yellow-300",
                };
              }

              if (isUniversalPuller) {
                return {
                  type: "universal",
                  label: "PUXADOR UNIVERSAL",
                  count: 0,
                  isPuller: true,
                  className: "text-yellow-300",
                };
              }

              if (isSupporterPuller || pullerCount === 1) {
                return {
                  type: "supporter",
                  label: "APOIADOR 1X",
                  count: 1,
                  isPuller: true,
                  className: "text-blue-300",
                };
              }

              return {
                type: "neutral",
                label: "PEDRA NEUTRA",
                count: 0,
                isPuller: false,
                className: "text-zinc-400",
              };
            };

            const timelineRows = [0, 1, 2, 3, 4].map((house) => {
              const spin = postWhiteHouseSpins[house];
              const stoneNumber = getHouseStoneNumber(spin);
              const context = getStoneContext(stoneNumber);

              const current = postWhiteCurrentHouse === house;

              const completed =
                spin !== null &&
                postWhiteCurrentHouse !== null &&
                house < postWhiteCurrentHouse;

              const waiting = spin === null;

              const status =
                house === 0 && spin
                  ? "CONFIRMADO"
                  : current
                    ? "AGORA"
                    : completed || spin
                      ? "PASSOU"
                      : "AGUARDA";

              return {
                house,
                spin,
                stoneNumber,
                context,
                current,
                completed,
                waiting,
                status,
              };
            });

            const pullersInsideWindow = timelineRows.filter(
              (row) =>
                row.house > 0 &&
                row.stoneNumber !== null &&
                row.context.isPuller,
            );

            return (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-5 gap-1">
                  {timelineRows.map((row) => {
                    const isWhiteHouse = row.house === 0;

                    const cardClassName = row.current
                      ? row.context.isPuller
                        ? "border-yellow-300/70 bg-yellow-400/15 text-white shadow-[0_0_18px_rgba(250,204,21,0.16)]"
                        : "border-white/50 bg-white/15 text-white"
                      : row.waiting
                        ? "border-white/10 bg-black/20 text-zinc-500"
                        : row.context.type === "relevant"
                          ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                          : row.context.type === "universal-active" ||
                              row.context.type === "universal"
                            ? "border-yellow-400/40 bg-yellow-500/15 text-yellow-200"
                            : row.context.type === "supporter"
                              ? "border-blue-400/35 bg-blue-500/10 text-blue-200"
                              : isWhiteHouse
                                ? "border-cyan-400/35 bg-cyan-500/10 text-cyan-200"
                                : "border-white/15 bg-black/25 text-zinc-300";

                    return (
                      <div
                        key={`cockpit-post-white-${row.house}`}
                        className={
                          "relative min-w-0 rounded-lg border px-1 py-2 text-center transition-all " +
                          cardClassName
                        }
                        title={
                          row.stoneNumber === null
                            ? `Casa ${row.house}: aguardando resultado`
                            : row.house === 0
                              ? "Branco que abriu a janela pós-branco"
                              : `Casa ${row.house} • Pedra ${row.stoneNumber} • ${row.context.label}`
                        }
                      >
                        {row.context.isPuller && row.house > 0 ? (
                          <div className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-yellow-300/40 bg-yellow-400 px-1 text-[7px] font-black text-black">
                            P
                          </div>
                        ) : null}

                        <div className="truncate text-[7px] font-black uppercase tracking-wider">
                          {isWhiteHouse ? "Branco" : `Casa ${row.house}`}
                        </div>

                        <div className="mt-1 text-base font-black font-mono leading-none">
                          {row.stoneNumber === null ? "?" : row.stoneNumber}
                        </div>

                        <div
                          className={
                            "mt-1 truncate text-[6px] font-black uppercase leading-tight " +
                            row.context.className
                          }
                        >
                          {row.stoneNumber === null
                            ? "SEM PEDRA"
                            : row.context.label}
                        </div>

                        <div className="mt-1 text-[7px] font-black uppercase">
                          {row.status}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[8px] uppercase tracking-[0.18em] text-zinc-500">
                        Leitura das pedras
                      </div>

                      <div className="mt-1 text-[10px] font-black uppercase text-white">
                        {latestWhiteSpin
                          ? pullersInsideWindow.length > 0
                            ? `${pullersInsideWindow.length} puxador${
                                pullersInsideWindow.length > 1 ? "es" : ""
                              } detectado${
                                pullersInsideWindow.length > 1 ? "s" : ""
                              } na janela`
                            : "Nenhum puxador confirmado na janela"
                          : "Aguardando um branco para abrir a janela"}
                      </div>
                    </div>

                    <span
                      className={
                        "rounded-full border px-2 py-1 text-[8px] font-black uppercase " +
                        (pullersInsideWindow.length >= 2
                          ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                          : pullersInsideWindow.length === 1
                            ? "border-yellow-400/30 bg-yellow-500/10 text-yellow-300"
                            : "border-white/10 bg-black/20 text-zinc-400")
                      }
                    >
                      {pullersInsideWindow.length >= 2
                        ? "Confluência forte"
                        : pullersInsideWindow.length === 1
                          ? "Com apoio"
                          : "Sem apoio"}
                    </span>
                  </div>

                  {latestWhiteSpin ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {timelineRows
                        .filter(
                          (row) => row.house > 0 && row.stoneNumber !== null,
                        )
                        .map((row) => (
                          <span
                            key={`post-white-reading-${row.house}`}
                            className={
                              "rounded-full border px-2 py-1 text-[8px] font-mono font-black uppercase " +
                              (row.context.type === "relevant"
                                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                                : row.context.type === "universal-active" ||
                                    row.context.type === "universal"
                                  ? "border-yellow-400/30 bg-yellow-500/10 text-yellow-300"
                                  : row.context.type === "supporter"
                                    ? "border-blue-400/30 bg-blue-500/10 text-blue-300"
                                    : "border-white/10 bg-black/20 text-zinc-400")
                            }
                          >
                            C{row.house}: {row.stoneNumber} •{" "}
                            {row.context.label}
                          </span>
                        ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })()}
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-black/30">
          <div
            className="h-full rounded-full bg-current transition-all duration-500"
            style={{
              width: `${Math.max(3, Math.min(100, postWhiteScore))}%`,
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-white/10 bg-black/20 p-3">
            <div className="text-[8px] uppercase tracking-[0.16em] text-zinc-500">
              Confiança
            </div>

            <div className="mt-1 text-sm font-black font-mono text-white">
              {postWhiteConfidence}/100
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/20 p-3">
            <div className="text-[8px] uppercase tracking-[0.16em] text-zinc-500">
              Restantes
            </div>

            <div className="mt-1 text-sm font-black font-mono text-white">
              {postWhiteRemainingHouses === null
                ? "—"
                : postWhiteRemainingHouses}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/25 p-3">
          <div className="text-[8px] uppercase tracking-[0.18em] text-zinc-500">
            Ação do módulo
          </div>

          <div className="mt-1 text-sm font-black font-mono uppercase leading-snug text-white">
            {postWhiteAction}
          </div>

          <div className="mt-2 text-[9px] leading-relaxed text-zinc-400">
            {postWhiteProtection}
          </div>
        </div>
      </div>
    </div>
  );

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

      const decisionScore = finalStrength;

      const decisionStatus =
        decisionScore >= 80
          ? "MELHOR CÁLCULO"
          : decisionScore >= 68
            ? "FORTE"
            : decisionScore >= 55
              ? "BOM"
              : decisionScore >= 42
                ? "OBSERVAR"
                : "FRACO";

      const decisionEmoji =
        decisionStatus === "MELHOR CÁLCULO" || decisionStatus === "FORTE"
          ? "🟢"
          : decisionStatus === "BOM" || decisionStatus === "OBSERVAR"
            ? "🟡"
            : "🔴";

      return {
        minute,
        projectedHour,
        distance,
        total,
        whites,
        whitePercent,
        historicalStrength,
        finalStrength,
        decisionScore,
        decisionStatus,
        decisionEmoji,
        status: getListStatusFromDistance(distance),
      };
    })
    .filter((item) => Number.isFinite(item.minute));

  const listMinutes = [...allListMinutes]
    .sort((a, b) => {
      const statusWeight = (status: string) => {
        if (status === "ativo agora") return 0;
        if (status === "próximo" || status === "proximo") return 1;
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
      (item) => item.status === "próximo" || item.status === "proximo",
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

  const calculatorDecisionRows = whiteCalculatorRows
    .map((row) => {
      const confluenceScore =
        row.inMentorList && row.hasPuller
          ? 38
          : row.inMentorList
            ? 25
            : row.hasPuller
              ? 20
              : 8;

      const distanceScore =
        row.distance <= 1
          ? 25
          : row.distance <= 5
            ? 22
            : row.distance <= 8
              ? 18
              : row.distance <= 15
                ? 12
                : row.distance <= 30
                  ? 6
                  : 0;

      const typeScore =
        row.type === "Grupo de 3 brancos"
          ? 16
          : row.type === "Branco confirmado"
            ? 14
            : 8;

      const brainSupportScore = clampStrength(
        brainScore * 0.1 + brainConfidence * 0.08 + panelScore * 0.08,
      );

      const decisionScore = clampStrength(
        confluenceScore + distanceScore + typeScore + brainSupportScore,
      );

      const decisionStatus =
        decisionScore >= 80
          ? "MELHOR CÁLCULO"
          : decisionScore >= 68
            ? "FORTE"
            : decisionScore >= 55
              ? "BOM"
              : decisionScore >= 42
                ? "OBSERVAR"
                : "FRACO";

      const decisionAccent =
        decisionStatus === "MELHOR CÁLCULO"
          ? "green"
          : decisionStatus === "FORTE"
            ? "green"
            : decisionStatus === "BOM"
              ? "gold"
              : decisionStatus === "OBSERVAR"
                ? "blue"
                : "default";

      return {
        ...row,
        decisionScore,
        decisionStatus,
        decisionAccent: decisionAccent as
          | "default"
          | "gold"
          | "green"
          | "red"
          | "blue"
          | "white",
      };
    })
    .sort((a, b) => {
      if (b.decisionScore !== a.decisionScore) {
        return b.decisionScore - a.decisionScore;
      }

      if (a.distance !== b.distance) {
        return a.distance - b.distance;
      }

      if (Number(b.inMentorList) !== Number(a.inMentorList)) {
        return Number(b.inMentorList) - Number(a.inMentorList);
      }

      return Number(b.hasPuller) - Number(a.hasPuller);
    });

  const bestCalculatorTarget = calculatorDecisionRows[0] ?? null;

  const nextCalculatorTarget =
    calculatorDecisionRows.find(
      (row) => row.distance <= 15 && row.decisionScore >= 55,
    ) ?? null;

  const strongCalculatorTargets = calculatorDecisionRows
    .filter((row) => row.decisionScore >= 68)
    .slice(0, 8);

  const topCalculatorTargets = calculatorDecisionRows.slice(0, 8);

  const activeCalculatorTargets = calculatorDecisionRows
    .filter((row) => row.distance >= 0 && row.distance <= 15)
    .slice(0, 8);

  const visibleCalculatorTargets =
    strongCalculatorTargets.length > 0
      ? strongCalculatorTargets
      : activeCalculatorTargets.length > 0
        ? activeCalculatorTargets
        : topCalculatorTargets;

  const calculatorTargetRowsForPanel = visibleCalculatorTargets
    .map((row: any, index: number) => {
      const rawTargetMinute =
        row.targetMinute ??
        row.minute ??
        row.projectedMinute ??
        row.target ??
        null;

      const targetMinute = toNumber(rawTargetMinute, -1);

      const targetHour = toNumber(
        row.targetHour ?? row.projectedHour ?? currentHour,
        currentHour ?? 0,
      );

      const rawScore = toNumber(row.decisionScore, 0);
      const distance = toNumber(row.distance, 999);

      /**
       * Trava de Distância V6:
       * O score bruto continua existindo, mas o painel usa score operacional.
       * Alvo longe não pode parecer entrada imediata.
       */
      const distancePenalty =
        distance < 0
          ? 35
          : distance <= 2
            ? 0
            : distance <= 5
              ? 4
              : distance <= 15
                ? 10
                : distance <= 30
                  ? 20
                  : 32;

      const operationalScore = Math.max(
        0,
        Math.min(100, rawScore - distancePenalty),
      );

      const targetTime =
        targetMinute >= 0
          ? String(targetHour).padStart(2, "0") +
            ":" +
            String(targetMinute).padStart(2, "0")
          : "—";

      const statusLabel =
        distance < 0
          ? "VENCIDO"
          : distance === 0
            ? "AGORA"
            : distance <= 2
              ? "ATIVO"
              : distance <= 5
                ? "ZONA CRÍTICA"
                : distance <= 15
                  ? "AGUARDANDO"
                  : "FUTURO";

      const forceLabel =
        distance > 15
          ? rawScore >= 80
            ? "RADAR FORTE"
            : "RADAR"
          : operationalScore >= 85
            ? "MUITO FORTE"
            : operationalScore >= 72
              ? "FORTE"
              : operationalScore >= 55
                ? "OBSERVA"
                : "FRACO";

      const urgencyWeight =
        distance < 0
          ? -80
          : distance === 0
            ? 120
            : distance <= 2
              ? 100
              : distance <= 5
                ? 75
                : distance <= 15
                  ? 45
                  : distance <= 30
                    ? 10
                    : 0;

      const panelPriority =
        operationalScore +
        urgencyWeight +
        (row.inMentorList ? 8 : 0) +
        (row.hasPuller ? 8 : 0);

      const baseReasons = [
        row.reason,
        row.label,
        row.base,
        row.pattern,
        row.description,
        row.inMentorList ? "Está na lista/manual do mentor" : null,
        row.hasPuller ? "Tem puxador/confluência" : null,
        distance > 15
          ? "Alvo futuro: score reduzido pela Trava de Distância V6"
          : null,
        distance <= 5 && distance >= 0
          ? "Janela curta: prioridade operacional elevada"
          : null,
      ].filter(Boolean);

      return {
        key:
          "calculator-target-" +
          String(index) +
          "-" +
          String(targetTime) +
          "-" +
          String(operationalScore),
        rank: index + 1,
        targetTime,
        targetMinute,
        targetHour,

        /**
         * score = score operacional exibido no painel.
         * rawScore = score original da calculadora.
         */
        score: operationalScore,
        rawScore,
        distance,
        statusLabel,
        forceLabel,
        panelPriority,
        inMentorList: Boolean(row.inMentorList),
        hasPuller: Boolean(row.hasPuller),
        reasons: baseReasons.slice(0, 4),
      };
    })
    .sort((a, b) => {
      if (b.panelPriority !== a.panelPriority) {
        return b.panelPriority - a.panelPriority;
      }

      if (a.distance !== b.distance) {
        return a.distance - b.distance;
      }

      return b.score - a.score;
    })
    .map((target, index) => ({
      ...target,
      rank: index + 1,
      key:
        "calculator-target-" +
        String(index + 1) +
        "-" +
        String(target.targetTime) +
        "-" +
        String(target.score),
    }));

  const isOperationalCockpitTarget = (target: any) => {
    if (!target) return false;

    const distance = toNumber(target.distance, 999);
    const score = toNumber(target.score, 0);

    const hasPuller = Boolean(target.hasPuller);
    const inMentorList = Boolean(target.inMentorList);

    const forceText = String(
      target.forceLabel ??
        target.status ??
        target.decision ??
        target.action ??
        "",
    ).toLowerCase();

    const hasStrongText =
      forceText.includes("forte") ||
      forceText.includes("premium") ||
      forceText.includes("entra") ||
      forceText.includes("validar");

    if (distance < 0) return false;

    // Alvo colado no minuto precisa ter qualidade real.
    if (distance <= 2) {
      return score >= 75 && (hasPuller || inMentorList || hasStrongText);
    }

    // Alvo muito próximo ainda precisa ter confluência.
    if (distance <= 5) {
      return score >= 68 && (hasPuller || inMentorList || hasStrongText);
    }

    // Alvo dentro da janela de 10 min precisa ter força mínima.
    if (distance <= 10) {
      return score >= 60 || hasPuller || inMentorList || hasStrongText;
    }

    // Alvo futuro pode ficar no radar, mas não pode ser lixo.
    return score >= 55;
  };

  const cockpitNextTarget =
    calculatorTargetRowsForPanel.find(isOperationalCockpitTarget) ?? null;

  const getMasterValue = (row: any, keys: string[]) => {
    if (!row) return null;

    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== null && row[key] !== "") {
        return row[key];
      }
    }

    return null;
  };

  const getMasterNumber = (row: any, keys: string[]) => {
    const value = getMasterValue(row, keys);

    if (value === null || value === undefined) return null;

    const parsed =
      typeof value === "number"
        ? value
        : Number(String(value).replace("%", "").replace(",", "."));

    return Number.isFinite(parsed) ? parsed : null;
  };

  const getMasterText = (row: any, keys: string[]) => {
    const value = getMasterValue(row, keys);

    if (value === null || value === undefined) return null;

    return String(value);
  };

  const calculatorMasterRows = [
    cockpitNextTarget,
    bestCalculatorTarget,
    ...(Array.isArray(calculatorTargetRowsForPanel)
      ? calculatorTargetRowsForPanel
      : []),
    ...(Array.isArray(calculatorDecisionRows) ? calculatorDecisionRows : []),
  ].filter(Boolean);

  const masterBestTarget = calculatorMasterRows[0] ?? null;

  const masterTargetTime =
    getMasterText(masterBestTarget, [
      "targetTime",
      "time",
      "hour",
      "minute",
      "target",
      "scheduledAt",
      "label",
    ]) ?? "Sem alvo ativo";

  const masterTargetScore =
    getMasterNumber(masterBestTarget, [
      "score",
      "confidence",
      "strength",
      "power",
      "percentage",
      "probability",
    ]) ?? 0;

  const masterTargetStatus =
    getMasterText(masterBestTarget, [
      "status",
      "decision",
      "action",
      "signal",
      "level",
    ]) ?? "";

  const masterTargetReason =
    getMasterText(masterBestTarget, [
      "reason",
      "description",
      "summary",
      "explanation",
      "note",
      "details",
    ]) ?? "";

  const hasMasterTarget = Boolean(masterBestTarget);

  const masterDecision = !hasMasterTarget
    ? {
        label: "AGUARDA",
        icon: "🔵",
        badge: "Sem alvo forte",
        className:
          "border-blue-500/30 bg-blue-500/10 text-blue-100 shadow-blue-500/10",
        description:
          "A calculadora ainda não encontrou um alvo forte o suficiente para liberar entrada.",
      }
    : masterTargetScore >= 80 ||
        masterTargetStatus.toLowerCase().includes("entra") ||
        masterTargetStatus.toLowerCase().includes("forte")
      ? {
          label: "ENTRA",
          icon: "🟢",
          badge: "Entrada liberada",
          className:
            "border-emerald-500/40 bg-emerald-500/10 text-emerald-100 shadow-emerald-500/10",
          description:
            "Existe confluência forte no alvo atual. Entrada permitida com proteção no branco e controle de risco.",
        }
      : masterTargetScore >= 60 ||
          masterTargetStatus.toLowerCase().includes("observa")
        ? {
            label: "OBSERVA FORTE",
            icon: "🟡",
            badge: "Atenção ao alvo",
            className:
              "border-amber-500/40 bg-amber-500/10 text-amber-100 shadow-amber-500/10",
            description:
              "O alvo tem força, mas ainda precisa de confirmação ao vivo antes de liberar entrada.",
          }
        : {
            label: "AGUARDA",
            icon: "🔵",
            badge: "Mercado em leitura",
            className:
              "border-sky-500/30 bg-sky-500/10 text-sky-100 shadow-sky-500/10",
            description:
              "Existe alvo no radar, mas a força atual ainda não justifica entrada.",
          };

  const masterBrainLog = [
    hasMasterTarget
      ? `Alvo principal detectado: ${masterTargetTime}.`
      : "Nenhum alvo forte ativo neste momento.",
    hasMasterTarget && masterTargetScore > 0
      ? `Força estimada da calculadora: ${masterTargetScore.toFixed(0)}%.`
      : "Força ainda sem leitura numérica confiável.",
    masterTargetStatus
      ? `Status interno recebido: ${masterTargetStatus}.`
      : "Status interno não informado pela calculadora.",
    masterTargetReason
      ? `Motivo técnico: ${masterTargetReason}.`
      : "Aguardando mais confluências para explicar a decisão com precisão.",
    masterDecision.label === "ENTRA"
      ? "Regra operacional: entrar somente dentro da janela válida, com proteção no branco e sem perseguir sinal vencido."
      : masterDecision.label === "OBSERVA FORTE"
        ? "Regra operacional: observar o próximo giro e esperar confirmação antes de entrar."
        : "Regra operacional: não forçar entrada enquanto o mercado não confirmar.",
  ];

  const cockpitTargetDistance = cockpitNextTarget
    ? toNumber(cockpitNextTarget.distance, 0)
    : 0;

  /*
   * SCORE BRUTO DA CALCULADORA
   *
   * Esse valor continua preservado para auditoria e diagnóstico.
   * Ele não deve ser usado sozinho como score operacional.
   */
  const cockpitTargetRawScore = cockpitNextTarget
    ? toNumber(cockpitNextTarget.score ?? cockpitNextTarget.rawScore, 0)
    : 0;

  /*
   * AUDITORIA RECENTE
   *
   * Esta é a única declaração de greenAuditRows nesta região.
   */
  const greenAuditRows = (statusAny?.greenAudit ?? []) as any[];

  const recentAuditHealth = useMemo(() => {
    const rows = greenAuditRows.slice(0, 10);

    let greenCount = 0;
    let redCount = 0;
    let pendingCount = 0;

    rows.forEach((row: any) => {
      const text = JSON.stringify(row ?? {})
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase();

      const isRed =
        text.includes('"STATUS":"RED"') ||
        text.includes('"RESULT":"RED"') ||
        text.includes('"OUTCOME":"RED"') ||
        text.includes("NAO CONFIRMOU") ||
        text.includes("NAO CONFIRMADO") ||
        text.includes("SEM CONFIRMAR") ||
        text.includes("SEM VALIDAR") ||
        text.includes("NAO VALIDOU") ||
        text.includes("LOSS") ||
        text.includes("DERROTA") ||
        text.includes("PERDEU") ||
        text.includes("FALHOU");

      const isGreen =
        !isRed &&
        (text.includes('"STATUS":"GREEN"') ||
          text.includes('"RESULT":"GREEN"') ||
          text.includes('"OUTCOME":"GREEN"') ||
          text.includes("GREEN CONFIRMADO") ||
          text.includes("CONFIRMOU NA CASA") ||
          text.includes("CONFIRMOU CASA") ||
          text.includes("CONFIRMOU G0") ||
          text.includes("CONFIRMOU G1") ||
          text.includes("CONFIRMOU G2") ||
          text.includes("GANHOU") ||
          text.includes("VITORIA") ||
          text.includes("WIN"));

      if (isRed) {
        redCount += 1;
      } else if (isGreen) {
        greenCount += 1;
      } else {
        pendingCount += 1;
      }
    });

    return {
      total: rows.length,
      greenCount,
      redCount,
      pendingCount,
      greenRate:
        rows.length > 0 ? Math.round((greenCount / rows.length) * 100) : 0,
    };
  }, [greenAuditRows]);

  /*
   * PUXADOR DO MERCADO X PUXADOR DO ALVO
   *
   * O tipo real de cockpitNextTarget possui hasPuller.
   */
  const cockpitTargetReasons = Array.isArray(cockpitNextTarget?.reasons)
    ? cockpitNextTarget.reasons.map((reason: unknown) => String(reason))
    : [];

  const cockpitTargetReasonText = [
    cockpitNextTarget?.statusLabel,
    cockpitNextTarget?.forceLabel,
    ...cockpitTargetReasons,
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  const cockpitTargetHasSpecificPuller =
    Boolean(cockpitNextTarget?.hasPuller) ||
    cockpitTargetReasonText.includes("PUXADOR CONFIRMADO") ||
    cockpitTargetReasonText.includes("PUXADOR ESPECIFICO") ||
    cockpitTargetReasonText.includes("COM PUXADOR") ||
    cockpitTargetReasonText.includes("PUXADOR NO ALVO");

  const marketHasRelevantPullers = relevantPullers.length > 0;

  const cockpitTargetPullerMessage = cockpitTargetHasSpecificPuller
    ? "Puxador específico confirmado no alvo atual."
    : marketHasRelevantPullers
      ? `Existem puxadores fortes no mercado (${relevantPullers
          .slice(0, 4)
          .map((item) => `${item.number} • ${item.count}x`)
          .join(", ")}), mas nenhum puxador específico confirmou este alvo.`
      : "Nenhum puxador relevante confirmou o alvo atual.";

  /*
   * QUALIDADE DO MERCADO
   */
  const marketQualityText = JSON.stringify(statusAny?.marketQuality ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  const isLowMarketQuality =
    marketQualityText.includes("BAIXA") ||
    marketQualityText.includes("LOW") ||
    marketQualityText.includes("RUIM");

  /*
   * MODO DEFENSIVO
   */
  const brainModeText = String(brainMode ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

  const isDefensiveMode =
    brainModeText.includes("DEFENS") ||
    cockpitTargetReasonText.includes("DEFENS");

  /*
   * PENALIDADES OPERACIONAIS
   *
   * Elas reduzem exageros, mas não apagam a oportunidade.
   */
  const cockpitTargetPullerPenalty = cockpitTargetHasSpecificPuller
    ? 0
    : marketHasRelevantPullers
      ? 7
      : 11;

  const cockpitTargetAuditPenalty =
    recentAuditHealth.redCount >= 9
      ? 16
      : recentAuditHealth.redCount >= 8
        ? 14
        : recentAuditHealth.redCount >= 6
          ? 9
          : recentAuditHealth.redCount >= 4
            ? 5
            : 0;

  const cockpitTargetQualityPenalty = isLowMarketQuality ? 8 : 0;

  const cockpitTargetDefensivePenalty = isDefensiveMode ? 5 : 0;

  const cockpitTargetDistancePenalty =
    cockpitTargetDistance < 0
      ? 20
      : cockpitTargetDistance > 15
        ? 10
        : cockpitTargetDistance > 5
          ? 5
          : 0;

  /*
   * CONSENSO OPERACIONAL
   *
   * Não usa adaptiveBrain porque ele é declarado mais abaixo.
   */
  const cockpitPanelBaseScore = clampStrength(panelScore);

  const cockpitBrainBaseScore = clampStrength(
    deepAdjustedWhiteDecision.finalScore,
  );

  const cockpitConsensusScore = clampStrength(
    cockpitTargetRawScore * 0.42 +
      cockpitPanelBaseScore * 0.33 +
      cockpitBrainBaseScore * 0.25,
  );

  const cockpitTargetTotalPenalty =
    cockpitTargetPullerPenalty +
    cockpitTargetAuditPenalty +
    cockpitTargetQualityPenalty +
    cockpitTargetDefensivePenalty +
    cockpitTargetDistancePenalty;

  /*
   * SCORE OPERACIONAL CORRIGIDO
   */
  const cockpitTargetScore = clampStrength(
    cockpitConsensusScore - cockpitTargetTotalPenalty,
  );

  /*
   * ALVO PREMIUM
   *
   * Score alto sozinho não é suficiente.
   */
  const cockpitTargetIsPremium =
    cockpitTargetScore >= 88 &&
    cockpitTargetHasSpecificPuller &&
    !isLowMarketQuality &&
    !isDefensiveMode &&
    recentAuditHealth.redCount <= 5 &&
    cockpitPanelBaseScore >= 75 &&
    cockpitBrainBaseScore >= 78 &&
    cockpitTargetDistance >= 0 &&
    cockpitTargetDistance <= 5;

  const cockpitTargetConcepts = useMemo(() => {
    if (!cockpitNextTarget) {
      return ["Sem alvo ativo no momento."];
    }

    const concepts: string[] = [];

    concepts.push("Janela válida: Casa 0, G1 e G2. Casa 3 já é RED.");

    if (cockpitTargetDistance < 0) {
      concepts.push("Alvo vencido: precisa aguardar nova leitura.");
    } else if (cockpitTargetDistance === 0) {
      concepts.push("Alvo no minuto atual: validar Casa 0, G1 e G2.");
    } else if (cockpitTargetDistance <= 3) {
      concepts.push(
        `Janela crítica próxima: faltam ${cockpitTargetDistance} min.`,
      );
    } else {
      concepts.push(
        `Aguardando aproximação: faltam ${cockpitTargetDistance} min.`,
      );
    }

    concepts.push(
      `Score bruto da calculadora: ${cockpitTargetRawScore.toFixed(0)}%.`,
    );

    concepts.push(
      `Score operacional corrigido: ${cockpitTargetScore.toFixed(0)}%.`,
    );

    concepts.push(cockpitTargetPullerMessage);

    if (recentAuditHealth.total > 0) {
      concepts.push(
        `Auditoria recente: ${recentAuditHealth.greenCount} GREEN e ${recentAuditHealth.redCount} RED nos últimos ${recentAuditHealth.total}.`,
      );
    }

    if (isLowMarketQuality) {
      concepts.push(
        "Qualidade atual baixa: score operacional recebeu proteção.",
      );
    }

    if (isDefensiveMode) {
      concepts.push(
        "Modo defensivo ativo: oportunidade preservada, mas sem liberação automática.",
      );
    }

    if (deepAdjustedWhiteDecision.historicalModifier > 0) {
      concepts.push(
        `Histórico profundo reforça: ${deepAdjustedWhiteDecision.modifierLabel}.`,
      );
    } else if (deepAdjustedWhiteDecision.historicalModifier < 0) {
      concepts.push(
        `Histórico profundo reduz: ${deepAdjustedWhiteDecision.modifierLabel}.`,
      );
    } else {
      concepts.push("Histórico profundo neutro no alvo atual.");
    }

    if (deepBrainInfluence.postWhiteScore >= 70) {
      concepts.push(
        `Pós-branco relevante: ${deepBrainInfluence.postWhiteScore}%.`,
      );
    }

    return concepts.slice(0, 10);
  }, [
    cockpitNextTarget,
    cockpitTargetDistance,
    cockpitTargetRawScore,
    cockpitTargetScore,
    cockpitTargetPullerMessage,
    recentAuditHealth,
    isLowMarketQuality,
    isDefensiveMode,
    deepAdjustedWhiteDecision,
    deepBrainInfluence,
  ]);

  /*
   * DECISÃO DO COCKPIT
   */
  const cockpitPanelScore = clampStrength(
    cockpitNextTarget ? cockpitTargetScore : cockpitPanelBaseScore,
  );

  const cockpitDecision = cockpitTargetIsPremium
    ? {
        badge: "ENTRADA FORTE",
        label: "ALVO PREMIUM CONFIRMADO",
        detail:
          "Confluência operacional completa: score, cérebro, puxador específico, qualidade e auditoria sustentam o alvo.",
        borderClass: "border-green-500/40",
        bgClass: "bg-green-500/15",
        textClass: "text-green-300",
        barClass: "bg-green-500",
      }
    : cockpitPanelScore >= 80
      ? {
          badge: "OBSERVAR FORTE",
          label: "FORÇA ALTA, CONFIRMAÇÃO PENDENTE",
          detail:
            "Existe força relevante, mas o alvo ainda não cumpre todos os critérios premium. Aguardar confirmação específica do fluxo.",
          borderClass: "border-yellow-500/40",
          bgClass: "bg-yellow-500/15",
          textClass: "text-yellow-300",
          barClass: "bg-yellow-500",
        }
      : cockpitPanelScore >= 65
        ? {
            badge: "OBSERVAR",
            label: "OPORTUNIDADE EM VALIDAÇÃO",
            detail:
              "Sinais moderados ou contraditórios. Acompanhe a aproximação do alvo e aguarde puxador específico ou melhora da auditoria.",
            borderClass: "border-yellow-500/40",
            bgClass: "bg-yellow-500/15",
            textClass: "text-yellow-300",
            barClass: "bg-yellow-500",
          }
        : {
            badge: "AGUARDAR",
            label: "SEM ENTRADA CLARA",
            detail:
              "A oportunidade pode continuar no radar, mas o contexto operacional ainda não confirma uma entrada segura.",
            borderClass: "border-white/10",
            bgClass: "bg-white/[0.04]",
            textClass: "text-zinc-300",
            barClass: "bg-white/40",
          };

  const activeGreenSignal = statusAny?.activeGreenSignal;

  const criticalWindowAlert = (() => {
    if (!status?.connected) {
      return {
        badge: "OFFLINE",
        title: "SISTEMA OFFLINE",
        detail:
          "Conecte o monitoramento para ativar o alerta de janela crítica.",
        target: "—",
        distanceLabel: "sem leitura",
        action: "Aguardando conexão",
        borderClass: "border-red-500/35",
        bgClass: "bg-red-500/10",
        textClass: "text-red-300",
        glowClass: "shadow-[0_0_60px_rgba(239,68,68,0.12)]",
        barClass: "bg-red-400",
        progress: 0,
        pulse: false,
      };
    }

    if (!cockpitNextTarget) {
      return {
        badge: "SEM ALVO",
        title: "SEM JANELA CRÍTICA",
        detail:
          "Nenhum alvo premium ativo no momento. O cérebro segue observando o mercado.",
        target: "—",
        distanceLabel: "sem alvo",
        action: "Observar",
        borderClass: "border-white/10",
        bgClass: "bg-white/[0.04]",
        textClass: "text-zinc-300",
        glowClass: "shadow-[0_0_45px_rgba(255,255,255,0.04)]",
        barClass: "bg-zinc-400",
        progress: 0,
        pulse: false,
      };
    }

    const distance = toNumber(cockpitTargetDistance, 999);
    const score = toNumber(cockpitTargetScore, 0);
    const target = cockpitNextTarget.targetTime;

    if (distance < 0) {
      return {
        badge: "VENCIDO",
        title: "JANELA VENCIDA",
        detail:
          "O alvo principal já passou. Aguardar atualização da calculadora antes de nova leitura.",
        target,
        distanceLabel: "passou",
        action: "Aguardar novo alvo",
        borderClass: "border-zinc-700",
        bgClass: "bg-zinc-900/70",
        textClass: "text-zinc-300",
        glowClass: "shadow-[0_0_45px_rgba(255,255,255,0.04)]",
        barClass: "bg-zinc-400",
        progress: 100,
        pulse: false,
      };
    }

    if (distance === 0) {
      return {
        badge: "AGORA",
        title: "ALVO AGORA",
        detail:
          "Janela crítica ativa. Confirmar fluxo ao vivo, puxadores e proteção no branco.",
        target,
        distanceLabel: "agora",
        action: "Validar entrada",
        borderClass: "border-green-500/45",
        bgClass: "bg-green-500/10",
        textClass: "text-green-300",
        glowClass: "shadow-[0_0_75px_rgba(34,197,94,0.20)]",
        barClass: "bg-green-400",
        progress: 100,
        pulse: true,
      };
    }

    if (distance === 1) {
      return {
        badge: "1 MIN",
        title: "FALTA 1 MINUTO",
        detail:
          "Alvo entrando na zona crítica. Preparar leitura final e observar a última sequência.",
        target,
        distanceLabel: "1 min",
        action: "Preparar",
        borderClass: "border-yellow-400/50",
        bgClass: "bg-yellow-500/10",
        textClass: "text-yellow-200",
        glowClass: "shadow-[0_0_75px_rgba(234,179,8,0.20)]",
        barClass: "bg-yellow-300",
        progress: 92,
        pulse: true,
      };
    }

    if (distance <= 2) {
      return {
        badge: "2 MIN",
        title: "FALTAM 2 MINUTOS",
        detail:
          "Janela muito próxima. Monitorar se o fluxo confirma lista, puxador e ausência.",
        target,
        distanceLabel: String(distance) + " min",
        action: "Atenção máxima",
        borderClass: "border-yellow-500/45",
        bgClass: "bg-yellow-500/10",
        textClass: "text-yellow-300",
        glowClass: "shadow-[0_0_70px_rgba(234,179,8,0.18)]",
        barClass: "bg-yellow-400",
        progress: 86,
        pulse: true,
      };
    }

    if (distance <= 5) {
      return {
        badge: "5 MIN",
        title: "JANELA PRÓXIMA",
        detail:
          "Alvo forte se aproximando. Aguardar o mercado entrar na zona de confirmação.",
        target,
        distanceLabel: String(distance) + " min",
        action: "Preparar leitura",
        borderClass: "border-yellow-500/35",
        bgClass: "bg-yellow-500/10",
        textClass: "text-yellow-300",
        glowClass: "shadow-[0_0_55px_rgba(234,179,8,0.14)]",
        barClass: "bg-yellow-400",
        progress: Math.max(60, 100 - distance * 8),
        pulse: false,
      };
    }

    if (distance <= 15) {
      return {
        badge: "AGUARDANDO",
        title: "ALVO DENTRO DA JANELA",
        detail:
          "Existe alvo forte dentro dos próximos 15 minutos. Manter leitura ativa e preparar validação conforme o minuto se aproxima da janela operacional.",
        target,
        distanceLabel: String(distance) + " min",
        action: "Acompanhar",
        borderClass: "border-blue-500/35",
        bgClass: "bg-blue-500/10",
        textClass: "text-blue-300",
        glowClass: "shadow-[0_0_55px_rgba(59,130,246,0.12)]",
        barClass: "bg-blue-400",
        progress: Math.max(20, 100 - distance * 5),
        pulse: false,
      };
    }

    return {
      badge: "FUTURO",
      title: "ALVO FUTURO",
      detail:
        "O próximo alvo ainda está distante. O painel mantém o radar ativo até a janela crítica.",
      target,
      distanceLabel: String(distance) + " min",
      action: "Monitorar",
      borderClass: "border-white/10",
      bgClass: "bg-white/[0.04]",
      textClass: "text-zinc-300",
      glowClass: "shadow-[0_0_45px_rgba(255,255,255,0.04)]",
      barClass: "bg-zinc-400",
      progress: 10,
      pulse: false,
    };
  })();

  const currentGreenValidation = {
    active: Boolean(activeGreenSignal?.active),
    score: toNumber(activeGreenSignal?.score, panelScore),
    startedAt: activeGreenSignal?.startedAt
      ? fmtDateTime(activeGreenSignal.startedAt)
      : fmtDateTime(currentNow),
    window: "até " + String(GREEN_VALIDATION_HOUSES) + " casas",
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
      "Ausência: " + String(currentAbsence) + " giros",
      "Quadrante: " + String(activeGreenSignal?.quadrant ?? currentQuadrant),
      "Cérebro: " + brainStatusLabel,
      "Modo: " + brainMode,
      "Mercado: " + brainMarketMode,
      "Lista ativa: " +
        (activeListItem
          ? String(activeListItem.projectedHour ?? currentHour ?? 0).padStart(
              2,
              "0",
            ) +
            ":" +
            String(activeListItem.minute).padStart(2, "0")
          : "sem faixa ativa"),
      "Puxadores pré-branco 3h: " +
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

  const greenAuditPanelAllRows = greenAuditRows.map(
    (row: any, index: number) => {
      const normalizeAuditText = (value: unknown): string =>
        String(value ?? "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toUpperCase();

      const auditText = [
        row.status,
        row.result,
        row.outcome,
        row.validation,
        row.state,
        row.stage,
        row.type,
        row.label,
        row.reason,
        row.message,
        row.description,
        row.resultLabel,
        row.statusLabel,
        row.validationStatus,
        row.auditStatus,
        row.greenStatus,
      ]
        .filter(Boolean)
        .map(normalizeAuditText)
        .join(" ");

      const auditJsonText = normalizeAuditText(JSON.stringify(row ?? {}));
      const auditFullText = auditText + " " + auditJsonText;

      const noConfirmou =
        auditFullText.includes("NAO CONFIRMOU") ||
        auditFullText.includes("NAO CONFIRMADO") ||
        auditFullText.includes("NAO VALIDOU") ||
        auditFullText.includes("SEM CONFIRMAR") ||
        auditFullText.includes("SEM VALIDAR") ||
        auditFullText.includes("FALHOU") ||
        auditFullText.includes("ERROU") ||
        auditFullText.includes("PERDEU") ||
        auditFullText.includes("DERROTA") ||
        auditFullText.includes("LOSS") ||
        auditFullText.includes("RED");

      const confirmedHouseMatch = auditFullText.match(
        /CONFIRMOU\s+(?:NA\s+)?CASA\s+(\d+)/,
      );

      const confirmedHouse = confirmedHouseMatch
        ? toNumber(confirmedHouseMatch[1], -1)
        : -1;

      const confirmouCasa =
        confirmedHouse >= 0 ||
        auditFullText.includes("CONFIRMOU NO G0") ||
        auditFullText.includes("CONFIRMOU G0") ||
        auditFullText.includes("CONFIRMOU NO G1") ||
        auditFullText.includes("CONFIRMOU G1");

      const explicitPending =
        auditFullText.includes("PENDENTE") ||
        auditFullText.includes("PENDING") ||
        auditFullText.includes("ATIVO") ||
        auditFullText.includes("ACTIVE") ||
        auditFullText.includes("AGUARDANDO") ||
        auditFullText.includes("VALIDANDO");

      const explicitGreen =
        !noConfirmou &&
        (confirmouCasa ||
          auditFullText.includes('"STATUS":"GREEN"') ||
          auditFullText.includes('"RESULT":"GREEN"') ||
          auditFullText.includes('"OUTCOME":"GREEN"') ||
          auditFullText.includes("GREEN CONFIRMADO") ||
          auditFullText.includes("WIN") ||
          auditFullText.includes("GANHOU") ||
          auditFullText.includes("ACERTOU") ||
          auditFullText.includes("VITORIA"));

      const explicitG1 =
        !noConfirmou &&
        (confirmedHouse >= 1 ||
          auditFullText.includes("G1") ||
          auditFullText.includes("GALE 1") ||
          auditFullText.includes("GALE1") ||
          auditFullText.includes("CASA 1") ||
          auditFullText.includes("CASA 2") ||
          auditFullText.includes("CASA 3"));

      const statusType = noConfirmou
        ? "red"
        : explicitGreen && explicitG1
          ? "g1"
          : explicitGreen
            ? "green"
            : explicitPending
              ? "pending"
              : "pending";
      const statusLabel =
        statusType === "red"
          ? "RED"
          : statusType === "g1"
            ? "GREEN G1"
            : statusType === "green"
              ? "GREEN"
              : "PENDENTE";

      const statusClass =
        statusType === "red"
          ? "border-red-500/35 bg-red-500/10 text-red-300"
          : statusType === "g1"
            ? "border-yellow-500/35 bg-yellow-500/10 text-yellow-300"
            : statusType === "green"
              ? "border-green-500/35 bg-green-500/10 text-green-300"
              : "border-blue-500/25 bg-blue-500/10 text-blue-300";

      const targetMinute = toNumber(
        row.targetMinute ?? row.minute ?? row.projectedMinute,
        -1,
      );

      const targetHour = toNumber(
        row.targetHour ?? row.projectedHour ?? row.hour ?? currentHour,
        currentHour ?? 0,
      );

      const targetLabel =
        typeof row.targetTime === "string"
          ? row.targetTime
          : typeof row.time === "string"
            ? row.time
            : targetMinute >= 0
              ? String(targetHour).padStart(2, "0") +
                ":" +
                String(targetMinute).padStart(2, "0")
              : row.createdAt
                ? fmtDateTime(row.createdAt)
                : "—";

      const score = toNumber(
        row.score ?? row.confidence ?? row.panelScore ?? row.decisionScore,
        0,
      );

      const reason =
        row.reason ??
        row.message ??
        row.description ??
        row.label ??
        "auditoria do sinal B35AL";

      return {
        key:
          "green-audit-v6-" +
          String(index) +
          "-" +
          String(targetLabel) +
          "-" +
          String(statusLabel),
        rank: index + 1,
        targetLabel,
        statusType,
        statusLabel,
        statusClass,
        score,
        reason: String(reason),
      };
    },
  );

  const cockpitAuditLastResults = useMemo(() => {
    const normalizeAuditText = (value: unknown) =>
      String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase();

    const formatAuditTime = (row: any) => {
      const rawDate =
        row?.createdAt ??
        row?.created_at ??
        row?.startedAt ??
        row?.confirmedAt ??
        row?.finishedAt ??
        row?.updatedAt ??
        row?.timestamp ??
        row?.date ??
        row?.time;

      const parsed = new Date(rawDate).getTime();

      if (!Number.isFinite(parsed)) return "—:—";

      const date = new Date(parsed);

      return timeFmt.format(date).slice(0, 5);
    };

    const seen = new Set<string>();

    return (Array.isArray(greenAuditRows) ? greenAuditRows : [])
      .map((row: any) => {
        const auditText = normalizeAuditText(JSON.stringify(row ?? {}));
        const auditTime = formatAuditTime(row);

        const hasRed =
          auditText.includes("RED") ||
          auditText.includes("NAO CONFIRMOU") ||
          auditText.includes("NAO CONFIRMADO") ||
          auditText.includes("SEM CONFIRMAR") ||
          auditText.includes("SEM VALIDAR") ||
          auditText.includes("FALHOU") ||
          auditText.includes("LOSS");

        const hasGreen =
          auditText.includes("GREEN") ||
          auditText.includes("CONFIRMOU") ||
          auditText.includes("VALIDOU");

        const result = hasRed ? "RED" : hasGreen ? "GREEN" : "";

        if (!result) return "";

        const key = auditTime + "-" + result;

        if (seen.has(key)) return "";

        seen.add(key);

        return `${auditTime} ${result}`;
      })
      .filter(Boolean)
      .slice(0, 10);
  }, [greenAuditRows]);

  const cockpitRedPressureGuard = useMemo(() => {
    const recentResults = cockpitAuditLastResults.slice(0, 5);

    const redCount = recentResults.filter((item) =>
      String(item).toUpperCase().includes("RED"),
    ).length;

    const greenCount = recentResults.filter((item) =>
      String(item).toUpperCase().includes("GREEN"),
    ).length;

    const firstThreeAreRed =
      recentResults.length >= 3 &&
      recentResults
        .slice(0, 3)
        .every((item) => String(item).toUpperCase().includes("RED"));

    const active = redCount >= 3 || firstThreeAreRed;

    return {
      active,
      redCount,
      greenCount,
      label: "Fluxo recente",
      detail:
        "Leitura recente disponível apenas para contexto. A decisão de continuar é manual.",
    };
  }, [cockpitAuditLastResults]);

  const cockpitSignalHouseResults = useMemo(() => {
    const getLiveSpinNumber = (spin: any) => {
      const rawNumber =
        spin?.number ??
        spin?.roll ??
        spin?.value ??
        spin?.result ??
        spin?.outcome ??
        spin?.stone ??
        spin?.num;

      return toNumber(rawNumber, -1);
    };

    const emptyHouses = [
      {
        label: "Casa 0",
        value: "—",
        detail: "esperando sinal",
        tone: "waiting" as const,
      },
      {
        label: "G1",
        value: "—",
        detail: "esperando sinal",
        tone: "waiting" as const,
      },
      {
        label: "G2",
        value: "—",
        detail: "esperando sinal",
        tone: "waiting" as const,
      },
    ];

    const activeStatusText = String(activeGreenSignal?.status ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();

    const signalAlreadyClosed =
      activeStatusText.includes("GREEN") ||
      activeStatusText.includes("CONFIRMOU") ||
      activeStatusText.includes("VALIDOU") ||
      activeStatusText.includes("RED") ||
      activeStatusText.includes("NAO CONFIRMOU") ||
      activeStatusText.includes("FALHOU") ||
      toNumber(activeGreenSignal?.currentHouse, 0) > GREEN_VALIDATION_HOUSES;

    const signalIsLive =
      Boolean(activeGreenSignal?.active) &&
      Boolean(activeGreenSignal?.startedAt) &&
      Boolean(cockpitNextTarget) &&
      cockpitTargetDistance <= 0 &&
      !signalAlreadyClosed;

    if (!signalIsLive) {
      return emptyHouses;
    }

    const signalStartMs = new Date(activeGreenSignal?.startedAt).getTime();

    if (!Number.isFinite(signalStartMs)) {
      return emptyHouses;
    }

    const liveRows = extractVipSpinRows(spins)
      .map((spin: any) => {
        const rawDate =
          spin?.createdAt ??
          spin?.created_at ??
          spin?.timestamp ??
          spin?.date ??
          spin?.time;

        const timeMs = new Date(rawDate).getTime();

        return {
          spin,
          timeMs,
          number: getLiveSpinNumber(spin),
        };
      })
      .filter((row) => {
        return (
          Number.isFinite(row.timeMs) &&
          row.timeMs >= signalStartMs &&
          row.number >= 0
        );
      })
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, 3);

    return emptyHouses.map((house, index) => {
      const row = liveRows[index];

      if (!row) {
        return {
          ...house,
          value: "aguardando",
          detail: "sinal ativo",
          tone: "waiting" as const,
        };
      }

      const isWhite = isWhiteResult(row.spin) || row.number === 0;

      const colorLabel = isWhite
        ? "BRANCO"
        : row.number >= 1 && row.number <= 7
          ? "VERMELHO"
          : "PRETO";

      return {
        label: house.label,
        value: String(row.number),
        detail: colorLabel,
        tone: isWhite
          ? ("green" as const)
          : index > GREEN_VALIDATION_HOUSES
            ? ("red" as const)
            : ("active" as const),
      };
    });
  }, [activeGreenSignal, cockpitNextTarget, cockpitTargetDistance, spins]);
  useEffect(() => {
    const rows = extractVipSpinRows(spins);

    const latestWhite = rows.find((spin: any) => {
      return isWhiteResult(spin);
    });

    if (!latestWhite) return;

    const rawWhiteTime =
      latestWhite?.createdAt ??
      latestWhite?.created_at ??
      latestWhite?.timestamp ??
      latestWhite?.date ??
      latestWhite?.time ??
      "";

    const whiteKey = String(
      latestWhite?.id ??
        latestWhite?._id ??
        latestWhite?.roundId ??
        latestWhite?.round_id ??
        rawWhiteTime,
    );

    if (!whiteKey) return;

    if (!whiteConfettiReady) {
      setLastCelebratedWhiteKey(whiteKey);
      setWhiteConfettiReady(true);
      return;
    }

    if (whiteKey === lastCelebratedWhiteKey) return;

    setLastCelebratedWhiteKey(whiteKey);
    setWhiteConfettiBurst((current) => current + 1);
  }, [spins, lastCelebratedWhiteKey, whiteConfettiReady]);

  const cockpitTargetAudit = useMemo(() => {
    const normalizeAuditText = (value: unknown): string =>
      String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase();

    if (!cockpitNextTarget) {
      return {
        label: "SEM ALVO",
        summary: "Auditoria do alvo: sem alvo ativo para validar.",
        house: -1,
        status: "idle",
      };
    }

    if (cockpitTargetDistance > 0) {
      return {
        label: "AGUARDANDO",
        summary: `Auditoria do alvo: aguardando o alvo ${cockpitNextTarget.targetTime}, faltam ${cockpitTargetDistance} min.`,
        house: -1,
        status: "waiting",
      };
    }

    if (activeGreenSignal?.active) {
      const currentHouse = toNumber(activeGreenSignal?.currentHouse, 0);

      if (currentHouse <= 0) {
        return {
          label: "LIBERADO AGORA",
          summary:
            "Auditoria do alvo: alvo chegou no minuto. Aguardando confirmação da casa 0.",
          house: 0,
          status: "validating",
        };
      }

      if (currentHouse > GREEN_VALIDATION_HOUSES) {
        return {
          label: "RED",
          summary: "Auditoria do alvo: passou da casa 3, casa 4 já é RED.",
          house: currentHouse,
          status: "red",
        };
      }

      return {
        label: `VALIDANDO G${currentHouse}`,
        summary: `Auditoria do alvo: validando G${currentHouse} de G${GREEN_VALIDATION_HOUSES}.`,
        house: currentHouse,
        status: "validating",
      };
    }

    if (cockpitTargetDistance <= 0) {
      return {
        label: "LIBERADO AGORA",
        summary:
          "Auditoria do alvo: minuto do alvo ativo. Aguardando a pedra da casa 0 antes de marcar GREEN ou RED.",
        house: 0,
        status: "validating",
      };
    }

    const latestAuditRow = Array.isArray(greenAuditRows)
      ? (greenAuditRows[0] as any)
      : null;

    const auditText = normalizeAuditText(JSON.stringify(latestAuditRow ?? {}));

    const confirmedHouseMatch = auditText.match(
      /CONFIRMOU\s+(?:NA\s+)?CASA\s+(\d+)/,
    );

    const gHouseMatch = auditText.match(/\bG([0-9])\b/);

    const confirmedHouse = confirmedHouseMatch
      ? toNumber(confirmedHouseMatch[1], -1)
      : gHouseMatch
        ? toNumber(gHouseMatch[1], -1)
        : -1;

    const hasRedText =
      auditText.includes("RED") ||
      auditText.includes("NAO CONFIRMOU") ||
      auditText.includes("NAO CONFIRMADO") ||
      auditText.includes("SEM CONFIRMAR") ||
      auditText.includes("FALHOU") ||
      auditText.includes("LOSS");

    if (confirmedHouse >= 0) {
      if (confirmedHouse === 0) {
        return {
          label: "GREEN seco",
          summary: "Auditoria do alvo: GREEN seco na casa 0.",
          house: 0,
          status: "green",
        };
      }

      if (confirmedHouse <= GREEN_VALIDATION_HOUSES) {
        return {
          label: `GREEN G${confirmedHouse}`,
          summary: `Auditoria do alvo: GREEN G${confirmedHouse} dentro da janela +${GREEN_VALIDATION_HOUSES}.`,
          house: confirmedHouse,
          status: "green",
        };
      }

      return {
        label: "RED",
        summary: "Auditoria do alvo: casa 3 ou acima já é RED pela regra +2.",
        house: confirmedHouse,
        status: "red",
      };
    }

    if (hasRedText) {
      return {
        label: "RED",
        summary: "Auditoria do alvo: RED, não confirmou branco até G2.",
        house: GREEN_VALIDATION_HOUSES + 1,
        status: "red",
      };
    }

    return {
      label: "LIBERADO AGORA",
      summary:
        "Auditoria do alvo: alvo no minuto atual, aguardando resultado da casa 0.",
      house: 0,
      status: "validating",
    };
  }, [
    activeGreenSignal,
    cockpitNextTarget,
    cockpitTargetDistance,
    greenAuditRows,
  ]);

  const cockpitTargetVerdict = useMemo(() => {
    const finalScore = toNumber(
      deepAdjustedWhiteDecision.finalScore,
      cockpitTargetScore,
    );

    const hasPuller3h = confidencePullers3h.length > 0;

    const defensiveModeBlocks =
      cockpitRedPressureGuard.active &&
      finalScore < 85 &&
      cockpitTargetAudit.status !== "green" &&
      cockpitTargetAudit.status !== "red";

    if (defensiveModeBlocks) {
      return {
        label: "MODO DEFENSIVO",
        badge: "QUALIDADE BAIXA",
        detail:
          cockpitRedPressureGuard.detail +
          " Aguardar alvo mais limpo antes de validar.",
        tone: "red",
        score: finalScore,
      };
    }

    if (!cockpitNextTarget) {
      return {
        label: "SEM ALVO",
        badge: "RADAR LIGADO",
        detail:
          "Nenhum alvo principal ativo no momento. O painel segue monitorando a próxima formação.",
        tone: "neutral",
        score: finalScore,
      };
    }

    if (cockpitTargetAudit.status === "green") {
      return {
        label: "CONFIRMADO",
        badge: cockpitTargetAudit.label,
        detail:
          "O alvo confirmou dentro da janela operacional. O contexto não zera: observar pós-branco vivo com confirmação.",
        tone: "green",
        score: finalScore,
      };
    }

    if (cockpitTargetAudit.status === "red") {
      return {
        label: "ENCERRADO",
        badge: "RED",
        detail:
          "O alvo passou da janela +2 sem confirmar branco. Casa 3 já fica fora da validação.",
        tone: "red",
        score: finalScore,
      };
    }

    if (
      cockpitTargetAudit.status === "validating" ||
      cockpitTargetDistance <= 0
    ) {
      if (finalScore >= 85 && hasPuller3h) {
        return {
          label: "VALIDAR AGORA",
          badge: "CONFLUÊNCIA ALTA",
          detail:
            "Alvo no momento crítico com score alto, auditoria ativa e puxador real das últimas 3h.",
          tone: "green",
          score: finalScore,
        };
      }

      if (finalScore >= 75) {
        return {
          label: "ACOMPANHAR FORTE",
          badge: "JANELA ATIVA",
          detail:
            "Alvo em validação com força boa. Acompanhar casa 0, G1 e G2.",
          tone: "yellow",
          score: finalScore,
        };
      }

      return {
        label: "VALIDAR COM CAUTELA",
        badge: "JANELA ATIVA",
        detail:
          "Alvo chegou, mas ainda precisa de confirmação maior do ao vivo, puxador e auditoria.",
        tone: "yellow",
        score: finalScore,
      };
    }

    if (cockpitTargetDistance <= 3) {
      return {
        label: "APROXIMANDO",
        badge: "JANELA PRÓXIMA",
        detail:
          "Alvo perto do minuto. Preparar leitura e validar confluência final com puxador, score premium e proteção até G2.",
        tone: finalScore >= 75 ? "yellow" : "neutral",
        score: finalScore,
      };
    }

    return {
      label: "NO RADAR",
      badge: "ALVO FUTURO",
      detail:
        "Alvo identificado, mas ainda distante. Aguardar aproximação antes de validar.",
      tone: "blue",
      score: finalScore,
    };
  }, [
    cockpitNextTarget,
    cockpitRedPressureGuard,
    cockpitTargetAudit,
    cockpitTargetDistance,
    cockpitTargetScore,
    confidencePullers3h,
    deepAdjustedWhiteDecision,
  ]);

  const greenAuditPanelRows = greenAuditPanelAllRows.slice(0, 8);

  const greenAuditTotal = greenAuditPanelAllRows.length;

  const greenAuditGreenCount = greenAuditPanelAllRows.filter(
    (row) => row.statusType === "green",
  ).length;

  const greenAuditG1Count = greenAuditPanelAllRows.filter(
    (row) => row.statusType === "g1",
  ).length;

  const greenAuditRedCount = greenAuditPanelAllRows.filter(
    (row) => row.statusType === "red",
  ).length;

  const greenAuditPendingCount = greenAuditPanelAllRows.filter(
    (row) => row.statusType === "pending",
  ).length;

  const greenAuditClosedTotal =
    greenAuditGreenCount + greenAuditG1Count + greenAuditRedCount;

  const greenAuditWinRate =
    greenAuditClosedTotal > 0
      ? Math.round(
          ((greenAuditGreenCount + greenAuditG1Count) / greenAuditClosedTotal) *
            100,
        )
      : 0;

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
          "O painel ainda não sincronizou a hora atual para validar o alvo.",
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
    let stage = "aguardando horário";
    let currentHouse = "pré-sinal";
    let result = "sem resultado ainda";

    if (whiteHit) {
      status = "GREEN BRANCO";
      stage = whiteHit.id === g0?.id ? "bateu no G0" : "bateu no G1";
      currentHouse = whiteHit.id === g0?.id ? "G0" : "G1";
      result = "branco confirmado às " + fmtTime(whiteHit.createdAt);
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
      stage = "horário passou";
      currentHouse = "fechado";
      result = "não confirmou branco na janela";
    } else if (
      activeListItem.status === "próximo" ||
      activeListItem.status === "proximo"
    ) {
      status = "PRÓXIMO";
      stage = "pré-sinal";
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
      "Cérebro " + brainStatusLabel,
      "Modo " + brainMode,
      "Mercado " + brainMarketMode,
      "Puxadores " + pullerLabel,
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

    const strongestPuller =
      relevantPullers.length > 0 ? relevantPullers[0] : null;

    const pullerLabel = strongestPuller
      ? String(strongestPuller.number) +
        " (" +
        String(strongestPuller.count) +
        "x / 3h)"
      : "sem puxador relevante";

    const basePullersText =
      relevantPullers.length > 0
        ? relevantPullers
            .slice(0, 4)
            .map(
              (item) => String(item.number) + " (" + String(item.count) + "x)",
            )
            .join(", ")
        : "sem puxador 2x nas ultimas 3h";

    if (whiteItems.length === 0) {
      return {
        active: false,
        status: "AGUARDANDO BRANCO",
        readingStatus: "AGUARDANDO BRANCO",
        resultStatus: "SEM CICLO",
        title: "Sem branco recente",
        house: "—",
        score: 0,
        operationalScore: 0,
        historicalScore: 0,
        confidence: 0,
        lastWhiteTime: "—",
        puller: "sem puxador",
        decision: "aguardando novo branco para ativar o DNA pós-branco",
        reasons: [
          "Nenhum branco recente encontrado no Histórico ao vivo.",
          "O DNA do Branco Duplo so ativa após um branco real.",
        ],
      };
    }

    const lastWhiteItem = whiteItems[whiteItems.length - 1];
    const previousWhiteItem =
      whiteItems.length >= 2 ? whiteItems[whiteItems.length - 2] : null;

    const lastWhite = lastWhiteItem.spin;
    const lastWhitePosition = lastWhiteItem.index;
    const lastWhiteTime = fmtTime(lastWhite.createdAt);

    const previousWhiteDistance = previousWhiteItem
      ? lastWhiteItem.index - previousWhiteItem.index
      : null;

    const spinsAfterWhite = sortedBrainSpins.slice(lastWhitePosition + 1);
    const housesAfterWhite = spinsAfterWhite.length;

    const previousSpin =
      lastWhitePosition > 0 ? sortedBrainSpins[lastWhitePosition - 1] : null;

    const previousNumber = Number(previousSpin?.number);

    const hasPreviousPuller =
      Number.isFinite(previousNumber) &&
      previousNumber !== 0 &&
      ((pullerCounts[previousNumber] ?? 0) >= 2 ||
        relevantPullers.some((item) => item.number === previousNumber));

    const finalPullerLabel = hasPreviousPuller
      ? String(previousNumber) + " antes do branco"
      : pullerLabel;

    const liveMarketStrong =
      panelScore >= 70 ||
      brainScore >= 70 ||
      brainConfidence >= 70 ||
      brainMode === "agressivo-controlado" ||
      brainShouldRelaxRules;

    const listSupport =
      Boolean(activeListItem) &&
      (activeListItem?.status === "ativo agora" ||
        activeListItem?.status === "próximo" ||
        activeListItem?.status === "proximo" ||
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

    const hasRelevantPuller = hasPreviousPuller || relevantPullers.length > 0;

    const historicalScore = clampStrength(
      20 +
        (hasRelevantPuller ? 24 : 0) +
        (liveMarketStrong ? 22 : 0) +
        (listSupport ? 16 : 0) +
        (calculatorSupport ? 14 : 0) +
        (quadrantSupport ? 10 : 0) +
        (absenceSupport ? 8 : 0),
    );

    const confidence = clampStrength(
      brainConfidence * 0.45 +
        brainScore * 0.25 +
        panelScore * 0.2 +
        (hasRelevantPuller ? 10 : 0),
    );

    const baseReasons = [
      "Último branco: " + lastWhiteTime,
      "Puxador: " + finalPullerLabel,
      "Puxadores pré-branco 3h: " + basePullersText,
      "Cérebro: " + brainStatusLabel + " | " + String(brainScore) + "/100",
      "Confiança: " + String(confidence) + "/100",
      "Mercado: " + brainMarketMode,
    ];

    if (
      previousWhiteDistance !== null &&
      previousWhiteDistance >= 1 &&
      previousWhiteDistance <= 4 &&
      housesAfterWhite === 0
    ) {
      const isImmediateDouble = previousWhiteDistance === 1;

      const greenStatus = isImmediateDouble
        ? "GREEN BRANCO DUPLO"
        : "GREEN RETORNO ATÉ 4 CASAS";

      const greenHouse = isImmediateDouble
        ? "1/4"
        : String(previousWhiteDistance) + "/4";

      return {
        active: true,
        status: greenStatus,
        readingStatus: "GREEN CONFIRMADO",
        resultStatus: greenStatus,
        title: isImmediateDouble
          ? "Branco duplo imediato confirmado"
          : "Retorno do branco confirmado até 4 casas",
        house: greenHouse,
        score: 100,
        operationalScore: 100,
        historicalScore,
        confidence: 100,
        lastWhiteTime,
        puller: finalPullerLabel,
        decision: isImmediateDouble
          ? "O branco confirmou duplo imediato. Nova janela aberta a partir deste branco."
          : "O branco retornou dentro da janela de até 4 casas. Nova janela aberta a partir deste branco.",
        reasons: [
          ...baseReasons,
          "Resultado operacional: " + greenStatus,
          "Confirmou na casa: " + greenHouse,
          "Nova janela pós-branco aberta a partir do branco das " +
            lastWhiteTime +
            ".",
        ],
      };
    }

    if (housesAfterWhite > 4) {
      return {
        active: false,
        status: "RED PÓS-BRANCO",
        readingStatus: "CICLO ENCERRADO",
        resultStatus: "RED PÓS-BRANCO",
        title: "Janela 4/4 encerrada sem novo branco",
        house: "4/4+",
        score: 0,
        operationalScore: 0,
        historicalScore,
        confidence,
        lastWhiteTime,
        puller: finalPullerLabel,
        decision:
          "Ciclo encerrado. Passou de 4 casas sem novo branco. Não perseguir mais este branco.",
        reasons: [
          ...baseReasons,
          "Casa pós-branco: 4/4+",
          "Resultado operacional: RED PÓS-BRANCO",
          "Score operacional atual: 0/100",
          "Score histórico antes do fechamento: " +
            String(historicalScore) +
            "/100",
          "Aguardar novo branco ou novo sinal independente da Lista B35AL.",
        ],
      };
    }

    if (housesAfterWhite === 0) {
      return {
        active: true,
        status: "JANELA PÓS-BRANCO ABERTA",
        readingStatus: "JANELA PÓS-BRANCO ABERTA",
        resultStatus: "AGUARDANDO",
        title: "Branco acabou de sair",
        house: "0/4",
        score: 0,
        operationalScore: 0,
        historicalScore,
        confidence,
        lastWhiteTime,
        puller: finalPullerLabel,
        decision:
          "Novo branco abriu uma janela pÓs-branco. Aguardar casas 1 a 4 para validar branco duplo ou retorno.",
        reasons: [
          ...baseReasons,
          "Casa pós-branco: 0/4",
          "Resultado operacional: aguardando formar casas.",
          "Score Histórico da confluência: " + String(historicalScore) + "/100",
        ],
      };
    }

    const remainingHouses = Math.max(0, 4 - housesAfterWhite);

    let operationalScore = historicalScore;

    if (housesAfterWhite === 1) {
      operationalScore += 8;
    } else if (housesAfterWhite === 2) {
      operationalScore += 5;
    } else if (housesAfterWhite === 3) {
      operationalScore += 2;
    } else if (housesAfterWhite === 4) {
      operationalScore -= 8;
    }

    operationalScore = clampStrength(operationalScore);

    const hasStrongConfluence =
      operationalScore >= 75 &&
      confidence >= 70 &&
      (hasRelevantPuller ||
        listSupport ||
        calculatorSupport ||
        brainScore >= 70);

    const hasMediumConfluence =
      operationalScore >= 58 && confidence >= 55 && hasRelevantPuller;

    const status = hasStrongConfluence
      ? "SINAL ATIVO - CONFLUÊNCIA FORTE"
      : hasMediumConfluence
        ? "OBSERVA FORTE"
        : "AGUARDANDO BRANCO ATÉ 4/4";

    const title = hasStrongConfluence
      ? "DNA forte, mas ainda aguardando branco"
      : hasMediumConfluence
        ? "Confluencia parcial na janela"
        : "Janela pós-branco ativa";

    return {
      active: true,
      status,
      readingStatus: hasStrongConfluence
        ? "CONFLUÊNCIA FORTE"
        : hasMediumConfluence
          ? "OBSERVA FORTE"
          : "JANELA ATIVA",
      resultStatus: "AGUARDANDO BRANCO ATÉ 4/4",
      title,
      house: String(housesAfterWhite) + "/4",
      score: operationalScore,
      operationalScore,
      historicalScore,
      confidence,
      lastWhiteTime,
      puller: finalPullerLabel,
      decision:
        "Janela pós-branco ativa. Restam " +
        String(remainingHouses) +
        " casas para confirmar branco duplo ou retorno. Se passar de 4 casas, vira RED PÓS-BRANCO.",
      reasons: [
        ...baseReasons,
        "Casa pós-branco: " + String(housesAfterWhite) + "/4",
        "Restam " + String(remainingHouses) + " casas para fechar a janela.",
        "Score operacional atual: " + String(operationalScore) + "/100",
        "Score Histórico da confluência: " + String(historicalScore) + "/100",
        "Resultado operacional: aguardando branco até 4/4.",
      ],
    };
  })();

  const postWhiteHouseReading = (() => {
    const recentSpins = sortedBrainSpins.slice(0, 20);

    const whiteIndexes = recentSpins
      .map((spin, index) => ({
        spin,
        index,
      }))
      .filter((item) => isWhiteResult(item.spin));

    const formatSpinTime = (spin: any) => {
      const rawTime =
        spin?.createdAt ??
        spin?.created_at ??
        spin?.receivedAt ??
        spin?.received_at ??
        spin?.time ??
        spin?.timestamp ??
        null;

      if (!rawTime) return "—";

      try {
        return timeFmt.format(new Date(rawTime));
      } catch {
        return "—";
      }
    };

    if (whiteIndexes.length === 0) {
      return {
        active: false,
        status: "SEM BRANCO RECENTE",
        badge: "SEM BASE",
        tone: "slate" as const,
        lastWhiteDistance: null,
        returnHouse: null,
        hasDoubleWhite: false,
        hasSecondHouseWhite: false,
        hasThirdHouseWhite: false,
        hasFourthHouseWhite: false,
        hasDentadoWhite: false,
        lastWhiteTime: "—",
        message:
          "O Oráculo ainda não encontrou branco recente suficiente para medir ausência pós-branco por casas.",
        oraclePositive: null,
        oracleBlocker:
          "Sem branco recente para medir retorno curto, dentado ou ausência pós-branco.",
      };
    }

    const lastWhite = whiteIndexes[0];
    const previousWhite = whiteIndexes[1] ?? null;

    const lastWhiteDistance = lastWhite.index;
    const lastWhiteTime = formatSpinTime(lastWhite.spin);

    const returnHouse =
      previousWhite && previousWhite.index - lastWhite.index >= 1
        ? previousWhite.index - lastWhite.index
        : null;

    const hasDoubleWhite = returnHouse === 1;
    const hasSecondHouseWhite = returnHouse === 2;
    const hasThirdHouseWhite = returnHouse === 3;
    const hasFourthHouseWhite = returnHouse === 4;

    const firstFive = recentSpins.slice(0, 5);
    const hasDentadoWhite =
      firstFive.length >= 5 &&
      isWhiteResult(firstFive[0]) &&
      !isWhiteResult(firstFive[1]) &&
      isWhiteResult(firstFive[2]) &&
      !isWhiteResult(firstFive[3]) &&
      isWhiteResult(firstFive[4]);

    const isReturnUntil4 =
      hasDoubleWhite ||
      hasSecondHouseWhite ||
      hasThirdHouseWhite ||
      hasFourthHouseWhite;

    if (hasDentadoWhite) {
      return {
        active: true,
        status: "BRANCO DENTADO",
        badge: "DENTADO",
        tone: "purple" as const,
        lastWhiteDistance,
        returnHouse,
        hasDoubleWhite,
        hasSecondHouseWhite,
        hasThirdHouseWhite,
        hasFourthHouseWhite,
        hasDentadoWhite,
        lastWhiteTime,
        message:
          "Padrão branco → cor → branco → cor → branco detectado. O mercado está alternando branco com cor e o Oráculo trata isso como ciclo vivo, não como quebra suja.",
        oraclePositive:
          "Branco dentado detectado: branco alternando com cor, indicando ciclo pós-branco vivo.",
        oracleBlocker: null,
      };
    }

    if (hasDoubleWhite) {
      return {
        active: true,
        status: "BRANCO DUPLO",
        badge: "CASA 1",
        tone: "green" as const,
        lastWhiteDistance,
        returnHouse,
        hasDoubleWhite,
        hasSecondHouseWhite,
        hasThirdHouseWhite,
        hasFourthHouseWhite,
        hasDentadoWhite,
        lastWhiteTime,
        message:
          "Branco repetiu na casa 1 após o branco anterior. O Oráculo identifica retorno imediato e ciclo pós-branco ativo.",
        oraclePositive:
          "Branco duplo ativo: retorno imediato na casa 1 após o branco anterior.",
        oracleBlocker: null,
      };
    }

    if (hasSecondHouseWhite) {
      return {
        active: true,
        status: "RETORNO NA 2ª CASA",
        badge: "CASA 2",
        tone: "green" as const,
        lastWhiteDistance,
        returnHouse,
        hasDoubleWhite,
        hasSecondHouseWhite,
        hasThirdHouseWhite,
        hasFourthHouseWhite,
        hasDentadoWhite,
        lastWhiteTime,
        message:
          "O branco confirmou na segunda casa após o branco anterior. Mercado com repetição curta dentro da zona pós-branco.",
        oraclePositive:
          "Retorno pós-branco na 2ª casa: repetição curta detectada pelo Oráculo.",
        oracleBlocker: null,
      };
    }

    if (hasThirdHouseWhite) {
      return {
        active: true,
        status: "RETORNO NA 3ª CASA",
        badge: "CASA 3",
        tone: "yellow" as const,
        lastWhiteDistance,
        returnHouse,
        hasDoubleWhite,
        hasSecondHouseWhite,
        hasThirdHouseWhite,
        hasFourthHouseWhite,
        hasDentadoWhite,
        lastWhiteTime,
        message:
          "O branco confirmou na terceira casa após o branco anterior. Ainda é retorno pós-branco válido, com proteção operacional.",
        oraclePositive:
          "Retorno pós-branco na 3ª casa: repetição moderada dentro da zona de leitura.",
        oracleBlocker: null,
      };
    }

    if (hasFourthHouseWhite) {
      return {
        active: true,
        status: "RETORNO NA 4ª CASA",
        badge: "CASA 4",
        tone: "yellow" as const,
        lastWhiteDistance,
        returnHouse,
        hasDoubleWhite,
        hasSecondHouseWhite,
        hasThirdHouseWhite,
        hasFourthHouseWhite,
        hasDentadoWhite,
        lastWhiteTime,
        message:
          "O branco confirmou na quarta casa após o branco anterior. Retorno limite detectado; manter leitura com proteção até G2.",
        oraclePositive:
          "Retorno pós-branco na 4ª casa: retorno limite ainda válido para leitura protegida.",
        oracleBlocker: null,
      };
    }

    if (lastWhiteDistance <= 4 && !isReturnUntil4) {
      return {
        active: true,
        status: "JANELA PÓS-BRANCO ABERTA",
        badge: `${lastWhiteDistance} casa${lastWhiteDistance === 1 ? "" : "s"}`,
        tone: "blue" as const,
        lastWhiteDistance,
        returnHouse,
        hasDoubleWhite,
        hasSecondHouseWhite,
        hasThirdHouseWhite,
        hasFourthHouseWhite,
        hasDentadoWhite,
        lastWhiteTime,
        message:
          "O último branco ainda está dentro da janela de 4 casas. O Oráculo monitora possível branco duplo, retorno curto ou dentado.",
        oraclePositive:
          "Janela pós-branco aberta: ainda dentro das 4 casas de retorno possível.",
        oracleBlocker: null,
      };
    }

    return {
      active: true,
      status: "AUSÊNCIA PÓS-BRANCO",
      badge: `${lastWhiteDistance} casas`,
      tone: "red" as const,
      lastWhiteDistance,
      returnHouse,
      hasDoubleWhite,
      hasSecondHouseWhite,
      hasThirdHouseWhite,
      hasFourthHouseWhite,
      hasDentadoWhite,
      lastWhiteTime,
      message:
        "O Oráculo mede ausência pós-branco: já se passaram " +
        String(lastWhiteDistance) +
        " casas sem novo branco. Essa ausência ajuda a separar mercado frio de mercado aquecendo para novo ciclo.",
      oraclePositive: null,
      oracleBlocker:
        "Ausência pós-branco: " +
        String(lastWhiteDistance) +
        " casas sem novo branco desde o último branco.",
    };
  })();

  const doubleWhiteOperationalScore = toNumber(
    doubleWhiteDNA.operationalScore ?? doubleWhiteDNA.score,
    0,
  );

  const doubleWhiteHistoricalScore = toNumber(
    doubleWhiteDNA.historicalScore ?? doubleWhiteDNA.score,
    0,
  );

  /**
   * BASE DE MELHORES HORARIOS OPERACIONAIS
   *
   * Essa leitura não olha somente quantidade de branco.
   * Ela cruza:
   * - amostra da hora
   * - frequencia de branco
   * - branco duplo
   * - retorno ate 4 casas
   * - puxadores antes do branco
   * - melhores minutos dentro da hora
   * - forca atual do painel
   */
  const bestHourBuckets = Array.from({ length: 24 }).map((_, hour) => ({
    hour,
    total: 0,
    whites: 0,
    postWhiteReturns: 0,
    doubleWhites: 0,
    pullerCounts: {} as Record<number, number>,
    minuteBuckets: Array.from({ length: 60 }).map((_, minute) => ({
      minute,
      total: 0,
      whites: 0,
      postWhiteReturns: 0,
      doubleWhites: 0,
      pullerCounts: {} as Record<number, number>,
    })),
  }));

  let previousWhiteIndexForBestHour: number | null = null;

  sortedBrainSpins.forEach((spin, index) => {
    const hour = getHourFromIso(spin.createdAt);
    const minute = getMinuteFromIso(spin.createdAt);

    if (hour === null || hour === undefined || hour < 0 || hour > 23) {
      return;
    }

    const bucket = bestHourBuckets[hour];

    if (!bucket) {
      return;
    }

    const minuteBucket =
      minute !== null && minute !== undefined && minute >= 0 && minute <= 59
        ? bucket.minuteBuckets[minute]
        : null;

    bucket.total += 1;

    if (minuteBucket) {
      minuteBucket.total += 1;
    }

    if (!isWhiteResult(spin)) {
      return;
    }

    bucket.whites += 1;

    if (minuteBucket) {
      minuteBucket.whites += 1;
    }

    const previousSpin = index > 0 ? sortedBrainSpins[index - 1] : null;
    const previousNumber = Number(previousSpin?.number);

    if (
      previousSpin &&
      !isWhiteResult(previousSpin) &&
      Number.isFinite(previousNumber) &&
      previousNumber > 0
    ) {
      bucket.pullerCounts[previousNumber] =
        (bucket.pullerCounts[previousNumber] ?? 0) + 1;

      if (minuteBucket) {
        minuteBucket.pullerCounts[previousNumber] =
          (minuteBucket.pullerCounts[previousNumber] ?? 0) + 1;
      }
    }

    if (previousWhiteIndexForBestHour !== null) {
      const whiteDistance = index - previousWhiteIndexForBestHour;

      if (whiteDistance === 1) {
        bucket.doubleWhites += 1;

        if (minuteBucket) {
          minuteBucket.doubleWhites += 1;
        }
      }

      if (whiteDistance >= 1 && whiteDistance <= 4) {
        bucket.postWhiteReturns += 1;

        if (minuteBucket) {
          minuteBucket.postWhiteReturns += 1;
        }
      }
    }

    previousWhiteIndexForBestHour = index;
  });

  const bestOperationalHours = bestHourBuckets
    .map((bucket) => {
      const whitePercent =
        bucket.total > 0 ? (bucket.whites / bucket.total) * 100 : 0;

      const pullers = Object.entries(bucket.pullerCounts)
        .map(([number, count]) => ({
          number: Number(number),
          count,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 4);

      const topPullerCount = pullers[0]?.count ?? 0;

      const sampleScore =
        bucket.total >= 300
          ? 20
          : bucket.total >= 180
            ? 16
            : bucket.total >= 90
              ? 10
              : bucket.total >= 40
                ? 5
                : 0;

      const frequencyBase =
        overallWhitePercent > 0 ? overallWhitePercent : 6.66;

      const frequencyScore = clampStrength((whitePercent / frequencyBase) * 28);

      const postWhiteScore =
        bucket.whites > 0
          ? clampStrength((bucket.postWhiteReturns / bucket.whites) * 24)
          : 0;

      const doubleWhiteScore =
        bucket.whites > 0
          ? clampStrength((bucket.doubleWhites / bucket.whites) * 14)
          : 0;

      const pullerScore = clampStrength(Math.min(18, topPullerCount * 4));

      const currentHourBoost =
        currentHour === bucket.hour
          ? clampStrength(panelScore * 0.12 + brainScore * 0.08)
          : 0;

      const finalScore = clampStrength(
        8 +
          sampleScore +
          frequencyScore +
          postWhiteScore +
          doubleWhiteScore +
          pullerScore +
          currentHourBoost,
      );

      const bestMinutes = bucket.minuteBuckets
        .map((minuteBucket) => {
          const minuteWhitePercent =
            minuteBucket.total > 0
              ? (minuteBucket.whites / minuteBucket.total) * 100
              : 0;

          const minutePullers = Object.entries(minuteBucket.pullerCounts)
            .map(([number, count]) => ({
              number: Number(number),
              count,
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 3);

          const topMinutePullerCount = minutePullers[0]?.count ?? 0;

          const minuteSampleScore =
            minuteBucket.total >= 12
              ? 18
              : minuteBucket.total >= 8
                ? 14
                : minuteBucket.total >= 4
                  ? 8
                  : 0;

          const minuteFrequencyScore =
            minuteWhitePercent > 0
              ? clampStrength((minuteWhitePercent / frequencyBase) * 28)
              : 0;

          const minuteReturnScore = clampStrength(
            minuteBucket.postWhiteReturns * 8,
          );

          const minuteDoubleScore = clampStrength(
            minuteBucket.doubleWhites * 7,
          );

          const minutePullerScore = clampStrength(
            Math.min(14, topMinutePullerCount * 5),
          );

          const minuteScore = clampStrength(
            minuteSampleScore +
              minuteFrequencyScore +
              minuteReturnScore +
              minuteDoubleScore +
              minutePullerScore,
          );

          const minuteStatus =
            minuteBucket.total < 4
              ? "baixo"
              : minuteScore >= 75
                ? "forte"
                : minuteScore >= 55
                  ? "bom"
                  : "atencao";

          return {
            minute: minuteBucket.minute,
            total: minuteBucket.total,
            whites: minuteBucket.whites,
            whitePercent: minuteWhitePercent,
            postWhiteReturns: minuteBucket.postWhiteReturns,
            doubleWhites: minuteBucket.doubleWhites,
            pullers: minutePullers,
            score: minuteScore,
            status: minuteStatus,
          };
        })
        .filter((item) => item.total >= 4 && item.whites > 0)
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          if (b.whites !== a.whites) return b.whites - a.whites;
          return b.whitePercent - a.whitePercent;
        })
        .slice(0, 6);

      const status =
        bucket.total < 40
          ? "AMOSTRA BAIXA"
          : finalScore >= 80
            ? "FORTE"
            : finalScore >= 65
              ? "BOM"
              : finalScore >= 50
                ? "ATENCAO"
                : "EVITAR";

      const decision =
        status === "FORTE"
          ? "operavel com confirmacao"
          : status === "BOM"
            ? "boa janela, exigir confluencia"
            : status === "ATENCAO"
              ? "observar sem forçar entrada"
              : status === "AMOSTRA BAIXA"
                ? "pouca amostra"
                : "evitar operacao";

      const accent =
        status === "FORTE"
          ? "green"
          : status === "BOM"
            ? "blue"
            : status === "ATENCAO"
              ? "gold"
              : status === "AMOSTRA BAIXA"
                ? "default"
                : "red";

      return {
        hour: bucket.hour,
        label: String(bucket.hour).padStart(2, "0") + "h",
        total: bucket.total,
        whites: bucket.whites,
        whitePercent,
        postWhiteReturns: bucket.postWhiteReturns,
        doubleWhites: bucket.doubleWhites,
        pullers,
        bestMinutes,
        finalScore,
        status,
        decision,
        accent: accent as "default" | "gold" | "green" | "red" | "blue",
      };
    })
    .sort((a, b) => {
      if (a.status === "AMOSTRA BAIXA" && b.status !== "AMOSTRA BAIXA") {
        return 1;
      }

      if (b.status === "AMOSTRA BAIXA" && a.status !== "AMOSTRA BAIXA") {
        return -1;
      }

      return b.finalScore - a.finalScore;
    });

  const currentOperationalHour =
    currentHour === null || currentHour === undefined
      ? null
      : (bestOperationalHours.find((item) => item.hour === currentHour) ??
        null);

  const bestOperationalHour =
    bestOperationalHours.find((item) => item.total >= 40) ?? null;

  const strongOperationalHours = bestOperationalHours.filter(
    (item) => item.status === "FORTE" || item.status === "BOM",
  );

  const avoidOperationalHours = bestOperationalHours.filter(
    (item) => item.status === "EVITAR",
  );

  const hotMinuteCandidates = bestOperationalHours
    .flatMap((hourItem) =>
      (hourItem.bestMinutes ?? []).map((minuteItem) => {
        const targetAbsoluteMinute = hourItem.hour * 60 + minuteItem.minute;

        const currentAbsoluteMinute =
          currentHour === null ||
          currentHour === undefined ||
          currentMinute === null ||
          currentMinute === undefined
            ? 0
            : currentHour * 60 + currentMinute;

        const distance =
          currentHour === null ||
          currentHour === undefined ||
          currentMinute === null ||
          currentMinute === undefined
            ? 9999
            : targetAbsoluteMinute >= currentAbsoluteMinute
              ? targetAbsoluteMinute - currentAbsoluteMinute
              : 24 * 60 - currentAbsoluteMinute + targetAbsoluteMinute;

        const status =
          distance <= 1
            ? "ATIVO AGORA"
            : distance <= 5
              ? "PRÓXIMO"
              : distance <= 15
                ? "JANELA BOA"
                : "AGUARDANDO";

        const accent =
          status === "ATIVO AGORA"
            ? "green"
            : status === "PRÓXIMO"
              ? "gold"
              : status === "JANELA BOA"
                ? "blue"
                : "default";

        return {
          hour: hourItem.hour,
          minute: minuteItem.minute,
          label:
            String(hourItem.hour).padStart(2, "0") +
            ":" +
            String(minuteItem.minute).padStart(2, "0"),
          distance,
          status,
          accent: accent as "default" | "gold" | "green" | "red" | "blue",
          score: minuteItem.score,
          whites: minuteItem.whites,
          total: minuteItem.total,
          whitePercent: minuteItem.whitePercent,
          hourStatus: hourItem.status,
          hourScore: hourItem.finalScore,
          pullers: minuteItem.pullers,
        };
      }),
    )
    .filter(
      (item) =>
        item.score >= 55 &&
        item.hourStatus !== "EVITAR" &&
        item.hourStatus !== "AMOSTRA BAIXA",
    );

  const nextHotMinute =
    [...hotMinuteCandidates].sort((a, b) => {
      if (a.distance !== b.distance) return a.distance - b.distance;
      return b.score - a.score;
    })[0] ?? null;

  const bestHotMinute =
    [...hotMinuteCandidates].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.whites !== a.whites) return b.whites - a.whites;
      return b.whitePercent - a.whitePercent;
    })[0] ?? null;

  const adaptiveLearning = applyBrainLearning(
    loadBrainWeights(),
    greenAuditPanelAllRows.slice(0, 20).flatMap((row) => {
      const success = row.statusType === "green" || row.statusType === "g1";
      const failed = row.statusType === "red";

      if (!success && !failed) return [];

      return [
        { key: "hour" as const, success, impact: 0.01 },
        { key: "minute" as const, success, impact: 0.01 },
        { key: "absence" as const, success, impact: 0.012 },
        { key: "pressure" as const, success, impact: 0.012 },
        { key: "historical" as const, success, impact: 0.01 },
        { key: "doubleWhite" as const, success, impact: 0.006 },
        { key: "postWhite" as const, success, impact: 0.006 },
        { key: "pullers" as const, success, impact: 0.008 },
        { key: "marketDNA" as const, success, impact: 0.008 },
      ];
    }),
  );

  const adaptiveBrain = runBrainEngine({
    weights: adaptiveLearning.weights,
    hourScore: currentOperationalHour?.finalScore ?? currentHourWhitePercent,
    minuteScore: currentMinuteWhitePercent,
    quadrantScore:
      currentQuadrant === "Q4"
        ? 82
        : currentQuadrant === "Q3"
          ? 76
          : currentQuadrant === "Q2"
            ? 68
            : 55,
    absenceScore,
    pressureScore: cockpitPanelScore,
    marketDNAScore: panelScore,
    doubleWhiteScore: doubleWhiteOperationalScore,
    postWhiteScore: doubleWhiteHistoricalScore,
    pullerScore:
      relevantPullers.length > 0
        ? Math.min(100, 55 + relevantPullers.length * 12)
        : 30,
    historicalScore: white3Strength,
  });
  useEffect(() => {
    saveBrainWeights(adaptiveLearning.weights);
  }, [adaptiveLearning.weights]);
  const analysisReasons = [
    currentAbsence > averageGap
      ? "Ausencia acima da media: " +
        String(currentAbsence) +
        " giros contra média " +
        averageGap.toFixed(1)
      : "Ausencia ainda controlada: " +
        String(currentAbsence) +
        " giros contra média " +
        averageGap.toFixed(1),
    relevantPullers.length > 0
      ? "Puxadores pré-branco 3h: " +
        relevantPullers
          .slice(0, 4)
          .map((item) => String(item.number) + " (" + String(item.count) + "x)")
          .join(", ")
      : "Nenhuma pedra antecedeu o branco 2x ou mais nas ultimas 3h",
    "Cérebro: " +
      brainStatusLabel +
      " | " +
      String(brainScore) +
      "/100 | confiança " +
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
      " | casa " +
      doubleWhiteDNA.house +
      " | operacional " +
      String(doubleWhiteOperationalScore) +
      "/100 | Histórico " +
      String(doubleWhiteHistoricalScore) +
      "/100",
    "Modo de mercado: " + brainMarketMode,
    "Hora atual " +
      String(currentHour ?? "—") +
      "h em leitura: " +
      hourTemperature,
    "Próxima hora " + String(nextHour ?? "—") + "h: " + nextHourProgression,
    "Minuto atual " +
      String(currentMinute ?? "—") +
      " em leitura: " +
      minuteTemperature,
    "Quadrante atual: " + currentQuadrant,
  ];
  const oracleFullContext = useMemo(() => {
    return {
      historical: {
        deepHistoryTotal: deepHistoryRows.length,
        deepWhiteTotal: deepAiBrain.totalWhites,
        deepWhitePercent: deepAiBrain.whitePercent,
        historicalScore: deepBrainInfluence.score,
        historicalModifier: deepBrainInfluence.modifier,
        postWhitePercent: toNumber(
          (deepAiBrain as any)?.postWhiteWithin4Percent,
          0,
        ),
      },

      live: {
        liveTotal: liveSpins.length,
        currentAbsence,
        averageGap,
        maxAbsence: toNumber(stats?.maxAbsence, 0),
        currentHour,
        currentMinute,
        currentQuadrant,
      },

      engines: {
        panelScore: cockpitPanelScore,
        adaptiveScore: adaptiveBrain.finalScore,
        adaptiveConfidence: adaptiveBrain.confidence,
        listScore: listDecisionScore,
        finalAdjustedScore: deepAdjustedWhiteDecision.finalScore,
        doubleWhiteScore: doubleWhiteOperationalScore,
        postWhiteScore: doubleWhiteHistoricalScore,
      },

      pullers: {
        relevant: relevantPullers,
        supporters: supporterPullers,
        confidence: confidencePullers3h,
      },

      target: {
        time: cockpitNextTarget?.targetTime ?? "—",
        distance: cockpitNextTarget?.distance ?? 999,
        rawScore: cockpitNextTarget?.score ?? 0,
        operationalScore: cockpitTargetScore,
        hasPuller: cockpitNextTarget?.hasPuller ?? false,
        forceLabel: cockpitNextTarget?.forceLabel ?? "—",
      },

      audit: {
        recent: cockpitAuditLastResults.slice(0, 10),
        status: cockpitTargetAudit.status,
        label: cockpitTargetAudit.label,
        house: cockpitTargetAudit.house,
      },

      postWhite: {
        status: postWhiteHouseReading.status,
        lastWhiteDistance: postWhiteHouseReading.lastWhiteDistance,
        cycleAlive:
          postWhiteHouseReading.hasDoubleWhite ||
          postWhiteHouseReading.hasSecondHouseWhite ||
          postWhiteHouseReading.hasThirdHouseWhite ||
          postWhiteHouseReading.hasFourthHouseWhite ||
          postWhiteHouseReading.hasDentadoWhite,
      },

      dna: {
        hourScore: white3Strength,
        minuteScore: currentMinuteWhitePercent,
        marketScore: brainScore,
        marketMode: brainMarketMode,
        brainMode,
      },
    };
  }, [
    deepHistoryRows,
    deepAiBrain,
    deepBrainInfluence,
    liveSpins,
    currentAbsence,
    averageGap,
    stats,
    currentHour,
    currentMinute,
    currentQuadrant,
    cockpitPanelScore,
    adaptiveBrain,
    listDecisionScore,
    deepAdjustedWhiteDecision,
    doubleWhiteOperationalScore,
    doubleWhiteHistoricalScore,
    relevantPullers,
    supporterPullers,
    confidencePullers3h,
    cockpitNextTarget,
    cockpitTargetScore,
    cockpitAuditLastResults,
    cockpitTargetAudit,
    postWhiteHouseReading,
    white3Strength,
    currentMinuteWhitePercent,
    brainScore,
    brainMarketMode,
    brainMode,
  ]);

  const oracleDeepAnalysis = useMemo(() => {
    const deepTotal = deepHistoryRows.length;
    const liveTotal = liveSpins.length;

    const deepWhiteTotal = deepHistoryRows.filter(isWhiteResult).length;
    const liveWhiteTotal = liveSpins.filter(isWhiteResult).length;

    const deepWhitePercent =
      deepTotal > 0 ? (deepWhiteTotal / deepTotal) * 100 : 0;

    const liveWhitePercent =
      liveTotal > 0 ? (liveWhiteTotal / liveTotal) * 100 : 0;

    let marketPhase = "NEUTRO";

    if (deepWhitePercent > 0 && liveWhitePercent >= deepWhitePercent * 1.35) {
      marketPhase = "ABUNDÂNCIA";
    } else if (
      deepWhitePercent > 0 &&
      liveWhitePercent <= deepWhitePercent * 0.7
    ) {
      marketPhase = "DEVENDO";
    } else if (averageGap > 0 && currentAbsence >= averageGap * 1.5) {
      marketPhase = "PRESSÃO";
    } else {
      marketPhase = "NORMAL";
    }
    let rotationPhase = "NEUTRA";

    if (
      currentAbsence <= averageGap * 0.45 &&
      liveWhitePercent > deepWhitePercent
    ) {
      rotationPhase = "PAGAMENTO";
    } else if (currentAbsence >= averageGap * 1.6) {
      rotationPhase = "ACUMULAÇÃO";
    } else if (
      currentAbsence <= averageGap * 0.25 &&
      liveWhitePercent >= deepWhitePercent * 1.4
    ) {
      rotationPhase = "SATURAÇÃO";
    } else {
      rotationPhase = "TRANSIÇÃO";
    }

    let summary = "";

    switch (marketPhase) {
      case "ABUNDÂNCIA":
        summary =
          "O branco está saindo acima da média histórica. Mercado favorável para continuidade.";
        break;

      case "DEVENDO":
        summary =
          "O branco está abaixo da média histórica. Mercado acumulando pressão.";
        break;

      case "PRESSÃO":
        summary =
          "A ausência já ultrapassou a média histórica. Mercado em pressão.";
        break;

      default:
        summary = "Mercado dentro do comportamento histórico esperado.";
    }

    const decisionExplanation =
      marketPhase === "ABUNDÂNCIA"
        ? "Classifiquei o mercado como abundante porque a taxa atual de branco está acima da média histórica. A leitura favorece continuidade, mas ainda precisa ser confirmada pelo fluxo atual."
        : marketPhase === "DEVENDO"
          ? "Classifiquei o mercado como devendo porque a frequência atual de branco está abaixo da média histórica. Existe pressão acumulada, mas isso não garante pagamento imediato."
          : marketPhase === "PRESSÃO"
            ? "Classifiquei o mercado em pressão porque a ausência atual ultrapassou a média histórica. O branco pode estar se aproximando, mas a decisão continua manual."
            : "O mercado está dentro do padrão histórico. Não existe excesso claro de pagamento nem dívida forte de branco.";

    const expectedBehavior =
      rotationPhase === "PAGAMENTO"
        ? "O mercado está pagando branco acima do ritmo normal. Historicamente, esse tipo de fase pode continuar por mais algumas casas antes de desacelerar."
        : rotationPhase === "SATURAÇÃO"
          ? "O mercado já pagou muito em pouco espaço. Historicamente, essa fase costuma perder força ou entrar em transição."
          : rotationPhase === "ACUMULAÇÃO"
            ? "O mercado está acumulando ausência. Historicamente, a pressão aumenta, mas o branco não tem obrigação de sair imediatamente."
            : "O mercado está em transição. O próximo comportamento depende da confirmação do fluxo, da hora e dos números próximos do branco.";

    const currentWindow = liveSpins.slice(0, 20);

    const currentWindowWhiteCount = currentWindow.filter(isWhiteResult).length;

    const currentWindowNumbers = currentWindow
      .map((spin: any) => Number(spin.number))
      .filter((number) => Number.isFinite(number));

    const currentWindowAverageNumber =
      currentWindowNumbers.length > 0
        ? currentWindowNumbers.reduce((total, number) => total + number, 0) /
          currentWindowNumbers.length
        : 0;

    const currentWindowLowCount = currentWindowNumbers.filter(
      (number) => number >= 1 && number <= 4,
    ).length;

    const currentWindowHighCount = currentWindowNumbers.filter(
      (number) => number >= 11 && number <= 14,
    ).length;

    const currentMarketSignature = buildMarketSignature({
      phase: marketPhase,
      rotation: rotationPhase,
      absence: currentAbsence,
      averageGap,
      hour: currentHour,
      minute: currentMinute,
      quadrant: currentQuadrant,
      whitePercent: liveWhitePercent,
      averageNumber: currentWindowAverageNumber,
      lowNumbers: currentWindowLowCount,
      highNumbers: currentWindowHighCount,
      pullers3h: relevantPullers.map((item) => item.number),
    });

    const historicalMatches: Array<{
      similarity: number;
      futureWhiteWithin6: boolean;
    }> = [];

    for (let index = 0; index <= deepHistoryRows.length - 26; index += 20) {
      const historicalWindow = deepHistoryRows.slice(index, index + 20);

      const historicalWhiteCount =
        historicalWindow.filter(isWhiteResult).length;

      const historicalNumbers = historicalWindow
        .map((spin: any) => Number(spin.number))
        .filter((number) => Number.isFinite(number));

      const historicalAverageNumber =
        historicalNumbers.length > 0
          ? historicalNumbers.reduce((total, number) => total + number, 0) /
            historicalNumbers.length
          : 0;

      const historicalLowCount = historicalNumbers.filter(
        (number) => number >= 1 && number <= 4,
      ).length;

      const historicalHighCount = historicalNumbers.filter(
        (number) => number >= 11 && number <= 14,
      ).length;

      const whiteDifference = Math.abs(
        historicalWhiteCount - currentWindowWhiteCount,
      );

      const averageDifference = Math.abs(
        historicalAverageNumber - currentWindowAverageNumber,
      );

      const lowDifference = Math.abs(
        historicalLowCount - currentWindowLowCount,
      );

      const highDifference = Math.abs(
        historicalHighCount - currentWindowHighCount,
      );

      /*
       * AUSÊNCIA HISTÓRICA
       *
       * Mede quantas casas existiam desde o branco mais próximo
       * no início de cada janela histórica.
       */
      const historicalWhiteIndex = historicalWindow.findIndex(isWhiteResult);

      const historicalAbsence =
        historicalWhiteIndex >= 0
          ? historicalWhiteIndex
          : historicalWindow.length;

      /*
       * PUXADORES HISTÓRICOS DAS 3H ANTERIORES
       */
      const historicalAnchorTime = new Date(
        historicalWindow[0]?.createdAt ?? "",
      ).getTime();

      const historicalThreeHourStart =
        historicalAnchorTime - LIVE_PULLERS_WINDOW_MS;

      const historicalThreeHourSpins = deepHistoryRows
        .filter((spin: any) => {
          const spinTime = new Date(spin.createdAt).getTime();

          return (
            Number.isFinite(spinTime) &&
            spinTime >= historicalThreeHourStart &&
            spinTime <= historicalAnchorTime
          );
        })
        .sort(
          (a: any, b: any) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );

      const historicalPullerCounts: Record<number, number> = {};

      historicalThreeHourSpins.forEach((spin: any, spinIndex: number) => {
        if (!isWhiteResult(spin) || spinIndex === 0) return;

        const previousSpin = historicalThreeHourSpins[spinIndex - 1];
        const previousNumber = Number(previousSpin?.number);

        if (Number.isFinite(previousNumber) && previousNumber !== 0) {
          historicalPullerCounts[previousNumber] =
            (historicalPullerCounts[previousNumber] ?? 0) + 1;
        }
      });

      const historicalPullers3h = Object.entries(historicalPullerCounts)
        .filter(([, count]) => count >= 2)
        .map(([number]) => Number(number));

      const historicalMarketSignature = {
        phase:
          historicalWhiteCount >= currentWindowWhiteCount + 2
            ? "ABUNDÂNCIA"
            : historicalWhiteCount <= currentWindowWhiteCount - 2
              ? "DEVENDO"
              : "NORMAL",

        absence: historicalAbsence,

        averageNumber: historicalAverageNumber,

        lowNumbers: historicalLowCount,

        highNumbers: historicalHighCount,

        pullers3h: historicalPullers3h,
      };

      const currentAbsenceLimited = Math.min(
        currentAbsence,
        currentWindow.length,
      );

      const absenceDifference = Math.abs(
        historicalAbsence - currentAbsenceLimited,
      );

      const signatureComparison = compareMarketSignatures(
        currentMarketSignature,
        historicalMarketSignature,
        {
          whiteDifference,
          averageDifference,
          lowDifference,
          highDifference,
          absenceDifference,
        },
      );

      const similarity = signatureComparison.similarity;

      if (similarity < 70) continue;

      const futureWindow = deepHistoryRows.slice(index + 20, index + 26);

      historicalMatches.push({
        similarity,
        futureWhiteWithin6: futureWindow.some(isWhiteResult),
      });
    }

    const historicalMemory = buildMarketMemory(historicalMatches, 30);

    const topHistoricalMatches = historicalMemory.topMatches;

    const historicalMatchCount = historicalMemory.matchCount;

    const historicalAverageSimilarity = historicalMemory.averageSimilarity;

    const historicalFutureWhitePercent = historicalMemory.futureWhitePercent;

    return {
      marketPhase,

      whiteDebt:
        liveWhitePercent > 0 &&
        deepWhitePercent > 0 &&
        liveWhitePercent < deepWhitePercent * 0.8,

      whiteAbundance:
        liveWhitePercent > 0 &&
        deepWhitePercent > 0 &&
        liveWhitePercent > deepWhitePercent * 1.2,

      historicalSimilarity: historicalAverageSimilarity,
      futureWhiteChance: historicalFutureWhitePercent,
      historicalMatchCount,

      hotHour: false,
      hotMinute: false,

      rotationDNA: rotationPhase,

      neighborStrength: 0,
      pressure: 0,
      confidence: 0,

      deepTotal,
      liveTotal,
      deepWhiteTotal,
      liveWhiteTotal,
      deepWhitePercent,
      liveWhitePercent,

      summary,
      decisionExplanation,
      expectedBehavior,
    };
  }, [deepHistoryRows, liveSpins, averageGap, currentAbsence]);

  const oracleB35 = useMemo(() => {
    const positives: string[] = [];
    const blockers: string[] = [];
    const validations: string[] = [];
    const fullContext = oracleFullContext;
    validations.push(`Fase da roleta: ${oracleDeepAnalysis.rotationDNA}.`);

    positives.push(oracleDeepAnalysis.summary);

    /*
     * MEMÓRIA OFICIAL DO ORÁCULO
     *
     * - 50.000 giros: comportamento histórico profundo
     * - 300 giros: comportamento atual do mercado
     */
    const oracleDeepHistory = deepHistoryRows.slice(0, DEEP_AI_HISTORY_LIMIT);

    const oracleLiveHistory = liveSpins.slice(0, LIVE_PANEL_DISPLAY_LIMIT);

    const oracleDeepWhiteCount = oracleDeepHistory.filter(isWhiteResult).length;

    const oracleLiveWhiteCount = oracleLiveHistory.filter(isWhiteResult).length;

    const oracleDeepWhitePercent =
      oracleDeepHistory.length > 0
        ? (oracleDeepWhiteCount / oracleDeepHistory.length) * 100
        : 0;

    const oracleLiveWhitePercent =
      oracleLiveHistory.length > 0
        ? (oracleLiveWhiteCount / oracleLiveHistory.length) * 100
        : 0;

    const oracleWhiteBehaviorComparison =
      oracleLiveWhitePercent >= oracleDeepWhitePercent * 1.3
        ? "ABUNDÂNCIA ACIMA DO HISTÓRICO"
        : oracleLiveWhitePercent <= oracleDeepWhitePercent * 0.7
          ? "BRANCO ABAIXO DO HISTÓRICO"
          : "BRANCO DENTRO DO PADRÃO HISTÓRICO";

    /*
     * O BRANCO ESTÁ DEVENDO OU JÁ PAGOU MUITO?
     */

    const oracleWhiteIsOwing =
      oracleLiveWhitePercent < oracleDeepWhitePercent * 0.85;

    const oracleWhiteIsAbundant =
      oracleLiveWhitePercent > oracleDeepWhitePercent * 1.2;

    const oracleWhiteMarketMessage = oracleWhiteIsOwing
      ? "Mercado abaixo da média histórica. O branco está devendo."
      : oracleWhiteIsAbundant
        ? "Mercado acima da média histórica. O branco está em abundância."
        : "Mercado dentro do comportamento histórico.";
    /*
     * COMPARAÇÃO DA HORA ATUAL COM O HISTÓRICO PROFUNDO
     */

    const oracleCurrentHour = currentHour ?? 0;

    const oracleDeepCurrentHourSpins = oracleDeepHistory.filter((spin: any) => {
      const date = new Date(spin.createdAt);

      if (!Number.isFinite(date.getTime())) return false;

      const spinHourLisbon = Number(
        formatHourKey(date).replace("h", ""),
      );

      return spinHourLisbon === oracleCurrentHour;
    });

    const oracleLiveCurrentHourSpins = oracleLiveHistory.filter((spin: any) => {
      const date = new Date(spin.createdAt);

      if (!Number.isFinite(date.getTime())) return false;

      const spinHourLisbon = Number(
        formatHourKey(date).replace("h", ""),
      );

      return spinHourLisbon === oracleCurrentHour;
    });

    const oracleDeepCurrentHourWhites =
      oracleDeepCurrentHourSpins.filter(isWhiteResult).length;

    const oracleLiveCurrentHourWhites =
      oracleLiveCurrentHourSpins.filter(isWhiteResult).length;

    const oracleDeepCurrentHourWhitePercent =
      oracleDeepCurrentHourSpins.length > 0
        ? (oracleDeepCurrentHourWhites / oracleDeepCurrentHourSpins.length) *
          100
        : 0;

    const oracleLiveCurrentHourWhitePercent =
      oracleLiveCurrentHourSpins.length > 0
        ? (oracleLiveCurrentHourWhites / oracleLiveCurrentHourSpins.length) *
          100
        : 0;

    const oracleCurrentHourBehavior =
      oracleLiveCurrentHourWhitePercent >
      oracleDeepCurrentHourWhitePercent * 1.2
        ? "HORA PAGANDO ACIMA DO HISTÓRICO"
        : oracleLiveCurrentHourWhitePercent <
            oracleDeepCurrentHourWhitePercent * 0.8
          ? "HORA PAGANDO ABAIXO DO HISTÓRICO"
          : "HORA DENTRO DO PADRÃO HISTÓRICO";

    const hasPuller3h =
      confidencePullers3h.length > 0 || relevantPullers.length > 0;

    const pullerText =
      confidencePullers3h.length > 0
        ? confidencePullers3h.slice(0, 3).join(", ")
        : relevantPullers.length > 0
          ? relevantPullers
              .slice(0, 3)
              .map(
                (item) =>
                  String(item.number) + " (" + String(item.count) + "x)",
              )
              .join(", ")
          : "";

    const averageAbsenceSafe = Math.max(1, toNumber(averageGap, 0));
    const absencePressure = currentAbsence / averageAbsenceSafe;

    const retentionPressure =
      absencePressure >= 1.55 ||
      currentAbsence >= Math.round(averageAbsenceSafe * 1.7);

    const brainStrong = brainScore >= 75 && brainConfidence >= 60;
    const brainWeak = brainScore < 55 || brainConfidence < 45;

    const adaptiveFinalScore = toNumber(
      (adaptiveBrain as any)?.finalScore,
      brainScore,
    );
    const adaptiveFinalConfidence = toNumber(
      (adaptiveBrain as any)?.confidence,
      brainConfidence,
    );

    const adaptiveStrong =
      adaptiveFinalScore >= 75 && adaptiveFinalConfidence >= 60;

    const doubleWhiteStrong =
      doubleWhiteOperationalScore >= 70 || doubleWhiteHistoricalScore >= 70;

    const marketText = String(brainMarketMode ?? "").toLowerCase();

    const hasRetentionText =
      marketText.includes("reten") ||
      marketText.includes("press") ||
      marketText.includes("aus");

    const signalStatus = String(b35alLiveSignal?.status ?? "").toUpperCase();

    const signalGreen =
      signalStatus.includes("GREEN") || signalStatus.includes("CONFIRM");

    const signalRed =
      signalStatus.includes("RED") ||
      signalStatus.includes("ENCERRADO") ||
      signalStatus.includes("FALHOU");

    const targetScore = toNumber(
      (cockpitNextTarget as any)?.score,
      cockpitPanelScore,
    );

    const targetDistance = toNumber((cockpitNextTarget as any)?.distance, 999);

    const targetTimeLabel = String(
      (cockpitNextTarget as any)?.targetTime ?? "—",
    );

    const hasActiveTarget = Boolean(cockpitNextTarget);

    const targetVeryClose = targetDistance >= 0 && targetDistance <= 3;
    const targetNow = targetDistance <= 0;

    const targetVerdictText = String(
      (cockpitTargetVerdict as any)?.label ?? "",
    ).toUpperCase();

    const targetVerdictBadge = String(
      (cockpitTargetVerdict as any)?.badge ?? "",
    ).toUpperCase();

    const targetVerdictScore = toNumber(
      (cockpitTargetVerdict as any)?.score,
      targetScore,
    );
    /**
     * REGRA OFICIAL — DECISÃO MANUAL
     *
     * Nenhum risco, RED, ausência de puxador, auditoria, quebra ou modo
     * defensivo bloqueia automaticamente a oportunidade.
     *
     * Todas essas leituras continuam aparecendo como alertas informativos.
     * A decisão de entrar, continuar, proteger ou parar pertence ao operador.
     */
    const targetRiskAlert =
      targetVerdictText.includes("DEFENSIVO") ||
      targetVerdictText.includes("ENCERRADO") ||
      targetVerdictBadge.includes("BAIXA") ||
      targetVerdictBadge.includes("RED");

    const defensiveModeDetected = Boolean(
      (cockpitRedPressureGuard as any)?.active,
    );

    const defensiveRedCount = toNumber(
      (cockpitRedPressureGuard as any)?.redCount,
      0,
    );

    const defensiveDetail = String(
      (cockpitRedPressureGuard as any)?.detail ?? "",
    );

    const auditStatus = String(
      (cockpitTargetAudit as any)?.status ?? "",
    ).toLowerCase();

    const auditLabel = String(
      (cockpitTargetAudit as any)?.label ?? "",
    ).toUpperCase();

    const auditGreen = auditStatus === "green";

    const auditRed = auditStatus === "red" || auditLabel.includes("RED");

    const auditValidating =
      auditStatus === "validating" ||
      auditLabel.includes("LIBERADO") ||
      auditLabel.includes("VALIDANDO");

    const recentResults = cockpitAuditLastResults.slice(0, 10);

    const recentRedCount = recentResults.filter((item: any) =>
      String(item).toUpperCase().includes("RED"),
    ).length;

    const recentGreenCount = recentResults.filter((item: any) =>
      String(item).toUpperCase().includes("GREEN"),
    ).length;

    const redSequencePressure =
      recentResults.length >= 3 &&
      recentResults
        .slice(0, 3)
        .every((item: any) => String(item).toUpperCase().includes("RED"));

    /**
     * RED é informação, não bloqueio.
     */
    const redPressure = false;

    const greenRecovery = recentGreenCount >= 2 && recentRedCount <= 3;

    const adjustedFinalScore = toNumber(
      (deepAdjustedWhiteDecision as any)?.finalScore,
      targetVerdictScore,
    );

    const deepModifier = toNumber((deepBrainInfluence as any)?.modifier, 0);

    const deepScore = toNumber((deepBrainInfluence as any)?.score, 0);

    const deepPositive =
      deepModifier > 0 ||
      deepScore >= 68 ||
      adjustedFinalScore > targetScore + 3;

    /**
     * Histórico negativo continua sendo exibido como alerta,
     * mas não reduz automaticamente a oportunidade.
     */
    const deepNegative =
      deepModifier < 0 ||
      deepScore <= 42 ||
      adjustedFinalScore < targetScore - 5;

    const calculatorStrong = listDecisionScore >= 70;
    const calculatorWeak = listDecisionScore < 45;

    const currentQuadrantLabel = String(currentQuadrant ?? "—");
    const minuteText = String(minuteTemperature ?? "").toLowerCase();
    const hourText = String(hourTemperature ?? "").toLowerCase();

    const minuteFavorable =
      minuteText.includes("quente") ||
      minuteText.includes("forte") ||
      minuteText.includes("aten") ||
      String(currentMinute ?? "").endsWith("0") ||
      String(currentMinute ?? "").endsWith("5");

    const hourFavorable =
      hourText.includes("quente") ||
      hourText.includes("forte") ||
      hourText.includes("aten");

    const surfPressure =
      retentionPressure &&
      adjustedFinalScore >= 65 &&
      (hasPuller3h || doubleWhiteStrong || hasRetentionText || hourFavorable);

    const postWhiteHouseCycleAlive =
      postWhiteHouseReading.hasDoubleWhite ||
      postWhiteHouseReading.hasSecondHouseWhite ||
      postWhiteHouseReading.hasThirdHouseWhite ||
      postWhiteHouseReading.hasFourthHouseWhite ||
      postWhiteHouseReading.hasDentadoWhite ||
      postWhiteHouseReading.status === "JANELA PÓS-BRANCO ABERTA";

    const postWhiteHouseAbsence =
      postWhiteHouseReading.status === "AUSÊNCIA PÓS-BRANCO"
        ? toNumber(postWhiteHouseReading.lastWhiteDistance, 0)
        : 0;

    const postWhiteAlive =
      auditGreen ||
      signalGreen ||
      String((cockpitTargetAudit as any)?.label ?? "")
        .toLowerCase()
        .includes("pós") ||
      String((cockpitTargetAudit as any)?.label ?? "")
        .toLowerCase()
        .includes("pos") ||
      String((cockpitTargetAudit as any)?.status ?? "")
        .toLowerCase()
        .includes("green") ||
      postWhiteHouseCycleAlive;

    const recentWhiteAbundance =
      recentGreenCount >= 2 || auditGreen || signalGreen || doubleWhiteStrong;

    const whiteAbundanceMode =
      recentWhiteAbundance &&
      (postWhiteAlive || doubleWhiteStrong || adjustedFinalScore >= 55);

    const marketOwingWhite =
      retentionPressure ||
      currentAbsence >= Math.round(averageAbsenceSafe * 1.35);

    const postWhiteWithContext =
      postWhiteHouseCycleAlive ||
      (postWhiteAlive &&
        marketOwingWhite &&
        (hasPuller3h || doubleWhiteStrong || adjustedFinalScore >= 70));

    const liveWhiteContinuation =
      postWhiteHouseCycleAlive ||
      postWhiteWithContext ||
      (postWhiteAlive && hasPuller3h) ||
      (postWhiteAlive && adjustedFinalScore >= 75);

    const surfBreakCandidate =
      surfPressure && hasPuller3h && adjustedFinalScore >= 75;

    /**
     * Estes riscos são apenas informativos.
     */
    const realRiskBreak =
      adjustedFinalScore < 65 &&
      adaptiveFinalScore < 60 &&
      !hasPuller3h &&
      !postWhiteHouseCycleAlive &&
      !postWhiteWithContext &&
      !liveWhiteContinuation &&
      !doubleWhiteStrong &&
      !whiteAbundanceMode;

    const dirtyBreak =
      surfPressure &&
      realRiskBreak &&
      !postWhiteHouseCycleAlive &&
      !whiteAbundanceMode;

    const alternationPressure =
      recentGreenCount >= 1 &&
      recentRedCount >= 2 &&
      !greenRecovery &&
      !postWhiteHouseCycleAlive &&
      !postWhiteWithContext &&
      !liveWhiteContinuation;

    /**
     * O Oráculo pode reconhecer força premium mesmo com alertas.
     * Nenhum alerta cancela automaticamente a oportunidade.
     */
    const premiumOverrideByOracle =
      adjustedFinalScore >= 80 &&
      (hasPuller3h ||
        whiteAbundanceMode ||
        doubleWhiteStrong ||
        postWhiteHouseCycleAlive ||
        liveWhiteContinuation) &&
      (deepPositive ||
        calculatorStrong ||
        auditGreen ||
        signalGreen ||
        auditValidating ||
        adaptiveFinalScore >= 75);

    positives.push(
      `Base do Oráculo: ${oracleDeepHistory.length.toLocaleString("pt-BR")} giros históricos e ${oracleLiveHistory.length.toLocaleString("pt-BR")} giros ao vivo.`,
    );

    positives.push(
      `Comparação geral: ${oracleWhiteBehaviorComparison}. Histórico ${oracleDeepWhitePercent.toFixed(2)}% • Atual ${oracleLiveWhitePercent.toFixed(2)}%.`,
    );

    positives.push(oracleWhiteMarketMessage);

    validations.push(
      `Hora ${String(oracleCurrentHour).padStart(2, "0")}h: ${oracleCurrentHourBehavior}. Histórico ${oracleDeepCurrentHourWhitePercent.toFixed(2)}% • Atual ${oracleLiveCurrentHourWhitePercent.toFixed(2)}%.`,
    );

    /*
     * NÚMEROS PRÓXIMOS DO BRANCO NO HISTÓRICO PROFUNDO
     */

    const oracleWhiteNeighborCounts: Record<number, number> = {};

    oracleDeepHistory.forEach((spin: any, index: number) => {
      if (!isWhiteResult(spin)) return;

      const previousSpin = index > 0 ? oracleDeepHistory[index - 1] : null;
      const nextSpin =
        index < oracleDeepHistory.length - 1
          ? oracleDeepHistory[index + 1]
          : null;

      const previousNumber = Number(previousSpin?.number);
      const nextNumber = Number(nextSpin?.number);

      if (Number.isFinite(previousNumber) && previousNumber !== 0) {
        oracleWhiteNeighborCounts[previousNumber] =
          (oracleWhiteNeighborCounts[previousNumber] ?? 0) + 1;
      }

      if (Number.isFinite(nextNumber) && nextNumber !== 0) {
        oracleWhiteNeighborCounts[nextNumber] =
          (oracleWhiteNeighborCounts[nextNumber] ?? 0) + 1;
      }
    });

    const oracleTopWhiteNeighbors = Object.entries(oracleWhiteNeighborCounts)
      .map(([number, count]) => ({
        number: Number(number),
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    if (oracleTopWhiteNeighbors.length > 0) {
      positives.push(
        "Números historicamente próximos do branco: " +
          oracleTopWhiteNeighbors
            .slice(0, 6)
            .map((item) => `${item.number} (${item.count}x)`)
            .join(", ") +
          ".",
      );

      validations.push(
        "DNA numérico próximo do branco carregado pela base histórica.",
      );
    }

    /*
     * PEDRAS ATUAIS QUE TÊM PROXIMIDADE HISTÓRICA COM O BRANCO
     */
    const oracleTopNeighborNumbers = new Set(
      oracleTopWhiteNeighbors.map((item) => item.number),
    );

    const oracleRecentNumbers = oracleLiveHistory
      .slice(0, 12)
      .map((spin: any) => Number(spin.number))
      .filter((number) => Number.isFinite(number) && number !== 0);

    const oracleActiveWhiteNeighbors = oracleRecentNumbers.filter(
      (number, index, source) =>
        oracleTopNeighborNumbers.has(number) &&
        source.indexOf(number) === index,
    );

    if (oracleActiveWhiteNeighbors.length > 0) {
      positives.push(
        "Pedras atuais próximas do DNA histórico do branco: " +
          oracleActiveWhiteNeighbors.join(", ") +
          ".",
      );

      /*
       * ASSINATURA ATUAL DO MERCADO
       *
       * Usa os 20 giros mais recentes para comparar
       * o comportamento atual com os 50 mil históricos.
       */
      const oracleCurrentWindow = oracleLiveHistory.slice(0, 20);

      const oracleCurrentWindowWhites =
        oracleCurrentWindow.filter(isWhiteResult).length;

      const oracleCurrentWindowNumbers = oracleCurrentWindow
        .map((spin: any) => Number(spin.number))
        .filter((number) => Number.isFinite(number));

      const oracleCurrentWindowAverage =
        oracleCurrentWindowNumbers.length > 0
          ? oracleCurrentWindowNumbers.reduce(
              (total, number) => total + number,
              0,
            ) / oracleCurrentWindowNumbers.length
          : 0;

      const oracleCurrentWindowLowNumbers = oracleCurrentWindowNumbers.filter(
        (number) => number >= 1 && number <= 4,
      ).length;

      const oracleCurrentWindowHighNumbers = oracleCurrentWindowNumbers.filter(
        (number) => number >= 11 && number <= 14,
      ).length;

      /*
       * COMPARADOR DE JANELAS HISTÓRICAS
       *
       * Procura blocos de 20 giros nos 50 mil históricos
       * com comportamento parecido ao mercado atual.
       */
      const oracleHistoricalMatches: Array<{
        similarity: number;
        futureWhiteDistance: number | null;
        futureWhiteWithin6: boolean;
      }> = [];

      for (let index = 0; index <= oracleDeepHistory.length - 26; index += 20) {
        const historicalWindow = oracleDeepHistory.slice(index, index + 20);

        const historicalNumbers = historicalWindow
          .map((spin: any) => Number(spin.number))
          .filter((number) => Number.isFinite(number));

        if (historicalNumbers.length < 15) continue;

        const historicalWhites = historicalWindow.filter(isWhiteResult).length;

        const historicalAverage =
          historicalNumbers.reduce((total, number) => total + number, 0) /
          historicalNumbers.length;

        const historicalLowNumbers = historicalNumbers.filter(
          (number) => number >= 1 && number <= 4,
        ).length;

        const historicalHighNumbers = historicalNumbers.filter(
          (number) => number >= 11 && number <= 14,
        ).length;

        const whiteDifference = Math.abs(
          historicalWhites - oracleCurrentWindowWhites,
        );

        const averageDifference = Math.abs(
          historicalAverage - oracleCurrentWindowAverage,
        );

        const lowDifference = Math.abs(
          historicalLowNumbers - oracleCurrentWindowLowNumbers,
        );

        const highDifference = Math.abs(
          historicalHighNumbers - oracleCurrentWindowHighNumbers,
        );

        const similarity = clampStrength(
          100 -
            whiteDifference * 18 -
            averageDifference * 4 -
            lowDifference * 5 -
            highDifference * 5,
        );

        if (similarity < 72) continue;

        const futureWindow = oracleDeepHistory.slice(index + 20, index + 26);

        const futureWhiteIndex = futureWindow.findIndex(isWhiteResult);

        oracleHistoricalMatches.push({
          similarity,
          futureWhiteDistance:
            futureWhiteIndex >= 0 ? futureWhiteIndex + 1 : null,
          futureWhiteWithin6: futureWhiteIndex >= 0,
        });
      }

      oracleHistoricalMatches.sort((a, b) => b.similarity - a.similarity);

      const oracleTopHistoricalMatches = oracleHistoricalMatches.slice(0, 30);

      const oracleHistoricalMatchCount = oracleTopHistoricalMatches.length;

      const oracleHistoricalFutureWhiteCount =
        oracleTopHistoricalMatches.filter(
          (match) => match.futureWhiteWithin6,
        ).length;

      const oracleHistoricalFutureWhitePercent =
        oracleHistoricalMatchCount > 0
          ? Math.round(
              (oracleHistoricalFutureWhiteCount / oracleHistoricalMatchCount) *
                100,
            )
          : 0;

      const oracleHistoricalAverageSimilarity =
        oracleHistoricalMatchCount > 0
          ? Math.round(
              oracleTopHistoricalMatches.reduce(
                (total, match) => total + match.similarity,
                0,
              ) / oracleHistoricalMatchCount,
            )
          : 0;

      if (oracleHistoricalMatchCount > 0) {
        positives.push(
          "Memória histórica: " +
            String(oracleHistoricalMatchCount) +
            " mercados parecidos encontrados, com similaridade média de " +
            String(oracleHistoricalAverageSimilarity) +
            "%.",
        );

        validations.push(
          "Nos mercados parecidos, " +
            String(oracleHistoricalFutureWhitePercent) +
            "% tiveram branco nas próximas 6 casas.",
        );
      }

      validations.push(
        "Mercado atual apresenta números historicamente próximos do branco.",
      );
    }
    positives.push(
      `Contexto completo: histórico ${fullContext.historical.deepHistoryTotal.toLocaleString("pt-BR")} giros • ao vivo ${fullContext.live.liveTotal} giros • alvo ${fullContext.target.time} • score operacional ${Math.round(fullContext.target.operationalScore)}%.`,
    );

    validations.push(
      `Motores: Painel ${Math.round(fullContext.engines.panelScore)}% • Cérebro ${Math.round(fullContext.engines.adaptiveScore)}% • Lista ${Math.round(fullContext.engines.listScore)}% • Histórico ${Math.round(fullContext.historical.historicalScore ?? 0)}%.`,
    );

    if (fullContext.historical.deepHistoryTotal > 0) {
      positives.push(
        `Base histórica consultada: ${fullContext.historical.deepHistoryTotal.toLocaleString("pt-BR")} giros.`,
      );

      positives.push(
        `Brancos históricos: ${fullContext.historical.deepWhiteTotal.toLocaleString("pt-BR")} (${fullContext.historical.deepWhitePercent.toFixed(2)}%).`,
      );

      validations.push(
        `Histórico profundo influencia ${Math.round(fullContext.historical.historicalScore)}% da decisão atual.`,
      );
    }
    if (fullContext.live.liveTotal > 0) {
      validations.push(
        `Leitura atual: ausência ${fullContext.live.currentAbsence} • média ${fullContext.live.averageGap.toFixed(
          1,
        )} • hora ${String(fullContext.live.currentHour).padStart(
          2,
          "0",
        )}h • minuto ${String(fullContext.live.currentMinute).padStart(
          2,
          "0",
        )}.`,
      );

      validations.push(
        `Contexto do alvo: ${fullContext.target.time} • distância ${fullContext.target.distance} min • score bruto ${Math.round(
          fullContext.target.rawScore,
        )}% • score operacional ${Math.round(
          fullContext.target.operationalScore,
        )}%.`,
      );
    }
    validations.push(
      `Consenso atual: Painel ${Math.round(
        fullContext.engines.panelScore,
      )}% • Cérebro ${Math.round(
        fullContext.engines.adaptiveScore,
      )}% • Confiança ${Math.round(
        fullContext.engines.adaptiveConfidence,
      )}% • Lista ${Math.round(
        fullContext.engines.listScore,
      )}% • Final ajustado ${Math.round(
        fullContext.engines.finalAdjustedScore,
      )}%.`,
    );

    validations.push(
      `Auditoria atual: ${String(fullContext.audit.label)} • status ${String(
        fullContext.audit.status,
      )} • casa ${String(fullContext.audit.house)}.`,
    );

    validations.push(
      `Pós-branco: ${String(fullContext.postWhite.status)} • distância ${String(
        fullContext.postWhite.lastWhiteDistance ?? "—",
      )} casas • ${
        fullContext.postWhite.cycleAlive
          ? "ciclo vivo"
          : "sem confirmação atual"
      }.`,
    );

    validations.push(
      `Hora atual: ${oracleCurrentHourBehavior} • histórico ${oracleDeepCurrentHourWhitePercent.toFixed(
        2,
      )}% • ao vivo ${oracleLiveCurrentHourWhitePercent.toFixed(2)}%.`,
    );

    if (retentionPressure) {
      positives.push(
        "Ausência/pressão acima do normal: " +
          String(currentAbsence) +
          " contra média " +
          averageGap.toFixed(1) +
          ".",
      );

      validations.push("Retenção/ausência ativa.");
    } else {
      blockers.push("Alerta informativo: ausência ainda controlada.");
    }

    if (hasPuller3h) {
      positives.push("Puxador real 3h no radar: " + pullerText + ".");

      validations.push("Puxador real 3h confirmado.");
    } else {
      blockers.push(
        "Alerta informativo: sem puxador real repetido nas últimas 3h.",
      );
    }

    if (brainStrong || adaptiveStrong) {
      positives.push(
        "Cérebro Adaptativo alinhado: " +
          String(Math.round(adaptiveFinalScore)) +
          "% com confiança " +
          String(Math.round(adaptiveFinalConfidence)) +
          "%.",
      );

      validations.push("Cérebro Adaptativo alinhado.");
    }

    if (brainWeak) {
      blockers.push(
        "Alerta informativo: Cérebro Adaptativo ainda com força reduzida.",
      );
    }

    if (whiteAbundanceMode) {
      positives.push(
        "Abundância de branco detectada. O Oráculo reconhece sequência viva, chuvinha e ciclo ativo.",
      );

      validations.push("Chuvinha/ciclo vivo de branco.");
    }

    if (postWhiteWithContext) {
      positives.push(
        "Branco recente com contexto: mercado devendo, puxador, DNA ou score sustentando continuidade.",
      );

      validations.push("Pós-branco com contexto favorável.");
    }

    if (liveWhiteContinuation) {
      positives.push(
        "Continuidade pós-branco viva: o contexto permanece disponível para decisão manual.",
      );

      validations.push("Continuidade pós-branco viva.");
    }

    if (doubleWhiteStrong) {
      positives.push("DNA pós-branco/duplo reforça possível continuidade.");

      validations.push("DNA branco duplo/pós-branco favorável.");
    }

    if (postWhiteHouseReading.oraclePositive) {
      positives.push(postWhiteHouseReading.oraclePositive);
      validations.push("Consciência de casas pós-branco favorável.");
    }

    if (
      postWhiteHouseReading.oracleBlocker &&
      postWhiteHouseAbsence >= 5 &&
      !postWhiteHouseCycleAlive
    ) {
      blockers.push(
        "Alerta informativo: " + postWhiteHouseReading.oracleBlocker,
      );

      validations.push("Ausência pós-branco medida em casas.");
    }

    if (deepPositive) {
      positives.push(
        "Histórico profundo reforça o alvo. Score ajustado: " +
          String(Math.round(adjustedFinalScore)) +
          "%.",
      );

      validations.push("Histórico profundo favorável.");
    }

    if (deepNegative && !deepPositive) {
      blockers.push(
        "Alerta informativo: histórico profundo está menos favorável.",
      );
    }

    if (calculatorStrong) {
      positives.push(
        "Lista/Calculadora reforça o alvo com score " +
          String(Math.round(listDecisionScore)) +
          "%.",
      );

      validations.push("Lista/Calculadora favorável.");
    }

    if (calculatorWeak) {
      blockers.push(
        "Alerta informativo: Lista/Calculadora ainda sem reforço forte.",
      );
    }

    if (hasActiveTarget) {
      validations.push(
        targetNow
          ? "Alvo no minuto atual: " + targetTimeLabel + "."
          : targetVeryClose
            ? "Alvo próximo: " +
              targetTimeLabel +
              " em " +
              String(targetDistance) +
              " min."
            : "Alvo no radar: " + targetTimeLabel + ".",
      );
    } else {
      blockers.push(
        "Alerta informativo: sem alvo operacional ativo no momento.",
      );
    }

    if (targetRiskAlert) {
      blockers.push(
        "Alerta informativo: o veredito anterior marcou risco, mas não existe bloqueio automático.",
      );
    }

    if (defensiveModeDetected) {
      validations.push(
        defensiveRedCount > 0
          ? "Alerta de risco: " +
              String(defensiveRedCount) +
              " RED recentes. A decisão permanece manual."
          : "Alerta de risco ativo, sem bloqueio automático.",
      );
    }

    if (defensiveDetail) {
      blockers.push("Contexto defensivo informativo: " + defensiveDetail);
    }

    if (recentRedCount >= 3) {
      validations.push(
        String(recentRedCount) +
          " RED nos últimos 10 resultados. Informação exibida sem bloquear a oportunidade.",
      );
    }

    if (greenRecovery) {
      positives.push("Auditoria recente mostra recuperação com GREENs.");

      validations.push("Recuperação recente detectada.");
    }

    if (auditGreen) {
      positives.push("Auditoria do alvo confirmou branco recentemente.");

      validations.push("Pós-confirmação ativo.");
    }

    if (auditRed) {
      blockers.push(
        "Alerta informativo: auditoria marcou RED. A decisão de continuar permanece manual.",
      );
    }

    if (auditValidating) {
      validations.push("Auditoria +2 em validação ativa.");
    }

    if (minuteFavorable) {
      positives.push("Minuto atual/alvo tem leitura favorável ou região M5.");

      validations.push("Minuto favorável/M5.");
    } else {
      blockers.push("Alerta informativo: minuto sem apoio estatístico claro.");
    }

    if (hourFavorable) {
      positives.push("Hora atual tem leitura favorável no painel.");

      validations.push("Hora favorável.");
    }

    if (surfBreakCandidate) {
      positives.push(
        "Quebra de padrão/surf com puxador real e score sustentado.",
      );

      validations.push("Quebra de surf detectada.");
    }

    if (dirtyBreak) {
      blockers.push(
        "Alerta informativo: possível quebra suja. O sistema não bloqueia; apenas exibe o risco.",
      );
    }

    if (alternationPressure) {
      blockers.push(
        "Alerta informativo: alternância detectada nos resultados recentes.",
      );

      validations.push("Alternância mantida como informação operacional.");
    }

    if (postWhiteAlive) {
      positives.push(
        "Pós-branco vivo ativo: o contexto não zera imediatamente.",
      );

      validations.push("Pós-branco vivo.");
    }

    /**
     * CLASSIFICAÇÃO SEM BLOQUEIO
     *
     * A classificação mostra apenas a força da oportunidade.
     * Não existe mais SEGURAR, DEFESA ou PROTEÇÃO automática.
     */
    const premiumReady =
      adjustedFinalScore >= 85 &&
      adaptiveFinalScore >= 70 &&
      (hasPuller3h ||
        calculatorStrong ||
        deepPositive ||
        doubleWhiteStrong ||
        whiteAbundanceMode ||
        liveWhiteContinuation);

    const strongReady =
      adjustedFinalScore >= 75 &&
      adaptiveFinalScore >= 60 &&
      (hasPuller3h ||
        surfBreakCandidate ||
        calculatorStrong ||
        postWhiteWithContext ||
        liveWhiteContinuation);

    const moderateReady =
      adjustedFinalScore >= 60 ||
      adaptiveFinalScore >= 55 ||
      calculatorStrong ||
      retentionPressure ||
      postWhiteAlive;

    const historicalInfluence =
      oracleDeepAnalysis.historicalMatchCount >= 10 &&
      oracleDeepAnalysis.futureWhiteChance >= 65
        ? 6
        : oracleDeepAnalysis.historicalMatchCount >= 5 &&
            oracleDeepAnalysis.futureWhiteChance >= 55
          ? 3
          : 0;

    const oracleDecisionResult = buildOracleDecision({
      adjustedFinalScore,
      adaptiveFinalScore,
      brainConfidence,
      hasPuller3h,
      retentionPressure,
      calculatorStrong,
      deepPositive,
      doubleWhiteStrong,
      surfBreakCandidate,
      postWhiteWithContext,
      liveWhiteContinuation,
      whiteAbundanceMode,
      activeWhiteNeighborCount: oracleActiveWhiteNeighbors.length,
      historicalInfluence,
    });

    let state = oracleDecisionResult.state;
    let badge = oracleDecisionResult.badge;
    let tone: "green" | "yellow" | "red" | "blue" | "neutral" | "purple" =
      oracleDecisionResult.tone;

    if (premiumOverrideByOracle) {
      state = "OPORTUNIDADE PREMIUM DO BRANCO";
      badge = "OPORTUNIDADE PREMIUM";
      tone = "green";
    }

    const historicalDiagnosis =
      historicalInfluence > 0
        ? ` A memória histórica reforçou esta leitura com +${historicalInfluence} pontos, usando cenários antigos parecidos com o mercado atual.`
        : " A memória histórica não adicionou bônus nesta leitura.";

    const diagnosis =
      state === "OPORTUNIDADE PREMIUM DO BRANCO"
        ? "O mercado apresenta confluência premium entre alvo, cérebro, histórico, calculadora, puxadores ou ciclo vivo. Os alertas permanecem visíveis, mas a decisão final é manual." +
          historicalDiagnosis
        : state === "OPORTUNIDADE FORTE DO BRANCO"
          ? "Existe força relevante entre score, cérebro, alvo e contexto atual. O sistema informa os riscos sem bloquear a oportunidade." +
            historicalDiagnosis
          : state === "OPORTUNIDADE MODERADA DO BRANCO"
            ? "Existe contexto operacional parcial. O painel apresenta forças e alertas para que o operador decida se continua." +
              historicalDiagnosis
            : state === "OPORTUNIDADE FRACA DO BRANCO"
              ? "Existe alguma pressão ou sinal parcial, mas a confluência ainda é limitada. A decisão permanece totalmente manual." +
                historicalDiagnosis
              : "O sistema não identificou oportunidade clara neste momento. Isso não representa bloqueio; apenas ausência de confluência suficiente." +
                historicalDiagnosis;

    const nextTrigger =
      state === "OPORTUNIDADE PREMIUM DO BRANCO"
        ? "Decisão manual: acompanhar Casa 0/G1/G2, puxadores, fluxo e confirmação do branco."
        : state === "OPORTUNIDADE FORTE DO BRANCO"
          ? "Decisão manual: observar confirmação do fluxo e continuidade do contexto."
          : !hasPuller3h
            ? "Possível reforço: aparecer puxador repetido nas últimas 3h."
            : adjustedFinalScore < 85
              ? "Possível reforço: Score Final subir para 85% ou mais."
              : adaptiveFinalScore < 70
                ? "Possível reforço: Cérebro Adaptativo subir acima de 70%."
                : calculatorWeak
                  ? "Possível reforço: Lista/Calculadora aumentar a confluência."
                  : "Decisão manual: acompanhar o comportamento do mercado.";

    if (historicalInfluence > 0) {
      positives.push(
        `Memória histórica adicionou +${historicalInfluence} pontos ao Oráculo com base em cenários parecidos.`,
      );

      validations.push(
        `Influência histórica ativa: +${historicalInfluence} pontos.`,
      );
    }

    const manualDecisionScore = clampStrength(
      adjustedFinalScore * 0.36 +
        adaptiveFinalScore * 0.24 +
        brainConfidence * 0.14 +
        (hasPuller3h ? 10 : 0) +
        (retentionPressure ? 7 : 0) +
        (calculatorStrong ? 7 : 0) +
        (deepPositive ? 6 : 0) +
        (doubleWhiteStrong ? 5 : 0) +
        (surfBreakCandidate ? 6 : 0) +
        (postWhiteWithContext ? 5 : 0) +
        (liveWhiteContinuation ? 5 : 0) +
        (whiteAbundanceMode ? 5 : 0) +
        (oracleActiveWhiteNeighbors.length >= 3
          ? 6
          : oracleActiveWhiteNeighbors.length >= 1
            ? 3
            : 0) +
        historicalInfluence,
    );

    return {
      state,
      badge,
      tone,
      score: manualDecisionScore,
      historicalInfluence,
      diagnosis,
      positives: positives.slice(0, 6),

      /**
       * Mantemos o nome blockers para não quebrar o painel atual,
       * porém agora todos são apenas alertas informativos.
       */
      blockers: blockers.slice(0, 6),

      validations: validations.slice(0, 8),
      nextTrigger,

      manualDecision: true,
      automaticBlocking: false,
      automaticProtection: false,

      pattern: {
        retentionPressure,
        marketOwingWhite,
        surfPressure,
        surfBreakCandidate,
        postWhiteWithContext,
        liveWhiteContinuation,
        whiteAbundanceMode,
        realRiskBreak,
        dirtyBreak,
        alternationPressure,
        redPressure,
        greenRecovery,
        postWhiteAlive,
        currentHour,
        currentMinute,
        currentQuadrant: currentQuadrantLabel,
      },
    };
  }, [
    adaptiveBrain,
    averageGap,
    b35alLiveSignal,
    brainConfidence,
    brainMarketMode,
    brainScore,
    cockpitAuditLastResults,
    cockpitNextTarget,
    cockpitPanelScore,
    cockpitRedPressureGuard,
    cockpitTargetAudit,
    cockpitTargetVerdict,
    confidencePullers3h,
    currentAbsence,
    currentHour,
    currentMinute,
    currentQuadrant,
    deepAdjustedWhiteDecision,
    deepBrainInfluence,
    doubleWhiteHistoricalScore,
    doubleWhiteOperationalScore,
    postWhiteHouseReading,
    hourTemperature,
    listDecisionScore,
    minuteTemperature,
    relevantPullers,
  ]);

  const oracleB35Badge = String(oracleB35.badge);

  const oracleAdjustedPremiumScore = useMemo(() => {
    const baseScore = toNumber(cockpitNextTarget?.score, cockpitPanelScore);

    let modifier = 0;

    if (oracleB35Badge === "VALIDAÇÃO PREMIUM") {
      modifier += 8;
    }

    if (oracleB35Badge === "VALIDAÇÃO FORTE") {
      modifier += 5;
    }

    if (oracleB35Badge === "PREMIUM CONTROLADO") {
      modifier += 3;
    }

    if (oracleB35Badge === "FORÇA BOA") {
      modifier += 2;
    }

    if (oracleB35Badge === "AGUARDAR PUXADOR") {
      modifier -= 8;
    }

    if (oracleB35Badge === "SEGURAR") {
      modifier -= 18;
    }

    if (String(oracleB35.tone) === "green") {
      modifier += 5;
    }

    if (oracleB35.score >= 85) {
      modifier += 5;
    } else if (oracleB35.score >= 75) {
      modifier += 3;
    } else if (oracleB35.score < 45) {
      modifier -= 6;
    }

    return clampStrength(baseScore + modifier);
  }, [cockpitNextTarget?.score, cockpitPanelScore, oracleB35]);
  if (loadingStatus && !status) {
    return (
      <div className="relative isolate min-h-screen overflow-hidden bg-[#030303] text-foreground p-8 flex flex-col gap-6">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 18%, rgba(251, 191, 36, 0.28), transparent 24%), radial-gradient(circle at 50% 45%, rgba(245, 158, 11, 0.16), transparent 34%), radial-gradient(circle at 18% 18%, rgba(217, 119, 6, 0.12), transparent 30%), radial-gradient(circle at 82% 16%, rgba(251, 191, 36, 0.10), transparent 28%), radial-gradient(circle at 50% 100%, rgba(120, 53, 15, 0.22), transparent 38%), linear-gradient(135deg, #030201 0%, #080502 34%, #050505 64%, #010101 100%)",
            }}
          />

          <div
            className="absolute inset-0 opacity-[0.065]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(251,191,36,0.24) 1px, transparent 1px), linear-gradient(90deg, rgba(251,191,36,0.18) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
            }}
          />

          <div
            className="absolute left-1/2 top-[9%] h-[420px] w-[820px] -translate-x-1/2 opacity-[0.14]"
            style={{
              background:
                "repeating-radial-gradient(circle at center, rgba(251,191,36,0.34) 0 1px, transparent 1px 34px)",
            }}
          />

          <div
            className="absolute left-1/2 top-[14%] h-[280px] w-[620px] -translate-x-1/2 rounded-full border border-amber-300/10"
            style={{
              boxShadow:
                "0 0 80px rgba(251,191,36,0.12), inset 0 0 60px rgba(251,191,36,0.06)",
            }}
          />

          <div className="absolute left-1/2 top-[5%] h-[430px] w-[860px] -translate-x-1/2 rounded-full bg-amber-400/16 blur-3xl" />
          <div className="absolute left-1/2 top-[30%] h-[170px] w-[520px] -translate-x-1/2 rounded-full bg-yellow-500/14 blur-2xl" />
          <div className="absolute bottom-[-190px] left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-amber-700/18 blur-3xl" />
          <div className="absolute left-[-120px] top-[22%] h-[360px] w-[360px] rounded-full bg-yellow-600/10 blur-3xl" />
          <div className="absolute right-[-130px] top-[18%] h-[380px] w-[380px] rounded-full bg-orange-700/12 blur-3xl" />

          <div
            className="absolute inset-0 opacity-[0.12]"
            style={{
              background:
                "linear-gradient(115deg, transparent 0%, rgba(251,191,36,0.07) 26%, transparent 42%, rgba(245,158,11,0.06) 66%, transparent 100%)",
            }}
          />

          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/50 to-transparent" />
          <div className="absolute inset-x-10 top-28 h-px bg-gradient-to-r from-transparent via-yellow-500/22 to-transparent" />
          <div className="absolute inset-x-16 bottom-24 h-px bg-gradient-to-r from-transparent via-amber-500/24 to-transparent" />

          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 28%, transparent 0%, transparent 44%, rgba(0,0,0,0.58) 100%)",
            }}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10"
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 12% 8%, rgba(245, 158, 11, 0.20), transparent 32%), radial-gradient(circle at 88% 12%, rgba(255, 255, 255, 0.08), transparent 28%), radial-gradient(circle at 50% 88%, rgba(120, 53, 15, 0.16), transparent 34%), linear-gradient(180deg, #050505 0%, #09090b 48%, #020202 100%)",
            }}
          />

          <div
            className="absolute inset-0 opacity-[0.045]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.22) 1px, transparent 1px)",
              backgroundSize: "46px 46px",
            }}
          />

          <div className="absolute left-1/2 top-[-120px] h-[340px] w-[760px] -translate-x-1/2 rounded-full bg-amber-400/10 blur-3xl" />
          <div className="absolute bottom-[-160px] right-[-120px] h-[420px] w-[420px] rounded-full bg-yellow-700/10 blur-3xl" />
          <div className="absolute left-[-140px] top-1/3 h-[360px] w-[360px] rounded-full bg-zinc-100/5 blur-3xl" />
        </div>
        <Skeleton className="h-20 w-full bg-white/[0.022] backdrop-blur-sm" />

        <div className="grid grid-cols-12 gap-6">
          <Skeleton className="h-[400px] col-span-8 bg-white/[0.022] backdrop-blur-sm" />
          <Skeleton className="h-[400px] col-span-4 bg-white/[0.022] backdrop-blur-sm" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-[#030303] text-foreground p-4 md:p-6 font-sans antialiased">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
      >
        {/* <WhiteConfettiOverlay burstKey={whiteConfettiBurst} /> */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 18%, rgba(251, 191, 36, 0.28), transparent 24%), radial-gradient(circle at 50% 45%, rgba(245, 158, 11, 0.16), transparent 34%), radial-gradient(circle at 18% 18%, rgba(217, 119, 6, 0.12), transparent 30%), radial-gradient(circle at 82% 16%, rgba(251, 191, 36, 0.10), transparent 28%), radial-gradient(circle at 50% 100%, rgba(120, 53, 15, 0.22), transparent 38%), linear-gradient(135deg, #030201 0%, #080502 34%, #050505 64%, #010101 100%)",
          }}
        />

        <div
          className="absolute inset-0 opacity-[0.065]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(251,191,36,0.24) 1px, transparent 1px), linear-gradient(90deg, rgba(251,191,36,0.18) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />

        <div
          className="absolute left-1/2 top-[9%] h-[420px] w-[820px] -translate-x-1/2 opacity-[0.14]"
          style={{
            background:
              "repeating-radial-gradient(circle at center, rgba(251,191,36,0.34) 0 1px, transparent 1px 34px)",
          }}
        />

        <div
          className="absolute left-1/2 top-[14%] h-[280px] w-[620px] -translate-x-1/2 rounded-full border border-amber-300/10"
          style={{
            boxShadow:
              "0 0 80px rgba(251,191,36,0.12), inset 0 0 60px rgba(251,191,36,0.06)",
          }}
        />

        <div className="absolute left-1/2 top-[5%] h-[430px] w-[860px] -translate-x-1/2 rounded-full bg-amber-400/16 blur-3xl" />
        <div className="absolute left-1/2 top-[30%] h-[170px] w-[520px] -translate-x-1/2 rounded-full bg-yellow-500/14 blur-2xl" />
        <div className="absolute bottom-[-190px] left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-amber-700/18 blur-3xl" />
        <div className="absolute left-[-120px] top-[22%] h-[360px] w-[360px] rounded-full bg-yellow-600/10 blur-3xl" />
        <div className="absolute right-[-130px] top-[18%] h-[380px] w-[380px] rounded-full bg-orange-700/12 blur-3xl" />

        <div
          className="absolute inset-0 opacity-[0.12]"
          style={{
            background:
              "linear-gradient(115deg, transparent 0%, rgba(251,191,36,0.07) 26%, transparent 42%, rgba(245,158,11,0.06) 66%, transparent 100%)",
          }}
        />

        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/50 to-transparent" />
        <div className="absolute inset-x-10 top-28 h-px bg-gradient-to-r from-transparent via-yellow-500/22 to-transparent" />
        <div className="absolute inset-x-16 bottom-24 h-px bg-gradient-to-r from-transparent via-amber-500/24 to-transparent" />

        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 28%, transparent 0%, transparent 44%, rgba(0,0,0,0.58) 100%)",
          }}
        />
      </div>

      <div className="relative z-10">
        <header className="mb-5 relative overflow-hidden rounded-[2rem] border border-yellow-500/25 bg-[#050505]/95 p-4 md:p-5 shadow-[0_0_90px_rgba(234,179,8,0.14)] backdrop-blur">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -top-40 -left-32 h-96 w-96 rounded-full bg-yellow-500/20 blur-3xl" />
            <div className="absolute -top-32 right-0 h-[30rem] w-[30rem] rounded-full bg-yellow-700/10 blur-3xl" />
            <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-white/5 blur-3xl" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(234,179,8,0.18),transparent_30%),radial-gradient(circle_at_top_right,rgba(255,255,255,0.06),transparent_34%),linear-gradient(180deg,rgba(255,255,255,0.035),transparent_45%)]" />
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-yellow-400/70 to-transparent" />
          </div>

          <div className="relative z-10 flex flex-col gap-5">
            <div className="flex flex-col gap-3 border-b border-white/10 pb-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-[0.22em] text-zinc-400">
                <span className="rounded-full border border-yellow-500/40 bg-yellow-500/10 px-3 py-1 text-yellow-300 shadow-[0_0_18px_rgba(234,179,8,0.14)]">
                  B35AL VIP V6
                </span>

                <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-green-300">
                  Live Analytics
                </span>

                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-300">
                  Cérebro Adaptativo
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Betou Double VIP
                </span>

                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                  Brasília • {fmtTime(currentNow)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em]">
                <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-yellow-200">
                  Painel {fmtNumber(loadedPanelHistoryTotal)}/
                  {fmtNumber(LIVE_PANEL_DISPLAY_LIMIT)}
                </span>

                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-200">
                  Cérebro {fmtNumber(loadedBrainHistoryTotal)}/
                  {fmtNumber(LIVE_BRAIN_HISTORY_LIMIT)}
                </span>

                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-white">
                  Pós-branco até 4 casas
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-start gap-4">
                <div className="relative h-20 w-20 shrink-0 rounded-[1.6rem] border border-yellow-500/50 bg-gradient-to-br from-yellow-500/20 via-yellow-500/5 to-black shadow-[0_0_45px_rgba(234,179,8,0.28)] flex items-center justify-center">
                  <div className="absolute inset-1 rounded-[1.25rem] border border-yellow-500/25" />
                  <div className="absolute inset-0 rounded-[1.6rem] bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.22),transparent_42%)]" />

                  <div className="relative text-center leading-none">
                    <div className="text-2xl">💎</div>
                    <div className="mt-1 font-mono text-base font-black text-yellow-300">
                      B35
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-yellow-300">
                      Bloomberg • Jarvis • Tesla • TradingView
                    </span>

                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Produto premium em tempo real
                    </span>
                  </div>

                  <h1 className="font-mono text-2xl md:text-4xl font-black uppercase tracking-tight bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                    B35AL VIP ANALYTICS
                  </h1>

                  <p className="mt-1 text-sm md:text-base font-semibold text-yellow-200">
                    Painel profissional do Branco para Betou Double VIP
                  </p>

                  <p className="mt-2 max-w-5xl text-[11px] md:text-xs font-mono uppercase tracking-[0.18em] leading-relaxed text-zinc-500">
                    Semáforo • Cérebro Adaptativo • Lista B35AL • Calculadora •
                    DNA do Branco Duplo • Auditoria • Histórico expandido •
                    Leitura de pressão em tempo real
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:min-w-[620px]">
                <PremiumMiniCard
                  label="Horário"
                  value={fmtTime(currentNow)}
                  detail={fmtDate(currentNow)}
                  accent="blue"
                />

                <PremiumMiniCard
                  label="Conexão"
                  value={
                    status?.connected
                      ? "ONLINE"
                      : status?.connecting
                        ? "CONECTANDO"
                        : "OFFLINE"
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
                  detail={String(brainScore) + "/100 | " + brainMode}
                  accent={brainAccent as any}
                />

                <PremiumMiniCard
                  label="DNA Duplo"
                  value={doubleWhiteDNA.status}
                  detail={"casa " + doubleWhiteDNA.house}
                  accent={getSignalAccent(doubleWhiteDNA.status)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="lg:col-span-8 rounded-[1.5rem] border border-white/10 bg-black/30 p-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-zinc-400">
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                    Fonte: Betou / Double VIP
                  </span>

                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1">
                    Atualização: {REFETCH_INTERVAL / 1000}s
                  </span>

                  <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-yellow-300">
                    Lista ativa:{" "}
                    {activeListItem
                      ? String(
                          activeListItem.projectedHour ?? currentHour ?? 0,
                        ).padStart(2, "0") +
                        ":" +
                        String(activeListItem.minute).padStart(2, "0")
                      : "sem faixa ativa"}
                  </span>

                  <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-white">
                    Ausência atual: {String(currentAbsence)} giros
                  </span>

                  <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-blue-300">
                    Quadrante: {String(currentQuadrant)}
                  </span>
                </div>
              </div>

              <div className="lg:col-span-4 flex flex-wrap items-center justify-start gap-2 rounded-[1.5rem] border border-white/10 bg-black/30 p-3 lg:justify-end">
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

                  <DialogContent className="sm:max-w-[700px] bg-white/[0.022] backdrop-blur-sm border-border shadow-2xl">
                    <DialogHeader>
                      <DialogTitle className="font-mono uppercase tracking-wider text-sm">
                        Terminal do Sistema
                      </DialogTitle>
                    </DialogHeader>

                    <div className="grid gap-6 py-4">
                      <div className="flex gap-2 border-b border-amber-300/10 pb-6">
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
                        <h4 className="text-xs font-semibold font-mono text-zinc-400 uppercase">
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
                          <h4 className="text-xs font-semibold font-mono text-zinc-400 uppercase flex items-center justify-between">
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

                          <div className="font-mono text-[10px] text-zinc-400 whitespace-pre-wrap break-all max-h-40 overflow-y-auto custom-scrollbar">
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

        <div className="mb-5">
          <div className="relative overflow-hidden rounded-[2rem] border border-amber-300/15 bg-white/[0.022] p-5 shadow-[0_0_80px_rgba(251,191,36,0.08),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            >
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle at 12% 0%, rgba(251,191,36,0.18), transparent 30%), radial-gradient(circle at 88% 12%, rgba(245,158,11,0.10), transparent 28%), radial-gradient(circle at 50% 100%, rgba(120,53,15,0.18), transparent 42%)",
                }}
              />

              <div
                className="absolute inset-0 opacity-[0.05]"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(251,191,36,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(251,191,36,0.16) 1px, transparent 1px)",
                  backgroundSize: "42px 42px",
                }}
              />

              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/50 to-transparent" />
            </div>

            <div className="relative z-10">
              <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-amber-200">
                      Oráculo B35
                    </span>

                    <span
                      className={
                        "rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] " +
                        (String(oracleB35.tone) === "green"
                          ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                          : String(oracleB35.tone) === "yellow"
                            ? "border-yellow-400/30 bg-yellow-500/10 text-yellow-200"
                            : String(oracleB35.tone) === "purple"
                              ? "border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200"
                              : String(oracleB35.tone) === "neutral"
                                ? "border-white/15 bg-white/[0.05] text-zinc-300"
                                : "border-blue-400/30 bg-blue-500/10 text-blue-200")
                      }
                    >
                      {oracleB35.badge}
                    </span>
                  </div>

                  <h2 className="mt-3 text-2xl font-black uppercase tracking-tight text-white">
                    {oracleB35.state}
                  </h2>

                  <p className="mt-2 max-w-4xl text-sm leading-relaxed text-zinc-400">
                    {oracleB35.diagnosis}
                  </p>
                </div>

                <div className="rounded-3xl border border-amber-300/10 bg-white/[0.025] p-4 text-right backdrop-blur-sm">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/60">
                    Força do Oráculo
                  </p>

                  <p className="mt-1 text-4xl font-black text-amber-200">
                    {oracleB35.score}%
                  </p>

                  <div className="mt-3 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-amber-300"
                      style={{ width: `${oracleB35.score}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-3 xl:grid-cols-3">
                <div className="rounded-3xl border border-emerald-400/15 bg-emerald-500/[0.035] p-4 backdrop-blur-sm">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300">
                    Validações positivas
                  </p>

                  <div className="mt-3 flex flex-col gap-2">
                    {oracleB35.positives.length > 0 ? (
                      oracleB35.positives.map((item, index) => (
                        <div
                          key={`oracle-positive-${index}`}
                          className="rounded-2xl border border-emerald-400/10 bg-white/[0.025] px-3 py-2 text-xs leading-relaxed text-zinc-300"
                        >
                          ✓ {item}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-zinc-500">
                        Nenhuma validação positiva forte no momento.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-3xl border border-red-400/15 bg-red-500/[0.035] p-4 backdrop-blur-sm">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-red-300">
                    Bloqueios atuais
                  </p>

                  <div className="mt-3 flex flex-col gap-2">
                    {oracleB35.blockers.length > 0 ? (
                      oracleB35.blockers.map((item, index) => (
                        <div
                          key={`oracle-blocker-${index}`}
                          className="rounded-2xl border border-red-400/10 bg-white/[0.025] px-3 py-2 text-xs leading-relaxed text-zinc-300"
                        >
                          × {item}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-zinc-500">
                        Nenhum bloqueio crítico ativo.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-3xl border border-amber-400/15 bg-amber-500/[0.035] p-4 backdrop-blur-sm">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                    Próxima virada
                  </p>

                  <p className="mt-3 text-sm font-bold leading-relaxed text-zinc-200">
                    {oracleB35.nextTrigger}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {oracleB35.validations.slice(0, 5).map((item, index) => (
                      <span
                        key={`oracle-validation-${index}`}
                        className="rounded-full border border-amber-300/10 bg-white/[0.03] px-2.5 py-1 text-[10px] font-bold text-zinc-300"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-5 rounded-[2rem] border border-cyan-400/20 bg-cyan-500/[0.035] p-5 shadow-[0_0_70px_rgba(34,211,238,0.08)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[10px] font-black uppercase tracking-[0.28em] text-cyan-300/80">
                Consciência Profunda do Oráculo
              </div>

              <div className="mt-2 text-2xl font-black uppercase text-white">
                {oracleDeepAnalysis.rotationDNA}
              </div>

              <div className="mt-1 text-xs font-bold uppercase text-cyan-200">
                Mercado: {oracleDeepAnalysis.marketPhase}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-right">
              <div className="text-[9px] uppercase tracking-[0.18em] text-zinc-500">
                Base consultada
              </div>

              <div className="mt-1 text-lg font-black text-white">
                {oracleDeepAnalysis.deepTotal.toLocaleString("pt-BR")}
              </div>

              <div className="text-[9px] text-zinc-500">giros históricos</div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="text-[9px] font-black uppercase tracking-[0.18em] text-zinc-500">
              Leitura atual
            </div>

            <div className="mt-2 text-sm font-bold leading-relaxed text-zinc-200">
              {oracleDeepAnalysis.summary}
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <div className="text-[9px] font-black uppercase tracking-[0.16em] text-zinc-500">
              Por que o Oráculo pensa isso
            </div>

            <div className="mt-2 text-xs leading-relaxed text-zinc-300">
              {oracleDeepAnalysis.decisionExplanation}
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-cyan-400/10 bg-cyan-500/[0.025] p-3">
            <div className="text-[9px] font-black uppercase tracking-[0.16em] text-cyan-300/80">
              O que costuma acontecer depois
            </div>

            <div className="mt-2 text-xs leading-relaxed text-zinc-300">
              {oracleDeepAnalysis.expectedBehavior}
            </div>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="text-[9px] font-black uppercase tracking-[0.16em] text-zinc-500">
                Cenários parecidos
              </div>

              <div className="mt-3 rounded-xl border border-amber-400/15 bg-amber-500/[0.035] p-3">
                <div className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-300">
                  Influência histórica no Oráculo
                </div>

                <div className="mt-1 text-xl font-black text-white">
                  +{oracleB35.historicalInfluence} pontos
                </div>

                <div className="mt-1 text-[10px] leading-relaxed text-zinc-400">
                  Bônus aplicado ao score atual com base nos cenários históricos
                  parecidos.
                </div>
              </div>

              <div className="mt-1 text-xl font-black text-white">
                {oracleDeepAnalysis.historicalMatchCount}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="text-[9px] font-black uppercase tracking-[0.16em] text-zinc-500">
                Similaridade média
              </div>

              <div className="mt-1 text-xl font-black text-white">
                {oracleDeepAnalysis.historicalSimilarity}%
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="text-[9px] font-black uppercase tracking-[0.16em] text-zinc-500">
                Branco nas próximas 6
              </div>

              <div className="mt-1 text-xl font-black text-cyan-300">
                {oracleDeepAnalysis.futureWhiteChance}%
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-2xl border border-emerald-400/15 bg-emerald-500/[0.04] p-4">
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300">
              Parecer do Oráculo
            </div>

            <div className="mt-3 text-sm leading-relaxed text-zinc-200">
              O Oráculo confrontou a base histórica de{" "}
              <strong>
                {oracleDeepAnalysis.deepTotal.toLocaleString("pt-BR")}
              </strong>{" "}
              giros com o comportamento atual de{" "}
              <strong>{oracleDeepAnalysis.liveTotal}</strong> giros.
              {oracleDeepAnalysis.whiteAbundance && (
                <>
                  {" "}
                  O branco está aparecendo acima da média histórica, indicando
                  um mercado em abundância.
                </>
              )}
              {oracleDeepAnalysis.whiteDebt && (
                <>
                  {" "}
                  O branco está abaixo da média histórica, indicando acúmulo de
                  pressão.
                </>
              )}
              {!oracleDeepAnalysis.whiteAbundance &&
                !oracleDeepAnalysis.whiteDebt && (
                  <>
                    {" "}
                    O comportamento atual permanece próximo do histórico
                    esperado.
                  </>
                )}{" "}
              A fase atual da roleta foi classificada como{" "}
              <strong>{oracleDeepAnalysis.rotationDNA}</strong>.
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-500">
                Histórico 50k
              </div>

              <div className="mt-1 text-xl font-black text-white">
                {oracleDeepAnalysis.deepWhitePercent.toFixed(2)}%
              </div>

              <div className="text-[9px] text-zinc-500">
                {oracleDeepAnalysis.deepWhiteTotal.toLocaleString("pt-BR")}{" "}
                brancos
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-500">
                Ao vivo 300
              </div>

              <div className="mt-1 text-xl font-black text-white">
                {oracleDeepAnalysis.liveWhitePercent.toFixed(2)}%
              </div>

              <div className="text-[9px] text-zinc-500">
                {oracleDeepAnalysis.liveWhiteTotal} brancos
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-500">
                Situação do branco
              </div>

              <div className="mt-1 text-sm font-black uppercase text-white">
                {oracleDeepAnalysis.whiteAbundance
                  ? "ABUNDÂNCIA"
                  : oracleDeepAnalysis.whiteDebt
                    ? "DEVENDO"
                    : "DENTRO DA MÉDIA"}
              </div>

              <div className="mt-1 text-[9px] text-zinc-500">
                comparação atual x histórico
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-500">
                Fase da roleta
              </div>

              <div className="mt-1 text-sm font-black uppercase text-cyan-300">
                {oracleDeepAnalysis.rotationDNA}
              </div>

              <div className="mt-1 text-[9px] text-zinc-500">
                ausência atual: {currentAbsence}
              </div>
            </div>
          </div>
        </div>

        <CockpitPremium
          targetTime={cockpitNextTarget?.targetTime ?? "—"}
          targetScore={cockpitTargetScore}
          targetStatus={
            oracleB35Badge === "SEGURAR"
              ? "ORÁCULO EM PROTEÇÃO"
              : oracleB35Badge === "VALIDAÇÃO PREMIUM"
                ? "CONFLUÊNCIA PREMIUM DO BRANCO"
                : oracleB35Badge === "AGUARDAR PUXADOR"
                  ? "RETENÇÃO SEM PUXADOR"
                  : cockpitNextTarget
                    ? `${cockpitTargetAudit.label} • ${
                        cockpitNextTarget.forceLabel ?? cockpitDecision.badge
                      }`
                    : cockpitDecision.badge
          }
          distanceLabel={
            cockpitNextTarget
              ? cockpitNextTarget.distance <= 0
                ? "agora"
                : `${cockpitNextTarget.distance} min`
              : "sem alvo"
          }
          reasons={[
            "Oráculo B35: " + oracleB35.state + " • " + oracleB35.nextTrigger,
            "Score Premium ajustado pelo Oráculo: " +
              String(oracleAdjustedPremiumScore) +
              "%.",
            cockpitTargetAudit.summary,
            ...oracleB35.validations.slice(0, 3),
            ...cockpitTargetConcepts,
          ].slice(0, 8)}
          targetVerdictLabel={
            oracleB35Badge === "SEGURAR"
              ? "ORÁCULO EM PROTEÇÃO"
              : oracleB35Badge === "VALIDAÇÃO PREMIUM"
                ? "CONFLUÊNCIA PREMIUM DO BRANCO"
                : oracleB35Badge === "AGUARDAR PUXADOR"
                  ? "RETENÇÃO SEM PUXADOR"
                  : cockpitTargetVerdict.label
          }
          targetVerdictBadge={
            oracleB35Badge === "SEGURAR"
              ? "ORÁCULO SEGURANDO"
              : oracleB35Badge === "VALIDAÇÃO PREMIUM"
                ? "PREMIUM PELO ORÁCULO"
                : oracleB35Badge === "AGUARDAR PUXADOR"
                  ? "AGUARDAR PUXADOR"
                  : oracleB35Badge === "PREMIUM CONTROLADO"
                    ? "PREMIUM CONTROLADO"
                    : cockpitTargetVerdict.badge
          }
          targetVerdictDetail={
            "Oráculo B35: " +
            oracleB35.diagnosis +
            " Próxima virada: " +
            oracleB35.nextTrigger
          }
          targetVerdictTone={
            oracleB35Badge === "SEGURAR"
              ? "red"
              : oracleB35Badge === "VALIDAÇÃO PREMIUM"
                ? "green"
                : oracleB35Badge === "AGUARDAR PUXADOR"
                  ? "blue"
                  : oracleB35Badge === "PREMIUM CONTROLADO"
                    ? "yellow"
                    : (cockpitTargetVerdict.tone as any)
          }
          targetAuditLabel={cockpitTargetAudit.label}
          targetAuditWindow="Casa 0 / G1 / G2 / Casa 3 = RED"
          targetAuditHouse={cockpitTargetAudit.house}
          targetPullers={confidencePullers3h}
          targetAbsenceCurrent={currentAbsence}
          targetAbsenceAverage={Math.round(toNumber(stats?.averageGap, 0))}
          targetAbsenceMax={toNumber(stats?.maxAbsence, 0)}
          targetAbsenceLabel={
            currentAbsence >= Math.round(toNumber(stats?.averageGap, 0) * 2)
              ? "DEVENDO BRANCO"
              : currentAbsence >=
                  Math.round(toNumber(stats?.averageGap, 0) * 1.4)
                ? "Pressão de ausência"
                : "Ausência normal"
          }
          targetPostWhiteLabel={
            cockpitTargetAudit.status === "green"
              ? "Pós-branco vivo"
              : "Pós-branco em observação"
          }
          targetPostWhiteDetail={
            cockpitTargetAudit.status === "green"
              ? "Branco confirmou. Manter contexto vivo por até 3 casas, somente se puxador 3h e confluência voltarem."
              : "Se confirmar branco, o alvo não zera imediatamente. O contexto pode seguir vivo por até 3 casas com confirmação."
          }
          targetAuditResults={cockpitAuditLastResults}
          targetSignalHouseResults={cockpitSignalHouseResults}
          targetSignalActive={Boolean(activeGreenSignal?.active)}
          targetDecisionEngine={{
            label: "Decision Engine V6",
            value:
              cockpitRedPressureGuard.active &&
              cockpitPanelScore < 85 &&
              confidencePullers3h.length === 0
                ? Math.min(cockpitPanelScore, 49)
                : cockpitPanelScore,
            status:
              cockpitRedPressureGuard.active &&
              cockpitPanelScore < 85 &&
              confidencePullers3h.length === 0
                ? "DEFESA EM PROTEÇÃO"
                : cockpitRedPressureGuard.active &&
                    cockpitPanelScore >= 85 &&
                    confidencePullers3h.length > 0
                  ? "PREMIUM CONTROLADO"
                  : cockpitDecision.badge,
            detail:
              cockpitRedPressureGuard.active &&
              cockpitPanelScore < 85 &&
              confidencePullers3h.length === 0
                ? "Decision Engine V6 travou a validação. Muitos RED recentes; não autorizar G1 nem alvo colado sem score premium e puxador real 3h."
                : cockpitRedPressureGuard.active &&
                    cockpitPanelScore >= 85 &&
                    confidencePullers3h.length > 0
                  ? "Modo defensivo ativo, mas o alvo tem score premium e puxador real 3h. A defesa não bloqueia; apenas exige validação com controle máximo até G2."
                  : cockpitDecision.detail,
            tone:
              cockpitRedPressureGuard.active &&
              cockpitPanelScore < 85 &&
              confidencePullers3h.length === 0
                ? "red"
                : cockpitPanelScore >= 85
                  ? "green"
                  : cockpitPanelScore >= 75
                    ? "yellow"
                    : cockpitPanelScore >= 50
                      ? "blue"
                      : "red",
          }}
          targetAdaptiveEngine={{
            label: "Cérebro Adaptativo",
            value: adaptiveBrain.finalScore,
            status: brainStatusLabel,
            detail:
              "Confiança " +
              String(Math.round(adaptiveBrain.confidence)) +
              "% • " +
              String(brainMode) +
              " • " +
              String(brainMarketMode),
            tone:
              adaptiveBrain.finalScore >= 85
                ? "green"
                : adaptiveBrain.finalScore >= 75
                  ? "yellow"
                  : adaptiveBrain.finalScore >= 50
                    ? "blue"
                    : "red",
          }}
          confidence={adaptiveBrain.confidence}
          brainScore={adaptiveBrain.finalScore}
          panelScore={cockpitPanelScore}
          confidencePullers={confidencePullers3h}
          consensus={[
            { label: "Painel", value: cockpitPanelScore },
            { label: "Cérebro IA", value: adaptiveBrain.finalScore },
            { label: "Confiança IA", value: adaptiveBrain.confidence },
            { label: "Lista", value: listDecisionScore },
            {
              label: "Score Final",
              value: deepAdjustedWhiteDecision.finalScore,
            },
            { label: "Branco Duplo", value: doubleWhiteOperationalScore },
          ]}
          postWhiteCard={postWhiteCockpitCard}
          alertBadge={criticalWindowAlert.badge}
          alertTitle={criticalWindowAlert.title}
          alertDetail={criticalWindowAlert.detail}
          alertTarget={criticalWindowAlert.target}
          alertAction={criticalWindowAlert.action}
          alertProgress={criticalWindowAlert.progress}
        />
        <div className="mb-5">
          <MarketDNA
            flow={cockpitPanelScore}
            pressure={adaptiveBrain.confidence}
            rhythm={brainScore}
            aggression={absenceScore}
            whiteProbability={white3Strength}
            heatItems={whiteHourlyFullRows.map((row) => ({
              label: row.hour,
              value: row.totalWhites,
              detail:
                row.hour +
                " | brancos: " +
                row.totalWhites +
                " | minutos: " +
                row.whiteMinutes.slice(0, 8).join(", "),
            }))}
            radarPoints={[
              { label: "Ausência", value: absenceScore },
              { label: "Pressão", value: cockpitPanelScore },
              { label: "Branco Duplo", value: doubleWhiteOperationalScore },
              { label: "Pós-Branco", value: doubleWhiteHistoricalScore },
              { label: "Histórico", value: white3Strength },
              { label: "DNA", value: brainScore },
            ]}
          />
        </div>

        <div className="mb-5">
          <HistoricalIntelligence
            currentHour={whiteHourlyHistoricalComparison.currentHour}
            currentWhites={whiteHourlyHistoricalComparison.currentWhites}
            previousAverageWhites={
              whiteHourlyHistoricalComparison.previousAverageWhites
            }
            previousMaxWhites={
              whiteHourlyHistoricalComparison.previousMaxWhites
            }
            previousMinWhites={
              whiteHourlyHistoricalComparison.previousMinWhites
            }
            status={whiteHourlyHistoricalComparison.status}
            message={whiteHourlyHistoricalComparison.message}
          />
        </div>

        <div className="mb-5">
          <BrainPanel
            mode={adaptiveBrain.label}
            market={brainMarketMode}
            score={adaptiveBrain.finalScore}
            confidence={adaptiveBrain.confidence}
            reasons={
              adaptiveBrain.reasons.length > 0
                ? adaptiveBrain.reasons
                : analysisReasons.slice(0, 6)
            }
          />
        </div>

        <div className="mb-5">
          <BrainDecisionPanel
            verdict={adaptiveBrain.label}
            score={adaptiveBrain.finalScore}
            confidence={adaptiveBrain.confidence}
            reasons={adaptiveBrain.reasons.map((reason) => ({
              label: reason.split(":")[0],
              value:
                Number(reason.split(":")[1]?.replace("/100", "").trim()) || 0,
            }))}
          />
        </div>

        <div className="mb-5">
          <BrainWeightsPanel
            weights={(() => {
              const s = (stats as any) ?? {};

              const byHour = Array.isArray(s.byHour) ? s.byHour : [];
              const byMinute = Array.isArray(s.byMinute) ? s.byMinute : [];

              const overall = Number(s.overallWhitePercent ?? 0);
              const absence = Number(s.currentAbsence ?? 0);
              const averageGap = Number(s.averageGap ?? 0);
              const totalSpins = Number(s.totalSpins ?? 0);
              const whiteCount = Number(s.whiteCount ?? 0);

              const now = new Date();
              const currentHourLisbon = Number(formatHourKey(now).replace("h", ""));
              const currentMinuteLisbon = Number(formatMinuteKey(now));

              const currentHour = byHour.find(
                (x: any) => Number(x.bucket) === currentHourLisbon,
              );
              const currentMinute = byMinute.find(
                (x: any) => Number(x.bucket) === currentMinuteLisbon,
              );

              const hotHour = [...byHour].sort(
                (a: any, b: any) =>
                  Number(b.whitePercent ?? 0) - Number(a.whitePercent ?? 0),
              )[0];

              const hotMinute = [...byMinute].sort(
                (a: any, b: any) =>
                  Number(b.whitePercent ?? 0) - Number(a.whitePercent ?? 0),
              )[0];

              const raw = {
                hour: Math.max(1, Number(currentHour?.whitePercent ?? overall)),
                minute: Math.max(
                  1,
                  Number(currentMinute?.whitePercent ?? overall),
                ),
                absence: Math.max(
                  1,
                  averageGap > 0 ? (absence / averageGap) * 20 : 1,
                ),
                pressure: Math.max(
                  1,
                  Number(s.last100?.whitePercent ?? overall),
                ),
                dna: Math.max(1, Number(hotMinute?.whitePercent ?? overall)),
                doubleWhite: Math.max(
                  1,
                  Number(s.last300?.whiteCount ?? 0) / 2,
                ),
                postWhite: Math.max(1, Number(s.last100?.whiteCount ?? 0)),
                pullers: Math.max(1, Number(hotHour?.whitePercent ?? overall)),
                history: Math.max(
                  1,
                  Math.min(25, totalSpins / 1000 + whiteCount / 200),
                ),
              };

              const total =
                raw.hour +
                raw.minute +
                raw.absence +
                raw.pressure +
                raw.dna +
                raw.doubleWhite +
                raw.postWhite +
                raw.pullers +
                raw.history;

              const weights = {
                hour: Math.round((raw.hour / total) * 100),
                minute: Math.round((raw.minute / total) * 100),
                absence: Math.round((raw.absence / total) * 100),
                pressure: Math.round((raw.pressure / total) * 100),
                dna: Math.round((raw.dna / total) * 100),
                doubleWhite: Math.round((raw.doubleWhite / total) * 100),
                postWhite: Math.round((raw.postWhite / total) * 100),
                pullers: Math.round((raw.pullers / total) * 100),
                history: Math.round((raw.history / total) * 100),
              };

              const diff =
                100 -
                (weights.hour +
                  weights.minute +
                  weights.absence +
                  weights.pressure +
                  weights.dna +
                  weights.doubleWhite +
                  weights.postWhite +
                  weights.pullers +
                  weights.history);

              weights.history += diff;

              return [
                { label: "Hora", value: weights.hour },
                { label: "Minuto", value: weights.minute },
                { label: "Ausência", value: weights.absence },
                { label: "Pressão", value: weights.pressure },
                { label: "DNA", value: weights.dna },
                { label: "Branco Duplo", value: weights.doubleWhite },
                { label: "Pós-Branco", value: weights.postWhite },
                { label: "Puxadores", value: weights.pullers },
                { label: "Histórico", value: weights.history },
              ];
            })()}
          />
        </div>

        <div className="mb-5">
          <BrainLearningPanel
            learned={adaptiveLearning.learned}
            corrected={adaptiveLearning.corrected}
            notes={adaptiveLearning.notes}
          />
        </div>

        <div className="mb-5">
          <AuditTimeline
            events={greenAuditPanelRows.map((row) => {
              const auditStatus =
                row.statusType === "green" ||
                row.statusType === "g1" ||
                row.statusType === "red" ||
                row.statusType === "pending"
                  ? row.statusType
                  : "pending";

              return {
                id: row.key,
                time: row.targetLabel,
                status: auditStatus,
                label: row.statusLabel,
                score: row.score,
                reason: row.reason,
              };
            })}
          />
        </div>

        <div className="mb-5">
          <WhiteTimeline
            whites={[...recentWhiteSpins]
              .slice(-12)
              .reverse()
              .map((white, index, list) => {
                const previousWhite = list[index + 1] ?? null;

                const whiteTime = new Date(white.createdAt).getTime();
                const previousTime = previousWhite
                  ? new Date(previousWhite.createdAt).getTime()
                  : whiteTime;

                const gapMinutes = previousWhite
                  ? Math.max(0, Math.round((whiteTime - previousTime) / 60000))
                  : 0;

                const currentIndex = sortedBrainSpins.findIndex(
                  (spin) => spin.id === white.id,
                );

                const previousIndex = previousWhite
                  ? sortedBrainSpins.findIndex(
                      (spin) => spin.id === previousWhite.id,
                    )
                  : currentIndex;

                const spinsSincePrevious =
                  previousWhite && currentIndex >= 0 && previousIndex >= 0
                    ? Math.abs(currentIndex - previousIndex)
                    : 0;

                return {
                  id: String(white.id ?? index),
                  time: fmtTime(white.createdAt),
                  gapMinutes,
                  spinsSincePrevious,
                  latest: index === 0,
                };
              })}
          />
        </div>

        <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Card className="xl:col-span-12 relative overflow-hidden rounded-[2rem] border-yellow-500/25 bg-[#050505]/95 shadow-[0_0_70px_rgba(234,179,8,0.12)]">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(234,179,8,0.16),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(59,130,246,0.08),transparent_28%)]" />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-yellow-400/70 to-transparent" />

            <CardHeader className="relative z-10 pb-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-yellow-300">
                      Calculadora B35AL
                    </span>

                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      Ranking em tempo real
                    </span>
                  </div>

                  <CardTitle className="text-xl font-black text-yellow-100">
                    🧮 Top Alvos da Calculadora do Branco
                  </CardTitle>

                  <p className="mt-1 text-xs text-zinc-400">
                    Fila premium dos melhores horários calculados por lista,
                    puxadores, distância e score.
                  </p>
                </div>

                <div className="flex flex-col items-start gap-2 md:items-end">
                  <div className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-xs font-black text-yellow-200">
                    {calculatorTargetRowsForPanel.length} alvos ativos
                  </div>

                  {calculatorTargetRowsForPanel[0] ? (
                    <div className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-green-300">
                      Próximo: {calculatorTargetRowsForPanel[0].targetTime} •{" "}
                      {calculatorTargetRowsForPanel[0].score}%
                    </div>
                  ) : null}
                </div>
              </div>
            </CardHeader>

            <CardContent className="relative z-10">
              {calculatorTargetRowsForPanel.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {calculatorTargetRowsForPanel.map((target) => {
                    const isMainTarget = target.rank === 1;
                    const isActiveTarget =
                      target.statusLabel === "AGORA" ||
                      target.statusLabel === "ATIVO";
                    const isWaitingTarget = target.statusLabel === "AGUARDANDO";

                    return (
                      <div
                        key={target.key}
                        className={
                          "relative overflow-hidden rounded-2xl border p-3 shadow-inner transition " +
                          (isMainTarget
                            ? "border-yellow-400/45 bg-yellow-500/10 shadow-[0_0_35px_rgba(234,179,8,0.14)]"
                            : isActiveTarget
                              ? "border-green-500/35 bg-green-500/10"
                              : isWaitingTarget
                                ? "border-yellow-500/20 bg-black/35"
                                : "border-white/10 bg-black/25")
                        }
                      >
                        {isMainTarget ? (
                          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-yellow-300/80 to-transparent" />
                        ) : null}

                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <div
                                className={
                                  "flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-black " +
                                  (isMainTarget
                                    ? "border-yellow-400/50 bg-yellow-500/15 text-yellow-200"
                                    : "border-white/10 bg-white/[0.04] text-zinc-300")
                                }
                              >
                                #{target.rank}
                              </div>

                              <div>
                                <div className="text-[10px] font-black uppercase tracking-wide text-zinc-500">
                                  {isMainTarget
                                    ? "Próximo alvo"
                                    : "Alvo calculado"}
                                </div>

                                <div className="text-[11px] font-black uppercase tracking-wide text-yellow-500/80">
                                  {target.statusLabel}
                                </div>
                              </div>
                            </div>

                            <div className="mt-3 font-mono text-3xl font-black text-white">
                              {target.targetTime}
                            </div>

                            <div className="mt-1 text-xs text-zinc-400">
                              Distância:{" "}
                              {target.distance === 999
                                ? "—"
                                : target.distance <= 0
                                  ? "agora"
                                  : String(target.distance) + " min"}
                            </div>
                          </div>

                          <div className="text-right">
                            <div
                              className={
                                "font-mono text-3xl font-black " +
                                (target.score >= 80
                                  ? "text-yellow-200"
                                  : target.score >= 68
                                    ? "text-green-300"
                                    : "text-zinc-300")
                              }
                            >
                              {target.score}%
                            </div>

                            <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                              {target.forceLabel}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <span
                            className={
                              "rounded-full border px-2 py-1 text-[10px] font-black uppercase tracking-wide " +
                              (isActiveTarget
                                ? "border-green-500/35 bg-green-500/10 text-green-300"
                                : isWaitingTarget
                                  ? "border-yellow-500/30 bg-yellow-500/10 text-yellow-300"
                                  : "border-blue-500/25 bg-blue-500/10 text-blue-300")
                            }
                          >
                            {target.statusLabel}
                          </span>

                          {target.inMentorList ? (
                            <span className="rounded-full border border-green-500/30 bg-green-500/10 px-2 py-1 text-[10px] font-black text-green-300">
                              LISTA
                            </span>
                          ) : null}

                          {target.hasPuller ? (
                            <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-[10px] font-black text-blue-300">
                              PUXADOR
                            </span>
                          ) : null}
                        </div>

                        {target.reasons.length > 0 ? (
                          <div className="mt-3 space-y-1 border-t border-white/10 pt-2">
                            {target.reasons.map((reason, reasonIndex) => (
                              <div
                                key={
                                  String(target.key) +
                                  "-reason-" +
                                  String(reasonIndex)
                                }
                                className="text-[11px] leading-relaxed text-zinc-400"
                              >
                                • {String(reason)}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-zinc-800 bg-black/30 p-4 text-sm text-zinc-400">
                  Nenhum alvo forte no momento. O Cérebro do Branco segue
                  monitorando ausência, puxadores, brancos recentes, quadrantes
                  e horários da lista.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        {/* COCKPIT PRINCIPAL V6 ENTRA AQUI */}

        <Card className="mb-5 overflow-hidden rounded-[2rem] border border-yellow-500/25 bg-[#050505]/95 shadow-[0_0_60px_rgba(234,179,8,0.12)]">
          <CardContent className="p-4 md:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className={
                      "rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest " +
                      cockpitDecision.borderClass +
                      " " +
                      cockpitDecision.bgClass +
                      " " +
                      cockpitDecision.textClass
                    }
                  >
                    {cockpitDecision.badge}
                  </span>

                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Cockpit Principal V6
                  </span>
                </div>

                <div
                  className={
                    "text-2xl md:text-3xl font-black uppercase tracking-tight " +
                    cockpitDecision.textClass
                  }
                >
                  🧠 {cockpitDecision.label}
                </div>

                <p className="mt-2 max-w-3xl text-sm text-zinc-400">
                  {cockpitDecision.detail}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:min-w-[620px]">
                <div className="rounded-2xl border border-yellow-500/25 bg-yellow-500/10 p-3">
                  <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                    Próximo alvo
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-yellow-200">
                    {cockpitNextTarget ? cockpitNextTarget.targetTime : "—"}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {cockpitNextTarget
                      ? cockpitTargetDistance <= 0
                        ? "agora"
                        : String(cockpitTargetDistance) + " min"
                      : "sem alvo"}
                  </div>
                </div>

                <div className="rounded-2xl border border-green-500/25 bg-green-500/10 p-3">
                  <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                    Score alvo
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-green-300">
                    {cockpitNextTarget ? String(cockpitTargetScore) + "%" : "—"}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {cockpitNextTarget
                      ? cockpitNextTarget.forceLabel
                      : "aguardando"}
                  </div>
                </div>

                <div className="rounded-2xl border border-blue-500/25 bg-blue-500/10 p-3">
                  <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                    Cérebro
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-blue-300">
                    {brainScore}/100
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {brainStatusLabel}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                  <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                    Ausência
                  </div>
                  <div className="mt-1 font-mono text-xl font-black text-white">
                    {currentAbsence}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    giros sem branco
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className={"h-full rounded-full " + cockpitDecision.barClass}
                style={{
                  width:
                    String(Math.max(0, Math.min(100, cockpitPanelScore))) + "%",
                }}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="mb-5 overflow-hidden rounded-[2rem] border border-green-500/20 bg-[#050505]/95 shadow-[0_0_60px_rgba(34,197,94,0.10)]">
          <CardContent className="p-4 md:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-green-300">
                    Auditoria V6
                  </span>

                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Green • G1 • Red ee� Pendente
                  </span>
                </div>

                <div className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white">
                  ✅ Auditoria de Performance
                </div>

                <p className="mt-2 max-w-3xl text-sm text-zinc-400">
                  Validação dos sinais do B35AL VIP com leitura de acerto, G1,
                  reds e janelas pendentes.
                </p>
              </div>

              <div className="rounded-[2rem] border border-green-500/25 bg-green-500/10 p-4 text-center xl:min-w-[170px]">
                <div className="text-[10px] font-black uppercase tracking-widest text-green-300">
                  Taxa auditada
                </div>

                <div className="mt-1 font-mono text-5xl font-black text-white">
                  {greenAuditWinRate}%
                </div>

                <div className="text-xs text-zinc-400">
                  {greenAuditClosedTotal} sinais fechados
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-5">
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                  Total
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-white">
                  {greenAuditTotal}
                </div>
                <div className="text-[11px] text-zinc-400">
                  sinais auditados
                </div>
              </div>

              <div className="rounded-2xl border border-green-500/25 bg-green-500/10 p-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                  Green
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-green-300">
                  {greenAuditGreenCount}
                </div>
                <div className="text-[11px] text-zinc-400">seco</div>
              </div>

              <div className="rounded-2xl border border-yellow-500/25 bg-yellow-500/10 p-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                  Green G1
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-yellow-300">
                  {greenAuditG1Count}
                </div>
                <div className="text-[11px] text-zinc-400">recuperação</div>
              </div>

              <div className="rounded-2xl border border-red-500/25 bg-red-500/10 p-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                  Red
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-red-300">
                  {greenAuditRedCount}
                </div>
                <div className="text-[11px] text-zinc-400">perdas</div>
              </div>

              <div className="rounded-2xl border border-blue-500/25 bg-blue-500/10 p-3">
                <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                  Pendente
                </div>
                <div className="mt-1 font-mono text-2xl font-black text-blue-300">
                  {greenAuditPendingCount}
                </div>
                <div className="text-[11px] text-zinc-400">em validação</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-[0.8fr_1.2fr]">
              <div className="rounded-[1.5rem] border border-white/10 bg-black/30 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                      Sinal ativo
                    </div>

                    <div className="text-lg font-black text-white">
                      {currentGreenValidation.active
                        ? "Validação em andamento"
                        : "Sem verde ativo"}
                    </div>
                  </div>

                  <span
                    className={
                      "rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest " +
                      (currentGreenValidation.active
                        ? "border-green-500/30 bg-green-500/10 text-green-300"
                        : "border-white/10 bg-white/[0.04] text-zinc-400")
                    }
                  >
                    {currentGreenValidation.active ? "ATIVO" : "OFF"}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
                    <div className="text-[10px] font-black uppercase text-zinc-500">
                      Casa atual
                    </div>
                    <div className="mt-1 font-mono text-xl font-black text-white">
                      {currentGreenValidation.currentHouse}
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
                    <div className="text-[10px] font-black uppercase text-zinc-500">
                      Faltam
                    </div>
                    <div className="mt-1 font-mono text-xl font-black text-white">
                      {currentGreenValidation.housesLeft}
                    </div>
                  </div>
                </div>

                <div className="mt-3 text-xs leading-relaxed text-zinc-400">
                  {currentGreenValidation.status}
                </div>
              </div>

              <div className="rounded-[1.5rem] border border-white/10 bg-black/30 p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                      Últimos sinais auditados
                    </div>

                    <div className="text-sm font-semibold text-zinc-300">
                      Amostra recente do desempenho operacional.
                    </div>
                  </div>

                  <div className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                    Top {greenAuditPanelRows.length}
                  </div>
                </div>

                {greenAuditPanelRows.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {greenAuditPanelRows.map((audit) => (
                      <div
                        key={audit.key}
                        className="rounded-2xl border border-white/10 bg-white/[0.03] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                              Alvo #{audit.rank}
                            </div>

                            <div className="mt-1 font-mono text-xl font-black text-white">
                              {audit.targetLabel}
                            </div>
                          </div>

                          <span
                            className={
                              "rounded-full border px-2 py-1 text-[10px] font-black uppercase tracking-wide " +
                              audit.statusClass
                            }
                          >
                            {audit.statusLabel}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                          <div className="truncate text-[11px] text-zinc-400">
                            {audit.reason}
                          </div>

                          <div className="font-mono text-xs font-black text-yellow-200">
                            {audit.score > 0 ? String(audit.score) + "%" : "—"}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-zinc-400">
                    Ainda não há sinais auditados suficientes. O painel vai
                    preencher esta área conforme os sinais forem validados.
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="mb-5 overflow-hidden rounded-[2rem] border border-yellow-500/30 bg-gradient-to-br from-[#12100a] via-[#070707] to-[#030303] shadow-[0_0_65px_rgba(234,179,8,0.14)]">
          <CardContent className="p-4 md:p-5">
            <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_0.9fr] gap-4">
              <div
                className={
                  "rounded-3xl border p-5 " + getSemaphoreClass(panelScore)
                }
              >
                <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                  <div className="max-w-4xl">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span
                        className={
                          "rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest " +
                          cockpitDecision.borderClass +
                          " " +
                          cockpitDecision.bgClass +
                          " " +
                          cockpitDecision.textClass
                        }
                      >
                        {cockpitDecision.badge}
                      </span>

                      <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-yellow-300">
                        Decision Engine V6
                      </span>

                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                        Semáforo + Cérebro + Calculadora
                      </span>
                    </div>

                    <div
                      className={
                        "font-mono text-3xl md:text-5xl font-black uppercase tracking-tight " +
                        cockpitDecision.textClass
                      }
                    >
                      {getSemaphoreEmoji(panelScore)} {cockpitDecision.label}
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                      {cockpitDecision.detail}
                    </p>

                    <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                      {getMarketTemperature(panelScore)}. O motor cruza
                      ausência, frequência, Lista B35AL, puxadores pré-branco,
                      quadrante, mercado atual, auditoria de verdes, DNA
                      pós-branco e ranking da calculadora.
                    </p>

                    <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
                      <div className="rounded-2xl border border-yellow-500/25 bg-yellow-500/10 p-3">
                        <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                          Próximo alvo
                        </div>

                        <div className="mt-1 font-mono text-xl font-black text-yellow-200">
                          {cockpitNextTarget
                            ? cockpitNextTarget.targetTime
                            : "—"}
                        </div>

                        <div className="text-[11px] text-zinc-400">
                          {cockpitNextTarget
                            ? cockpitTargetDistance <= 0
                              ? "janela ativa"
                              : String(cockpitTargetDistance) + " min"
                            : "sem alvo"}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-green-500/25 bg-green-500/10 p-3">
                        <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                          Score alvo
                        </div>

                        <div className="mt-1 font-mono text-xl font-black text-green-300">
                          {cockpitNextTarget
                            ? String(cockpitTargetScore) + "%"
                            : "—"}
                        </div>

                        <div className="text-[11px] text-zinc-400">
                          {cockpitNextTarget
                            ? cockpitNextTarget.forceLabel
                            : "aguardando"}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-blue-500/25 bg-blue-500/10 p-3">
                        <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                          Cérebro
                        </div>

                        <div className="mt-1 font-mono text-xl font-black text-blue-300">
                          {brainScore}/100
                        </div>

                        <div className="text-[11px] text-zinc-400">
                          {brainStatusLabel}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                        <div className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                          Ausência
                        </div>

                        <div className="mt-1 font-mono text-xl font-black text-white">
                          {currentAbsence}
                        </div>

                        <div className="text-[11px] text-zinc-400">
                          giros sem branco
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[2rem] border border-white/15 bg-black/35 p-5 text-center xl:min-w-[210px]">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                      Índice B35AL
                    </div>

                    <div className="mt-1 font-mono text-6xl font-black text-white">
                      {panelScore}
                    </div>

                    <div className="text-xs text-zinc-400">/100</div>

                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={
                          "h-full rounded-full " + cockpitDecision.barClass
                        }
                        style={{
                          width:
                            String(Math.max(0, Math.min(100, panelScore))) +
                            "%",
                        }}
                      />
                    </div>

                    <div
                      className={
                        "mt-3 text-xs font-black uppercase tracking-widest " +
                        cockpitDecision.textClass
                      }
                    >
                      {getSemaphoreLabel(panelScore)}
                    </div>
                  </div>
                </div>

                {nextHotMinute && nextHotMinute.distance <= 5 && (
                  <div
                    className={
                      "mt-5 rounded-3xl border p-4 shadow-[0_0_45px_rgba(234,179,8,0.20)] animate-pulse " +
                      (nextHotMinute.status === "ATIVO AGORA"
                        ? "border-green-500/45 bg-green-500/15"
                        : "border-yellow-500/45 bg-yellow-500/15")
                    }
                  >
                    <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                      <div>
                        <div
                          className={
                            "text-[10px] font-mono uppercase tracking-[0.28em] " +
                            (nextHotMinute.status === "ATIVO AGORA"
                              ? "text-green-300"
                              : "text-yellow-300")
                          }
                        >
                          Alerta do Minuto Quente
                        </div>

                        <div className="mt-1 text-2xl md:text-3xl font-black font-mono text-white uppercase">
                          🔥 {nextHotMinute.status} — {nextHotMinute.label}
                        </div>

                        <div className="mt-1 text-xs text-zinc-400 leading-relaxed">
                          Próximo minuto quente detectado pelo radar da base
                          histórica. Faltam{" "}
                          <span className="text-yellow-300 font-black">
                            {nextHotMinute.distance}
                          </span>{" "}
                          min • Score{" "}
                          <span className="text-white font-black">
                            {nextHotMinute.score}/100
                          </span>{" "}
                          • Hora{" "}
                          <span className="text-blue-300 font-black">
                            {String(nextHotMinute.hour).padStart(2, "0")}h
                          </span>
                        </div>

                        <div className="mt-2 text-[10px] text-zinc-400 leading-relaxed">
                          Atenção: este alerta não é entrada automática. Ele
                          destaca a janela quente para cruzar com DNA do Branco,
                          Lista B35AL, puxadores e Cérebro Adaptativo.
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
                        <PremiumMiniCard
                          label="Alvo quente"
                          value={nextHotMinute.label}
                          detail={
                            nextHotMinute.status +
                            " | faltam " +
                            String(nextHotMinute.distance) +
                            " min"
                          }
                          accent={nextHotMinute.accent}
                        />

                        <PremiumMiniCard
                          label="Score minuto"
                          value={String(nextHotMinute.score) + "/100"}
                          detail="força do minuto"
                          accent={
                            nextHotMinute.score >= 75
                              ? "green"
                              : nextHotMinute.score >= 55
                                ? "gold"
                                : "default"
                          }
                        />

                        <PremiumMiniCard
                          label="Brancos"
                          value={fmtNumber(nextHotMinute.whites)}
                          detail={
                            "taxa " + fmtPercent(nextHotMinute.whitePercent, 1)
                          }
                          accent="white"
                        />

                        <PremiumMiniCard
                          label="Hora"
                          value={
                            String(nextHotMinute.hour).padStart(2, "0") + "h"
                          }
                          detail={
                            "score hora " +
                            String(nextHotMinute.hourScore) +
                            "/100"
                          }
                          accent={
                            nextHotMinute.hourStatus === "FORTE"
                              ? "green"
                              : nextHotMinute.hourStatus === "BOM"
                                ? "blue"
                                : "gold"
                          }
                        />
                      </div>
                    </div>
                  </div>
                )}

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

                        <div className="mt-1 text-xs text-zinc-400">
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
                  <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                    <div className="xl:max-w-[430px]">
                      <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-blue-300">
                        Cérebro Adaptativo
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        🧠 {brainStatusLabel}
                      </div>

                      <div className="mt-1 text-xs text-zinc-400 leading-relaxed">
                        Modo:{" "}
                        <span className="text-yellow-300">{brainMode}</span> •
                        Mercado:{" "}
                        <span className="text-blue-300">{brainMarketMode}</span>
                      </div>

                      <div className="mt-2 text-[11px] text-zinc-400 leading-relaxed">
                        {brainShouldHold
                          ? "O cérebro está segurando porque a confirmação recente ainda está fraca."
                          : brainShouldRelaxRules
                            ? "O cérebro autorizou flexibilizar porque o mercado mudou e existe confluência adaptativa."
                            : "O cérebro está influenciando o semáforo sem soltar verde falso."}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 w-full xl:max-w-[760px]">
                      <PremiumMiniCard
                        label="Cérebro"
                        value={String(brainScore) + "/100"}
                        detail="leitura adaptativa"
                        accent={brainAccent as any}
                      />

                      <PremiumMiniCard
                        label="Confiança"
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
                        🎯 {b35alLiveSignal.status}
                      </div>

                      <div className="mt-1 text-xs text-zinc-400 leading-relaxed">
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

                      <div className="mt-2 text-[11px] text-zinc-400 leading-relaxed">
                        {b35alLiveSignal.result}
                      </div>

                      <div className="mt-2 text-[10px] text-zinc-400 leading-relaxed">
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
                        DNA do Branco Duplo - Pos-Branco 3000
                      </div>

                      <div className="mt-1 text-2xl font-black font-mono text-white uppercase">
                        ⚪ {doubleWhiteDNA.status}
                      </div>

                      <div className="mt-1 text-xs text-zinc-400 leading-relaxed">
                        Ultimo branco:{" "}
                        <span className="text-white">
                          {doubleWhiteDNA.lastWhiteTime}
                        </span>{" "}
                        • Casa pós-branco:{" "}
                        <span className="text-yellow-300">
                          {doubleWhiteDNA.house}
                        </span>{" "}
                        • {doubleWhiteDNA.title}
                      </div>

                      <div className="mt-2 text-[11px] text-zinc-400 leading-relaxed">
                        {doubleWhiteDNA.decision}
                      </div>

                      <div className="mt-2 text-[10px] text-zinc-400 leading-relaxed">
                        Analisa branco duplo imediato e retorno até 4 casas,
                        usando Histórico 3000, últimos 300 giros, puxadores 3h,
                        Lista B35AL, Calculadora e Cérebro Adaptativo.
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 min-w-[280px]">
                      <PremiumMiniCard
                        label="Score Operacional"
                        value={
                          String(
                            doubleWhiteDNA.operationalScore ??
                              doubleWhiteDNA.score,
                          ) + "/100"
                        }
                        detail={doubleWhiteDNA.status}
                        accent={getSignalAccent(doubleWhiteDNA.status)}
                      />

                      <PremiumMiniCard
                        label="Confiança"
                        value={String(doubleWhiteDNA.confidence) + "/100"}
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
                        label="Puxador Principal"
                        value={doubleWhiteDNA.puller}
                        detail="mais forte nas 3h"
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
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[10px] text-zinc-400"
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
                      className="rounded-2xl border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-zinc-400"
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
                  label="Modo cérebro"
                  value={brainMode}
                  detail={brainStatusLabel}
                  accent={brainAccent as any}
                />

                <PremiumMiniCard
                  label="Mercado"
                  value={brainMarketMode}
                  detail={String(brainConfidence) + "/100 confiança"}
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
                  label="Puxadores 3h"
                  value={fmtNumber(relevantPullers.length)}
                  detail={
                    fmtNumber(supporterPullers.length) + " apoios/contextos"
                  }
                  accent="green"
                />

                <PremiumMiniCard
                  label="Painel visual"
                  value={
                    fmtNumber(loadedPanelHistoryTotal) +
                    "/" +
                    fmtNumber(LIVE_PANEL_DISPLAY_LIMIT)
                  }
                  detail="renderizacao leve"
                  accent="gold"
                />

                <PremiumMiniCard
                  label="Cérebro 3000"
                  value={
                    fmtNumber(loadedBrainHistoryTotal) +
                    "/" +
                    fmtNumber(LIVE_BRAIN_HISTORY_LIMIT)
                  }
                  detail={
                    loadedBrainHistoryTotal >= LIVE_BRAIN_HISTORY_LIMIT
                      ? "3000 carregado"
                      : loadedBrainHistoryTotal > 0
                        ? "base 3000 em formação | faltam " +
                          fmtNumber(
                            Math.max(
                              0,
                              LIVE_BRAIN_HISTORY_LIMIT -
                                loadedBrainHistoryTotal,
                            ),
                          )
                        : "aguardando Histórico"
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

        <Card className="rounded-3xl border-yellow-500/20 bg-gradient-to-br from-zinc-950 via-zinc-950 to-yellow-950/20 shadow-sm">
          <CardHeader>
            <SectionTitle
              icon={Brain}
              title="Cérebro Profundo IA"
              subtitle="Histórico geral ampliado para estudo profundo do branco sem pesar o painel."
            />
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-yellow-300">
                  Histórico geral
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepAiBrain.totalSpins.toLocaleString("pt-BR")}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  giros carregados para IA profunda
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Brancos
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepAiBrain.totalWhites.toLocaleString("pt-BR")}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  encontrados na base profunda
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Taxa branca
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepAiBrain.whitePercent.toFixed(2)}%
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  percentual histórico do branco
                </p>
              </div>

              <div className="rounded-2xl border border-yellow-500/20 bg-black/30 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-yellow-300">
                  Força da base
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepAiBrain.strength}%
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {deepAiBrain.ready
                    ? "base profunda pronta"
                    : "base ainda carregando"}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Pós-branco até 4 casas
                </p>

                <p className="text-sm font-black text-yellow-200">
                  {deepAiBrain.postWhiteReturnPercent.toFixed(1)}%
                </p>
              </div>

              <p className="text-xs leading-relaxed text-zinc-500">
                {deepAiBrain.postWhiteUntil4.toLocaleString("pt-BR")} retornos
                detectados no histórico geral. Essa leitura ajuda o cérebro a
                estudar branco duplo, retorno curto e pressão pós-branco.
              </p>
            </div>

            <div className="text-[11px] leading-relaxed text-zinc-500">
              A IA usa essa base apenas para cálculo profundo. Os 50k giros não
              são renderizados na tela para não travar o painel.
              {deepAiBrain.updating ? " Atualizando leitura..." : ""}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-emerald-500/20 bg-gradient-to-br from-zinc-950 via-zinc-950 to-emerald-950/20 shadow-sm">
          <CardHeader>
            <SectionTitle
              icon={Upload}
              title="Importar Histórico Profundo"
              subtitle="Adicione giros antigos por planilha XLS, XLSX ou CSV para fortalecer a base geral da IA."
            />
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Linhas lidas
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepHistoryImportSummary.totalRows.toLocaleString("pt-BR")}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Giros válidos
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepHistoryImportSummary.validRows.toLocaleString("pt-BR")}
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300">
                  Importados
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepHistoryImportSummary.imported.toLocaleString("pt-BR")}
                </p>
              </div>

              <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-yellow-300">
                  Ignorados
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepHistoryImportSummary.skipped.toLocaleString("pt-BR")}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                Formato aceito
              </p>

              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                A planilha pode usar colunas como{" "}
                <span className="font-bold text-white">number</span>,{" "}
                <span className="font-bold text-white">numero</span>,{" "}
                <span className="font-bold text-white">color</span>,{" "}
                <span className="font-bold text-white">cor</span>,{" "}
                <span className="font-bold text-white">createdAt</span>,{" "}
                <span className="font-bold text-white">data</span>,{" "}
                <span className="font-bold text-white">hora</span> ou{" "}
                <span className="font-bold text-white">horario</span>.
              </p>

              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                Se a cor não vier na planilha, o sistema deduz automaticamente:
                0 = branco, 1 a 7 = vermelho, 8 a 14 = preto.
              </p>
            </div>

            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Status da importação
                </p>

                <p
                  className={
                    "mt-1 text-sm font-bold " +
                    (deepHistoryImportStatus === "success"
                      ? "text-emerald-300"
                      : deepHistoryImportStatus === "error"
                        ? "text-red-300"
                        : deepHistoryImportStatus === "reading" ||
                            deepHistoryImportStatus === "importing"
                          ? "text-yellow-300"
                          : "text-zinc-400")
                  }
                >
                  {deepHistoryImportMessage}
                </p>
              </div>

              <div>
                <input
                  id="deep-history-file-input"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  disabled={
                    deepHistoryImportStatus === "reading" ||
                    deepHistoryImportStatus === "importing"
                  }
                  onChange={handleDeepHistoryFileImport}
                />

                <label
                  htmlFor="deep-history-file-input"
                  className={
                    "inline-flex cursor-pointer items-center justify-center rounded-2xl px-5 py-3 text-sm font-black uppercase tracking-[0.16em] transition " +
                    (deepHistoryImportStatus === "reading" ||
                    deepHistoryImportStatus === "importing"
                      ? "pointer-events-none border border-yellow-500/30 bg-yellow-500/10 text-yellow-200"
                      : "border border-emerald-400/30 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20")
                  }
                >
                  {deepHistoryImportStatus === "reading"
                    ? "Lendo planilha..."
                    : deepHistoryImportStatus === "importing"
                      ? "Importando..."
                      : "Selecionar planilha"}
                </label>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-cyan-500/20 bg-gradient-to-br from-zinc-950 via-zinc-950 to-cyan-950/20 shadow-sm">
          <CardHeader>
            <SectionTitle
              icon={Brain}
              title="Mapa Histórico do Branco"
              subtitle="Leitura profunda dos horários, minutos e puxadores mais fortes com base no histórico geral da IA."
            />
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-300">
                  Base analisada
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepWhiteHistoryMap.totalBase.toLocaleString("pt-BR")}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  giros no mapa histórico
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Hora atual
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {String(deepWhiteHistoryMap.currentHour).padStart(2, "0")}h
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {deepWhiteHistoryMap.currentHourLabel}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Brancos nessa hora
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {(
                    deepWhiteHistoryMap.currentHourProfile?.totalWhites ?? 0
                  ).toLocaleString("pt-BR")}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  média/hora:{" "}
                  {deepWhiteHistoryMap.averageWhitesPerHour.toFixed(1)}
                </p>
              </div>

              <div className="rounded-2xl border border-cyan-500/20 bg-black/30 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-300">
                  Pressão histórica
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepWhiteHistoryMap.currentHourPressure.toFixed(0)}%
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  comparação da hora atual contra a média
                </p>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-300">
                  Horas mais fortes do branco
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {deepWhiteHistoryMap.strongestHours.map((row) => (
                    <span
                      key={row.hour}
                      className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-bold text-cyan-100"
                    >
                      {String(row.hour).padStart(2, "0")}h ·{" "}
                      {row.totalWhites.toLocaleString("pt-BR")} ⚪ ·{" "}
                      {row.whitePercent.toFixed(2)}%
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Horas mais frias
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {deepWhiteHistoryMap.weakestHours.map((row) => (
                    <span
                      key={row.hour}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-bold text-zinc-300"
                    >
                      {String(row.hour).padStart(2, "0")}h ·{" "}
                      {row.totalWhites.toLocaleString("pt-BR")} ⚪ ·{" "}
                      {row.whitePercent.toFixed(2)}%
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-300">
                  Minutos mais fortes
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {deepWhiteHistoryMap.strongestMinutes.map((row) => (
                    <span
                      key={row.minute}
                      className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-bold text-cyan-100"
                    >
                      {String(row.minute).padStart(2, "0")} ·{" "}
                      {row.count.toLocaleString("pt-BR")}x
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Minutos mais frios
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {deepWhiteHistoryMap.weakestMinutes.map((row) => (
                    <span
                      key={row.minute}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-bold text-zinc-300"
                    >
                      {String(row.minute).padStart(2, "0")} ·{" "}
                      {row.count.toLocaleString("pt-BR")}x
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-300">
                Top puxadores históricos antes do branco
              </p>

              <div className="mt-3 grid gap-2 md:grid-cols-5">
                {deepWhiteHistoryMap.topPullers.map((row) => (
                  <div
                    key={row.number}
                    className="rounded-2xl border border-white/10 bg-white/[0.035] p-3"
                  >
                    <p className="text-xl font-black text-white">
                      {row.number}
                    </p>

                    <p className="mt-1 text-xs text-zinc-500">
                      {row.count.toLocaleString("pt-BR")}x antes do branco
                    </p>

                    <p className="mt-1 text-[11px] font-bold text-cyan-300">
                      {row.percent.toFixed(1)}% da base branca
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-300">
                Leitura do mapa
              </p>

              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                Esse mapa não usa só os últimos 3.000 giros. Ele cruza o
                histórico profundo da IA para mostrar onde o branco mais
                apareceu, quais minutos têm repetição histórica e quais pedras
                mais surgiram antes do branco.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-fuchsia-500/20 bg-gradient-to-br from-zinc-950 via-zinc-950 to-fuchsia-950/20 shadow-sm">
          <CardHeader>
            <SectionTitle
              icon={Brain}
              title="Influência Histórica nas Decisões"
              subtitle="O Cérebro Profundo agora pesa a leitura atual do branco sem liberar decisão sozinho."
            />
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-fuchsia-500/20 bg-fuchsia-500/10 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-fuchsia-300">
                  Status histórico
                </p>
                <p className="mt-2 text-xl font-black text-white">
                  {deepBrainInfluence.label}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  peso aplicado: {deepBrainInfluence.weight}%
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Score histórico
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {deepBrainInfluence.score}%
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  força da base profunda na leitura atual
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Modificador
                </p>
                <p
                  className={
                    "mt-2 text-2xl font-black " +
                    (deepBrainInfluence.modifier > 0
                      ? "text-emerald-300"
                      : deepBrainInfluence.modifier < 0
                        ? "text-red-300"
                        : "text-zinc-300")
                  }
                >
                  {deepBrainInfluence.modifier > 0 ? "+" : ""}
                  {deepBrainInfluence.modifier}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  pontos sugeridos no score do branco
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Leitura atual
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {String(deepBrainInfluence.currentHour).padStart(2, "0")}:
                  {String(deepBrainInfluence.currentMinute).padStart(2, "0")}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  pedra atual:{" "}
                  {deepBrainInfluence.currentNumber >= 0
                    ? deepBrainInfluence.currentNumber
                    : "—"}
                </p>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-5">
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Base
                </p>
                <p className="mt-2 text-xl font-black text-white">
                  {deepBrainInfluence.baseScore}%
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Hora
                </p>
                <p className="mt-2 text-xl font-black text-white">
                  {deepBrainInfluence.hourScore}%
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Minuto
                </p>
                <p className="mt-2 text-xl font-black text-white">
                  {deepBrainInfluence.minuteScore}%
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Puxador
                </p>
                <p className="mt-2 text-xl font-black text-white">
                  {deepBrainInfluence.pullerScore}%
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Pós-branco
                </p>
                <p className="mt-2 text-xl font-black text-white">
                  {deepBrainInfluence.postWhiteScore}%
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-fuchsia-500/20 bg-fuchsia-500/10 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-fuchsia-300">
                Estratégia aplicada
              </p>

              <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                {deepBrainInfluence.strategy}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                Motivos da influência
              </p>

              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {deepBrainInfluence.reasons.map((reason, index) => (
                  <div
                    key={`${reason}-${index}`}
                    className="rounded-2xl border border-white/10 bg-white/[0.035] px-3 py-2 text-xs leading-relaxed text-zinc-300"
                  >
                    {reason}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-yellow-300">
                Regra de segurança
              </p>

              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                O Cérebro Profundo agrega peso histórico, mas não libera decisão
                sozinho. Ele só reforça, reduz ou transforma a leitura em
                confluência quando o ao vivo, a auditoria e os puxadores também
                confirmam.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-yellow-500/20 bg-gradient-to-br from-zinc-950 via-zinc-950 to-yellow-950/20 shadow-sm">
          <CardHeader>
            <SectionTitle
              icon={Brain}
              title="Score Final Ajustado"
              subtitle="Mostra como o Cérebro Profundo ajusta a força final da leitura do branco."
            />
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Histórico
                </p>

                <p className="mt-2 text-2xl font-black text-white">
                  {deepAdjustedWhiteDecision.historicalScore}%
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  score do Cérebro Profundo
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Ajuste
                </p>

                <p
                  className={
                    "mt-2 text-2xl font-black " +
                    (deepAdjustedWhiteDecision.historicalModifier > 0
                      ? "text-emerald-300"
                      : deepAdjustedWhiteDecision.historicalModifier < 0
                        ? "text-red-300"
                        : "text-zinc-300")
                  }
                >
                  {deepAdjustedWhiteDecision.modifierLabel}
                </p>

                <p className="mt-1 text-xs text-zinc-500">
                  pontos aplicados na leitura
                </p>
              </div>

              <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-yellow-300">
                  Final
                </p>

                <p className="mt-2 text-3xl font-black text-white">
                  {deepAdjustedWhiteDecision.finalScore}%
                </p>

                <p className="mt-1 text-xs font-bold text-yellow-100">
                  {deepAdjustedWhiteDecision.label}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 p-4">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-yellow-300">
                Leitura final
              </p>

              <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                O score final ajustado usa o histórico profundo como peso extra.
                Ele pode reforçar, reduzir ou segurar a leitura, mas ainda não
                libera decisão sozinho.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-white/10 bg-[#080808]/90 shadow-sm">
          <CardHeader>
            <SectionTitle
              icon={Brain}
              title="Consciência Horária do Branco"
              subtitle="Lista completa de quantos brancos saíram por horário, minutos de sa �da e espaçamento."
            />
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Brancos na base
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {fmtNumber(whiteHourlyBrain.totalWhites)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Base cerebral: {fmtNumber(LIVE_BRAIN_HISTORY_LIMIT)} giros
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Média por hora
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {whiteHourlyBrain.averageWhitesPerHour.toFixed(2)}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Considerando horas com branco
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Hora mais quente
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {whiteHourlyBrain.hottestHour?.hour ?? "--"}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {whiteHourlyBrain.hottestHour
                    ? `${whiteHourlyBrain.hottestHour.totalWhites} brancos`
                    : "Sem dados suficientes"}
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-zinc-500">
                  Hora atual
                </p>
                <p className="mt-2 text-2xl font-black text-white">
                  {whiteHourlyBrain.currentHour?.hour ?? "--"}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {whiteHourlyBrain.currentHour
                    ? `${whiteHourlyBrain.currentHour.totalWhites} brancos nesta hora`
                    : "Sem leitura atual"}
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-blue-500/20 bg-blue-500/[0.06] p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Comparativo com dias anteriores
                  </p>
                  <p className="text-xs text-zinc-500">
                    Usa a base abreviada salva para confrontar a hora atual com
                    o histórico anterior.
                  </p>
                </div>

                <Badge
                  variant="outline"
                  className="rounded-full border-blue-500/25 bg-blue-500/10 text-blue-200"
                >
                  {fmtNumber(whiteHourlyArchiveDays.length)} dias salvos
                </Badge>
              </div>

              <div className="grid gap-3 md:grid-cols-5">
                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.16em] text-zinc-500">
                    Hora comparada
                  </p>
                  <p className="mt-2 text-xl font-black text-white">
                    {whiteHourlyHistoricalComparison.currentHour}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.16em] text-zinc-500">
                    Hoje
                  </p>
                  <p className="mt-2 text-xl font-black text-white">
                    {fmtNumber(whiteHourlyHistoricalComparison.currentWhites)}
                  </p>
                  <p className="text-xs text-zinc-500">brancos nesta hora</p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.16em] text-zinc-500">
                    Média anterior
                  </p>
                  <p className="mt-2 text-xl font-black text-white">
                    {whiteHourlyHistoricalComparison.previousAverageWhites.toFixed(
                      2,
                    )}
                  </p>
                  <p className="text-xs text-zinc-500">brancos por hora</p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.16em] text-zinc-500">
                    Máx / Mín
                  </p>
                  <p className="mt-2 text-xl font-black text-white">
                    {fmtNumber(
                      whiteHourlyHistoricalComparison.previousMaxWhites,
                    )}
                    {" / "}
                    {fmtNumber(
                      whiteHourlyHistoricalComparison.previousMinWhites,
                    )}
                  </p>
                  <p className="text-xs text-zinc-500">dias anteriores</p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.16em] text-zinc-500">
                    Status
                  </p>
                  <p className="mt-2 text-xl font-black text-white">
                    {whiteHourlyHistoricalComparison.status === "atrasada"
                      ? "Atrasada"
                      : whiteHourlyHistoricalComparison.status === "aquecida"
                        ? "Aquecida"
                        : whiteHourlyHistoricalComparison.status === "normal"
                          ? "Normal"
                          : "Sem base"}
                  </p>
                </div>
              </div>

              <div className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-3">
                <p className="text-xs font-semibold text-zinc-300">
                  {whiteHourlyHistoricalComparison.message}
                </p>

                <p className="mt-1 text-[11px] text-zinc-500">
                  Dias comparados:{" "}
                  {fmtNumber(
                    whiteHourlyHistoricalComparison.previousDaysWithHourData,
                  )}{" "}
                  dias com dados nessa hora.
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Lista de brancos por horário
                  </p>
                  <p className="text-xs text-zinc-500">
                    Mostra de 00h até 23h quantos brancos saíram e em quais
                    minutos.
                  </p>
                </div>

                <Badge
                  variant="outline"
                  className="rounded-full border-white/15 bg-white/[0.04]"
                >
                  24 horários
                </Badge>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {whiteHourlyFullRows.map((row) => (
                  <div
                    key={row.hour}
                    className="rounded-2xl border border-white/10 bg-black/30 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-bold text-white">
                          {row.hour}
                        </p>

                        <p className="text-xs text-zinc-500">
                          {row.totalWhites === 0
                            ? "Nenhum branco encontrado nesse horário"
                            : `${row.totalWhites} branco${
                                row.totalWhites === 1 ? "" : "s"
                              } encontrado${row.totalWhites === 1 ? "" : "s"}`}
                        </p>
                      </div>

                      <Badge
                        variant="outline"
                        className="rounded-full border-white/15 bg-white/[0.04]"
                      >
                        {row.totalWhites}
                      </Badge>
                    </div>

                    <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-500">
                        Minutos dos brancos
                      </p>

                      <p className="mt-1 text-sm font-semibold text-white">
                        {row.whiteMinutes.length > 0
                          ? row.whiteMinutes.join(", ")
                          : "--"}
                      </p>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
                        <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                          Médio
                        </p>
                        <p className="text-xs font-semibold text-white">
                          {row.averageGapMinutes !== null
                            ? `${row.averageGapMinutes}m`
                            : "--"}
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
                        <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                          Menor
                        </p>
                        <p className="text-xs font-semibold text-white">
                          {row.minGapMinutes !== null
                            ? `${row.minGapMinutes}m`
                            : "--"}
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
                        <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                          Maior
                        </p>
                        <p className="text-xs font-semibold text-white">
                          {row.maxGapMinutes !== null
                            ? `${row.maxGapMinutes}m`
                            : "--"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <p className="text-xs text-zinc-500">Status horário</p>

                      <Badge
                        variant="outline"
                        className="rounded-full border-white/15 bg-white/[0.04]"
                      >
                        {row.status === "quente"
                          ? "Quente"
                          : row.status === "normal"
                            ? "Normal"
                            : row.status === "fria"
                              ? "Fria"
                              : "Sem dados"}
                      </Badge>
                    </div>
                  </div>
                ))}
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
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <LayoutGrid className="h-4 w-4" /> Painel
          </button>

          <button
            onClick={() => setTab("bestTimes")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "bestTimes"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <Activity className="h-4 w-4" /> Melhores Horários
          </button>

          <button
            onClick={() => setTab("list")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "list"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-zinc-400 hover:text-foreground")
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
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <Calculator className="h-4 w-4" /> Calculadora do Branco
          </button>

          <button
            onClick={() => setTab("mentor")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "mentor"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <Activity className="h-4 w-4" /> Analise Mentor
          </button>

          <button
            onClick={() => setTab("brain")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "brain"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <Diamond className="h-4 w-4" /> Cérebro B35AL
          </button>

          <button
            onClick={() => setTab("history")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "history"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <Eye className="h-4 w-4" />
            Histórico 3000
          </button>

          <button
            onClick={() => setTab("audit")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "audit"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <ShieldCheck className="h-4 w-4" /> Auditoria Verde
          </button>

          <button
            onClick={() => setTab("b35")}
            className={
              "flex items-center gap-2 px-4 py-2 text-xs font-mono font-bold uppercase tracking-wider border-b-2 -mb-px transition-colors whitespace-nowrap " +
              (tab === "b35"
                ? "border-yellow-400 text-yellow-300"
                : "border-transparent text-zinc-400 hover:text-foreground")
            }
          >
            <Boxes className="h-4 w-4" /> Motor Estatistico
          </button>
        </div>

        {tab === "panel" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <div className="xl:col-span-8 flex flex-col gap-4 lg:gap-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
                <Card className="border-yellow-500/30 bg-gradient-to-br from-[#11100b] via-card to-[#050505] lg:col-span-1 shadow-[0_0_28px_rgba(234,179,8,0.10)] rounded-3xl">
                  <CardContent className="p-5 flex flex-col justify-between h-full min-h-[150px]">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest font-mono">
                        Indice Adaptativo
                      </p>
                      <p className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest font-mono">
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
                          <span className="text-sm text-zinc-400">/100</span>
                        </h2>
                        <p className="text-xs text-zinc-400 line-clamp-2 leading-tight mt-1">
                          {getSemaphoreLabel(panelScore)}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-2 gap-4 lg:col-span-2">
                  <Card className="border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm rounded-3xl">
                    <CardContent className="p-4 flex flex-col justify-center h-full">
                      <p className="text-[10px] text-zinc-400 uppercase tracking-widest font-mono font-bold mb-1">
                        Frequencia do Branco
                      </p>
                      <p className="text-3xl font-black font-mono text-yellow-300">
                        {fmtPercent(overallWhitePercent)}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm relative overflow-hidden rounded-3xl">
                    <div
                      className={
                        "absolute inset-0 bg-yellow-400/5 transition-opacity duration-1000 " +
                        (currentAbsence > averageGap
                          ? "opacity-100"
                          : "opacity-0")
                      }
                    />
                    <CardContent className="p-4 flex flex-col justify-center h-full relative z-10">
                      <p className="text-[10px] text-zinc-400 uppercase tracking-widest font-mono font-bold mb-1">
                        Ausencia Atual
                      </p>

                      <div className="flex items-baseline gap-2">
                        <p className="text-3xl font-black font-mono text-foreground">
                          {currentAbsence}
                        </p>
                        <p className="text-xs font-mono text-zinc-400">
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
                    <span>Cérebro Adaptativo - Influencia no Semaforo</span>
                    <span className="text-[10px] text-zinc-400">
                      {brainStatusLabel}
                    </span>
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <PremiumMiniCard
                      label="Cérebro"
                      value={String(brainScore) + "/100"}
                      detail={brainMode}
                      accent={brainAccent as any}
                    />

                    <PremiumMiniCard
                      label="Confiança"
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
                      label="DNA Duplo"
                      value={String(doubleWhiteOperationalScore) + "/100"}
                      detail={doubleWhiteDNA.status}
                      accent={getSignalAccent(doubleWhiteDNA.status)}
                    />
                  </div>

                  <div className="mt-4 rounded-3xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/15 via-white/[0.035] to-black/20 p-4 shadow-[0_0_35px_rgba(234,179,8,0.12)]">
                    <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                      Melhores da Calculadora
                    </div>

                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                      <PremiumMiniCard
                        label="Melhor cálculo"
                        value={
                          bestCalculatorTarget
                            ? String(
                                bestCalculatorTarget.projectedHour ??
                                  currentHour ??
                                  0,
                              ).padStart(2, "0") +
                              ":" +
                              String(
                                bestCalculatorTarget.targetMinute,
                              ).padStart(2, "0")
                            : "—"
                        }
                        detail={
                          bestCalculatorTarget
                            ? bestCalculatorTarget.decisionStatus +
                              " | score " +
                              String(bestCalculatorTarget.decisionScore) +
                              "/100"
                            : "aguardando cálculo"
                        }
                        accent={
                          bestCalculatorTarget?.decisionAccent ?? "default"
                        }
                      />

                      <PremiumMiniCard
                        label="Próximo cálculo forte"
                        value={
                          nextCalculatorTarget
                            ? String(
                                nextCalculatorTarget.projectedHour ??
                                  currentHour ??
                                  0,
                              ).padStart(2, "0") +
                              ":" +
                              String(
                                nextCalculatorTarget.targetMinute,
                              ).padStart(2, "0")
                            : "—"
                        }
                        detail={
                          nextCalculatorTarget
                            ? nextCalculatorTarget.decisionStatus +
                              " | faltam " +
                              String(nextCalculatorTarget.distance) +
                              " min"
                            : "sem cálculo forte próximo"
                        }
                        accent={
                          nextCalculatorTarget?.decisionAccent ?? "default"
                        }
                      />

                      <PremiumMiniCard
                        label="Cálculos fortes"
                        value={fmtNumber(strongCalculatorTargets.length)}
                        detail="score acima de 68"
                        accent={
                          strongCalculatorTargets.length > 0
                            ? "green"
                            : "default"
                        }
                      />

                      <PremiumMiniCard
                        label="Confluência"
                        value={
                          bestCalculatorTarget
                            ? bestCalculatorTarget.inMentorList &&
                              bestCalculatorTarget.hasPuller
                              ? "LISTA + PUXADOR"
                              : bestCalculatorTarget.inMentorList
                                ? "LISTA"
                                : bestCalculatorTarget.hasPuller
                                  ? "PUXADOR"
                                  : "BAIXA"
                            : "—"
                        }
                        detail="base da força"
                        accent={
                          bestCalculatorTarget?.inMentorList &&
                          bestCalculatorTarget?.hasPuller
                            ? "green"
                            : bestCalculatorTarget?.inMentorList ||
                                bestCalculatorTarget?.hasPuller
                              ? "gold"
                              : "default"
                        }
                      />
                    </div>

                    {bestCalculatorTarget && (
                      <div className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-3">
                        <div className="text-[8px] text-zinc-400 font-mono uppercase tracking-widest">
                          Detalhe do melhor cálculo
                        </div>

                        <div className="mt-2 text-[11px] text-zinc-400 leading-relaxed">
                          <span className="text-yellow-300">
                            {bestCalculatorTarget.type}
                          </span>{" "}
                          • {bestCalculatorTarget.source}
                        </div>

                        <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2">
                          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Minuto
                            </div>
                            <div className="text-xs font-black font-mono">
                              {String(
                                bestCalculatorTarget.targetMinute,
                              ).padStart(2, "0")}
                            </div>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Distância
                            </div>
                            <div className="text-xs font-black font-mono">
                              {String(bestCalculatorTarget.distance)} min
                            </div>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Lista
                            </div>
                            <div className="text-xs font-black font-mono">
                              {bestCalculatorTarget.inMentorList
                                ? "SIM"
                                : "NÃO"}
                            </div>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Puxador
                            </div>
                            <div className="text-xs font-black font-mono">
                              {bestCalculatorTarget.hasPuller ? "SIM" : "NÃO"}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2">
                    {(brainReasons.length > 0
                      ? brainReasons.slice(0, 6)
                      : analysisReasons.slice(0, 6)
                    ).map((reason: string, index: number) => (
                      <div
                        key={reason + "-" + String(index)}
                        className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-zinc-400"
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
                    <span>Histórico Ao Vivo - Ultimos 500 Giros</span>
                    <span className="text-[10px] text-zinc-400">
                      numero • hora:minuto:segundo • minuto
                    </span>
                  </CardTitle>
                </CardHeader>

                <CardContent className="p-4">
                  <div className="flex flex-wrap gap-x-[4px] gap-y-2 md:gap-x-1.5 md:gap-y-2 h-[285px] overflow-y-auto content-start items-start pr-2 custom-scrollbar">
                    {liveSpins.map((spin, i) => {
                      const liveSpinTime =
                        (spin as any).receivedAt ??
                        (spin as any).received_at ??
                        spin.createdAt;

                      const minute = getMinuteFromIso(liveSpinTime);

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
                            fmtDateTime(liveSpinTime) +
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

                          <span className="text-[8px] leading-none font-mono text-zinc-400">
                            {fmtTime(spin.createdAt)}
                          </span>

                          <span className="text-[8px] leading-none font-mono text-yellow-300">
                            m{minute ?? "-"}
                          </span>
                        </div>
                      );
                    })}

                    {!liveSpins.length && (
                      <p className="text-zinc-400 text-xs w-full text-center py-8 font-mono">
                        AGUARDANDO DADOS...
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
                <Card className="border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm rounded-3xl">
                  <CardContent className="p-4 pt-5">
                    <DistributionChart
                      data={stats?.byHour}
                      label="Comportamento por hora - Brasilia"
                      maxBuckets={24}
                    />
                  </CardContent>
                </Card>

                <Card className="border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm rounded-3xl">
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
              <Card className="border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono">
                    Branco em até 2 Casas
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
                        <span className="text-sm text-zinc-400">/100</span>
                      </div>
                      <div className="text-xs text-zinc-400">
                        {getWhite3Label(white3Strength)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[10px] text-zinc-400 font-mono uppercase">
                        Casa 0
                      </div>
                      <div className="text-lg font-black font-mono">
                        {fmtHouseValue(white3Casa0)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[10px] text-zinc-400 font-mono uppercase">
                        Casa +1
                      </div>
                      <div className="text-lg font-black font-mono">
                        {fmtHouseValue(white3Casa1)}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#070707] border border-white/10">
                      <div className="text-[10px] text-zinc-400 font-mono uppercase">
                        Casa +2
                      </div>
                      <div className="text-lg font-black font-mono">
                        {fmtHouseValue(white3Casa2)}
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-zinc-400 mt-3 leading-relaxed">
                    Leitura estatística descritiva da janela Casa 0, Casa +1 e
                    Casa +2.
                  </p>
                </CardContent>
              </Card>

              <Card className="border-white/20 bg-white/[0.06] shadow-sm rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-white/10">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-white font-mono">
                    DNA Pós-Branco até 4 Casas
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
                      label="Casa"
                      value={doubleWhiteDNA.house}
                      detail="janela pós-branco"
                      accent="blue"
                    />

                    <PremiumMiniCard
                      label="Score"
                      value={String(doubleWhiteOperationalScore) + "/100"}
                      detail="DNA do duplo"
                      accent={getSignalAccent(doubleWhiteDNA.status)}
                    />

                    <PremiumMiniCard
                      label="Confiança"
                      value={String(doubleWhiteDNA.confidence) + "/100"}
                      detail="cérebro"
                      accent={
                        doubleWhiteDNA.confidence >= 70
                          ? "green"
                          : doubleWhiteDNA.confidence >= 55
                            ? "gold"
                            : "red"
                      }
                    />
                  </div>

                  <p className="mt-4 text-[10px] text-zinc-400 leading-relaxed">
                    {doubleWhiteDNA.decision}
                  </p>
                </CardContent>
              </Card>

              <Card className="border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm rounded-3xl">
                <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                  <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono">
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
                              <span className="text-[10px] font-mono text-zinc-400 uppercase">
                                {fmtDate(white.createdAt)}
                              </span>
                              <span className="text-xs font-mono font-bold">
                                {fmtTime(white.createdAt)}
                              </span>
                            </div>
                          </div>

                          <Badge
                            variant="outline"
                            className="text-[9px] font-mono uppercase bg-black/20 text-zinc-400 border-border"
                          >
                            ID: {white.id}
                          </Badge>
                        </div>
                      ))}

                      {!whites?.length && (
                        <div className="h-full w-full flex items-center justify-center p-8">
                          <p className="text-xs text-zinc-400 font-mono">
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

                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  A lista usa a base histórica para marcar zonas quentes. A
                  força final só é liberada quando o mercado ao vivo confirma.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <PremiumMiniCard
                    label="Hora atual"
                    value={String(currentHour ?? "-") + "h"}
                    detail={hourTemperature}
                    accent="blue"
                  />

                  <PremiumMiniCard
                    label="Próxima hora"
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
                    label="DNA Duplo"
                    value={doubleWhiteDNA.status}
                    detail={"casa " + doubleWhiteDNA.house}
                    accent={getSignalAccent(doubleWhiteDNA.status)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-8 rounded-3xl border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono flex items-center justify-between">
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
                          <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                            Faixa
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-white">
                            {String(
                              item.projectedHour ?? currentHour ?? 0,
                            ).padStart(2, "0")}
                            :{String(item.minute).padStart(2, "0")}
                          </div>

                          <div className="mt-1 text-[10px] font-mono uppercase tracking-widest">
                            {item.decisionEmoji} {item.decisionStatus} ·{" "}
                            {item.decisionScore}/100
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                            Forca
                          </div>

                          <div className="mt-1 text-2xl font-black font-mono">
                            {item.finalStrength}
                          </div>

                          <div className="text-[10px] text-zinc-400">/100</div>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2">
                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Histórico
                          </div>
                          <div className="text-sm font-black font-mono">
                            {item.historicalStrength}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Brancos
                          </div>
                          <div className="text-sm font-black font-mono">
                            {item.whites}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Freq.
                          </div>
                          <div className="text-sm font-black font-mono">
                            {fmtPercent(item.whitePercent, 1)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {!listMinutes.length && (
                    <div className="md:col-span-2 p-8 text-center text-xs text-zinc-400 font-mono">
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
                  Progressão Automatica
                </h2>

                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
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
                    value={String(brainScore) + "/100"}
                    detail={brainStatusLabel}
                    accent={brainAccent as any}
                  />

                  <PremiumMiniCard
                    label="DNA Duplo"
                    value={String(doubleWhiteOperationalScore) + "/100"}
                    detail={doubleWhiteDNA.status}
                    accent={getSignalAccent(doubleWhiteDNA.status)}
                  />
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                    Regras da calculadora
                  </div>

                  <div className="mt-3 flex flex-col gap-2 text-[11px] text-zinc-400 leading-relaxed">
                    <div>
                      <span className="text-yellow-300">1.</span> Grupo de 3
                      brancos dentro de 15 minutos: soma os minutos e normaliza.
                    </div>

                    <div>
                      <span className="text-yellow-300">2.</span> Branco
                      confirmado: pedra antes + minuto do branco + pedra depois.
                    </div>

                    <div>
                      <span className="text-white">3.</span> DNA pós-branco:
                      branco duplo ou retorno até 4 casas só confirma com
                      puxador + cérebro + confluência.
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="relative xl:col-span-12 overflow-hidden rounded-3xl border border-yellow-500/30 bg-gradient-to-br from-zinc-950 via-zinc-950 to-yellow-950/20 shadow-[0_0_45px_rgba(234,179,8,0.10)]">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-yellow-300/80 to-transparent" />
              <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-yellow-300/10 blur-3xl" />

              <CardHeader className="relative border-b border-white/10 pb-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-2xl font-black text-white">
                      🧠 Decisão Mestre do Branco
                    </CardTitle>
                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-400">
                      Consolida calculadora, cockpit, lista, puxadores e cérebro
                      para mostrar a leitura operacional final sem confundir
                      sinal, observação e bloqueio.
                    </p>
                  </div>
                  <div
                    className={`min-w-[220px] rounded-3xl border px-5 py-4 text-center shadow-[0_0_35px_rgba(0,0,0,0.35)] ring-1 ring-white/10 ${masterDecision.className}`}
                  >
                    <div className="text-xs uppercase tracking-[0.25em] opacity-80">
                      Decisão
                    </div>
                    <div className="mt-1 text-2xl font-black">
                      {masterDecision.icon} {masterDecision.label}
                    </div>
                    <div className="mt-1 text-xs font-semibold opacity-90">
                      {masterDecision.badge}
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="grid gap-4 pt-5 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <div className="rounded-3xl border border-yellow-500/20 bg-gradient-to-br from-black/40 via-white/[0.03] to-yellow-500/10 p-4 shadow-[0_0_30px_rgba(234,179,8,0.08)]">
                    <div className="text-xs uppercase tracking-[0.25em] text-yellow-300">
                      Alvo atual
                    </div>

                    <div className="mt-3 text-3xl font-black text-white">
                      {masterTargetTime}
                    </div>

                    <div className="mt-3 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                      <span className="text-sm text-zinc-400">Força</span>
                      <span className="text-xl font-black text-yellow-300">
                        {masterTargetScore > 0
                          ? `${masterTargetScore.toFixed(0)}%`
                          : "—"}
                      </span>
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-zinc-300">
                      {masterDecision.description}
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-8">
                  <div className="rounded-3xl border border-blue-500/20 bg-gradient-to-br from-black/40 via-white/[0.03] to-blue-500/10 p-4 shadow-[0_0_30px_rgba(59,130,246,0.08)]">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs uppercase tracking-[0.25em] text-zinc-500">
                          Log do cérebro
                        </div>
                        <div className="mt-1 text-sm text-zinc-400">
                          Explicação da decisão em linguagem operacional.
                        </div>
                      </div>

                      <div className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1 text-xs font-bold text-yellow-200">
                        Ao vivo
                      </div>
                    </div>

                    <div className="space-y-2">
                      {masterBrainLog.map((item, index) => (
                        <div
                          key={`${item}-${index}`}
                          className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-300"
                        >
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-yellow-500/10 text-xs font-black text-yellow-300">
                            {index + 1}
                          </span>
                          <span className="leading-relaxed">{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-8 rounded-3xl border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono flex items-center justify-between">
                  <span>Lista gerada pela Calculadora</span>
                  <span className="text-yellow-300">
                    Progressão + Lista + Puxador + Cérebro
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {calculatorDecisionRows.map((row) => (
                    <div
                      key={row.id}
                      className={
                        "rounded-2xl border p-4 " + row.status.className
                      }
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                            {row.type}
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-white">
                            Minuto {String(row.targetMinute).padStart(2, "0")}
                          </div>

                          <div className="mt-1 text-[10px] font-mono uppercase tracking-widest">
                            {row.status.emoji} {row.status.label}
                          </div>

                          <div className="mt-2 text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                            {row.projectedHour !== null
                              ? String(row.projectedHour).padStart(2, "0") +
                                ":" +
                                String(row.targetMinute).padStart(2, "0")
                              : "minuto " +
                                String(row.targetMinute).padStart(2, "0")}{" "}
                            • {row.minuteLabel} • {row.distance} min
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                            Lista
                          </div>

                          <div className="mt-1 text-sm font-black font-mono">
                            {row.inMentorList ? "SIM" : "NAO"}
                          </div>

                          <div className="mt-2 text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                            Puxador
                          </div>

                          <div className="mt-1 text-sm font-black font-mono">
                            {row.hasPuller ? "SIM" : "NAO"}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
                        <div className="text-[8px] text-zinc-400 font-mono uppercase tracking-widest">
                          Origem do alvo
                        </div>
                        <div className="mt-1 text-[11px] text-zinc-400">
                          {row.source}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Cálculo
                          </div>
                          <div className="text-xs font-black font-mono">
                            {row.calculation}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Normalização
                          </div>
                          <div className="text-xs font-black font-mono">
                            {row.normalization}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {!whiteCalculatorRows.length && (
                    <div className="md:col-span-2 p-8 text-center text-xs text-zinc-400 font-mono">
                      CALCULADORA AGUARDANDO DADOS. E NECESSARIO HISTÓRICO AO
                      VIVO COM BRANCOS, PEDRA ANTES E PEDRA DEPOIS PARA GERAR A
                      LISTA.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
            <Card className="xl:col-span-12 rounded-3xl border-yellow-500/30 bg-gradient-to-br from-[#151107] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(234,179,8,0.14)]">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-yellow-500/20">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-yellow-300 font-mono flex items-center justify-between">
                  <span>Melhores da Calculadora</span>
                  <span className="text-[10px] text-zinc-400">
                    ranking por score, lista, puxador, distância e cérebro
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-4">
                  <PremiumMiniCard
                    label="Melhor cálculo"
                    value={
                      bestCalculatorTarget
                        ? String(
                            bestCalculatorTarget.projectedHour ??
                              currentHour ??
                              0,
                          ).padStart(2, "0") +
                          ":" +
                          String(bestCalculatorTarget.targetMinute).padStart(
                            2,
                            "0",
                          )
                        : "—"
                    }
                    detail={
                      bestCalculatorTarget
                        ? String(bestCalculatorTarget.decisionStatus) +
                          " | score " +
                          String(bestCalculatorTarget.decisionScore) +
                          "/100"
                        : "aguardando cálculo"
                    }
                    accent={
                      bestCalculatorTarget
                        ? bestCalculatorTarget.decisionAccent
                        : "default"
                    }
                  />

                  <PremiumMiniCard
                    label="Próximo forte"
                    value={
                      nextCalculatorTarget
                        ? String(
                            nextCalculatorTarget.projectedHour ??
                              currentHour ??
                              0,
                          ).padStart(2, "0") +
                          ":" +
                          String(nextCalculatorTarget.targetMinute).padStart(
                            2,
                            "0",
                          )
                        : "—"
                    }
                    detail={
                      nextCalculatorTarget
                        ? String(nextCalculatorTarget.decisionStatus) +
                          " | faltam " +
                          String(nextCalculatorTarget.distance) +
                          " min"
                        : "sem cálculo forte próximo"
                    }
                    accent={
                      nextCalculatorTarget
                        ? nextCalculatorTarget.decisionAccent
                        : "default"
                    }
                  />

                  <PremiumMiniCard
                    label="Cálculos fortes"
                    value={fmtNumber(strongCalculatorTargets.length)}
                    detail="score acima de 68"
                    accent={
                      strongCalculatorTargets.length > 0 ? "green" : "default"
                    }
                  />

                  <PremiumMiniCard
                    label="Total no ranking"
                    value={fmtNumber(calculatorDecisionRows.length)}
                    detail="cálculos avaliados"
                    accent={calculatorDecisionRows.length > 0 ? "gold" : "red"}
                  />
                </div>

                {calculatorDecisionRows.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {calculatorDecisionRows.slice(0, 9).map((row) => (
                      <div
                        key={"melhor-calculadora-" + row.id}
                        className={
                          "rounded-2xl border p-4 " + row.status.className
                        }
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                              {row.type}
                            </div>

                            <div className="mt-1 text-3xl font-black font-mono text-white">
                              {String(
                                row.projectedHour ?? currentHour ?? 0,
                              ).padStart(2, "0")}
                              :{String(row.targetMinute).padStart(2, "0")}
                            </div>

                            <div className="mt-1 text-[10px] font-mono uppercase tracking-widest">
                              {row.decisionStatus} · {row.decisionScore}/100
                            </div>

                            <div className="mt-2 text-[10px] text-zinc-400">
                              Faltam {row.distance} min · {row.minuteLabel}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                              Score
                            </div>

                            <div className="mt-1 text-2xl font-black font-mono text-yellow-300">
                              {row.decisionScore}
                            </div>

                            <div className="text-[10px] text-zinc-400">
                              /100
                            </div>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Lista
                            </div>
                            <div className="text-xs font-black font-mono">
                              {row.inMentorList ? "SIM" : "NÃO"}
                            </div>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Puxador
                            </div>
                            <div className="text-xs font-black font-mono">
                              {row.hasPuller ? "SIM" : "NÃO"}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase tracking-widest">
                            Origem do alvo
                          </div>

                          <div className="mt-1 text-[10px] text-zinc-400 leading-relaxed">
                            {row.source}
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                          <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Cálculo
                            </div>
                            <div className="text-xs font-black font-mono">
                              {row.calculation}
                            </div>
                          </div>

                          <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                            <div className="text-[8px] text-zinc-400 font-mono uppercase">
                              Normalização
                            </div>
                            <div className="text-xs font-black font-mono">
                              {row.normalization}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-8 text-center">
                    <div className="text-4xl">🧮</div>

                    <h3 className="mt-3 text-lg font-black font-mono uppercase">
                      Aguardando cálculos fortes
                    </h3>

                    <p className="mt-2 text-sm text-zinc-400 max-w-2xl mx-auto leading-relaxed">
                      A lista dos melhores da calculadora aparece quando existir
                      cálculo gerado por grupo de 3 brancos ou branco confirmado
                      com pedra antes e pedra depois. Se ainda não apareceu
                      nenhum item, o painel está sem cálculo válido no momento.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : tab === "bestTimes" ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 lg:gap-6">
            <Card className="xl:col-span-4 rounded-3xl border-yellow-500/30 bg-gradient-to-br from-[#151107] via-[#080808] to-[#030303] shadow-[0_0_45px_rgba(234,179,8,0.14)]">
              <CardContent className="p-5">
                <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                  Mapa de Horários Operáveis
                </div>

                <h2 className="mt-2 text-3xl font-black font-mono uppercase bg-gradient-to-r from-yellow-300 via-white to-yellow-100 bg-clip-text text-transparent">
                  Leitura por Hora
                </h2>

                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  Este mapa cruza histórico, frequência de branco, retorno até 4
                  casas, branco duplo, puxadores e força atual do painel para
                  separar horário operável de horário fraco.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <PremiumMiniCard
                    label="Horário atual"
                    value={
                      currentOperationalHour
                        ? currentOperationalHour.label
                        : String(currentHour ?? "--") + "h"
                    }
                    detail={
                      currentOperationalHour
                        ? currentOperationalHour.status +
                          " | " +
                          currentOperationalHour.decision
                        : "aguardando leitura"
                    }
                    accent={currentOperationalHour?.accent ?? "default"}
                  />

                  <PremiumMiniCard
                    label="Melhor hora"
                    value={bestOperationalHour?.label ?? "—"}
                    detail={
                      bestOperationalHour
                        ? bestOperationalHour.status +
                          " | " +
                          String(bestOperationalHour.finalScore) +
                          "/100"
                        : "sem base suficiente"
                    }
                    accent={bestOperationalHour?.accent ?? "default"}
                  />

                  <PremiumMiniCard
                    label="Janelas boas"
                    value={fmtNumber(strongOperationalHours.length)}
                    detail="FORTE ou BOM"
                    accent="green"
                  />

                  <PremiumMiniCard
                    label="Evitar"
                    value={fmtNumber(avoidOperationalHours.length)}
                    detail="horários fracos"
                    accent={avoidOperationalHours.length > 0 ? "red" : "green"}
                  />
                </div>

                <div className="mt-4 rounded-3xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/15 via-white/[0.035] to-black/20 p-4 shadow-[0_0_35px_rgba(234,179,8,0.12)]">
                  <div className="text-[10px] font-mono uppercase tracking-[0.28em] text-yellow-300">
                    Radar do Minuto Quente
                  </div>

                  <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <PremiumMiniCard
                      label="Próximo minuto quente"
                      value={nextHotMinute ? nextHotMinute.label : "—"}
                      detail={
                        nextHotMinute
                          ? nextHotMinute.status +
                            " | faltam " +
                            String(nextHotMinute.distance) +
                            " min | score " +
                            String(nextHotMinute.score) +
                            "/100"
                          : "sem minuto quente próximo"
                      }
                      accent={nextHotMinute?.accent ?? "default"}
                    />

                    <PremiumMiniCard
                      label="Melhor minuto da base"
                      value={bestHotMinute ? bestHotMinute.label : "—"}
                      detail={
                        bestHotMinute
                          ? "score " +
                            String(bestHotMinute.score) +
                            "/100 | brancos " +
                            String(bestHotMinute.whites) +
                            " | taxa " +
                            fmtPercent(bestHotMinute.whitePercent, 1)
                          : "aguardando base"
                      }
                      accent={
                        bestHotMinute
                          ? bestHotMinute.score >= 75
                            ? "green"
                            : bestHotMinute.score >= 55
                              ? "gold"
                              : "default"
                          : "default"
                      }
                    />
                  </div>

                  {nextHotMinute && (
                    <div className="mt-3 rounded-2xl border border-white/10 bg-black/25 p-3">
                      <div className="text-[8px] text-zinc-400 font-mono uppercase tracking-widest">
                        Detalhe do próximo minuto quente
                      </div>

                      <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2">
                        <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Hora
                          </div>
                          <div className="text-xs font-black font-mono">
                            {String(nextHotMinute.hour).padStart(2, "0")}h
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Minuto
                          </div>
                          <div className="text-xs font-black font-mono">
                            {String(nextHotMinute.minute).padStart(2, "0")}m
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Brancos
                          </div>
                          <div className="text-xs font-black font-mono">
                            {fmtNumber(nextHotMinute.whites)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.035] p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Taxa
                          </div>
                          <div className="text-xs font-black font-mono">
                            {fmtPercent(nextHotMinute.whitePercent, 1)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 text-[10px] text-zinc-400 leading-relaxed">
                        Esse radar pega o melhor minuto mais próximo do horário
                        atual, mas só considera minuto com score acima de 55 e
                        hora que não esteja marcada como EVITAR ou AMOSTRA
                        BAIXA.
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-4">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                    Regra operacional
                  </div>

                  <div className="mt-3 flex flex-col gap-2 text-[11px] text-zinc-400 leading-relaxed">
                    <div>
                      <span className="text-green-300">FORTE:</span> pode operar
                      somente com confirmação do DNA, Lista ou puxador.
                    </div>

                    <div>
                      <span className="text-blue-300">BOM:</span> janela boa,
                      mas exige confluência maior.
                    </div>

                    <div>
                      <span className="text-yellow-300">ATENÇÃO:</span> apenas
                      observar; não forçar entrada.
                    </div>

                    <div>
                      <span className="text-red-300">EVITAR:</span> horário
                      fraco ou ruim para leitura do branco.
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-8 rounded-3xl border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono flex items-center justify-between">
                  <span>Ranking operacional por hora</span>
                  <span className="text-yellow-300">
                    histórico {fmtNumber(loadedBrainHistoryTotal)} giros
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {bestOperationalHours.slice(0, 12).map((item) => (
                    <div
                      key={item.hour}
                      className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                            Horário
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-white">
                            {item.label}
                          </div>

                          <div className="mt-2">
                            <Badge
                              className={
                                item.status === "FORTE"
                                  ? "bg-green-500/15 text-green-300 border-green-500/30"
                                  : item.status === "BOM"
                                    ? "bg-blue-500/15 text-blue-300 border-blue-500/30"
                                    : item.status === "ATENCAO"
                                      ? "bg-yellow-500/15 text-yellow-300 border-yellow-500/30"
                                      : item.status === "EVITAR"
                                        ? "bg-red-500/15 text-red-300 border-red-500/30"
                                        : "bg-white/10 text-zinc-400 border-white/10"
                              }
                            >
                              {item.status}
                            </Badge>
                          </div>

                          <div className="mt-2 text-[10px] text-zinc-400 leading-relaxed">
                            {item.decision}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[9px] font-mono uppercase tracking-widest text-zinc-400">
                            Score
                          </div>

                          <div className="mt-1 text-3xl font-black font-mono text-yellow-300">
                            {item.finalScore}
                          </div>

                          <div className="text-[10px] text-zinc-400">/100</div>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-2">
                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Giros
                          </div>
                          <div className="text-sm font-black font-mono">
                            {fmtNumber(item.total)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Brancos
                          </div>
                          <div className="text-sm font-black font-mono">
                            {fmtNumber(item.whites)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Taxa
                          </div>
                          <div className="text-sm font-black font-mono">
                            {fmtPercent(item.whitePercent, 1)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-black/20 p-2">
                          <div className="text-[8px] text-zinc-400 font-mono uppercase">
                            Até 4 casas
                          </div>
                          <div className="text-sm font-black font-mono">
                            {fmtNumber(item.postWhiteReturns)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 rounded-xl border border-yellow-500/20 bg-yellow-500/10 p-3">
                        <div className="text-[8px] text-yellow-300 font-mono uppercase tracking-widest">
                          Melhores minutos da hora
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {item.bestMinutes.length > 0 ? (
                            item.bestMinutes.map((minuteItem) => (
                              <span
                                key={
                                  String(item.hour) +
                                  "-" +
                                  String(minuteItem.minute)
                                }
                                className={
                                  "rounded-full border px-2.5 py-1 text-[10px] font-black font-mono " +
                                  (minuteItem.status === "forte"
                                    ? "border-green-500/35 bg-green-500/15 text-green-300"
                                    : minuteItem.status === "bom"
                                      ? "border-blue-500/35 bg-blue-500/15 text-blue-300"
                                      : "border-yellow-500/35 bg-yellow-500/15 text-yellow-300")
                                }
                                title={
                                  "Minuto " +
                                  String(minuteItem.minute).padStart(2, "0") +
                                  " | score " +
                                  String(minuteItem.score) +
                                  "/100 | brancos " +
                                  String(minuteItem.whites) +
                                  " | taxa " +
                                  fmtPercent(minuteItem.whitePercent, 1)
                                }
                              >
                                {String(minuteItem.minute).padStart(2, "0")}m ·{" "}
                                {minuteItem.score}
                              </span>
                            ))
                          ) : (
                            <span className="text-[10px] text-zinc-400 font-mono">
                              sem minuto forte com amostra suficiente
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  {bestOperationalHours.length === 0 && (
                    <div className="md:col-span-2 p-8 text-center text-xs text-zinc-400 font-mono">
                      AINDA SEM BASE SUFICIENTE PARA MELHORES HORÁRIOS.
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
                <p className="text-xs text-zinc-400 leading-relaxed">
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
                      <div className="text-[9px] text-zinc-400 font-mono uppercase tracking-widest">
                        Numero
                      </div>

                      <div className="mt-1 text-3xl font-black font-mono text-yellow-300">
                        {item.number}
                      </div>

                      <div className="mt-1 text-xs text-zinc-400">
                        {item.count}x antes do branco nas ultimas 3h
                      </div>

                      <div
                        className={
                          "mt-2 text-[10px] font-mono uppercase tracking-widest " +
                          (item.label === "relevante"
                            ? "text-green-400"
                            : item.label === "apoio/contexto"
                              ? "text-yellow-300"
                              : "text-zinc-400")
                        }
                      >
                        {item.label}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-7 rounded-3xl border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono">
                  Leitura do Mentor
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {analysisReasons.map((reason, index) => (
                    <div
                      key={reason + "-" + String(index)}
                      className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-zinc-400"
                    >
                      <span className="text-yellow-300">●</span> {reason}
                    </div>
                  ))}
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

                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  O cérebro cruza Lista B35AL, horário atual, progressão para a
                  próxima hora, histórico, mercado ao vivo, puxadores, auditoria
                  verde e DNA do Branco Duplo.
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <PremiumMiniCard
                    label="Score final"
                    value={String(panelScore) + "/100"}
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
                    label="Modo cerebro"
                    value={brainMode}
                    detail={brainStatusLabel}
                    accent={brainAccent as any}
                  />

                  <PremiumMiniCard
                    label="DNA duplo"
                    value={String(doubleWhiteOperationalScore) + "/100"}
                    detail={doubleWhiteDNA.status}
                    accent={getSignalAccent(doubleWhiteDNA.status)}
                  />

                  <PremiumMiniCard
                    label="Mercado"
                    value={brainMarketMode}
                    detail="contexto atual"
                    accent="blue"
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-7 rounded-3xl border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono">
                  Explicação do Cérebro Adaptativo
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
                      className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[11px] text-zinc-400"
                    >
                      <span className="text-blue-300">●</span> {reason}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-12 rounded-3xl border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono">
                  Histórico carregado para o Cérebro
                </CardTitle>
              </CardHeader>

              <CardContent className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                <PremiumMiniCard
                  label="Cérebro recebido"
                  value={
                    fmtNumber(loadedBrainHistoryTotal) +
                    " / " +
                    fmtNumber(FULL_HISTORY_LIMIT)
                  }
                  detail={
                    loadedBrainHistoryTotal >= FULL_HISTORY_LIMIT
                      ? "histórico completo recebido pelo frontend"
                      : loadedBrainHistoryTotal > 0
                        ? "histórico completo em formação | faltam " +
                          fmtNumber(
                            Math.max(
                              0,
                              FULL_HISTORY_LIMIT - loadedBrainHistoryTotal,
                            ),
                          )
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
                  label="Brancos na base"
                  value={fmtNumber(displayedHistoryWhiteCount)}
                  detail={fmtPercent(historyWhitePercent)}
                  accent="white"
                />

                <PremiumMiniCard
                  label="Cérebro 3000"
                  value={
                    fmtNumber(loadedBrainHistoryTotal) +
                    "/" +
                    fmtNumber(LIVE_BRAIN_HISTORY_LIMIT)
                  }
                  detail={
                    loadedBrainHistoryTotal >= LIVE_BRAIN_HISTORY_LIMIT
                      ? "3000 carregado"
                      : loadedBrainHistoryTotal > 0
                        ? "base 3000 em formação | faltam " +
                          fmtNumber(
                            Math.max(
                              0,
                              LIVE_BRAIN_HISTORY_LIMIT -
                                loadedBrainHistoryTotal,
                            ),
                          )
                        : "aguardando histórico"
                  }
                  accent={
                    loadedBrainHistoryTotal >= LIVE_BRAIN_HISTORY_LIMIT
                      ? "green"
                      : loadedBrainHistoryTotal > 0
                        ? "gold"
                        : "red"
                  }
                />

                <PremiumMiniCard
                  label="Fonte do histórico"
                  value={historyUsingFallback ? "300 fallback" : "3000 cérebro"}
                  detail={
                    historyUsingFallback
                      ? "usando histórico curto do painel"
                      : "cérebro usando histórico completo"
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
                    : "base historica 3000"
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
                label="Brancos"
                value={fmtNumber(displayedHistoryWhiteCount)}
                detail={fmtPercent(historyWhitePercent)}
                accent="white"
              />

              <PremiumMiniCard
                label="Ao vivo"
                value={fmtNumber(liveSpins.length)}
                detail="painel 300 giros"
                accent="green"
              />

              <PremiumMiniCard
                label="DNA Duplo"
                value={String(doubleWhiteOperationalScore) + "/100"}
                detail={doubleWhiteDNA.status}
                accent={getSignalAccent(doubleWhiteDNA.status)}
              />
            </div>

            <Card className="border-white/10 bg-white/[0.022] backdrop-blur-sm shadow-sm overflow-hidden rounded-3xl">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-white/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono flex items-center justify-between gap-3">
                  <span>
                    Histórico 3000 - hora completa, quadrante e horario
                  </span>

                  <span className="text-yellow-300">
                    Branco: {historyWhitePercent.toFixed(2)}%
                  </span>
                </CardTitle>
              </CardHeader>

              <CardContent className="p-0 overflow-x-auto">
                <div className="min-w-[760px]">
                  <div className="grid grid-cols-[80px_90px_100px_120px_110px_1fr] gap-2 px-4 py-3 border-b border-white/10 bg-white/[0.03] text-[10px] text-zinc-400 font-mono uppercase tracking-widest">
                    <span>ID</span>
                    <span>Numero</span>
                    <span>Cor</span>
                    <span>Hora</span>
                    <span>Quadrante</span>
                    <span>Horario Brasilia</span>
                  </div>

                  <div className="h-[650px] overflow-y-auto custom-scrollbar">
                    {loadingHistory && historyRows.length === 0 && (
                      <div className="p-8 text-center text-xs text-zinc-400 font-mono">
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
                          <span className="text-[11px] font-mono text-zinc-400">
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

                          <span className="text-[11px] font-mono uppercase text-zinc-400">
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
                      <div className="p-8 text-center text-xs text-zinc-400 font-mono">
                        NENHUM GIRO ENCONTRADO. CONECTE O PAINEL OU IMPORTE UM
                        HISTÓRICO.
                      </div>
                    )}

                    {historyUsingFallback && historyRows.length > 0 && (
                      <div className="p-3 text-center text-[10px] text-yellow-300 font-mono uppercase tracking-widest bg-yellow-500/10 border-t border-yellow-500/20">
                        Histórico completo ainda não retornou a tabela de 3000
                        giros. Exibindo os 300 giros ao vivo como apoio
                        temporário.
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
                  Validação +{GREEN_VALIDATION_HOUSES}
                </h2>

                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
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
                    value={String(currentGreenValidation.score) + "/100"}
                    detail={currentGreenValidation.window}
                    accent={currentGreenValidation.active ? "green" : "gold"}
                  />

                  <PremiumMiniCard
                    label="DNA duplo"
                    value={doubleWhiteDNA.status}
                    detail={"casa " + doubleWhiteDNA.house}
                    accent={getSignalAccent(doubleWhiteDNA.status)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card className="xl:col-span-8 rounded-3xl border border-amber-300/10 bg-white/[0.022] shadow-[0_0_55px_rgba(251,191,36,0.06),inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3 pt-4 px-4 border-b border-amber-300/10">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-zinc-400 font-mono flex items-center justify-between">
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
                            <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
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
                              : "verde não confirmou"}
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
                          <p className="mt-3 text-[10px] text-zinc-400 leading-relaxed">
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
                    <p className="mt-2 text-sm text-zinc-400 max-w-2xl mx-auto leading-relaxed">
                      Ainda não existe histórico salvo de verdes confirmados ou
                      não confirmados. Quando o verde ativar, esta tela mostra a
                      casa atual, as casas restantes e depois registra se
                      confirmou ou não confirmou.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-lg font-bold font-mono uppercase tracking-tight">
                Motor Estatistico B0-B35
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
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
                label="DNA Duplo"
                value={String(doubleWhiteOperationalScore) + "/100"}
                detail={doubleWhiteDNA.status}
                accent={getSignalAccent(doubleWhiteDNA.status)}
              />
            </div>

            {modules.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {modules.map((mod) => (
                  <ModuleCard key={mod.id} mod={mod} />
                ))}
              </div>
            ) : (
              <div className="py-16 text-center text-zinc-400 font-mono text-sm">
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
  );
}
