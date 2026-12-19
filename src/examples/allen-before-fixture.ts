import { SequentialIdFactory } from "../core/id.js";
import { reference, temporalExtent } from "../core/model.js";
import { createObservationImportDocument } from "../document/import-document.js";
import type { MifDocument } from "../document/model.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import type { ObservationImportResult } from "../observation/adapters/model.js";
import type { ObservationSession, ObservedMusicalEvent, Segment, Source, SourceSequence, Trace } from "../observation/model.js";

/** Two synthetic single-note source segments; no actual patient or MIDI recording. */
export function buildAllenBeforeFixture(options: {
  readonly firstStart?: number;
  readonly firstEnd?: number;
  readonly secondStart?: number;
  readonly secondEnd?: number;
  readonly epsilon?: number;
} = {}): MifDocument {
  const ids = new SequentialIdFactory("allen-why");
  const now = "2026-10-22T16:00:00.000Z";
  const firstStart = options.firstStart ?? 0;
  const firstEnd = options.firstEnd ?? 2;
  const secondStart = options.secondStart ?? 3;
  const secondEnd = options.secondEnd ?? 5;
  const epsilon = options.epsilon ?? 1e-6;
  const trace: Trace = Object.freeze({ id: ids.next("trace"), entityType: "mif:Trace", label: "Synthetic observation", format: "synthetic" });
  const sources: readonly Source[] = Object.freeze([
    { id: ids.next("source"), entityType: "mif:Source", label: "Agent A", sourceKind: "humanInput", traceRefs: Object.freeze([reference(trace)]) },
    { id: ids.next("source"), entityType: "mif:Source", label: "Agent B", sourceKind: "generatedOutput", traceRefs: Object.freeze([reference(trace)]) }
  ]);
  const obsRef = Object.freeze({ id: ids.next("observation-session"), entityType: "mif:ObservationSession" as const });
  const events: readonly ObservedMusicalEvent[] = Object.freeze([
    { id: ids.next("event"), entityType: "mif:ObservedMusicalEvent", label: "A", sourceRef: reference(sources[0]!), temporalExtent: temporalExtent(firstStart, firstEnd), pitch: 60, velocity: 80 },
    { id: ids.next("event"), entityType: "mif:ObservedMusicalEvent", label: "B", sourceRef: reference(sources[1]!), temporalExtent: temporalExtent(secondStart, secondEnd), pitch: 64, velocity: 80 }
  ]);
  const sourceSequences: readonly SourceSequence[] = Object.freeze(events.map((event, i) => Object.freeze({
    id: ids.next("source-sequence"), entityType: "mif:SourceSequence" as const,
    observationSessionRef: obsRef, sourceRef: reference(sources[i]!),
    eventRefs: Object.freeze([reference(event)]), temporalExtent: event.temporalExtent, sourceOrder: i + 1
  })));
  const segments: readonly Segment[] = Object.freeze(events.map(event => Object.freeze({
    id: ids.next("segment"), entityType: "mif:Segment" as const, observationSessionRef: obsRef,
    eventRefs: Object.freeze([reference(event)]), temporalExtent: event.temporalExtent, status: "accepted" as const
  })));
  const observationSession: ObservationSession = Object.freeze({
    id: obsRef.id, entityType: "mif:ObservationSession", label: "Synthetic Allen before case",
    traceRefs: Object.freeze([reference(trace)]), sourceRefs: Object.freeze(sources.map(reference)),
    observedEventRefs: Object.freeze(events.map(reference)), sourceSequenceRefs: Object.freeze(sourceSequences.map(reference)),
    segmentRefs: Object.freeze(segments.map(reference)), temporalExtent: temporalExtent(Math.min(firstStart, secondStart), Math.max(firstEnd, secondEnd))
  });
  const importResult: ObservationImportResult = Object.freeze({
    observation: Object.freeze({ traces: [trace], sources, sessions: [observationSession], events, sourceSequences, segments }),
    provenance: Object.freeze({ responsibleAgents: [], methods: [], methodVersions: [], parameterSets: [], executions: [], derivations: [] }),
    diagnostics: []
  });
  const base = createObservationImportDocument({
    idFactory: ids, importResult, prototypeVersion: "0.4.0-alpha.7", createdAt: now,
    label: "Hand-worked synthetic interval example"
  });
  return new SegmentInteractionReconstructor({ relationEpsilonSeconds: epsilon }).reconstructDocument(base, { idFactory: ids, now: () => now }).document;
}
