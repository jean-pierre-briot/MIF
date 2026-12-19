import { assert, equal } from "./assert.js";
import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import type { IndicatorTrajectory } from "../investigation/model.js";
import { assessMetricEvolution, proposeMetricEvolution, EVOLUTION_RULES } from "../analysis/evolution/metric-evolution.js";

const doc = buildReferenceSessionDocument();
const ref = doc.investigation.indicatorTrajectories.find(item => item.label === "Player pitch-range trajectory");
assert(ref, "reference trajectory available");
const rule = EVOLUTION_RULES.find(item => item.metric === "pitchRange");
assert(rule, "pitch-range rule present");
const seq = (n: number): string => `sequence-${n}`;
const make = (values: readonly (number | null)[]): IndicatorTrajectory => ({
  ...ref,
  points: values.map((value, index) => ({
    coordinate: index + 1,
    value,
    sourceResultRef: { id: `metric-${index}`, entityType: "mif:ScalarResult" },
    sourceInteractionRef: { id: seq(index + 1), entityType: "mif:InteractionSequence" }
  }))
});
const counts = new Map(Array.from({ length: 10 }, (_, index) => [seq(index + 1), 12]));
const test = (values: readonly (number | null)[]) => assessMetricEvolution(make(values), rule, counts);
const increasing = test([5, 6, 5, 7, 12, 14, 13, 15]);
equal(increasing.pattern, "sustained-increase", "increase of last three contributions");
equal(increasing.onsetCoordinate, 5, "onset only after persistent crossing");
equal(test([14, 13, 15, 13, 7, 6, 5, 4]).pattern, "sustained-decrease", "decrease");
equal(test([6, 6, 7, 7, 6, 7, 6]).pattern, "stable", "stable range");
equal(test([5, 13, 4, 12, 5, 14, 4, 12]).pattern, "fluctuating", "reversals not a monotonic change");
equal(test([5, 5, 5, 9, 6, 5]).pattern, "no-clear-pattern", "one-off jump not sustained");
equal(test([5, 6, 7, 12, 14]).pattern, "insufficient-data", "minimum six points");
equal(test([5, 6, null, 12, 14, 15]).pattern, "insufficient-data", "missing values cannot be skipped silently");
const countsTooFew = new Map(counts);
countsTooFew.set(seq(4), 2);
equal(assessMetricEvolution(make([5, 6, 5, 12, 13, 15]), rule, countsTooFew).pattern, "insufficient-data", "control for very short phrases");
const oldProjected = proposeMetricEvolution(doc, "2026-12-01T00:00:00.000Z");
equal(oldProjected.proposals.length, 0, "two-point reference example cannot imply evolution");
assert(!("confidence" in increasing), "rule does not manufacture numerical confidence");
console.log("metric-evolution-rules-test: PASS");

// End-to-end: generated -> MIDI import -> reconstructed sequences -> scalar metrics
// -> existing trajectories -> read-only proposal with resolvable evidence.
import { SequentialIdFactory } from "../core/id.js";
import { singleTrackFixture } from "../examples/synthetic-midi.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { entityIndex } from "../document/entities.js";

const pitchesByTurn: readonly (readonly number[])[] = [
  [60, 61, 62, 63, 64, 65], [60, 61, 62, 63, 64, 66],
  [60, 61, 62, 63, 64, 65], [60, 61, 62, 63, 64, 66],
  [60, 62, 65, 67, 70, 73], [60, 62, 65, 68, 71, 74],
  [60, 62, 65, 69, 71, 73], [60, 62, 65, 68, 71, 75]
];
const resources = pitchesByTurn.flatMap((pitches, index) => [
  { name: `${String(2 * index + 1).padStart(4, "0")}_input.mid`, bytes: singleTrackFixture("Player", pitches) },
  { name: `${String(2 * index + 2).padStart(4, "0")}_generated.mid`, bytes: singleTrackFixture("Continuator", [64, 65, 66, 67, 68, 69]) }
]);
const integrationIds = new SequentialIdFactory("metric-evolution-integration");
const when = () => "2026-12-01T21:00:00.000Z";
const imported = new AlternatingMidiFilesAdapter().import({ resources }, { idFactory: integrationIds, now: when });
const pipeline = runReconstructedAnalysisPipeline({ importResult: imported, idFactory: integrationIds, now: when, participantResolver: continuatorParticipantResolver });
const projected = proposeMetricEvolution(pipeline.document, when());
const pitchFinding = projected.proposals.find(proposal => proposal.ruleId.includes("pitchRange") && proposal.text.includes("Human"));
assert(pitchFinding, "a separated, sustained pitch expansion yields a proposed descriptive finding");
equal(pitchFinding.status, "proposed", "the output never confirms itself");
equal(pitchFinding.statementType, "descriptive-finding", "finding, not an interpretation of intent");
assert(pitchFinding.text.includes("contribution 5"), "finding reports the evidence-backed onset");
const index = entityIndex(pipeline.document);
assert(pitchFinding.evidenceRefs.every(item => index.has(item.id)), "all evidence references resolve in the existing MIF document");
assert(pitchFinding.evidenceRefs.length > 10, "all contributing metric results and sequences are retained");
assert(!("confidence" in pitchFinding), "numeric confidence is not fabricated");
console.log("metric-evolution-pipeline-test: PASS");
