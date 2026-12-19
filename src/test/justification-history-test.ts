import { reference } from "../core/model.js";
import { SequentialIdFactory } from "../core/id.js";
import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { mergeInterpretationDraft } from "../interpretation/draft.js";
import { applyClaimStatusRevision, appendClaimRelation, appendJustification, explainClaim } from "../interpretation/justification-service.js";
import type { Claim, ClaimRelation, ClaimStatusRevision, EvidenceRelation, Justification } from "../interpretation/model.js";
import { parseMifDocument, serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

// Everything in this test is synthetic. The reference session contains no therapist
// and no causal influence should be inferred from its descriptive metric results.
const base = buildReferenceSessionDocument();
const descriptiveClaim = base.interpretation.claims[0]!;
const measuredTrajectory = base.investigation.indicatorTrajectories[1]!;
const agent = base.provenance.responsibleAgents[0]!;
const method = base.provenance.methods[0]!;
const session = base.interaction.sessions[0]!;
const earlierSequence = base.interaction.sequences[0]!;
const T1 = "2026-10-22T13:00:00.000Z";
const T2 = "2026-10-22T13:01:00.000Z";
const T3 = "2026-10-22T13:02:00.000Z";
const T4 = "2026-10-22T13:03:00.000Z";

// The new H1 is *interpretive* and distinct from the measured, descriptive Claim.
const H1: Claim = Object.freeze({
  id: "poc:h1", entityType: "mif:Claim", label: "Hypothetical causal interpretation",
  content: "The partner's preceding intervention influenced the player's pitch-range change.",
  status: "proposed", scopeRefs: Object.freeze([reference(session)]),
  responsibleAgentRef: reference(agent), createdAt: T1
});
const E1: EvidenceRelation = Object.freeze({
  id: "poc:e1", entityType: "mif:EvidenceRelation", evidenceRef: reference(measuredTrajectory),
  claimRef: reference(H1), relationType: "supports", responsibleAgentRef: reference(agent)
});
let doc = Object.freeze({ ...base, interpretation: Object.freeze({
  ...base.interpretation, claims: Object.freeze([...base.interpretation.claims, H1]),
  evidenceRelations: Object.freeze([...base.interpretation.evidenceRelations, E1])
}) });
const J1: Justification = Object.freeze({
  id: "poc:j1", entityType: "mif:Justification", targetClaimRef: reference(H1),
  evidenceRelationRefs: Object.freeze([reference(E1)]), premiseClaimRefs: Object.freeze([reference(descriptiveClaim)]),
  responsibleAgentRef: reference(agent), methodRef: reference(method),
  reasoning: "The reviewer initially treats the measured change as suggestive of external influence, not as causal proof.",
  limitations: "The metric alone cannot identify the cause.", createdAt: T1
});
doc = appendJustification(doc, J1);
assertEqual(explainClaim(doc, H1.id).claim.status, "proposed", "adding reasoning does not update status");
const firstRevision: ClaimStatusRevision = Object.freeze({
  id: "poc:rev1", entityType: "mif:ClaimStatusRevision", claimRef: reference(H1),
  fromStatus: "proposed", toStatus: "supported", reason: "Reviewer's initial, fallible assessment based on the evidence available at T2.",
  justificationRefs: Object.freeze([reference(J1)]), evidenceRefs: Object.freeze([reference(measuredTrajectory)]),
  responsibleAgentRef: reference(agent), recordedAt: T2
});
doc = applyClaimStatusRevision(doc, firstRevision);

// A competing explanation remains a separate Claim and is not logically exclusive.
const H2: Claim = Object.freeze({
  id: "poc:h2", entityType: "mif:Claim", label: "Alternative explanation",
  content: "The range change may instead reflect the player's own previously developed material.",
  status: "proposed", responsibleAgentRef: reference(agent), scopeRefs: Object.freeze([reference(session)]), createdAt: T3
});
const E2: EvidenceRelation = Object.freeze({
  id: "poc:e2", entityType: "mif:EvidenceRelation", evidenceRef: reference(earlierSequence),
  claimRef: reference(H2), relationType: "contextualises", responsibleAgentRef: reference(agent)
});
doc = Object.freeze({ ...doc, interpretation: Object.freeze({
  ...doc.interpretation, claims: Object.freeze([...doc.interpretation.claims, H2]),
  evidenceRelations: Object.freeze([...doc.interpretation.evidenceRelations, E2])
}) });
const J2: Justification = Object.freeze({
  id: "poc:j2", entityType: "mif:Justification", targetClaimRef: reference(H2),
  evidenceRelationRefs: Object.freeze([reference(E2)]), premiseClaimRefs: Object.freeze([]),
  responsibleAgentRef: reference(agent),
  reasoning: "Prior playing suggests another hypothesis worth examining; this fixture does not assert computed musical similarity.",
  createdAt: T3
});
doc = appendJustification(doc, J2);
const relation: ClaimRelation = Object.freeze({
  id: "poc:alternative", entityType: "mif:ClaimRelation", sourceClaimRef: reference(H1),
  targetClaimRef: reference(H2), relationType: "alternativeTo", responsibleAgentRef: reference(agent)
});
doc = appendClaimRelation(doc, relation);

const secondRevision: ClaimStatusRevision = Object.freeze({
  id: "poc:rev2", entityType: "mif:ClaimStatusRevision", claimRef: reference(H1),
  fromStatus: "supported", toStatus: "contested", reason: "H2 provides a plausible alternative, so influence is not established.",
  justificationRefs: Object.freeze([reference(J1)]), evidenceRefs: Object.freeze([reference(H2), reference(earlierSequence)]),
  responsibleAgentRef: reference(agent), recordedAt: T4
});
doc = applyClaimStatusRevision(doc, secondRevision);
const explanation = explainClaim(doc, H1.id);
assertEqual(explanation.claim.status, "contested", "current hypothesis status reflects review");
assertEqual(explanation.statusRevisions.length, 2, "both review decisions retained");
assertEqual(explanation.statusRevisions[0]?.fromStatus, "proposed", "initial status recoverable");
assertEqual(explanation.statusRevisions[0]?.toStatus, "supported", "first assessment recoverable");
assertEqual(explanation.statusRevisions[1]?.fromStatus, "supported", "previous status recoverable");
assertEqual(explanation.justifications[0]?.id, J1.id, "old reasoning preserved");
assertEqual(explanation.claimRelations[0]?.relationType, "alternativeTo", "alternative link preserved");
assert(explanation.provenanceDerivations.length > 0, "source provenance remains navigable from evidence");
assert(explanation.provenanceLeafRefs.length > 0, "lineage resolves to provenance leaves");
assertEqual(explainClaim(doc, H2.id).claim.status, "proposed", "alternative remains provisional");
assertEqual(explainClaim(doc, descriptiveClaim.id).claim.status, "supported", "descriptive observation is not invalidated by causal doubts");
assert(doc.extensions.some(item => item.extensionId === "mif-justification-history-poc"), "PoC extension declared");
assert(validateMifDocument(doc).valid, "new document validates");

const reloaded = parseMifDocument(serializeMifDocument(doc));
assert(validateMifDocument(reloaded).valid, "new document round-trips");
assertEqual(explainClaim(reloaded, H1.id).statusRevisions.length, 2, "history survives serialization");
const legacy = parseMifDocument(serializeMifDocument(base));
assert(validateMifDocument(legacy).valid, "original alpha.7 files remain readable");
assertEqual(explainClaim(legacy, descriptiveClaim.id).statusRevisions.length, 0, "older files need no revision field");

// The existing participatory-review merge must preserve all new optional records.
const merged = mergeInterpretationDraft(doc, {
  schemaVersion: "mif-interpretation-draft-0.1", mifDocumentId: doc.id,
  interactionSessionId: session.id, exportedAt: T4,
  annotations: [{ id: "poc:annotation", createdAt: T4, authorLabel: "researcher-2", perspective: "researcher",
    claimContent: "The result deserves a second review.", claimStatus: "proposed", evidenceRelationType: "contextualises",
    evidenceIds: [earlierSequence.id] }]
}, { idFactory: new SequentialIdFactory("poc-merge"), now: () => T4 });
assertEqual(explainClaim(merged.document, H1.id).statusRevisions.length, 2, "draft merge keeps status history");
assertEqual(explainClaim(merged.document, H1.id).justifications.length, 1, "draft merge keeps reasoning");
assert(validateMifDocument(merged.document).valid, "new merge result validates");

let rejectedStale = false;
try { applyClaimStatusRevision(doc, { ...secondRevision, id: "poc:stale", toStatus: "rejected" }); }
catch { rejectedStale = true; }
assert(rejectedStale, "stale status must be rejected");
let rejectedIncorrectEvidence = false;
try { appendJustification(doc, { ...J2, id: "poc:wrong", evidenceRelationRefs: Object.freeze([reference(E1)]) }); }
catch { rejectedIncorrectEvidence = true; }
assert(rejectedIncorrectEvidence, "Justification cannot cite evidence assigned to another Claim");

console.log("justification-history-test: PASS");
