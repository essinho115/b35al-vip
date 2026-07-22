export interface WhiteMemory {
  time: string;
  minute: number;
  hour: number;
  spinIndex: number;
  gap: number;
  before?: number;
  after?: number;
}

export interface HourMemory {
  hour: number;
  whites: number;
  averageGap: number;
  longestGap: number;
  shortestGap: number;
  hotMinutes: number[];
}

export interface BrainMemoryState {
  totalSpins: number;
  whites: WhiteMemory[];
  hourly: Record<number, HourMemory>;
}

export function createBrainMemory(): BrainMemoryState {
  return {
    totalSpins: 0,
    whites: [],
    hourly: {},
  };
}

export function registerWhite(
  memory: BrainMemoryState,
  white: WhiteMemory,
): BrainMemoryState {
  memory.whites.push(white);

  if (memory.whites.length > 3000) {
    memory.whites.shift();
  }

  const hour = white.hour;

  if (!memory.hourly[hour]) {
    memory.hourly[hour] = {
      hour,
      whites: 0,
      averageGap: 0,
      longestGap: 0,
      shortestGap: 9999,
      hotMinutes: [],
    };
  }

  const h = memory.hourly[hour];

  h.whites++;

  h.longestGap = Math.max(h.longestGap, white.gap);
  h.shortestGap = Math.min(h.shortestGap, white.gap);

  h.averageGap = (h.averageGap * (h.whites - 1) + white.gap) / h.whites;

  if (!h.hotMinutes.includes(white.minute)) {
    h.hotMinutes.push(white.minute);
    h.hotMinutes.sort((a, b) => a - b);
  }

  return memory;
}
