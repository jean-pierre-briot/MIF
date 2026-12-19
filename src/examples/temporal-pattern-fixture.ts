import { SequentialIdFactory } from "../core/id.js";
import { reference, temporalExtent } from "../core/model.js";
import { createObservationImportDocument } from "../document/import-document.js";
import type { MifDocument } from "../document/model.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import type { ObservationImportResult } from "../observation/adapters/model.js";
import type { ObservationSession, ObservedMusicalEvent, Segment, Source, SourceSequence, Trace } from "../observation/model.js";

/** Four purely synthetic notes, with the same temporal structure as the user-selected episode. */
export function buildTemporalPatternFixture(options: { readonly unknownProducers?: boolean; readonly epsilon?: number } = {}): MifDocument {
  const ids = new SequentialIdFactory("pattern-fixture");
  const now = "2026-10-23T16:00:00.000Z";
  const times: readonly (readonly [number, number])[] = [
    [79.4125, 91.28229166666667],
    [92.446875, 96.63229166666667],
    [96.22604166666667, 102.51979166666668],
    [105.66041666666668, 107.26354166666667]
  ];
  const trace: Trace = { id: ids.next("trace"), entityType: "mif:Trace", label: "Synthetic four-part episode", format: "synthetic" };
  const sourceTypes = options.unknownProducers ? ["unknown", "unknown"] as const : ["humanInput", "generatedOutput"] as const;
  const sources: readonly Source[] = Object.freeze(sourceTypes.map((kind, i) => Object.freeze({
    id: ids.next("source"), entityType: "mif:Source" as const,
    label: i === 0 ? "Human keyboard" : "System keyboard", sourceKind: kind,
    traceRefs: Object.freeze([reference(trace)])
  })));
  const obsRef = { id: ids.next("observation-session"), entityType: "mif:ObservationSession" as const };
  const events: readonly ObservedMusicalEvent[] = Object.freeze(times.map(([start,end],i) => Object.freeze({
    id: ids.next("event"), entityType: "mif:ObservedMusicalEvent" as const, label: `Synthetic phrase ${i + 1}`,
    sourceRef: reference(sources[i === 2 ? 1 : 0]!), temporalExtent: temporalExtent(start,end), pitch: 60+i*2, velocity: 80
  })));
  const sourceSequences: readonly SourceSequence[] = Object.freeze(events.map((event,i) => Object.freeze({
    id: ids.next("source-sequence"), entityType: "mif:SourceSequence" as const,
    observationSessionRef: obsRef, sourceRef: event.sourceRef,
    eventRefs: Object.freeze([reference(event)]), temporalExtent: event.temporalExtent, sourceOrder: i+1
  })));
  const segments: readonly Segment[] = Object.freeze(events.map(event => Object.freeze({
    id: ids.next("segment"), entityType: "mif:Segment" as const, observationSessionRef: obsRef,
    eventRefs: Object.freeze([reference(event)]), temporalExtent: event.temporalExtent, status: "accepted" as const
  })));
  const observationSession: ObservationSession = {
    id: obsRef.id, entityType: "mif:ObservationSession", label: "Synthetic temporal configuration",
    traceRefs: [reference(trace)], sourceRefs: sources.map(reference),
    observedEventRefs: events.map(reference), sourceSequenceRefs: sourceSequences.map(reference),
    segmentRefs: segments.map(reference), temporalExtent: temporalExtent(times[0]![0],times[3]![1])
  };
  const imported: ObservationImportResult = {
    observation: { traces: [trace], sources, sessions: [observationSession], events, sourceSequences, segments },
    provenance: { responsibleAgents: [], methods: [], methodVersions: [], parameterSets: [], executions: [], derivations: [] },
    diagnostics: []
  };
  const base = createObservationImportDocument({ idFactory: ids, importResult: imported,
    prototypeVersion: "0.4.0-alpha.7", createdAt: now, label: "Synthetic temporal situation fixture" });
  return new SegmentInteractionReconstructor({relationEpsilonSeconds: options.epsilon ?? 1e-6})
    .reconstructDocument(base, {idFactory: ids, now: () => now}).document;
}
