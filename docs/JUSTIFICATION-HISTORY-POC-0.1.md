# MIF Justification & Claim History — Experimental PoC 0.1

**Base code:** `music-interaction-framework-reference-kernel@0.4.0-alpha.7` / document `mifVersion: 0.4a`.

**Scope:** Source-only proof of concept; not a new stable MIF Reference Model or released package. It leaves MIDI loading, reconstruction, metrics, workspace, HTML UI, and recorded sessions untouched.

## 1. What the existing implementation already does

- `src/interpretation/model.ts`: `Claim` with current `ClaimStatus`, `EvidenceRelation`, `ConfidenceAssessment`.
- `src/provenance/model.ts`: `ResponsibleAgent`, `Method`, `MethodVersion`, `Execution`, `Derivation`.
- `src/interpretation/draft.ts`: reviewed annotations become Claims and evidence links, with provenance.
- `src/document/entities.ts` and `src/validation/document-validator.ts`: document-wide entity indexing and reference validation.
- `src/serialization/json.ts`: round-trip JSON serialization and structural parsing.

The existing code does **not** yet implement `Justification`, `ClaimRelation`, a persistent revision history, `Situation`, `Pattern`, or a general-purpose `JustificationGraph` class, although some of these concepts exist in the broader written Reference Model.

## 2. Minimal experimental additions

Three **optional** arrays under `document.interpretation`:

- `justifications?: Justification[]`: explicit reasoned argument targeting a Claim; references already stored `EvidenceRelation`, optional premise Claims and Method, and a ResponsibleAgent.
- `claimRelations?: ClaimRelation[]`: e.g., `alternativeTo`, `compatibleWith`, `contradicts` between existing Claims. `alternativeTo` never implies exclusivity by itself.
- `claimStatusRevisions?: ClaimStatusRevision[]`: append-only history of **explicit human/service decisions** to change a Claim's status, including prior/new status, reason, responsible agent, contextual evidence and justification.

All use normal `MifEntity` identity and `EntityReference`. The PoC registers itself as a document extension: `mif-justification-history-poc`, version `0.1.0`.

Importantly, an observation arriving does not automatically revise a Claim. A separate evaluation produces a review event. Past Justifications are preserved. Status is different from ConfidenceAssessment.

A `JustificationGraph` is presently an **on-demand projection** through `explainClaim`, backed by persistent, typed objects and links rather than a new duplicated stored graph. The projection traverses existing `Derivation`s upstream from a Claim's evidence. This is deliberately not a TMS.

## 3. Recognition versus interpretation

This PoC adds explicit Justifications for **interpretive Claims only**, matching the present alpha.7 code. Descriptive recognition is currently represented by `Qualification` (`detectionMethod`, `supportingRefs`, `status`) and processing `Derivation`/`Execution` provenance. The generic `Situation` and `Pattern` conceptual types are **not yet implemented** in this kernel. We should refine recognition justifications when their design is ready rather than hard-code a redundant recognition type prematurely.

## 4. Hand-worked test (synthetic; not clinical data)

1. The original reference-session **descriptive** Claim remains supported: pitch range changed.
2. Introduce causal H1 (`proposed`): preceding partner intervention influenced the change.
3. J1 cites the trajectory and descriptive Claim as a fallible interpretation. Human review changes H1 from `proposed` to `supported` (revision REV1).
4. Introduce H2 (`proposed`): variation may derive from the player's earlier musical material. Link H2 `alternativeTo` H1. H2 is not assumed true and may coexist with H1.
5. Human review records REV2: H1 `supported` → `contested`. J1 and REV1 remain intact. The original measured/descriptive Claim is **not** demoted.
6. Serialize and reload; validate every relation; verify the legacy alpha.7 format and review-draft merge still work.

The fixture intentionally does **not** assert that a numerical measure demonstrates a causal intervention or computed motif similarity.

## 5. Integration and compatibility

Files touched: `src/interpretation/model.ts`, `src/interpretation/justification-service.ts` (new), `src/document/entities.ts`, `src/validation/document-validator.ts`, `src/serialization/json.ts`, `src/interpretation/draft.ts`, `src/index.ts`, `src/test/justification-history-test.ts` (new), `package.json`, this document.

- Old alpha.7 JSONs remain valid because the arrays are optional; when present their shapes and references are checked.
- `mergeInterpretationDraft` now preserves additional interpretation collections rather than inadvertently discarding them.
- The existing UI and MIDI pipeline are not altered.
- `npm test`: 22 previous tests + 1 new test = **23 passed** on an isolated copy of the provided ZIP source.

### Apply to an unchanged copy of alpha.7

First verify your Git working tree is clean and back it up as appropriate. From the **MIF project root** (the directory containing `package.json`):

```sh
git status
git apply --check ~/Downloads/MIF-Justification-History-PoC-alpha7.patch
git apply ~/Downloads/MIF-Justification-History-PoC-alpha7.patch
npm test
```

These instructions assume you downloaded the accompanying patch into `~/Downloads`. If `git apply --check` fails, **do not force the patch**: compare the working code with the August 2026 alpha.7 snapshot first. The PoC has no user-facing UI yet; running your normal workspace will look unchanged.

## 6. Open design issues before a release

- Should generic `Situation` recognition histories ultimately use their own Justification type, or remain expressed through `Derivation` + qualifying criteria? Avoid representing the same production step twice.
- Should `ClaimStatusRevision` be generalized later to a reusable `Revision` across model objects? Only if multiple real use cases need it.
- Should review events refer to a dedicated `Interpretation` and scope/protocol to distinguish differing assessors and contexts? Needed for richer multi-reviewer comparisons.
- `explainClaim` traverses stored upstream provenance but does not perform epistemic inference, TMS revision, causal analysis, confidence calibration, or graph visualization.
- Current service revalidates the entire document after each append; optimize if profiling large sessions shows a problem.

**Principle:** minimal durable reasoning history, no new knowledge engine and no premature specialization to the Continuator.
