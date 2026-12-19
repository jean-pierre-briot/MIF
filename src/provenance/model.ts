import type { EntityReference, MifEntity, VersionedEntity } from "../core/model.js";

export type ResponsibleAgentKind = "human" | "software" | "organisation" | "hybrid";

export interface ResponsibleAgent extends MifEntity<"mif:ResponsibleAgent"> {
  readonly agentKind: ResponsibleAgentKind;
  readonly pseudonym?: string;
}

export interface Method extends MifEntity<"mif:Method"> {
  readonly description: string;
}

export interface MethodVersion extends VersionedEntity<"mif:MethodVersion"> {
  readonly methodRef: EntityReference<"mif:Method">;
  readonly description: string;
  readonly implementation?: string;
}

export interface ParameterValue {
  readonly name: string;
  readonly value: string | number | boolean | null;
  readonly origin: "explicit" | "methodDefault" | "implementationDefault" | "experimentConfiguration" | "derived";
  readonly unit?: string;
}

export interface ParameterSet extends MifEntity<"mif:ParameterSet"> {
  readonly values: readonly ParameterValue[];
}

export type ExecutionStatus = "planned" | "running" | "completed" | "completedWithWarnings" | "failed" | "cancelled";
export type ExecutionKind = "import" | "segmentation" | "reconstruction" | "analysis" | "interpretation" | "validation" | "export";

export interface Execution extends MifEntity<"mif:Execution"> {
  readonly executionKind: ExecutionKind;
  readonly methodVersionRef: EntityReference<"mif:MethodVersion">;
  readonly parameterSetRef: EntityReference<"mif:ParameterSet">;
  readonly responsibleAgentRefs: readonly EntityReference<"mif:ResponsibleAgent">[];
  readonly inputRefs: readonly EntityReference[];
  readonly outputRefs: readonly EntityReference[];
  readonly status: ExecutionStatus;
  readonly startedAt: string;
  readonly endedAt?: string;
}

export type DerivationType =
  | "importedFrom"
  | "decodedFrom"
  | "selectedFrom"
  | "segmentedFrom"
  | "reconstructedFrom"
  | "qualifiedFrom"
  | "computedFrom"
  | "summarisedFrom"
  | "interpretedFrom";

export interface Derivation extends MifEntity<"mif:Derivation"> {
  readonly derivedRef: EntityReference;
  readonly inputRefs: readonly EntityReference[];
  readonly executionRef: EntityReference;
  readonly derivationType: DerivationType;
}

export interface ProvenanceModel {
  readonly responsibleAgents: readonly ResponsibleAgent[];
  readonly methods: readonly Method[];
  readonly methodVersions: readonly MethodVersion[];
  readonly parameterSets: readonly ParameterSet[];
  readonly executions: readonly Execution[];
  readonly derivations: readonly Derivation[];
}
