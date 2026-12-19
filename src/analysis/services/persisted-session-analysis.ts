import type { MifDocument } from "../../document/model.js";
import type { InteractionSession, Participant } from "../../interaction/model.js";
import type { AnalysisExecution, CoreAnalysisResult, DistributionResult, ScalarResult, TrajectorySummaryResult } from "../model.js";
import type { AnalysisPlan, IndicatorTrajectory } from "../../investigation/model.js";
import {
  directionalPairs,
  selfPairs,
  participantSequences,
  type DirectionalSequencePair,
  type ParticipantSequence
} from "./interaction-pairing.js";
import { sequenceComparisonKeys, type SequenceComparisonKey } from "./sequence-similarity.js";
import type {
  ComparisonMetricKey,
  DistributionMetricKey,
  PairAnalysisRecord,
  SequenceAnalysisRecord,
  SequenceScalarMetricKey,
  SessionAnalysisOutput
} from "./session-analysis.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

const sequenceScalarMetricKeys: readonly SequenceScalarMetricKey[] = Object.freeze([
  "noteCount",
  "pitchRange",
  "durationRange",
  "velocityRange",
  "pitchEntropy",
  "pitchIntervalEntropy",
  "chromaEntropy"
]);

const distributionMetricKeys: readonly DistributionMetricKey[] = Object.freeze([
  "chromaDistribution",
  "durationDistribution",
  "positiveIoiDistribution"
]);

const distributionComparisonDescriptors: readonly {
  readonly key: Exclude<ComparisonMetricKey, "responseGap" | SequenceComparisonKey>;
  readonly distributionKey: DistributionMetricKey;
}[] = Object.freeze([
  { key: "chromaSimilarityCosine", distributionKey: "chromaDistribution" },
  { key: "chromaDivergenceJS", distributionKey: "chromaDistribution" },
  { key: "durationSimilarityCosine", distributionKey: "durationDistribution" },
  { key: "durationDivergenceJS", distributionKey: "durationDistribution" },
  { key: "positiveIoiSimilarityCosine", distributionKey: "positiveIoiDistribution" },
  { key: "positiveIoiDivergenceJS", distributionKey: "positiveIoiDistribution" }
]);

export interface PersistedSessionAnalysisOptions {
  readonly interactionSessionId?: string;
  readonly targetParticipantId?: string;
  readonly analysisPlanId?: string;
}

export interface PersistedSessionAnalysisProjection {
  readonly analysis: SessionAnalysisOutput;
  readonly analysisPlanId: string;
}

function selectSession(document: MifDocument, requestedId?: string): InteractionSession {
  if (requestedId) {
    const requested = document.interaction.sessions.find(item => item.id === requestedId);
    if (!requested) throw new Error(`InteractionSession ${requestedId} does not exist in the MIF document`);
    return requested;
  }
  if (document.interaction.sessions.length === 0) {
    throw new Error("The MIF document contains no reconstructed InteractionSession");
  }
  if (document.interaction.sessions.length > 1) {
    throw new Error("The MIF document contains several InteractionSessions; specify --session=<identifier>");
  }
  return document.interaction.sessions[0]!;
}

function trajectoriesForSession(
  document: MifDocument,
  session: InteractionSession,
  plan: AnalysisPlan
): readonly IndicatorTrajectory[] {
  const sequenceIds = new Set(session.sequenceRefs.map(item => item.id));
  return freezeArray(document.investigation.indicatorTrajectories.filter(trajectory =>
    trajectory.analysisPlanRef.id === plan.id
    && trajectory.points.some(point => point.sourceInteractionRef && sequenceIds.has(point.sourceInteractionRef.id))
  ));
}

function selectAnalysisPlan(
  document: MifDocument,
  session: InteractionSession,
  requestedId?: string
): { readonly plan: AnalysisPlan; readonly trajectories: readonly IndicatorTrajectory[] } {
  if (requestedId) {
    const requested = document.investigation.analysisPlans.find(item => item.id === requestedId);
    if (!requested) throw new Error(`AnalysisPlan ${requestedId} does not exist in the MIF document`);
    const trajectories = trajectoriesForSession(document, session, requested);
    if (trajectories.length === 0) {
      throw new Error(`AnalysisPlan ${requestedId} has no IndicatorTrajectory linked to InteractionSession ${session.id}`);
    }
    return Object.freeze({ plan: requested, trajectories });
  }

  const candidates = document.investigation.analysisPlans
    .map(plan => Object.freeze({ plan, trajectories: trajectoriesForSession(document, session, plan) }))
    .filter(candidate => candidate.trajectories.length > 0);
  if (candidates.length === 0) {
    throw new Error(`No AnalysisPlan with persisted trajectories is available for InteractionSession ${session.id}`);
  }
  return candidates[candidates.length - 1]!;
}

