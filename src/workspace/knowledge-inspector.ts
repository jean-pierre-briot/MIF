import type { EntityReference } from "../core/model.js";
import { entityIndex } from "../document/entities.js";
import type { MifDocument } from "../document/model.js";
import { explainClaim } from "../interpretation/justification-service.js";
import type { Claim, ClaimStatus } from "../interpretation/model.js";

/** Read-only projections. No scientific status, inference or archived document is changed. */
export interface ClaimOutline {
  readonly id: string;
  readonly label: string;
  readonly content: string;
  readonly status: ClaimStatus;
  readonly statementType?: string;
  readonly evidenceCount: number;
  readonly justificationCount: number;
  readonly revisionCount: number;
  readonly alternativeCount: number;
}

export interface ClaimChange {
  readonly claimId: string;
  readonly label: string;
  readonly kind: "added" | "removed" | "modified";
  readonly changedFields: readonly string[];
  readonly newStatusDecisions?: readonly Readonly<{ fromStatus: ClaimStatus; toStatus: ClaimStatus; reason: string; recordedAt: string }>[];
  readonly before?: ClaimOutline;
  readonly after?: ClaimOutline;
}

export interface SnapshotKnowledgeView {
  readonly schemaVersion: "mif-knowledge-inspector-0.1";
  readonly documentId: string;
  readonly snapshotId: string;
  readonly parentSnapshotId?: string;
  readonly claims: readonly ClaimOutline[];
  readonly temporalRelationCount: number;
  readonly temporalRelations: readonly Readonly<{ id: string; label: string; relationType: string; source: string; target: string }>[];
  /** null denotes no recorded parent, not a proof that nothing changed earlier. */
  readonly changesFromParent: readonly ClaimChange[] | null;
}

export interface ResolvedReference {
  readonly id: string;
  readonly entityType: string;
  readonly label: string;
  readonly missing: boolean;
}

function indexLookup(document: MifDocument): (ref: EntityReference) => ResolvedReference {
  const index = entityIndex(document);
  return (ref: EntityReference) => {
    const entity = index.get(ref.id);
    if (!entity || entity.entityType !== ref.entityType) {
      return { id: ref.id, entityType: ref.entityType, label: ref.id, missing: true };
    }
    return { id: ref.id, entityType: ref.entityType, label: entity.label || entity.id, missing: false };
  };
}

function outline(document: MifDocument, claim: Claim): ClaimOutline {
  const inter = document.interpretation;
  return Object.freeze({
    id: claim.id,
    label: claim.label || claim.id,
    content: claim.content,
    status: claim.status,
    ...(claim.statementType ? { statementType: claim.statementType } : {}),
    evidenceCount: inter.evidenceRelations.filter(item => item.claimRef.id === claim.id).length,
    justificationCount: (inter.justifications ?? []).filter(item => item.targetClaimRef.id === claim.id).length,
    revisionCount: (inter.claimStatusRevisions ?? []).filter(item => item.claimRef.id === claim.id).length,
    alternativeCount: (inter.claimRelations ?? []).filter(item => item.relationType === "alternativeTo" &&
      (item.sourceClaimRef.id === claim.id || item.targetClaimRef.id === claim.id)).length
  });
}

function links(document: MifDocument, claimId: string): Readonly<Record<string, readonly string[]>> {
  const inter = document.interpretation;
  return Object.freeze({
    evidence: inter.evidenceRelations.filter(item => item.claimRef.id === claimId).map(item => `${item.id}/${item.relationType}/${item.evidenceRef.id}`).sort(),
    justification: (inter.justifications ?? []).filter(item => item.targetClaimRef.id === claimId).map(item => `${item.id}/${item.reasoning}/${item.limitations ?? ""}`).sort(),
    revisions: (inter.claimStatusRevisions ?? []).filter(item => item.claimRef.id === claimId).map(item => `${item.id}/${item.fromStatus}/${item.toStatus}/${item.reason}`).sort(),
    relations: (inter.claimRelations ?? []).filter(item => item.sourceClaimRef.id === claimId || item.targetClaimRef.id === claimId)
      .map(item => `${item.id}/${item.relationType}/${item.sourceClaimRef.id}/${item.targetClaimRef.id}`).sort()
  });
}

