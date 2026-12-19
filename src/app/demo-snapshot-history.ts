import { reference, temporalExtent } from "../core/model.js";
import { captureMifDocumentSnapshot, referenceAtSnapshot, restoreMifDocumentSnapshot } from "../document/snapshot.js";
import { buildAllenBeforeFixture } from "../examples/allen-before-fixture.js";
import { explainTemporalRelation } from "../interaction/services/temporal-relation-explanation.js";

// Completely synthetic data: demonstrate exactly why an ID-only ref is insufficient.
const t1 = buildAllenBeforeFixture();
const relation = t1.interaction.temporalRelations[0]!;
const before = await captureMifDocumentSnapshot(t1, "2026-10-22T14:00:00.000Z");
const t2 = Object.freeze({ ...t1, interaction: Object.freeze({
  ...t1.interaction, sequences: Object.freeze(t1.interaction.sequences.map(item => item.id === relation.sourceRef.id
    ? Object.freeze({ ...item, temporalExtent: temporalExtent(0, 4) }) : item))
}) });
const after = await captureMifDocumentSnapshot(t2, "2026-10-22T14:01:00.000Z");
const historical = explainTemporalRelation(await restoreMifDocumentSnapshot(before), relation.id);
const current = explainTemporalRelation(await restoreMifDocumentSnapshot(after), relation.id);
console.log(JSON.stringify({
  example: "Synthetic temporal evidence snapshots (no clinical data)",
  entityId: relation.id,
  pinnedRef: referenceAtSnapshot(before, reference(relation)),
  documentId: before.documentRef.id,
  earlier: { snapshotId: before.snapshotId, sourceExtent: historical.sourceExtent, outcome: historical.outcome, criterion: historical.criterion },
  later: { snapshotId: after.snapshotId, sourceExtent: current.sourceExtent, outcome: current.outcome, criterion: current.criterion },
  finding: "Old and new observations share a stable entity id, but are distinguishable and independently replayable through archived snapshot identifiers."
}, null, 2));
