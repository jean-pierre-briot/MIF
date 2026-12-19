import type { IdFactory } from "../../core/id.js";
import type { EntityReference, ExtensionUse } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type { MifDocument } from "../../document/model.js";
import type { InteractionSequence, Participant } from "../../interaction/model.js";
import type {
  AnalysisDefinition,
  AnalysisExecution,
  CoreAnalysisResult,
  DistributionResult,
  ScalarResult,
  TrajectorySummaryResult
} from "../model.js";
import type {
  AnalysisIntent,
  AnalysisPlan,
  IndicatorSpecification,
  IndicatorTrajectory,
  Operationalisation,
  ResearchQuestion,
  TargetConstruct
} from "../../investigation/model.js";
import type { Derivation, Method, MethodVersion, ParameterValue } from "../../provenance/model.js";
import {
  createProcessingProvenanceBuilder,
  mergeProvenanceModels
} from "../../provenance/services/processing-provenance.js";
import { eventsForInteractionSequence } from "./sequence-events.js";
import { executeScalarMetric, type ScalarMetricComputation } from "./metric-runner.js";
import { executeDistributionMetric } from "./distribution-runner.js";
import { noteCount, pitchRange } from "./basic-metrics.js";
import {
  CHROMA_NAMES,
  DEFAULT_RHYTHM_BIN_EDGES,
  DEFAULT_RHYTHM_BIN_LABELS,
  chromaDistribution,
  chromaEntropy,
  cosineSimilarity,
  distributionValues,
  durationDistribution,
  durationRange,
  jensenShannonDivergence,
  pitchEntropy,
  pitchIntervalEntropy,
  positiveIoiDistribution,
  velocityRange
} from "./music-descriptors.js";
import {
  directionalPairs,
  selfPairs,
  comparisonGroupKey,
  participantSequences,
  type DirectionalSequencePair,
  type ParticipantSequence
} from "./interaction-pairing.js";
import { compareSequenceMaterial, sequenceComparisonKeys, MAX_SEQUENCE_COMPARISON_CELLS, type SequenceComparisonKey } from "./sequence-similarity.js";
import { phraseGapConfiguration, type PhraseGapConfiguration } from "./phrase-gap.js";
import { buildIndicatorTrajectory } from "./trajectory-builder.js";
import { createTrajectorySummaryDefinition, executeTrajectorySummary } from "./trajectory-summary.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export type SequenceScalarMetricKey =
  | "noteCount"
  | "pitchRange"
  | "durationRange"
  | "velocityRange"
  | "pitchEntropy"
  | "pitchIntervalEntropy"
  | "chromaEntropy";

export type DistributionMetricKey = "chromaDistribution" | "durationDistribution" | "positiveIoiDistribution";

export type ComparisonMetricKey =
  | "chromaSimilarityCosine"
  | "chromaDivergenceJS"
  | "durationSimilarityCosine"
  | "durationDivergenceJS"
  | "positiveIoiSimilarityCosine"
  | "positiveIoiDivergenceJS"
  | "responseGap"
  | SequenceComparisonKey;

export type AnalysisMetricKey = SequenceScalarMetricKey | DistributionMetricKey | ComparisonMetricKey;

export interface SessionAnalysisOptions {
  readonly interactionSessionId?: string;
  readonly targetParticipantId?: string;
  readonly targetRoleTerms?: readonly string[];
  readonly rhythmBinEdges?: readonly number[];
  readonly rhythmBinLabels?: readonly string[];
  readonly label?: string;
  readonly phraseGap?: PhraseGapConfiguration;
}

export interface SessionAnalysisContext {
  readonly idFactory: IdFactory;
  readonly now: () => string;
}

export interface SequenceAnalysisRecord {
  readonly participantSequence: ParticipantSequence;
  readonly scalarResults: Readonly<Record<SequenceScalarMetricKey, ScalarResult>>;
  readonly distributionResults: Readonly<Record<DistributionMetricKey, DistributionResult>>;
}

export interface PairAnalysisRecord {
  readonly pair: DirectionalSequencePair;
  readonly scalarResults: Readonly<Partial<Record<ComparisonMetricKey, ScalarResult>>>;
}

export interface SessionAnalysisOutput {
  readonly document: MifDocument;
  readonly interactionSessionId: string;
  readonly targetParticipantId: string;
  readonly sequenceRecords: readonly SequenceAnalysisRecord[];
  readonly pairRecords: readonly PairAnalysisRecord[];
  readonly createdTrajectories: readonly IndicatorTrajectory[];
  readonly trajectorySummaryResults: readonly TrajectorySummaryResult[];
}

interface MetricDescriptor {
  readonly key: AnalysisMetricKey;
  readonly definition: AnalysisDefinition;
  readonly method: Method;
  readonly methodVersion: MethodVersion;
  readonly constructKey: "activity" | "pitch" | "rhythm" | "adaptation";
  readonly expectedMeaning: string;
  readonly limitations: readonly string[];
}

interface Catalog {
  readonly descriptors: readonly MetricDescriptor[];
  readonly byKey: ReadonlyMap<AnalysisMetricKey, MetricDescriptor>;
}

function ensureExtension(extensions: readonly ExtensionUse[], extension: ExtensionUse): readonly ExtensionUse[] {
  return extensions.some(item => item.extensionId === extension.extensionId && item.version === extension.version)
    ? extensions
    : freezeArray([...extensions, extension]);
}

