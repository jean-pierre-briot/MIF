# Migration from MIF 0.3.1

MIF 0.3.1 validated the separation:

```text
MetricResult -> Presenter -> PresentationModel -> Renderer
```

That result remains accepted and will be reused.

The 0.4a Reference Model requires a deeper correction to the domain kernel. In 0.3.1, `Participant` and `InteractionSession` were located in the Observation Model and `Knowledge` grouped structural occurrences, evidence, and hypotheses. The new kernel replaces those shortcuts with explicit layers.

| 0.3.1 concept | 0.4a direction |
|---|---|
| Observation `Participant` | Interaction `Participant` |
| Observation `InteractionSession` | `ObservationSession` + reconstructed `InteractionSession` |
| `SequenceOccurrence` | `Segment` and/or `InteractionSequence`, according to layer |
| generic `Evidence` object | AnalysisResult plus explicit EvidenceRelation to a Claim |
| `Hypothesis` | Claim within an Interpretation context |
| `TransformationExecution` | specialised execution with MethodVersion, ParameterSet, inputs, outputs, and agents |
| `SupportRelation` | EvidenceRelation or ClaimRelation |

The 0.3.1 presentation and rendering design is not removed. It will be adapted to consume the new AnalysisResult and Investigation objects in a later increment.
