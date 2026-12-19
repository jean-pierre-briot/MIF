import { projectReferenceWindows } from "../analysis/services/reference-windows.js";
import { projectMultiRegimes } from "../analysis/evolution/multidimensional-regimes.js";
import type { MifDocument } from "../document/model.js";
import type {
  ComparisonMetricKey,
  DistributionMetricKey,
  SequenceScalarMetricKey,
  SessionAnalysisOutput
} from "../analysis/services/session-analysis.js";
import { projectOverlapEntries } from "../analysis/services/overlap-entries.js";
import { projectOnsetRegimes } from "../analysis/evolution/onset-regimes.js";
import { phraseGapConfiguration, type PhraseGapConfiguration } from "../analysis/services/phrase-gap.js";
import { comparisonGroupKey } from "../analysis/services/interaction-pairing.js";
import { eventsForInteractionSequence } from "../analysis/services/sequence-events.js";
import type {
  MetricsChart,
  MetricsSection,
  PlaybackSequence,
  SessionMetricsViewModel,
  TrajectorySummaryView
} from "./model.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

const scalarLabels: Readonly<Record<SequenceScalarMetricKey, string>> = Object.freeze({
  noteCount: "Number of notes",
  pitchRange: "Pitch range",
  durationRange: "Duration range",
  velocityRange: "Velocity range",
  pitchEntropy: "Pitch entropy",
  pitchIntervalEntropy: "Pitch-interval entropy",
  chromaEntropy: "Chroma entropy"
});

const distributionLabels: Readonly<Record<DistributionMetricKey, string>> = Object.freeze({
  chromaDistribution: "Chroma distribution",
  durationDistribution: "Note-duration distribution",
  positiveIoiDistribution: "Positive IOI distribution"
});

const comparisonLabels: Readonly<Record<ComparisonMetricKey, string>> = Object.freeze({
  chromaSimilarityCosine: "Chroma similarity (cosine)",
  chromaDivergenceJS: "Chroma divergence (Jensen-Shannon)",
  durationSimilarityCosine: "Duration similarity (cosine)",
  durationDivergenceJS: "Duration divergence (Jensen-Shannon)",
  positiveIoiSimilarityCosine: "Positive IOI similarity (cosine)",
  positiveIoiDivergenceJS: "Positive IOI divergence (Jensen-Shannon)",
  responseGap: "Response gap",
  referenceNoteCount: "Reference notes before target onset",
  targetNoteCount: "Target notes",
  observedChromaSimilarityCosine: "Available-material chroma similarity (cosine)",
  pitchLcsLength: "Pitch LCS length",
  pitchLcsCoverage: "Pitch LCS coverage",
  pitchContiguousCoverage: "Longest contiguous pitch-match coverage",
  intervalLcsCoverage: "Pitch-interval LCS coverage"
});

const roleLabels: Readonly<Record<string, string>> = Object.freeze({
  "continuator:humanMusician": "Player",
  "continuator:continuatorSystem": "Continuator",
  "guided:learner": "Learner",
  "guided:referencePerformer": "Reference performer",
  "guided:artificialGuide": "Artificial guide"
});

function safeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

function roleTermForParticipant(document: MifDocument, participantId: string, sessionId: string): string | undefined {
  return document.interaction.roleAssignments.find(item =>
    item.participantRef.id === participantId && item.scopeRef.id === sessionId
  )?.roleTerm;
}

function participantDisplayTitle(document: MifDocument, participantId: string, sessionId: string): string {
  const participant = document.interaction.participants.find(item => item.id === participantId);
  const roleTerm = roleTermForParticipant(document, participantId, sessionId);
  return roleTerm && roleLabels[roleTerm]
    ? `${roleLabels[roleTerm]} — ${participant?.label ?? participantId}`
    : participant?.label ?? participantId;
}

