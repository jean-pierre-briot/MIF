import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { mergeInterpretationDraft, type InterpretationDraft } from "../interpretation/draft.js";
import { validateMifDocument } from "../validation/document-validator.js";

const ids = new SequentialIdFactory("review-demo");
const nowValue = "2026-08-04T16:30:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "synthetic-segmented-interaction.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const pipeline = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => nowValue,
  participantResolver: continuatorParticipantResolver,
  silenceThresholdSeconds: 1.0
});
const source = pipeline.viewModel.sections[0]?.charts[1]?.sources[1];
if (!source?.resultId || !source.sequenceId) throw new Error("Synthetic review evidence was not produced");
const draft: InterpretationDraft = Object.freeze({
  schemaVersion: "mif-interpretation-draft-0.1",
  mifDocumentId: pipeline.document.id,
  interactionSessionId: pipeline.analysis.interactionSessionId,
  sourceViewGeneratedAt: pipeline.viewModel.generatedAt,
  exportedAt: nowValue,
  annotations: Object.freeze([Object.freeze({
    id: "review-demo-annotation-1",
    createdAt: nowValue,
    authorLabel: "P01",
    perspective: "participant",
    claimContent: "I deliberately answered with a narrower pitch range in this passage.",
    claimStatus: "proposed",
    evidenceRelationType: "contextualises",
    evidenceIds: Object.freeze([source.resultId, source.sequenceId]),
    confidence: 0.8,
    comment: "First-person explanation recorded during linked listening."
  })])
});
const reviewed = mergeInterpretationDraft(pipeline.document, draft, {
  idFactory: ids,
  now: () => nowValue
});
const validation = validateMifDocument(reviewed.document);

console.log("Music Interaction Framework — Participatory Review 0.4.0-alpha.7");
console.log("-------------------------------------------------------------------");
console.log(`Replayable sequences:         ${pipeline.viewModel.playbackSequences.length}`);
console.log(`Trajectory summaries:         ${pipeline.viewModel.trajectorySummaries.length}`);
console.log(`Claims added:                 ${reviewed.claims.length}`);
console.log(`Evidence relations added:     ${reviewed.evidenceRelations.length}`);
console.log(`Confidence assessments added: ${reviewed.confidenceAssessments.length}`);
console.log(`Validation:                   ${validation.valid ? "VALID" : "INVALID"}`);
console.log("");
console.log(`Claim: ${reviewed.claims[0]?.content ?? "none"}`);
