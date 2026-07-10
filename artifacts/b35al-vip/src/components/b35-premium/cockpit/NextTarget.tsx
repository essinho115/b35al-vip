import React from "react";

type TargetTone = "green" | "yellow" | "red" | "blue" | "neutral" | "purple";
type SignalHouseTone = "waiting" | "active" | "green" | "red" | "neutral";

export interface SignalHouseResult {
  label: string;
  value?: string;
  detail?: string;
  tone?: SignalHouseTone;
}

export interface TargetEngineSnapshot {
  label: string;
  value?: number;
  status?: string;
  detail?: string;
  tone?: TargetTone;
}

export interface NextTargetProps {
  targetTime?: string;
  score?: number;
  status?: string;
  distanceLabel?: string;
  reasons?: string[];

  verdictLabel?: string;
  verdictBadge?: string;
  verdictDetail?: string;
  verdictTone?: TargetTone;

  auditLabel?: string;
  auditWindow?: string;
  auditHouse?: number;

  pullers?: string[];

  absenceCurrent?: number;
  absenceAverage?: number;
  absenceMax?: number;
  absenceLabel?: string;

  postWhiteLabel?: string;
  postWhiteDetail?: string;

  auditResults?: string[];
  signalHouseResults?: SignalHouseResult[];
  signalActive?: boolean;

  decisionEngine?: TargetEngineSnapshot;
  adaptiveEngine?: TargetEngineSnapshot;
}

