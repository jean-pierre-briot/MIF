import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { assert, assertEqual } from "./assert.js";

const ids = new SequentialIdFactory("view-test");
const nowValue = "2026-08-04T16:30:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "session.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const output = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => nowValue,
  participantResolver: continuatorParticipantResolver
});
assertEqual(output.viewModel.schemaVersion, "mif-metrics-view-0.2", "view schema version");
assertEqual(output.viewModel.sections.filter(section => section.id.startsWith("participant-")).length, 2, "two participant sections");
const targetSection = output.viewModel.sections.find(section => section.note?.startsWith("Target participant"));
assert(targetSection !== undefined, "target participant section exists");
const chromaHeatmap = targetSection.charts.find(chart => chart.id.endsWith("chromaDistribution"));
assert(chromaHeatmap?.kind === "heatmap", "chroma heatmap created");
assertEqual(chromaHeatmap.x.length, 2, "all target turns preserved in heatmap");
assertEqual(chromaHeatmap.y?.length, 12, "twelve chroma rows");
assert(output.viewModel.sections.some(section => section.id === "interaction-response"), "response comparison section exists");
assertEqual(output.viewModel.playbackSequences.length, 4, "playback sequences included");
assertEqual(output.viewModel.trajectorySummaries.length, output.analysis.createdTrajectories.length, "trajectory summaries included");
console.log("metrics-view-model-test: PASS");
