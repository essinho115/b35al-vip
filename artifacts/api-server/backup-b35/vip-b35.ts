import { asc } from "drizzle-orm";
import { db, spinsTable, type Spin } from "@workspace/db";

const TZ = "America/Sao_Paulo";

const spPartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export interface B35Module {
  id: string;
  name: string;
  active: boolean;
  strength: number;
  description: string;
  details: Record<string, unknown>;
}

export interface B35Summary {
  activeModules: number;
  totalModules: number;
  averageStrength: number;
  strongestModules: Array<{ id: string; name: string; strength: number }>;
}

export interface PercentageEngine {
  whiteRateAll: number;
  whiteRate24h: number;
  whiteRate7d: number;
  whiteRate30d: number;
  whiteRateLast100: number;
  whiteRateLast300: number;
  currentAbsence: number;
  averageGap: number;
  maxGap: number;
  absencePressure: number;
  quadrantPressure: number;
  minutePressure: number;
  flowPressure: number;
  statisticalStrength: number;
  level: string;
  label: string;
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 10000) / 100;
}

/** Extract hour (0-23) and minute (0-59) in America/Sao_Paulo time. */
function spParts(date: Date): { hour: number; minute: number } {
  const parts = spPartsFormatter.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return { hour, minute };
}

function isWhite(s: Spin): boolean {
  return s.color === "white" || s.number === 0;
}

/** Quadrant by minute-of-hour (B9 rules). */
function minuteQuadrant(minute: number): "Q1" | "Q2" | "Q3" | "Q4" {
  if (minute <= 14) return "Q1";
  if (minute <= 29) return "Q2";
  if (minute <= 44) return "Q3";
  return "Q4";
}

const PULLERS = [13, 14, 1, 7, 9];

interface Metrics {
  all: Spin[];
  total: number;
  whiteCount: number;
  whiteRateAll: number;
  whiteRate24h: number;
  whiteRate7d: number;
  whiteRate30d: number;
  whiteRateLast100: number;
  whiteRateLast300: number;
  currentAbsence: number;
  averageGap: number;
  maxGap: number;
  gaps: number[];
  numbers: number[];
  colors: string[];
  minutes: number[];
  hours: number[];
  quadrants: Array<"Q1" | "Q2" | "Q3" | "Q4">;
  whiteMinuteCounts: number[]; // minute-of-hour 0-59
  whiteHourCounts: number[]; // 0-23
  whiteQuadrantCounts: Record<string, number>;
  quadrantTotals: Record<string, number>;
  now: Date;
  currentMinute: number;
  currentHour: number;
  currentQuadrant: string;
  absencePressure: number;
  quadrantPressure: number;
  minutePressure: number;
  flowPressure: number;
}

function windowRate(all: Spin[], now: number, ms: number): number {
  const sub = all.filter((s) => now - new Date(s.createdAt).getTime() <= ms);
  const w = sub.filter(isWhite).length;
  return pct(w, sub.length);
}

