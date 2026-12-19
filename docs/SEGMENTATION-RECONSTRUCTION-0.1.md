# Segmentation and Reconstruction Profile 0.1

## Scope

This implementation profile defines the alpha.3 vertical path from imported Observation objects to a first InteractionReconstruction.

## Segmentation contract

### Inputs

- `ObservationSession`;
- `SourceSequence`;
- `ObservedMusicalEvent`;
- optional accepted `Segment` objects supplied by an adapter.

### Outputs

- new `Segment` objects;
- updated `ObservationSession.segmentRefs`;
- segmentation `Execution` and direct `Derivation` records.

### Default policy

```text
threshold = 1.0 second
status = accepted
minimum event count = 1
reuse existing accepted Segments = true
```

### Boundary semantics

For an ordered event stream, the active end is the maximum end time of all events already in the current segment. A split occurs only when the next onset is strictly more than the threshold after that active end.

## Reconstruction contract

### Inputs

- accepted Segments;
- observed event-to-Source references;
- ParticipantResolver;
- reconstruction parameters.

### Outputs

- `InteractionReconstruction`;
- `InteractionSession`;
- `Participant`;
- `RoleAssignment`;
- `ParticipantAttribution`;
- `InteractionSequence`;
- `TemporalRelation`;
- `Qualification`;
- reconstruction provenance.

### Ordering

InteractionSequences are ordered by:

1. Segment start time;
2. Segment end time;
3. stable Segment identifier.

### Temporal relation scope

Alpha.3 creates relations only between consecutive InteractionSequences in this ordering.

### Attribution status

Source-to-Participant mapping is normally `inferred`. An unknown Source creates an explicit unknown Participant rather than an empty attribution.

## Profile bindings

### Generic

Uses neutral `reconstruction:` terms.

### Continuator

Uses `continuator:` participant roles and contribution qualifications.

### Guided interaction

Uses `guided:` roles for learner, reference performer, and artificial guide.

## Non-goals

This profile does not infer:

- response relations;
- imitation;
- engagement;
- therapeutic progress;
- pedagogical success;
- forced-generation status;
- interaction episodes or Turns.
