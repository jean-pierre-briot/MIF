# Migration from 0.4.0-alpha.4 to 0.4.0-alpha.5

## Data model additions

`AnalysisResultStructure` adds `trajectorySummary` and `CoreAnalysisResult` adds `TrajectorySummaryResult`.

The interpretation `Claim` may now preserve optional `createdAt` and `contextualNote` fields.

## ViewModel change

The generated presentation schema changes from:

```text
mif-metrics-view-0.1
```

to:

```text
mif-metrics-view-0.2
```

Version 0.2 adds:

```text
mifDocumentId
trajectorySummaries
playbackSequences
```

Existing alpha.4 ViewModels remain displayable by the alpha.5 report, but do not support linked replay or draft merging.

## Analysis counts

One trajectory-summary `AnalysisExecution` and `TrajectorySummaryResult` are added for every created `IndicatorTrajectory`. Tests or scripts relying on exact alpha.4 analysis-result counts must be updated.

## New command

```bash
npm run merge:interpretation -- \
  <analysis.mif.json> \
  <interpretation-draft.json> \
  [reviewed.mif.json]
```

## No hidden interpretation

No existing metric is reclassified as a Claim. Review objects are created only through explicit draft merging.
