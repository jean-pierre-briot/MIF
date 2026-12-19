import { reference } from "../core/model.js";
import type { TemporalExtent } from "../core/model.js";
import { buildAllenBeforeFixture } from "../examples/allen-before-fixture.js";
import { ALLEN_RELATIONS, allenCriterion, classifyAllenRelation, matchingAllenRelations } from "../interaction/services/allen-intervals.js";
import { explainTemporalRelation } from "../interaction/services/temporal-relation-explanation.js";
import type { TemporalRelationType } from "../interaction/model.js";
import { parseMifDocument, serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

type Interval = readonly [number, number];
const cases: readonly { type: TemporalRelationType; a: Interval; b: Interval; inverse: TemporalRelationType }[] = [
  { type: "before",      a: [0, 2], b: [3, 5], inverse: "after" },
  { type: "meets",       a: [0, 2], b: [2, 5], inverse: "metBy" },
  { type: "overlaps",    a: [0, 3], b: [2, 5], inverse: "overlappedBy" },
  { type: "starts",      a: [0, 3], b: [0, 5], inverse: "startedBy" },
  { type: "during",      a: [2, 4], b: [0, 6], inverse: "contains" },
  { type: "finishes",    a: [2, 6], b: [0, 6], inverse: "finishedBy" },
  { type: "equal",       a: [0, 6], b: [0, 6], inverse: "equal" },
  { type: "after",       a: [3, 5], b: [0, 2], inverse: "before" },
  { type: "metBy",       a: [2, 5], b: [0, 2], inverse: "meets" },
  { type: "overlappedBy",a: [2, 5], b: [0, 3], inverse: "overlaps" },
  { type: "startedBy",   a: [0, 5], b: [0, 3], inverse: "starts" },
  { type: "contains",    a: [0, 6], b: [2, 4], inverse: "during" },
  { type: "finishedBy",  a: [0, 6], b: [2, 6], inverse: "finishes" }
];
assertEqual(ALLEN_RELATIONS.length, 13, "all thirteen Allen types are declared");
const epsilon = 1e-6;

for (const item of cases) {
  const a = { startSeconds: item.a[0], endSeconds: item.a[1] };
  const b = { startSeconds: item.b[0], endSeconds: item.b[1] };
  assertEqual(classifyAllenRelation(a, b, epsilon), item.type, `full classifier: ${item.type}`);
  assertEqual(classifyAllenRelation(b, a, epsilon), item.inverse, `inverse classifier: ${item.type}`);
  assertEqual(matchingAllenRelations(a, b, epsilon).join(","), item.type, `unique matching predicate: ${item.type}`);
  assert(allenCriterion(item.type, a, b, epsilon).comparisons.every(c => c.satisfied), `criterion holds for ${item.type}`);

  // An actual reconstruction document provides Derivation, Execution,
  // MethodVersion and the stored epsilon; point the documented relation from
  // A to B even when the reconstructor sorts intervals into B -> A.
  const document = buildAllenBeforeFixture({
    firstStart: item.a[0], firstEnd: item.a[1], secondStart: item.b[0], secondEnd: item.b[1], epsilon
  });
  const eventA = document.observation.events.find(event => event.label === "A")!;
  const eventB = document.observation.events.find(event => event.label === "B")!;
  const segmentA = document.observation.segments.find(seg => seg.eventRefs.some(r => r.id === eventA.id))!;
  const segmentB = document.observation.segments.find(seg => seg.eventRefs.some(r => r.id === eventB.id))!;
  const seqA = document.interaction.sequences.find(seq => seq.sourceSegmentRefs.some(r => r.id === segmentA.id))!;
  const seqB = document.interaction.sequences.find(seq => seq.sourceSegmentRefs.some(r => r.id === segmentB.id))!;
  const relation = document.interaction.temporalRelations[0]!;
  const replacement = Object.freeze({ ...relation, sourceRef: reference(seqA), targetRef: reference(seqB), relationType: item.type });
  const directed = Object.freeze({ ...document, interaction: Object.freeze({
    ...document.interaction, temporalRelations: Object.freeze([replacement])
  }) });
  assert(validateMifDocument(directed).valid, `references and structure valid: ${item.type}`);
  const explanation = explainTemporalRelation(directed, relation.id);
  assertEqual(explanation.methodVersion?.version, "0.2.0", `new reconstructed method version for ${item.type}`);
  assertEqual(explanation.outcome, "consistent", `provenance-based replay: ${item.type}`);
  assertEqual(explanation.criterion?.satisfied, true, `replay criterion: ${item.type}`);
  const persisted = parseMifDocument(serializeMifDocument(directed));
  assertEqual(explainTemporalRelation(persisted, relation.id).outcome, "consistent", `persisted replay: ${item.type}`);
}

// Forward classification is really recorded by the reconstructor for a
// relation that the old seven-label fallback could not distinguish.
const newStarts = buildAllenBeforeFixture({firstStart: 0, firstEnd: 3, secondStart: 0, secondEnd: 5});
assertEqual(newStarts.interaction.temporalRelations[0]?.relationType, "starts", "new classifier persists starts");
assertEqual(explainTemporalRelation(newStarts, newStarts.interaction.temporalRelations[0]!.id).outcome, "consistent", "starts replays");

// A deliberately changed label fails with the correct alternative mentioned.
const baseline = buildAllenBeforeFixture();
const wrong = Object.freeze({ ...baseline, interaction: Object.freeze({ ...baseline.interaction,
  temporalRelations: Object.freeze([{ ...baseline.interaction.temporalRelations[0]!, relationType: "during" as const }])
}) });
const wrongCheck = explainTemporalRelation(wrong, wrong.interaction.temporalRelations[0]!.id);
assertEqual(wrongCheck.outcome, "inconsistent", "wrong recorded label identified");
assert(wrongCheck.reasons.some(reason => reason.includes("before")), "alternative unique relation reported");

// Exhaustive endpoint ordering for proper integer intervals: every pair has
// exactly one relation at epsilon 0 and preserves its classification under a
// small tolerance. This catches accidental omissions and predicate overlaps.
for (let as = 0; as < 7; as++) for (let ae = as + 1; ae < 7; ae++) {
  for (let bs = 0; bs < 7; bs++) for (let be = bs + 1; be < 7; be++) {
    const a = {startSeconds: as, endSeconds: ae};
    const b = {startSeconds: bs, endSeconds: be};
    const expected = matchingAllenRelations(a, b, 0);
    assertEqual(expected.length, 1, `every exact pair A=[${as},${ae}] B=[${bs},${be}] belongs to exactly one relation`);
    assertEqual(matchingAllenRelations(a, b, 1e-6)[0], expected[0], "small epsilon does not change integer endpoint order");
  }
}

// Tolerance-aware near touch; no fabricated relation with insufficient resolution.
const nearTouch = { startSeconds: 0, endSeconds: 2 }, closeStart = { startSeconds: 2.005, endSeconds: 5 };
assertEqual(classifyAllenRelation(nearTouch, closeStart, 0.01), "meets", "within tolerance meets");
assertEqual(classifyAllenRelation(nearTouch, {startSeconds: 2.03, endSeconds: 5}, 0.01), "before", "beyond tolerance before");
const tiny = { startSeconds: 0, endSeconds: 0.005 };
assertEqual(classifyAllenRelation(tiny, {startSeconds: 0.004, endSeconds: 1}, 0.01), undefined,
  "degenerate under measurement precision is not force-classified");
const abstentionFixture = buildAllenBeforeFixture({firstEnd: 0.005, secondStart: 0.004, epsilon: 0.01});
assertEqual(abstentionFixture.interaction.temporalRelations.length, 0, "reconstructor abstains on sub-epsilon durations");

// Do not relabel historical 0.1.0 Claims as exact Allen relations.
const legacy = buildAllenBeforeFixture({firstEnd: 3, secondStart: 2, secondEnd: 5});
const legacyRelation = legacy.interaction.temporalRelations[0]!;
const asLegacy = Object.freeze({ ...legacy, provenance: Object.freeze({ ...legacy.provenance,
  methodVersions: Object.freeze(legacy.provenance.methodVersions.map(method => method.implementation === "mif:segment-interaction-reconstructor"
    ? { ...method, version: "0.1.0" } : method))
}) });
assertEqual(legacyRelation.relationType, "overlaps", "true cross-overlap is produced by both versions");
assertEqual(explainTemporalRelation(asLegacy, legacyRelation.id).outcome, "consistent", "historical 0.1 exact overlap may now be independently checked");
const legacyWrong = Object.freeze({ ...asLegacy, interaction: Object.freeze({ ...asLegacy.interaction,
  temporalRelations: Object.freeze([{ ...legacyRelation, relationType: "after" as const }])
}) });
assertEqual(explainTemporalRelation(legacyWrong, legacyRelation.id).outcome, "notEvaluable", "0.1 never generated after: do not invent a replay");
console.log("allen-thirteen-relations-test: PASS (all 13 + inverses, legacy, epsilon and persistence)");
