import type { EntityReference } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type { IdFactory } from "../../core/id.js";
import type {
  Derivation,
  Execution,
  Method,
  MethodVersion,
  ParameterSet,
  ParameterValue,
  ProvenanceModel,
  ResponsibleAgent
} from "../../provenance/model.js";

export const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export interface ImportProvenanceBuilderOptions {
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly adapterId: string;
  readonly adapterVersion: string;
  readonly methodDescription: string;
  readonly responsibleAgentLabel?: string;
  readonly parameters: readonly ParameterValue[];
}

export interface ImportProvenanceBuilder {
  readonly agent: ResponsibleAgent;
  readonly method: Method;
  readonly methodVersion: MethodVersion;
  readonly parameterSet: ParameterSet;
  readonly executionId: string;
  execution(inputRefs: readonly EntityReference[], outputRefs: readonly EntityReference[]): Execution;
  derivation(derivedRef: EntityReference, inputRefs: readonly EntityReference[], derivationType: Derivation["derivationType"], label?: string): Derivation;
  model(execution: Execution, derivations: readonly Derivation[]): ProvenanceModel;
}

export function createImportProvenanceBuilder(options: ImportProvenanceBuilderOptions): ImportProvenanceBuilder {
  const { idFactory, now } = options;
  const agent: ResponsibleAgent = Object.freeze({
    id: idFactory.next("responsible-agent"),
    entityType: "mif:ResponsibleAgent",
    label: options.responsibleAgentLabel ?? `${options.adapterId} software adapter`,
    agentKind: "software"
  });
  const method: Method = Object.freeze({
    id: idFactory.next("method"),
    entityType: "mif:Method",
    label: `${options.adapterId} import method`,
    description: options.methodDescription
  });
  const methodVersion: MethodVersion = Object.freeze({
    id: idFactory.next("method-version"),
    entityType: "mif:MethodVersion",
    label: `${options.adapterId} ${options.adapterVersion}`,
    methodRef: reference(method),
    version: options.adapterVersion,
    description: options.methodDescription,
    implementation: options.adapterId
  });
  const parameterSet: ParameterSet = Object.freeze({
    id: idFactory.next("parameter-set"),
    entityType: "mif:ParameterSet",
    label: `${options.adapterId} import parameters`,
    values: freezeArray(options.parameters)
  });
  const executionId = idFactory.next("execution");

  return Object.freeze({
    agent,
    method,
    methodVersion,
    parameterSet,
    executionId,
    execution(inputRefs: readonly EntityReference[], outputRefs: readonly EntityReference[]): Execution {
      const timestamp = now();
      return Object.freeze({
        id: executionId,
        entityType: "mif:Execution",
        label: `${options.adapterId} import execution`,
        executionKind: "import",
        methodVersionRef: reference(methodVersion),
        parameterSetRef: reference(parameterSet),
        responsibleAgentRefs: freezeArray([reference(agent)]),
        inputRefs: freezeArray(inputRefs),
        outputRefs: freezeArray(outputRefs),
        status: "completed",
        startedAt: timestamp,
        endedAt: timestamp
      });
    },
    derivation(derivedRef: EntityReference, inputRefs: readonly EntityReference[], derivationType: Derivation["derivationType"], label?: string): Derivation {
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

export function naturalCompare(left: string, right: string): number {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}
