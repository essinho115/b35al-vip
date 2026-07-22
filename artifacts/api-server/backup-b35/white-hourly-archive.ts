import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WHITE_HOURLY_ARCHIVE_MAX_DAYS = 60;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, "../../data");
const ARCHIVE_FILE = path.join(DATA_DIR, "b35al-white-hourly-archive.json");

export type WhiteHourlyArchiveHour = {
  hour: string;
  totalSpins: number;
  totalWhites: number;
  whiteMinutes: string[];
  whitePercent: number;
  averageGapMinutes: number | null;
  minGapMinutes: number | null;
  maxGapMinutes: number | null;
};

export type WhiteHourlyArchiveDay = {
  dateKey: string;
  label: string;
  totalSpins: number;
  totalWhites: number;
  whitePercent: number;
  hours: WhiteHourlyArchiveHour[];
  updatedAt: string;
};

function safeNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isWhiteSpin(spin: any): boolean {
  const number = safeNumber(
    spin?.number ?? spin?.roll ?? spin?.result ?? spin?.value,
  );

  const color = String(
    spin?.color ?? spin?.cor ?? spin?.resultColor ?? spin?.result_color ?? "",
  ).toLowerCase();

  return (
    number === 0 || color === "white" || color === "branco" || color === "0"
  );
}

function parseSpinDate(spin: any): Date | null {
  const raw =
    spin?.createdAt ??
    spin?.created_at ??
    spin?.timestamp ??
    spin?.time ??
    spin?.date ??
    null;

  if (!raw) return null;

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed;

  if (typeof raw === "string") {
    const match = raw.match(/(\d{2}):(\d{2})(?::(\d{2}))?/);

    if (match) {
      const now = new Date();
      const date = new Date(now);

      date.setHours(
        Number(match[1]),
        Number(match[2]),
        Number(match[3] ?? 0),
        0,
      );

      return date;
    }
  }

  return null;
}

function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDateLabel(date: Date): string {
  return date.toLocaleDateString("pt-BR");
}

function formatHourKey(date: Date): string {
  return String(date.getHours()).padStart(2, "0") + "h";
}

function formatMinuteKey(date: Date): string {
  return String(date.getMinutes()).padStart(2, "0");
}

function minutesBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

function calculateGapStats(dates: Date[]) {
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

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

export async function readWhiteHourlyArchive(): Promise<
  WhiteHourlyArchiveDay[]
> {
  try {
    await ensureDataDir();

    const raw = await fs.readFile(ARCHIVE_FILE, "utf8");
    const parsed = JSON.parse(raw);

    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function writeWhiteHourlyArchive(days: WhiteHourlyArchiveDay[]) {
  await ensureDataDir();

  const ordered = [...days]
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, WHITE_HOURLY_ARCHIVE_MAX_DAYS);

  await fs.writeFile(ARCHIVE_FILE, JSON.stringify(ordered, null, 2), "utf8");

  return ordered;
}

export function mergeWhiteHourlyArchiveDays(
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

export function buildWhiteHourlyArchiveDaysFromSpins(
  spins: any[],
): WhiteHourlyArchiveDay[] {
  const groupedByDay = new Map<string, Array<{ spin: any; date: Date }>>();

  for (const spin of spins) {
    const date = parseSpinDate(spin);
    if (!date) continue;

    const dateKey = formatDateKey(date);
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
            (item) => formatHourKey(item.date) === hour,
          );

          const whiteItems = hourItems.filter((item) => isWhiteSpin(item.spin));

          const whiteDates = whiteItems
            .map((item) => item.date)
            .sort((a, b) => a.getTime() - b.getTime());

          const gapStats = calculateGapStats(whiteDates);

          const totalSpins = hourItems.length;
          const totalWhites = whiteItems.length;

          return {
            hour,
            totalSpins,
            totalWhites,
            whiteMinutes: whiteDates.map(formatMinuteKey),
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
        label: formatDateLabel(sampleDate),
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

export async function syncWhiteHourlyArchiveFromSpins(spins: any[]) {
  const previous = await readWhiteHourlyArchive();
  const incoming = buildWhiteHourlyArchiveDaysFromSpins(spins);
  const merged = mergeWhiteHourlyArchiveDays(previous, incoming);

  return writeWhiteHourlyArchive(merged);
}

export async function syncWhiteHourlyArchiveFromDays(
  incomingDays: WhiteHourlyArchiveDay[],
) {
  const previous = await readWhiteHourlyArchive();
  const merged = mergeWhiteHourlyArchiveDays(previous, incomingDays);

  return writeWhiteHourlyArchive(merged);
}
