import type { EntityReference } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type { IdFactory } from "../../core/id.js";
import type {
  AnalysisDefinition,
  AnalysisExecution,
  AnalysisInputBinding,
  DistributionResult
} from "../model.js";
import type { Derivation } from "../../provenance/model.js";
import type { DistributionMetricComputation } from "./music-descriptors.js";

export interface DistributionMetricExecutionRequest {
  readonly definition: AnalysisDefinition;
  readonly inputBindings: readonly AnalysisInputBinding[];
  readonly parameterSetRef: EntityReference<"mif:ParameterSet">;
  readonly responsibleAgentRefs: readonly EntityReference<"mif:ResponsibleAgent">[];
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly compute: () => DistributionMetricComputation;
  readonly resultLabel: string;
}

export interface DistributionMetricExecutionOutput {
  readonly execution: AnalysisExecution;
  readonly result: DistributionResult;
  readonly derivation: Derivation;
}

export function executeDistributionMetric(
  request: DistributionMetricExecutionRequest
): DistributionMetricExecutionOutput {
  const startedAt = request.now();
  const computation = request.compute();
  const resultId = request.idFactory.next("distribution-result");
  const executionId = request.idFactory.next("analysis-execution");
  const result: DistributionResult = Object.freeze({
    id: resultId,
    entityType: "mif:DistributionResult",
    label: request.resultLabel,
    analysisExecutionRef: Object.freeze({ id: executionId, entityType: "mif:AnalysisExecution" }),
    availability: computation.availability,
    entries: Object.freeze([...computation.entries]),
    normalisation: computation.normalisation,
    sampleSize: computation.sampleSize
  });
  const execution: AnalysisExecution = Object.freeze({
    id: executionId,
    entityType: "mif:AnalysisExecution",
    label: `Execution of ${request.definition.label ?? request.definition.id}`,
    analysisDefinitionRef: reference(request.definition),
    inputBindings: Object.freeze([...request.inputBindings]),
    parameterSetRef: request.parameterSetRef,
    methodVersionRef: request.definition.methodVersionRef,
    responsibleAgentRefs: Object.freeze([...request.responsibleAgentRefs]),
    status: "completed",
    producedResultRefs: Object.freeze([reference(result)]),
    startedAt,
    endedAt: request.now()
  });
  const derivation: Derivation = Object.freeze({
    id: request.idFactory.next("derivation"),
    entityType: "mif:Derivation",
    label: `${request.resultLabel} derivation`,
    derivedRef: reference(result),
    inputRefs: Object.freeze(request.inputBindings.map(binding => binding.objectRef)),
    executionRef: reference(execution),
    derivationType: "computedFrom"
  });
  return Object.freeze({ execution, result, derivation });
}