/** Compare the content of two pinned document states, not two references into today's document. */
export function compareKnowledgeSnapshots(previous: MifDocument, current: MifDocument): readonly ClaimChange[] {
  if (previous.id !== current.id) throw new Error("Cannot compare historical Claims from different MIF documents");
  const left = new Map(previous.interpretation.claims.map(c => [c.id, outline(previous, c)]));
  const right = new Map(current.interpretation.claims.map(c => [c.id, outline(current, c)]));
  const changes: ClaimChange[] = [];
  for (const id of new Set([...left.keys(), ...right.keys()])) {
    const before = left.get(id);
    const after = right.get(id);
    if (!before && after) {
      changes.push({ claimId: id, label: after.label, kind: "added", changedFields: ["created"], after });
    } else if (before && !after) {
      changes.push({ claimId: id, label: before.label, kind: "removed", changedFields: ["removed"], before });
    } else if (before && after) {
      const changed: string[] = [];
      if (before.content !== after.content || before.label !== after.label) changed.push("content");
      if (before.status !== after.status) changed.push("status");
      if (before.statementType !== after.statementType) changed.push("statementType");
      const previousLinks = links(previous, id);
      const currentLinks = links(current, id);
      for (const key of ["evidence", "justification", "revisions", "relations"] as const) {
        if (JSON.stringify(previousLinks[key]) !== JSON.stringify(currentLinks[key])) changed.push(key);
      }
      if (changed.length) {
        const previousRevisionIds = new Set((previous.interpretation.claimStatusRevisions ?? [])
          .filter(item => item.claimRef.id === id).map(item => item.id));
        const newStatusDecisions = (current.interpretation.claimStatusRevisions ?? [])
          .filter(item => item.claimRef.id === id && !previousRevisionIds.has(item.id))
          .map(item => ({ fromStatus: item.fromStatus, toStatus: item.toStatus, reason: item.reason, recordedAt: item.recordedAt }));
        changes.push({ claimId: id, label: after.label, kind: "modified", changedFields: changed,
          ...(newStatusDecisions.length ? { newStatusDecisions } : {}), before, after });
      }
    }
  }
  return Object.freeze(changes.sort((a, b) => a.label.localeCompare(b.label)));
}

export function projectSnapshotKnowledge(
  document: MifDocument,
  snapshotId: string,
  parent?: Readonly<{ snapshotId: string; document: MifDocument }>
): SnapshotKnowledgeView {
  if (parent?.snapshotId === snapshotId) throw new Error("A snapshot cannot be its own parent");
  return Object.freeze({
    schemaVersion: "mif-knowledge-inspector-0.1",
    documentId: document.id,
    snapshotId,
    ...(parent === undefined ? {} : { parentSnapshotId: parent.snapshotId }),
    claims: Object.freeze(document.interpretation.claims.map(item => outline(document, item))),
    temporalRelationCount: document.interaction.temporalRelations.length,
    temporalRelations: Object.freeze(document.interaction.temporalRelations.slice(0, 100).map(item => Object.freeze({
      id: item.id, label: item.label || item.id, relationType: item.relationType,
      source: item.sourceRef.id, target: item.targetRef.id
    }))),
    changesFromParent: parent === undefined ? null : compareKnowledgeSnapshots(parent.document, document)
  });
}

/** Epistemic evidence, reasoning, alternatives and origin are displayed separately. */
export function projectClaimWhy(document: MifDocument, claimId: string): Readonly<Record<string, unknown>> {
  const explanation = explainClaim(document, claimId);
  const resolve = indexLookup(document);
  const inter = document.interpretation;
  const confidences = inter.confidenceAssessments.filter(item => item.targetRef.id === claimId);
  return Object.freeze({
    claim: outline(document, explanation.claim),
    reviewerNote: explanation.claim.contextualNote ?? null,
    scope: explanation.claim.scopeRefs.map(resolve),
    responsibleAgent: resolve(explanation.claim.responsibleAgentRef),
    evidence: explanation.evidenceRelations.map(item => ({
      id: item.id,
      relationType: item.relationType,
      source: resolve(item.evidenceRef),
      responsibleAgent: resolve(item.responsibleAgentRef)
    })),
    justifications: explanation.justifications.map(item => ({
      id: item.id,
      reasoning: item.reasoning,
      limitations: item.limitations ?? null,
      createdAt: item.createdAt,
      method: item.methodRef ? resolve(item.methodRef) : null,
      responsibleAgent: resolve(item.responsibleAgentRef),
      premiseClaims: item.premiseClaimRefs.map(resolve),
      evidenceRelationIds: item.evidenceRelationRefs.map(ref => ref.id)
    })),
    relatedClaims: explanation.claimRelations.map(item => ({
      id: item.id, relationType: item.relationType,
      direction: item.sourceClaimRef.id === claimId ? "outgoing" : "incoming",
      otherClaim: resolve(item.sourceClaimRef.id === claimId ? item.targetClaimRef : item.sourceClaimRef)
    })),
    statusRevisions: explanation.statusRevisions.map(item => ({
      id: item.id,
      fromStatus: item.fromStatus,
      toStatus: item.toStatus,
      reason: item.reason,
      recordedAt: item.recordedAt,
      responsibleAgent: resolve(item.responsibleAgentRef),
      method: item.methodRef ? resolve(item.methodRef) : null,
      justificationIds: item.justificationRefs.map(ref => ref.id),
      citedEvidence: item.evidenceRefs.map(resolve)
    })),
    confidence: confidences.map(item => ({
      id: item.id, value: item.value, scale: item.scale,
      responsibleAgent: resolve(item.responsibleAgentRef)
    })),
    provenance: {
      derivations: explanation.provenanceDerivations.map(item => ({
        id: item.id, derivationType: item.derivationType,
        derived: resolve(item.derivedRef), inputs: item.inputRefs.map(resolve),
        execution: resolve(item.executionRef)
      })),
      leaves: explanation.provenanceLeafRefs.map(resolve)
    }
  });
}