function targetFromAnalysisExecution(
  document: MifDocument,
  plan: AnalysisPlan,
  participantIds: ReadonlySet<string>
): Participant | undefined {
  const execution = [...document.provenance.executions].reverse().find(item =>
    item.executionKind === "analysis" && item.outputRefs.some(reference => reference.id === plan.id)
  );
  if (!execution) return undefined;
  const parameterSet = document.provenance.parameterSets.find(item => item.id === execution.parameterSetRef.id);
  const targetId = parameterSet?.values.find(item => item.name === "targetParticipantId")?.value;
  if (typeof targetId !== "string" || !participantIds.has(targetId)) return undefined;
  return document.interaction.participants.find(item => item.id === targetId);
}

function selectTargetParticipant(
  document: MifDocument,
  session: InteractionSession,
  plan: AnalysisPlan,
  requestedId?: string
): Participant {
  const participantIds = new Set(session.participantRefs.map(item => item.id));
  if (requestedId) {
    const requested = document.interaction.participants.find(item => item.id === requestedId);
    if (!requested || !participantIds.has(requested.id)) {
      throw new Error(`Participant ${requestedId} does not belong to InteractionSession ${session.id}`);
    }
    return requested;
  }

  const recordedTarget = targetFromAnalysisExecution(document, plan, participantIds);
  if (recordedTarget) return recordedTarget;

  const preferredTerms = [
    "continuator:humanMusician",
    "guided:learner",
    "reconstruction:humanParticipant"
  ];
  for (const term of preferredTerms) {
    const assignment = document.interaction.roleAssignments.find(item =>
      item.scopeRef.id === session.id
      && item.roleTerm === term
      && participantIds.has(item.participantRef.id)
    );
    const participant = assignment
      ? document.interaction.participants.find(item => item.id === assignment.participantRef.id)
      : undefined;
    if (participant) return participant;
  }

  const human = document.interaction.participants.find(item =>
    participantIds.has(item.id) && (item.participantKind === "human" || item.participantKind === "humanGroup")
  );
  const fallback = human ?? document.interaction.participants.find(item => participantIds.has(item.id));
  if (!fallback) throw new Error(`InteractionSession ${session.id} has no resolvable Participant`);
  return fallback;
}

function definitionsForPlan(document: MifDocument, plan: AnalysisPlan): ReadonlyMap<string, ReadonlySet<string>> {
  const planDefinitionIds = new Set(plan.analysisDefinitionRefs.map(item => item.id));
  const idsByMetric = new Map<string, Set<string>>();
  for (const definition of document.analysis.definitions) {
    if (!planDefinitionIds.has(definition.id) || !definition.semanticIdentifier?.startsWith("mif-metric:")) continue;
    const key = definition.semanticIdentifier.slice("mif-metric:".length);
    const current = idsByMetric.get(key) ?? new Set<string>();
    current.add(definition.id);
    idsByMetric.set(key, current);
  }
  return idsByMetric;
}

function resultIndex(document: MifDocument): ReadonlyMap<string, CoreAnalysisResult> {
  return new Map(document.analysis.results.map(item => [item.id, item]));
}

function latestResultMatching<T extends CoreAnalysisResult>(
  document: MifDocument,
  definitionIds: ReadonlySet<string> | undefined,
  results: ReadonlyMap<string, CoreAnalysisResult>,
  executionMatches: (execution: AnalysisExecution) => boolean,
  resultMatches: (result: CoreAnalysisResult) => result is T
): T | undefined {
  if (!definitionIds || definitionIds.size === 0) return undefined;
  for (let index = document.analysis.executions.length - 1; index >= 0; index -= 1) {
    const execution = document.analysis.executions[index];
    if (!execution
      || !definitionIds.has(execution.analysisDefinitionRef.id)
      || !executionMatches(execution)
      || (execution.status !== "completed" && execution.status !== "completedWithWarnings")) continue;
    for (let resultIndexValue = execution.producedResultRefs.length - 1; resultIndexValue >= 0; resultIndexValue -= 1) {
      const resultReference = execution.producedResultRefs[resultIndexValue];
      const result = resultReference ? results.get(resultReference.id) : undefined;
      if (result && resultMatches(result)) return result;
    }
  }
  return undefined;
}

