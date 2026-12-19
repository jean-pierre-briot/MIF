import { SequentialIdFactory } from "../core/id.js";
import { reference, temporalExtent } from "../core/model.js";
import type { MifDocument } from "../document/model.js";
import type { Trace, Source, ObservedMusicalEvent, SourceSequence, Segment, ObservationSession } from "../observation/model.js";
import type { InteractionReconstruction, InteractionSession, Participant, ParticipantAttribution, InteractionSequence, RoleAssignment, TemporalRelation } from "../interaction/model.js";
import type { ResponsibleAgent, Method, MethodVersion, ParameterSet, Execution, Derivation } from "../provenance/model.js";
import type { AnalysisDefinition, AnalysisExecution, ScalarResult } from "../analysis/model.js";
import type { ResearchQuestion, AnalysisIntent, TargetConstruct, IndicatorSpecification, Operationalisation, AnalysisPlan, IndicatorTrajectory } from "../investigation/model.js";
import type { Claim, EvidenceRelation, ConfidenceAssessment } from "../interpretation/model.js";
import { eventsForInteractionSequence } from "../analysis/services/sequence-events.js";
import { executeScalarMetric } from "../analysis/services/metric-runner.js";
import { noteCount, pitchRange } from "../analysis/services/basic-metrics.js";
import { buildIndicatorTrajectory } from "../analysis/services/trajectory-builder.js";

function freezeArray<T>(items: readonly T[]): readonly T[] {
  return Object.freeze([...items]);
}

function createNotes(
  ids: SequentialIdFactory,
  source: Source,
  pitches: readonly number[],
  start: number,
  spacing: number,
  duration: number,
  labelPrefix: string
): ObservedMusicalEvent[] {
  return pitches.map((pitch, index) => Object.freeze({
    id: ids.next("observed-note"),
    entityType: "mif:ObservedMusicalEvent" as const,
    label: `${labelPrefix} ${index + 1}`,
    sourceRef: reference(source),
    temporalExtent: temporalExtent(start + index * spacing, start + index * spacing + duration),
    pitch,
    velocity: 80
  }));
}

