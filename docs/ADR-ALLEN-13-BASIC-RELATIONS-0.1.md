# ADR — Thirteen Allen basic relations in MIF reconstruction and explanation

**Status:** Experimental, validated by source tests; not yet a formal alpha.8 release.
**Date:** 2026-10-23.
**Baseline:** `0.4.0-alpha.7` + Combined + Workspace History + Knowledge Inspector PoCs.

## Context

SegmentInteractionReconstructor 0.1.0 emitted just seven temporal labels; importantly, `overlaps` was used as a fallback for all remaining cases. The first Knowledge Inspector could replay only `before`, `meets`, `equal`. A user-selected genuine overlap from `Projet21oct26-3.mid` therefore returned `notEvaluable`, even though its recorded bounds satisfied Allen's strict `overlaps` predicate.

## Decision

1. Represent **all 13 Allen basic interval relations** with the existing `TemporalRelationType` and preserve it as a type union. No new `Situation`, `Pattern` or persisted justification entity.
2. Introduce a pure predicate module (`src/interaction/services/allen-intervals.ts`) for thirteen relations and their numerical tests. Each strict inequality uses `x < y - epsilonSeconds`; each endpoint equality is tolerant (`abs(x-y) <= epsilonSeconds`). The inspector prints the individual comparisons.
3. The reconstructor records the classifier **method version 0.2.0** for NEW results. A relation is asserted only when exactly one basic predicate matches for two proper intervals whose durations exceed the recorded epsilon. Otherwise it abstains and adds a diagnostic, rather than assigning a false categorical answer.
4. Legacy **0.1.0** documents are neither changed nor silently relabeled. The explanation service still verifies its original `before`, `meets`, and `equal` criteria; a historical `overlaps`, `during`, or `contains` can be **positively confirmed** as its strict Allen counterpart if uniquely matched. A mismatch in these broad old labels is `notEvaluable`, not `inconsistent`, since v0.1 used different predicates / fallbacks.
5. The same read-only Knowledge Inspector checks the supported predicates. A button permits using a selected archived `TemporalRelation` as evidence in an unsaved review draft when the loaded metrics view and snapshot have the same MIF document identity. No permanent Claim is created without draft export and merge.
6. The recorder continues to link **consecutive sequences ordered by start time**: it does NOT compute all pairwise temporal relations. Therefore the presence of thirteen supported predicate types does not mean every type will occur in a conventional chronological session.
7. This is **basic-relation recognition and local predicate verification**, not an Allen composition table, qualitative constraint network, path consistency solver, causal inference algorithm or complete generalized Situation recognizer.

## Canonical Allen predicates (A relative to B)

| Relation | Predicate before epsilon treatment |
|---|---|
| before | A.end < B.start |
| meets | A.end = B.start |
| overlaps | A.start < B.start < A.end < B.end |
| starts | A.start = B.start, A.end < B.end |
| during | B.start < A.start, A.end < B.end |
| finishes | B.start < A.start, A.end = B.end |
| equal | A.start = B.start, A.end = B.end |
| after | B.end < A.start |
| metBy | A.start = B.end |
| overlappedBy | B.start < A.start < B.end < A.end |
| startedBy | A.start = B.start, B.end < A.end |
| contains | A.start < B.start, B.end < A.end |
| finishedBy | A.start < B.start, A.end = B.end |

## Historicity and limits

A valid archived `0.1.0` `overlaps` was the outcome of a seven-label *classifier*, not a guaranteed strict Allen `overlaps` assertion. In the recorded example A=[92.446875,96.63229166666667] and B=[96.22604166666667,102.51979166666668], strict Allen overlap holds. Replay can therefore now confirm its numerical predicate, but does not retroactively change the provenance algorithm or prove any musician's intentional response.

Near-equalities at finite tolerance need care: multiple relations could pass if intervals are short or boundaries too close. The 0.2.0 reconstructor abstains when durations are not greater than epsilon or there is no unique match. This is an explicit loss of a potentially dubious label, not silent misclassification. Older saved snapshots remain the authoritative record for their original method versions.

The button to transfer an archived relation as review evidence requires a matching MIF document ID. A later edited reconstruction could still replace a relation within the same document ID; for a scientifically clean first review choose the original **analysis-created** snapshot. The downstream merge validates the chosen evidence ID against the document being reviewed.

## Verification

`npm test` passes **30/30 scripts**: 28 previously validated scripts plus a new thirteen-relation test and a review-draft/Claim-evidence test. The new test covers all thirteen relations, their inverses, 441 pairs of positive-duration intervals at zero and small epsilon, provenance replay from full documents, wrong-label detection, legacy 0.1.0 preservation, near-touch boundaries, non-evaluable tiny durations, and JSON persistence. `npm run demo:allen:13` prints the thirteen examples and the supplied 0.40625-second overlap.

The end-user browser draft-integration button also receives HTML/UX regression checks. The locally archived session itself is never modified by this patch.
