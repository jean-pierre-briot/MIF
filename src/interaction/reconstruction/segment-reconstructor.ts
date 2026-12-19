import type { IdFactory } from "../../core/id.js";
import type { EntityReference, EpistemicStatus, ExtensionUse, TemporalExtent } from "../../core/model.js";
import { reference, temporalExtent } from "../../core/model.js";
import type { MifDocument } from "../../document/model.js";
import type {
  InteractionModel,
  InteractionReconstruction,
  InteractionSequence,
  InteractionSession,
  Participant,
  ParticipantAttribution,
  ParticipantKind,
  Qualification,
  ReconstructionStatus,
  RoleAssignment,
  TemporalRelation
} from "../model.js";
import type { Segment, Source } from "../../observation/model.js";
import type { Derivation, ParameterValue } from "../../provenance/model.js";
import { classifyAllenRelation } from "../services/allen-intervals.js";
import {
  createProcessingProvenanceBuilder,
  mergeProvenanceModels
} from "../../provenance/services/processing-provenance.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export interface ReconstructionContext {
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly responsibleAgentLabel?: string;
}

export interface ReconstructionDiagnostic {
  readonly severity: "info" | "warning" | "error";
  readonly code: string;
  readonly message: string;
  readonly entityId?: string;
}

export interface ParticipantDescriptor {
  readonly label: string;
  readonly participantKind: ParticipantKind;
  readonly roleTerm: string;
  readonly contributionQualificationTerm: string;
  readonly externalIdentity?: string;
  readonly attributionStatus?: EpistemicStatus;
}

export type ParticipantResolver = (source: Source) => ParticipantDescriptor;

export interface SegmentInteractionReconstructorOptions {
  readonly reconstructionLabel?: string;
  readonly interactionSessionLabel?: string;
  readonly reconstructionStatus?: ReconstructionStatus;
  readonly participantResolver?: ParticipantResolver;
  readonly relationEpsilonSeconds?: number;
  readonly includeCandidateSegments?: boolean;
}

export interface ReconstructionResult {
  readonly document: MifDocument;
  readonly reconstruction: InteractionReconstruction;
  readonly interactionSession: InteractionSession;
  readonly createdSequences: readonly InteractionSequence[];
  readonly diagnostics: readonly ReconstructionDiagnostic[];
}

function ensureExtension(
  extensions: readonly ExtensionUse[],
  extension: ExtensionUse
): readonly ExtensionUse[] {
  if (extensions.some(item => item.extensionId === extension.extensionId && item.version === extension.version)) {
    return extensions;
  }
  return freezeArray([...extensions, extension]);
}

export function genericParticipantResolver(source: Source): ParticipantDescriptor {
  switch (source.sourceKind) {
    case "humanInput":
      return Object.freeze({
        label: source.label ?? "Human musician",
        participantKind: "human",
        roleTerm: "reconstruction:humanPerformer",
        contributionQualificationTerm: "reconstruction:humanContribution",
        attributionStatus: "inferred"
      });
    case "generatedOutput":
      return Object.freeze({
        label: source.label ?? "Interactive musical system",
        participantKind: "generativeModel",
        roleTerm: "reconstruction:generatedPartner",
        contributionQualificationTerm: "reconstruction:generatedContribution",
        attributionStatus: "inferred"
      });
    case "referencePerformer":
      return Object.freeze({
        label: source.label ?? "Reference performer",
        participantKind: "human",
        roleTerm: "reconstruction:referencePerformer",
        contributionQualificationTerm: "reconstruction:referenceContribution",
        attributionStatus: "inferred"
      });
    case "annotation":
      return Object.freeze({
        label: source.label ?? "Annotation source",
        participantKind: "unknown",
        roleTerm: "reconstruction:observer",
        contributionQualificationTerm: "reconstruction:annotatedContribution",
        attributionStatus: "unknown"
      });
    case "unknown":
      return Object.freeze({
        label: source.label ?? "Unknown participant",
        participantKind: "unknown",
        roleTerm: "reconstruction:participant",
        contributionQualificationTerm: "reconstruction:unclassifiedContribution",
        attributionStatus: "unknown"
      });
  }
}

