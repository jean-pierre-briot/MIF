import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { assert, assertEqual } from "./assert.js";

const ids = new SequentialIdFactory("playback-view-test");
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

assertEqual(output.viewModel.schemaVersion, "mif-metrics-view-0.2", "alpha.6 view schema");
assertEqual(output.viewModel.mifDocumentId, output.document.id, "view identifies source MIF document");
assertEqual(output.viewModel.playbackSequences.length, 4, "one playback object per InteractionSequence");
assertEqual(
  output.viewModel.playbackSequences.reduce((sum, sequence) => sum + sequence.notes.length, 0),
  output.document.observation.events.length,
  "playback notes retain all supporting observed events in the fixture"
);
assert(output.viewModel.playbackSequences.every(sequence => sequence.notes.every(note => note.startSeconds >= 0)), "relative playback onsets are non-negative");
const chartSource = output.viewModel.sections[0]?.charts[0]?.sources[0];
assert(chartSource?.sequenceId !== undefined, "chart point links to a replayable InteractionSequence");
assert(output.viewModel.playbackSequences.some(sequence => sequence.sequenceId === chartSource.sequenceId), "chart sequence resolves in playback model");
assertEqual(output.viewModel.trajectorySummaries.length, output.analysis.createdTrajectories.length, "all trajectory summaries exposed to the report");
console.log("playback-view-model-test: PASS");
