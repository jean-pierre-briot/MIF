import { existsSync } from "node:fs";
import { join } from "node:path";
import { segmentedInteractionFixture, singleTrackFixture } from "../examples/synthetic-midi.js";
import { analyseWorkspaceSession, inspectWorkspaceMidi } from "../workspace/session-workspace.js";
import { assert, assertEqual } from "./assert.js";

const logicFile = Object.freeze({ name: "Session Logic.mid", relativePath: "Session Logic.mid", bytes: segmentedInteractionFixture() });
const inspection = inspectWorkspaceMidi(logicFile);
assertEqual(inspection.tracks.filter(track => track.noteCount > 0).length, 2, "Logic inspection exposes two note-bearing tracks");
assertEqual(inspection.tracks[1]?.name, "Player", "track names are exposed for explicit mapping");
assertEqual(inspection.tracks[2]?.name, "Continuator", "partner track name is exposed");

const root = `/tmp/mif-alpha7-workspace-${Date.now()}`;
const logic = analyseWorkspaceSession(Object.freeze({
  mode: "two-track",
  sessionName: "Example Session",
  profile: "continuator",
  silenceThresholdSeconds: 1,
  files: Object.freeze([logicFile]),
  trackMappings: Object.freeze([
    Object.freeze({ trackIndex: 1, sourceKind: "humanInput", label: "Player" }),
    Object.freeze({ trackIndex: 2, sourceKind: "generatedOutput", label: "Continuator" })
  ])
}), root, () => "2026-08-04T21:00:00.000Z");

assertEqual(logic.sessionDirectoryName, "Example-Session", "workspace names are sanitised predictably");
assert(existsSync(logic.analysisDocumentPath), "analysis document is persisted");
assert(existsSync(logic.metricsViewPath), "metrics view is persisted");
assert(existsSync(logic.manifestPath), "source manifest is persisted");
assert(existsSync(join(logic.sourceDirectoryPath, "Session-Logic.mid")), "browser-selected MIDI is copied into the workspace");
assertEqual(logic.viewModel.mifDocumentId, JSON.parse(logic.documentJson).id, "view references the persisted MIF document");
assertEqual(logic.viewModel.prototypeVersion, "0.4.0-alpha.7-investigation.2", "workspace pipeline identifies investigation PoC");
assertEqual(logic.manifest.phraseGap?.seconds, 1, "default Web gap");
assertEqual(logic.manifest.phraseGap?.origin, "methodDefault", "default explicitly unverified");
assertEqual(logic.summary.interactionSequences, 4, "Logic pipeline reconstructs four contributions");

const alternating = analyseWorkspaceSession(Object.freeze({
  mode: "alternating",
  sessionName: "Web Session",
  profile: "continuator",
  silenceThresholdSeconds: 1,
  files: Object.freeze([
    Object.freeze({ name: "0001-input.mid", relativePath: "Web Session/0001-input.mid", bytes: singleTrackFixture("Player", [60, 62]) }),
    Object.freeze({ name: "0002-generated.mid", relativePath: "Web Session/0002-generated.mid", bytes: singleTrackFixture("Continuator", [64, 67]) })
  ])
}), root, () => "2026-08-04T21:01:00.000Z");

assertEqual(alternating.summary.interactionSequences, 2, "alternating-file pipeline reuses two accepted contribution segments");
assertEqual(alternating.summary.segmentsReused, 2, "alternating-file segments are reused rather than silently reconstructed");
assert(alternating.viewModel.onsetRegimes?.every(r => r.status === "not-applicable"), "archive timing is not used to infer onset regimes");
assertEqual(alternating.manifest.files.length, 2, "manifest records all selected Web Continuator files");

console.log("workspace-import-test: PASS");
