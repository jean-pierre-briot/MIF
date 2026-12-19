# Migration from 0.4.0-alpha.3 to 0.4.0-alpha.4

Alpha.3 ended at explicit interaction reconstruction. Alpha.4 adds an analysis and presentation path without changing the alpha.3 reconstruction semantics.

## New source modules

```text
src/analysis/services/music-descriptors.ts
src/analysis/services/distribution-runner.ts
src/analysis/services/interaction-pairing.ts
src/analysis/services/session-analysis.ts
src/analysis/services/reconstructed-analysis-pipeline.ts
src/presentation/model.ts
src/presentation/session-metrics-view.ts
src/app/analyze-midi.ts
web/metrics-report.html
```

## AnalysisDefinition extension

`AnalysisDefinition` now has an optional:

```text
semanticIdentifier
```

Alpha.4-generated definitions use the `mif-metric:` namespace.

## New command

```bash
npm run analyze:midi -- \
  two-track session.mid \
  --silence=1.0 \
  --profile=continuator
```

This produces both persistent analysis knowledge and a presentation projection.

## Existing commands

The following remain valid:

```text
import:midi
reconstruct:midi
demo:midi
demo:interaction
```

## Generated data

Do not commit `dist/` or generated `*.mif.json` / `*.metrics-view.json` files unless the repository policy explicitly requires fixtures. They can be recreated from source.
