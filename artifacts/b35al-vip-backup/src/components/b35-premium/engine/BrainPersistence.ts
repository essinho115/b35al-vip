import {
  DEFAULT_BRAIN_WEIGHTS,
  normalizeWeights,
  type BrainWeights,
} from "./BrainWeights";

const STORAGE_KEY = "b35al-vip:brain-weights:v1";

export function loadBrainWeights(): BrainWeights {
  if (typeof window === "undefined") {
    return DEFAULT_BRAIN_WEIGHTS;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return DEFAULT_BRAIN_WEIGHTS;
    }

    const parsed = JSON.parse(raw);

    return normalizeWeights(parsed);
  } catch {
    return DEFAULT_BRAIN_WEIGHTS;
  }
}

export function saveBrainWeights(weights: BrainWeights): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(weights));
  } catch {
    // Não quebra o painel se o navegador bloquear localStorage.
  }
}

export function resetBrainWeights(): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Silencioso por segurança.
  }
}
