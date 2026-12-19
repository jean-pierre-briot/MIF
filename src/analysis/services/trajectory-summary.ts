import type { IdFactory } from "../../core/id.js";
import type { EntityReference } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type { IndicatorTrajectory } from "../../investigation/model.js";
import type {
  AnalysisDefinition,
  AnalysisExecution,
  TrajectoryDifference,
  TrajectorySummaryResult
} from "../model.js";
import type { Derivation } from "../../provenance/model.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export interface TrajectorySummaryCatalog {
  readonly definition: AnalysisDefinition;
}

export interface TrajectorySummaryExecutionContext {
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly parameterSetRef: EntityReference<"mif:ParameterSet">;
  readonly responsibleAgentRefs: readonly EntityReference<"mif:ResponsibleAgent">[];
}

export interface TrajectorySummaryExecutionOutput {
  readonly execution: AnalysisExecution;
  readonly result: TrajectorySummaryResult;
  readonly derivation: Derivation;
}

export function createTrajectorySummaryDefinition(
  idFactory: IdFactory,
  methodVersionRef: EntityReference<"mif:MethodVersion">
): AnalysisDefinition {
  return Object.freeze({
    id: idFactory.next("analysis-definition"),
    entityType: "mif:AnalysisDefinition",
    label: "Trajectory descriptive summary",
    version: "1.0",
    definitionKind: "summary",
    semanticIdentifier: "mif-analysis:trajectoryDescriptiveSummary",
    semanticDescription: "Computes descriptive, non-evaluative summaries of an IndicatorTrajectory, including levels, slope, variability, and first differences.",
    inputSpecifications: freezeArray([{
      role: "trajectory",
      acceptedEntityTypes: freezeArray(["mif:IndicatorTrajectory"]),
      minimumCount: 1,
      maximumCount: 1
    }]),
    resultStructure: "trajectorySummary",
    methodVersionRef
  });
}

function finiteValues(trajectory: IndicatorTrajectory): readonly { readonly coordinate: number; readonly value: number }[] {
  return freezeArray(trajectory.points.flatMap(point =>
    typeof point.value === "number" && Number.isFinite(point.value)
      ? [{ coordinate: point.coordinate, value: point.value }]
      : []
  ));
}

function slope(points: readonly { readonly coordinate: number; readonly value: number }[]): number | null {
  if (points.length < 2) return null;
  const meanX = points.reduce((sum, point) => sum + point.coordinate, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.value, 0) / points.length;
  const numerator = points.reduce(
    (sum, point) => sum + (point.coordinate - meanX) * (point.value - meanY),
    0
  );
  const denominator = points.reduce(
    (sum, point) => sum + (point.coordinate - meanX) ** 2,
    0
  );
  return denominator === 0 ? null : numerator / denominator;
}

function differences(points: readonly { readonly coordinate: number; readonly value: number }[]): readonly TrajectoryDifference[] {
  const values: TrajectoryDifference[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (!previous || !current) continue;
    values.push(Object.freeze({
      fromCoordinate: previous.coordinate,
      toCoordinate: current.coordinate,
      value: current.value - previous.value
    }));
  }
  return freezeArray(values);
}

export function executeTrajectorySummary(
  trajectory: IndicatorTrajectory,
  definition: AnalysisDefinition,
  context: TrajectorySummaryExecutionContext
): TrajectorySummaryExecutionOutput {
  const points = finiteValues(trajectory);
  const values = points.map(point => point.value);
  const firstDifferences = differences(points);
  const initialValue = values[0] ?? null;
  const finalValue = values[values.length - 1] ?? null;
  const mean = values.length > 0
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;
  const minimum = values.length > 0 ? Math.min(...values) : null;
  const maximum = values.length > 0 ? Math.max(...values) : null;
  const standardDeviation = mean === null
    ? null
    : Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
  const resultId = context.idFactory.next("trajectory-summary-result");
  const executionId = context.idFactory.next("analysis-execution");
  const availability = points.length === 0
    ? "unavailable"
    : points.length === trajectory.points.length
      ? "available"
      : "partiallyAvailable";
  const result: TrajectorySummaryResult = Object.freeze({
    id: resultId,
    entityType: "mif:TrajectorySummaryResult",
    label: `${trajectory.label ?? trajectory.id} — descriptive summary`,
    analysisExecutionRef: Object.freeze({ id: executionId, entityType: "mif:AnalysisExecution" }),
    availability,
    ...(trajectory.unit ? { unit: trajectory.unit } : {}),
    trajectoryRef: reference(trajectory),
    pointCount: trajectory.points.length,
    availablePointCount: points.length,
    initialValue,
    finalValue,
    netChange: initialValue === null || finalValue === null ? null : finalValue - initialValue,
    mean,
    minimum,
    maximum,
    range: minimum === null || maximum === null ? null : maximum - minimum,
    standardDeviation,
    globalSlope: slope(points),
    meanAbsoluteFirstDifference: firstDifferences.length === 0
      ? null
      : firstDifferences.reduce((sum, item) => sum + Math.abs(item.value), 0) / firstDifferences.length,
    firstDifferences
  });
  const startedAt = context.now();
  const execution: AnalysisExecution = Object.freeze({
    id: executionId,
    entityType: "mif:AnalysisExecution",
    label: `Execution of ${definition.label ?? definition.id}`,
    analysisDefinitionRef: reference(definition),
    inputBindings: freezeArray([{ role: "trajectory", objectRef: reference(trajectory) }]),
    parameterSetRef: context.parameterSetRef,
    methodVersionRef: definition.methodVersionRef,
    responsibleAgentRefs: freezeArray(context.responsibleAgentRefs),
    status: points.length >= 2 && points.length === trajectory.points.length
      ? "completed"
      : "completedWithWarnings",
    producedResultRefs: freezeArray([reference(result)]),
    startedAt,
    endedAt: context.now()
  });
  const derivation: Derivation = Object.freeze({
    id: context.idFactory.next("derivation"),
    entityType: "mif:Derivation",
    label: `${result.label ?? result.id} derivation`,
    derivedRef: reference(result),
    inputRefs: freezeArray([reference(trajectory)]),
    executionRef: reference(execution),
    derivationType: "summarisedFrom"
  });
  return Object.freeze({ execution, result, derivation });
}
