import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { globalSlope } from "../analysis/services/trajectory-builder.js";

const ids = new SequentialIdFactory("analysis-demo");
const nowValue = "2026-08-04T16:30:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "synthetic-segmented-interaction.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const output = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => nowValue,
  participantResolver: continuatorParticipantResolver,
  silenceThresholdSeconds: 1.0,
  documentLabel: "Synthetic interaction analysis demonstration"
});
const validation = validateMifDocument(output.document);
const target = output.document.interaction.participants.find(item => item.id === output.analysis.targetParticipantId);

console.log("Music Interaction Framework — Persistent Document Projection and Inspection 0.4.0-alpha.7");
console.log("-----------------------------------------------------------------------------");
console.log(`Observed note events:     ${output.document.observation.events.length}`);
console.log(`Interaction sequences:    ${output.document.interaction.sequences.length}`);
console.log(`Target participant:       ${target?.label ?? output.analysis.targetParticipantId}`);
console.log(`Analysis definitions:     ${output.document.analysis.definitions.length}`);
console.log(`Analysis executions:      ${output.document.analysis.executions.length}`);
console.log(`Analysis results:         ${output.document.analysis.results.length}`);
console.log(`Pairing records:          ${output.analysis.pairRecords.length}`);
console.log(`Indicator trajectories:   ${output.analysis.createdTrajectories.length}`);
console.log(`Trajectory summaries:     ${output.analysis.trajectorySummaryResults.length}`);
console.log(`Replayable sequences:     ${output.viewModel.playbackSequences.length}`);
console.log(`View sections:            ${output.viewModel.sections.length}`);
console.log(`Validation:               ${validation.valid ? "VALID" : "INVALID"}`);
console.log("");
console.log("Selected trajectories");
for (const trajectory of output.analysis.createdTrajectories.slice(0, 6)) {
  console.log(`- ${trajectory.label}: [${trajectory.points.map(point => point.value ?? "NA").join(", ")}], slope=${globalSlope(trajectory) ?? "NA"}`);
}
