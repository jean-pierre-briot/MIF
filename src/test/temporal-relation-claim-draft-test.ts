import { SequentialIdFactory } from "../core/id.js";
import { buildAllenBeforeFixture } from "../examples/allen-before-fixture.js";
import type { InterpretationDraft } from "../interpretation/draft.js";
import { mergeInterpretationDraft } from "../interpretation/draft.js";
import { projectClaimWhy, compareKnowledgeSnapshots } from "../workspace/knowledge-inspector.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

// Scientific browser workflow without network or patient identifiers: an
// archived temporal relation can be cited by a new review Claim via evidenceIds.
const document = buildAllenBeforeFixture({firstEnd: 3, secondStart: 2, secondEnd: 5});
const relation = document.interaction.temporalRelations[0]!;
assertEqual(relation.relationType, "overlaps", "the relation to cite exists");
const now = "2026-10-23T12:00:00.000Z";
const draft: InterpretationDraft = {
  schemaVersion: "mif-interpretation-draft-0.1",
  mifDocumentId: document.id,
  interactionSessionId: document.interaction.sessions[0]!.id,
  exportedAt: now,
  annotations: [
    { id: "claim-descriptive", createdAt: now, authorLabel: "researcher-R01", perspective: "researcher",
      claimContent: "The two reconstructed intervals overlap in recorded time.",
      claimStatus: "supported", evidenceRelationType: "supports", evidenceIds: [relation.id] },
    { id: "claim-interpretative", createdAt: now, authorLabel: "researcher-R01", perspective: "researcher",
      claimContent: "This temporal overlap might be a response to the preceding musical phrase.",
      claimStatus: "proposed", evidenceRelationType: "contextualises", evidenceIds: [relation.id] }
  ]
};
const merged = mergeInterpretationDraft(document, draft, { idFactory: new SequentialIdFactory("allen-review-test"), now: () => now });
assertEqual(merged.claims.length, 2, "two explicit Claims created");
assertEqual(merged.evidenceRelations.length, 2, "a temporal relation can be used as Claim evidence");
assert(validateMifDocument(merged.document).valid, "MIF document with temporal relation evidence validates");
const descriptive = projectClaimWhy(merged.document, merged.claims[0]!.id);
const interpretive = projectClaimWhy(merged.document, merged.claims[1]!.id);
assertEqual((descriptive.evidence as {source:{id:string}}[])[0]?.source.id, relation.id, "descriptive Claim cites its exact temporal relation");
assertEqual((interpretive.evidence as {relationType:string}[])[0]?.relationType, "contextualises", "temporal co-occurrence is not automatic proof of intent");
assertEqual((descriptive.justifications as unknown[]).length, 0, "draft merges do not fabricate a Justification");
assertEqual((interpretive.relatedClaims as unknown[]).length, 0, "draft merges do not fabricate an alternativeTo relation");
const changes = compareKnowledgeSnapshots(document, merged.document);
assertEqual(changes.length, 2, "inspector What changed? reports both added Claims");
assert(changes.every(change => change.kind === "added"), "the changes are additions, not retroactive status transitions");
console.log("temporal-relation-claim-draft-test: PASS");
