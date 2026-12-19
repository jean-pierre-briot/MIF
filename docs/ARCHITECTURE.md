# Architecture — 0.4.0-alpha.5

## Vertical architecture

```text
External MIDI
    -> Source Adapter
    -> ObservationModel
    -> SilenceSegmenter
    -> Segment
    -> SegmentInteractionReconstructor
    -> InteractionSequence
    -> SessionAnalysisPipeline
    -> AnalysisResult
    -> IndicatorTrajectory
    -> TrajectorySummaryResult
    -> SessionMetricsViewModel 0.2
    -> Plotly / Web Audio / Review UI
    -> InterpretationDraft
    -> explicit Interpretation merge
```

Each arrow remains an explicit service boundary. Persistent model objects are immutable data structures; services perform import, segmentation, reconstruction, analysis, presentation projection, and draft merging.

## Analysis consumes reconstruction

Metrics receive `InteractionSequence` references and resolve observed events through:

```text
InteractionSequence
    -> Segment
    -> ObservedMusicalEvent
```

They do not infer contribution boundaries or Participants from MIDI. This preserves:

```text
Segmentation != Reconstruction != Analysis
```

## Definition, execution, and result

Every computation remains separated into:

```text
AnalysisDefinition
    declares semantics, input roles, result structure, and MethodVersion

AnalysisExecution
    binds concrete inputs, parameters, agent, status, and outputs

AnalysisResult
    contains the produced value or structure
```

Alpha.5 adds:

```text
mif-analysis:trajectoryDescriptiveSummary
    IndicatorTrajectory
        -> AnalysisExecution
        -> TrajectorySummaryResult
```

## Trajectory summary semantics

A `TrajectorySummaryResult` references exactly one `IndicatorTrajectory` and records descriptive statistics over available numeric points.

It does not assert:

```text
progress
engagement
imitation
autonomy
clinical change
```

Those remain possible Claims requiring an explicit Operationalisation, evidence, responsible agent, and justification.

## Presentation and playback boundary

`SessionMetricsViewModel` remains outside `MifDocument`.

```text
persistent MIF objects
    -> presentation builder
    -> chart specifications
    -> trajectory-summary rows
    -> PlaybackSequences
    -> HTML renderer
```

A `PlaybackSequence` is a transient projection of the observed events supporting one `InteractionSequence`. It exists to enable linked listening and does not duplicate the persistent Observation Model.

This preserves:

```text
AnalysisResult != View
ObservedMusicalEvent != browser oscillator
```

## Evidence selection in the View

Every chart point carries identifiers for its supporting objects when available:

```text
ScalarResult or DistributionResult
IndicatorTrajectory
TrajectorySummaryResult
InteractionSequence
reference and target InteractionSequences for comparisons
```

Selecting a point does not create a Claim. It only establishes a candidate evidence set for review.

## Participatory interpretation boundary

The browser exports a neutral `InterpretationDraft` exchange object:

```text
selected evidence identifiers
review author or pseudonym
perspective
Claim content and status
EvidenceRelationType
optional confidence and contextual note
```

The draft is not silently inserted into the persistent model. The CLI merge:

1. verifies the target MIF document and InteractionSession;
2. resolves every evidence identifier;
3. creates explicit human `ResponsibleAgent` objects;
4. creates `Claim`, `EvidenceRelation`, and optional `ConfidenceAssessment` objects;
5. records an interpretation `Execution` and `interpretedFrom` `Derivation`;
6. validates the resulting MIF document.

This preserves:

```text
UI annotation != persistent Claim
Evidence != Provenance
ClaimStatus != ConfidenceAssessment
Participant != ResponsibleAgent
```

A person may be a Participant in the musical session and later a ResponsibleAgent in the review activity without those roles being collapsed.

## Provenance graph

Alpha.5 supports the following chain:

```text
Trace
    -> ObservedMusicalEvent
    -> Segment
    -> InteractionSequence
    -> ScalarResult / DistributionResult
    -> IndicatorTrajectory
    -> TrajectorySummaryResult
    -> Claim through EvidenceRelation
```

The review Claim has interpretation provenance; the evidence object retains its own derivation back to the trace.

## Validation

Validation now additionally checks:

- the `trajectoryRef` of every `TrajectorySummaryResult`;
- finite summary values;
- coherent available and total point counts;
- ordered, finite first differences;
- all interpretation evidence and responsible-agent references after merge.

Conformance validation still does not establish scientific, therapeutic, or clinical validity.

## Architectural guardrails

1. A MIDI track is not a Participant.
2. A Segment is not an InteractionSequence.
3. A temporal neighbour is not automatically a response.
4. A similarity value is not an interpretation.
5. A trajectory slope is not automatically progress.
6. A playback rendering is not a new Observation.
7. Selecting evidence is not creating a Claim.
8. A browser draft is not persistent knowledge until explicitly merged.
9. Claim authorship is represented by a ResponsibleAgent.
10. Missing or insufficient data is not replaced by zero.
11. Metric and summary methods retain explicit definitions, executions, results, and provenance.
12. Presentation and printing remain replaceable without changing scientific results.


## Alpha.6 persistent-document projection

Alpha.6 adds an explicit read path:

```text
JSON bytes
  -> parseMifDocument
  -> validateMifDocument
  -> projectPersistedSessionAnalysis
  -> buildSessionMetricsViewModel
  -> browser report
```

`projectPersistedSessionAnalysis` reconstructs the transient `SessionAnalysisOutput` index from persistent bindings and references. It does not create new `AnalysisResult` objects. The selected target Participant is recovered from the analysis orchestration ParameterSet when available, then from declared RoleAssignments as a fallback. This preserves the architectural distinction between persistent knowledge and transient presentation support.

## Alpha.7 local workspace orchestration

Alpha.7 adds an application boundary around the existing services without moving scientific logic into the browser:

```text
Browser workspace
  -> explicit user file selection
  -> local loopback HTTP API
  -> SourceAdapter
  -> reconstruction and analysis services
  -> persistent MifDocument and source manifest
  -> transient SessionMetricsViewModel
  -> browser rendering and review
```

The browser is an orchestrator and presentation client. MIDI decoding, Observation creation, segmentation, reconstruction, analysis, validation, and persisted-document projection remain TypeScript domain/application services executed by the local Node process.

The workspace stores copied source traces, a manifest, the persistent analysis document, and the replaceable metrics view in one unique session directory. The source manifest records operational inputs but is not itself an ObservationModel.

The server binds to `127.0.0.1`, not to external network interfaces. Browser-selected files are transferred to the local process after explicit user action. This is an execution convenience and privacy boundary, not a change to the Reference Model.

Additional guardrails:

```text
browser File != Trace
source manifest != ProvenanceModel
workspace directory != InteractionSession
HTTP request != AnalysisExecution
server response != persistent knowledge
```
