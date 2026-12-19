# Music Interaction Framework — 0.4.0-alpha.7-investigation.2

This investigation PoC extends Alpha.7 with a metric-selection matrix, self-similarity and available-material comparisons, independent phrase-gap configuration and exploratory timing diagnostics. PoC 2 adds distinct editable producer instances with automatic labels, historical reference windows and an exploratory multidimensional regime assessment. See [PoC 1](docs/INVESTIGATION-POC-1.md) and [PoC 2](docs/INVESTIGATION-POC-2.md).

Alpha.7 provides a local browser workspace for importing Logic Pro or Web Continuator traces, running the complete MIF pipeline, saving the scientific analysis document and presentation view, and immediately reviewing the results.

## Public research prototype

This source-only release contains no recorded experimental sessions, MIDI files,
clinical data, saved analysis documents, or experimental exports. Synthetic
fixtures are constructed programmatically by the tests and demonstration
commands. Keep research traces and their derived data outside version control.
The purpose of MIF is explainable investigation, not clinical assessment.

The implementation is an evolving research prototype; the current version
retains the scientific model and analysis functionality of Investigation PoC 2.

## Start the workspace

```bash
npm ci
npm test
npm run workspace
```

The command builds MIF, starts a server bound to `127.0.0.1:8765`, and opens the browser. Stop it with `Ctrl-C`.

Alternative options:

```bash
npm run workspace -- --no-open
npm run workspace -- --port=8877
```

## Optional synthetic investigation example

The interface example used in the research manuscript can be reproduced locally
without any recorded performance. After building, from the repository root:

```bash
node scripts/generate-synthetic-demo.mjs . ./workspace/sessions
npm run workspace
```

Open the saved **Synthetic-demonstration** session. The generator creates the
MIDI and derived analyses locally under the ignored workspace directory. It
simulates both producers; it does not call the Continuator or record a person.

## Logic Pro workflow

1. Choose **Logic Pro — one multi-track MIDI file**.
2. Select the exported `.mid` file.
3. Inspect every note-bearing track detected by MIF.
4. Review suggested roles and automatic labels; explicitly select the same producer instance only when tracks represent the same producer. The channel-group suggestion is optional and must be reviewed.
5. Set the silence threshold and profile.
6. Press **Analyze and visualise**.

## Web Continuator workflow

1. Choose **Web Continuator — folder of alternating MIDI files**.
2. Select the trace folder.
3. Review the preflight count of player, generated, and unresolved filenames.
4. Press **Analyze and visualise**.

Expected naming includes terms such as `input`, `player`, or `human` for human contributions and `generated`, `continuator`, or `output` for system contributions.

## Saved session structure

```text
workspace/sessions/<session-name>/
    source/
    source-manifest.json
    <session-name>.analysis.mif.json
    <session-name>.metrics-view.json
```

Source traces are copied into the local workspace for reproducibility. Existing session names receive a suffix instead of being overwritten. Workspace contents are local research data; do not add them to version control.

## Reopen work

The interface can:

- open a saved workspace session;
- load a `*.metrics-view.json` file directly;
- load a `*.analysis.mif.json` document and project its persisted results into a new view without re-importing MIDI or recomputing metrics.

## Command-line workflows remain available

```bash
npm run analyze:midi -- \
  two-track /path/session.mid results/session \
  --silence=1.0 --profile=continuator

npm run analyze:midi -- \
  alternating /path/session-folder results/session \
  --profile=continuator

npm run project:metrics-view -- session.analysis.mif.json
npm run validate:mif -- session.analysis.mif.json
npm run inspect:mif -- session.analysis.mif.json
```

## Review capabilities

The report retains:

- Plotly charts and heatmaps;
- trajectory summaries;
- visible selection of supporting evidence;
- linked playback of one contribution or a directional pair;
- explicit participatory Claims and evidence relations;
- interpretation-draft export;
- A4 landscape printing and PDF archiving.

## Privacy and execution boundary

The server listens only on the local loopback interface. Browser-selected files are sent to that local process, not to an Internet service. The browser selection also avoids requiring Node to read protected macOS folders directly.

```text
selected source bytes
    != ObservationModel
analysis.mif.json
    != metrics-view.json
selected evidence
    != playback
    != Claim
```

## Development verification

```bash
npm run check
npm test
npm run demo:files
```

Twenty-two executable tests pass in alpha.7.
