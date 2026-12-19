import { writeFileSync } from "node:fs";
import { SequentialIdFactory } from "../core/id.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";

const ids = new SequentialIdFactory("demo-files");
const nowValue = "2026-08-04T16:30:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "synthetic-segmented-interaction.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const output = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => nowValue,
  participantResolver: continuatorParticipantResolver,
  silenceThresholdSeconds: 1.0
});
const validation = validateMifDocument(output.document);
if (!validation.valid) {
  throw new Error(`Generated demonstration document is invalid: ${validation.issues.map(issue => `${issue.code}: ${issue.message}`).join("; ")}`);
}
if (output.viewModel.mifDocumentId !== output.document.id) {
  throw new Error("Generated demonstration ViewModel does not reference its MIF document");
}
writeFileSync("examples/analysis-session.mif.json", `${serializeMifDocument(output.document)}\n`);
writeFileSync("examples/metrics-view.json", `${JSON.stringify(output.viewModel, null, 2)}\n`);
console.log("Wrote examples/analysis-session.mif.json");
console.log("Wrote examples/metrics-view.json");
console.log(`Shared MIF document identifier: ${output.document.id}`);
console.log("Validation: VALID");
