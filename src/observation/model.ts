import type { EntityReference, MifEntity, TemporalExtent } from "../core/model.js";

export interface Trace extends MifEntity<"mif:Trace"> {
  readonly format: string;
  readonly location?: string;
  readonly checksum?: string;
}

export type SourceKind = "humanInput" | "generatedOutput" | "referencePerformer" | "annotation" | "unknown";

export interface Source extends MifEntity<"mif:Source"> {
  readonly sourceKind: SourceKind;
  readonly traceRefs: readonly EntityReference<"mif:Trace">[];
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

export interface ObservationSession extends MifEntity<"mif:ObservationSession"> {
  readonly traceRefs: readonly EntityReference<"mif:Trace">[];
  readonly sourceRefs: readonly EntityReference<"mif:Source">[];
  readonly observedEventRefs: readonly EntityReference<"mif:ObservedMusicalEvent">[];
  readonly sourceSequenceRefs: readonly EntityReference<"mif:SourceSequence">[];
  readonly segmentRefs: readonly EntityReference<"mif:Segment">[];
  readonly temporalExtent: TemporalExtent;
}

export interface ObservedMusicalEvent extends MifEntity<"mif:ObservedMusicalEvent"> {
  readonly sourceRef: EntityReference<"mif:Source">;
  readonly temporalExtent: TemporalExtent;
  readonly pitch: number;
  readonly velocity: number;
  readonly channel?: number;
  readonly sourceLocator?: string;
}

export interface SourceSequence extends MifEntity<"mif:SourceSequence"> {
  readonly observationSessionRef: EntityReference<"mif:ObservationSession">;
  readonly sourceRef: EntityReference<"mif:Source">;
  readonly eventRefs: readonly EntityReference<"mif:ObservedMusicalEvent">[];
  readonly temporalExtent: TemporalExtent;
  readonly sourceOrder?: number;
  readonly correlationId?: string;
}

export type SegmentStatus = "candidate" | "accepted" | "rejected";

export interface Segment extends MifEntity<"mif:Segment"> {
  readonly observationSessionRef: EntityReference<"mif:ObservationSession">;
  readonly eventRefs: readonly EntityReference<"mif:ObservedMusicalEvent">[];
  readonly temporalExtent: TemporalExtent;
  readonly status: SegmentStatus;
}

export interface ObservationModel {
  readonly traces: readonly Trace[];
  readonly sources: readonly Source[];
  readonly sessions: readonly ObservationSession[];
  readonly events: readonly ObservedMusicalEvent[];
  readonly sourceSequences: readonly SourceSequence[];
  readonly segments: readonly Segment[];
}