function participantSections(document: MifDocument, output: SessionAnalysisOutput): readonly MetricsSection[] {
  const participantIds = [...new Set(output.sequenceRecords.map(item => item.participantSequence.participantId))];
  const scalarKeys = Object.keys(scalarLabels) as SequenceScalarMetricKey[];
  const distributionKeys = Object.keys(distributionLabels) as DistributionMetricKey[];
  const summaryByTrajectory = new Map(output.trajectorySummaryResults.map(item => [item.trajectoryRef.id, item]));
  return freezeArray(participantIds.map(participantId => {
    const records = output.sequenceRecords
      .filter(item => item.participantSequence.participantId === participantId)
      .sort((left, right) => left.participantSequence.participantTurn - right.participantSequence.participantTurn);
    const turns = records.map(item => item.participantSequence.participantTurn);
    const scalarCharts: MetricsChart[] = scalarKeys.map(key => {
      const trajectory = output.createdTrajectories.find(item =>
        item.label?.startsWith(`${document.interaction.participants.find(p => p.id === participantId)?.label ?? participantId} —`)
        && item.indicatorSpecificationRef.id === document.investigation.indicatorSpecifications.find(indicator =>
          indicator.analysisDefinitionRefs.some(definitionRef =>
            document.analysis.definitions.find(definition => definition.id === definitionRef.id)?.semanticIdentifier === `mif-metric:${key}`
          )
        )?.id
      );
      const summary = trajectory ? summaryByTrajectory.get(trajectory.id) : undefined;
      return Object.freeze({
        id: `${safeId(participantId)}-${key}`,
        metricKey: key,
        kind: "bar",
        title: scalarLabels[key],
        x: freezeArray(turns),
        y: freezeArray(records.map(item => typeof item.scalarResults[key].value === "number" ? item.scalarResults[key].value : null)),
        xTitle: "Participant turn",
        ...(records[0]?.scalarResults[key].unit ? { unit: records[0].scalarResults[key].unit, yTitle: records[0].scalarResults[key].unit } : {}),
        sources: freezeArray(records.map(item => ({
          sequenceId: item.participantSequence.sequence.id,
          resultId: item.scalarResults[key].id,
          ...(trajectory ? { trajectoryId: trajectory.id } : {}),
          ...(summary ? { summaryResultId: summary.id } : {})
        })))
      });
    });
    const distributionCharts: MetricsChart[] = distributionKeys.map(key => {
      const categories = records[0]?.distributionResults[key].entries.map(entry => entry.category) ?? [];
      const z = categories.map((_, categoryIndex) =>
        records.map(item => item.distributionResults[key].entries[categoryIndex]?.value ?? null)
      );
      return Object.freeze({
        id: `${safeId(participantId)}-${key}`,
        metricKey: key,
        kind: "heatmap",
        title: distributionLabels[key],
        x: freezeArray(turns),
        y: freezeArray(categories),
        z: freezeArray(z.map(row => freezeArray(row))),
        xTitle: "Participant turn",
        yTitle: key === "chromaDistribution" ? "Chroma" : "Time bin",
        sources: freezeArray(records.map(item => ({
          sequenceId: item.participantSequence.sequence.id,
          resultId: item.distributionResults[key].id
        })))
      });
    });
    return Object.freeze({
      id: `participant-${safeId(participantId)}`,
      title: participantDisplayTitle(document, participantId, output.interactionSessionId),
      note: participantId === output.targetParticipantId
        ? "Target participant selected by the analysis plan. Click a chart point to select the corresponding contribution; playback and interpretation controls are available in Linked listening below."
        : "Partner participant represented in the reconstructed session. Click a chart point to select the corresponding contribution; playback and interpretation controls are available in Linked listening below.",
      charts: freezeArray([...scalarCharts, ...distributionCharts])
    });
  }));
}

