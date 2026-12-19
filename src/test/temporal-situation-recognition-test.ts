import { SequentialIdFactory } from "../core/id.js";
import { buildTemporalPatternFixture } from "../examples/temporal-pattern-fixture.js";
import { recognizeTemporalSituations, BOUNDED_OVERLAP_PATTERN } from "../interaction/patterns/temporal-situation-recognizer.js";
import type { InterpretationDraft } from "../interpretation/draft.js";
import { mergeInterpretationDraft } from "../interpretation/draft.js";
import { projectClaimWhy } from "../workspace/knowledge-inspector.js";
import { serializeMifDocument, parseMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const document = buildTemporalPatternFixture();
assert(validateMifDocument(document).valid, "four-sequence MIF fixture is valid");
const beforeState = serializeMifDocument(document);
assertEqual(document.interaction.sequences.length, 4, "four phrases are reconstructed");
assertEqual(document.interaction.temporalRelations.map(r => r.relationType).join(","),
  "before,overlaps,before", "the registered Pattern corresponds to recorded Allen predicates");
const selection = document.interaction.temporalRelations.map(r => r.id);
const recognized = recognizeTemporalSituations(document, [...selection].reverse());
assertEqual(recognized.situations.length, 1, "four connected phrases yield one Situation candidate");
assertEqual(recognized.evaluatedRelationCount, 3, "all selected predicates are replayed");
const situation = recognized.situations[0]!;
assertEqual(situation.patternId, BOUNDED_OVERLAP_PATTERN.id, "result identifies a reusable Pattern definition");
assertEqual(situation.sequenceIds.length, 4, "Situation uses four sequence IDs, not a list of four unrelated Claims");
assertEqual(situation.evidenceRelationIds.join(","), selection.join(","), "evidence is ordered by the recognized Pattern, not user selection order");
assert(Math.abs(situation.centralOverlapSeconds - 0.40625) < 1e-9, "user episode's central overlap is 0.40625 s");
assertEqual(situation.centralProducerRelation, "different", "distinct source-grounded producers can be reported");
assertEqual(situation.suggestions.length, 3, "one finding and two alternative, tentative explanations are suggested");
assertEqual(situation.suggestions[0]?.kind, "descriptive-finding", "first suggestion is purely descriptive");
assertEqual(situation.suggestions[1]?.kind, "hypothesis", "possible musical-response hypothesis is explicitly typed");
assertEqual(situation.suggestions[2]?.kind, "hypothesis", "plausible alternative remains independently proposed");
for (const s of situation.suggestions) {
  assertEqual(s.proposedStatus, "proposed", "none of the suggestions is automatically adopted as scientific truth");
  assertEqual(s.evidenceIds.length, 3, "the connected supporting relations are cited, not just one overlap");
}
assertEqual(situation.suggestions[1]!.evidenceRelationType, "contextualises", "temporal coincidence does not logically support intent");
assertEqual(situation.suggestions[2]!.evidenceRelationType, "contextualises", "alternative hypothesis is not proven by the same timing");
assertEqual(serializeMifDocument(document), beforeState, "recognition has no side effects on the scientific document");
assertEqual(document.interpretation.claims.length, 0, "recognition alone creates no persistent Claims");

const now = "2026-10-23T17:00:00.000Z";
const draft: InterpretationDraft = {
  schemaVersion: "mif-interpretation-draft-0.1", mifDocumentId: document.id,
  interactionSessionId: document.interaction.sessions[0]!.id,
  exportedAt: now,
  annotations: situation.suggestions.map((proposal, index) => ({
    id: `reviewed-candidate-${index+1}`, createdAt: now,
    authorLabel: "Researcher reviewer", perspective: "researcher" as const,
    claimContent: proposal.content, statementType: proposal.kind,
    claimStatus: proposal.proposedStatus, evidenceRelationType: proposal.evidenceRelationType,
    evidenceIds: proposal.evidenceIds, comment: proposal.comment
  }))
};
const merged = mergeInterpretationDraft(document, draft, { idFactory: new SequentialIdFactory("pattern-review"), now: () => now });
assert(validateMifDocument(merged.document).valid, "reviewed candidate statements are valid after a human decision to merge");
assertEqual(merged.claims.length, 3, "three reviewed Statements become three persistent Claims");
assertEqual(merged.evidenceRelations.length, 9, "all three selected relations remain evidence for each reviewed Claim");
assertEqual(merged.confidenceAssessments.length, 0, "no numeric confidence was invented");
assertEqual(merged.claims[0]!.statementType, "descriptive-finding", "descriptive statement type is retained");
assertEqual(merged.claims[1]!.statementType, "hypothesis", "hypothesis type is retained");
assertEqual(merged.claims[1]!.status, "proposed", "accepted draft does not automatically establish causal influence");
assertEqual((projectClaimWhy(merged.document, merged.claims[1]!.id).evidence as unknown[]).length, 3,
  "Why? resolves the three recorded temporal evidence relations");
assertEqual(merged.document.interpretation.claimRelations?.length ?? 0, 0,
  "suggestions do not silently create an alternativeTo relation before the researcher has explicitly agreed");
const restored = parseMifDocument(serializeMifDocument(merged.document));
assertEqual(restored.interpretation.claims[2]!.statementType, "hypothesis", "optional statement type survives JSON round trip");

const twoOnly = recognizeTemporalSituations(document, selection.slice(0,2));
assertEqual(twoOnly.situations.length, 0, "missing context must not be fabricated");
const withAbsent = recognizeTemporalSituations(document, [...selection, "temporal-relation:absent"]);
assertEqual(withAbsent.situations.length, 1, "valid evidence remains usable while an unknown reference is reported");
assert(withAbsent.diagnostics.some(msg => msg.includes("absent")), "unknown relation is diagnosed");
const badMiddle = { ...document, interaction: { ...document.interaction,
  temporalRelations: document.interaction.temporalRelations.map((item,i) => i === 1 ? {...item, relationType: "before" as const } : item) } };
assertEqual(recognizeTemporalSituations(badMiddle, selection).situations.length, 0,
  "a falsely labelled middle relation cannot be used as a recognized overlap");
const noProvenance = { ...document, provenance: { ...document.provenance, derivations: [] } };
const missing = recognizeTemporalSituations(noProvenance, selection);
assertEqual(missing.situations.length, 0, "missing provenance leads to abstention rather than inference");
assert(missing.diagnostics.some(msg => msg.includes("notEvaluable")), "abstention reason is exposed");
const unknown = buildTemporalPatternFixture({unknownProducers: true});
assertEqual(recognizeTemporalSituations(unknown).situations[0]?.centralProducerRelation, "unknown",
  "absence of participant attribution never becomes a claim of alternation");
console.log("temporal-situation-recognition-test: PASS");
