# MIF 0.4.0-alpha.2 — MIDI Source Adapters

## Purpose

This increment connects real MIDI trace organisations to the MIF Observation Model without collapsing observation into interaction reconstruction.

## New capabilities

- Standard MIDI format 0/1 parsing;
- tempo-aware tick-to-second conversion;
- note, velocity, channel, track name, and source-locator preservation;
- parser warnings for unmatched and unclosed notes;
- alternating-file import with natural filename ordering;
- multi-track import with conductor-track tolerance;
- explicit or automatic track-to-Source mapping;
- shared Observation Model output;
- import provenance and diagnostics;
- JSON export of an observation-only MIF document;
- command-line import for real multi-track files and alternating-file directories.

## Semantically important decision

The two adapters intentionally do not produce the same segmentation:

- alternating file boundaries are externally observable and may be preserved as accepted Segments;
- tracks in one MIDI file are continuous source streams and do not justify turn boundaries.

This is not an implementation inconsistency. It preserves the distinction between acquisition structure and inferred interaction structure.

## Tests

```text
model-kernel-test: PASS
metric-trajectory-test: PASS
serialization-validation-test: PASS
midi-parser-test: PASS
midi-adapters-test: PASS
midi-import-document-test: PASS
```

## Deferred to alpha.3

- segmentation of continuous multi-track observations;
- Participant creation and attribution;
- InteractionReconstruction and InteractionSequence production;
- Continuator and guided-interaction reconstruction profiles;
- import of real user-supplied MIDI fixtures into regression tests.