function metricDescriptor(
  context: SessionAnalysisContext,
  key: AnalysisMetricKey,
  label: string,
  description: string,
  resultStructure: AnalysisDefinition["resultStructure"],
  inputs: AnalysisDefinition["inputSpecifications"],
  constructKey: MetricDescriptor["constructKey"],
  expectedMeaning: string,
  limitations: readonly string[] = []
): MetricDescriptor {
  const method: Method = Object.freeze({
    id: context.idFactory.next("method"),
    entityType: "mif:Method",
    label,
    description
  });
  const methodVersion: MethodVersion = Object.freeze({
    id: context.idFactory.next("method-version"),
    entityType: "mif:MethodVersion",
    label: `${label} 1.0`,
    methodRef: reference(method),
    version: "1.0",
    description,
    implementation: (sequenceComparisonKeys as readonly string[]).includes(key) ? "MIF TypeScript investigation PoC 1" : "MIF TypeScript reference implementation alpha.6"
  });
  const definition: AnalysisDefinition = Object.freeze({
    id: context.idFactory.next("analysis-definition"),
    entityType: "mif:AnalysisDefinition",
    label,
    version: "1.0",
    definitionKind: key.includes("Similarity") || key.includes("Divergence") || key === "responseGap" || (sequenceComparisonKeys as readonly string[]).includes(key)
      ? "comparison"
      : "metric",
    semanticIdentifier: `mif-metric:${key}`,
    semanticDescription: description,
    inputSpecifications: freezeArray(inputs),
    resultStructure,
    methodVersionRef: reference(methodVersion)
  });
  return Object.freeze({
    key,
    definition,
    method,
    methodVersion,
    constructKey,
    expectedMeaning,
    limitations: freezeArray(limitations)
  });
}

