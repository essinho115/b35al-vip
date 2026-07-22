export function percent(value: number, digits = 1) {
  return `${value.toFixed(digits)}%`;
}

export function formatMinute(minute: number) {
  return String(minute).padStart(2, "0");
}

export function formatHour(hour: number) {
  return String(hour).padStart(2, "0");
}

export function formatTime(hour: number, minute: number) {
  return `${formatHour(hour)}:${formatMinute(minute)}`;
}

export function safeNumber(value: any, fallback = 0) {
  const parsed =
    typeof value === "number" ? value : Number(String(value).replace(",", "."));

  return Number.isFinite(parsed) ? parsed : fallback;
}
