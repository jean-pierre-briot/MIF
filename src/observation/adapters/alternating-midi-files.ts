import type { IdFactory } from "../../core/id.js";
import { reference, temporalExtent } from "../../core/model.js";
import type { Derivation, ParameterValue } from "../../provenance/model.js";
import type {
  ObservationModel,
  ObservationSession,
  ObservedMusicalEvent,
  Segment,
  Source,
  SourceKind,
  SourceSequence,
  Trace
} from "../model.js";
import { parseMidi } from "../midi/parser.js";
import type { AdapterDiagnostic, MidiBinaryResource, ObservationImportResult, SourceAdapter, SourceAdapterContext } from "./model.js";
import { createImportProvenanceBuilder, freezeArray, naturalCompare } from "./support.js";

export type AlternatingFileRole = "human" | "partner" | "unknown";

export interface AlternatingMidiFilesInput {
  readonly resources: readonly MidiBinaryResource[];
}

export interface AlternatingMidiFilesAdapterOptions {
  readonly sessionLabel?: string;
  readonly interSequenceGapSeconds?: number;
  readonly createAcceptedSegments?: boolean;
  readonly roleResolver?: (resource: MidiBinaryResource, orderedIndex: number) => AlternatingFileRole;
  readonly humanSourceLabel?: string;
  readonly partnerSourceLabel?: string;
}

interface ParsedResource {
  readonly resource: MidiBinaryResource;
  readonly trace: Trace;
  readonly role: AlternatingFileRole;
  readonly sourceKind: SourceKind;
  readonly parsed: ReturnType<typeof parseMidi>;
}

function defaultRoleResolver(resource: MidiBinaryResource): AlternatingFileRole {
  const name = resource.name.toLowerCase();
  if (name.includes("generated") || name.includes("continuator") || name.includes("output")) return "partner";
  if (name.includes("input") || name.includes("player") || name.includes("human")) return "human";
  return "unknown";
}

function sourceKindForRole(role: AlternatingFileRole): SourceKind {
  if (role === "human") return "humanInput";
  if (role === "partner") return "generatedOutput";
  return "unknown";
}

function makeTrace(idFactory: IdFactory, resource: MidiBinaryResource): Trace {
  return Object.freeze({
    id: idFactory.next("trace"),
    entityType: "mif:Trace",
    label: resource.name,
    format: "audio/midi",
    ...(resource.location === undefined ? {} : { location: resource.location }),
    ...(resource.checksum === undefined ? {} : { checksum: resource.checksum })
  });
}

export class AlternatingMidiFilesAdapter implements SourceAdapter<AlternatingMidiFilesInput> {
  readonly adapterId = "mif:alternating-midi-files-adapter";
  readonly version = "0.1.0";

  constructor(private readonly options: AlternatingMidiFilesAdapterOptions = {}) {}

