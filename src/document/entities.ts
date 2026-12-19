import type { MifEntity } from "../core/model.js";
import type { MifDocument } from "./model.js";

export function allEntities(document: MifDocument): readonly MifEntity[] {
  return Object.freeze([
    document,
    ...document.observation.traces,
    ...document.observation.sources,
    ...document.observation.sessions,
    ...document.observation.events,
    ...document.observation.sourceSequences,
    ...document.observation.segments,
    ...document.interaction.reconstructions,
    ...document.interaction.sessions,
    ...document.interaction.participants,
    ...document.interaction.roleAssignments,
    ...document.interaction.participantAttributions,
    ...document.interaction.sequences,
    ...document.interaction.temporalRelations,
    ...document.interaction.qualifications,
    ...document.analysis.definitions,
    ...document.analysis.executions,
    ...document.analysis.results,
    ...document.investigation.researchQuestions,
    ...document.investigation.analysisIntents,
    ...document.investigation.targetConstructs,
    ...document.investigation.indicatorSpecifications,
    ...document.investigation.operationalisations,
    ...document.investigation.analysisPlans,
    ...document.investigation.indicatorTrajectories,
    ...document.interpretation.claims,
    ...document.interpretation.evidenceRelations,
    ...document.interpretation.confidenceAssessments,
    ...(document.interpretation.justifications ?? []),
    ...(document.interpretation.claimRelations ?? []),
    ...(document.interpretation.claimStatusRevisions ?? []),
    ...document.provenance.responsibleAgents,
    ...document.provenance.methods,
    ...document.provenance.methodVersions,
    ...document.provenance.parameterSets,
    ...document.provenance.executions,
    ...document.provenance.derivations
  ]);
}

export function entityIndex(document: MifDocument): ReadonlyMap<string, MifEntity> {
  return new Map(allEntities(document).map(entity => [entity.id, entity]));
}
