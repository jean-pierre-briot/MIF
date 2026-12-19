import type { EntityReference, MifEntity, ResultAvailability } from "../core/model.js";

export interface ResearchQuestion extends MifEntity<"mif:ResearchQuestion"> {
  readonly question: string;
  readonly scopeRefs: readonly EntityReference[];
  readonly responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">;
}

export interface AnalysisIntent extends MifEntity<"mif:AnalysisIntent"> {
  readonly description: string;
  readonly researchQuestionRefs: readonly EntityReference<"mif:ResearchQuestion">[];
  readonly objectiveDescriptions: readonly string[];
  readonly targetConstructRefs: readonly EntityReference<"mif:TargetConstruct">[];
}

export interface TargetConstruct extends MifEntity<"mif:TargetConstruct"> {
  readonly definition: string;
  readonly domain: string;
}

export type IndicatorRole =
  | "primary"
  | "complementary"
  | "control"
  | "context"
  | "confounding"
  | "exclusion"
  | "validation";

export interface IndicatorSpecification extends MifEntity<"mif:IndicatorSpecification"> {
  readonly constructRef: EntityReference<"mif:TargetConstruct">;
  readonly analysisDefinitionRefs: readonly EntityReference<"mif:AnalysisDefinition">[];
  readonly role: IndicatorRole;
  readonly expectedMeaning: string;
  readonly limitations: readonly string[];
}

export interface Operationalisation extends MifEntity<"mif:Operationalisation"> {
  readonly constructRef: EntityReference<"mif:TargetConstruct">;
  readonly indicatorSpecificationRefs: readonly EntityReference<"mif:IndicatorSpecification">[];
  readonly rationale: string;
  readonly assumptions: readonly string[];
  readonly limitations: readonly string[];
}

export interface AnalysisPlan extends MifEntity<"mif:AnalysisPlan"> {
  readonly analysisIntentRefs: readonly EntityReference<"mif:AnalysisIntent">[];
  readonly analysisDefinitionRefs: readonly EntityReference<"mif:AnalysisDefinition">[];
  readonly operationalisationRefs: readonly EntityReference<"mif:Operationalisation">[];
  readonly unitOfAnalysis: string;
  readonly temporalOrganisation: string;
  readonly pairingPolicy?: string;
  readonly alignmentPolicy?: string;
}

export interface IndicatorTrajectoryPoint {
  readonly coordinate: number;
  readonly value: number | null;
  readonly sourceResultRef: EntityReference;
  readonly sourceInteractionRef?: EntityReference;
}

export interface IndicatorTrajectory extends MifEntity<"mif:IndicatorTrajectory"> {
  readonly indicatorSpecificationRef: EntityReference<"mif:IndicatorSpecification">;
  readonly analysisPlanRef: EntityReference<"mif:AnalysisPlan">;
  readonly domain: string;
  readonly points: readonly IndicatorTrajectoryPoint[];
  readonly availability: ResultAvailability;
  readonly unit?: string;
}

export interface InvestigationModel {
  readonly researchQuestions: readonly ResearchQuestion[];
  readonly analysisIntents: readonly AnalysisIntent[];
  readonly targetConstructs: readonly TargetConstruct[];
  readonly indicatorSpecifications: readonly IndicatorSpecification[];
  readonly operationalisations: readonly Operationalisation[];
  readonly analysisPlans: readonly AnalysisPlan[];
  readonly indicatorTrajectories: readonly IndicatorTrajectory[];
}
