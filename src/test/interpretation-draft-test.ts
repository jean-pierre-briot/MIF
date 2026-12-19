import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { mergeInterpretationDraft, parseInterpretationDraft } from "../interpretation/draft.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const ids = new SequentialIdFactory("interpretation-draft-test");
const nowValue = "2026-08-04T16:30:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "session.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const pipeline = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => nowValue,
  participantResolver: continuatorParticipantResolver
});
const source = pipeline.viewModel.sections[0]?.charts[0]?.sources[0];
assert(source?.resultId !== undefined && source.sequenceId !== undefined, "review evidence source is available");
const draft = parseInterpretationDraft(JSON.stringify({
  schemaVersion: "mif-interpretation-draft-0.1",
  mifDocumentId: pipeline.document.id,
  interactionSessionId: pipeline.analysis.interactionSessionId,
  sourceViewGeneratedAt: pipeline.viewModel.generatedAt,
  exportedAt: nowValue,
  annotations: [{
    id: "annotation-1",
    createdAt: nowValue,
    authorLabel: "P01",
    perspective: "participant",
    claimContent: "I deliberately used a smaller pitch range in this contribution.",
    claimStatus: "proposed",
    evidenceRelationType: "contextualises",
    evidenceIds: [source.resultId, source.sequenceId],
    confidence: 0.8
  }]
}));
const merged = mergeInterpretationDraft(pipeline.document, draft, {
  idFactory: ids,
  now: () => nowValue
});
assertEqual(merged.claims.length, 1, "one Claim created");
assertEqual(merged.evidenceRelations.length, 2, "one EvidenceRelation per selected evidence object");
assertEqual(merged.confidenceAssessments.length, 1, "confidence assessment created");
assertEqual(merged.responsibleAgents[0]?.agentKind, "human", "review author represented as human ResponsibleAgent");
assertEqual(merged.claims[0]?.status, "proposed", "Claim status preserved");
assert(merged.document.extensions.some(extension => extension.extensionId === "mif-participatory-review"), "participatory review extension declared");
assert(validateMifDocument(merged.document).valid, "reviewed MIF document validates");
console.log("interpretation-draft-test: PASS");
