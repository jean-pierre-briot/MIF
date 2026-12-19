import { readFileSync } from "node:fs";
import { SequentialIdFactory } from "../core/id.js";
import { buildAllenBeforeFixture } from "../examples/allen-before-fixture.js";
import type { InterpretationDraft } from "../interpretation/draft.js";
import { mergeInterpretationDraft } from "../interpretation/draft.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

// Regression guard for the quick-entry workflow: descriptive evidence and an
// explicitly tentative, multi-evidence hypothesis are not conflated.
const html = readFileSync("web/metrics-report.html", "utf8");
for (const id of ["reviewTemporalEvidence", "reviewRelationFilter", "reviewUseTemporalEvidence", "reviewAppendTemporalEvidence",
  "reviewEvidenceSelected", "reviewClearEvidence", "reviewFeedback", "cancelAnnotationEdit"]) {
  assert(html.includes(`id="${id}"`), `local review-editor control ${id} exists`);
}
assert(html.includes("Add a statement or hypothesis"), "Claim is explained as internal terminology");
assert(html.includes('option value="contextualises" selected'), "evidence relation defaults to contextualises");
assert(html.includes('document.getElementById("confidence").value = ""'), "confidence is cleared after recording");
assert(html.includes('function editAnnotation(') && html.includes('function cancelAnnotationEdit('),
  "draft entries can be edited and editing cancelled");
assert(html.includes('Select evidence here or in a chart before adding a statement.'),
  "missing evidence is reported alongside the editor");

const document = buildAllenBeforeFixture({ firstEnd: 3, secondStart: 2, secondEnd: 5 });
const relation = document.interaction.temporalRelations[0]!;
const sequence = document.interaction.sequences[0]!;
const now = "2026-10-23T12:00:00.000Z";
const draft: InterpretationDraft = {
  schemaVersion: "mif-interpretation-draft-0.1",
  mifDocumentId: document.id,
  interactionSessionId: document.interaction.sessions[0]!.id,
  exportedAt: now,
  annotations: [
    { id: "descriptive", createdAt: now, authorLabel: "researcher-test", perspective: "researcher",
      claimContent: "The two recorded sequences overlap.", claimStatus: "supported",
      evidenceRelationType: "supports", evidenceIds: [relation.id], confidence: 1 },
    { id: "hypothesis", createdAt: now, authorLabel: "researcher-test", perspective: "researcher",
      claimContent: "The later phrase might be a response.", claimStatus: "proposed",
      evidenceRelationType: "contextualises", evidenceIds: [relation.id, sequence.id] }
  ]
};
const result = mergeInterpretationDraft(document, draft, { idFactory: new SequentialIdFactory("review-usability"), now: () => now });
assertEqual(result.claims.length, 2, "one finding and one hypothesis");
assertEqual(result.evidenceRelations.length, 3, "multiple evidence references are supported");
assertEqual(result.confidenceAssessments.length, 1, "hypothesis does not inherit a numeric confidence");
assertEqual(result.claims[1]!.status, "proposed", "hypothesis remains proposed");
assert(result.evidenceRelations.filter(item => item.claimRef.id === result.claims[1]!.id)
  .every(item => item.relationType === "contextualises"), "hypothesis evidence does not pretend to prove intent");
assert(validateMifDocument(result.document).valid, "multi-evidence review draft preserves MIF document validity");
console.log("review-editor-ergonomics-test: PASS");
