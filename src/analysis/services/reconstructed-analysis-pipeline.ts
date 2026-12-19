import type { IdFactory } from "../../core/id.js";
import { createObservationImportDocument } from "../../document/import-document.js";
import type { MifDocument } from "../../document/model.js";
import type { ParticipantResolver } from "../../interaction/reconstruction/segment-reconstructor.js";
import { SegmentInteractionReconstructor } from "../../interaction/reconstruction/segment-reconstructor.js";
import type { ObservationImportResult } from "../../observation/adapters/model.js";
import { SilenceSegmenter } from "../../observation/segmentation/silence-segmenter.js";
import type { SessionMetricsViewModel } from "../../presentation/model.js";
import { buildSessionMetricsViewModel } from "../../presentation/session-metrics-view.js";
import type { PhraseGapConfiguration } from "./phrase-gap.js";
import { analyzeInteractionSession, type SessionAnalysisOutput } from "./session-analysis.js";

export interface ReconstructedAnalysisPipelineOptions {
  readonly importResult: ObservationImportResult;
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly participantResolver: ParticipantResolver;
  readonly silenceThresholdSeconds?: number;
  readonly phraseGap?: PhraseGapConfiguration;
  readonly documentLabel?: string;
}

export interface ReconstructedAnalysisPipelineOutput {
  readonly document: MifDocument;
  readonly analysis: SessionAnalysisOutput;
  readonly viewModel: SessionMetricsViewModel;
  readonly segmentsCreated: number;
  readonly segmentsReused: number;
}

export function runReconstructedAnalysisPipeline(
  options: ReconstructedAnalysisPipelineOptions
): ReconstructedAnalysisPipelineOutput {
  const createdAt = options.now();
  const observationDocument = createObservationImportDocument({
    idFactory: options.idFactory,
    importResult: options.importResult,
    prototypeVersion: "0.4.0-alpha.7-investigation.2",
    createdAt,
    label: options.documentLabel ?? "Imported, reconstructed, and analysed musical interaction"
  });
  const segmented = new SilenceSegmenter({
    silenceThresholdSeconds: options.silenceThresholdSeconds ?? 1.0
  }).segmentDocument(observationDocument, {
    idFactory: options.idFactory,
    now: options.now
  });
  const reconstructed = new SegmentInteractionReconstructor({
    reconstructionStatus: "preferred",
    participantResolver: options.participantResolver
  }).reconstructDocument(segmented.document, {
    idFactory: options.idFactory,
    now: options.now
  });
  const analysis = analyzeInteractionSession(reconstructed.document, { ...(options.phraseGap ? { phraseGap: options.phraseGap } : {}) }, {
    idFactory: options.idFactory,
    now: options.now
  });
  const viewModel = buildSessionMetricsViewModel(analysis.document, analysis, options.now());
  return Object.freeze({
    document: analysis.document,
    analysis,
    viewModel,
    segmentsCreated: segmented.createdSegments.length,
    segmentsReused: segmented.reusedSegments.length
  });
}
