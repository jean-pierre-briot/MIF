import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { singleTrackFixture } from "../examples/synthetic-midi.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const nowValue = "2026-08-04T00:00:00.000Z";
const ids = new SequentialIdFactory("pipeline-test");
const imported = new AlternatingMidiFilesAdapter({ interSequenceGapSeconds: 0.2 }).import({
  resources: [
    { name: "0001-input.mid", bytes: singleTrackFixture("Patient", [60, 62]) },
    { name: "0002-generated.mid", bytes: singleTrackFixture("Continuator", [67, 69]) },
    { name: "0003-input.mid", bytes: singleTrackFixture("Patient", [64, 65]) }
  ]
}, { idFactory: ids, now: () => nowValue });
const baseDocument = createObservationImportDocument({
  idFactory: ids,
  importResult: imported,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt: nowValue
});
const segmented = new SilenceSegmenter().segmentDocument(baseDocument, { idFactory: ids, now: () => nowValue });
const reconstructed = new SegmentInteractionReconstructor({ reconstructionStatus: "preferred" }).reconstructDocument(
  segmented.document,
  { idFactory: ids, now: () => nowValue }
);

assertEqual(segmented.createdSegments.length, 0, "alternating adapter boundaries should be reused");
assertEqual(reconstructed.document.interaction.sequences.length, 3, "three file contributions reconstructed");
assertEqual(reconstructed.reconstruction.status, "preferred", "configured reconstruction status");
assertEqual(reconstructed.document.interaction.participants.length, 2, "two source-derived participants");
assert(reconstructed.document.interaction.participantAttributions.every(attribution => attribution.participantRefs.length === 1), "single-source contributions should have single participant attribution");
assert(validateMifDocument(reconstructed.document).valid, "alternating end-to-end document should validate");
console.log("interaction-pipeline-test: PASS");
