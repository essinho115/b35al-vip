import React from "react";

import { BrainStatus } from "./BrainStatus";
import { BrainLearning } from "./BrainLearning";

export interface BrainPanelProps {
  mode?: string;
  market?: string;
  score?: number;
  confidence?: number;
  reasons?: string[];
}

export function BrainPanel(props: BrainPanelProps) {
  return (
    <div className="grid gap-4">
      <BrainStatus
        mode={props.mode}
        market={props.market}
        score={props.score}
        confidence={props.confidence}
      />

      <BrainLearning reasons={props.reasons} />
    </div>
  );
}
