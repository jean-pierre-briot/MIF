# Release 0.4.0-alpha.7 — Local Session Import and Review Workspace

## Purpose

Alpha.7 makes the complete MIF processing chain controllable from the browser after one local startup command.

```text
explicit source selection in the browser
    -> MIDI inspection and role/track confirmation
    -> import
    -> segmentation
    -> interaction reconstruction
    -> metric and trajectory analysis
    -> MIF validation
    -> persistent workspace files
    -> immediate visualisation and linked listening
```

The local server binds to `127.0.0.1`; source files, analysis documents, views, and annotations remain on the user's computer.

## Main command

```bash
npm run workspace
```

This builds MIF, starts the local workspace server on port 8765, and opens the interface. Alternative options:

```bash
npm run workspace -- --no-open
npm run workspace -- --port=8877
```

## Browser workflow

The top panel of `web/metrics-report.html` now supports:

- Logic Pro: select one Standard MIDI File and inspect all note-bearing tracks;
- explicit Player and Continuator track mapping before analysis;
- Web Continuator: select a folder of alternating MIDI files;
- filename-based preflight counts for player, generated, and unresolved contributions;
- editable session name, reconstruction profile, and silence threshold;
- one-click `Analyze and visualise` orchestration;
- visible pipeline status and adapter diagnostics;
- automatic rendering of the resulting metrics view;
- reopening saved workspace sessions;
- projection of a saved `*.analysis.mif.json` document without MIDI re-import or metric recomputation;
- manual loading of any saved `*.metrics-view.json` file.

## Persistent workspace

Each successful analysis creates a unique directory:

```text
workspace/sessions/<session-name>/
    source/
        selected MIDI files
    source-manifest.json
    <session-name>.analysis.mif.json
    <session-name>.metrics-view.json
```

An existing name receives a numeric suffix such as `-002`; no session is silently overwritten.

The source manifest records source mode, profile, silence threshold, original names and relative paths, stored source copies, and explicit Logic track mappings.

## Local API

The browser uses a small dependency-free Node server:

```text
GET  /api/health
GET  /api/sessions
GET  /api/sessions/<name>/metrics-view
GET  /api/sessions/<name>/analysis
GET  /api/sessions/<name>/manifest
POST /api/inspect-midi
POST /api/analyze
POST /api/project-view
```

Files selected through the browser are transmitted only to the local loopback server. This avoids requiring Node itself to open protected macOS folders such as `~/Music/Logic`.

## Epistemic boundaries

```text
browser-selected bytes != ObservationModel
pipeline execution != rendered report
analysis.mif.json != metrics-view.json
projection from persisted results != metric recomputation
selected evidence != playback != Claim
```

## Tests

Twenty-two tests pass. The two new tests verify:

- Logic inspection, explicit track mapping, alternating-file import, persistent workspace organisation, manifest creation, and coherent MIF/ViewModel identifiers;
- presence of browser import controls, local API integration, persistent-document projection, loopback binding, and workspace storage contract.