function comparisonSections(output: SessionAnalysisOutput): readonly MetricsSection[] {
  const comparisonKeys = Object.keys(comparisonLabels) as ComparisonMetricKey[];
  const actualGroups = [...new Set(output.pairRecords.map(item => comparisonGroupKey(item.pair)))];
  const groups = ["response", "followingPartner", ...actualGroups.filter(group => group.startsWith("self:"))].filter(group => actualGroups.includes(group));
  const participantLabel = (id: string) => output.document.interaction.participants.find(p => p.id === id)?.label ?? id;
  return freezeArray(groups.map(group => {
    const records = output.pairRecords.filter(item => comparisonGroupKey(item.pair) === group);
    const first = records[0]!;
    const kind = first.pair.pairingKind;
    const charts: MetricsChart[] = [];
    for (const key of comparisonKeys) {
      const available = records.filter(item => item.scalarResults[key] !== undefined);
      if (available.length === 0) continue;
      const resultIds = new Set(available.map(item => item.scalarResults[key]?.id));
      const trajectory = output.createdTrajectories.find(item => item.points.length > 0
        && item.points.every(point => resultIds.has(point.sourceResultRef.id)));
      const summary = trajectory
        ? output.trajectorySummaryResults.find(item => item.trajectoryRef.id === trajectory.id)
        : undefined;
      const isFullDistribution = key !== "observedChromaSimilarityCosine" && (key.includes("Similarity") || key.includes("Divergence"));
      const description = kind === "self" ? "Immediately preceding own contribution → current contribution"
        : kind === "response" ? "Closest preceding partner contribution → target participant contribution"
        : "Target participant contribution → closest following partner contribution";
      charts.push(Object.freeze({
        id: `${kind === "self" ? safeId(group) : group}-${key}`,
        metricKey: key,
        kind: key === "responseGap" ? "line" : "bar",
        title: comparisonLabels[key],
        subtitle: isFullDistribution ? `${description} (whole contributions)` : description,
        x: freezeArray(available.map(item => kind === "followingPartner" ? item.pair.reference.participantTurn : item.pair.target.participantTurn)),
        y: freezeArray(available.map(item => {
          const value = item.scalarResults[key]?.value;
          return typeof value === "number" ? value : null;
        })),
        xTitle: kind === "self" ? "Participant turn" : "Target participant turn",
        ...(available[0]?.scalarResults[key]?.unit
          ? { unit: available[0].scalarResults[key]?.unit, yTitle: available[0].scalarResults[key]?.unit }
          : {}),
        sources: freezeArray(available.map(item => {
          const result = item.scalarResults[key];
          return {
            ...(result ? { resultId: result.id } : {}),
            ...(trajectory ? { trajectoryId: trajectory.id } : {}),
            ...(summary ? { summaryResultId: summary.id } : {}),
            referenceSequenceId: item.pair.reference.sequence.id,
            targetSequenceId: item.pair.target.sequence.id
          };
        }))
      }));
    }
    return Object.freeze({
      id: `interaction-${kind === "self" ? safeId(group) : group}`,
      title: kind === "self" ? `Self-similarity — ${participantLabel(first.pair.target.participantId)}`
        : kind === "response" ? "Target participant responses" : "Following partner contributions",
      note: (kind === "self"
        ? "Previous own contribution as reference; the first contribution has no comparison."
        : kind === "response"
        ? "Closest preceding contribution by another participant."
        : "Closest following contribution by another participant.")
        + " Whole-contribution distribution measures can include material after the target onset. Available-material chroma and LCS measures use only reference attacks strictly before the target onset; for phrase archives, this is reconstructed order, not actual playback. Click a point to replay the original pair.",
      charts: freezeArray(charts)
    });
  }).filter(section => section.charts.length > 0));
}

function trajectorySummaryViews(output: SessionAnalysisOutput): readonly TrajectorySummaryView[] {
  const trajectoryById = new Map(output.createdTrajectories.map(item => [item.id, item]));
  return freezeArray(output.trajectorySummaryResults.map(summary => {
    const trajectory = trajectoryById.get(summary.trajectoryRef.id);
    return Object.freeze({
      id: `summary-${safeId(summary.id)}`,
      trajectoryId: summary.trajectoryRef.id,
      summaryResultId: summary.id,
      title: trajectory?.label ?? summary.label ?? summary.id,
      availability: summary.availability,
      ...(summary.unit ? { unit: summary.unit } : {}),
      pointCount: summary.pointCount,
      availablePointCount: summary.availablePointCount,
      initialValue: summary.initialValue,
      finalValue: summary.finalValue,
      netChange: summary.netChange,
      mean: summary.mean,
      minimum: summary.minimum,
      maximum: summary.maximum,
      range: summary.range,
      standardDeviation: summary.standardDeviation,
      globalSlope: summary.globalSlope,
      meanAbsoluteFirstDifference: summary.meanAbsoluteFirstDifference
    });
  }));
}

