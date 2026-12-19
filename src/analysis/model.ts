import type { EntityReference, MifEntity, ResultAvailability, VersionedEntity } from "../core/model.js";
import type { ExecutionStatus } from "../provenance/model.js";

export interface AnalysisInputSpecification {
  readonly role: string;
  readonly acceptedEntityTypes: readonly string[];
  readonly minimumCount: number;
  readonly maximumCount: number;
}

export type AnalysisDefinitionKind = "metric" | "comparison" | "trajectory" | "summary";
export type AnalysisResultStructure = "scalar" | "distribution" | "temporalScalarSeries" | "trajectorySummary" | "composite";

export interface AnalysisDefinition extends VersionedEntity<"mif:AnalysisDefinition"> {
  readonly definitionKind: AnalysisDefinitionKind;
  readonly semanticIdentifier?: string;
  readonly semanticDescription: string;
  readonly inputSpecifications: readonly AnalysisInputSpecification[];
  readonly resultStructure: AnalysisResultStructure;
  readonly methodVersionRef: EntityReference<"mif:MethodVersion">;
}

export interface AnalysisInputBinding {
  readonly role: string;
  readonly objectRef: EntityReference;
  readonly order?: number;
}

export interface AnalysisExecution extends MifEntity<"mif:AnalysisExecution"> {
  readonly analysisDefinitionRef: EntityReference<"mif:AnalysisDefinition">;
  readonly inputBindings: readonly AnalysisInputBinding[];
  readonly parameterSetRef: EntityReference<"mif:ParameterSet">;
  readonly methodVersionRef: EntityReference<"mif:MethodVersion">;
  readonly responsibleAgentRefs: readonly EntityReference<"mif:ResponsibleAgent">[];
  readonly status: ExecutionStatus;
  readonly producedResultRefs: readonly EntityReference[];
  readonly startedAt: string;
  readonly endedAt?: string;
}

interface AnalysisResultBase<TType extends string> extends MifEntity<TType> {
  readonly analysisExecutionRef: EntityReference<"mif:AnalysisExecution">;
  readonly availability: ResultAvailability;
  readonly unit?: string;
}

export interface ScalarResult extends AnalysisResultBase<"mif:ScalarResult"> {
  readonly value: number | string | boolean | null;
}

export interface DistributionEntry {
  readonly category: string;
  readonly value: number;
}

export interface DistributionResult extends AnalysisResultBase<"mif:DistributionResult"> {
  readonly entries: readonly DistributionEntry[];
  readonly normalisation: "counts" | "relativeFrequency" | "probability" | "density";
  readonly sampleSize: number;
}

export interface TemporalScalarPoint {
  readonly coordinate: number;
  readonly value: number | null;
  readonly sourceRef?: EntityReference;
}

export interface TemporalScalarSeriesResult extends AnalysisResultBase<"mif:TemporalScalarSeriesResult"> {
  readonly domain: string;
  readonly points: readonly TemporalScalarPoint[];
}

export interface TrajectoryDifference {
  readonly fromCoordinate: number;
  readonly toCoordinate: number;
  readonly value: number;
}

export interface TrajectorySummaryResult extends AnalysisResultBase<"mif:TrajectorySummaryResult"> {
  readonly trajectoryRef: EntityReference<"mif:IndicatorTrajectory">;
  readonly pointCount: number;
  readonly availablePointCount: number;
  readonly initialValue: number | null;
  readonly finalValue: number | null;
  readonly netChange: number | null;
  readonly mean: number | null;
  readonly minimum: number | null;
  readonly maximum: number | null;
  readonly range: number | null;
  readonly standardDeviation: number | null;
  readonly globalSlope: number | null;
  readonly meanAbsoluteFirstDifference: number | null;
  readonly firstDifferences: readonly TrajectoryDifference[];
}

export interface CompositeResult extends AnalysisResultBase<"mif:CompositeResult"> {
  readonly componentRefs: readonly EntityReference[];
}

export type CoreAnalysisResult =
  | ScalarResult
  | DistributionResult
  | TemporalScalarSeriesResult
  | TrajectorySummaryResult
  | CompositeResult;

export interface AnalysisModel {
  readonly definitions: readonly AnalysisDefinition[];
  readonly executions: readonly AnalysisExecution[];
  readonly results: readonly CoreAnalysisResult[];
}