function buildCatalog(context: SessionAnalysisContext): Catalog {
  const sequenceInput = freezeArray([{
    role: "sequence",
    acceptedEntityTypes: freezeArray(["mif:InteractionSequence"]),
    minimumCount: 1,
    maximumCount: 1
  }]);
  const distributionInputs = freezeArray([
    { role: "referenceDistribution", acceptedEntityTypes: freezeArray(["mif:DistributionResult"]), minimumCount: 1, maximumCount: 1 },
    { role: "targetDistribution", acceptedEntityTypes: freezeArray(["mif:DistributionResult"]), minimumCount: 1, maximumCount: 1 }
  ]);
  const sequencePairInputs = freezeArray([
    { role: "referenceSequence", acceptedEntityTypes: freezeArray(["mif:InteractionSequence"]), minimumCount: 1, maximumCount: 1 },
    { role: "targetSequence", acceptedEntityTypes: freezeArray(["mif:InteractionSequence"]), minimumCount: 1, maximumCount: 1 }
  ]);
  const descriptors: MetricDescriptor[] = [
    metricDescriptor(context, "noteCount", "Note count", "Counts observed notes supporting an InteractionSequence.", "scalar", sequenceInput, "activity", "Amount of note-level activity in one contribution."),
    metricDescriptor(context, "pitchRange", "Pitch range", "Maximum minus minimum MIDI pitch in an InteractionSequence.", "scalar", sequenceInput, "pitch", "Pitch-space span of one contribution."),
    metricDescriptor(context, "durationRange", "Duration range", "Maximum minus minimum observed note duration.", "scalar", sequenceInput, "rhythm", "Dispersion of note durations within one contribution."),
    metricDescriptor(context, "velocityRange", "Velocity range", "Maximum minus minimum MIDI velocity.", "scalar", sequenceInput, "activity", "Dynamic span encoded in the MIDI trace."),
    metricDescriptor(context, "pitchEntropy", "Pitch entropy", "Shannon entropy of absolute MIDI pitches.", "scalar", sequenceInput, "pitch", "Diversity of absolute pitch use.", ["Sensitive to contribution length."]),
    metricDescriptor(context, "pitchIntervalEntropy", "Pitch-interval entropy", "Shannon entropy of successive pitch intervals in onset order.", "scalar", sequenceInput, "pitch", "Diversity of successive pitch movement.", ["Undefined for fewer than two notes."]),
    metricDescriptor(context, "chromaEntropy", "Chroma entropy", "Shannon entropy of pitch classes.", "scalar", sequenceInput, "pitch", "Diversity of pitch-class use.", ["Does not represent tonal function."]),
    metricDescriptor(context, "chromaDistribution", "Chroma distribution", "Duration-weighted relative pitch-class distribution.", "distribution", sequenceInput, "pitch", "Pitch-class profile of one contribution."),
    metricDescriptor(context, "durationDistribution", "Note-duration distribution", "Relative distribution of note durations in logarithmic time bins.", "distribution", sequenceInput, "rhythm", "Rhythmic-duration profile of one contribution."),
    metricDescriptor(context, "positiveIoiDistribution", "Positive IOI distribution", "Relative distribution of positive inter-onset intervals; simultaneous onsets are excluded.", "distribution", sequenceInput, "rhythm", "Onset-spacing profile of one contribution.", ["Undefined for fewer than two distinct onsets."]),
    metricDescriptor(context, "chromaSimilarityCosine", "Chroma similarity (cosine)", "Cosine similarity between two chroma distributions.", "scalar", distributionInputs, "adaptation", "Directional similarity between reference and target pitch-class profiles."),
    metricDescriptor(context, "chromaDivergenceJS", "Chroma divergence (Jensen-Shannon)", "Jensen-Shannon divergence between two chroma distributions.", "scalar", distributionInputs, "adaptation", "Directional divergence between reference and target pitch-class profiles."),
    metricDescriptor(context, "durationSimilarityCosine", "Duration similarity (cosine)", "Cosine similarity between two duration distributions.", "scalar", distributionInputs, "adaptation", "Directional similarity between duration profiles."),
    metricDescriptor(context, "durationDivergenceJS", "Duration divergence (Jensen-Shannon)", "Jensen-Shannon divergence between two duration distributions.", "scalar", distributionInputs, "adaptation", "Directional divergence between duration profiles."),
    metricDescriptor(context, "positiveIoiSimilarityCosine", "Positive IOI similarity (cosine)", "Cosine similarity between two positive-IOI distributions.", "scalar", distributionInputs, "adaptation", "Directional similarity between onset-spacing profiles."),
    metricDescriptor(context, "positiveIoiDivergenceJS", "Positive IOI divergence (Jensen-Shannon)", "Jensen-Shannon divergence between two positive-IOI distributions.", "scalar", distributionInputs, "adaptation", "Directional divergence between onset-spacing profiles."),
    metricDescriptor(context, "referenceNoteCount", "Reference notes before target onset", "Number of reference note onsets strictly before the target's first onset; archive time is synthetic.", "scalar", sequencePairInputs, "adaptation", "Size of the available reference material."),
    metricDescriptor(context, "targetNoteCount", "Target notes", "Number of target note attacks used for directional coverage.", "scalar", sequencePairInputs, "adaptation", "Denominator of pitch coverage."),
    metricDescriptor(context, "observedChromaSimilarityCosine", "Available-material chroma similarity (cosine)", "Cosine of note-count chroma profiles using only reference note attacks before the target begins.", "scalar", sequencePairInputs, "adaptation", "Pitch-class resemblance of the target and available reference.", ["Pitch class only; archive time is synthetic."]),
    metricDescriptor(context, "pitchLcsLength", "Pitch LCS length", "Longest common (non-contiguous) subsequence of reference and target MIDI pitches; reference strictly before target start; simultaneous attacks ordered by ascending pitch.", "scalar", sequencePairInputs, "adaptation", "Number of matching pitches in order.", ["Sensitive to reference length and linearization; not evidence of intentional copying."]),
    metricDescriptor(context, "pitchLcsCoverage", "Pitch LCS coverage", "Pitch LCS length divided by target note count.", "scalar", sequencePairInputs, "adaptation", "Fraction of target pitches matched in order.", ["Reference length bias; non-contiguous matches."]),
    metricDescriptor(context, "pitchContiguousCoverage", "Longest contiguous pitch-match coverage", "Length of the longest contiguous exact MIDI-pitch match divided by target note count; reference strictly before target start.", "scalar", sequencePairInputs, "adaptation", "Fraction of target pitches in one uninterrupted exact match.", ["Pitch-only; not a diagnosis of plagiarism."]),
    metricDescriptor(context, "intervalLcsCoverage", "Pitch-interval LCS coverage", "Longest common subsequence of signed successive pitch intervals divided by target interval count.", "scalar", sequencePairInputs, "adaptation", "Transposition-tolerant recurrence of ordered pitch intervals.", ["Undefined for sequences of fewer than two notes; simultaneous attacks are linearized."]),
    metricDescriptor(context, "responseGap", "Response gap", "Signed interval from the end of the preceding partner contribution to the start of the target contribution.", "scalar", sequencePairInputs, "adaptation", "Temporal spacing of a directional response; negative values represent overlap.", ["Temporal proximity does not by itself establish a response relation."])
  ];
  return Object.freeze({ descriptors: freezeArray(descriptors), byKey: new Map(descriptors.map(item => [item.key, item])) });
}

function descriptor(catalog: Catalog, key: AnalysisMetricKey): MetricDescriptor {
  const item = catalog.byKey.get(key);
  if (!item) throw new Error(`Missing metric descriptor ${key}`);
  return item;
}

function selectSession(document: MifDocument, requestedId?: string) {
  const session = requestedId === undefined
    ? document.interaction.sessions[0]
    : document.interaction.sessions.find(item => item.id === requestedId);
  if (!session) throw new Error("No reconstructed InteractionSession is available for analysis");
  return session;
}

function selectTargetParticipant(
  document: MifDocument,
  sessionId: string,
  participantIds: readonly string[],
  options: SessionAnalysisOptions
): Participant {
  if (options.targetParticipantId) {
    const explicit = document.interaction.participants.find(item => item.id === options.targetParticipantId);
    if (!explicit || !participantIds.includes(explicit.id)) {
      throw new Error(`Target Participant ${options.targetParticipantId} does not belong to the selected InteractionSession`);
    }
    return explicit;
  }
  const preferredTerms = options.targetRoleTerms ?? [
    "continuator:humanMusician",
    "guided:learner",
    "reconstruction:humanParticipant"
  ];
  for (const term of preferredTerms) {
    const assignment = document.interaction.roleAssignments.find(item =>
      item.scopeRef.id === sessionId && item.roleTerm === term && participantIds.includes(item.participantRef.id)
    );
    if (assignment) {
      const participant = document.interaction.participants.find(item => item.id === assignment.participantRef.id);
      if (participant) return participant;
    }
  }
  const human = document.interaction.participants.find(item =>
    participantIds.includes(item.id) && (item.participantKind === "human" || item.participantKind === "humanGroup")
  );
  const fallback = human ?? document.interaction.participants.find(item => participantIds.includes(item.id));
  if (!fallback) throw new Error("The selected InteractionSession has no resolvable Participant");
  return fallback;
}

