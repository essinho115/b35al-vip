export function scoreColor(score: number) {
  if (score >= 85) return "text-blue-400";
  if (score >= 70) return "text-green-400";
  if (score >= 55) return "text-yellow-400";
  return "text-red-400";
}

export function scoreBackground(score: number) {
  if (score >= 85) return "bg-blue-500/15 border-blue-500/30";
  if (score >= 70) return "bg-green-500/15 border-green-500/30";
  if (score >= 55) return "bg-yellow-500/15 border-yellow-500/30";
  return "bg-red-500/15 border-red-500/30";
}

export function scoreBadge(score: number) {
  if (score >= 85) return "💎 PREMIUM";
  if (score >= 70) return "🟢 FORTE";
  if (score >= 55) return "🟡 MÉDIO";
  return "🔴 FRACO";
}