export function buildReferenceSessionDocument(): MifDocument {
  const ids = new SequentialIdFactory("mif-demo");
  const fixedNow = "2026-08-03T18:00:00-03:00";
  const now = () => fixedNow;

  const researcher: ResponsibleAgent = Object.freeze({
    id: ids.next("agent"), entityType: "mif:ResponsibleAgent", label: "Researcher", agentKind: "human", pseudonym: "researcher-A"
  });
  const metricEngine: ResponsibleAgent = Object.freeze({
    id: ids.next("agent"), entityType: "mif:ResponsibleAgent", label: "MIF metric engine", agentKind: "software"
  });

  const importMethod: Method = Object.freeze({
    id: ids.next("method"), entityType: "mif:Method", label: "Two-source demonstration import", description: "Creates source-grounded musical events for the executable reference example."
  });
  const importMethodVersion: MethodVersion = Object.freeze({
    id: ids.next("method-version"), entityType: "mif:MethodVersion", label: "Demonstration import 0.1", version: "0.1", methodRef: reference(importMethod), description: "Deterministic demonstration importer"
  });
  const reconstructionMethod: Method = Object.freeze({
    id: ids.next("method"), entityType: "mif:Method", label: "Source-structured reconstruction", description: "Reconstructs one InteractionSequence from each accepted Segment and attributes it through source structure."
  });
  const reconstructionMethodVersion: MethodVersion = Object.freeze({
    id: ids.next("method-version"), entityType: "mif:MethodVersion", label: "Source-structured reconstruction 0.1", version: "0.1", methodRef: reference(reconstructionMethod), description: "Prototype reconstruction method"
  });
  const noteCountMethod: Method = Object.freeze({
    id: ids.next("method"), entityType: "mif:Method", label: "Note count", description: "Counts observed musical events supporting an InteractionSequence."
  });
  const noteCountMethodVersion: MethodVersion = Object.freeze({
    id: ids.next("method-version"), entityType: "mif:MethodVersion", label: "Note count 1.0", version: "1.0", methodRef: reference(noteCountMethod), description: "Exact event count", implementation: "TypeScript reference kernel"
  });
  const pitchRangeMethod: Method = Object.freeze({
    id: ids.next("method"), entityType: "mif:Method", label: "Pitch range", description: "Maximum MIDI pitch minus minimum MIDI pitch."
  });
  const pitchRangeMethodVersion: MethodVersion = Object.freeze({
    id: ids.next("method-version"), entityType: "mif:MethodVersion", label: "Pitch range 1.0", version: "1.0", methodRef: reference(pitchRangeMethod), description: "Range in semitones", implementation: "TypeScript reference kernel"
  });
  const trajectoryMethod: Method = Object.freeze({
    id: ids.next("method"), entityType: "mif:Method", label: "Indicator trajectory construction", description: "Orders scalar indicator results over player contribution order."
  });
  const trajectoryMethodVersion: MethodVersion = Object.freeze({
    id: ids.next("method-version"), entityType: "mif:MethodVersion", label: "Indicator trajectory construction 1.0", version: "1.0", methodRef: reference(trajectoryMethod), description: "Ordered trajectory construction"
  });

  const emptyParameters: ParameterSet = Object.freeze({
    id: ids.next("parameter-set"), entityType: "mif:ParameterSet", label: "No parameters", values: Object.freeze([])
  });

  const trace: Trace = Object.freeze({
    id: ids.next("trace"), entityType: "mif:Trace", label: "Demonstration two-source MIDI trace", format: "audio/midi", location: "examples/reference-session.mid"
  });
  const playerSource: Source = Object.freeze({
    id: ids.next("source"), entityType: "mif:Source", label: "Player source", sourceKind: "humanInput", traceRefs: freezeArray([reference(trace)])
  });
  const partnerSource: Source = Object.freeze({
    id: ids.next("source"), entityType: "mif:Source", label: "Partner source", sourceKind: "generatedOutput", traceRefs: freezeArray([reference(trace)])
  });

  const playerEvents1 = createNotes(ids, playerSource, [60, 62, 64, 65], 0.0, 0.4, 0.3, "Player 1 note");
  const partnerEvents1 = createNotes(ids, partnerSource, [67, 65, 64], 2.2, 0.4, 0.3, "Partner 1 note");
  const playerEvents2 = createNotes(ids, playerSource, [60, 62, 64, 67, 69, 72], 4.0, 0.32, 0.25, "Player 2 note");
  const partnerEvents2 = createNotes(ids, partnerSource, [72, 71, 69, 67], 6.4, 0.35, 0.25, "Partner 2 note");
  const events = [...playerEvents1, ...partnerEvents1, ...playerEvents2, ...partnerEvents2];

  const observationSessionId = ids.next("observation-session");
  const sourceSequences: SourceSequence[] = [
    Object.freeze({ id: ids.next("source-sequence"), entityType: "mif:SourceSequence", label: "Player source sequence 1", observationSessionRef: { id: observationSessionId, entityType: "mif:ObservationSession" as const }, sourceRef: reference(playerSource), eventRefs: freezeArray(playerEvents1.map(reference)), temporalExtent: temporalExtent(0, 1.5), sourceOrder: 1 }),
    Object.freeze({ id: ids.next("source-sequence"), entityType: "mif:SourceSequence", label: "Partner source sequence 1", observationSessionRef: { id: observationSessionId, entityType: "mif:ObservationSession" as const }, sourceRef: reference(partnerSource), eventRefs: freezeArray(partnerEvents1.map(reference)), temporalExtent: temporalExtent(2.2, 3.3), sourceOrder: 2 }),
    Object.freeze({ id: ids.next("source-sequence"), entityType: "mif:SourceSequence", label: "Player source sequence 2", observationSessionRef: { id: observationSessionId, entityType: "mif:ObservationSession" as const }, sourceRef: reference(playerSource), eventRefs: freezeArray(playerEvents2.map(reference)), temporalExtent: temporalExtent(4, 5.85), sourceOrder: 3 }),
    Object.freeze({ id: ids.next("source-sequence"), entityType: "mif:SourceSequence", label: "Partner source sequence 2", observationSessionRef: { id: observationSessionId, entityType: "mif:ObservationSession" as const }, sourceRef: reference(partnerSource), eventRefs: freezeArray(partnerEvents2.map(reference)), temporalExtent: temporalExtent(6.4, 7.7), sourceOrder: 4 })
  ];
  const segments: Segment[] = sourceSequences.map(sequence => Object.freeze({
    id: ids.next("segment"), entityType: "mif:Segment", label: `Accepted segment for ${sequence.label ?? sequence.id}`, observationSessionRef: sequence.observationSessionRef, eventRefs: sequence.eventRefs, temporalExtent: sequence.temporalExtent, status: "accepted"
  }));
  const observationSession: ObservationSession = Object.freeze({
    id: observationSessionId,
    entityType: "mif:ObservationSession",
    label: "Demonstration observation session",
    traceRefs: freezeArray([reference(trace)]),
    sourceRefs: freezeArray([reference(playerSource), reference(partnerSource)]),
    observedEventRefs: freezeArray(events.map(reference)),
    sourceSequenceRefs: freezeArray(sourceSequences.map(reference)),
    segmentRefs: freezeArray(segments.map(reference)),
    temporalExtent: temporalExtent(0, 7.7)
  });

  const player: Participant = Object.freeze({
    id: ids.next("participant"), entityType: "mif:Participant", label: "Player", participantKind: "human"
  });
  const partner: Participant = Object.freeze({
    id: ids.next("participant"), entityType: "mif:Participant", label: "Partner", participantKind: "softwareSystem"
  });
  const interactionSessionId = ids.next("interaction-session");
  const reconstructionId = ids.next("reconstruction");
  const interactionSequences: InteractionSequence[] = segments.map((segment, index) => Object.freeze({
    id: ids.next("interaction-sequence"),
    entityType: "mif:InteractionSequence",
    label: index % 2 === 0 ? `Player contribution ${Math.floor(index / 2) + 1}` : `Partner contribution ${Math.floor(index / 2) + 1}`,
    interactionSessionRef: { id: interactionSessionId, entityType: "mif:InteractionSession" as const },
    sourceSegmentRefs: freezeArray([reference(segment)]),
    temporalExtent: segment.temporalExtent,
    order: index + 1
  }));
  const attributions: ParticipantAttribution[] = interactionSequences.map((sequence, index) => Object.freeze({
    id: ids.next("participant-attribution"),
    entityType: "mif:ParticipantAttribution",
    label: `Attribution of ${sequence.label ?? sequence.id}`,
    targetRef: reference(sequence),
    participantRefs: freezeArray([reference(index % 2 === 0 ? player : partner)]),
    status: "inferred",
    detectionMethod: "sourceStructure",
    supportingRefs: freezeArray([reference(segments[index]!)])
  }));
  const roles: RoleAssignment[] = [
    Object.freeze({ id: ids.next("role-assignment"), entityType: "mif:RoleAssignment", label: "Player role", participantRef: reference(player), roleTerm: "guided:learner", scopeRef: { id: interactionSessionId, entityType: "mif:InteractionSession" as const }, status: "inferred", detectionMethod: "studyConfiguration" }),
    Object.freeze({ id: ids.next("role-assignment"), entityType: "mif:RoleAssignment", label: "Partner role", participantRef: reference(partner), roleTerm: "guided:partner", scopeRef: { id: interactionSessionId, entityType: "mif:InteractionSession" as const }, status: "inferred", detectionMethod: "studyConfiguration" })
  ];
  const relations: TemporalRelation[] = interactionSequences.slice(1).map((sequence, index) => Object.freeze({
    id: ids.next("temporal-relation"), entityType: "mif:TemporalRelation", label: `${interactionSequences[index]!.label} before ${sequence.label}`, sourceRef: reference(interactionSequences[index]!), targetRef: reference(sequence), relationType: "before", status: "inferred", detectionMethod: "temporalRule"
  }));
  const interactionReconstruction: InteractionReconstruction = Object.freeze({
    id: reconstructionId,
    entityType: "mif:InteractionReconstruction",
    label: "Preferred source-structured reconstruction",
    observationSessionRefs: freezeArray([reference(observationSession)]),
    interactionSessionRef: { id: interactionSessionId, entityType: "mif:InteractionSession" as const },
    status: "preferred"
  });
  const interactionSession: InteractionSession = Object.freeze({
    id: interactionSessionId,
    entityType: "mif:InteractionSession",
    label: "Demonstration interaction session",
    reconstructionRef: reference(interactionReconstruction),
    participantRefs: freezeArray([reference(player), reference(partner)]),
    sequenceRefs: freezeArray(interactionSequences.map(reference)),
    participantAttributionRefs: freezeArray(attributions.map(reference)),
    roleAssignmentRefs: freezeArray(roles.map(reference)),
    temporalRelationRefs: freezeArray(relations.map(reference)),
    qualificationRefs: freezeArray([]),
    temporalExtent: observationSession.temporalExtent
  });

  const importExecution: Execution = Object.freeze({
    id: ids.next("execution"), entityType: "mif:Execution", label: "Demonstration import execution", executionKind: "import", methodVersionRef: reference(importMethodVersion), parameterSetRef: reference(emptyParameters), responsibleAgentRefs: freezeArray([reference(researcher)]), inputRefs: freezeArray([reference(trace)]), outputRefs: freezeArray([reference(observationSession), ...events.map(reference), ...sourceSequences.map(reference), ...segments.map(reference)]), status: "completed", startedAt: fixedNow, endedAt: fixedNow
  });
  const reconstructionExecution: Execution = Object.freeze({
    id: ids.next("execution"), entityType: "mif:Execution", label: "Source-structured reconstruction execution", executionKind: "reconstruction", methodVersionRef: reference(reconstructionMethodVersion), parameterSetRef: reference(emptyParameters), responsibleAgentRefs: freezeArray([reference(metricEngine)]), inputRefs: freezeArray([reference(observationSession), ...segments.map(reference)]), outputRefs: freezeArray([reference(interactionReconstruction), reference(interactionSession), ...interactionSequences.map(reference), ...attributions.map(reference)]), status: "completed", startedAt: fixedNow, endedAt: fixedNow
  });

  const noteCountDefinition: AnalysisDefinition = Object.freeze({
    id: ids.next("analysis-definition"), entityType: "mif:AnalysisDefinition", label: "Note count", version: "1.0", definitionKind: "metric", semanticDescription: "Number of observed musical events supporting one InteractionSequence.", inputSpecifications: freezeArray([{ role: "sequence", acceptedEntityTypes: freezeArray(["mif:InteractionSequence"]), minimumCount: 1, maximumCount: 1 }]), resultStructure: "scalar", methodVersionRef: reference(noteCountMethodVersion)
  });
  const pitchRangeDefinition: AnalysisDefinition = Object.freeze({
    id: ids.next("analysis-definition"), entityType: "mif:AnalysisDefinition", label: "Pitch range", version: "1.0", definitionKind: "metric", semanticDescription: "Maximum minus minimum MIDI pitch for one InteractionSequence.", inputSpecifications: freezeArray([{ role: "sequence", acceptedEntityTypes: freezeArray(["mif:InteractionSequence"]), minimumCount: 1, maximumCount: 1 }]), resultStructure: "scalar", methodVersionRef: reference(pitchRangeMethodVersion)
  });

  const researchQuestion: ResearchQuestion = Object.freeze({
    id: ids.next("research-question"), entityType: "mif:ResearchQuestion", label: "Within-session expansion question", question: "Does the player's musical range expand during the session?", scopeRefs: freezeArray([reference(interactionSession)]), responsibleAgentRef: reference(researcher)
  });
  const construct: TargetConstruct = Object.freeze({
    id: ids.next("target-construct"), entityType: "mif:TargetConstruct", label: "Musical expansion", definition: "Within-session enlargement of the player's produced musical material without assuming clinical or pedagogical value.", domain: "guided musical interaction"
  });
  const analysisIntent: AnalysisIntent = Object.freeze({
    id: ids.next("analysis-intent"), entityType: "mif:AnalysisIntent", label: "Describe player expansion", description: "Describe whether contribution size and pitch range change across successive player contributions.", researchQuestionRefs: freezeArray([reference(researchQuestion)]), objectiveDescriptions: freezeArray(["Measure note count", "Measure pitch range", "Construct ordered trajectories"]), targetConstructRefs: freezeArray([reference(construct)])
  });
  const countIndicator: IndicatorSpecification = Object.freeze({
    id: ids.next("indicator"), entityType: "mif:IndicatorSpecification", label: "Contribution note count indicator", constructRef: reference(construct), analysisDefinitionRefs: freezeArray([reference(noteCountDefinition)]), role: "complementary", expectedMeaning: "Describes the size of each player contribution.", limitations: freezeArray(["More notes are not intrinsically better."])
  });
  const rangeIndicator: IndicatorSpecification = Object.freeze({
    id: ids.next("indicator"), entityType: "mif:IndicatorSpecification", label: "Pitch range expansion indicator", constructRef: reference(construct), analysisDefinitionRefs: freezeArray([reference(pitchRangeDefinition)]), role: "primary", expectedMeaning: "Describes the pitch span of each player contribution.", limitations: freezeArray(["Range does not capture rhythmic or motivic expansion."])
  });
  const operationalisation: Operationalisation = Object.freeze({
    id: ids.next("operationalisation"), entityType: "mif:Operationalisation", label: "Musical expansion operationalisation", constructRef: reference(construct), indicatorSpecificationRefs: freezeArray([reference(countIndicator), reference(rangeIndicator)]), rationale: "Pitch range is the primary indicator and note count provides complementary contribution-size context.", assumptions: freezeArray(["Compared player contributions are reconstructed at comparable phrase granularity."]), limitations: freezeArray(["This operationalisation does not establish progress or engagement."])
  });
  const analysisPlan: AnalysisPlan = Object.freeze({
    id: ids.next("analysis-plan"), entityType: "mif:AnalysisPlan", label: "Within-session player expansion plan", analysisIntentRefs: freezeArray([reference(analysisIntent)]), analysisDefinitionRefs: freezeArray([reference(noteCountDefinition), reference(pitchRangeDefinition)]), operationalisationRefs: freezeArray([reference(operationalisation)]), unitOfAnalysis: "successive player InteractionSequences", temporalOrganisation: "player contribution order", pairingPolicy: "not applicable", alignmentPolicy: "sequence order"
  });

  const playerSequences = interactionSequences.filter((_, index) => index % 2 === 0);
  const analysisExecutions: AnalysisExecution[] = [];
  const scalarResults: ScalarResult[] = [];
  const derivations: Derivation[] = [];
  const countPoints: { coordinate: number; result: ScalarResult; sourceInteractionRef: ReturnType<typeof reference> }[] = [];
  const rangePoints: { coordinate: number; result: ScalarResult; sourceInteractionRef: ReturnType<typeof reference> }[] = [];

  playerSequences.forEach((sequence, index) => {
    const sequenceEvents = eventsForInteractionSequence({
      id: "temporary", entityType: "mif:Document", mifVersion: "0.4a", prototypeVersion: "0.4.0-alpha.7", createdAt: fixedNow, extensions: [],
      observation: { traces: [trace], sources: [playerSource, partnerSource], sessions: [observationSession], events, sourceSequences, segments },
      interaction: { reconstructions: [interactionReconstruction], sessions: [interactionSession], participants: [player, partner], roleAssignments: roles, participantAttributions: attributions, sequences: interactionSequences, temporalRelations: relations, qualifications: [] },
      analysis: { definitions: [], executions: [], results: [] }, investigation: { researchQuestions: [], analysisIntents: [], targetConstructs: [], indicatorSpecifications: [], operationalisations: [], analysisPlans: [], indicatorTrajectories: [] }, interpretation: { claims: [], evidenceRelations: [], confidenceAssessments: [] }, provenance: { responsibleAgents: [], methods: [], methodVersions: [], parameterSets: [], executions: [], derivations: [] }
    }, sequence);

    const countOutput = executeScalarMetric({ definition: noteCountDefinition, inputBindings: freezeArray([{ role: "sequence", objectRef: reference(sequence) }]), parameterSetRef: reference(emptyParameters), responsibleAgentRefs: freezeArray([reference(metricEngine)]), idFactory: ids, now, compute: () => noteCount(sequenceEvents), resultLabel: `${sequence.label} note count` });
    const rangeOutput = executeScalarMetric({ definition: pitchRangeDefinition, inputBindings: freezeArray([{ role: "sequence", objectRef: reference(sequence) }]), parameterSetRef: reference(emptyParameters), responsibleAgentRefs: freezeArray([reference(metricEngine)]), idFactory: ids, now, compute: () => pitchRange(sequenceEvents), resultLabel: `${sequence.label} pitch range` });

    analysisExecutions.push(countOutput.execution, rangeOutput.execution);
    scalarResults.push(countOutput.result, rangeOutput.result);
    derivations.push(countOutput.derivation, rangeOutput.derivation);
    countPoints.push({ coordinate: index + 1, result: countOutput.result, sourceInteractionRef: reference(sequence) });
    rangePoints.push({ coordinate: index + 1, result: rangeOutput.result, sourceInteractionRef: reference(sequence) });
  });

  const trajectoryExecution: Execution = Object.freeze({
    id: ids.next("execution"), entityType: "mif:Execution", label: "Trajectory construction execution", executionKind: "analysis", methodVersionRef: reference(trajectoryMethodVersion), parameterSetRef: reference(emptyParameters), responsibleAgentRefs: freezeArray([reference(metricEngine)]), inputRefs: freezeArray(scalarResults.map(reference)), outputRefs: freezeArray([]), status: "completed", startedAt: fixedNow, endedAt: fixedNow
  });
  const countTrajectoryOutput = buildIndicatorTrajectory({ idFactory: ids, label: "Player note-count trajectory", indicatorSpecificationRef: reference(countIndicator), analysisPlanRef: reference(analysisPlan), domain: "player contribution order", points: countPoints, unit: "notes", executionRef: reference(trajectoryExecution) });
  const rangeTrajectoryOutput = buildIndicatorTrajectory({ idFactory: ids, label: "Player pitch-range trajectory", indicatorSpecificationRef: reference(rangeIndicator), analysisPlanRef: reference(analysisPlan), domain: "player contribution order", points: rangePoints, unit: "semitones", executionRef: reference(trajectoryExecution) });
  const trajectories: IndicatorTrajectory[] = [countTrajectoryOutput.trajectory, rangeTrajectoryOutput.trajectory];
  const completedTrajectoryExecution: Execution = Object.freeze({ ...trajectoryExecution, outputRefs: freezeArray(trajectories.map(reference)) });
  derivations.push(countTrajectoryOutput.derivation, rangeTrajectoryOutput.derivation);

  const claim: Claim = Object.freeze({
    id: ids.next("claim"), entityType: "mif:Claim", label: "Pitch-range expansion claim", content: "The player's pitch range increased between the two represented contributions.", status: "supported", scopeRefs: freezeArray([reference(interactionSession), reference(rangeTrajectoryOutput.trajectory)]), responsibleAgentRef: reference(researcher)
  });
  const evidenceRelation: EvidenceRelation = Object.freeze({
    id: ids.next("evidence-relation"), entityType: "mif:EvidenceRelation", label: "Pitch-range trajectory supports expansion claim", evidenceRef: reference(rangeTrajectoryOutput.trajectory), claimRef: reference(claim), relationType: "supports", responsibleAgentRef: reference(researcher)
  });
  const confidence: ConfidenceAssessment = Object.freeze({
    id: ids.next("confidence"), entityType: "mif:ConfidenceAssessment", label: "Example claim confidence", targetRef: reference(claim), value: "medium", scale: "low/medium/high", responsibleAgentRef: reference(researcher)
  });

  const importDerivations: Derivation[] = [
    Object.freeze({ id: ids.next("derivation"), entityType: "mif:Derivation", label: "Observation session imported from trace", derivedRef: reference(observationSession), inputRefs: freezeArray([reference(trace)]), executionRef: reference(importExecution), derivationType: "importedFrom" }),
    ...segments.map(segment => Object.freeze({ id: ids.next("derivation"), entityType: "mif:Derivation" as const, label: `${segment.label} selected from source sequence`, derivedRef: reference(segment), inputRefs: freezeArray(sourceSequences.filter(sequence => sequence.eventRefs.some(eventRef => segment.eventRefs.some(segmentRef => segmentRef.id === eventRef.id))).map(reference)), executionRef: reference(importExecution), derivationType: "segmentedFrom" as const })),
    ...interactionSequences.map(sequence => Object.freeze({ id: ids.next("derivation"), entityType: "mif:Derivation" as const, label: `${sequence.label} reconstructed from segment`, derivedRef: reference(sequence), inputRefs: sequence.sourceSegmentRefs, executionRef: reference(reconstructionExecution), derivationType: "reconstructedFrom" as const }))
  ];

  return Object.freeze({
    id: ids.next("document"),
    entityType: "mif:Document",
    label: "MIF 0.4a executable reference session",
    mifVersion: "0.4a",
    prototypeVersion: "0.4.0-alpha.7",
    createdAt: fixedNow,
    extensions: freezeArray([
      { extensionId: "mif-guided-interaction", version: "0.1", namespace: "guided" }
    ]),
    observation: Object.freeze({ traces: freezeArray([trace]), sources: freezeArray([playerSource, partnerSource]), sessions: freezeArray([observationSession]), events: freezeArray(events), sourceSequences: freezeArray(sourceSequences), segments: freezeArray(segments) }),
    interaction: Object.freeze({ reconstructions: freezeArray([interactionReconstruction]), sessions: freezeArray([interactionSession]), participants: freezeArray([player, partner]), roleAssignments: freezeArray(roles), participantAttributions: freezeArray(attributions), sequences: freezeArray(interactionSequences), temporalRelations: freezeArray(relations), qualifications: freezeArray([]) }),
    analysis: Object.freeze({ definitions: freezeArray([noteCountDefinition, pitchRangeDefinition]), executions: freezeArray(analysisExecutions), results: freezeArray(scalarResults) }),
    investigation: Object.freeze({ researchQuestions: freezeArray([researchQuestion]), analysisIntents: freezeArray([analysisIntent]), targetConstructs: freezeArray([construct]), indicatorSpecifications: freezeArray([countIndicator, rangeIndicator]), operationalisations: freezeArray([operationalisation]), analysisPlans: freezeArray([analysisPlan]), indicatorTrajectories: freezeArray(trajectories) }),
    interpretation: Object.freeze({ claims: freezeArray([claim]), evidenceRelations: freezeArray([evidenceRelation]), confidenceAssessments: freezeArray([confidence]) }),
    provenance: Object.freeze({ responsibleAgents: freezeArray([researcher, metricEngine]), methods: freezeArray([importMethod, reconstructionMethod, noteCountMethod, pitchRangeMethod, trajectoryMethod]), methodVersions: freezeArray([importMethodVersion, reconstructionMethodVersion, noteCountMethodVersion, pitchRangeMethodVersion, trajectoryMethodVersion]), parameterSets: freezeArray([emptyParameters]), executions: freezeArray([importExecution, reconstructionExecution, completedTrajectoryExecution]), derivations: freezeArray([...importDerivations, ...derivations]) })
  });
}
