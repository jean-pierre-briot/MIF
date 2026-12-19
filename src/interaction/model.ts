import type { EntityReference, EpistemicStatus, MifEntity, TemporalExtent } from "../core/model.js";

export type ReconstructionStatus = "draft" | "validated" | "preferred" | "rejected" | "superseded";

export interface InteractionReconstruction extends MifEntity<"mif:InteractionReconstruction"> {
  readonly observationSessionRefs: readonly EntityReference<"mif:ObservationSession">[];
  readonly interactionSessionRef: EntityReference<"mif:InteractionSession">;
  readonly status: ReconstructionStatus;
}

export interface InteractionSession extends MifEntity<"mif:InteractionSession"> {
  readonly reconstructionRef: EntityReference<"mif:InteractionReconstruction">;
  readonly participantRefs: readonly EntityReference<"mif:Participant">[];
  readonly sequenceRefs: readonly EntityReference<"mif:InteractionSequence">[];
  readonly participantAttributionRefs: readonly EntityReference<"mif:ParticipantAttribution">[];
  readonly roleAssignmentRefs: readonly EntityReference<"mif:RoleAssignment">[];
  readonly temporalRelationRefs: readonly EntityReference<"mif:TemporalRelation">[];
  readonly qualificationRefs: readonly EntityReference<"mif:Qualification">[];
  readonly temporalExtent: TemporalExtent;
}

export type ParticipantKind = "human" | "humanGroup" | "softwareSystem" | "generativeModel" | "hybrid" | "unknown";

export interface Participant extends MifEntity<"mif:Participant"> {
  readonly participantKind: ParticipantKind;
  readonly externalIdentity?: string;
}

export interface RoleAssignment extends MifEntity<"mif:RoleAssignment"> {
  readonly participantRef: EntityReference<"mif:Participant">;
  readonly roleTerm: string;
  readonly scopeRef: EntityReference;
  readonly status: EpistemicStatus;
  readonly detectionMethod: string;
}

export interface ParticipantAttribution extends MifEntity<"mif:ParticipantAttribution"> {
  readonly targetRef: EntityReference<"mif:InteractionSequence">;
  readonly participantRefs: readonly EntityReference<"mif:Participant">[];
  readonly status: EpistemicStatus;
  readonly detectionMethod: string;
  readonly supportingRefs: readonly EntityReference[];
}

export interface InteractionSequence extends MifEntity<"mif:InteractionSequence"> {
  readonly interactionSessionRef: EntityReference<"mif:InteractionSession">;
  readonly sourceSegmentRefs: readonly EntityReference<"mif:Segment">[];
  readonly temporalExtent: TemporalExtent;
  readonly order?: number;
}

export type TemporalRelationType =
  | "before" | "meets" | "overlaps" | "starts" | "during" | "finishes" | "equal"
  | "after" | "metBy" | "overlappedBy" | "startedBy" | "contains" | "finishedBy";

export interface TemporalRelation extends MifEntity<"mif:TemporalRelation"> {
  readonly sourceRef: EntityReference;
  readonly targetRef: EntityReference;
  readonly relationType: TemporalRelationType;
  readonly status: EpistemicStatus;
  readonly detectionMethod: string;
}

export interface Qualification extends MifEntity<"mif:Qualification"> {
  readonly targetRef: EntityReference;
  readonly term: string;
  readonly status: EpistemicStatus;
  readonly detectionMethod: string;
  readonly supportingRefs: readonly EntityReference[];
}

export interface InteractionModel {
  readonly reconstructions: readonly InteractionReconstruction[];
  readonly sessions: readonly InteractionSession[];
  readonly participants: readonly Participant[];
  readonly roleAssignments: readonly RoleAssignment[];
  readonly participantAttributions: readonly ParticipantAttribution[];
  readonly sequences: readonly InteractionSequence[];
  readonly temporalRelations: readonly TemporalRelation[];
  readonly qualifications: readonly Qualification[];
}
