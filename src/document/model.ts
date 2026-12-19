import type { ExtensionUse, MifEntity, MifVersion } from "../core/model.js";
import type { AnalysisModel } from "../analysis/model.js";
import type { InteractionModel } from "../interaction/model.js";
import type { InterpretationModel } from "../interpretation/model.js";
import type { InvestigationModel } from "../investigation/model.js";
import type { ObservationModel } from "../observation/model.js";
import type { ProvenanceModel } from "../provenance/model.js";

export interface MifDocument extends MifEntity<"mif:Document"> {
  readonly mifVersion: MifVersion;
  readonly prototypeVersion: string;
  readonly createdAt: string;
  readonly extensions: readonly ExtensionUse[];
  readonly observation: ObservationModel;
  readonly interaction: InteractionModel;
  readonly analysis: AnalysisModel;
  readonly investigation: InvestigationModel;
  readonly interpretation: InterpretationModel;
  readonly provenance: ProvenanceModel;
}