function playbackSequences(document: MifDocument, output: SessionAnalysisOutput): readonly PlaybackSequence[] {
  const attributionBySequence = new Map<string, string>();
  for (const attribution of document.interaction.participantAttributions) {
    const participantId = attribution.participantRefs[0]?.id;
    if (participantId) attributionBySequence.set(attribution.targetRef.id, participantId);
  }
  return freezeArray(document.interaction.sequences
    .filter(sequence => sequence.interactionSessionRef.id === output.interactionSessionId)
    .sort((left, right) =>
      (left.order ?? Number.MAX_SAFE_INTEGER) - (right.order ?? Number.MAX_SAFE_INTEGER)
      || left.temporalExtent.startSeconds - right.temporalExtent.startSeconds
    )
    .map(sequence => {
      const participantId = attributionBySequence.get(sequence.id) ?? "unknown-participant";
      const participant = document.interaction.participants.find(item => item.id === participantId);
      const roleTerm = roleTermForParticipant(document, participantId, output.interactionSessionId);
      const events = eventsForInteractionSequence(document, sequence);
      return Object.freeze({
        sequenceId: sequence.id,
        participantId,
        participantLabel: participant?.label ?? participantId,
        ...(roleTerm && roleLabels[roleTerm] ? { roleLabel: roleLabels[roleTerm] } : {}),
        label: sequence.label ?? `Interaction sequence ${sequence.order ?? sequence.id}`,
        ...(sequence.order === undefined ? {} : { order: sequence.order }),
        absoluteStartSeconds: sequence.temporalExtent.startSeconds,
        absoluteEndSeconds: sequence.temporalExtent.endSeconds,
        notes: freezeArray(events.map(event => Object.freeze({
          eventId: event.id,
          pitch: event.pitch,
          velocity: event.velocity,
          startSeconds: Math.max(0, event.temporalExtent.startSeconds - sequence.temporalExtent.startSeconds),
          durationSeconds: Math.max(0.01, event.temporalExtent.endSeconds - event.temporalExtent.startSeconds)
        })))
      });
    }));
}

export function buildSessionMetricsViewModel(
  document: MifDocument,
  output: SessionAnalysisOutput,
  generatedAt: string
): SessionMetricsViewModel {
  const session = document.interaction.sessions.find(item => item.id === output.interactionSessionId);
  const planId = output.createdTrajectories[0]?.analysisPlanRef.id;
  const execution = document.provenance.executions.find(item => item.executionKind === "analysis"
    && item.outputRefs.some(ref => ref.id === planId));
  const parameter = document.provenance.parameterSets.find(item => item.id === execution?.parameterSetRef.id)
    ?.values.find(item => item.name === "phraseGapSeconds");
  let phraseGap: PhraseGapConfiguration | undefined;
  if (typeof parameter?.value === "number"
      && (parameter.origin === "explicit" || parameter.origin === "methodDefault" || parameter.origin === "experimentConfiguration")) {
    phraseGap = phraseGapConfiguration(parameter.value, parameter.origin);
  }
  return Object.freeze({
    schemaVersion: "mif-metrics-view-0.2",
    mifDocumentId: document.id,
    mifVersion: document.mifVersion,
    prototypeVersion: document.prototypeVersion,
    generatedAt,
    title: `${session?.label ?? "Interaction session"} — metrics, trajectories, and review`,
    interactionSessionId: output.interactionSessionId,
    targetParticipantId: output.targetParticipantId,
    ...(phraseGap ? { phraseGap } : {}),
    ...(["0.4.0-alpha.7-investigation.1", "0.4.0-alpha.7-investigation.2"].includes(document.prototypeVersion) ? { onsetRegimes: projectOnsetRegimes(document, output.interactionSessionId), overlapEntries: projectOverlapEntries(document, output.interactionSessionId) } : {}),
    ...(document.prototypeVersion === "0.4.0-alpha.7-investigation.2" ? { referenceWindows: projectReferenceWindows(document, output.interactionSessionId), multidimensionalRegimes: projectMultiRegimes(document, output.interactionSessionId) } : {}),
    sections: freezeArray([
      ...participantSections(document, output),
      ...comparisonSections(output)
    ]),
    trajectorySummaries: trajectorySummaryViews(output),
    playbackSequences: playbackSequences(document, output)
  });
}
