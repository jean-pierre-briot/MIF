# ADR — First composed temporal Pattern / Situation recognition (PoC 0.1)

**Status:** Experimental, review before alpha.8; **base:** MIF 0.4.0-alpha.7 plus Combined, Workspace History, Knowledge Inspector, Allen13 and Review Editor patches.

## Decision

Introduce **one reusable Pattern definition** (`mif:pattern:before-overlap-before`, version `0.1.0`) and **read-only recognized Situation projections**. Match a connected chain of four InteractionSequences grounded in exactly three independently verified stored TemporalRelations:

```
prelude --before--> overlapA --overlaps--> overlapB --before--> following
```

Relation identifiers are resolved against an **archived, content-addressed MIF snapshot**, never copied from an unrelated or later document. Input order is irrelevant. A predicate with missing/contradictory provenance (`notEvaluable`/`inconsistent`) is excluded. The four sequences must belong to one InteractionSession.

The projection records a versioned rule, ordered sequence IDs, source relation IDs, the measured central overlap, temporal bounds and producer attributions **when uniquely resolvable**. It does not persist new Pattern or Situation entities, modify the document, or compute a transitive Allen closure.

## Preliminary automated statements

For each recognized configuration, propose three *editable*, *noncommittal* Statements:

1. Descriptive finding: the four-sequence `before–overlaps–before` pattern and measured overlap; the three verified relations are candidate `supports` evidence.
2. Hypothesis H1: the central overlap *might* correspond to a musical response; same three relations are `contextualises` evidence, **not proof**.
3. Hypothesis H2: alternatively it *might* reflect independently timed activity, reconstruction boundaries or an intervention; again `contextualises` rather than proof.

All three start at `proposed`, with no numerical confidence. A researcher must review their text, assign an author, click **Add statement**, export a review draft and explicitly merge it before they become persistent Claims. The Comment/Review note includes the rule's limitations; this is **not yet** a first-class Justification. No `alternativeTo` relation is silently created.

`StatementType` (`descriptive-finding`, `hypothesis`, `interpretation`, `other`) is an **optional property** of generic `Claim` and of `InterpretationDraftAnnotation`. Old MIF and review-draft JSON remain valid without it. No new mandatory MIF class or document-schema migration is introduced.

## Workspace UI and safety

The Knowledge Inspector is placed within the co-interpretation section, rather than at the top of the report. In the local evidence picker, select three linked temporal relations (in any order) and click **Recognize selected relations**. The **Draft descriptive finding / Draft hypothesis** buttons copy, but do not save, suggested content, evidence, status, type and methodological note into the existing editor.

The local server only exposes a **GET** endpoint under the session's own archived snapshot:

`/api/sessions/:name/history/sha256-:digest/knowledge/patterns?relation=:id&relation=:id...`

It requires an existing indexed snapshot and a bounded relation selection; no POST, no writes, no retrieval of unarchived or cross-session documents.

## Non-goals / limitations

- A *turn* requires an explicit operational criterion and participant attribution, not merely a `before` edge. A *tuilage* is a temporal fact; *musical response*, *imitation*, *influence*, *therapeutic change* and *forced-play command* are not deducible from MIDI timing alone.
- The PoC is not a general Allen constraint solver, Pattern language/interpreter, TMS or hypothesis-evaluation engine. Only the single pattern above is implemented.
- All automatically proposed explanatory alternatives are **hypotheses to review**, not measured results. Producer labels are taken from the reconstruction's attributed sources and may themselves be inferred.
- The projection is computed transiently, linked by document snapshot and relation IDs; no historical situation entity is stored yet.
- The current review merge records Claim content, type, evidence links and contextual note; it does not automatically create formal `Justification` or `ClaimRelation` records. That remains a later, separate decision.
- The rich interface was checked statically and through TypeScript/server tests. The Chromium headless runtime in this execution environment could not complete browser startup, so Mac/browser acceptance is still required.

## Verification

- 34 deterministic TypeScript tests, including a four-sequence Pattern recognition, hypothesis safeguards, optional type persistence, API round-trip and UI structure.
- Original archived `Projet21oct26-3` MIF analysis in the user's ZIP: 13 relations, **two** bounded-overlap matches. The later one spans the user's selected sequences at roughly 79.412–107.264 s; its central overlap is exactly **0.40625 s**. This source document has different auto-generated object IDs from the more recent user's Workspace import.
- No alteration to the importers, MIDI event scheduling, metrics or session archive.

## Next design question

Once tested in the Mac Workspace: formalize when a reviewed candidate Situation should become a persistent `Situation`, what justifications should accompany it, and how to add a separate role-aware Pattern for turn-taking. The new interface may then consolidate the rest of the Knowledge Inspector within a common evidence-and-explanation workspace.
