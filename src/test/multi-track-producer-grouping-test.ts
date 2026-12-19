import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { note, standardMidiFile, tempo, trackName } from "../examples/synthetic-midi.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { analyseWorkspaceSession } from "../workspace/session-workspace.js";
import { assert, assertEqual } from "./assert.js";

const midi = standardMidiFile(1, 480, [
  { events: [tempo(0, 500_000)], endTick: 3360 },
  { events: [trackName(0, "Deluxe Classic"), ...note(0, 60, 100, 0, 240)], endTick: 3360 },
  { events: [trackName(0, "Deluxe Classic"), ...note(0, 64, 98, 960, 1200)], endTick: 3360 },
  { events: [trackName(0, "Deluxe Classic"), ...note(0, 67, 96, 1920, 2160)], endTick: 3360 },
  { events: [trackName(0, "Deluxe Classic"), ...note(1, 65, 90, 480, 720)], endTick: 3360 },
  { events: [trackName(0, "Deluxe Classic"), ...note(1, 69, 86, 1440, 1680)], endTick: 3360 },
  { events: [trackName(0, "Deluxe Classic"), ...note(1, 72, 84, 2400, 2640)], endTick: 3360 }
]);
const ids = new SequentialIdFactory("producer-groups");
const now = () => "2026-12-02T12:00:00.000Z";
const mappings = [1,2,3,4,5,6].map(index => ({
  trackIndex: index,
  sourceKind: index <= 3 ? "humanInput" as const : "generatedOutput" as const,
  label: index <= 3 ? "Player" : "Continuator",
  metadata: { producerKey: index <= 3 ? "player" : "continuator" }
}));
const imported = new TwoTrackMidiAdapter().import({resource: {name: "synthetic-multitrack.mid", bytes: midi}, trackMappings: mappings}, {idFactory: ids, now});
assertEqual(imported.observation.sources.length, 6, "6 distinct trace Sources remain auditable");
assertEqual(imported.observation.events.length, 6, "no note is lost in grouping");
const doc = createObservationImportDocument({idFactory: ids, importResult: imported, prototypeVersion: "0.4.0-alpha.7", createdAt: now()});
const segmented = new SilenceSegmenter({silenceThresholdSeconds: 0.4}).segmentDocument(doc,{idFactory: ids, now});
const reconstruction = new SegmentInteractionReconstructor().reconstructDocument(segmented.document,{idFactory: ids, now});
const result = reconstruction.document;
assertEqual(result.interaction.participants.length, 2, "six Sources map to two declared musical participants");
assertEqual(result.interaction.sequences.length, 6, "all six track contributions remain distinct");
assertEqual(new Set(result.interaction.participantAttributions.flatMap(a => a.participantRefs.map(p => p.id))).size, 2,
  "attributions reference the two shared Participants");
assertEqual(result.interaction.roleAssignments.length, 2, "one role per actual producer");
assert(validateMifDocument(result).valid, "MIF document remains valid with grouped producer identity");
// Backward compatibility: no producerKey means one Participant per Source.
const idsLegacy = new SequentialIdFactory("no-explicit-groups");
const legacyImport = new TwoTrackMidiAdapter().import({resource: {name: "legacy.mid", bytes: midi}, trackMappings: mappings.map(item => ({trackIndex: item.trackIndex, label: item.label, sourceKind: item.sourceKind}))}, {idFactory: idsLegacy, now});
const legacyDoc = createObservationImportDocument({idFactory: idsLegacy, importResult: legacyImport, prototypeVersion: "0.4.0-alpha.7", createdAt: now()});
const legacySegments = new SilenceSegmenter({silenceThresholdSeconds:0.4}).segmentDocument(legacyDoc,{idFactory: idsLegacy, now});
const legacyReconstruction = new SegmentInteractionReconstructor().reconstructDocument(legacySegments.document,{idFactory: idsLegacy, now});
assertEqual(legacyReconstruction.document.interaction.participants.length,6, "legacy Source-to-Participant mapping is unchanged");
assert(validateMifDocument(legacyReconstruction.document).valid,"legacy document is valid");
const fullSession = analyseWorkspaceSession({
  mode: "two-track", sessionName: "Synthetic multi-track grouping", profile: "continuator",
  silenceThresholdSeconds: 0.4, files: [{name: "synthetic-multitrack.mid", bytes: midi}],
  trackMappings: mappings.map(item => ({
    trackIndex: item.trackIndex, label: item.label, sourceKind: item.sourceKind,
    producerKey: item.metadata.producerKey
  }))
}, `/tmp/mif-producer-grouping-${Date.now()}`, now);
assertEqual(fullSession.summary.observedEvents, 6, "workspace preserves every note");
assertEqual(fullSession.summary.interactionSequences, 6, "workspace preserves all segmented contributions");
assertEqual(fullSession.manifest.trackMappings?.length, 6, "manifest records all original track mappings");
const workspaceDoc = JSON.parse(fullSession.documentJson);
assertEqual(workspaceDoc.observation.sources.length, 6, "workspace keeps six Sources");
assertEqual(workspaceDoc.interaction.participants.length, 2, "workspace groups two producers");
assert(validateMifDocument(workspaceDoc).valid, "full workspace document validates");
console.log("multi-track-producer-grouping-test: PASS");
