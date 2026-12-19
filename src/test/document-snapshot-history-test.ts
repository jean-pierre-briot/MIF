import { reference, temporalExtent } from "../core/model.js";
import { captureMifDocumentSnapshot, referenceAtSnapshot, resolveSnapshotEntity, restoreMifDocumentSnapshot } from "../document/snapshot.js";
import { buildAllenBeforeFixture } from "../examples/allen-before-fixture.js";
import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { explainTemporalRelation } from "../interaction/services/temporal-relation-explanation.js";
import { applyClaimStatusRevision, explainClaim } from "../interpretation/justification-service.js";
import type { ClaimStatusRevision } from "../interpretation/model.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const T1 = "2026-10-22T14:00:00.000Z";
const T2 = "2026-10-22T14:01:00.000Z";

async function main(): Promise<void> {
  // Synthetic example only: A=[0,2], B=[3,5], and the recorded relation is 'before'.
  const original = buildAllenBeforeFixture();
  const originalRelation = original.interaction.temporalRelations[0]!;
  const archiveT1 = await captureMifDocumentSnapshot(original, T1);
  const historicalRef = referenceAtSnapshot(archiveT1, reference(originalRelation));
  const archivedRelation = await resolveSnapshotEntity(archiveT1, historicalRef);
  assertEqual(archivedRelation.id, originalRelation.id, "historical relation resolves by its version-specific reference");
  assertEqual((await restoreMifDocumentSnapshot(archiveT1)).id, original.id, "snapshot round trips");
  assertEqual(explainTemporalRelation(await restoreMifDocumentSnapshot(archiveT1), originalRelation.id).outcome, "consistent", "original before is explainable");

  // An in-place replacement with the same entity id demonstrates the precise
  // risk of unversioned references, even though structural validation passes.
  const sourceId = originalRelation.sourceRef.id;
  const modified = Object.freeze({
    ...original,
    interaction: Object.freeze({ ...original.interaction, sequences: Object.freeze(original.interaction.sequences.map(item =>
      item.id === sourceId ? Object.freeze({ ...item, temporalExtent: temporalExtent(0, 4) }) : item
    )) })
  });
  assert(validateMifDocument(modified).valid, "semantic drift need not break structural validation");
  assertEqual(explainTemporalRelation(modified, originalRelation.id).outcome, "inconsistent", "current overwritten input no longer supports before");
  const archiveT2 = await captureMifDocumentSnapshot(modified, T2);
  assertEqual(archiveT1.documentRef.id, archiveT2.documentRef.id, "stable document id can span versions");
  assert(archiveT1.snapshotId !== archiveT2.snapshotId, "content identifiers discriminate versions");
  assertEqual(explainTemporalRelation(await restoreMifDocumentSnapshot(archiveT1), originalRelation.id).outcome, "consistent", "historical check still uses preserved T1 extent");
  assertEqual(explainTemporalRelation(await restoreMifDocumentSnapshot(archiveT2), originalRelation.id).outcome, "inconsistent", "T2 accurately describes the later document");

  let rejectedWrongSnapshot = false;
  try { await resolveSnapshotEntity(archiveT2, historicalRef); }
  catch { rejectedWrongSnapshot = true; }
  assert(rejectedWrongSnapshot, "reference pinned to T1 must not silently resolve in T2");

  const archiveAsJson = JSON.stringify(archiveT1);
  const archiveRoundTrip = JSON.parse(archiveAsJson) as typeof archiveT1;
  assertEqual((await resolveSnapshotEntity(archiveRoundTrip, historicalRef)).id, originalRelation.id, "portable archive JSON retains versioned references");
  const corrupted = { ...archiveRoundTrip, documentJson: archiveRoundTrip.documentJson.replace('"0.4a"', '"0.4b"') };
  let rejectedTampering = false;
  try { await restoreMifDocumentSnapshot(corrupted); }
  catch { rejectedTampering = true; }
  assert(rejectedTampering, "altered archive bytes cannot be accepted under an old digest");

  // The same archive mechanism also retains the historic standing of a Claim.
  const interpreted = buildReferenceSessionDocument();
  const descriptiveClaim = interpreted.interpretation.claims[0]!;
  assertEqual(descriptiveClaim.status, "supported", "precondition: example Claim is supported");
  const claimAtT1 = await captureMifDocumentSnapshot(interpreted, T1);
  const claimRefT1 = referenceAtSnapshot(claimAtT1, reference(descriptiveClaim));
  const agent = interpreted.provenance.responsibleAgents[0]!;
  const revision: ClaimStatusRevision = Object.freeze({
    id: "snapshot-poc:review", entityType: "mif:ClaimStatusRevision", claimRef: reference(descriptiveClaim),
    fromStatus: "supported", toStatus: "contested", reason: "Demonstration of an explicit reviewer decision, not a remeasurement",
    evidenceRefs: Object.freeze([]), justificationRefs: Object.freeze([]), responsibleAgentRef: reference(agent), recordedAt: T2
  });
  const reviewed = applyClaimStatusRevision(interpreted, revision);
  const claimAtT2 = await captureMifDocumentSnapshot(reviewed, T2);
  const oldClaim = await resolveSnapshotEntity(claimAtT1, claimRefT1);
  assertEqual((oldClaim as typeof descriptiveClaim).status, "supported", "T1 Claim's status remains accessible");
  assertEqual(explainClaim(await restoreMifDocumentSnapshot(claimAtT2), descriptiveClaim.id).claim.status, "contested", "T2 Claim status preserved");
  assertEqual(explainClaim(await restoreMifDocumentSnapshot(claimAtT2), descriptiveClaim.id).statusRevisions.length, 1, "T2 also preserves status decision record");
  assertEqual(explainClaim(await restoreMifDocumentSnapshot(claimAtT1), descriptiveClaim.id).statusRevisions.length, 0, "T1 does not silently receive future revisions");

  console.log("document-snapshot-history-test: PASS");
}
await main();