function hasBinding(execution: AnalysisExecution, role: string, objectId: string): boolean {
  return execution.inputBindings.some(binding => binding.role === role && binding.objectRef.id === objectId);
}

function scalarResultForSequence(
  document: MifDocument,
  definitions: ReadonlyMap<string, ReadonlySet<string>>,
  results: ReadonlyMap<string, CoreAnalysisResult>,
  key: SequenceScalarMetricKey,
  sequenceId: string
): ScalarResult {
  const result = latestResultMatching(
    document,
    definitions.get(key),
    results,
    execution => hasBinding(execution, "sequence", sequenceId),
    (candidate): candidate is ScalarResult => candidate.entityType === "mif:ScalarResult"
  );
  if (!result) throw new Error(`Missing persisted ${key} ScalarResult for InteractionSequence ${sequenceId}`);
  return result;
}

function distributionResultForSequence(
  document: MifDocument,
  definitions: ReadonlyMap<string, ReadonlySet<string>>,
  results: ReadonlyMap<string, CoreAnalysisResult>,
  key: DistributionMetricKey,
  sequenceId: string
): DistributionResult {
  const result = latestResultMatching(
    document,
    definitions.get(key),
    results,
    execution => hasBinding(execution, "sequence", sequenceId),
    (candidate): candidate is DistributionResult => candidate.entityType === "mif:DistributionResult"
  );
  if (!result) throw new Error(`Missing persisted ${key} DistributionResult for InteractionSequence ${sequenceId}`);
  return result;
}

function scalarResultForDistributionPair(
  document: MifDocument,
  definitions: ReadonlyMap<string, ReadonlySet<string>>,
  results: ReadonlyMap<string, CoreAnalysisResult>,
  key: Exclude<ComparisonMetricKey, "responseGap" | SequenceComparisonKey>,
  referenceDistributionId: string,
  targetDistributionId: string
): ScalarResult | undefined {
  return latestResultMatching(
    document,
    definitions.get(key),
    results,
    execution =>
      hasBinding(execution, "referenceDistribution", referenceDistributionId)
      && hasBinding(execution, "targetDistribution", targetDistributionId),
    (candidate): candidate is ScalarResult => candidate.entityType === "mif:ScalarResult"
  );
}

function sequencePairResult(
  document: MifDocument,
  definitions: ReadonlyMap<string, ReadonlySet<string>>,
  results: ReadonlyMap<string, CoreAnalysisResult>,
  pair: DirectionalSequencePair,
  key: SequenceComparisonKey | "responseGap"
): ScalarResult | undefined {
  return latestResultMatching(
    document,
    definitions.get(key),
    results,
    execution =>
      hasBinding(execution, "referenceSequence", pair.reference.sequence.id)
      && hasBinding(execution, "targetSequence", pair.target.sequence.id),
    (candidate): candidate is ScalarResult => candidate.entityType === "mif:ScalarResult"
  );
}

function sequenceRecords(
  document: MifDocument,
  sequences: readonly ParticipantSequence[],
  definitions: ReadonlyMap<string, ReadonlySet<string>>,
  results: ReadonlyMap<string, CoreAnalysisResult>
): readonly SequenceAnalysisRecord[] {
  return freezeArray(sequences.map(participantSequence => {
    const scalarResults = {} as Record<SequenceScalarMetricKey, ScalarResult>;
    for (const key of sequenceScalarMetricKeys) {
      scalarResults[key] = scalarResultForSequence(
        document,
        definitions,
        results,
        key,
        participantSequence.sequence.id
      );
    }
    const distributionResults = {} as Record<DistributionMetricKey, DistributionResult>;
    for (const key of distributionMetricKeys) {
      distributionResults[key] = distributionResultForSequence(
        document,
        definitions,
        results,
        key,
        participantSequence.sequence.id
      );
    }
    return Object.freeze({
      participantSequence,
      scalarResults: Object.freeze(scalarResults),
      distributionResults: Object.freeze(distributionResults)
    });
  }));
}

