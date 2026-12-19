import { reference, temporalExtent } from "../../core/model.js";
import type { Derivation, ParameterValue } from "../../provenance/model.js";
import type { ObservationModel, ObservationSession, ObservedMusicalEvent, Source, SourceSequence, Trace } from "../model.js";
import { parseMidi } from "../midi/parser.js";
import type {
  AdapterDiagnostic,
  MidiBinaryResource,
  ObservationImportResult,
  SourceAdapter,
  SourceAdapterContext,
  TrackSourceMapping
} from "./model.js";
import { createImportProvenanceBuilder, freezeArray } from "./support.js";

export interface TwoTrackMidiInput {
  readonly resource: MidiBinaryResource;
  readonly trackMappings?: readonly TrackSourceMapping[];
}

export interface TwoTrackMidiAdapterOptions {
  readonly sessionLabel?: string;
  readonly includeUnmappedNoteTracks?: boolean;
}

function makeTrace(context: SourceAdapterContext, resource: MidiBinaryResource): Trace {
  return Object.freeze({
    id: context.idFactory.next("trace"),
    entityType: "mif:Trace",
    label: resource.name,
    format: "audio/midi",
    ...(resource.location === undefined ? {} : { location: resource.location }),
    ...(resource.checksum === undefined ? {} : { checksum: resource.checksum })
  });
}

function automaticMappings(parsed: ReturnType<typeof parseMidi>): readonly TrackSourceMapping[] {
  const noteTracks = parsed.tracks.filter(track => track.notes.length > 0);
  // Preserve the established first-two defaults, but never silently discard
  // additional note-bearing tracks. Their roles remain explicitly unknown until mapped.
  return Object.freeze(noteTracks.map((track, index): TrackSourceMapping => Object.freeze({
    trackIndex: track.index,
    sourceKind: index === 0 ? "humanInput" : index === 1 ? "generatedOutput" : "unknown",
    label: track.name || (index === 0 ? "Player" : index === 1 ? "Partner" : `Track ${track.index + 1}`)
  })));
}

export class TwoTrackMidiAdapter implements SourceAdapter<TwoTrackMidiInput> {
  readonly adapterId = "mif:two-track-midi-adapter";
  readonly version = "0.2.0";

  constructor(private readonly options: TwoTrackMidiAdapterOptions = {}) {}