function buildMetrics(all: Spin[]): Metrics {
  const now = new Date();
  const nowMs = now.getTime();
  const total = all.length;
  const whiteCount = all.filter(isWhite).length;

  const numbers = all.map((s) => s.number);
  const colors = all.map((s) => (isWhite(s) ? "white" : s.color));
  const parts = all.map((s) => spParts(new Date(s.createdAt)));
  const minutes = parts.map((p) => p.minute);
  const hours = parts.map((p) => p.hour);
  const quadrants = minutes.map(minuteQuadrant);

  const whiteMinuteCounts = new Array<number>(60).fill(0);
  const whiteHourCounts = new Array<number>(24).fill(0);
  const whiteQuadrantCounts: Record<string, number> = {
    Q1: 0,
    Q2: 0,
    Q3: 0,
    Q4: 0,
  };
  const quadrantTotals: Record<string, number> = {
    Q1: 0,
    Q2: 0,
    Q3: 0,
    Q4: 0,
  };
  for (let i = 0; i < all.length; i++) {
    quadrantTotals[quadrants[i]!] = (quadrantTotals[quadrants[i]!] ?? 0) + 1;
    if (isWhite(all[i]!)) {
      whiteMinuteCounts[minutes[i]!] += 1;
      whiteHourCounts[hours[i]!] += 1;
      whiteQuadrantCounts[quadrants[i]!] =
        (whiteQuadrantCounts[quadrants[i]!] ?? 0) + 1;
    }
  }

  // Absence + gaps
  const whiteIdx: number[] = [];
  for (let i = 0; i < all.length; i++) if (isWhite(all[i]!)) whiteIdx.push(i);
  let currentAbsence = 0;
  for (let i = all.length - 1; i >= 0; i--) {
    if (isWhite(all[i]!)) break;
    currentAbsence += 1;
  }
  const gaps: number[] = [];
  for (let i = 1; i < whiteIdx.length; i++) {
    gaps.push(whiteIdx[i]! - whiteIdx[i - 1]! - 1);
  }
  const averageGap =
    gaps.length > 0
      ? round1(gaps.reduce((a, b) => a + b, 0) / gaps.length)
      : 0;
  const maxGap = gaps.length > 0 ? Math.max(...gaps) : currentAbsence;

  const whiteRateAll = pct(whiteCount, total);
  const day = 24 * 60 * 60 * 1000;
  const whiteRate24h = windowRate(all, nowMs, day);
  const whiteRate7d = windowRate(all, nowMs, 7 * day);
  const whiteRate30d = windowRate(all, nowMs, 30 * day);
  const last100 = all.slice(-100);
  const last300 = all.slice(-300);
  const whiteRateLast100 = pct(last100.filter(isWhite).length, last100.length);
  const whiteRateLast300 = pct(last300.filter(isWhite).length, last300.length);

  const spNow = spParts(now);
  const currentMinute = spNow.minute;
  const currentHour = spNow.hour;
  const currentQuadrant = minuteQuadrant(currentMinute);

  // Pressures (0-100, purely descriptive)
  const absencePressure =
    averageGap > 0 ? clamp((currentAbsence / averageGap) * 50) : 0;

  const curQuadWhitePct = pct(
    whiteQuadrantCounts[currentQuadrant] ?? 0,
    quadrantTotals[currentQuadrant] ?? 0,
  );
  const quadrantPressure =
    whiteRateAll > 0 ? clamp((curQuadWhitePct / whiteRateAll) * 50) : 0;

  const curMinuteTotal = minutes.filter((m) => m === currentMinute).length;
  const curMinuteWhitePct = pct(
    whiteMinuteCounts[currentMinute] ?? 0,
    curMinuteTotal,
  );
  const minutePressure =
    whiteRateAll > 0 ? clamp((curMinuteWhitePct / whiteRateAll) * 50) : 0;

  const flowPressure = computeFlowPressure(numbers, colors);

  return {
    all,
    total,
    whiteCount,
    whiteRateAll,
    whiteRate24h,
    whiteRate7d,
    whiteRate30d,
    whiteRateLast100,
    whiteRateLast300,
    currentAbsence,
    averageGap,
    maxGap,
    gaps,
    numbers,
    colors,
    minutes,
    hours,
    quadrants,
    whiteMinuteCounts,
    whiteHourCounts,
    whiteQuadrantCounts,
    quadrantTotals,
    now,
    currentMinute,
    currentHour,
    currentQuadrant,
    absencePressure: round1(absencePressure),
    quadrantPressure: round1(quadrantPressure),
    minutePressure: round1(minutePressure),
    flowPressure: round1(flowPressure),
  };
}

function computeFlowPressure(numbers: number[], colors: string[]): number {
  if (numbers.length < 5) return 0;
  const recentN = numbers.slice(-10);
  const recentC = colors.slice(-10);

  // Pullers presence
  const pullersFound = recentN.filter((n) => PULLERS.includes(n)).length;
  const pullerScore = clamp((pullersFound / recentN.length) * 100);

  // Twins in recent flow
  let twins = 0;
  for (let i = 1; i < recentN.length; i++) {
    if (recentN[i] === recentN[i - 1]) twins += 1;
  }
  const twinScore = clamp(twins * 40);

  // Color alternation
  let alternations = 0;
  const nonWhite = recentC.filter((c) => c !== "white");
  for (let i = 1; i < nonWhite.length; i++) {
    if (nonWhite[i] !== nonWhite[i - 1]) alternations += 1;
  }
  const altScore =
    nonWhite.length > 1
      ? clamp((alternations / (nonWhite.length - 1)) * 100)
      : 0;

  return clamp(pullerScore * 0.4 + twinScore * 0.3 + altScore * 0.3);
}

