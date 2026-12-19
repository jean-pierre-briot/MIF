import type { IdFactory } from "../../core/id.js";
import type { EntityReference, ExtensionUse } from "../../core/model.js";
import { reference, temporalExtent } from "../../core/model.js";
import type { MifDocument } from "../../document/model.js";
import type { Derivation, ParameterValue } from "../../provenance/model.js";
import {
  createProcessingProvenanceBuilder,
  mergeProvenanceModels
} from "../../provenance/services/processing-provenance.js";
import type {
  ObservationModel,
  ObservationSession,
  ObservedMusicalEvent,
  Segment,
  Source,
  SourceSequence
} from "../model.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export interface SegmentationContext {
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly responsibleAgentLabel?: string;
}

export interface SegmentationDiagnostic {
  readonly severity: "info" | "warning" | "error";
  readonly code: string;
  readonly message: string;
  readonly entityId?: string;
}

export interface SilenceSegmenterOptions {
  readonly silenceThresholdSeconds?: number;
  readonly reuseAcceptedSegments?: boolean;
  readonly minimumEventCount?: number;
  readonly segmentStatus?: "candidate" | "accepted";
}

export interface SegmentationResult {
  readonly document: MifDocument;
  readonly createdSegments: readonly Segment[];
  readonly reusedSegments: readonly Segment[];
  readonly diagnostics: readonly SegmentationDiagnostic[];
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

function sourceLabel(sequence: SourceSequence, sourceById: ReadonlyMap<string, Source>): string {
  return sourceById.get(sequence.sourceRef.id)?.label ?? sequence.sourceRef.id;
}

function segmentEventsBySilence(
  events: readonly ObservedMusicalEvent[],
  silenceThresholdSeconds: number
): readonly (readonly ObservedMusicalEvent[])[] {
  if (events.length === 0) return Object.freeze([]);
  const ordered = [...events].sort((left, right) =>
    left.temporalExtent.startSeconds - right.temporalExtent.startSeconds
    || left.temporalExtent.endSeconds - right.temporalExtent.endSeconds
    || left.id.localeCompare(right.id)
  );
  const groups: ObservedMusicalEvent[][] = [];
  let current: ObservedMusicalEvent[] = [];
  let currentEnd = Number.NEGATIVE_INFINITY;

  for (const event of ordered) {
    const gap = event.temporalExtent.startSeconds - currentEnd;
    if (current.length > 0 && gap > silenceThresholdSeconds) {
      groups.push(current);
      current = [];
      currentEnd = Number.NEGATIVE_INFINITY;
    }
    current.push(event);
    currentEnd = Math.max(currentEnd, event.temporalExtent.endSeconds);
  }
  if (current.length > 0) groups.push(current);
  return freezeArray(groups.map(group => freezeArray(group)));
}

export class SilenceSegmenter {
  readonly segmenterId = "mif:silence-segmenter";
  readonly version = "0.1.0";

  constructor(private readonly options: SilenceSegmenterOptions = {}) {}

