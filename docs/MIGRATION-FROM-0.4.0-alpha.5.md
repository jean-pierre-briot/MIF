# Migration from 0.4.0-alpha.5 to 0.4.0-alpha.6

Alpha.6 is source-compatible with alpha.5 and retains the `mif-metrics-view-0.2` schema.

## New workflow

An existing alpha.5 document can be used directly:

```bash
npm run validate:mif -- patient-session.analysis.mif.json
npm run inspect:mif -- patient-session.analysis.mif.json
npm run project:metrics-view -- patient-session.analysis.mif.json
```

The last command writes `patient-session.metrics-view.json` by default. Existing metric values are reused; no MIDI import or metric recomputation occurs.

## Multiple sessions or plans

Specify identifiers listed by `inspect:mif`:

```bash
npm run project:metrics-view -- document.mif.json \
  --session=<interaction-session-id> \
  --plan=<analysis-plan-id> \
  --target=<participant-id>
```

## No data migration required

Alpha.5 `*.analysis.mif.json` and `*.reviewed.mif.json` documents remain valid inputs.
