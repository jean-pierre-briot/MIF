import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const ids = new SequentialIdFactory("session-analysis-test");
const nowValue = "2026-08-04T16:30:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "session.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const output = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => nowValue,
  participantResolver: continuatorParticipantResolver,
  silenceThresholdSeconds: 1.0
});
const target = output.document.interaction.participants.find(item => item.id === output.analysis.targetParticipantId);
assertEqual(target?.participantKind, "human", "human participant selected as target");
assertEqual(output.analysis.sequenceRecords.length, 4, "one analysis record per InteractionSequence");
assertEqual(output.analysis.pairRecords.filter(item => item.pair.pairingKind === "response").length, 1, "one response pair in four-turn fixture");
assertEqual(output.analysis.pairRecords.filter(item => item.pair.pairingKind === "followingPartner").length, 2, "two following-partner pairs");
assert(output.document.analysis.results.some(result => result.entityType === "mif:DistributionResult"), "distribution results produced");
assert(output.document.analysis.definitions.every(definition => definition.semanticIdentifier?.startsWith("mif-metric:") || definition.semanticIdentifier?.startsWith("mif-analysis:")), "semantic analysis identifiers provided");
assertEqual(output.analysis.trajectorySummaryResults.length, output.analysis.createdTrajectories.length, "one summary per trajectory");
assert(output.analysis.createdTrajectories.length >= 14, "participant and interaction trajectories produced");
assert(validateMifDocument(output.document).valid, "alpha.6 analysed document validates");
console.log("session-analysis-test: PASS");
