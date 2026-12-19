import type { ReferenceWindowProjection } from "../analysis/services/reference-windows.js";
import type { MultiRegimeAssessment } from "../analysis/evolution/multidimensional-regimes.js";
import type { OverlapEntryProjection } from "../analysis/services/overlap-entries.js";
import type { OnsetRegimeAssessment } from "../analysis/evolution/onset-regimes.js";
import type { PhraseGapConfiguration } from "../analysis/services/phrase-gap.js";
export type MetricsChartKind = "bar" | "line" | "heatmap";

export interface MetricsChartSource {
  readonly sequenceId?: string;
  readonly resultId?: string;
  readonly trajectoryId?: string;
  readonly summaryResultId?: string;
  readonly referenceSequenceId?: string;
  readonly targetSequenceId?: string;
}

export interface MetricsChart {
  readonly id: string;
  readonly kind: MetricsChartKind;
  /** Stable grouping key for presentation selection; optional in older views. */
  readonly metricKey?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly x: readonly (number | string)[];
  readonly y?: readonly (number | string | null)[];
  readonly z?: readonly (readonly (number | null)[])[];
  readonly xTitle?: string;
  readonly yTitle?: string;
  readonly unit?: string;
  readonly sources: readonly MetricsChartSource[];
}

export interface MetricsSection {
  readonly id: string;
  readonly title: string;
  readonly note?: string;
  readonly charts: readonly MetricsChart[];
}

export interface TrajectorySummaryView {
  readonly id: string;
  readonly trajectoryId: string;
  readonly summaryResultId: string;
  readonly title: string;
  readonly availability: string;
  readonly unit?: string;
  readonly pointCount: number;
  readonly availablePointCount: number;
  readonly initialValue: number | null;
  readonly finalValue: number | null;
  readonly netChange: number | null;
  readonly mean: number | null;
  readonly minimum: number | null;
  readonly maximum: number | null;
  readonly range: number | null;
  readonly standardDeviation: number | null;
  readonly globalSlope: number | null;
  readonly meanAbsoluteFirstDifference: number | null;
}

export interface PlaybackNote {
  readonly eventId: string;
  readonly pitch: number;
  readonly velocity: number;
  readonly startSeconds: number;
  readonly durationSeconds: number;
}

export interface PlaybackSequence {
  readonly sequenceId: string;
  readonly participantId: string;
  readonly participantLabel: string;
  readonly roleLabel?: string;
  readonly label: string;
  readonly order?: number;
  readonly absoluteStartSeconds: number;
  readonly absoluteEndSeconds: number;
  readonly notes: readonly PlaybackNote[];
}

export interface SessionMetricsViewModel {
  readonly schemaVersion: "mif-metrics-view-0.2";
  readonly mifDocumentId: string;
  readonly mifVersion: string;
  readonly prototypeVersion: string;
  readonly generatedAt: string;
  readonly title: string;
  readonly interactionSessionId: string;
  readonly targetParticipantId: string;
  readonly phraseGap?: PhraseGapConfiguration;
  /** Exploratory observation-based projection, not persisted Claims. */
  readonly onsetRegimes?: readonly OnsetRegimeAssessment[];
  readonly overlapEntries?: OverlapEntryProjection;
  readonly referenceWindows?: ReferenceWindowProjection;
  readonly multidimensionalRegimes?: readonly MultiRegimeAssessment[];
  readonly sections: readonly MetricsSection[];
  readonly trajectorySummaries: readonly TrajectorySummaryView[];
  readonly playbackSequences: readonly PlaybackSequence[];
}
