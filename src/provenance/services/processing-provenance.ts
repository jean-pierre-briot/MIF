import type { IdFactory } from "../../core/id.js";
import type { EntityReference } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type {
  Derivation,
  Execution,
  ExecutionKind,
  Method,
  MethodVersion,
  ParameterSet,
  ParameterValue,
  ProvenanceModel,
  ResponsibleAgent
} from "../model.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export interface ProcessingProvenanceBuilderOptions {
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly executionKind: ExecutionKind;
  readonly methodId: string;
  readonly methodVersion: string;
  readonly methodLabel: string;
  readonly methodDescription: string;
  readonly implementation?: string;
  readonly responsibleAgentLabel?: string;
  readonly parameters: readonly ParameterValue[];
}

export interface ProcessingProvenanceBuilder {
  readonly agent: ResponsibleAgent;
  readonly method: Method;
  readonly methodVersion: MethodVersion;
  readonly parameterSet: ParameterSet;
  readonly executionId: string;
  execution(inputRefs: readonly EntityReference[], outputRefs: readonly EntityReference[], warnings?: boolean): Execution;
  derivation(
    derivedRef: EntityReference,
    inputRefs: readonly EntityReference[],
    derivationType: Derivation["derivationType"],
    label?: string
  ): Derivation;
  model(execution: Execution, derivations: readonly Derivation[]): ProvenanceModel;
}

export function createProcessingProvenanceBuilder(
  options: ProcessingProvenanceBuilderOptions
): ProcessingProvenanceBuilder {
  const { idFactory, now } = options;
  const agent: ResponsibleAgent = Object.freeze({
    id: idFactory.next("responsible-agent"),
    entityType: "mif:ResponsibleAgent",
    label: options.responsibleAgentLabel ?? `${options.methodId} software service`,
    agentKind: "software"
  });
  const method: Method = Object.freeze({
    id: idFactory.next("method"),
    entityType: "mif:Method",
    label: options.methodLabel,
    description: options.methodDescription
  });
  const methodVersion: MethodVersion = Object.freeze({
    id: idFactory.next("method-version"),
    entityType: "mif:MethodVersion",
    label: `${options.methodLabel} ${options.methodVersion}`,
    methodRef: reference(method),
    version: options.methodVersion,
    description: options.methodDescription,
    implementation: options.implementation ?? options.methodId
  });
  const parameterSet: ParameterSet = Object.freeze({
    id: idFactory.next("parameter-set"),
    entityType: "mif:ParameterSet",
    label: `${options.methodLabel} parameters`,
    values: freezeArray(options.parameters)
  });
  const executionId = idFactory.next("execution");

  return Object.freeze({
    agent,
    method,
    methodVersion,
    parameterSet,
    executionId,
    execution(
      inputRefs: readonly EntityReference[],
      outputRefs: readonly EntityReference[],
      warnings = false
    ): Execution {
      const timestamp = now();
      return Object.freeze({
        id: executionId,
        entityType: "mif:Execution",
        label: `${options.methodLabel} execution`,
        executionKind: options.executionKind,
        methodVersionRef: reference(methodVersion),
        parameterSetRef: reference(parameterSet),
        responsibleAgentRefs: freezeArray([reference(agent)]),
        inputRefs: freezeArray(inputRefs),
        outputRefs: freezeArray(outputRefs),
        status: warnings ? "completedWithWarnings" : "completed",
        startedAt: timestamp,
        endedAt: timestamp
      });
    },
    derivation(
      derivedRef: EntityReference,
      inputRefs: readonly EntityReference[],
      derivationType: Derivation["derivationType"],
      label?: string
    ): Derivation {
      return Object.freeze({
        id: idFactory.next("derivation"),
        entityType: "mif:Derivation",
        ...(label === undefined ? {} : { label }),
        derivedRef,
        inputRefs: freezeArray(inputRefs),
        executionRef: Object.freeze({ id: executionId, entityType: "mif:Execution" }),
        derivationType
      });
    },
    model(execution: Execution, derivations: readonly Derivation[]): ProvenanceModel {
      return Object.freeze({
        responsibleAgents: freezeArray([agent]),
        methods: freezeArray([method]),
        methodVersions: freezeArray([methodVersion]),
        parameterSets: freezeArray([parameterSet]),
        executions: freezeArray([execution]),
        derivations: freezeArray(derivations)
      });
    }
  });
}

export function mergeProvenanceModels(...models: readonly ProvenanceModel[]): ProvenanceModel {
  return Object.freeze({
    responsibleAgents: freezeArray(models.flatMap(model => model.responsibleAgents)),
    methods: freezeArray(models.flatMap(model => model.methods)),
    methodVersions: freezeArray(models.flatMap(model => model.methodVersions)),
    parameterSets: freezeArray(models.flatMap(model => model.parameterSets)),
    executions: freezeArray(models.flatMap(model => model.executions)),
    derivations: freezeArray(models.flatMap(model => model.derivations))
  });
}
