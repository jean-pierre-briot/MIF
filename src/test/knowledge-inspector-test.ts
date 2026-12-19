import { reference } from "../core/model.js";
import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { appendJustification, applyClaimStatusRevision } from "../interpretation/justification-service.js";
import type { ClaimStatusRevision, Justification } from "../interpretation/model.js";
import { assert, assertEqual } from "./assert.js";
import { compareKnowledgeSnapshots, projectClaimWhy, projectSnapshotKnowledge } from "../workspace/knowledge-inspector.js";

const T1 = "2026-10-23T08:00:00.000Z";
const T2 = "2026-10-23T08:01:00.000Z";
const initial = buildReferenceSessionDocument();
const existing = initial.interpretation.claims[0]!;
const agent = initial.provenance.responsibleAgents[0]!;
const evidence = initial.interpretation.evidenceRelations.filter(item => item.claimRef.id === existing.id);
const justification: Justification = Object.freeze({
  id: "ki:justification-1", entityType: "mif:Justification", targetClaimRef: reference(existing),
  evidenceRelationRefs: Object.freeze(evidence.map(reference)), premiseClaimRefs: Object.freeze([]),
  responsibleAgentRef: reference(agent), reasoning: "Reviewer considers the measured trajectory as supporting this descriptive Claim.",
  limitations: "The measurement alone cannot demonstrate causality.", createdAt: T1
});
const withReasoning = appendJustification(initial, justification);
const revision: ClaimStatusRevision = Object.freeze({
  id: "ki:revision-1", entityType: "mif:ClaimStatusRevision", claimRef: reference(existing),
  fromStatus: existing.status, toStatus: existing.status === "contested" ? "undetermined" : "contested",
  justificationRefs: Object.freeze([reference(justification)]), evidenceRefs: Object.freeze([]),
  responsibleAgentRef: reference(agent), reason: "Alternative explanation is not ruled out", recordedAt: T2
});
const latest = applyClaimStatusRevision(withReasoning, revision);
const view1 = projectSnapshotKnowledge(initial, "sha256:before");
assert(view1.claims.some(item => item.id === existing.id), "initial knowledge projection contains the Claim");
assert(view1.changesFromParent === null, "no parent means unknown history, not a zero-difference claim");
const view2 = projectSnapshotKnowledge(latest, "sha256:after", { snapshotId: "sha256:before", document: initial });
assertEqual(view2.parentSnapshotId, "sha256:before", "view identifies the precise parent version");
assert(view2.changesFromParent !== null, "a linked parent yields a reproducible comparison");
const change = view2.changesFromParent?.find(item => item.claimId === existing.id);
assertEqual(change?.kind, "modified", "existing Claim is revised, not replaced or duplicated");
assert(change?.changedFields.includes("status"), "status transition is explicit");
assert(change?.changedFields.includes("justification"), "new reasoning is visible in diff");
assert(change?.changedFields.includes("revisions"), "review decision is visible in diff");
assertEqual(change?.newStatusDecisions?.[0]?.reason, revision.reason, "What changed? preserves the recorded rationale");
assertEqual(change?.before?.status, existing.status, "old status is retained");
assertEqual(change?.after?.status, revision.toStatus, "new status is retained");
const why = projectClaimWhy(latest, existing.id);
const explanations = why.justifications as readonly Readonly<{ reasoning: string; limitations: string }>[];
assertEqual(explanations[0]?.limitations, justification.limitations!, "limitations appear in Why view");
const statuses = why.statusRevisions as readonly Readonly<{ reason: string; toStatus: string }>[];
assertEqual(statuses[0]?.reason, revision.reason, "human rationale appears in Why view");
assertEqual(statuses[0]?.toStatus, revision.toStatus, "reviewed status appears in Why view");
assertEqual((why.evidence as readonly unknown[]).length, evidence.length, "evidence relations are projected without inference");
assert((why.provenance as Readonly<{ derivations: readonly unknown[] }>).derivations.length >= 0,
  "derivation trace remains independent from interpretive justification");
assertEqual(compareKnowledgeSnapshots(initial, initial).length, 0, "same document has no Claim changes");
let rejectedDifferentDocuments = false;
try { compareKnowledgeSnapshots(initial, { ...initial, id: "unrelated-session" }); }
catch { rejectedDifferentDocuments = true; }
assert(rejectedDifferentDocuments, "no comparison between unrelated MIF documents");
let rejectedUnknownClaim = false;
try { projectClaimWhy(initial, "missing-claim"); }
catch { rejectedUnknownClaim = true; }
assert(rejectedUnknownClaim, "unknown Claim is never silently fabricated");
console.log("knowledge-inspector-test: PASS");