function scalarComputation(value: number | null, unit?: string): ScalarMetricComputation {
  return Object.freeze({
    value,
    ...(unit ? { unit } : {}),
    availability: value === null ? "insufficientData" : "available"
  });
}

function constructObjects(context: SessionAnalysisContext, sessionRef: EntityReference, responsibleAgentRef: EntityReference<"mif:ResponsibleAgent">) {
  const question: ResearchQuestion = Object.freeze({
    id: context.idFactory.next("research-question"),
    entityType: "mif:ResearchQuestion",
    label: "Within-session musical evolution",
    question: "How do the participants' musical contributions and directional similarities evolve during the interaction session?",
    scopeRefs: freezeArray([sessionRef]),
    responsibleAgentRef
  });
  const constructs: Readonly<Record<MetricDescriptor["constructKey"], TargetConstruct>> = Object.freeze({
    activity: Object.freeze({ id: context.idFactory.next("target-construct"), entityType: "mif:TargetConstruct", label: "Musical activity profile", definition: "Observable amount and dynamic span of musical activity within a contribution.", domain: "music interaction" }),
    pitch: Object.freeze({ id: context.idFactory.next("target-construct"), entityType: "mif:TargetConstruct", label: "Pitch organisation", definition: "Observable pitch-space and pitch-class organisation of contributions.", domain: "music interaction" }),
    rhythm: Object.freeze({ id: context.idFactory.next("target-construct"), entityType: "mif:TargetConstruct", label: "Rhythmic organisation", definition: "Observable duration and onset-spacing organisation of contributions.", domain: "music interaction" }),
    adaptation: Object.freeze({ id: context.idFactory.next("target-construct"), entityType: "mif:TargetConstruct", label: "Directional musical adaptation", definition: "Operational directional relation between a contribution and a temporally paired own or partner contribution.", domain: "music interaction" })
  });
  const intent: AnalysisIntent = Object.freeze({
    id: context.idFactory.next("analysis-intent"),
    entityType: "mif:AnalysisIntent",
    label: "Characterise session trajectories without automatic evaluation",
    description: "Compute contribution-level descriptors and explicit directional comparisons, then organise them as participant and interaction trajectories.",
    researchQuestionRefs: freezeArray([reference(question)]),
    objectiveDescriptions: freezeArray([
      "Describe each participant's contribution-level evolution.",
      "Compare a target participant with preceding and following partner contributions, and each participant with its previous own contribution.",
      "Preserve the distinction between analytical similarity and interpretation."
    ]),
    targetConstructRefs: freezeArray(Object.values(constructs).map(reference))
  });
  return Object.freeze({ question, constructs, intent });
}

function comparisonValue(
  left: DistributionResult,
  right: DistributionResult,
  metric: "cosine" | "js"
): number | null {
  if (left.availability !== "available" || right.availability !== "available") return null;
  const leftValues = distributionValues(left.entries);
  const rightValues = distributionValues(right.entries);
  return metric === "cosine"
    ? cosineSimilarity(leftValues, rightValues)
    : jensenShannonDivergence(leftValues, rightValues);
}

