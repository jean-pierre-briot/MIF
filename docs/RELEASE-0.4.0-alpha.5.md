# Release 0.4.0-alpha.5 — Trajectory Review and Co-Interpretation

## Purpose

Alpha.5 turns the alpha.4 metrics report into a first interactive session-review instrument while preserving the MIF epistemic boundaries.

## Added

- `TrajectorySummaryResult` as a first-class AnalysisResult.
- descriptive summaries for every `IndicatorTrajectory`.
- `mif-metrics-view-0.2`.
- replayable projections for every reconstructed contribution.
- linked Plotly point selection.
- local Web Audio playback of one contribution or a directional pair.
- in-browser participatory Claim entry.
- `mif-interpretation-draft-0.1` export.
- CLI merge from interpretation draft to persistent MIF interpretation objects.
- interpretation provenance and validation.
- three new executable tests.

## Trajectory descriptors

Each summary contains initial/final level, net change, mean, extrema, range, standard deviation, global slope, first differences, and mean absolute first difference.

## Interpretation workflow

```text
metrics view
    -> select evidence
    -> listen
    -> enter Claim
    -> export draft
    -> merge CLI
    -> validated reviewed MIF document
```

## Compatibility

The report can still display schema `mif-metrics-view-0.1`, but linked playback and interpretation draft export require schema `0.2`.

The alpha.4 analysed MIF model remains conceptually compatible. Regenerating the analysis is required to obtain trajectory-summary results and the new ViewModel.

## Test status

Seventeen tests pass, including trajectory summaries, playback ViewModel construction, and interpretation-draft merging.
