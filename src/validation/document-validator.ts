import type { EntityReference, MifEntity, TemporalExtent } from "../core/model.js";
import { allEntities, entityIndex } from "../document/entities.js";
import type { MifDocument } from "../document/model.js";

export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  readonly severity: ValidationSeverity;
  readonly code: string;
  readonly message: string;
  readonly entityId?: string;
}

export interface ValidationReport {
  readonly valid: boolean;
  readonly issues: readonly ValidationIssue[];
}

function checkExtent(extent: TemporalExtent, entity: MifEntity, issues: ValidationIssue[]): void {
  if (!Number.isFinite(extent.startSeconds) || !Number.isFinite(extent.endSeconds)) {
    issues.push({ severity: "error", code: "TEMPORAL_NON_FINITE", message: "Temporal extent is non-finite", entityId: entity.id });
  } else if (extent.endSeconds < extent.startSeconds) {
    issues.push({ severity: "error", code: "TEMPORAL_REVERSED", message: "Temporal extent ends before it starts", entityId: entity.id });
  }
}

function checkReference(
  reference: EntityReference,
  owner: MifEntity,
  index: ReadonlyMap<string, MifEntity>,
  issues: ValidationIssue[]
): void {
  const target = index.get(reference.id);
  if (!target) {
    issues.push({ severity: "error", code: "REFERENCE_MISSING", message: `Missing reference ${reference.id}`, entityId: owner.id });
  } else if (target.entityType !== reference.entityType) {
    issues.push({
      severity: "error",
      code: "REFERENCE_TYPE_MISMATCH",
      message: `Reference ${reference.id} declares ${reference.entityType} but target is ${target.entityType}`,
      entityId: owner.id
    });
  }
}

