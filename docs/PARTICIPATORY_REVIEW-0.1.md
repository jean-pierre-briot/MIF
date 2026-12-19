# Participatory Review Profile 0.1

## Scope

This profile defines the alpha.5 linked-listening and co-interpretation workflow.

## Roles

A review author may declare a perspective such as participant, therapist, researcher, teacher, musician, or observer. The perspective is contextual metadata; it does not determine epistemic authority automatically.

## Evidence selection

Evidence may include:

- a contribution-level AnalysisResult;
- an IndicatorTrajectory;
- a TrajectorySummaryResult;
- one InteractionSequence;
- a reference/target pair of InteractionSequences.

Selecting an object in the report does not assert that it supports a particular conclusion.

## Draft

The browser exports an exchange object with schema:

```text
mif-interpretation-draft-0.1
```

A draft is not a MIF document and is not persistent framework knowledge.

## Merge

The merge service creates:

```text
ResponsibleAgent
Claim
EvidenceRelation
ConfidenceAssessment, when supplied
interpretation Execution
interpretedFrom Derivation
```

## Privacy

The author field should normally contain a pseudonym in clinical or vulnerable-participant settings. The draft and reviewed MIF document may contain sensitive first-person or therapeutic statements and should be governed accordingly.

## Interpretive limits

Playback and trajectory summaries support discussion. They do not diagnose, grade, or determine engagement, autonomy, progress, or therapeutic outcome.