  import(input: AlternatingMidiFilesInput, context: SourceAdapterContext): ObservationImportResult {
    if (input.resources.length === 0) throw new Error("Alternating MIDI import requires at least one resource");
    const interSequenceGapSeconds = this.options.interSequenceGapSeconds ?? 0;
    if (!Number.isFinite(interSequenceGapSeconds) || interSequenceGapSeconds < 0) {
      throw new Error("interSequenceGapSeconds must be a finite non-negative number");
    }
    const createAcceptedSegments = this.options.createAcceptedSegments ?? true;
    const roleResolver = this.options.roleResolver ?? defaultRoleResolver;
    const orderedResources = [...input.resources].sort((left, right) => naturalCompare(left.name, right.name));
    const diagnostics: AdapterDiagnostic[] = [];
    const parsedResources: ParsedResource[] = orderedResources.map((resource, index) => {
      const parsed = parseMidi(resource.bytes);
      for (const diagnostic of parsed.diagnostics) {
        diagnostics.push(Object.freeze({
          severity: diagnostic.severity,
          code: diagnostic.code,
          message: diagnostic.message,
          resourceName: resource.name,
          ...(diagnostic.trackIndex === undefined ? {} : { trackIndex: diagnostic.trackIndex })
        }));
      }
      const role = roleResolver(resource, index);
      if (role === "unknown") {
        diagnostics.push(Object.freeze({ severity: "warning", code: "ALTERNATING_ROLE_UNKNOWN", message: `Could not infer source role from ${resource.name}`, resourceName: resource.name }));
      }
      return Object.freeze({ resource, trace: makeTrace(context.idFactory, resource), role, sourceKind: sourceKindForRole(role), parsed });
    });

    const roles = [...new Set(parsedResources.map(item => item.role))];
    const sources: Source[] = roles.map(role => {
      const matching = parsedResources.filter(item => item.role === role);
      const label = role === "human"
        ? (this.options.humanSourceLabel ?? "Human MIDI input")
        : role === "partner"
          ? (this.options.partnerSourceLabel ?? "Partner MIDI output")
          : "Unclassified MIDI source";
      return Object.freeze({
        id: context.idFactory.next("source"),
        entityType: "mif:Source",
        label,
        sourceKind: sourceKindForRole(role),
        traceRefs: freezeArray(matching.map(item => reference(item.trace))),
        metadata: Object.freeze({ adapterRole: role })
      });
    });
    const sourceByRole = new Map(roles.map((role, index) => [role, sources[index] as Source]));

    const events: ObservedMusicalEvent[] = [];
    const sourceSequences: SourceSequence[] = [];
    const segments: Segment[] = [];
    const derivations: Derivation[] = [];
    const sessionId = context.idFactory.next("observation-session");
    const sessionRef = Object.freeze({ id: sessionId, entityType: "mif:ObservationSession" as const });
    let timelineOffset = 0;

    const parameters: ParameterValue[] = [
      { name: "orderingPolicy", value: "natural filename order", origin: "methodDefault" },
      { name: "timelinePolicy", value: "concatenate file-local timelines", origin: "methodDefault" },
      { name: "interSequenceGapSeconds", value: interSequenceGapSeconds, origin: this.options.interSequenceGapSeconds === undefined ? "methodDefault" : "explicit", unit: "seconds" },
      { name: "createAcceptedSegments", value: createAcceptedSegments, origin: this.options.createAcceptedSegments === undefined ? "methodDefault" : "explicit" }
    ];
    const provenance = createImportProvenanceBuilder({
      idFactory: context.idFactory,
      now: context.now,
      adapterId: this.adapterId,
      adapterVersion: this.version,
      methodDescription: "Imports naturally ordered MIDI files as source-grounded contribution sequences on a synthetic concatenated session timeline.",
      ...(context.responsibleAgentLabel === undefined ? {} : { responsibleAgentLabel: context.responsibleAgentLabel }),
      parameters
    });

    parsedResources.forEach((item, orderedIndex) => {
      const source = sourceByRole.get(item.role);
      if (!source) throw new Error(`Internal error: no Source for role ${item.role}`);
      const flattenedNotes = item.parsed.tracks.flatMap(track => track.notes).sort((left, right) => left.startSeconds - right.startSeconds || left.pitch - right.pitch || left.channel - right.channel);
      const fileEvents = flattenedNotes.map((note, noteIndex): ObservedMusicalEvent => Object.freeze({
        id: context.idFactory.next("observed-event"),
        entityType: "mif:ObservedMusicalEvent",
        label: `${item.resource.name} note ${noteIndex + 1}`,
        sourceRef: reference(source),
        temporalExtent: temporalExtent(timelineOffset + note.startSeconds, timelineOffset + note.endSeconds),
        pitch: note.pitch,
        velocity: note.velocity,
        channel: note.channel,
        sourceLocator: `file=${item.resource.name};track=${note.trackIndex};startTicks=${note.startTicks};endTicks=${note.endTicks}`
      }));
      events.push(...fileEvents);
      const endSeconds = timelineOffset + item.parsed.durationSeconds;
      const sequence: SourceSequence = Object.freeze({
        id: context.idFactory.next("source-sequence"),
        entityType: "mif:SourceSequence",
        label: `${item.resource.name} source sequence`,
        observationSessionRef: sessionRef,
        sourceRef: reference(source),
        eventRefs: freezeArray(fileEvents.map(reference)),
        temporalExtent: temporalExtent(timelineOffset, endSeconds),
        sourceOrder: orderedIndex + 1,
        correlationId: item.resource.name
      });
      sourceSequences.push(sequence);
      if (createAcceptedSegments) {
        segments.push(Object.freeze({
          id: context.idFactory.next("segment"),
          entityType: "mif:Segment",
          label: `${item.resource.name} imported boundary segment`,
          observationSessionRef: sessionRef,
          eventRefs: freezeArray(fileEvents.map(reference)),
          temporalExtent: sequence.temporalExtent,
          status: "accepted"
        }));
      }
      timelineOffset = endSeconds + (orderedIndex < parsedResources.length - 1 ? interSequenceGapSeconds : 0);
    });

    const traces = parsedResources.map(item => item.trace);
    const sessionEnd = Math.max(0, ...sourceSequences.map(sequence => sequence.temporalExtent.endSeconds));
    const session: ObservationSession = Object.freeze({
      id: sessionId,
      entityType: "mif:ObservationSession",
      label: this.options.sessionLabel ?? "Alternating MIDI files observation session",
      traceRefs: freezeArray(traces.map(reference)),
      sourceRefs: freezeArray(sources.map(reference)),
      observedEventRefs: freezeArray(events.map(reference)),
      sourceSequenceRefs: freezeArray(sourceSequences.map(reference)),
      segmentRefs: freezeArray(segments.map(reference)),
      temporalExtent: temporalExtent(0, sessionEnd)
    });

    for (const source of sources) {
      derivations.push(provenance.derivation(reference(source), source.traceRefs, "decodedFrom", `${source.label ?? source.id} decoded from MIDI traces`));
    }
    parsedResources.forEach((item, index) => {
      const sequence = sourceSequences[index];
      if (!sequence) return;
      const fileEvents = sequence.eventRefs;
      for (const eventRef of fileEvents) {
        derivations.push(provenance.derivation(eventRef, freezeArray([reference(item.trace)]), "decodedFrom", `MIDI note decoded from ${item.resource.name}`));
      }
      derivations.push(provenance.derivation(reference(sequence), fileEvents.length > 0 ? fileEvents : freezeArray([reference(item.trace)]), "selectedFrom", `${item.resource.name} preserved as one source sequence`));
      const segment = segments[index];
      if (segment) derivations.push(provenance.derivation(reference(segment), freezeArray([reference(sequence)]), "segmentedFrom", `${item.resource.name} boundary preserved as an accepted Segment`));
    });
    derivations.push(provenance.derivation(reference(session), freezeArray(traces.map(reference)), "importedFrom", "Observation session imported from alternating MIDI files"));

    const observation: ObservationModel = Object.freeze({
      traces: freezeArray(traces),
      sources: freezeArray(sources),
      sessions: freezeArray([session]),
      events: freezeArray(events),
      sourceSequences: freezeArray(sourceSequences),
      segments: freezeArray(segments)
    });
    const execution = provenance.execution(freezeArray(traces.map(reference)), freezeArray([
      ...sources.map(reference),
      reference(session),
      ...events.map(reference),
      ...sourceSequences.map(reference),
      ...segments.map(reference)
    ]));

    return Object.freeze({ observation, provenance: provenance.model(execution, derivations), diagnostics: freezeArray(diagnostics) });
  }
}
