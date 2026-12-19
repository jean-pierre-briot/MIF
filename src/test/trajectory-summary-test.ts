import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const ids = new SequentialIdFactory("trajectory-summary-test");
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

assertEqual(
  output.analysis.trajectorySummaryResults.length,
  output.analysis.createdTrajectories.length,
  "one descriptive summary per created trajectory"
);
const noteCountSummary = output.analysis.trajectorySummaryResults.find(result => {
  const trajectory = output.analysis.createdTrajectories.find(item => item.id === result.trajectoryRef.id);
  return trajectory?.label === "Player — Note count trajectory";
});
assert(noteCountSummary !== undefined, "player note-count summary exists");
assertEqual(noteCountSummary.initialValue, 2, "initial note count");
assertEqual(noteCountSummary.finalValue, 2, "final note count");
assertEqual(noteCountSummary.netChange, 0, "net change");
assertEqual(noteCountSummary.globalSlope, 0, "global slope");
assertEqual(noteCountSummary.meanAbsoluteFirstDifference, 0, "mean absolute first difference");
assert(
  output.document.provenance.derivations.some(derivation => derivation.derivedRef.id === noteCountSummary.id),
  "summary derivation retained"
);
assert(validateMifDocument(output.document).valid, "document with trajectory summaries validates");
console.log("trajectory-summary-test: PASS");
