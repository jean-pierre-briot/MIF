# ADR: Read-only Knowledge Inspector over archived MIF Workspace versions

**Status:** Proposed — UI PoC validated, not an official alpha.8 release.
**Date:** 2026-10-23
**Code base:** `0.4.0-alpha.7` plus Combined Justification/Allen and Workspace History PoCs.

## Context

MIF stores Claims, EvidenceRelations, optional Justifications, ClaimRelations and ClaimStatusRevisions in each scientific document. Earlier PoCs preserved immutable whole-document snapshots and a per-session, append-only history of archive events. Before this change, the user could consult the archives only through JSON endpoints, not within the MIF local Workspace.

## Decision

1. Introduce a small, collapsible, **read-only** Knowledge Inspector below the new-session panel in the existing `web/metrics-report.html`. No replacement framework, database or separate SPA.
2. Let the existing session selector open the matching history automatically. The archive selector chooses a recorded **history event**, not just a digest, because several events may refer to the same content with distinct parent relationships.
3. Compute independent, transient server-side View projections from the **integrity-checked archived document**:
   - available Claims and supported temporal relations;
   - `Why?`: directly linked EvidenceRelations, explicit Justifications, alternatives, status decisions, and upstream Derivations;
   - `What changed?`: Claim creation/removal/changes relative to the event's *recorded parent snapshot*, including status-decision reasons if present;
   - recognition `Why?`: predicate replay by the existing `explainTemporalRelation` service, limited to its supported rules.
4. Reuse existing `explainClaim`, `explainTemporalRelation`, history archive and integrity checks. No new persistent EntityReference version scheme, Reasoner, ClaimStatus update policy or TMS.
5. Never imply that a historical reconstruction or epistemic status is scientific truth. An EvidenceRelation does not substitute for an explicit Justification; unsupported temporal predicates return `notEvaluable`.
6. Render all new evidence and user-authored Claim content using DOM `textContent`, never interpolated HTML. Keep snapshot/session identifiers constrained to the existing local-session context.
7. An older Workspace session without an archive displays an explicit no-history message; the UI does not invent a retroactive version.

## View contracts

`src/workspace/knowledge-inspector.ts` adds two pure projections:

- `projectSnapshotKnowledge(document, snapshotId, parent?)` returns Claim outlines, a bounded list of temporal relations and changes from an optional parent document.
- `projectClaimWhy(document, claimId)` returns an evidence/justification/revision/provenance view for the chosen Claim.

HTTP GET endpoints, read-only:

```
/api/sessions/:name/history/sha256-<digest>/knowledge?event=<event-id>
/api/sessions/:name/history/sha256-<digest>/knowledge/claims/<encoded-claim-id>
/api/sessions/:name/history/sha256-<digest>/knowledge/relations/<encoded-relation-id>
```

The Claim and relation projections are always anchored to the specified archived snapshot, never today's document. The event-specific summary additionally uses the correct recorded `parentSnapshotId`.

## Limits and follow-up

- No inline editing, status-changing button, automatic interpretation, or saving draft annotations in this PoC. Existing review drafts are exported as JSON and merged through the existing `npm run merge:interpretation -- ...` CLI, which archives a reviewed version.
- `What changed?` intentionally reports **Claim-level changes**. A snapshot can differ in observations or metric results even if the Claim-level comparison is empty. All such changes are explicitly outside this first UI's comparison scope.
- Only the first 100 temporal relations are listed to bound browser controls; remaining relations stay in the archived document.
- Existing recognition replay covers `before`, `meets`, and `equal` for the documented SegmentInteractionReconstructor 0.1.0 implementation. Other interval labels and missing provenance yield `notEvaluable`; this is **not a complete Allen algebra implementation**.
- Archive SHA-256 checks provide content integrity, not authorship authentication or transactional guarantees.
- A future alpha.8 candidate should test larger real-world sessions, and consider a compact graph View only when it adds value beyond the textual traces.

## Acceptance

- The original 26 tests continue to pass.
- Two additional tests cover deterministic View projections, document identity, status changes and reasons, and the actual HTTP endpoints for two historical versions.
- Browser QA navigates a saved synthetic Workspace session, displays an added Claim and its evidence/provenance, returns to the initial version, and replays a `meets` criterion without JavaScript errors.
- All 28 tests pass, with no changes to import, reconstruction, MIDI routing, metrics or persistent MIF document schemas.
