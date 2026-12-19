import type { EntityReference } from "../core/model.js";
import type { MifDocument } from "../document/model.js";
import type { Derivation } from "../provenance/model.js";
import { validateMifDocument } from "../validation/document-validator.js";
import type { Claim, ClaimRelation, ClaimStatusRevision, EvidenceRelation, Justification } from "./model.js";

const pocExtension = Object.freeze({
  extensionId: "mif-justification-history-poc",
  version: "0.1.0",
  namespace: "interpretation"
});

function withPocExtension(document: MifDocument): MifDocument {
  if (document.extensions.some(item => item.extensionId === pocExtension.extensionId && item.version === pocExtension.version)) return document;
  return Object.freeze({ ...document, extensions: Object.freeze([...document.extensions, pocExtension]) });
}

function validated(document: MifDocument): MifDocument {
  const validation = validateMifDocument(document);
  if (!validation.valid) {
    throw new Error(`Invalid interpretation update: ${validation.issues.filter(item => item.severity === "error").map(item => item.code).join(", ")}`);
  }
  return document;
}

/** Adds recorded reasoning; neither changes the Claim's status nor computes its scientific validity. */
export function appendJustification(document: MifDocument, justification: Justification): MifDocument {
  return validated(withPocExtension(Object.freeze({
    ...document,
    interpretation: Object.freeze({
      ...document.interpretation,
      justifications: Object.freeze([...(document.interpretation.justifications ?? []), justification])
    })
  })));
}

/** An alternative relation does not assert logical exclusivity or trigger a status update. */
export function appendClaimRelation(document: MifDocument, relation: ClaimRelation): MifDocument {
  return validated(withPocExtension(Object.freeze({
    ...document,
    interpretation: Object.freeze({
      ...document.interpretation,
      claimRelations: Object.freeze([...(document.interpretation.claimRelations ?? []), relation])
    })
  })));
}

/** Records an explicit human/service review decision, preserving the transition and old justification. */
export function applyClaimStatusRevision(document: MifDocument, revision: ClaimStatusRevision): MifDocument {
  const target = document.interpretation.claims.find(item => item.id === revision.claimRef.id);
  if (!target) throw new Error(`Unknown Claim ${revision.claimRef.id}`);
  if (target.status !== revision.fromStatus) {
    throw new Error(`Claim ${target.id} currently has status ${target.status}, not ${revision.fromStatus}`);
  }
  if (revision.fromStatus === revision.toStatus) throw new Error("A status revision must change the status");
  const updatedClaims = document.interpretation.claims.map(item =>
    item.id === target.id ? Object.freeze({ ...item, status: revision.toStatus }) : item
  );
  return validated(withPocExtension(Object.freeze({
    ...document,
    interpretation: Object.freeze({
      ...document.interpretation,
      claims: Object.freeze(updatedClaims),
      claimStatusRevisions: Object.freeze([...(document.interpretation.claimStatusRevisions ?? []), revision])
    })
  })));
}

/** A transient, side-effect-free projection of persistent justification records for one Claim. */
export interface ClaimExplanation {
  readonly claim: Claim;
  readonly evidenceRelations: readonly EvidenceRelation[];
  readonly justifications: readonly Justification[];
  readonly claimRelations: readonly ClaimRelation[];
  readonly statusRevisions: readonly ClaimStatusRevision[];
  /** Existing processing provenance: traversed upstream from referenced evidence objects. */
  readonly provenanceDerivations: readonly Derivation[];
  readonly provenanceLeafRefs: readonly EntityReference[];
}

export function explainClaim(document: MifDocument, claimId: string): ClaimExplanation {
  const claim = document.interpretation.claims.find(item => item.id === claimId);
  if (!claim) throw new Error(`Unknown Claim ${claimId}`);
  const byOutput = new Map<string, Derivation[]>();
  for (const derivation of document.provenance.derivations) {
    const bucket = byOutput.get(derivation.derivedRef.id) ?? [];
    bucket.push(derivation);
    byOutput.set(derivation.derivedRef.id, bucket);
  }
  const visitedEntities = new Set<string>();
  const reachedDerivations = new Map<string, Derivation>();
  const leafRefs = new Map<string, EntityReference>();
  const upstream = (ref: EntityReference): void => {
    if (visitedEntities.has(ref.id)) return;
    visitedEntities.add(ref.id);
    const derivations = byOutput.get(ref.id);
    if (!derivations?.length) {
      leafRefs.set(ref.id, ref);
      return;
    }
    for (const derivation of derivations) {
      reachedDerivations.set(derivation.id, derivation);
      for (const input of derivation.inputRefs) upstream(input);
    }
  };
  for (const relation of document.interpretation.evidenceRelations) {
    if (relation.claimRef.id === claimId) upstream(relation.evidenceRef);
  }
  return Object.freeze({
    claim,
    evidenceRelations: Object.freeze(document.interpretation.evidenceRelations.filter(item => item.claimRef.id === claimId)),
    justifications: Object.freeze((document.interpretation.justifications ?? []).filter(item => item.targetClaimRef.id === claimId)),
    claimRelations: Object.freeze((document.interpretation.claimRelations ?? []).filter(item => item.sourceClaimRef.id === claimId || item.targetClaimRef.id === claimId)),
    statusRevisions: Object.freeze((document.interpretation.claimStatusRevisions ?? []).filter(item => item.claimRef.id === claimId)),
    provenanceDerivations: Object.freeze([...reachedDerivations.values()]),
    provenanceLeafRefs: Object.freeze([...leafRefs.values()])
  });
}
