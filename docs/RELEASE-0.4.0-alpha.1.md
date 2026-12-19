# MIF 0.4.0-alpha.1 — Reference Kernel

## Purpose

Create the first executable kernel aligned with MIF Reference Model 0.4a before integrating real MIDI loaders and the existing visualiser.

## Added

- explicit Observation, Interaction, Analysis, Investigation, Interpretation, and Provenance models;
- a single serialisable `MifDocument`;
- stable typed references and deterministic example identities;
- a validator for identities, references, temporal extents, MIDI values, and trajectory order;
- scalar metric execution service;
- note-count and pitch-range metrics;
- indicator-trajectory construction and global slope calculation;
- minimal Claim, EvidenceRelation, and ConfidenceAssessment;
- complete executable reference scenario;
- three regression tests and JSON round-trip test.

## Deliberately not yet added

- MIDI parsing;
- source-specific loaders;
- Plotly/browser integration;
- advanced metrics and regime analyses.
