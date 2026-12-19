import { buildAllenBeforeFixture } from "../examples/allen-before-fixture.js";
import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { explainTemporalRelation } from "../interaction/services/temporal-relation-explanation.js";
import { parseMifDocument, serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const document = buildAllenBeforeFixture();
assert(validateMifDocument(document).valid, "synthetic full reconstruction document validates");
assertEqual(document.interaction.temporalRelations.length, 1, "exactly one temporal relation is recognized");
const relation = document.interaction.temporalRelations[0]!;
assertEqual(relation.relationType, "before", "actual reconstructor identifies before");
const explanation = explainTemporalRelation(document, relation.id);
assertEqual(explanation.outcome, "consistent", "before is independently checked with stored extents and epsilon");
assertEqual(explanation.sourceExtent?.endSeconds, 2, "A ends at 2 seconds");
assertEqual(explanation.targetExtent?.startSeconds, 3, "B starts at 3 seconds");
assertEqual(explanation.epsilonSeconds, 1e-6, "uses the exact recorded epsilon, not an invented default");
assertEqual(explanation.criterion?.comparisons[0]?.left, 2, "computes explicit left operand");
assertEqual(explanation.criterion?.comparisons[0]?.right, 3 - 1e-6, "computes explicit right operand");
assertEqual(explanation.criterion?.satisfied, true, "explicit rule holds");
assertEqual(explanation.derivation?.inputRefs.length, 2, "recognition provenance points to both input sequences");
assertEqual(explanation.execution?.executionKind, "reconstruction", "recognition method remains linked to provenance");
assert(explanation.methodVersion?.implementation === "mif:segment-interaction-reconstructor", "method implementation is preserved");
assertEqual(document.interpretation.justifications?.length ?? 0, 0, "no interpretative justification duplicated for deterministic relation");

const reloaded = parseMifDocument(serializeMifDocument(document));
assertEqual(explainTemporalRelation(reloaded, relation.id).outcome, "consistent", "explanation works after persistence round-trip");

// The stored label can disagree with the intervals. Inspection must flag this,
// not silently change the original statement or pretend it is a scientific fact.
const incompatible = Object.freeze({
  ...document,
  interaction: Object.freeze({ ...document.interaction,
    temporalRelations: Object.freeze([{ ...relation, relationType: "meets" as const }]) })
});
assert(validateMifDocument(incompatible).valid, "structural validation alone cannot establish semantic truth");
assertEqual(explainTemporalRelation(incompatible, relation.id).outcome, "inconsistent", "mismatched relation is detected by predicate replay");
assertEqual(document.interaction.temporalRelations[0]?.relationType, "before", "inspection does not mutate source document");

const touching = buildAllenBeforeFixture({ secondStart: 2, epsilon: 0.01 });
const touchingRelation = touching.interaction.temporalRelations[0]!;
assertEqual(touchingRelation.relationType, "meets", "the original classifier recognizes meets");
assertEqual(explainTemporalRelation(touching, touchingRelation.id).outcome, "consistent", "tolerant meets is replayed");
const nearlyTouching = buildAllenBeforeFixture({ secondStart: 2.005, epsilon: 0.01 });
assertEqual(nearlyTouching.interaction.temporalRelations[0]?.relationType, "meets", "epsilon affects recognition");
assertEqual(explainTemporalRelation(nearlyTouching, nearlyTouching.interaction.temporalRelations[0]!.id).outcome, "consistent", "stored nonzero tolerance is respected");

const identical = buildAllenBeforeFixture({ secondStart: 0, secondEnd: 2, epsilon: 1e-6 });
assertEqual(identical.interaction.temporalRelations[0]?.relationType, "equal", "the classifier recognizes identical extents");
assertEqual(explainTemporalRelation(identical, identical.interaction.temporalRelations[0]!.id).outcome, "consistent", "both equality checks hold");
const wrongVersion = Object.freeze({ ...document, provenance: Object.freeze({ ...document.provenance,
  methodVersions: Object.freeze(document.provenance.methodVersions.map(item => ({ ...item, version: "future-unknown" })))
}) });
assertEqual(explainTemporalRelation(wrongVersion, relation.id).outcome, "notEvaluable", "unknown classifier version is not guessed");
const missingTolerance = Object.freeze({ ...document, provenance: Object.freeze({ ...document.provenance,
  parameterSets: Object.freeze(document.provenance.parameterSets.map(item => ({ ...item,
    values: Object.freeze(item.values.filter(parameter => parameter.name !== "relationEpsilonSeconds")) })))
}) });
assertEqual(explainTemporalRelation(missingTolerance, relation.id).outcome, "notEvaluable", "missing recorded epsilon is not invented");

const old = buildReferenceSessionDocument();
const oldRelation = old.interaction.temporalRelations[0]!;
const olderExplanation = explainTemporalRelation(old, oldRelation.id);
assertEqual(olderExplanation.outcome, "notEvaluable", "legacy relation without Derivation is not falsely verified");
assert(olderExplanation.reasons[0]?.includes("Derivation"), "missing provenance is explained");
const unsupported = Object.freeze({ ...document, interaction: Object.freeze({
  ...document.interaction, temporalRelations: Object.freeze([{ ...relation, relationType: "overlaps" as const }])
}) });
assertEqual(explainTemporalRelation(unsupported, relation.id).outcome, "inconsistent", "a false Allen relation is now checked rather than silently accepted");

console.log("temporal-recognition-justification-test: PASS");