  segmentDocument(document: MifDocument, context: SegmentationContext): SegmentationResult {
    const silenceThresholdSeconds = this.options.silenceThresholdSeconds ?? 1.0;
    const reuseAcceptedSegments = this.options.reuseAcceptedSegments ?? true;
    const minimumEventCount = this.options.minimumEventCount ?? 1;
    const segmentStatus = this.options.segmentStatus ?? "accepted";

    if (!Number.isFinite(silenceThresholdSeconds) || silenceThresholdSeconds < 0) {
      throw new Error("silenceThresholdSeconds must be a finite non-negative number");
    }
    if (!Number.isInteger(minimumEventCount) || minimumEventCount < 1) {
      throw new Error("minimumEventCount must be a positive integer");
    }

    const diagnostics: SegmentationDiagnostic[] = [];
    const eventById = new Map(document.observation.events.map(event => [event.id, event]));
    const sourceById = new Map(document.observation.sources.map(source => [source.id, source]));
    const acceptedSegments = document.observation.segments.filter(segment => segment.status === "accepted");
    const createdSegments: Segment[] = [];
    const reusedSegments: Segment[] = [];
    const derivations: Derivation[] = [];

    const parameters: ParameterValue[] = [
      {
        name: "silenceThresholdSeconds",
        value: silenceThresholdSeconds,
        origin: this.options.silenceThresholdSeconds === undefined ? "methodDefault" : "explicit",
        unit: "seconds"
      },
      {
        name: "boundaryRule",
        value: "split when next event onset minus current active end is strictly greater than threshold",
        origin: "methodDefault"
      },
      {
        name: "reuseAcceptedSegments",
        value: reuseAcceptedSegments,
        origin: this.options.reuseAcceptedSegments === undefined ? "methodDefault" : "explicit"
      },
      {
        name: "minimumEventCount",
        value: minimumEventCount,
        origin: this.options.minimumEventCount === undefined ? "methodDefault" : "explicit"
      },
      {
        name: "createdSegmentStatus",
        value: segmentStatus,
        origin: this.options.segmentStatus === undefined ? "methodDefault" : "explicit"
      }
    ];
    const provenance = createProcessingProvenanceBuilder({
      idFactory: context.idFactory,
      now: context.now,
      executionKind: "segmentation",
      methodId: this.segmenterId,
      methodVersion: this.version,
      methodLabel: "Source-sequence silence segmentation",
      methodDescription: "Splits each source-grounded event stream at inactivity gaps while preserving overlap and polyphony inside segments.",
      implementation: this.segmenterId,
      ...(context.responsibleAgentLabel === undefined ? {} : { responsibleAgentLabel: context.responsibleAgentLabel }),
      parameters
    });

    for (const sequence of document.observation.sourceSequences) {
      const sequenceEventIds = new Set(sequence.eventRefs.map(item => item.id));
      const existingForSequence = acceptedSegments.filter(segment =>
        segment.eventRefs.length > 0
        && segment.eventRefs.every(item => sequenceEventIds.has(item.id))
      );
      const coveredIds = new Set(existingForSequence.flatMap(segment => segment.eventRefs.map(item => item.id)));

      if (reuseAcceptedSegments && existingForSequence.length > 0 && sequence.eventRefs.every(item => coveredIds.has(item.id))) {
        reusedSegments.push(...existingForSequence);
        diagnostics.push(Object.freeze({
          severity: "info",
          code: "ACCEPTED_SEGMENTS_REUSED",
          message: `Reused ${existingForSequence.length} accepted segment(s) for ${sequence.label ?? sequence.id}`,
          entityId: sequence.id
        }));
        continue;
      }

      if (reuseAcceptedSegments && coveredIds.size > 0) {
        diagnostics.push(Object.freeze({
          severity: "warning",
          code: "PARTIAL_EXISTING_SEGMENT_COVERAGE",
          message: `Only uncovered events were segmented for ${sequence.label ?? sequence.id}`,
          entityId: sequence.id
        }));
        reusedSegments.push(...existingForSequence);
      }

      const events = sequence.eventRefs
        .filter(item => !coveredIds.has(item.id))
        .map(item => eventById.get(item.id))
        .filter((event): event is ObservedMusicalEvent => event !== undefined);

      if (events.length === 0) {
        if (sequence.eventRefs.length === 0) {
          diagnostics.push(Object.freeze({
            severity: "warning",
            code: "EMPTY_SOURCE_SEQUENCE",
            message: `No events available for ${sequence.label ?? sequence.id}`,
            entityId: sequence.id
          }));
        }
        continue;
      }

      const groups = segmentEventsBySilence(events, silenceThresholdSeconds);
      let contributionNumber = 0;
      for (const group of groups) {
        if (group.length < minimumEventCount) {
          diagnostics.push(Object.freeze({
            severity: "info",
            code: "SEGMENT_BELOW_MINIMUM_EVENT_COUNT",
            message: `Ignored ${group.length}-event group in ${sequence.label ?? sequence.id}`,
            entityId: sequence.id
          }));
          continue;
        }
        contributionNumber += 1;
        const startSeconds = Math.min(...group.map(event => event.temporalExtent.startSeconds));
        const endSeconds = Math.max(...group.map(event => event.temporalExtent.endSeconds));
        const segment: Segment = Object.freeze({
          id: context.idFactory.next("segment"),
          entityType: "mif:Segment",
          label: `${sourceLabel(sequence, sourceById)} contribution ${contributionNumber}`,
          observationSessionRef: sequence.observationSessionRef,
          eventRefs: freezeArray(group.map(reference)),
          temporalExtent: temporalExtent(startSeconds, endSeconds),
          status: segmentStatus
        });
        createdSegments.push(segment);
        derivations.push(provenance.derivation(
          reference(segment),
          freezeArray([reference(sequence), ...group.map(reference)]),
          "segmentedFrom",
          `${segment.label ?? segment.id} segmented from source events`
        ));
      }
    }

    const compareSegments = (left: Segment, right: Segment): number =>
      left.temporalExtent.startSeconds - right.temporalExtent.startSeconds
      || left.temporalExtent.endSeconds - right.temporalExtent.endSeconds
      || left.id.localeCompare(right.id);
    createdSegments.sort(compareSegments);
    reusedSegments.sort(compareSegments);
    const allSegments = freezeArray([...document.observation.segments, ...createdSegments].sort(compareSegments));
    const segmentsBySession = new Map<string, Segment[]>();
    for (const segment of allSegments) {
      const list = segmentsBySession.get(segment.observationSessionRef.id) ?? [];
      list.push(segment);
      segmentsBySession.set(segment.observationSessionRef.id, list);
    }
    const sessions: ObservationSession[] = document.observation.sessions.map(session => {
      const sessionSegments = segmentsBySession.get(session.id) ?? [];
      return Object.freeze({
        ...session,
        segmentRefs: freezeArray(sessionSegments.map(reference))
      });
    });
    const observation: ObservationModel = Object.freeze({
      ...document.observation,
      sessions: freezeArray(sessions),
      segments: allSegments
    });

    const inputRefs: EntityReference[] = [
      ...document.observation.sourceSequences.map(reference),
      ...document.observation.events.map(reference)
    ];
    const outputRefs: EntityReference[] = createdSegments.map(reference);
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
      observation,
      provenance: mergeProvenanceModels(document.provenance, provenanceModel)
    });

    return Object.freeze({
      document: updatedDocument,
      createdSegments: freezeArray(createdSegments),
      reusedSegments: freezeArray([...new Map(reusedSegments.map(segment => [segment.id, segment])).values()]),
      diagnostics: freezeArray(diagnostics)
    });
  }
}
