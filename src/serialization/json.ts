import type { MifDocument } from "../document/model.js";

export function serializeMifDocument(document: MifDocument, pretty = true): string {
  return JSON.stringify(document, null, pretty ? 2 : 0);
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function arrayProperties(value: unknown, label: string, properties: readonly string[]): void {
  const candidate = record(value, label);
  for (const property of properties) {
    if (!Array.isArray(candidate[property])) {
      throw new Error(`${label}.${property} must be an array`);
    }
  }
}

export function parseMifDocument(json: string): MifDocument {
  const parsed: unknown = JSON.parse(json);
  const candidate = record(parsed, "MIF JSON root");
  if (candidate.entityType !== "mif:Document") {
    throw new Error("MIF JSON root entityType must be mif:Document");
  }
  if (candidate.mifVersion !== "0.4a") {
    throw new Error(`Unsupported MIF version: ${String(candidate.mifVersion)}`);
  }
  if (typeof candidate.id !== "string" || candidate.id.length === 0) {
    throw new Error("MIF JSON root id must be a non-empty string");
  }
  if (typeof candidate.prototypeVersion !== "string" || typeof candidate.createdAt !== "string") {
    throw new Error("MIF JSON root prototypeVersion and createdAt must be strings");
  }
  if (!Array.isArray(candidate.extensions)) throw new Error("MIF JSON root extensions must be an array");
  arrayProperties(candidate.observation, "observation", ["traces", "sources", "sessions", "events", "sourceSequences", "segments"]);
  arrayProperties(candidate.interaction, "interaction", ["reconstructions", "sessions", "participants", "roleAssignments", "participantAttributions", "sequences", "temporalRelations", "qualifications"]);
  arrayProperties(candidate.analysis, "analysis", ["definitions", "executions", "results"]);
  arrayProperties(candidate.investigation, "investigation", ["researchQuestions", "analysisIntents", "targetConstructs", "indicatorSpecifications", "operationalisations", "analysisPlans", "indicatorTrajectories"]);
  arrayProperties(candidate.interpretation, "interpretation", ["claims", "evidenceRelations", "confidenceAssessments"]);
  // Additive extension: legacy alpha.7 documents omit these arrays.
  const interpretation = record(candidate.interpretation, "interpretation");
  for (const key of ["justifications", "claimRelations", "claimStatusRevisions"]) {
    if (key in interpretation && !Array.isArray(interpretation[key])) {
      throw new Error(`interpretation.${key} must be an array when present`);
    }
  }
  arrayProperties(candidate.provenance, "provenance", ["responsibleAgents", "methods", "methodVersions", "parameterSets", "executions", "derivations"]);
  return parsed as MifDocument;
}
