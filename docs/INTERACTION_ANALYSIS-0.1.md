# Interaction Analysis and Trajectories Profile 0.1

## Purpose

This implementation profile defines the alpha.4 vertical slice from a reconstructed `InteractionSession` to metrics, trajectories, and a printable ViewModel.

## Required inputs

```text
one InteractionSession
one or more Participants
one or more InteractionSequences
ParticipantAttributions
source Segments and ObservedMusicalEvents
```

## Target Participant selection

Selection order:

1. explicit `targetParticipantId` supplied programmatically;
2. preferred role terms;
3. first human or human-group Participant;
4. first available Participant.

Preferred role terms are initially:

```text
continuator:humanMusician
guided:learner
reconstruction:humanParticipant
```

The selected Participant is recorded in the analysis ParameterSet.

## Rhythm bins

Default boundaries in seconds:

```text
0
0.0625
0.125
0.25
0.5
1
2
4
Infinity
```

The labels and boundaries may be replaced programmatically, but their cardinalities must remain compatible.

## Pairing policies

### Response

For each target contribution, select the closest preceding contribution attributed to another Participant.

### Following partner

For each target contribution, select the closest following contribution attributed to another Participant.

A contribution may lack one of these pairings. Unequal numbers of participant contributions are valid.

## Availability

A distribution or scalar may be `insufficientData`.

Examples:

- pitch-interval entropy with fewer than two notes;
- positive-IOI distribution with fewer than two distinct onsets;
- cosine or Jensen-Shannon comparison when either distribution is unusable.

No missing value is silently converted to zero.

## Interpretation boundary

The profile computes analytical descriptors only.

It does not infer:

```text
engagement
imitation intention
learning progress
therapeutic improvement
withdrawal
collaboration
```

Such statements require explicit Claims, EvidenceRelations, and Justifications.
