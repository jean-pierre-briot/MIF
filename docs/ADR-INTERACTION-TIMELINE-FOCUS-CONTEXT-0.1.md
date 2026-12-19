# ADR — Interaction Timeline: Focus + Context

Status: experimental, proposed for review (23 October 2026)

## Decision

Provide two synchronized read-only timeline projections within the session review:

1. A **compact overview** of all reconstructed sequences across the full recording, grouped by recorded participant attribution (including unresolved producers).
2. A **detailed evidence window**, automatically fit to the endpoint sequences of the currently selected temporal evidence. Show only relevant sequences by default; optionally include surrounding sequences within that time window.

The overview contains a translucent indicator of the active detail window. Clicking its time axis pans the detail window. The detail has modest zoom controls and an explicit *Focus selected evidence* reset.

A sequence may be added as evidence to the editable draft via a click on its block, **only if** the scientific document associated with the timeline matches the current metrics view. No scientific object is edited by timeline navigation.

## Input and model

Use a snapshot-bound read-only server projection from the existing MIF document:

- InteractionSequences with start/end extents;
- participant attribution (or a clearly labeled unresolved lane);
- recorded TemporalRelations (Allen basic relations as already represented);
- archived Claims and their EvidenceRelations.

No `Timeline` entity, `Turn` entity, new musical ontology, or event-reconstruction algorithm is introduced. The timeline projection is **not** a source of scientific facts.

## Epistemic display policy

- A time block is a reconstructed sequence, not proof of a communicative turn.
- Claim annotations are positioned through their explicit evidence references.
- `supported` statements use a solid edge; `proposed` and `undetermined` statements are italic/dashed; `contested` statements use a dotted edge. The explicit type and status remain visible.
- Locally drafted Claims are labeled *unsaved draft*. Recognizer suggestions are labeled *candidate*, not presented as accepted Claims.
- A forced generation, response, imitation, or therapeutic effect is **never** inferred from an overlap alone.
- The attributes of an unresolved producer are not silently guessed.
- Historical snapshots remain read-only and are never mixed with evidence from another document during editing.

## Rationale

Reviewing an episode requires seeing the small number of evidentiary sequences and their place in the broader interaction. A second large graph of all event-level facts would create unnecessary visual and cognitive complexity. A focus+context timeline solves navigation in the View layer without expanding the Reference Model.

## Deliberate limitations

- This proof of concept draws *sequence intervals*, not all individual MIDI note events. Note-level overlays can be added only when an actual analytic need demonstrates value.
- It shows archived or unsaved annotations but does not issue a ClaimStatus decision.
- Rendering is based on the archival snapshot. Old sessions without snapshots cannot be reconstructed historically.
- Browser click workflow needs validation in Chrome on the researcher's Mac; automated integration tests cover the projection, API, and UI wiring.
- The two panels remain functionally independent: the Knowledge Inspector explains evidence, and the timeline navigates it.