function currentSurf(colors: string[]): { color: string; streak: number } {
  if (colors.length === 0) return { color: "", streak: 0 };
  const last = colors[colors.length - 1]!;
  let streak = 0;
  for (let i = colors.length - 1; i >= 0; i--) {
    if (colors[i] === last) streak += 1;
    else break;
  }
  return { color: last, streak };
}

function mod(
  id: string,
  name: string,
  strength: number,
  description: string,
  details: Record<string, unknown> = {},
): B35Module {
  const s = clamp(Math.round(strength));
  return { id, name, active: s >= 50, strength: s, description, details };
}

function buildModules(m: Metrics): B35Module[] {
  const enough = m.total >= 20;
  const list: B35Module[] = [];

  // B0 — Leitura Inicial da Hora
  {
    const inHour = m.hours.filter((h) => h === m.currentHour).length;
    const whitesHour = m.whiteHourCounts[m.currentHour] ?? 0;
    const hourPct = pct(whitesHour, inHour);
    const strength =
      enough && m.whiteRateAll > 0
        ? clamp((hourPct / m.whiteRateAll) * 50)
        : 0;
    list.push(
      mod("B0", "Leitura Inicial da Hora", strength, "Giros e brancos na hora atual.", {
        hora: m.currentHour,
        giros: inHour,
        brancos: whitesHour,
        frequencia: hourPct,
      }),
    );
  }

  // B1 — Estatística Geral do Branco
  {
    const strength = enough ? clamp((m.whiteRateAll / 6.67) * 50) : 0;
    list.push(
      mod("B1", "Estatística Geral do Branco", strength, "Frequência geral do branco no banco.", {
        frequenciaGeral: m.whiteRateAll,
        totalBrancos: m.whiteCount,
        totalGiros: m.total,
      }),
    );
  }

  // B2 — Distribuição dos Brancos
  {
    const topHour = m.whiteHourCounts.indexOf(Math.max(...m.whiteHourCounts));
    const topMinute = m.whiteMinuteCounts.indexOf(
      Math.max(...m.whiteMinuteCounts),
    );
    const topQuad = Object.entries(m.whiteQuadrantCounts).sort(
      (a, b) => b[1] - a[1],
    )[0]?.[0];
    const maxMin = Math.max(0, ...m.whiteMinuteCounts);
    const avgMin = m.whiteCount / 60;
    const strength =
      enough && avgMin > 0 ? clamp((maxMin / avgMin) * 20) : 0;
    list.push(
      mod("B2", "Distribuição dos Brancos", strength, "Distribuição por hora, minuto e quadrante.", {
        horaMaisForte: m.whiteCount > 0 ? topHour : null,
        minutoMaisForte: m.whiteCount > 0 ? topMinute : null,
        quadranteMaisForte: m.whiteCount > 0 ? topQuad : null,
      }),
    );
  }

  // B3 — Zonas Fortes de Minuto
  {
    const ranked = m.whiteMinuteCounts
      .map((c, minute) => ({ minute, c }))
      .filter((x) => x.c > 0)
      .sort((a, b) => b.c - a.c)
      .slice(0, 5);
    const topMinutes = ranked.map((r) => r.minute);
    const strength =
      enough && topMinutes.includes(m.currentMinute)
        ? clamp(60 + (ranked[0]?.c ?? 0) * 5)
        : enough
          ? 20
          : 0;
    list.push(
      mod("B3", "Zonas Fortes de Minuto", strength, "Minutos com maior frequência histórica de branco.", {
        minutosFortes: topMinutes,
        minutoAtual: m.currentMinute,
      }),
    );
  }

  // B4 — Ausência Atual do Branco
  list.push(
    mod("B4", "Ausência Atual do Branco", enough ? m.absencePressure : 0, "Giros desde o último branco.", {
      ausenciaAtual: m.currentAbsence,
      mediaEntreBrancos: m.averageGap,
    }),
  );

  // B5 — Puxadores do Branco
  {
    const recent = m.numbers.slice(-10);
    const found = recent.filter((n) => PULLERS.includes(n));
    const strength = enough ? clamp((found.length / 10) * 100) : 0;
    list.push(
      mod("B5", "Puxadores do Branco", strength, "Números fortes no fluxo recente: 13, 14, 1, 7 e 9.", {
        puxadores: PULLERS,
        encontradosRecentes: found,
      }),
    );
  }

  // B6 — Gêmeas
  {
    const recent = m.numbers.slice(-12);
    let twins = 0;
    let lastTwin: number | null = null;
    for (let i = 1; i < recent.length; i++) {
      if (recent[i] === recent[i - 1]) {
        twins += 1;
        lastTwin = recent[i]!;
      }
    }
    const strength = enough ? clamp(twins * 45) : 0;
    list.push(
      mod("B6", "Gêmeas", strength, "Números repetidos em sequência no fluxo recente.", {
        gemeasRecentes: twins,
        ultimaGemea: lastTwin,
      }),
    );
  }

  // B7 — Trincas
  {
    const recent = m.numbers.slice(-15);
    let trics = 0;
    let lastTric: number | null = null;
    for (let i = 2; i < recent.length; i++) {
      if (recent[i] === recent[i - 1] && recent[i] === recent[i - 2]) {
        trics += 1;
        lastTric = recent[i]!;
      }
    }
    const strength = enough ? clamp(trics * 70) : 0;
    list.push(
      mod("B7", "Trincas", strength, "Três números iguais em sequência.", {
        trincasRecentes: trics,
        ultimaTrinca: lastTric,
      }),
    );
  }

  // B8 — DNA Curto
  {
    const last5 = m.numbers.slice(-5);
    const last10 = m.numbers.slice(-10);
    const last20 = m.numbers.slice(-20);
    const w20 = last20.filter((n) => n === 0).length;
    const density = pct(w20, last20.length);
    const strength =
      enough && m.whiteRateAll > 0
        ? clamp((density / m.whiteRateAll) * 50)
        : 0;
    list.push(
      mod("B8", "DNA Curto", strength, "Últimos 5, 10 e 20 números do fluxo.", {
        ultimos5: last5,
        ultimos10: last10,
        ultimos20: last20,
      }),
    );
  }

  // B9 — Quadrantes
  {
    const curWhitePct = pct(
      m.whiteQuadrantCounts[m.currentQuadrant] ?? 0,
      m.quadrantTotals[m.currentQuadrant] ?? 0,
    );
    const strength =
      enough && m.whiteRateAll > 0
        ? clamp((curWhitePct / m.whiteRateAll) * 50)
        : 0;
    const detalhes: Record<string, unknown> = {};
    for (const q of ["Q1", "Q2", "Q3", "Q4"]) {
      detalhes[q] = {
        giros: m.quadrantTotals[q] ?? 0,
        brancos: m.whiteQuadrantCounts[q] ?? 0,
        frequencia: pct(m.whiteQuadrantCounts[q] ?? 0, m.quadrantTotals[q] ?? 0),
      };
    }
    list.push(
      mod("B9", "Quadrantes", strength, "Q1 00–14, Q2 15–29, Q3 30–44, Q4 45–59 (minutos).", {
        quadranteAtual: m.currentQuadrant,
        quadrantes: detalhes,
      }),
    );
  }

  // B10 — Distância Média Entre Brancos
  {
    const ratio = m.averageGap > 0 ? m.currentAbsence / m.averageGap : 0;
    const strength = enough ? clamp(ratio * 50) : 0;
    list.push(
      mod("B10", "Distância Média Entre Brancos", strength, "Compara ausência atual com a média histórica.", {
        ausenciaAtual: m.currentAbsence,
        mediaHistorica: m.averageGap,
        proporcao: round1(ratio),
      }),
    );
  }

  // B11 — DNA de Cor
  {
    const lastColors = m.colors.slice(-8);
    const whitesRecent = lastColors.filter((c) => c === "white").length;
    const strength = enough ? clamp(whitesRecent * 40) : 0;
    list.push(
      mod("B11", "DNA de Cor", strength, "Sequência recente de cores.", {
        sequenciaCores: lastColors,
      }),
    );
  }

  // B12 — Alternância
  {
    const recent = m.colors.slice(-12).filter((c) => c !== "white");
    let alt = 0;
    for (let i = 1; i < recent.length; i++)
      if (recent[i] !== recent[i - 1]) alt += 1;
    const strength =
      enough && recent.length > 1 ? clamp((alt / (recent.length - 1)) * 100) : 0;
    list.push(
      mod("B12", "Alternância", strength, "Mede alternância entre vermelho e preto.", {
        alternancias: alt,
        amostra: recent.length,
      }),
    );
  }

  // B13 — Surf de Cor
  {
    const nonWhite = m.colors.filter((c) => c !== "white");
    const surf = currentSurf(nonWhite);
    const strength = enough ? clamp(surf.streak * 25) : 0;
    list.push(
      mod("B13", "Surf de Cor", strength, "Sequência atual da mesma cor.", {
        cor: surf.color,
        sequencia: surf.streak,
      }),
    );
  }

  // B14 — Quebra de Surf
  {
    const nonWhite = m.colors.filter((c) => c !== "white");
    let broke = false;
    let prevStreak = 0;
    if (nonWhite.length >= 4) {
      const last = nonWhite[nonWhite.length - 1]!;
      const prev = nonWhite[nonWhite.length - 2]!;
      if (last !== prev) {
        broke = true;
        for (let i = nonWhite.length - 2; i >= 0; i--) {
          if (nonWhite[i] === prev) prevStreak += 1;
          else break;
        }
      }
    }
    const strength = enough && broke ? clamp(30 + prevStreak * 20) : 0;
    list.push(
      mod("B14", "Quebra de Surf", strength, "Detecta quebra recente de sequência de cor.", {
        quebrou: broke,
        sequenciaAnterior: prevStreak,
      }),
    );
  }

  // B15 — Pressão de Fluxo
  list.push(
    mod("B15", "Pressão de Fluxo", enough ? m.flowPressure : 0, "Combina surf, alternância, puxadores, gêmeas e trincas.", {
      pressaoFluxo: m.flowPressure,
    }),
  );

  // B16 — Filtros Complementares
  {
    const avg =
      (m.absencePressure + m.quadrantPressure + m.minutePressure) / 3;
    const strength = enough ? clamp(avg) : 0;
    list.push(
      mod("B16", "Filtros Complementares", strength, "Agrupa filtros menores de apoio estatístico.", {
        pressaoAusencia: m.absencePressure,
        pressaoQuadrante: m.quadrantPressure,
        pressaoMinuto: m.minutePressure,
      }),
    );
  }

  // B17 — Retorno Pós-Ausência
  {
    const above = m.averageGap > 0 && m.currentAbsence > m.averageGap;
    const strength =
      enough && above
        ? clamp(((m.currentAbsence - m.averageGap) / m.averageGap) * 100)
        : 0;
    list.push(
      mod("B17", "Retorno Pós-Ausência", strength, "Detecta ausência acima da média histórica.", {
        acimaDaMedia: above,
        ausenciaAtual: m.currentAbsence,
        media: m.averageGap,
      }),
    );
  }

  // B18 — M5
  {
    const isM5 = m.currentMinute % 5 === 0;
    let m5Whites = 0;
    let m5Total = 0;
    for (let i = 0; i < m.all.length; i++) {
      if (m.minutes[i]! % 5 === 0) {
        m5Total += 1;
        if (isWhite(m.all[i]!)) m5Whites += 1;
      }
    }
    const m5Pct = pct(m5Whites, m5Total);
    const strength =
      enough && isM5 && m.whiteRateAll > 0
        ? clamp((m5Pct / m.whiteRateAll) * 50)
        : 0;
    list.push(
      mod("B18", "M5", strength, "Minutos múltiplos de 5 (00, 05, 10 ...).", {
        minutoAtualEhM5: isM5,
        frequenciaM5: m5Pct,
      }),
    );
  }

  // B19 — Minutos Repetidores
  {
    const repeaters = m.whiteMinuteCounts
      .map((c, minute) => ({ minute, c }))
      .filter((x) => x.c >= 2)
      .map((x) => x.minute);
    const strength =
      enough && repeaters.includes(m.currentMinute) ? 65 : enough ? 15 : 0;
    list.push(
      mod("B19", "Minutos Repetidores", strength, "Minutos que repetem branco historicamente.", {
        minutosRepetidores: repeaters,
        minutoAtual: m.currentMinute,
      }),
    );
  }

  // B20 — Branco Dentado
  {
    let strength = 0;
    let variance = 0;
    if (enough && m.gaps.length >= 3) {
      const mean = m.gaps.reduce((a, b) => a + b, 0) / m.gaps.length;
      variance =
        m.gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / m.gaps.length;
      const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
      strength = clamp(cv * 80);
    }
    list.push(
      mod("B20", "Branco Dentado", strength, "Intervalos irregulares/serrilhados entre brancos.", {
        variancia: round1(variance),
        amostraGaps: m.gaps.length,
      }),
    );
  }

  // B21 — Branco em 4 Casas
  {
    let within4 = 0;
    for (const g of m.gaps) if (g <= 4) within4 += 1;
    const proportion = pct(within4, m.gaps.length);
    const strength = enough ? clamp(proportion) : 0;
    list.push(
      mod("B21", "Branco em 4 Casas", strength, "Novo branco até 4 giros após o anterior (estatística histórica).", {
        casosAte4: within4,
        totalIntervalos: m.gaps.length,
        proporcao: proportion,
      }),
    );
  }

  // B22 — Branco Duplo
  {
    let doubles = 0;
    for (const g of m.gaps) if (g === 0) doubles += 1;
    const strength = enough ? clamp(doubles * 30) : 0;
    list.push(
      mod("B22", "Branco Duplo", strength, "Branco seguido de branco ou repetição muito curta.", {
        brancosDuplos: doubles,
      }),
    );
  }

  // B23 — Pós-Branco Vivo
  {
    const alive = m.currentAbsence <= 4;
    const strength = enough && alive ? clamp(100 - m.currentAbsence * 20) : 0;
    list.push(
      mod("B23", "Pós-Branco Vivo", strength, "Mantém leitura estatística viva por algumas casas após o branco.", {
        girosDesdeBranco: m.currentAbsence,
        vivo: alive,
      }),
    );
  }

  // B24 — Eco Vertical / Coluna
  {
    const maxMinute = Math.max(0, ...m.whiteMinuteCounts);
    const strength = enough ? clamp(maxMinute * 20) : 0;
    const echoMinute = m.whiteMinuteCounts.indexOf(maxMinute);
    list.push(
      mod("B24", "Eco Vertical / Coluna", strength, "Repetição de branco no mesmo minuto ou próximo.", {
        minutoEco: m.whiteCount > 0 ? echoMinute : null,
        repeticoes: maxMinute,
      }),
    );
  }

  // B25 — Eco 10 Minutos
  {
    const whiteTimes = m.all
      .filter(isWhite)
      .map((s) => new Date(s.createdAt).getTime());
    let near10 = 0;
    for (let i = 1; i < whiteTimes.length; i++) {
      const diffMin = (whiteTimes[i]! - whiteTimes[i - 1]!) / 60000;
      if (Math.abs(diffMin - 10) <= 1.5) near10 += 1;
    }
    const strength =
      enough && whiteTimes.length > 1
        ? clamp((near10 / (whiteTimes.length - 1)) * 100)
        : 0;
    list.push(
      mod("B25", "Eco 10 Minutos", strength, "Brancos com diferença aproximada de 10 minutos.", {
        casosProximos10min: near10,
      }),
    );
  }

  // B26 — Ciclo de Ausência
  {
    const ratio = m.averageGap > 0 ? m.currentAbsence / m.averageGap : 0;
    let classification = "baixa";
    let strength = 0;
    if (ratio >= 2) {
      classification = "extrema";
      strength = 90;
    } else if (ratio >= 1.5) {
      classification = "alta";
      strength = 70;
    } else if (ratio >= 1) {
      classification = "média";
      strength = 50;
    } else {
      classification = "baixa";
      strength = clamp(ratio * 40);
    }
    if (!enough) strength = 0;
    list.push(
      mod("B26", "Ciclo de Ausência", strength, "Classifica a ausência atual: baixa, média, alta ou extrema.", {
        classificacao: classification,
        proporcao: round1(ratio),
      }),
    );
  }

  // B27 — Ciclo de Retorno
  {
    // Historical: for gaps, how often a white returned within [avg, avg*1.5]
    let inBand = 0;
    for (const g of m.gaps)
      if (m.averageGap > 0 && g >= m.averageGap && g <= m.averageGap * 1.5)
        inBand += 1;
    const bandProp = pct(inBand, m.gaps.length);
    const inBandNow =
      m.averageGap > 0 &&
      m.currentAbsence >= m.averageGap &&
      m.currentAbsence <= m.averageGap * 1.5;
    const strength = enough ? clamp(inBandNow ? 50 + bandProp / 2 : bandProp / 2) : 0;
    list.push(
      mod("B27", "Ciclo de Retorno", strength, "Faixas de ausência onde o branco costuma retornar historicamente.", {
        faixaAtual: inBandNow,
        proporcaoNaFaixa: bandProp,
      }),
    );
  }

  // B28 — Abundância de Brancos
  {
    const last50 = m.all.slice(-50);
    const w = last50.filter(isWhite).length;
    const recentRate = pct(w, last50.length);
    const strength =
      enough && m.whiteRateAll > 0
        ? clamp((recentRate / m.whiteRateAll) * 50)
        : 0;
    list.push(
      mod("B28", "Abundância de Brancos", strength, "Períodos com muitos brancos próximos.", {
        brancosUltimos50: w,
        frequenciaRecente: recentRate,
      }),
    );
  }

  // B29 — Escassez de Brancos
  {
    const last50 = m.all.slice(-50);
    const w = last50.filter(isWhite).length;
    const recentRate = pct(w, last50.length);
    const strength =
      enough && m.whiteRateAll > 0 && recentRate < m.whiteRateAll
        ? clamp(((m.whiteRateAll - recentRate) / m.whiteRateAll) * 100)
        : 0;
    list.push(
      mod("B29", "Escassez de Brancos", strength, "Períodos longos com poucos ou nenhum branco.", {
        brancosUltimos50: w,
        frequenciaRecente: recentRate,
      }),
    );
  }

  // B30 — Similaridade Histórica
  {
    const lastColors = m.colors.slice(-5).join(",");
    let matches = 0;
    let followedByWhite = 0;
    if (enough && m.colors.length >= 25) {
      for (let i = 0; i <= m.colors.length - 6; i++) {
        const window = m.colors.slice(i, i + 5).join(",");
        if (window === lastColors) {
          matches += 1;
          if (m.colors[i + 5] === "white") followedByWhite += 1;
        }
      }
    }
    const strength = matches > 0 ? clamp((followedByWhite / matches) * 100) : 0;
    list.push(
      mod("B30", "Similaridade Histórica", strength, "Compara o DNA recente com padrões históricos parecidos.", {
        padrao: lastColors,
        ocorrencias: matches,
        seguidoDeBranco: followedByWhite,
      }),
    );
  }

  // B31 — Pressão por Quadrante Atual
  list.push(
    mod("B31", "Pressão por Quadrante Atual", enough ? m.quadrantPressure : 0, "Mede se o quadrante atual concentra brancos.", {
      quadranteAtual: m.currentQuadrant,
      pressao: m.quadrantPressure,
    }),
  );

  // B32 — Pressão por Minuto Atual
  list.push(
    mod("B32", "Pressão por Minuto Atual", enough ? m.minutePressure : 0, "Mede se o minuto atual tem repetição histórica de branco.", {
      minutoAtual: m.currentMinute,
      pressao: m.minutePressure,
    }),
  );

  // B33 — Ranking de Puxadores
  {
    const before: Record<number, number> = {};
    for (let i = 1; i < m.all.length; i++) {
      if (isWhite(m.all[i]!)) {
        const prev = m.numbers[i - 1]!;
        before[prev] = (before[prev] ?? 0) + 1;
      }
    }
    const ranking = Object.entries(before)
      .map(([n, c]) => ({ numero: Number(n), vezes: c }))
      .sort((a, b) => b.vezes - a.vezes)
      .slice(0, 5);
    const topSet = ranking.map((r) => r.numero);
    const recent = m.numbers.slice(-3);
    const hit = recent.some((n) => topSet.includes(n));
    const strength = enough && ranking.length > 0 ? (hit ? 65 : 20) : 0;
    list.push(
      mod("B33", "Ranking de Puxadores", strength, "Ranking histórico dos números antes do branco.", {
        ranking,
        fluxoRecente: recent,
      }),
    );
  }

  // B34 — Auditoria Estatística (depends on others)
  {
    const ranked = [...list]
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 5)
      .map((x) => ({ id: x.id, name: x.name, strength: x.strength }));
    const avgTop =
      ranked.length > 0
        ? ranked.reduce((a, b) => a + b.strength, 0) / ranked.length
        : 0;
    list.push(
      mod("B34", "Auditoria Estatística", enough ? clamp(avgTop) : 0, "Mostra quais módulos mais pesam na força estatística.", {
        modulosMaisFortes: ranked,
      }),
    );
  }

  // B35 — Abundância Pós-Branco
  {
    // Historical: after a white, how many whites appear within the next 4 spins
    const whiteIdx: number[] = [];
    for (let i = 0; i < m.all.length; i++) if (isWhite(m.all[i]!)) whiteIdx.push(i);
    let continued = 0;
    for (const idx of whiteIdx) {
      for (let k = 1; k <= 4; k++) {
        if (idx + k < m.all.length && isWhite(m.all[idx + k]!)) {
          continued += 1;
          break;
        }
      }
    }
    const proportion = pct(continued, whiteIdx.length);
    const activeNow = m.currentAbsence <= 4;
    const strength = enough && activeNow ? clamp(proportion) : 0;
    list.push(
      mod("B35", "Abundância Pós-Branco", strength, "Após sair branco, mede a continuidade até 4 casas.", {
        continuidadeHistorica: proportion,
        girosDesdeBranco: m.currentAbsence,
        ativoAgora: activeNow,
      }),
    );
  }

  return list;
}