  import(input: TwoTrackMidiInput, context: SourceAdapterContext): ObservationImportResult {
    const parsed = parseMidi(input.resource.bytes);
    const diagnostics: AdapterDiagnostic[] = parsed.diagnostics.map(diagnostic => Object.freeze({
      severity: diagnostic.severity,
      code: diagnostic.code,
      message: diagnostic.message,
      resourceName: input.resource.name,
      ...(diagnostic.trackIndex === undefined ? {} : { trackIndex: diagnostic.trackIndex })
    }));
    const explicitMappings = input.trackMappings !== undefined;
    const mappings = input.trackMappings ?? automaticMappings(parsed);
    if (mappings.length < 2) {
      diagnostics.push(Object.freeze({ severity: "warning", code: "TWO_TRACK_MAPPING_INCOMPLETE", message: `Only ${mappings.length} note-bearing track mapping(s) available`, resourceName: input.resource.name }));
    }
    const duplicateIndices = mappings.filter((mapping, index) => mappings.findIndex(item => item.trackIndex === mapping.trackIndex) !== index);
    if (duplicateIndices.length > 0) throw new Error("Each MIDI track may be mapped to at most one Source");
    for (const mapping of mappings) {
      if (!parsed.tracks.some(track => track.index === mapping.trackIndex)) throw new Error(`Track mapping refers to missing track ${mapping.trackIndex}`);
    }

    const includeUnmapped = this.options.includeUnmappedNoteTracks ?? false;
    const effectiveMappings: TrackSourceMapping[] = [...mappings];
    if (includeUnmapped) {
      for (const track of parsed.tracks.filter(candidate => candidate.notes.length > 0)) {
        if (!effectiveMappings.some(mapping => mapping.trackIndex === track.index)) {
          effectiveMappings.push(Object.freeze({ trackIndex: track.index, sourceKind: "unknown", label: track.name || `Track ${track.index + 1}` }));
        }
      }
    } else {
      for (const track of parsed.tracks.filter(candidate => candidate.notes.length > 0)) {
        if (!effectiveMappings.some(mapping => mapping.trackIndex === track.index)) {
          diagnostics.push(Object.freeze({ severity: "info", code: "TWO_TRACK_NOTE_TRACK_IGNORED", message: `Note-bearing track ${track.index} was not mapped and was not imported`, resourceName: input.resource.name, trackIndex: track.index }));
        }
      }
    }
    effectiveMappings.sort((left, right) => left.trackIndex - right.trackIndex);

    const parameters: ParameterValue[] = [
      { name: "trackMappingPolicy", value: explicitMappings ? "explicit" : "all note-bearing tracks; first two conventional roles, remaining unknown", origin: explicitMappings ? "explicit" : "methodDefault" },
      { name: "includeUnmappedNoteTracks", value: includeUnmapped, origin: this.options.includeUnmappedNoteTracks === undefined ? "methodDefault" : "explicit" },
      { name: "segmentationPolicy", value: "none; track boundaries create SourceSequences only", origin: "methodDefault" }
    ];
    const provenance = createImportProvenanceBuilder({
      idFactory: context.idFactory,
      now: context.now,
      adapterId: this.adapterId,
      adapterVersion: this.version,
      methodDescription: "Imports selected note-bearing tracks from one Standard MIDI File as Sources and SourceSequences without inferring turns or interaction roles beyond the declared mapping.",
      ...(context.responsibleAgentLabel === undefined ? {} : { responsibleAgentLabel: context.responsibleAgentLabel }),
      parameters
    });

    const trace = makeTrace(context, input.resource);
    const sessionId = context.idFactory.next("observation-session");
    const sessionRef = Object.freeze({ id: sessionId, entityType: "mif:ObservationSession" as const });
    const sources: Source[] = [];
    const events: ObservedMusicalEvent[] = [];
    const sourceSequences: SourceSequence[] = [];
    const derivations: Derivation[] = [];

    for (const mapping of effectiveMappings) {
      const track = parsed.tracks.find(candidate => candidate.index === mapping.trackIndex);
      if (!track) continue;
      const source: Source = Object.freeze({
        id: context.idFactory.next("source"),
        entityType: "mif:Source",
        label: mapping.label,
        sourceKind: mapping.sourceKind,
        traceRefs: freezeArray([reference(trace)]),
        metadata: Object.freeze({
          ...(mapping.metadata ?? {}),
          trackIndex: track.index,
          ...(track.name === undefined ? {} : { trackName: track.name }),
          ...(mapping.sourceKey === undefined ? {} : { sourceKey: mapping.sourceKey })
        })
      });
      sources.push(source);
      const trackEvents = track.notes.map((note, noteIndex): ObservedMusicalEvent => Object.freeze({
        id: context.idFactory.next("observed-event"),
        entityType: "mif:ObservedMusicalEvent",
        label: `${mapping.label} note ${noteIndex + 1}`,
        sourceRef: reference(source),
        temporalExtent: temporalExtent(note.startSeconds, note.endSeconds),
        pitch: note.pitch,
        velocity: note.velocity,
        channel: note.channel,
        sourceLocator: `file=${input.resource.name};track=${track.index};startTicks=${note.startTicks};endTicks=${note.endTicks}`
      }));
      events.push(...trackEvents);
      const sequence: SourceSequence = Object.freeze({
        id: context.idFactory.next("source-sequence"),
        entityType: "mif:SourceSequence",
        label: `${mapping.label} track source sequence`,
        observationSessionRef: sessionRef,
        sourceRef: reference(source),
        eventRefs: freezeArray(trackEvents.map(reference)),
        temporalExtent: temporalExtent(0, track.endSeconds),
        sourceOrder: track.index + 1,
        correlationId: `${input.resource.name}#track-${track.index}`
      });
      sourceSequences.push(sequence);
      derivations.push(provenance.derivation(reference(source), freezeArray([reference(trace)]), "decodedFrom", `${mapping.label} Source decoded from MIDI track ${track.index}`));
      for (const event of trackEvents) derivations.push(provenance.derivation(reference(event), freezeArray([reference(trace)]), "decodedFrom", `${mapping.label} MIDI note decoded from track ${track.index}`));
      derivations.push(provenance.derivation(reference(sequence), trackEvents.length > 0 ? freezeArray(trackEvents.map(reference)) : freezeArray([reference(trace)]), "selectedFrom", `Track ${track.index} represented as one SourceSequence`));
    }

    const session: ObservationSession = Object.freeze({
      id: sessionId,
      entityType: "mif:ObservationSession",
      label: this.options.sessionLabel ?? "Two-track MIDI observation session",
      traceRefs: freezeArray([reference(trace)]),
      sourceRefs: freezeArray(sources.map(reference)),
      observedEventRefs: freezeArray(events.map(reference)),
      sourceSequenceRefs: freezeArray(sourceSequences.map(reference)),
      segmentRefs: freezeArray([]),
      temporalExtent: temporalExtent(0, Math.max(0, ...sourceSequences.map(sequence => sequence.temporalExtent.endSeconds)))
    });
    derivations.push(provenance.derivation(reference(session), freezeArray([reference(trace)]), "importedFrom", "Observation session imported from a multi-track MIDI trace"));

    const observation: ObservationModel = Object.freeze({
      traces: freezeArray([trace]),
      sources: freezeArray(sources),
      sessions: freezeArray([session]),
      events: freezeArray(events),
      sourceSequences: freezeArray(sourceSequences),
      segments: freezeArray([])
    });
    const execution = provenance.execution(freezeArray([reference(trace)]), freezeArray([
      ...sources.map(reference),
      reference(session),
      ...events.map(reference),
      ...sourceSequences.map(reference)
    ]));

    return Object.freeze({ observation, provenance: provenance.model(execution, derivations), diagnostics: freezeArray(diagnostics) });
  }
}