function pairRecords(
  document: MifDocument,
  pairs: readonly DirectionalSequencePair[],
  records: readonly SequenceAnalysisRecord[],
  definitions: ReadonlyMap<string, ReadonlySet<string>>,
  results: ReadonlyMap<string, CoreAnalysisResult>
): readonly PairAnalysisRecord[] {
  const recordsBySequence = new Map(records.map(item => [item.participantSequence.sequence.id, item]));
  return freezeArray(pairs.map(pair => {
    const reference = recordsBySequence.get(pair.reference.sequence.id);
    const target = recordsBySequence.get(pair.target.sequence.id);
    if (!reference || !target) {
      throw new Error(`Cannot project pair ${pair.reference.sequence.id} → ${pair.target.sequence.id}: sequence metrics are unavailable`);
    }
    const scalarResults: Partial<Record<ComparisonMetricKey, ScalarResult>> = {};
    for (const descriptor of distributionComparisonDescriptors) {
      const left = reference.distributionResults[descriptor.distributionKey];
      const right = target.distributionResults[descriptor.distributionKey];
      const comparison = scalarResultForDistributionPair(
        document,
        definitions,
        results,
        descriptor.key,
        left.id,
        right.id
      );
      if (comparison) scalarResults[descriptor.key] = comparison;
    }
    for (const key of sequenceComparisonKeys) {
      const result = sequencePairResult(document, definitions, results, pair, key);
      if (result) scalarResults[key] = result;
    }
    if (pair.pairingKind === "response") {
      const gap = sequencePairResult(document, definitions, results, pair, "responseGap");
      if (gap) scalarResults.responseGap = gap;
    }
    return Object.freeze({ pair, scalarResults: Object.freeze(scalarResults) });
  }));
}

function trajectorySummaries(
  document: MifDocument,
  trajectories: readonly IndicatorTrajectory[]
): readonly TrajectorySummaryResult[] {
  const trajectoryIds = new Set(trajectories.map(item => item.id));
  const latestByTrajectory = new Map<string, TrajectorySummaryResult>();
  for (const result of document.analysis.results) {
    if (result.entityType === "mif:TrajectorySummaryResult" && trajectoryIds.has(result.trajectoryRef.id)) {
      latestByTrajectory.set(result.trajectoryRef.id, result);
    }
  }
  return freezeArray(trajectories
    .map(trajectory => latestByTrajectory.get(trajectory.id))
    .filter((item): item is TrajectorySummaryResult => item !== undefined));
}

export function projectPersistedSessionAnalysis(
  document: MifDocument,
  options: PersistedSessionAnalysisOptions = {}
): PersistedSessionAnalysisProjection {
  const session = selectSession(document, options.interactionSessionId);
  const selectedPlan = selectAnalysisPlan(document, session, options.analysisPlanId);
  const targetParticipant = selectTargetParticipant(document, session, selectedPlan.plan, options.targetParticipantId);
  const sessionSequenceIds = new Set(session.sequenceRefs.map(item => item.id));
  const sessionAttributionIds = new Set(session.participantAttributionRefs.map(item => item.id));
  const sequences = document.interaction.sequences.filter(item => sessionSequenceIds.has(item.id));
  const attributions = document.interaction.participantAttributions.filter(item => sessionAttributionIds.has(item.id));
  const orderedParticipantSequences = participantSequences(sequences, attributions);
  if (orderedParticipantSequences.length === 0) {
    throw new Error(`InteractionSession ${session.id} has no attributed InteractionSequence`);
  }

  const definitions = definitionsForPlan(document, selectedPlan.plan);
  const results = resultIndex(document);
  const projectedSequenceRecords = sequenceRecords(document, orderedParticipantSequences, definitions, results);
  const projectedPairs = [
    ...directionalPairs(orderedParticipantSequences, targetParticipant.id),
    ...(definitions.has("pitchLcsCoverage") ? selfPairs(orderedParticipantSequences) : [])
  ];
  const projectedPairRecords = pairRecords(document, projectedPairs, projectedSequenceRecords, definitions, results);
  const summaries = trajectorySummaries(document, selectedPlan.trajectories);

  return Object.freeze({
    analysisPlanId: selectedPlan.plan.id,
    analysis: Object.freeze({
      document,
      interactionSessionId: session.id,
      targetParticipantId: targetParticipant.id,
      sequenceRecords: projectedSequenceRecords,
      pairRecords: projectedPairRecords,
      createdTrajectories: selectedPlan.trajectories,
      trajectorySummaryResults: summaries
    })
  });
}
