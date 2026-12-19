# ADR: Explain deterministic temporal recognition through existing provenance

**Status:** Proposed for architectural review, validated by a source-level PoC.
**Scope:** MIF TypeScript Reference Kernel `0.4.0-alpha.7` + experimental Justification/History PoC.
**Date:** 2026-10-22.

## Context

MIF already stores `TemporalRelation` between reconstructed `InteractionSequence` objects, and a `Derivation` referencing the two input sequences plus a reconstruction `Execution`. That execution links to `MethodVersion` and `ParameterSet`, including `relationEpsilonSeconds`.

The interpretation PoC separately stores `Justification`, `ClaimRelation`, and `ClaimStatusRevision`. The open question is whether deterministic recognition also requires a persisted interpretive-style `Justification` object.

Our hand-worked test is A = [0,2] seconds and B = [3,5] seconds. The reconstruction method labels `A before B` using the expression `A.endSeconds < B.startSeconds - epsilonSeconds`.

## Decision for this PoC

1. **Use the existing derivation/provenance records** to explain who or what constructed a temporal relation, from which two sequences, using which method version and epsilon.
2. **Add a transient predicate replay View**, `explainTemporalRelation(document, relationId)`, that evaluates the explicitly supported stored relation against the *current* stored input extents and recorded epsilon.
3. **Do not introduce a second persisted `RecognitionJustification` entity**, nor a generic `Situation`, `Pattern`, `JustificationGraph` database, or inference engine for this case.
4. **Fail closed on missing or unsupported information.** Report `notEvaluable` when an input, derivation, execution, method version or numeric epsilon cannot be established. Never silently choose default parameters for a legacy document.
5. **Keep provenance and epistemic support distinct.** The derivation explains origin; the predicate check explains why the declared temporal relation is consistent with the available numerical data. Neither proves that the source MIDI timing perfectly represents the physical performance.

## API and semantics

`explainTemporalRelation` does not mutate any MIF object. It returns:

- recognized relation, current source/target interval extents;
- derivation, execution, method-version and parameter-set references when available;
- evaluated predicate and numerical operands when a supported rule can be replayed;
- outcome: `consistent`, `inconsistent` or `notEvaluable`;
- the reason for that outcome.

The replay is limited to the *actual* SegmentInteractionReconstructor `0.1.0` implementation (`mif:segment-interaction-reconstructor`). The PoC implements proof checks for `before`, `meets`, and `equal` only.

**Important:** The current kernel's `TemporalRelationType` has seven labels; it is not a complete implementation of Allen's thirteen basic interval relations. In particular, this PoC must not claim to explain unsupported labels, nor claim Allen composition, full algebraic closure or temporal CSP solving.

## Hand-run acceptance scenario

1. Create two synthetic single-note segments: A=[0,2], B=[3,5].
2. Invoke the existing `SegmentInteractionReconstructor`, producing a `before` `TemporalRelation` with stored `Derivation`, `Execution`, `MethodVersion` and `relationEpsilonSeconds=0.000001`.
3. Call `explainTemporalRelation`; obtain the explicit check `2 < 3 - 0.000001` and outcome `consistent`.
4. Change the stored label to `meets` without changing the intervals; replay produces `inconsistent` while structural document validation alone remains satisfied.
5. Remove provenance, remove epsilon, or provide an unrecognized method version: replay produces `notEvaluable`, not a fabricated confirmation.
6. Test `meets` (with nonzero tolerance) and `equal`, persistence round-trip and untouched original records.

## Relationship to interpretive justification

- **Descriptive recognition:** existing `Derivation` + `Execution` + `ParameterSet`, plus a transient predicate check.
- **Interpretive Claim:** persistent `EvidenceRelation` + `Justification`, with optional `ClaimRelation` and explicit human/service-driven `ClaimStatusRevision`.
- **Shared principle:** every scientifically meaningful assertion should expose its inputs, method, scope and limitations, and be explainable by navigation through evidence and provenance.

This architecture does **not** imply that all future probabilistic or context-dependent `Situation` recognizers can be explained by deterministic predicate replay. That is a separate future case.

## Caveat: historically faithful explanations

The replay uses the temporal extents currently held in the MIF document. If input sequences are overwritten rather than versioned, the result cannot necessarily reproduce an earlier execution. Therefore, a later release seeking fully recoverable historical recognition must ensure immutable/version-addressable inputs or preserved observation snapshots, and must maintain derivation references to the correct versions.

An `inconsistent` outcome may reveal changed inputs, outdated parameters or a bad label; it does not automatically prove that the historical recognition was originally incorrect.

## Consequences and non-goals

- No change to MIDI adapters, reconstruction algorithms, web UI or persistence schema.
- Existing JSON remains valid; some old hand-constructed temporal relations cannot be rechecked and correctly yield `notEvaluable`.
- Any deeper multi-agent Situation recognition, full thirteen-relation Allen implementation, constraint propagation, causal analysis, TMS, or knowledge-status maintenance remains out of scope.
- The next release candidate should decide whether this transient explanation service is sufficient as an initial standard inspection API, and how input versioning is enforced for science-grade reproducibility.

## Verification

Run from the project root:

```sh
npm test
npm run demo:allen:why
```

Expected: 24 test scripts passing (22 baseline + previous Claim-History PoC + this temporal-recognition PoC); the CLI prints the evaluated numerical rule and result for the synthetic example.
