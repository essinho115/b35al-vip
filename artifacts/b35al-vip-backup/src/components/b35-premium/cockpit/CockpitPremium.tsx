import React from "react";
import { ConfidenceGauge } from "./ConfidenceGauge";
import { ConsensusBar, type ConsensusSegment } from "./ConsensusBar";
import {
  NextTarget,
  type SignalHouseResult,
  type TargetEngineSnapshot,
} from "./NextTarget";
import { LiveAlert } from "./LiveAlert";

export interface CockpitPremiumProps {
  targetTime?: string;
  targetScore?: number;
  targetStatus?: string;
  distanceLabel?: string;
  reasons?: string[];

  targetVerdictLabel?: string;
  targetVerdictBadge?: string;
  targetVerdictDetail?: string;
  targetVerdictTone?:
    | "green"
    | "yellow"
    | "red"
    | "blue"
    | "neutral"
    | "purple";

  targetAuditLabel?: string;
  targetAuditWindow?: string;
  targetAuditHouse?: number;
  targetPullers?: string[];

  targetAbsenceCurrent?: number;
  targetAbsenceAverage?: number;
  targetAbsenceMax?: number;
  targetAbsenceLabel?: string;

  targetPostWhiteLabel?: string;
  targetPostWhiteDetail?: string;

  targetAuditResults?: string[];
  targetSignalHouseResults?: SignalHouseResult[];
  targetSignalActive?: boolean;

  targetDecisionEngine?: TargetEngineSnapshot;
  targetAdaptiveEngine?: TargetEngineSnapshot;

  confidence?: number;
  brainScore?: number;
  panelScore?: number;
  confidencePullers?: string[];
  consensus?: ConsensusSegment[];

  postWhiteCard?: React.ReactNode;

  alertBadge?: string;
  alertTitle?: string;
  alertDetail?: string;
  alertTarget?: string;
  alertAction?: string;
  alertProgress?: number;
}

export function CockpitPremium({
  targetTime = "—",
  targetScore = 0,
  targetStatus = "AGUARDANDO",
  distanceLabel = "sem alvo",
  reasons = [],

  targetVerdictLabel,
  targetVerdictBadge,
  targetVerdictDetail,
  targetVerdictTone,

  targetAuditLabel,
  targetAuditWindow,
  targetAuditHouse,
  targetPullers = [],

  targetAbsenceCurrent,
  targetAbsenceAverage,
  targetAbsenceMax,
  targetAbsenceLabel,

  targetPostWhiteLabel,
  targetPostWhiteDetail,

  targetAuditResults = [],
  targetSignalHouseResults = [],
  targetSignalActive = false,

  targetDecisionEngine,
  targetAdaptiveEngine,

  confidence = 0,
  brainScore = 0,
  panelScore = 0,
  confidencePullers = [],
  consensus = [],

  postWhiteCard,

  alertBadge = "AGUARDANDO",
  alertTitle = "Sem alerta ativo",
  alertDetail = "O painel está monitorando o mercado.",
  alertTarget = "—",
  alertAction = "Monitorando",
  alertProgress = 0,
}: CockpitPremiumProps) {
  const defaultConsensus =
    consensus.length > 0
      ? consensus
      : [
          { label: "Painel", value: panelScore },
          { label: "Cérebro", value: brainScore },
          { label: "Confiança", value: confidence },
        ];

  return (
    <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-6">
        <NextTarget
          targetTime={targetTime}
          score={targetScore}
          status={targetStatus}
          distanceLabel={distanceLabel}
          reasons={reasons}
          verdictLabel={targetVerdictLabel}
          verdictBadge={targetVerdictBadge}
          verdictDetail={targetVerdictDetail}
          verdictTone={targetVerdictTone}
          auditLabel={targetAuditLabel}
          auditWindow={targetAuditWindow}
          auditHouse={targetAuditHouse}
          absenceCurrent={targetAbsenceCurrent}
          absenceAverage={targetAbsenceAverage}
          absenceMax={targetAbsenceMax}
          absenceLabel={targetAbsenceLabel}
          postWhiteLabel={targetPostWhiteLabel}
          postWhiteDetail={targetPostWhiteDetail}
          auditResults={targetAuditResults}
          signalHouseResults={targetSignalHouseResults}
          signalActive={targetSignalActive}
          decisionEngine={targetDecisionEngine}
          adaptiveEngine={targetAdaptiveEngine}
        />
      </div>

      <div className="grid gap-4 xl:col-span-3">
        {postWhiteCard}

        <ConfidenceGauge
          value={confidence}
          label="Confiança"
          pullers={confidencePullers}
        />

        <ConfidenceGauge value={brainScore} label="Cérebro" />
      </div>

      <div className="xl:col-span-3">
        <LiveAlert
          badge={alertBadge}
          title={alertTitle}
          detail={alertDetail}
          target={alertTarget}
          action={alertAction}
          progress={alertProgress}
        />
      </div>

      <div className="xl:col-span-12">
        <ConsensusBar segments={defaultConsensus} />
      </div>
    </section>
  );
}