export function NextTarget({
  targetTime = "—",
  score = 0,
  status = "AGUARDANDO",
  distanceLabel = "sem alvo",
  reasons = [],

  verdictLabel,
  verdictBadge,
  verdictDetail,
  verdictTone,

  auditLabel = "Janela +2",
  auditWindow = "Casa 0 / G1 / G2 / Casa 3 = RED",
  auditHouse = -1,

  pullers = [],

  absenceCurrent,
  absenceAverage,
  absenceMax,
  absenceLabel = "Aguardando leitura de ausência",

  postWhiteLabel = "Pós-branco em observação",
  postWhiteDetail = "Se confirmar branco, manter contexto vivo por até 3 casas somente com nova confluência.",
  auditResults = [],
  signalHouseResults = [],
  signalActive = false,

  decisionEngine,
  adaptiveEngine,
}: NextTargetProps) {
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));

  const normalizedStatus = String(status ?? "").toUpperCase();

  const autoTone: TargetTone =
    normalizedStatus.includes("GREEN") ||
    normalizedStatus.includes("CONFIRM") ||
    safeScore >= 85
      ? "green"
      : normalizedStatus.includes("RED") ||
          normalizedStatus.includes("ENCERR") ||
          safeScore < 50
        ? "red"
        : safeScore >= 75
          ? "yellow"
          : "blue";

  const tone = verdictTone ?? autoTone;

  const toneClasses: Record<
    TargetTone,
    {
      border: string;
      glow: string;
      radial: string;
      text: string;
      badge: string;
      bar: string;
    }
  > = {
    green: {
      border: "border-emerald-400/35",
      glow: "shadow-[0_0_65px_rgba(16,185,129,0.18)]",
      radial:
        "bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_40%)]",
      text: "text-emerald-300",
      badge: "border-emerald-400/35 bg-emerald-500/10 text-emerald-200",
      bar: "bg-emerald-400",
    },
    yellow: {
      border: "border-yellow-400/35",
      glow: "shadow-[0_0_65px_rgba(234,179,8,0.18)]",
      radial:
        "bg-[radial-gradient(circle_at_top_right,rgba(234,179,8,0.18),transparent_40%)]",
      text: "text-yellow-300",
      badge: "border-yellow-400/35 bg-yellow-500/10 text-yellow-200",
      bar: "bg-yellow-400",
    },
    red: {
      border: "border-red-400/35",
      glow: "shadow-[0_0_65px_rgba(248,113,113,0.16)]",
      radial:
        "bg-[radial-gradient(circle_at_top_right,rgba(248,113,113,0.16),transparent_40%)]",
      text: "text-red-300",
      badge: "border-red-400/35 bg-red-500/10 text-red-200",
      bar: "bg-red-400",
    },
    blue: {
      border: "border-blue-400/30",
      glow: "shadow-[0_0_60px_rgba(59,130,246,0.14)]",
      radial:
        "bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.16),transparent_40%)]",
      text: "text-blue-300",
      badge: "border-blue-400/30 bg-blue-500/10 text-blue-200",
      bar: "bg-blue-400",
    },
    neutral: {
      border: "border-white/10",
      glow: "shadow-[0_0_45px_rgba(255,255,255,0.04)]",
      radial:
        "bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.06),transparent_40%)]",
      text: "text-zinc-300",
      badge: "border-white/10 bg-white/[0.05] text-zinc-300",
      bar: "bg-zinc-400",
    },
    purple: {
      border: "border-fuchsia-400/30",
      glow: "shadow-[0_0_65px_rgba(217,70,239,0.16)]",
      radial:
        "bg-[radial-gradient(circle_at_top_right,rgba(217,70,239,0.16),transparent_40%)]",
      text: "text-fuchsia-300",
      badge: "border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-200",
      bar: "bg-fuchsia-400",
    },
  };

  const activeTone = toneClasses[tone];

  const visibleReasons = reasons.filter(Boolean).slice(0, 6);
  const visiblePullers = pullers.filter(Boolean).slice(0, 4);

  const targetEngines = [decisionEngine, adaptiveEngine].filter(
    Boolean,
  ) as TargetEngineSnapshot[];

  const visibleAuditResults = auditResults
    .filter(Boolean)
    .map((result) => String(result).trim())
    .filter((result) => {
      const text = result.toUpperCase();

      return text.includes("GREEN") || text.includes("RED");
    })
    .slice(0, 10);

  const visibleSignalHouseResults =
    signalHouseResults.length > 0
      ? signalHouseResults.slice(0, 3)
      : [
          {
            label: "Casa 0",
            value: signalActive ? "aguardando" : "—",
            detail: signalActive ? "sinal ativo" : "esperando sinal",
            tone: "waiting" as SignalHouseTone,
          },
          {
            label: "G1",
            value: signalActive ? "aguardando" : "—",
            detail: signalActive ? "proteção 1" : "esperando sinal",
            tone: "waiting" as SignalHouseTone,
          },
          {
            label: "G2",
            value: signalActive ? "aguardando" : "—",
            detail: signalActive ? "proteção 2" : "esperando sinal",
            tone: "waiting" as SignalHouseTone,
          },
        ];

  const getSignalHouseClass = (houseTone?: SignalHouseTone) => {
    if (houseTone === "green") {
      return "border-emerald-400/35 bg-emerald-500/10 text-emerald-100";
    }

    if (houseTone === "red") {
      return "border-red-400/35 bg-red-500/10 text-red-100";
    }

    if (houseTone === "active") {
      return "border-yellow-400/35 bg-yellow-500/10 text-yellow-100";
    }

    if (houseTone === "waiting") {
      return "border-blue-400/25 bg-blue-500/10 text-blue-100";
    }

    return "border-white/10 bg-white/[0.025] text-zinc-400";
  };

  const hasAbsence =
    typeof absenceCurrent === "number" ||
    typeof absenceAverage === "number" ||
    typeof absenceMax === "number";

  const houseSteps = [
    { label: "0", detail: "Seco", active: auditHouse === 0 },
    { label: "G1", detail: "Casa 1", active: auditHouse === 1 },
    { label: "G2", detail: "Casa 2", active: auditHouse === 2 },
    { label: "RED", detail: "Casa 3", active: auditHouse >= 3 },
  ];

  const glassCard =
    "rounded-3xl border border-amber-300/10 bg-white/[0.022] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.025)] backdrop-blur-sm";

  const miniGlassCard =
    "rounded-2xl border border-amber-300/10 bg-white/[0.016] shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] backdrop-blur-sm";

  return (
    <div
      className={
        "relative overflow-hidden rounded-[2rem] border bg-transparent p-5 backdrop-blur-[2px] " +
        "border-amber-400/20 shadow-[0_0_95px_rgba(251,191,36,0.12)] " +
        activeTone.border +
        " " +
        activeTone.glow
      }
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 0%, rgba(251,191,36,0.24), transparent 30%), radial-gradient(circle at 18% 18%, rgba(217,119,6,0.12), transparent 30%), radial-gradient(circle at 82% 18%, rgba(251,191,36,0.09), transparent 28%), radial-gradient(circle at 50% 100%, rgba(120,53,15,0.18), transparent 42%)",
          }}
        />

        <div
          className="absolute inset-0 opacity-[0.055]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(251,191,36,0.24) 1px, transparent 1px), linear-gradient(90deg, rgba(251,191,36,0.18) 1px, transparent 1px)",
            backgroundSize: "42px 42px",
          }}
        />

        <div
          className="absolute left-1/2 top-[-70px] h-[260px] w-[520px] -translate-x-1/2 opacity-[0.13]"
          style={{
            background:
              "repeating-radial-gradient(circle at center, rgba(251,191,36,0.38) 0 1px, transparent 1px 28px)",
          }}
        />

        <div
          className="absolute inset-0 opacity-[0.10]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 50% 18%, rgba(251,191,36,0.90) 0 1px, transparent 2px), radial-gradient(circle at 43% 24%, rgba(251,191,36,0.65) 0 1px, transparent 2px), radial-gradient(circle at 57% 24%, rgba(251,191,36,0.65) 0 1px, transparent 2px), radial-gradient(circle at 38% 36%, rgba(245,158,11,0.55) 0 1px, transparent 2px), radial-gradient(circle at 62% 36%, rgba(245,158,11,0.55) 0 1px, transparent 2px), radial-gradient(circle at 50% 48%, rgba(251,191,36,0.50) 0 1px, transparent 2px)",
          }}
        />

        <div className="absolute left-1/2 top-[-90px] h-[300px] w-[620px] -translate-x-1/2 rounded-full bg-amber-400/12 blur-3xl" />
        <div className="absolute bottom-[-120px] left-1/2 h-[260px] w-[640px] -translate-x-1/2 rounded-full bg-amber-700/12 blur-3xl" />
        <div className="absolute right-[-120px] top-10 h-[280px] w-[280px] rounded-full bg-orange-700/10 blur-3xl" />
        <div className="absolute left-[-120px] top-24 h-[260px] w-[260px] rounded-full bg-yellow-600/08 blur-3xl" />

        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent" />
        <div className="absolute inset-x-8 top-20 h-px bg-gradient-to-r from-transparent via-yellow-500/20 to-transparent" />

        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 20%, transparent 0%, transparent 48%, rgba(0,0,0,0.32) 100%)",
          }}
        />
      </div>

      <div className={"absolute inset-0 opacity-80 " + activeTone.radial} />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />

      <div className="relative z-10 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.35em] text-amber-300/75">
              Próximo Alvo Premium
            </div>

            <div className="mt-2 flex flex-wrap items-end gap-3">
              <div className="text-6xl font-black text-white font-mono leading-none drop-shadow-[0_0_24px_rgba(251,191,36,0.18)]">
                {targetTime}
              </div>

              <div
                className={
                  "mb-1 rounded-full border px-3 py-1 text-xs font-black uppercase tracking-[0.16em] " +
                  activeTone.badge
                }
              >
                {distanceLabel}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.25em] text-amber-300/70">
              Score Final
            </div>

            <div className={"mt-1 text-4xl font-black " + activeTone.text}>
              {safeScore}%
            </div>
          </div>
        </div>

        <div className={glassCard}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300/65">
                Veredito do alvo
              </p>

              <p className={"mt-2 text-2xl font-black " + activeTone.text}>
                {verdictLabel ?? status}
              </p>

              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-zinc-400">
                {verdictDetail ??
                  "Leitura central do alvo com base em score, auditoria, puxadores, ausência e confluências."}
              </p>
            </div>

            <div
              className={
                "rounded-2xl border px-3 py-2 text-right text-xs font-black uppercase tracking-[0.16em] " +
                activeTone.badge
              }
            >
              {verdictBadge ?? status}
            </div>
          </div>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className={"h-full rounded-full " + activeTone.bar}
              style={{ width: `${safeScore}%` }}
            />
          </div>
        </div>

        {targetEngines.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {targetEngines.map((engine) => {
              const engineTone = engine.tone
                ? toneClasses[engine.tone]
                : activeTone;

              const engineValue =
                typeof engine.value === "number"
                  ? Math.max(0, Math.min(100, Math.round(engine.value)))
                  : null;

              return (
                <div key={engine.label} className={glassCard}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/65">
                        {engine.label}
                      </p>

                      <p
                        className={"mt-2 text-sm font-black " + engineTone.text}
                      >
                        {engine.status ?? "Monitorando"}
                      </p>

                      {engine.detail ? (
                        <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                          {engine.detail}
                        </p>
                      ) : null}
                    </div>

                    {engineValue !== null ? (
                      <div className="text-right">
                        <p className="text-[9px] uppercase tracking-[0.18em] text-amber-300/60">
                          Força
                        </p>

                        <p
                          className={
                            "mt-1 text-2xl font-black " + engineTone.text
                          }
                        >
                          {engineValue}%
                        </p>
                      </div>
                    ) : null}
                  </div>

                  {engineValue !== null ? (
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={"h-full rounded-full " + engineTone.bar}
                        style={{ width: `${engineValue}%` }}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-3">
          <div className={glassCard}>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/65">
              Auditoria +2
            </p>

            <p className="mt-2 text-sm font-black text-white">{auditLabel}</p>

            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
              {auditWindow}
            </p>

            <div className="mt-3 grid grid-cols-4 gap-2">
              {houseSteps.map((step) => (
                <div
                  key={step.label}
                  className={
                    "rounded-2xl border px-2 py-2 text-center " +
                    (step.active
                      ? activeTone.badge
                      : "border-amber-300/10 bg-white/[0.014] text-zinc-500 backdrop-blur-sm")
                  }
                >
                  <div className="text-xs font-black">{step.label}</div>
                  <div className="mt-0.5 text-[9px]">{step.detail}</div>
                </div>
              ))}
            </div>

            <div className={"mt-3 p-2.5 " + miniGlassCard}>
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-300/60">
                10 últimos
              </p>

              {visibleAuditResults.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {visibleAuditResults.map((result, index) => {
                    const text = String(result).toUpperCase();
                    const isGreen = text.includes("GREEN");
                    const isRed = text.includes("RED");

                    return (
                      <span
                        key={`${result}-${index}`}
                        className={
                          "rounded-full border px-2 py-0.5 text-[9px] font-black " +
                          (isGreen
                            ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                            : isRed
                              ? "border-red-400/30 bg-red-500/10 text-red-200"
                              : "border-white/10 bg-white/[0.04] text-zinc-300")
                        }
                      >
                        {result}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
                  Aguardando.
                </p>
              )}
            </div>
          </div>

          <div className={glassCard}>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/65">
              Rastreamento ao vivo
            </p>

            <p className={"mt-2 text-sm font-black " + activeTone.text}>
              Casa 0 / G1 / G2
            </p>

            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
              Mostra as pedras reais do sinal. Quando o sinal acaba, limpa e
              volta a aguardar o próximo alvo.
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {visibleSignalHouseResults.map((house, index) => (
                <div
                  key={`${house.label}-${index}`}
                  className={
                    "rounded-2xl border p-2 text-center " +
                    getSignalHouseClass(house.tone)
                  }
                >
                  <div className="text-[9px] font-black uppercase tracking-[0.12em] opacity-70">
                    {house.label}
                  </div>

                  <div className="mt-1 text-sm font-black">
                    {house.value ?? "—"}
                  </div>

                  <div className="mt-0.5 text-[9px] opacity-70">
                    {house.detail ?? "aguardando"}
                  </div>
                </div>
              ))}
            </div>

            <div className={"mt-3 p-3 " + miniGlassCard}>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300/60">
                Pressão de ausência
              </p>

              <p className="mt-1 text-xs font-bold text-zinc-300">
                {absenceLabel}
              </p>

              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                Atual: {hasAbsence ? (absenceCurrent ?? "—") : "—"} • Média:{" "}
                {hasAbsence ? (absenceAverage ?? "—") : "—"} • Máx:{" "}
                {hasAbsence ? (absenceMax ?? "—") : "—"}
              </p>
            </div>
          </div>

          <div className={glassCard}>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/65">
              Puxadores 3h
            </p>

            {visiblePullers.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {visiblePullers.map((puller, index) => (
                  <span
                    key={`${puller}-${index}`}
                    className="rounded-full border border-blue-400/20 bg-blue-500/10 px-2.5 py-1 text-[11px] font-bold text-blue-100"
                  >
                    {puller}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                Sem puxador relevante das últimas 3h no alvo atual.
              </p>
            )}

            <div className="mt-4 rounded-2xl border border-fuchsia-400/20 bg-fuchsia-500/10 p-3 backdrop-blur-sm">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-fuchsia-300">
                Pós-branco vivo
              </p>

              <p className="mt-1 text-xs font-bold text-white">
                {postWhiteLabel}
              </p>

              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                {postWhiteDetail}
              </p>
            </div>
          </div>
        </div>

        {visibleReasons.length > 0 ? (
          <div className="grid gap-2 md:grid-cols-2">
            {visibleReasons.map((reason, index) => (
              <div
                key={`${reason}-${index}`}
                className="rounded-2xl border border-amber-300/10 bg-white/[0.018] px-3 py-2 text-xs leading-relaxed text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.02)] backdrop-blur-sm"
              >
                ✔ {reason}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