function buildSummary(modules: B35Module[]): B35Summary {
  const active = modules.filter((mm) => mm.active);
  const averageStrength =
    modules.length > 0
      ? round1(modules.reduce((a, b) => a + b.strength, 0) / modules.length)
      : 0;
  const strongestModules = [...modules]
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 5)
    .map((mm) => ({ id: mm.id, name: mm.name, strength: mm.strength }));
  return {
    activeModules: active.length,
    totalModules: modules.length,
    averageStrength,
    strongestModules,
  };
}

function buildEngine(m: Metrics, modules: B35Module[]): PercentageEngine {
  const baseStrength = clamp(
    m.absencePressure * 0.4 +
      m.quadrantPressure * 0.2 +
      m.minutePressure * 0.2 +
      m.flowPressure * 0.2,
  );
  const active = modules.filter((mm) => mm.active);
  const b35Average =
    active.length > 0
      ? active.reduce((a, b) => a + b.strength, 0) / active.length
      : 0;
  const statisticalStrength = clamp(
    Math.round(baseStrength * 0.65 + b35Average * 0.35),
  );

  let level = "red";
  let label = "Baixa confluência estatística para branco";
  if (statisticalStrength >= 85) {
    level = "diamond";
    label = "Pico estatístico histórico para branco";
  } else if (statisticalStrength >= 65) {
    level = "green";
    label = "Alta confluência estatística para branco";
  } else if (statisticalStrength >= 40) {
    level = "yellow";
    label = "Observação estatística para branco";
  }

  return {
    whiteRateAll: m.whiteRateAll,
    whiteRate24h: m.whiteRate24h,
    whiteRate7d: m.whiteRate7d,
    whiteRate30d: m.whiteRate30d,
    whiteRateLast100: m.whiteRateLast100,
    whiteRateLast300: m.whiteRateLast300,
    currentAbsence: m.currentAbsence,
    averageGap: m.averageGap,
    maxGap: m.maxGap,
    absencePressure: m.absencePressure,
    quadrantPressure: m.quadrantPressure,
    minutePressure: m.minutePressure,
    flowPressure: m.flowPressure,
    statisticalStrength,
    level,
    label,
  };
}

export async function computeB35(): Promise<{
  percentageEngine: PercentageEngine;
  b35Modules: B35Module[];
  b35Summary: B35Summary;
}> {
  const all = await db
    .select()
    .from(spinsTable)
    .orderBy(asc(spinsTable.createdAt), asc(spinsTable.id));
  const metrics = buildMetrics(all);
  const b35Modules = buildModules(metrics);
  const b35Summary = buildSummary(b35Modules);
  const percentageEngine = buildEngine(metrics, b35Modules);
  return { percentageEngine, b35Modules, b35Summary };
}
