# Release 0.4.0-alpha.6 — Persistent Document Projection and Inspection

## Purpose

Alpha.6 makes `*.analysis.mif.json` a practical, validated entry point rather than only an archival output. A saved analysed or reviewed MIF document can now regenerate the metrics/replay ViewModel without returning to the original MIDI trace and without recomputing metric values.

## Added

- validated MIF document loader (`loadMifDocument`);
- explicit invalid-document error carrying the complete validation report;
- reconstruction of `SessionAnalysisOutput` from persisted entities;
- recovery of the selected AnalysisPlan and target Participant from persisted provenance;
- deterministic reuse of persisted sequence metrics, distributions, directional comparisons, trajectories, and trajectory summaries;
- `npm run validate:mif`;
- `npm run inspect:mif`;
- `npm run project:metrics-view`;
- support for both `*.analysis.mif.json` and `*.reviewed.mif.json`;
- two executable regression tests for document loading and exact ViewModel reprojection;
- a corrected `demo:files` command that generates the analysis document and ViewModel from one pipeline execution, with a shared MIF document identifier;
- all alpha.5 review-interface corrections.

## Epistemic boundary

```text
persisted analysis document
    -> select declared session and analysis plan
    -> recover existing results and their bindings
    -> project a presentation ViewModel

projection != metric recomputation
projection != interpretation
ViewModel != persistent knowledge
```

The projection service follows `AnalysisDefinition.semanticIdentifier`, `AnalysisExecution.inputBindings`, `producedResultRefs`, `IndicatorTrajectory.analysisPlanRef`, and the analysis-orchestration provenance. It does not infer fresh metric values from notes.

## Commands

```bash
npm run validate:mif -- session.analysis.mif.json
npm run inspect:mif -- session.analysis.mif.json
npm run project:metrics-view -- session.analysis.mif.json
```

Optional selectors are `--session=`, `--plan=`, and `--target=`.

## Compatibility

Alpha.6 projects alpha.5 analysed and reviewed documents. The metrics-view schema remains `mif-metrics-view-0.2`; no browser-view migration is required.

## Test status

Twenty tests pass. `persisted-analysis-projection-test` serializes and reloads a complete analysis document, reconstructs its analysis projection, and verifies that the regenerated ViewModel is exactly equal to the original ViewModel for the same generation timestamp.