function sessionExtent(segments: readonly Segment[]): TemporalExtent {
  if (segments.length === 0) return temporalExtent(0, 0);
  return temporalExtent(
    Math.min(...segments.map(segment => segment.temporalExtent.startSeconds)),
    Math.max(...segments.map(segment => segment.temporalExtent.endSeconds))
  );
}

export class SegmentInteractionReconstructor {
  readonly reconstructorId = "mif:segment-interaction-reconstructor";
  readonly version = "0.2.0";

  constructor(private readonly options: SegmentInteractionReconstructorOptions = {}) {}

  reconstructDocument(document: MifDocument, context: ReconstructionContext): ReconstructionResult {
    const relationEpsilonSeconds = this.options.relationEpsilonSeconds ?? 1e-6;
    const includeCandidateSegments = this.options.includeCandidateSegments ?? false;
    const reconstructionStatus = this.options.reconstructionStatus ?? "draft";
    const participantResolver = this.options.participantResolver ?? genericParticipantResolver;

    if (!Number.isFinite(relationEpsilonSeconds) || relationEpsilonSeconds < 0) {
      throw new Error("relationEpsilonSeconds must be a finite non-negative number");
    }

    const diagnostics: ReconstructionDiagnostic[] = [];
    const eventById = new Map(document.observation.events.map(event => [event.id, event]));
    const sourceById = new Map(document.observation.sources.map(source => [source.id, source]));
    const eligibleSegments = document.observation.segments
      .filter(segment => segment.status === "accepted" || (includeCandidateSegments && segment.status === "candidate"))
      .sort((left, right) =>
        left.temporalExtent.startSeconds - right.temporalExtent.startSeconds
        || left.temporalExtent.endSeconds - right.temporalExtent.endSeconds
        || left.id.localeCompare(right.id)
      );

    if (eligibleSegments.length === 0) {
      throw new Error("Interaction reconstruction requires at least one accepted or selected candidate Segment");
    }

    const segmentSources = new Map<string, readonly Source[]>();
    const usedSourceIds = new Set<string>();
    const usableSegments: Segment[] = [];
    for (const segment of eligibleSegments) {
      const sources = [...new Set(segment.eventRefs
        .map(item => eventById.get(item.id)?.sourceRef.id)
        .filter((sourceId): sourceId is string => sourceId !== undefined))]
        .map(sourceId => sourceById.get(sourceId))
        .filter((source): source is Source => source !== undefined);
      if (sources.length === 0) {
        diagnostics.push(Object.freeze({
          severity: "warning",
          code: "SEGMENT_WITHOUT_SOURCE",
          message: `Segment ${segment.label ?? segment.id} has no resolvable source and was skipped`,
          entityId: segment.id
        }));
        continue;
      }
      if (sources.length > 1) {
        diagnostics.push(Object.freeze({
          severity: "info",
          code: "MULTI_SOURCE_SEGMENT",
          message: `Segment ${segment.label ?? segment.id} is attributed to ${sources.length} sources`,
          entityId: segment.id
        }));
      }
      segmentSources.set(segment.id, freezeArray(sources));
      sources.forEach(source => usedSourceIds.add(source.id));
      usableSegments.push(segment);
    }
    if (usableSegments.length === 0) {
      throw new Error("No Segment could be associated with an observed Source");
    }

    const parameters: ParameterValue[] = [
      {
        name: "segmentSelection",
        value: includeCandidateSegments ? "accepted and candidate" : "accepted only",
        origin: this.options.includeCandidateSegments === undefined ? "methodDefault" : "explicit"
      },
      {
        name: "participantMapping",
        value: this.options.participantResolver === undefined ? "default SourceKind mapping" : "custom resolver",
        origin: this.options.participantResolver === undefined ? "methodDefault" : "explicit"
      },
      {
        name: "temporalRelationPolicy",
        value: "Allen 13 basic interval relations between consecutive sequences sorted by start; ambiguous or degenerate intervals abstain",
        origin: "methodDefault"
      },
      {
        name: "relationEpsilonSeconds",
        value: relationEpsilonSeconds,
        origin: this.options.relationEpsilonSeconds === undefined ? "methodDefault" : "explicit",
        unit: "seconds"
      },
      {
        name: "reconstructionStatus",
        value: reconstructionStatus,
        origin: this.options.reconstructionStatus === undefined ? "methodDefault" : "explicit"
      }
    ];
    const provenance = createProcessingProvenanceBuilder({
      idFactory: context.idFactory,
      now: context.now,
      executionKind: "reconstruction",
      methodId: this.reconstructorId,
      methodVersion: this.version,
      methodLabel: "Segment-based interaction reconstruction",
      methodDescription: "Creates Participants, InteractionSequences, attributions, roles, qualifications, and consecutive temporal relations from explicit Segments and their source-grounded events.",
      implementation: this.reconstructorId,
      ...(context.responsibleAgentLabel === undefined ? {} : { responsibleAgentLabel: context.responsibleAgentLabel }),
      parameters
    });

    const interactionSessionId = context.idFactory.next("interaction-session");
    const reconstructionId = context.idFactory.next("interaction-reconstruction");
    const interactionSessionRef: EntityReference<"mif:InteractionSession"> = Object.freeze({
      id: interactionSessionId,
      entityType: "mif:InteractionSession"
    });
    const reconstructionRef: EntityReference<"mif:InteractionReconstruction"> = Object.freeze({
      id: reconstructionId,
      entityType: "mif:InteractionReconstruction"
    });

    const participants: Participant[] = [];
    const participantBySourceId = new Map<string, Participant>();
    const participantByProducerKey = new Map<string, Participant>();
    const sourceRefsByParticipantId = new Map<string, Source[]>();
    const descriptorBySourceId = new Map<string, ParticipantDescriptor>();
    const derivations: Derivation[] = [];

    for (const source of document.observation.sources.filter(item => usedSourceIds.has(item.id))) {
      const descriptor = participantResolver(source);
      // Group only when a declared producerKey exists. Never infer a common person
      // merely from a repeated track name, Source kind, or MIDI channel.
      const explicitKey = source.metadata?.producerKey;
      const groupKey = typeof explicitKey === "string" && explicitKey.trim()
        ? `${source.sourceKind}::${explicitKey.trim()}` : undefined;
      let participant = groupKey === undefined ? undefined : participantByProducerKey.get(groupKey);
      if (participant === undefined) {
        participant = Object.freeze({
          id: context.idFactory.next("participant"),
          entityType: "mif:Participant",
          label: descriptor.label,
          participantKind: descriptor.participantKind,
          ...(descriptor.externalIdentity === undefined ? {} : { externalIdentity: descriptor.externalIdentity })
        });
        participants.push(participant);
        if (groupKey !== undefined) participantByProducerKey.set(groupKey, participant);
      }
      participantBySourceId.set(source.id, participant);
      descriptorBySourceId.set(source.id, descriptor);
      const participantSources = sourceRefsByParticipantId.get(participant.id) ?? [];
      participantSources.push(source);
      sourceRefsByParticipantId.set(participant.id, participantSources);
    }
    for (const participant of participants) {
      const participantSources = sourceRefsByParticipantId.get(participant.id) ?? [];
      derivations.push(provenance.derivation(
        reference(participant),
        freezeArray(participantSources.map(reference)),
        "reconstructedFrom",
        `${participant.label ?? participant.id} reconstructed from ${participantSources.length} explicitly mapped Source(s)`
      ));
    }

    const sequences: InteractionSequence[] = usableSegments.map((segment, index) => Object.freeze({
      id: context.idFactory.next("interaction-sequence"),
      entityType: "mif:InteractionSequence",
      label: segment.label ?? `Interaction contribution ${index + 1}`,
      interactionSessionRef,
      sourceSegmentRefs: freezeArray([reference(segment)]),
      temporalExtent: segment.temporalExtent,
      order: index + 1
    }));

    const participantAttributions: ParticipantAttribution[] = [];
    const qualifications: Qualification[] = [];
    for (let index = 0; index < sequences.length; index += 1) {
      const sequence = sequences[index];
      const segment = usableSegments[index];
      if (!sequence || !segment) continue;
      const sources = segmentSources.get(segment.id) ?? [];
      const sequenceParticipants = [...new Map(sources
        .map(source => participantBySourceId.get(source.id))
        .filter((participant): participant is Participant => participant !== undefined)
        .map(participant => [participant.id, participant] as const)).values()];
      const statuses = sources.map(source => descriptorBySourceId.get(source.id)?.attributionStatus ?? "inferred");
      const status: EpistemicStatus = statuses.includes("unknown") ? "unknown" : "inferred";
      const attribution: ParticipantAttribution = Object.freeze({
        id: context.idFactory.next("participant-attribution"),
        entityType: "mif:ParticipantAttribution",
        label: `${sequence.label ?? sequence.id} participant attribution`,
        targetRef: reference(sequence),
        participantRefs: freezeArray(sequenceParticipants.map(reference)),
        status,
        detectionMethod: "participant mapping from the Sources of Segment events",
        supportingRefs: freezeArray([reference(segment), ...sources.map(reference)])
      });
      participantAttributions.push(attribution);

      const terms = [...new Set(sources.map(source =>
        descriptorBySourceId.get(source.id)?.contributionQualificationTerm ?? "reconstruction:unclassifiedContribution"
      ))];
      const qualificationTerm = terms.length === 1 ? (terms[0] as string) : "reconstruction:multiSourceContribution";
      const qualification: Qualification = Object.freeze({
        id: context.idFactory.next("qualification"),
        entityType: "mif:Qualification",
        label: `${sequence.label ?? sequence.id} contribution qualification`,
        targetRef: reference(sequence),
        term: qualificationTerm,
        status,
        detectionMethod: "contribution qualification from SourceKind participant mapping",
        supportingRefs: freezeArray([reference(segment), ...sources.map(reference)])
      });
      qualifications.push(qualification);

      derivations.push(provenance.derivation(
        reference(sequence),
        freezeArray([reference(segment)]),
        "reconstructedFrom",
        `${sequence.label ?? sequence.id} reconstructed from Segment ${segment.id}`
      ));
      derivations.push(provenance.derivation(
        reference(attribution),
        freezeArray([reference(segment), ...sources.map(reference)]),
        "reconstructedFrom",
        `Participant attribution reconstructed from source-grounded Segment ${segment.id}`
      ));
      derivations.push(provenance.derivation(
        reference(qualification),
        freezeArray([reference(segment), ...sources.map(reference)]),
        "qualifiedFrom",
        `${qualification.term} assigned from declared Source kinds`
      ));
    }

    const roleAssignments: RoleAssignment[] = participants.map(participant => {
      const participantSources = sourceRefsByParticipantId.get(participant.id) ?? [];
      const firstSourceId = participantSources[0]?.id;
      const descriptor = firstSourceId === undefined ? undefined : descriptorBySourceId.get(firstSourceId);
      const assignment: RoleAssignment = Object.freeze({
        id: context.idFactory.next("role-assignment"),
        entityType: "mif:RoleAssignment",
        label: `${participant.label ?? participant.id} role assignment`,
        participantRef: reference(participant),
        roleTerm: descriptor?.roleTerm ?? "reconstruction:participant",
        scopeRef: interactionSessionRef,
        status: descriptor?.attributionStatus ?? "inferred",
        detectionMethod: "role mapping from declared SourceKind"
      });
      derivations.push(provenance.derivation(
        reference(assignment),
        freezeArray([reference(participant), ...participantSources.map(reference)]),
        "qualifiedFrom",
        `${assignment.roleTerm} assigned from SourceKind`
      ));
      return assignment;
    });

    const temporalRelations: TemporalRelation[] = [];
    for (let index = 1; index < sequences.length; index += 1) {
      const previous = sequences[index - 1];
      const current = sequences[index];
      if (!previous || !current) continue;
      const allenType = classifyAllenRelation(previous.temporalExtent, current.temporalExtent, relationEpsilonSeconds);
      if (allenType === undefined) {
        diagnostics.push(Object.freeze({
          severity: "warning", code: "ALLEN_INTERVAL_AMBIGUOUS",
          message: `No unique Allen basic relation for consecutive sequences ${previous.id} and ${current.id} at epsilon ${relationEpsilonSeconds}`,
          entityId: current.id
        }));
        continue;
      }
      const relation: TemporalRelation = Object.freeze({
        id: context.idFactory.next("temporal-relation"),
        entityType: "mif:TemporalRelation",
        label: `${previous.order ?? index} to ${current.order ?? index + 1} temporal relation`,
        sourceRef: reference(previous),
        targetRef: reference(current),
        relationType: allenType,
        status: "inferred",
        detectionMethod: "Allen 13 basic interval relation, unique predicate match with recorded epsilon"
      });
      temporalRelations.push(relation);
      derivations.push(provenance.derivation(
        reference(relation),
        freezeArray([reference(previous), reference(current)]),
        "reconstructedFrom",
        `Consecutive sequence relation classified as ${relation.relationType}`
      ));
    }

    const representedSessionIds = [...new Set(usableSegments.map(segment => segment.observationSessionRef.id))];
    const observationSessionRefs = document.observation.sessions
      .filter(session => representedSessionIds.includes(session.id))
      .map(reference);
    const reconstruction: InteractionReconstruction = Object.freeze({
      id: reconstructionId,
      entityType: "mif:InteractionReconstruction",
      label: this.options.reconstructionLabel ?? "Segment-based interaction reconstruction",
      observationSessionRefs: freezeArray(observationSessionRefs),
      interactionSessionRef,
      status: reconstructionStatus
    });
    const interactionSession: InteractionSession = Object.freeze({
      id: interactionSessionId,
      entityType: "mif:InteractionSession",
      label: this.options.interactionSessionLabel ?? "Reconstructed musical interaction session",
      reconstructionRef,
      participantRefs: freezeArray(participants.map(reference)),
      sequenceRefs: freezeArray(sequences.map(reference)),
      participantAttributionRefs: freezeArray(participantAttributions.map(reference)),
      roleAssignmentRefs: freezeArray(roleAssignments.map(reference)),
      temporalRelationRefs: freezeArray(temporalRelations.map(reference)),
      qualificationRefs: freezeArray(qualifications.map(reference)),
      temporalExtent: sessionExtent(usableSegments)
    });

    derivations.push(provenance.derivation(
      reference(interactionSession),
      freezeArray([...observationSessionRefs, ...usableSegments.map(reference)]),
      "reconstructedFrom",
      "InteractionSession reconstructed from observation sessions and accepted Segments"
    ));
    derivations.push(provenance.derivation(
      reference(reconstruction),
      freezeArray([...observationSessionRefs, reference(interactionSession)]),
      "reconstructedFrom",
      "Persistent reconstruction branch created for the InteractionSession"
    ));

    const interaction: InteractionModel = Object.freeze({
      reconstructions: freezeArray([...document.interaction.reconstructions, reconstruction]),
      sessions: freezeArray([...document.interaction.sessions, interactionSession]),
      participants: freezeArray([...document.interaction.participants, ...participants]),
      roleAssignments: freezeArray([...document.interaction.roleAssignments, ...roleAssignments]),
      participantAttributions: freezeArray([
        ...document.interaction.participantAttributions,
        ...participantAttributions
      ]),
      sequences: freezeArray([...document.interaction.sequences, ...sequences]),
      temporalRelations: freezeArray([...document.interaction.temporalRelations, ...temporalRelations]),
      qualifications: freezeArray([...document.interaction.qualifications, ...qualifications])
    });

    const inputRefs: EntityReference[] = [
      ...observationSessionRefs,
      ...usableSegments.map(reference),
      ...[...usedSourceIds]
        .map(sourceId => sourceById.get(sourceId))
        .filter((source): source is Source => source !== undefined)
        .map(reference)
    ];
    const outputRefs: EntityReference[] = [
      reference(reconstruction),
      reference(interactionSession),
      ...participants.map(reference),
      ...roleAssignments.map(reference),
      ...sequences.map(reference),
      ...participantAttributions.map(reference),
      ...temporalRelations.map(reference),
      ...qualifications.map(reference)
    ];
    const execution = provenance.execution(
      freezeArray(inputRefs),
      freezeArray(outputRefs),
      diagnostics.some(item => item.severity === "warning" || item.severity === "error")
    );
    const provenanceModel = provenance.model(execution, derivations);
    const updatedDocument: MifDocument = Object.freeze({
      ...document,
      extensions: ensureExtension(document.extensions, {
        extensionId: "mif-segmentation-reconstruction",
        version: "0.1.0",
        namespace: "reconstruction"
      }),
      interaction,
      provenance: mergeProvenanceModels(document.provenance, provenanceModel)
    });

    return Object.freeze({
      document: updatedDocument,
      reconstruction,
      interactionSession,
      createdSequences: freezeArray(sequences),
      diagnostics: freezeArray(diagnostics)
    });
  }
}
