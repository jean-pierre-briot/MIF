import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { validateMifDocument } from "../validation/document-validator.js";

const ids = new SequentialIdFactory("interaction-demo");
const nowValue = "2026-08-04T00:00:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "synthetic-segmented-interaction.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const observationDocument = createObservationImportDocument({
  idFactory: ids,
  importResult: imported,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt: nowValue,
  label: "Synthetic segmented and reconstructed MIDI interaction"
});
const segmented = new SilenceSegmenter({ silenceThresholdSeconds: 1.0 }).segmentDocument(
  observationDocument,
  { idFactory: ids, now: () => nowValue }
);
const reconstructed = new SegmentInteractionReconstructor({
  reconstructionStatus: "preferred",
  participantResolver: continuatorParticipantResolver
}).reconstructDocument(
  segmented.document,
  { idFactory: ids, now: () => nowValue }
);
const document = reconstructed.document;
const validation = validateMifDocument(document);

console.log("Music Interaction Framework — Segmentation and Reconstruction 0.4.0-alpha.7");
console.log("----------------------------------------------------------------------------");
console.log(`Observed note events:    ${document.observation.events.length}`);
console.log(`Accepted segments:       ${document.observation.segments.filter(segment => segment.status === "accepted").length}`);
console.log(`Participants:            ${document.interaction.participants.length}`);
console.log(`Interaction sequences:   ${document.interaction.sequences.length}`);
console.log(`Participant attributions:${document.interaction.participantAttributions.length}`);
console.log(`Temporal relations:      ${document.interaction.temporalRelations.length}`);
console.log(`Qualifications:          ${document.interaction.qualifications.length}`);
console.log(`Provenance executions:   ${document.provenance.executions.length}`);
console.log(`Validation:              ${validation.valid ? "VALID" : "INVALID"}`);
console.log("");
console.log("Reconstructed contributions");
for (const sequence of document.interaction.sequences) {
  const attribution = document.interaction.participantAttributions.find(item => item.targetRef.id === sequence.id);
  const labels = attribution?.participantRefs
    .map(item => document.interaction.participants.find(participant => participant.id === item.id)?.label ?? item.id)
    .join(", ") ?? "unknown";
  console.log(`- ${sequence.order}: ${sequence.temporalExtent.startSeconds.toFixed(2)}-${sequence.temporalExtent.endSeconds.toFixed(2)} s — ${labels}`);
}
console.log("");
console.log("Consecutive temporal relations");
for (const relation of document.interaction.temporalRelations) {
  console.log(`- ${relation.sourceRef.id} --${relation.relationType}--> ${relation.targetRef.id}`);
}
if (!validation.valid) {
  throw new Error(`Interaction demo validation failed: ${validation.issues.map(issue => issue.code).join(", ")}`);
}
