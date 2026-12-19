import { readFileSync } from "node:fs";
import { SequentialIdFactory } from "../core/id.js";
import { threeTrackInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { analyseWorkspaceSession, inspectWorkspaceMidi } from "../workspace/session-workspace.js";
import { projectInteractionTimeline } from "../workspace/interaction-timeline.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const file = Object.freeze({ name: "three-producers.mid", relativePath: "three-producers.mid", bytes: threeTrackInteractionFixture() });
const inspection = inspectWorkspaceMidi(file);
assertEqual(inspection.tracks.filter(item => item.noteCount > 0).length, 3,
  "three note-bearing Logic tracks are visible before mapping");
const automatic = new TwoTrackMidiAdapter().import({ resource: file }, {
  idFactory: new SequentialIdFactory("automatic-three"), now: () => "2026-10-25T13:00:00Z"
});
assertEqual(automatic.observation.sources.length, 3, "automatic MIDI import keeps all note-bearing tracks");
assertEqual(automatic.observation.sources[2]?.sourceKind, "unknown",
  "an additional source does not gain an invented participant kind");
assert(!automatic.diagnostics.some(item => item.code === "TWO_TRACK_NOTE_TRACK_IGNORED"),
  "an extra recorded track is never silently discarded");

const analysis = analyseWorkspaceSession({
  mode: "two-track", sessionName: "Three participants", profile: "continuator",
  silenceThresholdSeconds: 0.3, files: [file],
  trackMappings: [
    { trackIndex: 1, sourceKind: "humanInput", label: "Player" },
    { trackIndex: 2, sourceKind: "generatedOutput", label: "Continuator" },
    { trackIndex: 3, sourceKind: "humanInput", label: "Second keyboard" }
  ]
}, `/tmp/mif-three-producers-${Date.now()}`, () => "2026-10-25T13:00:00.000Z");
assertEqual(analysis.summary.sources, 3, "all three named Sources are imported");
assertEqual(analysis.summary.participants, 3, "all three Sources become distinct reconstructed Participants");
assertEqual(analysis.summary.observedEvents, 6, "notes from each of the three tracks survive import");
assert(analysis.summary.interactionSequences >= 3, "all producers contribute reconstructed interaction sequences");
assertEqual(analysis.manifest.trackMappings?.length, 3, "three explicit MIDI mappings are persisted for audit");
assert(validateMifDocument(JSON.parse(analysis.documentJson)).valid,
  "the three-participant scientific document validates");
const timeline = projectInteractionTimeline(JSON.parse(analysis.documentJson), "sha256:three-producers");
assertEqual(timeline.agents.length, 3, "timeline has three agent lanes");
assertEqual(new Set(timeline.sequences.map(item => item.agentLabel)).size, 3, "the three producer labels remain separate");
assert(timeline.agents.some(item => item.label === "Second keyboard"), "third keyboard is labeled in the timeline");

// Changing only the reconstruction profile must not change the imported source count.
const generic = analyseWorkspaceSession({
  mode: "two-track", sessionName: "Three participants generic", profile: "generic",
  silenceThresholdSeconds: 0.3, files: [file],
  trackMappings: [
    { trackIndex: 1, sourceKind: "humanInput", label: "Player" },
    { trackIndex: 2, sourceKind: "generatedOutput", label: "Continuator" },
    { trackIndex: 3, sourceKind: "humanInput", label: "Second keyboard" }
  ]
}, `/tmp/mif-three-producers-generic-${Date.now()}`, () => "2026-10-25T13:00:00.000Z");
assertEqual(generic.summary.sources, 3, "Generic and Continuator profiles import the same three MIDI Sources");
assertEqual(generic.summary.participants, 3, "Generic profile also creates three Participants");

const html = readFileSync("web/metrics-report.html", "utf8");
for (const token of ["trackMappingRows", "selectedTrackMappings", "track-map-kind", "track-map-label", "track-map-include"]) {
  assert(html.includes(token), `multi-track Workspace editor supports ${token}`);
}
assert(!html.includes('id="playerTrack"') && !html.includes('id="partnerTrack"'),
  "the interface is no longer limited to two hardcoded selects");
console.log("multi-producer-midi-test: PASS");
