import { SequentialIdFactory } from "../core/id.js";
import { projectPersistedSessionAnalysis } from "../analysis/services/persisted-session-analysis.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { loadMifDocument } from "../document/load-document.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { buildSessionMetricsViewModel } from "../presentation/session-metrics-view.js";
import { serializeMifDocument } from "../serialization/json.js";
import { assertEqual } from "./assert.js";

const ids = new SequentialIdFactory("persisted-projection-test");
const nowValue = "2026-08-04T17:30:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "session.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const original = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => nowValue,
  participantResolver: continuatorParticipantResolver
});

const loaded = loadMifDocument(serializeMifDocument(original.document));
const persisted = projectPersistedSessionAnalysis(loaded.document);
const regeneratedView = buildSessionMetricsViewModel(loaded.document, persisted.analysis, nowValue);

assertEqual(persisted.analysis.interactionSessionId, original.analysis.interactionSessionId, "interaction session restored");
assertEqual(persisted.analysis.targetParticipantId, original.analysis.targetParticipantId, "target participant restored from provenance");
assertEqual(persisted.analysis.sequenceRecords.length, original.analysis.sequenceRecords.length, "sequence records restored");
assertEqual(persisted.analysis.pairRecords.length, original.analysis.pairRecords.length, "directional pairs restored");
assertEqual(persisted.analysis.createdTrajectories.length, original.analysis.createdTrajectories.length, "trajectories restored");
assertEqual(persisted.analysis.trajectorySummaryResults.length, original.analysis.trajectorySummaryResults.length, "trajectory summaries restored");
assertEqual(JSON.stringify(regeneratedView), JSON.stringify(original.viewModel), "persisted projection reproduces metrics view exactly");
console.log("persisted-analysis-projection-test: PASS");
