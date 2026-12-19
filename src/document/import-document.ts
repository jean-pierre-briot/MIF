import type { IdFactory } from "../core/id.js";
import type { ExtensionUse } from "../core/model.js";
import type { ObservationImportResult } from "../observation/adapters/model.js";
import type { MifDocument } from "./model.js";

export interface ObservationImportDocumentOptions {
  readonly idFactory: IdFactory;
  readonly importResult: ObservationImportResult;
  readonly prototypeVersion: string;
  readonly createdAt: string;
  readonly label?: string;
  readonly extensions?: readonly ExtensionUse[];
}

export function createObservationImportDocument(options: ObservationImportDocumentOptions): MifDocument {
  return Object.freeze({
    id: options.idFactory.next("document"),
    entityType: "mif:Document",
    label: options.label ?? "MIF observation import document",
    mifVersion: "0.4a",
    prototypeVersion: options.prototypeVersion,
    createdAt: options.createdAt,
    extensions: Object.freeze([...(options.extensions ?? [{ extensionId: "mif-midi-source-adapters", version: "0.1.0", namespace: "midi" }])]),
    observation: options.importResult.observation,
    interaction: Object.freeze({
      reconstructions: Object.freeze([]),
      sessions: Object.freeze([]),
      participants: Object.freeze([]),
      roleAssignments: Object.freeze([]),
      participantAttributions: Object.freeze([]),
      sequences: Object.freeze([]),
      temporalRelations: Object.freeze([]),
      qualifications: Object.freeze([])
    }),
    analysis: Object.freeze({ definitions: Object.freeze([]), executions: Object.freeze([]), results: Object.freeze([]) }),
    investigation: Object.freeze({
      researchQuestions: Object.freeze([]),
      analysisIntents: Object.freeze([]),
      targetConstructs: Object.freeze([]),
      indicatorSpecifications: Object.freeze([]),
      operationalisations: Object.freeze([]),
      analysisPlans: Object.freeze([]),
      indicatorTrajectories: Object.freeze([])
    }),
    interpretation: Object.freeze({ claims: Object.freeze([]), evidenceRelations: Object.freeze([]), confidenceAssessments: Object.freeze([]) }),
    provenance: options.importResult.provenance
  });
}