export function validateMifDocument(document: MifDocument): ValidationReport {
  const issues: ValidationIssue[] = [];
  const entities = allEntities(document);
  const ids = new Set<string>();
  for (const entity of entities) {
    if (ids.has(entity.id)) {
      issues.push({ severity: "error", code: "DUPLICATE_ID", message: `Duplicate entity id ${entity.id}`, entityId: entity.id });
    }
    ids.add(entity.id);
  }
  const index = entityIndex(document);
  const refs = (owner: MifEntity, references: readonly EntityReference[]) =>
    references.forEach(item => checkReference(item, owner, index, issues));

  for (const source of document.observation.sources) refs(source, source.traceRefs);
  for (const session of document.observation.sessions) {
    checkExtent(session.temporalExtent, session, issues);
    refs(session, [...session.traceRefs, ...session.sourceRefs, ...session.observedEventRefs, ...session.sourceSequenceRefs, ...session.segmentRefs]);
  }
  for (const event of document.observation.events) {
    checkExtent(event.temporalExtent, event, issues);
    refs(event, [event.sourceRef]);
    if (!Number.isInteger(event.pitch) || event.pitch < 0 || event.pitch > 127) {
      issues.push({ severity: "error", code: "MIDI_PITCH_RANGE", message: `Invalid MIDI pitch ${event.pitch}`, entityId: event.id });
    }
    if (!Number.isInteger(event.velocity) || event.velocity < 0 || event.velocity > 127) {
      issues.push({ severity: "error", code: "MIDI_VELOCITY_RANGE", message: `Invalid MIDI velocity ${event.velocity}`, entityId: event.id });
    }
  }
  for (const sequence of document.observation.sourceSequences) {
    checkExtent(sequence.temporalExtent, sequence, issues);
    refs(sequence, [sequence.observationSessionRef, sequence.sourceRef, ...sequence.eventRefs]);
  }
  for (const segment of document.observation.segments) {
    checkExtent(segment.temporalExtent, segment, issues);
    refs(segment, [segment.observationSessionRef, ...segment.eventRefs]);
    if (segment.status === "accepted" && segment.eventRefs.length === 0) {
      issues.push({ severity: "error", code: "ACCEPTED_SEGMENT_EMPTY", message: "An accepted Segment must reference at least one observed event", entityId: segment.id });
    }
  }

  const interactionSessionById = new Map(document.interaction.sessions.map(session => [session.id, session]));
  for (const reconstruction of document.interaction.reconstructions) {
    refs(reconstruction, [...reconstruction.observationSessionRefs, reconstruction.interactionSessionRef]);
    if (reconstruction.observationSessionRefs.length === 0) {
      issues.push({ severity: "error", code: "RECONSTRUCTION_WITHOUT_OBSERVATION", message: "InteractionReconstruction must reference at least one ObservationSession", entityId: reconstruction.id });
    }
    const targetSession = interactionSessionById.get(reconstruction.interactionSessionRef.id);
    if (targetSession && targetSession.reconstructionRef.id !== reconstruction.id) {
      issues.push({ severity: "error", code: "RECONSTRUCTION_SESSION_MISMATCH", message: "InteractionReconstruction and InteractionSession references are not reciprocal", entityId: reconstruction.id });
    }
  }
  for (const session of document.interaction.sessions) {
    checkExtent(session.temporalExtent, session, issues);
    refs(session, [session.reconstructionRef, ...session.participantRefs, ...session.sequenceRefs, ...session.participantAttributionRefs, ...session.roleAssignmentRefs, ...session.temporalRelationRefs, ...session.qualificationRefs]);
  }
  for (const assignment of document.interaction.roleAssignments) refs(assignment, [assignment.participantRef, assignment.scopeRef]);
  for (const attribution of document.interaction.participantAttributions) {
    refs(attribution, [attribution.targetRef, ...attribution.participantRefs, ...attribution.supportingRefs]);
    if (attribution.participantRefs.length === 0) {
      issues.push({ severity: "error", code: "ATTRIBUTION_WITHOUT_PARTICIPANT", message: "ParticipantAttribution must identify at least one Participant, including an explicit unknown Participant when necessary", entityId: attribution.id });
    }
  }
  for (const sequence of document.interaction.sequences) {
    checkExtent(sequence.temporalExtent, sequence, issues);
    refs(sequence, [sequence.interactionSessionRef, ...sequence.sourceSegmentRefs]);
    if (sequence.sourceSegmentRefs.length === 0) {
      issues.push({ severity: "error", code: "INTERACTION_SEQUENCE_WITHOUT_SEGMENT", message: "InteractionSequence must retain at least one source Segment in the alpha.3 reconstruction profile", entityId: sequence.id });
    }
  }
  for (const relation of document.interaction.temporalRelations) refs(relation, [relation.sourceRef, relation.targetRef]);
  for (const qualification of document.interaction.qualifications) refs(qualification, [qualification.targetRef, ...qualification.supportingRefs]);

  const semanticIdentifiers = new Set<string>();
  for (const definition of document.analysis.definitions) {
    refs(definition, [definition.methodVersionRef]);
    if (definition.semanticIdentifier) {
      if (semanticIdentifiers.has(definition.semanticIdentifier)) {
        issues.push({ severity: "warning", code: "ANALYSIS_SEMANTIC_IDENTIFIER_REUSED", message: `Semantic identifier ${definition.semanticIdentifier} is used by several AnalysisDefinitions`, entityId: definition.id });
      }
      semanticIdentifiers.add(definition.semanticIdentifier);
    }
  }
  const definitionById = new Map(document.analysis.definitions.map(definition => [definition.id, definition]));
  const resultById = new Map(document.analysis.results.map(result => [result.id, result]));
  for (const execution of document.analysis.executions) {
    refs(execution, [execution.analysisDefinitionRef, execution.parameterSetRef, execution.methodVersionRef, ...execution.responsibleAgentRefs, ...execution.inputBindings.map(binding => binding.objectRef), ...execution.producedResultRefs]);
    const definition = definitionById.get(execution.analysisDefinitionRef.id);
    if (definition) {
      for (const specification of definition.inputSpecifications) {
        const bindings = execution.inputBindings.filter(binding => binding.role === specification.role);
        if (bindings.length < specification.minimumCount || bindings.length > specification.maximumCount) {
          issues.push({ severity: "error", code: "ANALYSIS_INPUT_CARDINALITY", message: `Input role ${specification.role} has ${bindings.length} bindings but requires ${specification.minimumCount}..${specification.maximumCount}`, entityId: execution.id });
        }
        for (const binding of bindings) {
          if (!specification.acceptedEntityTypes.includes(binding.objectRef.entityType)) {
            issues.push({ severity: "error", code: "ANALYSIS_INPUT_TYPE", message: `Input role ${specification.role} does not accept ${binding.objectRef.entityType}`, entityId: execution.id });
          }
        }
      }
    }
    for (const producedRef of execution.producedResultRefs) {
      const result = resultById.get(producedRef.id);
      if (result && result.analysisExecutionRef.id !== execution.id) {
        issues.push({ severity: "error", code: "ANALYSIS_RESULT_EXECUTION_MISMATCH", message: "AnalysisExecution and AnalysisResult references are not reciprocal", entityId: execution.id });
      }
    }
  }
  for (const result of document.analysis.results) {
    refs(result, [result.analysisExecutionRef, ...(result.entityType === "mif:TrajectorySummaryResult" ? [result.trajectoryRef] : [])]);
    if (result.entityType === "mif:ScalarResult" && typeof result.value === "number" && !Number.isFinite(result.value)) {
      issues.push({ severity: "error", code: "SCALAR_RESULT_NON_FINITE", message: "ScalarResult contains a non-finite number", entityId: result.id });
    }
    if (result.entityType === "mif:TrajectorySummaryResult") {
      const numericValues = [
        result.initialValue,
        result.finalValue,
        result.netChange,
        result.mean,
        result.minimum,
        result.maximum,
        result.range,
        result.standardDeviation,
        result.globalSlope,
        result.meanAbsoluteFirstDifference
      ];
      if (numericValues.some(value => value !== null && !Number.isFinite(value))) {
        issues.push({ severity: "error", code: "TRAJECTORY_SUMMARY_NON_FINITE", message: "TrajectorySummaryResult contains a non-finite number", entityId: result.id });
      }
      if (result.availablePointCount > result.pointCount || result.availablePointCount < 0 || result.pointCount < 0) {
        issues.push({ severity: "error", code: "TRAJECTORY_SUMMARY_POINT_COUNT", message: "TrajectorySummaryResult point counts are inconsistent", entityId: result.id });
      }
      if (result.firstDifferences.some(item => !Number.isFinite(item.value) || item.toCoordinate < item.fromCoordinate)) {
        issues.push({ severity: "error", code: "TRAJECTORY_SUMMARY_DIFFERENCE", message: "TrajectorySummaryResult contains an invalid first difference", entityId: result.id });
      }
    }
    if (result.entityType === "mif:DistributionResult") {
      const categories = new Set<string>();
      let sum = 0;
      for (const entry of result.entries) {
        if (categories.has(entry.category)) {
          issues.push({ severity: "error", code: "DISTRIBUTION_DUPLICATE_CATEGORY", message: `Duplicate distribution category ${entry.category}`, entityId: result.id });
        }
        categories.add(entry.category);
        if (!Number.isFinite(entry.value) || entry.value < 0) {
          issues.push({ severity: "error", code: "DISTRIBUTION_INVALID_VALUE", message: `Invalid distribution value ${entry.value}`, entityId: result.id });
        }
        sum += entry.value;
      }
      if (result.availability === "available" && (result.normalisation === "relativeFrequency" || result.normalisation === "probability") && Math.abs(sum - 1) > 1e-9) {
        issues.push({ severity: "error", code: "DISTRIBUTION_NOT_NORMALISED", message: `Distribution values sum to ${sum} instead of 1`, entityId: result.id });
      }
    }
  }

  for (const question of document.investigation.researchQuestions) refs(question, [...question.scopeRefs, question.responsibleAgentRef]);
  for (const intent of document.investigation.analysisIntents) refs(intent, [...intent.researchQuestionRefs, ...intent.targetConstructRefs]);
  for (const indicator of document.investigation.indicatorSpecifications) refs(indicator, [indicator.constructRef, ...indicator.analysisDefinitionRefs]);
  for (const operationalisation of document.investigation.operationalisations) refs(operationalisation, [operationalisation.constructRef, ...operationalisation.indicatorSpecificationRefs]);
  for (const plan of document.investigation.analysisPlans) refs(plan, [...plan.analysisIntentRefs, ...plan.analysisDefinitionRefs, ...plan.operationalisationRefs]);
  for (const trajectory of document.investigation.indicatorTrajectories) {
    refs(trajectory, [trajectory.indicatorSpecificationRef, trajectory.analysisPlanRef, ...trajectory.points.flatMap(point => [point.sourceResultRef, ...(point.sourceInteractionRef ? [point.sourceInteractionRef] : [])])]);
    for (let indexValue = 1; indexValue < trajectory.points.length; indexValue += 1) {
      const previous = trajectory.points[indexValue - 1];
      const current = trajectory.points[indexValue];
      if (previous && current && current.coordinate < previous.coordinate) {
        issues.push({ severity: "error", code: "TRAJECTORY_ORDER", message: "Trajectory points are not ordered", entityId: trajectory.id });
      }
    }
  }

  for (const claim of document.interpretation.claims) {
    refs(claim, [...claim.scopeRefs, claim.responsibleAgentRef]);
    if (claim.statementType !== undefined && !["descriptive-finding", "hypothesis", "interpretation", "other"].includes(claim.statementType)) {
      issues.push({ severity: "error", code: "CLAIM_STATEMENT_TYPE", message: "Unsupported optional statement type", entityId: claim.id });
    }
  }
  for (const relation of document.interpretation.evidenceRelations) refs(relation, [relation.evidenceRef, relation.claimRef, relation.responsibleAgentRef]);
  for (const confidence of document.interpretation.confidenceAssessments) refs(confidence, [confidence.targetRef, confidence.responsibleAgentRef]);

  const claimById = new Map(document.interpretation.claims.map(claim => [claim.id, claim]));
  const evidenceRelationById = new Map(document.interpretation.evidenceRelations.map(relation => [relation.id, relation]));
  const justificationById = new Map((document.interpretation.justifications ?? []).map(justification => [justification.id, justification]));
  for (const justification of document.interpretation.justifications ?? []) {
    refs(justification, [
      justification.targetClaimRef,
      ...justification.evidenceRelationRefs,
      ...justification.premiseClaimRefs,
      justification.responsibleAgentRef,
      ...(justification.methodRef ? [justification.methodRef] : [])
    ]);
    if (!justification.reasoning.trim()) {
      issues.push({ severity: "error", code: "JUSTIFICATION_REASONING_EMPTY", message: "Justification needs reasoning text", entityId: justification.id });
    }
    for (const relationRef of justification.evidenceRelationRefs) {
      const evidence = evidenceRelationById.get(relationRef.id);
      if (evidence && evidence.claimRef.id !== justification.targetClaimRef.id) {
        issues.push({ severity: "error", code: "JUSTIFICATION_EVIDENCE_CLAIM_MISMATCH", message: "Justification cites an EvidenceRelation targeting a different Claim", entityId: justification.id });
      }
    }
  }
  for (const relation of document.interpretation.claimRelations ?? []) {
    refs(relation, [relation.sourceClaimRef, relation.targetClaimRef, relation.responsibleAgentRef]);
    if (relation.sourceClaimRef.id === relation.targetClaimRef.id) {
      issues.push({ severity: "error", code: "CLAIM_RELATION_SELF", message: "A ClaimRelation must relate distinct Claims", entityId: relation.id });
    }
  }
  const statusByClaim = new Map<string, string>();
  for (const revision of document.interpretation.claimStatusRevisions ?? []) {
    refs(revision, [
      revision.claimRef,
      ...revision.justificationRefs,
      ...revision.evidenceRefs,
      revision.responsibleAgentRef,
      ...(revision.methodRef ? [revision.methodRef] : [])
    ]);
    if (!revision.reason.trim() || !revision.recordedAt.trim() || revision.fromStatus === revision.toStatus) {
      issues.push({ severity: "error", code: "CLAIM_REVISION_INVALID", message: "Status revision needs a reason, timestamp and a genuine status change", entityId: revision.id });
    }
    const previous = statusByClaim.get(revision.claimRef.id);
    if (previous !== undefined && previous !== revision.fromStatus) {
      issues.push({ severity: "error", code: "CLAIM_REVISION_CHAIN_BROKEN", message: "Status revision does not follow the previous status", entityId: revision.id });
    }
    statusByClaim.set(revision.claimRef.id, revision.toStatus);
    for (const justificationRef of revision.justificationRefs) {
      const justification = justificationById.get(justificationRef.id);
      if (justification && justification.targetClaimRef.id !== revision.claimRef.id) {
        issues.push({ severity: "error", code: "CLAIM_REVISION_JUSTIFICATION_MISMATCH", message: "Status revision references reasoning for a different Claim", entityId: revision.id });
      }
    }
  }
  for (const [claimId, finalStatus] of statusByClaim) {
    const claim = claimById.get(claimId);
    if (claim && claim.status !== finalStatus) {
      issues.push({ severity: "error", code: "CLAIM_REVISION_CURRENT_STATUS_MISMATCH", message: "Claim current status must match its latest recorded status revision", entityId: claimId });
    }
  }

  for (const methodVersion of document.provenance.methodVersions) refs(methodVersion, [methodVersion.methodRef]);
  for (const execution of document.provenance.executions) refs(execution, [execution.methodVersionRef, execution.parameterSetRef, ...execution.responsibleAgentRefs, ...execution.inputRefs, ...execution.outputRefs]);
  for (const derivation of document.provenance.derivations) refs(derivation, [derivation.derivedRef, ...derivation.inputRefs, derivation.executionRef]);

  return Object.freeze({ valid: issues.every(issue => issue.severity !== "error"), issues: Object.freeze(issues) });
}