export function analyzeInteractionSession(
  document: MifDocument,
  options: SessionAnalysisOptions,
  context: SessionAnalysisContext
): SessionAnalysisOutput {
  const gapConfig = options.phraseGap ? phraseGapConfiguration(options.phraseGap.seconds, options.phraseGap.origin) : undefined;
  const session = selectSession(document, options.interactionSessionId);
  const sessionSequenceIds = new Set(session.sequenceRefs.map(item => item.id));
  const sequences = document.interaction.sequences.filter(item => sessionSequenceIds.has(item.id));
  const attributionIds = new Set(session.participantAttributionRefs.map(item => item.id));
  const attributions = document.interaction.participantAttributions.filter(item => attributionIds.has(item.id));
  const participantIds = session.participantRefs.map(item => item.id);
  const targetParticipant = selectTargetParticipant(document, session.id, participantIds, options);
  const orderedParticipantSequences = participantSequences(sequences, attributions);
  if (orderedParticipantSequences.length === 0) throw new Error("No attributed InteractionSequence is available for analysis");

  const rhythmBinEdges = options.rhythmBinEdges ?? DEFAULT_RHYTHM_BIN_EDGES;
  const rhythmBinLabels = options.rhythmBinLabels ?? DEFAULT_RHYTHM_BIN_LABELS;
  if (rhythmBinEdges.length !== rhythmBinLabels.length + 1) {
    throw new Error("rhythmBinEdges must contain exactly one more value than rhythmBinLabels");
  }
  const provenance = createProcessingProvenanceBuilder({
    idFactory: context.idFactory,
    now: context.now,
    executionKind: "analysis",
    methodId: "mif-session-analysis-pipeline",
    methodVersion: "0.2.0",
    methodLabel: "Interaction-sequence analysis and trajectory construction",
    methodDescription: "Computes sequence metrics, explicit directional comparisons, investigation objects, and indicator trajectories from a reconstructed InteractionSession.",
    implementation: "MIF TypeScript next (investigation PoC 1)",
    parameters: freezeArray<ParameterValue>([
      { name: "targetParticipantId", value: targetParticipant.id, origin: "derived" },
      { name: "responsePairing", value: "closest preceding contribution by another participant", origin: "methodDefault" },
      { name: "followingPartnerPairing", value: "closest following contribution by another participant", origin: "methodDefault" },
      { name: "selfPairing", value: "immediately preceding own contribution", origin: "methodDefault" },
      { name: "sequenceComparisonReference", value: "reference note onsets strictly before first target onset; onset then ascending pitch; not proof of audible playback for archive imports", origin: "methodDefault" },
      { name: "sequenceComparisonCellLimit", value: MAX_SEQUENCE_COMPARISON_CELLS, origin: "implementationDefault" },
      ...(gapConfig ? [{ name: "phraseGapSeconds", value: gapConfig.seconds, unit: "seconds", origin: gapConfig.origin } as const] : []),
      { name: "rhythmBinEdgesSeconds", value: rhythmBinEdges.map(value => Number.isFinite(value) ? value : "Infinity").join(","), origin: "methodDefault" }
    ])
  });
  const catalog = buildCatalog(context);
  const trajectorySummaryMethod: Method = Object.freeze({
    id: context.idFactory.next("method"),
    entityType: "mif:Method",
    label: "Trajectory descriptive summary",
    description: "Computes descriptive, non-evaluative trajectory summaries from available IndicatorTrajectory points."
  });
  const trajectorySummaryMethodVersion: MethodVersion = Object.freeze({
    id: context.idFactory.next("method-version"),
    entityType: "mif:MethodVersion",
    label: "Trajectory descriptive summary 1.0",
    methodRef: reference(trajectorySummaryMethod),
    version: "1.0",
    description: trajectorySummaryMethod.description,
    implementation: "MIF TypeScript reference implementation alpha.6"
  });
  const trajectorySummaryDefinition = createTrajectorySummaryDefinition(
    context.idFactory,
    reference(trajectorySummaryMethodVersion)
  );
  const definitions = [
    ...catalog.descriptors.map(item => item.definition),
    trajectorySummaryDefinition
  ];
  const analysisExecutions: AnalysisExecution[] = [];
  const results: CoreAnalysisResult[] = [];
  const derivations: Derivation[] = [];
  const sequenceRecords: SequenceAnalysisRecord[] = [];
  const scalarBySequenceAndKey = new Map<string, ScalarResult>();
  const distributionBySequenceAndKey = new Map<string, DistributionResult>();
  const analysisKey = (sequenceId: string, key: AnalysisMetricKey) => `${sequenceId}::${key}`;

  for (const participantSequence of orderedParticipantSequences) {
    const sequence = participantSequence.sequence;
    const events = eventsForInteractionSequence(document, sequence);
    const scalarComputations: Readonly<Record<SequenceScalarMetricKey, () => ScalarMetricComputation>> = Object.freeze({
      noteCount: () => noteCount(events),
      pitchRange: () => pitchRange(events),
      durationRange: () => durationRange(events),
      velocityRange: () => velocityRange(events),
      pitchEntropy: () => pitchEntropy(events),
      pitchIntervalEntropy: () => pitchIntervalEntropy(events),
      chromaEntropy: () => chromaEntropy(events)
    });
    const scalarResults = {} as Record<SequenceScalarMetricKey, ScalarResult>;
    for (const key of Object.keys(scalarComputations) as SequenceScalarMetricKey[]) {
      const item = descriptor(catalog, key);
      const output = executeScalarMetric({
        definition: item.definition,
        inputBindings: freezeArray([{ role: "sequence", objectRef: reference(sequence) }]),
        parameterSetRef: reference(provenance.parameterSet),
        responsibleAgentRefs: freezeArray([reference(provenance.agent)]),
        idFactory: context.idFactory,
        now: context.now,
        compute: scalarComputations[key],
        resultLabel: `${sequence.label ?? sequence.id} — ${item.definition.label ?? key}`
      });
      scalarResults[key] = output.result;
      scalarBySequenceAndKey.set(analysisKey(sequence.id, key), output.result);
      analysisExecutions.push(output.execution);
      results.push(output.result);
      derivations.push(output.derivation);
    }
    const distributionComputations = Object.freeze({
      chromaDistribution: () => chromaDistribution(events),
      durationDistribution: () => durationDistribution(events, rhythmBinLabels, rhythmBinEdges),
      positiveIoiDistribution: () => positiveIoiDistribution(events, rhythmBinLabels, rhythmBinEdges)
    });
    const distributionResults = {} as Record<DistributionMetricKey, DistributionResult>;
    for (const key of Object.keys(distributionComputations) as DistributionMetricKey[]) {
      const item = descriptor(catalog, key);
      const output = executeDistributionMetric({
        definition: item.definition,
        inputBindings: freezeArray([{ role: "sequence", objectRef: reference(sequence) }]),
        parameterSetRef: reference(provenance.parameterSet),
        responsibleAgentRefs: freezeArray([reference(provenance.agent)]),
        idFactory: context.idFactory,
        now: context.now,
        compute: distributionComputations[key],
        resultLabel: `${sequence.label ?? sequence.id} — ${item.definition.label ?? key}`
      });
      distributionResults[key] = output.result;
      distributionBySequenceAndKey.set(analysisKey(sequence.id, key), output.result);
      analysisExecutions.push(output.execution);
      results.push(output.result);
      derivations.push(output.derivation);
    }
    sequenceRecords.push(Object.freeze({
      participantSequence,
      scalarResults: Object.freeze(scalarResults),
      distributionResults: Object.freeze(distributionResults)
    }));
  }

  const pairRecords: PairAnalysisRecord[] = [];
  const comparisonResultRecords = new Map<string, { result: ScalarResult; playerCoordinate: number; sourceSequence: InteractionSequence }[]>();
  const pairs = [...directionalPairs(orderedParticipantSequences, targetParticipant.id), ...selfPairs(orderedParticipantSequences)];
  const pairGroupKinds = new Map<string, DirectionalSequencePair>();
  const eventsBySequence = new Map(orderedParticipantSequences.map(item => [item.sequence.id, eventsForInteractionSequence(document, item.sequence)]));
  for (const pair of pairs) {
    const pairResults: Partial<Record<ComparisonMetricKey, ScalarResult>> = {};
    const groupKey = comparisonGroupKey(pair);
    pairGroupKinds.set(groupKey, pair);
    const distributionComparisons: readonly {
      readonly key: Exclude<ComparisonMetricKey, "responseGap" | SequenceComparisonKey>;
      readonly distributionKey: DistributionMetricKey;
      readonly method: "cosine" | "js";
    }[] = freezeArray([
      { key: "chromaSimilarityCosine", distributionKey: "chromaDistribution", method: "cosine" },
      { key: "chromaDivergenceJS", distributionKey: "chromaDistribution", method: "js" },
      { key: "durationSimilarityCosine", distributionKey: "durationDistribution", method: "cosine" },
      { key: "durationDivergenceJS", distributionKey: "durationDistribution", method: "js" },
      { key: "positiveIoiSimilarityCosine", distributionKey: "positiveIoiDistribution", method: "cosine" },
      { key: "positiveIoiDivergenceJS", distributionKey: "positiveIoiDistribution", method: "js" }
    ]);
    const coordinate = pair.pairingKind === "followingPartner"
      ? pair.reference.participantTurn
      : pair.target.participantTurn;
    const sourceSequence = pair.pairingKind === "followingPartner" ? pair.reference.sequence : pair.target.sequence;
    for (const comparison of distributionComparisons) {
      const left = distributionBySequenceAndKey.get(analysisKey(pair.reference.sequence.id, comparison.distributionKey));
      const right = distributionBySequenceAndKey.get(analysisKey(pair.target.sequence.id, comparison.distributionKey));
      if (!left || !right) continue;
      const item = descriptor(catalog, comparison.key);
      const output = executeScalarMetric({
        definition: item.definition,
        inputBindings: freezeArray([
          { role: "referenceDistribution", objectRef: reference(left), order: 1 },
          { role: "targetDistribution", objectRef: reference(right), order: 2 }
        ]),
        parameterSetRef: reference(provenance.parameterSet),
        responsibleAgentRefs: freezeArray([reference(provenance.agent)]),
        idFactory: context.idFactory,
        now: context.now,
        compute: () => scalarComputation(comparisonValue(left, right, comparison.method), comparison.method === "cosine" ? "ratio" : "bits"),
        resultLabel: `${pair.pairingKind} ${item.definition.label ?? comparison.key}: ${pair.reference.sequence.label ?? pair.reference.sequence.id} → ${pair.target.sequence.label ?? pair.target.sequence.id}`
      });
      pairResults[comparison.key] = output.result;
      analysisExecutions.push(output.execution);
      results.push(output.result);
      derivations.push(output.derivation);
      const recordKey = `${groupKey}::${comparison.key}`;
      comparisonResultRecords.set(recordKey, [
        ...(comparisonResultRecords.get(recordKey) ?? []),
        { result: output.result, playerCoordinate: coordinate, sourceSequence }
      ]);
    }
    const similarities = compareSequenceMaterial(
      eventsBySequence.get(pair.reference.sequence.id) ?? [],
      eventsBySequence.get(pair.target.sequence.id) ?? []
    );
    for (const key of sequenceComparisonKeys) {
      const item = descriptor(catalog, key);
      const output = executeScalarMetric({
        definition: item.definition,
        inputBindings: freezeArray([
          { role: "referenceSequence", objectRef: reference(pair.reference.sequence), order: 1 },
          { role: "targetSequence", objectRef: reference(pair.target.sequence), order: 2 }
        ]),
        parameterSetRef: reference(provenance.parameterSet),
        responsibleAgentRefs: freezeArray([reference(provenance.agent)]),
        idFactory: context.idFactory,
        now: context.now,
        compute: () => scalarComputation(similarities[key], key === "pitchLcsLength" || key === "referenceNoteCount" || key === "targetNoteCount" ? "notes" : "ratio"),
        resultLabel: `${pair.pairingKind} ${item.definition.label}: ${pair.reference.sequence.label ?? pair.reference.sequence.id} → ${pair.target.sequence.label ?? pair.target.sequence.id}`
      });
      pairResults[key] = output.result;
      analysisExecutions.push(output.execution);
      results.push(output.result);
      derivations.push(output.derivation);
      const recordKey = `${groupKey}::${key}`;
      comparisonResultRecords.set(recordKey, [
        ...(comparisonResultRecords.get(recordKey) ?? []),
        { result: output.result, playerCoordinate: coordinate, sourceSequence }
      ]);
    }
    if (pair.pairingKind === "response") {
      const item = descriptor(catalog, "responseGap");
      const gap = pair.target.sequence.temporalExtent.startSeconds - pair.reference.sequence.temporalExtent.endSeconds;
      const output = executeScalarMetric({
        definition: item.definition,
        inputBindings: freezeArray([
          { role: "referenceSequence", objectRef: reference(pair.reference.sequence), order: 1 },
          { role: "targetSequence", objectRef: reference(pair.target.sequence), order: 2 }
        ]),
        parameterSetRef: reference(provenance.parameterSet),
        responsibleAgentRefs: freezeArray([reference(provenance.agent)]),
        idFactory: context.idFactory,
        now: context.now,
        compute: () => scalarComputation(gap, "seconds"),
        resultLabel: `Response gap: ${pair.reference.sequence.label ?? pair.reference.sequence.id} → ${pair.target.sequence.label ?? pair.target.sequence.id}`
      });
      pairResults.responseGap = output.result;
      analysisExecutions.push(output.execution);
      results.push(output.result);
      derivations.push(output.derivation);
      const recordKey = `${pair.pairingKind}::responseGap`;
      comparisonResultRecords.set(recordKey, [
        ...(comparisonResultRecords.get(recordKey) ?? []),
        { result: output.result, playerCoordinate: coordinate, sourceSequence }
      ]);
    }
    pairRecords.push(Object.freeze({ pair, scalarResults: Object.freeze(pairResults) }));
  }

  const constructSet = constructObjects(context, reference(session), reference(provenance.agent));
  const indicatorByKey = new Map<AnalysisMetricKey, IndicatorSpecification>();
  const indicatorSpecifications = catalog.descriptors
    .filter(item => item.definition.resultStructure === "scalar")
    .map(item => {
      const indicator: IndicatorSpecification = Object.freeze({
        id: context.idFactory.next("indicator-specification"),
        entityType: "mif:IndicatorSpecification",
        label: `${item.definition.label ?? item.key} indicator`,
        constructRef: reference(constructSet.constructs[item.constructKey]),
        analysisDefinitionRefs: freezeArray([reference(item.definition)]),
        role: item.constructKey === "adaptation" ? "primary" : "complementary",
        expectedMeaning: item.expectedMeaning,
        limitations: item.limitations
      });
      indicatorByKey.set(item.key, indicator);
      return indicator;
    });
  const operationalisations: Operationalisation[] = (Object.keys(constructSet.constructs) as MetricDescriptor["constructKey"][]).map(key => {
    const construct = constructSet.constructs[key];
    const indicators = indicatorSpecifications.filter(item => item.constructRef.id === construct.id);
    return Object.freeze({
      id: context.idFactory.next("operationalisation"),
      entityType: "mif:Operationalisation",
      label: `${construct.label ?? construct.id} operationalisation`,
      constructRef: reference(construct),
      indicatorSpecificationRefs: freezeArray(indicators.map(reference)),
      rationale: "Uses multiple contribution-level indicators rather than assigning the construct to one metric value.",
      assumptions: freezeArray(["The selected reconstruction and participant attribution are adequate for the declared study question."]),
      limitations: freezeArray(["No positive or negative evaluation is implied by the direction of change."])
    });
  });
  const plan: AnalysisPlan = Object.freeze({
    id: context.idFactory.next("analysis-plan"),
    entityType: "mif:AnalysisPlan",
    label: options.label ?? "Within-session interaction trajectory plan",
    analysisIntentRefs: freezeArray([reference(constructSet.intent)]),
    analysisDefinitionRefs: freezeArray(definitions.map(reference)),
    operationalisationRefs: freezeArray(operationalisations.map(reference)),
    unitOfAnalysis: "reconstructed InteractionSequence",
    temporalOrganisation: "participant-local contribution order",
    pairingPolicy: "response: closest preceding contribution by another Participant; followingPartner: closest following contribution by another Participant; self: immediately preceding own contribution",
    alignmentPolicy: "participant-local turn number"
  });

  const trajectories: IndicatorTrajectory[] = [];
  const trajectoryDerivations: Derivation[] = [];
  const participantById = new Map(document.interaction.participants.map(item => [item.id, item]));
  const scalarMetricKeys: readonly SequenceScalarMetricKey[] = freezeArray([
    "noteCount", "pitchRange", "durationRange", "velocityRange", "pitchEntropy", "pitchIntervalEntropy", "chromaEntropy"
  ]);
  for (const participantId of participantIds) {
    const records = sequenceRecords.filter(item => item.participantSequence.participantId === participantId);
    const participant = participantById.get(participantId);
    for (const key of scalarMetricKeys) {
      const indicator = indicatorByKey.get(key);
      if (!indicator || records.length === 0) continue;
      const built = buildIndicatorTrajectory({
        idFactory: context.idFactory,
        label: `${participant?.label ?? participantId} — ${descriptor(catalog, key).definition.label ?? key} trajectory`,
        indicatorSpecificationRef: reference(indicator),
        analysisPlanRef: reference(plan),
        domain: "participant-local contribution order",
        points: freezeArray(records.map(record => ({
          coordinate: record.participantSequence.participantTurn,
          result: record.scalarResults[key],
          sourceInteractionRef: reference(record.participantSequence.sequence)
        }))),
        ...(records[0]?.scalarResults[key].unit ? { unit: records[0].scalarResults[key].unit } : {}),
        executionRef: Object.freeze({ id: provenance.executionId, entityType: "mif:Execution" })
      });
      trajectories.push(built.trajectory);
      trajectoryDerivations.push(built.derivation);
    }
  }
  for (const [recordKey, records] of comparisonResultRecords) {
    const split = recordKey.lastIndexOf("::");
    const group = recordKey.slice(0, split);
    const keyValue = recordKey.slice(split + 2);
    const key = keyValue as ComparisonMetricKey;
    const indicator = indicatorByKey.get(key);
    if (!indicator || records.length === 0) continue;
    const groupPair = pairGroupKinds.get(group);
    const pairingKind = groupPair?.pairingKind === "self" ? "previous own" : group === "response" ? "response" : "following partner";
    const owner = groupPair?.pairingKind === "self" ? participantById.get(groupPair.target.participantId) : targetParticipant;
    const built = buildIndicatorTrajectory({
      idFactory: context.idFactory,
      label: `${owner?.label ?? owner?.id ?? targetParticipant.id} — ${pairingKind} ${descriptor(catalog, key).definition.label ?? key} trajectory`,
      indicatorSpecificationRef: reference(indicator),
      analysisPlanRef: reference(plan),
      domain: groupPair?.pairingKind === "self" ? "same-participant contribution order" : "target-participant contribution order",
      points: freezeArray(records.map(record => ({
        coordinate: record.playerCoordinate,
        result: record.result,
        sourceInteractionRef: reference(record.sourceSequence)
      }))),
      ...(records[0]?.result.unit ? { unit: records[0].result.unit } : {}),
      executionRef: Object.freeze({ id: provenance.executionId, entityType: "mif:Execution" })
    });
    trajectories.push(built.trajectory);
    trajectoryDerivations.push(built.derivation);
  }

  const trajectorySummaryResults: TrajectorySummaryResult[] = [];
  for (const trajectory of trajectories) {
    const summary = executeTrajectorySummary(trajectory, trajectorySummaryDefinition, {
      idFactory: context.idFactory,
      now: context.now,
      parameterSetRef: reference(provenance.parameterSet),
      responsibleAgentRefs: freezeArray([reference(provenance.agent)])
    });
    analysisExecutions.push(summary.execution);
    results.push(summary.result);
    derivations.push(summary.derivation);
    trajectorySummaryResults.push(summary.result);
  }

  const investigationObjects = [
    constructSet.question,
    ...Object.values(constructSet.constructs),
    constructSet.intent,
    ...indicatorSpecifications,
    ...operationalisations,
    plan
  ];
  for (const object of investigationObjects) {
    derivations.push(provenance.derivation(
      reference(object),
      freezeArray([reference(session), ...definitions.map(reference)]),
      "computedFrom",
      `${object.label ?? object.id} created by the session analysis plan`
    ));
  }
  derivations.push(...trajectoryDerivations);

  const outputRefs: EntityReference[] = [
    ...definitions.map(reference),
    ...analysisExecutions.map(reference),
    ...results.map(reference),
    ...investigationObjects.map(reference),
    ...trajectories.map(reference)
  ];
  const execution = provenance.execution(
    freezeArray([reference(session), ...sequences.map(reference)]),
    freezeArray(outputRefs),
    results.some(result => result.availability !== "available")
  );
  const addedProvenance = Object.freeze({
    responsibleAgents: freezeArray([provenance.agent]),
    methods: freezeArray([...catalog.descriptors.map(item => item.method), trajectorySummaryMethod, provenance.method]),
    methodVersions: freezeArray([...catalog.descriptors.map(item => item.methodVersion), trajectorySummaryMethodVersion, provenance.methodVersion]),
    parameterSets: freezeArray([provenance.parameterSet]),
    executions: freezeArray([execution]),
    derivations: freezeArray(derivations)
  });

  const updated: MifDocument = Object.freeze({
    ...document,
    prototypeVersion: "0.4.0-alpha.7-investigation.2",
    extensions: ensureExtension(document.extensions, {
      extensionId: "mif-interaction-analysis-trajectories",
      version: "0.3.0",
      namespace: "mif-metric"
    }),
    analysis: Object.freeze({
      definitions: freezeArray([...document.analysis.definitions, ...definitions]),
      executions: freezeArray([...document.analysis.executions, ...analysisExecutions]),
      results: freezeArray([...document.analysis.results, ...results])
    }),
    investigation: Object.freeze({
      researchQuestions: freezeArray([...document.investigation.researchQuestions, constructSet.question]),
      analysisIntents: freezeArray([...document.investigation.analysisIntents, constructSet.intent]),
      targetConstructs: freezeArray([...document.investigation.targetConstructs, ...Object.values(constructSet.constructs)]),
      indicatorSpecifications: freezeArray([...document.investigation.indicatorSpecifications, ...indicatorSpecifications]),
      operationalisations: freezeArray([...document.investigation.operationalisations, ...operationalisations]),
      analysisPlans: freezeArray([...document.investigation.analysisPlans, plan]),
      indicatorTrajectories: freezeArray([...document.investigation.indicatorTrajectories, ...trajectories])
    }),
    provenance: mergeProvenanceModels(document.provenance, addedProvenance)
  });

  return Object.freeze({
    document: updated,
    interactionSessionId: session.id,
    targetParticipantId: targetParticipant.id,
    sequenceRecords: freezeArray(sequenceRecords),
    pairRecords: freezeArray(pairRecords),
    createdTrajectories: freezeArray(trajectories),
    trajectorySummaryResults: freezeArray(trajectorySummaryResults)
  });
}
