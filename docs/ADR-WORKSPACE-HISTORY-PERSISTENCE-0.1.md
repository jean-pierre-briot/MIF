# ADR — Session-local, append-only preservation of MIF document history

**Status:** Proposed / PoC implemented and tested; not yet a stable `0.4.0-alpha.8` release.
**Base:** `0.4.0-alpha.7` plus Justification/Claim-History, Allen Explanation, and Document Snapshot PoCs.
**Date:** 2026-10-22.

## Context

The current local Workspace stores, for each imported session, the source MIDI, a source manifest, a serialized analysis MIF document and a derived metrics-view. The HTTP server has **no write route for interpretation revision**. The separate `merge:interpretation` CLI creates a `.reviewed.mif.json` file. Neither path historically retained document snapshots or a navigable version history.

A historical Justification can become misleading when a referenced object has the same id but different content after correction. The previous PoC added `MifDocumentSnapshot`, content addressing and snapshot-specific references, but did not persist them.

## Decision — bounded PoC

1. **Archive only significant scientific states**, not every View or computation. On successful new Workspace analysis via `/api/analyze`, retain the initial analysis document. On `merge:interpretation` performed within a recognised session directory, retain the base document before writing and the reviewed result after writing. When overwriting an existing reviewed output, retain its previous contents first. `saveReviewedMifDocument` is also available for future explicit Claim-status revisions.
2. **Session-local and separate from the Reference Model:** `workspace/sessions/<session>/history/{snapshots,events}`. The main MIF document schema, its entity ids and its provenance graph are unchanged.
3. **Snapshots:** compressed JSON envelopes (`<sha256hex>.snapshot.json.gz`). The `snapshotId` still hashes the **uncompressed `documentJson`**, as defined by the existing snapshot API; compression is only a storage detail. Existing files are never overwritten, and their contents are verified if encountered again.
4. **Event journal:** immutable JSON event files named by ISO timestamp and random UUID. Each event identifies a snapshot, action (`analysis-created`, `review-baseline`, `interpretation-reviewed`, `pre-overwrite` or `manual-checkpoint`), source file and optional parent snapshot. Same-content versions reuse snapshot bytes, while distinct actions can remain separately traceable. No shared mutable `index.json` is needed.
5. **Atomic visibility:** completed snapshots and event records are linked from temporary files into their final names. Reviewed document outputs are replaced using same-directory atomic renames. In case of interruption, a complete snapshot may exist without its event, or a committed reviewed output may precede its event. These cases are recoverable manually; they are not silently disguised as success.
6. **Read-only local HTTP routes:**
   - `GET /api/sessions/<name>/history` — session's historical events and URLs.
   - `GET /api/sessions/<name>/history/sha256-<hex>` — verified historical snapshot.
   The Workspace continues binding only to `127.0.0.1`.
7. **No automatic retroactive migration:** sessions created before this feature return an empty history until a new version is explicitly archived.

## Example directory structure

```text
workspace/sessions/Example/
  Example.analysis.mif.json
  Example.metrics-view.json
  Example.reviewed.mif.json
  source-manifest.json
  source/
  history/
    snapshots/
      <64-hex-digest>.snapshot.json.gz
      ...
    events/
      2026-10-22T15-00-00.000Z_<uuid>.json
      2026-10-22T15-01-00.000Z_<uuid>.json
      ...
```

`MifDocumentSnapshot.capturedAt` records the **first archived copy of those bytes**. Each event separately records the time of its scientific operation; deduplicating content does not erase events.

## Semantics of revisions

- A new observation does not automatically change a Claim's status. Only an explicit evaluation may do so.
- A `ClaimStatusRevision` inside the MIF document is the reasoned scientific change; a Workspace history event archives the exact enclosing document state that held it.
- The journal supports alternative and competing hypotheses without resolving their scientific truth.
- The Workspace archive **does not itself reason**, select a preferred explanation, or make a new `Situation`/`Pattern` class necessary.

## Tests

The new `workspace-history-persistence-test.ts` verifies:

- initial archive on Workspace import;
- compressed content and integrity-checking;
- preservation and deduplication of baseline evidence;
- persistence of reviewed interpretations and parent links;
- two status-revision states, with the prior Claim status still available;
- prior-output preservation before overwrite;
- rejection of archive corruption and unsafe snapshot identifiers.

An additional manual end-to-end HTTP smoke test exercises `/api/analyze`, history listing, snapshot retrieval, and the real `merge:interpretation` command.

**Suite:** 26/26 tests on the isolated augmented source tree.

## Scope limits and future work

- The synchronous library function `analyseWorkspaceSession()` retains its original API and does **not** itself archive; the new async Workspace/browser entry point `analyseAndArchiveWorkspaceSession()` does. The real HTTP `/api/analyze` path uses the latter.
- Edits to `.mif.json` files made manually or by other software outside the archiving service remain untracked until a new checkpoint. The CLI `merge:interpretation` is the currently supported interpretation-saving trigger; the Workspace has no interactive edit/write endpoint yet.
- A directory snapshot is a recovery record, not a tamper-proof authenticating signature. SHA-256 detects a mismatch against an existing content id, but does not authenticate the event journal or authorship. Backups and filesystem permissions still matter.
- The crash boundary across the MIF output and its journal is not a full multi-file ACID transaction; there is no automatic repair or garbage collection.
- Full document snapshots can still have storage cost, although gzip and content deduplication reduce it. We intentionally avoid deltas and object-level version resolution until profiling demonstrates a need.
- No history timeline GUI and no automatically triggered archiving for status revisions made through future interfaces yet.

## Consequences

Historical evidence can be retrieved reliably *when it has been archived*, without changing all existing entity references or implementing a general TMS. The Workspace remains usable for older MIF documents. The scope is intentionally limited to durable local scientific records, leaving richer review workflow and visualization to a later increment.
