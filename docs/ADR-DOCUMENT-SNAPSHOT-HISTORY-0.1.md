# ADR: Preserve historical evidence with content-addressed MIF document snapshots

**Status:** Proposed (PoC validated, not yet adopted as the production retention policy)
**Date:** 2026-10-22
**Code base:** MIF `0.4.0-alpha.7` + Interpretation/Justification PoC + Temporal Recognition PoC.

## Context and problem

MIF's `EntityReference` currently contains `{id, entityType}` only, and `entityIndex` keys entities by their id. The model does **not** retain several versions of an entity with the same id in one `MifDocument`. Adding `version` to `EntityReference` alone would not make historical references resolvable: the storage, entity index, validation and reference consumers would all need to change.

`explainTemporalRelation` currently replays an earlier relation using **the temporal extents present in the document at the time of inspection**. If a source `InteractionSequence` is overwritten without changing its id, the prior recognition can appear inconsistent even though it was correct when computed. A similar problem affects a `Justification` citing an `AnalysisResult` or a `Claim` whose content changes later.

## Decision for the bounded PoC

1. Retain **complete serialized MIF documents** as immutable snapshots when scientific decisions need to be reproducible.
2. Give every snapshot a *content-derived* `snapshotId = sha256:<digest>` of the serialized JSON. The snapshot envelope also carries the source `mif:Document` id and its capture timestamp.
3. Represent a pinned historical reference externally as `(snapshotId, entityType, id)`. No change to the existing in-document `EntityReference` schema, index, validation, or MIDI loader.
4. Restore a snapshot only after checking its SHA-256 digest, its document identity and its structural validity. The caller must retain the snapshot bytes durably.
5. Reuse the existing `explainTemporalRelation` and `explainClaim` on the restored historical document: the View is reconstructed **against that version**, rather than against the latest in-memory objects.
6. Do not implement generic entity-version stores, TMS, conflict solvers, UI timelines, or automatic snapshot retention in this PoC.

## Demonstration and tests

**Temporal recognition:**

- At T1: A = [0,2], B = [3,5], `before` is consistent. Capture snapshot V1.
- At T2: replace A's extent by [0,4] while keeping the entity id (deliberately showcasing the risk of unversioned mutable entities). Capture snapshot V2.
- Replaying the stored `before` in V2 produces `inconsistent` (as expected); replaying the identical relation id in archived V1 remains `consistent` with A = [0,2].
- A `SnapshotEntityReference` pinned to V1 cannot silently resolve against V2.
- JSON serialization of the snapshot envelope round-trips; altered `documentJson` bytes are rejected under the old content identifier.

**Interpretive claim:**

- Capture a descriptive supported Claim at T1.
- Apply a reviewer-driven `ClaimStatusRevision` to contested at T2 and capture V2.
- V1 still displays the original `supported` state; V2 has the recorded revision and `contested` state.

`npm test` now runs **25 scripts** (22 baseline + 3 PoCs). `npm run demo:snapshot:history` prints a JSON summary with both content addresses, source extents, predicate checks and outcomes.

## Relationship to existing reference-model concepts

- `Derivation`, `Execution`, `MethodVersion`, `ParameterSet`: keep tracing the construction of objects **within each version**.
- `EvidenceRelation` and `Justification`: keep representing epistemic support for a Claim **within that version**.
- `ClaimStatusRevision`: keeps a more focused record of status decisions inside the document. Snapshots additionally capture the exact prior *state* of the referenced entities.
- `MifDocumentSnapshot`: an **external archival envelope**, not a new Knowledge Space node and not a substitute for the Justification Graph.

## Limitations / checks before a release candidate

1. **External persistence required.** The PoC exposes capture/restore APIs but does not automatically write snapshots, assign a storage location or guarantee that an archive will be kept. Deleting an archive destroys the historical reference target.
2. **Archival cost.** Repeated full-document snapshots duplicate data. This is acceptable for a proof of concept; explore deltas or object-level snapshots only when empirical size or load time justifies them.
3. **Cryptographic digest is not an authenticity signature.** SHA-256 detects accidental content mismatch against a stored id, but an attacker controlling both the bytes and identifier can forge a new envelope. Signed manifests / remote immutable storage are independent concerns.
4. **Only structural validity is required to capture a snapshot.** `validateMifDocument` does not prove that a scientific relation is true. Historical snapshots faithfully preserve even a scientifically contested state.
5. **No automatic linking of in-document revisions to archive ids yet.** To navigate from a historical `Justification` to a particular retained snapshot in a future Workspace UI, the application will need an explicit archive catalog or sidecar index (without requiring a schema change to every entity).
6. **ID reuse inside the same snapshot is forbidden.** This is already enforced by the existing document validator. Cross-snapshot identity is disambiguated by the content identifier.
7. **Capture timing matters.** The caller must capture and durably archive an earlier state before it is overwritten; this mechanism cannot reconstruct missing past versions after the fact.
8. **Environment.** SHA-256 uses the Web Crypto API, supported by contemporary Node runtimes and modern secure browser contexts; older environments may require an adapter.

## Recommended release policy

Keep this feature experimental for now. Before `0.4.0-alpha.8`, decide how Workspace transactions automatically archive relevant revisions (e.g., before and after applying a `ClaimStatusRevision` or replacing scientific evidence), and how archive ids are exposed in the session browser.

The short-term architectural rule should remain: **persistent scientific references must never silently switch to revised evidence.** If an explicit immutable archived version exists, use it; otherwise the inspector must report that the historical basis is unavailable.
