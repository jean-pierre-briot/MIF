import type { EntityReference } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type { IdFactory } from "../../core/id.js";
import type { AnalysisDefinition, AnalysisExecution, AnalysisInputBinding, ScalarResult } from "../model.js";
import type { Derivation } from "../../provenance/model.js";

export interface ScalarMetricComputation {
  readonly value: number | null;
  readonly unit?: string;
  readonly availability: ScalarResult["availability"];
}

export interface ScalarMetricExecutionRequest {
  readonly definition: AnalysisDefinition;
  readonly inputBindings: readonly AnalysisInputBinding[];
  readonly parameterSetRef: EntityReference<"mif:ParameterSet">;
  readonly responsibleAgentRefs: readonly EntityReference<"mif:ResponsibleAgent">[];
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly compute: () => ScalarMetricComputation;
  readonly resultLabel: string;
}

export interface ScalarMetricExecutionOutput {
  readonly execution: AnalysisExecution;
  readonly result: ScalarResult;
  readonly derivation: Derivation;
}

export function executeScalarMetric(request: ScalarMetricExecutionRequest): ScalarMetricExecutionOutput {
  const startedAt = request.now();
  const computation = request.compute();
  const resultId = request.idFactory.next("scalar-result");
  const executionId = request.idFactory.next("analysis-execution");

  const result: ScalarResult = Object.freeze({
    id: resultId,
    entityType: "mif:ScalarResult",
    label: request.resultLabel,
    analysisExecutionRef: Object.freeze({ id: executionId, entityType: "mif:AnalysisExecution" }),
    availability: computation.availability,
    ...(computation.unit ? { unit: computation.unit } : {}),
    value: computation.value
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
