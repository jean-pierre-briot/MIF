import type { EntityReference, MifEntity } from "../core/model.js";

/** Optional descriptive category. A Claim remains the generic propositional object. */
export type StatementType = "descriptive-finding" | "hypothesis" | "interpretation" | "other";

export type ClaimStatus = "proposed" | "supported" | "contested" | "rejected" | "superseded" | "undetermined";

export interface Claim extends MifEntity<"mif:Claim"> {
  readonly content: string;
  readonly statementType?: StatementType;
  readonly status: ClaimStatus;
  readonly scopeRefs: readonly EntityReference[];
  readonly responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">;
  readonly createdAt?: string;
  readonly contextualNote?: string;
}

export type EvidenceRelationType = "supports" | "contradicts" | "qualifies" | "contextualises" | "neutral";

export interface EvidenceRelation extends MifEntity<"mif:EvidenceRelation"> {
  readonly evidenceRef: EntityReference;
  readonly claimRef: EntityReference<"mif:Claim">;
  readonly relationType: EvidenceRelationType;
  readonly responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">;
}

export interface ConfidenceAssessment extends MifEntity<"mif:ConfidenceAssessment"> {
  readonly targetRef: EntityReference;
  readonly value: number | string;
  readonly scale: string;
  readonly responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">;
}

/** Explicit reasoning for a Claim. Distinct from processing Provenance and EvidenceRelations. */
export interface Justification extends MifEntity<"mif:Justification"> {
  readonly targetClaimRef: EntityReference<"mif:Claim">;
  readonly evidenceRelationRefs: readonly EntityReference<"mif:EvidenceRelation">[];
  readonly premiseClaimRefs: readonly EntityReference<"mif:Claim">[];
  readonly responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">;
  readonly methodRef?: EntityReference<"mif:Method">;
  readonly reasoning: string;
  readonly limitations?: string;
  readonly createdAt: string;
}

/** A descriptive relation between Claims; "alternativeTo" does not mean exclusive. */
export type ClaimRelationType = "alternativeTo" | "compatibleWith" | "contradicts" | "supports" | "refines" | "supersedes";
export interface ClaimRelation extends MifEntity<"mif:ClaimRelation"> {
  readonly sourceClaimRef: EntityReference<"mif:Claim">;
  readonly targetClaimRef: EntityReference<"mif:Claim">;
  readonly relationType: ClaimRelationType;
  readonly responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">;
}

/** Historical Claim-status decision: does not itself evaluate the scientific evidence. */
export interface ClaimStatusRevision extends MifEntity<"mif:ClaimStatusRevision"> {
  readonly claimRef: EntityReference<"mif:Claim">;
  readonly fromStatus: ClaimStatus;
  readonly toStatus: ClaimStatus;
  readonly justificationRefs: readonly EntityReference<"mif:Justification">[];
  readonly evidenceRefs: readonly EntityReference[];
  readonly responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">;
  readonly methodRef?: EntityReference<"mif:Method">;
  readonly reason: string;
  readonly recordedAt: string;
}

export interface InterpretationModel {
  readonly claims: readonly Claim[];
  readonly evidenceRelations: readonly EvidenceRelation[];
  readonly confidenceAssessments: readonly ConfidenceAssessment[];
  // Optional until a future MIF document-version migration; old alpha.7 files remain readable.
  readonly justifications?: readonly Justification[];
  readonly claimRelations?: readonly ClaimRelation[];
  readonly claimStatusRevisions?: readonly ClaimStatusRevision[];
}
