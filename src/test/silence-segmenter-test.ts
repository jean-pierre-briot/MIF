import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { segmentedInteractionFixture, singleTrackFixture } from "../examples/synthetic-midi.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const nowValue = "2026-08-04T00:00:00.000Z";
const ids = new SequentialIdFactory("segmenter-test");
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "segmented-interaction.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const observationDocument = createObservationImportDocument({
  idFactory: ids,
  importResult: imported,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt: nowValue
});
const segmented = new SilenceSegmenter({ silenceThresholdSeconds: 1.0 }).segmentDocument(
  observationDocument,
  { idFactory: ids, now: () => nowValue }
);

assertEqual(segmented.createdSegments.length, 4, "two source streams should yield four contribution segments");
assertEqual(segmented.document.observation.segments.length, 4, "document segment count");
assertEqual(segmented.document.observation.sessions[0]?.segmentRefs.length, 4, "session segment references");
assertEqual(segmented.document.provenance.executions.length, 2, "import and segmentation executions");
assertEqual(segmented.document.provenance.executions[1]?.executionKind, "segmentation", "segmentation execution kind");
assert(Math.abs((segmented.createdSegments[0]?.temporalExtent.startSeconds ?? -1) - 0) < 1e-9, "first segment start");
assert(Math.abs((segmented.createdSegments[1]?.temporalExtent.startSeconds ?? -1) - 0.75) < 1e-9, "second segment start");
assert(Math.abs((segmented.createdSegments[2]?.temporalExtent.startSeconds ?? -1) - 2.0) < 1e-9, "third segment start");
assert(Math.abs((segmented.createdSegments[3]?.temporalExtent.startSeconds ?? -1) - 2.5) < 1e-9, "fourth segment start");
assert(validateMifDocument(segmented.document).valid, "segmented document should validate");

const alternatingIds = new SequentialIdFactory("segmenter-reuse-test");
const alternatingImport = new AlternatingMidiFilesAdapter().import({
  resources: [
    { name: "0001-input.mid", bytes: singleTrackFixture("Player", [60, 64]) },
    { name: "0002-generated.mid", bytes: singleTrackFixture("Continuator", [67, 71]) }
  ]
}, { idFactory: alternatingIds, now: () => nowValue });
const alternatingDocument = createObservationImportDocument({
  idFactory: alternatingIds,
  importResult: alternatingImport,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt: nowValue
});
const reused = new SilenceSegmenter().segmentDocument(
  alternatingDocument,
  { idFactory: alternatingIds, now: () => nowValue }
);
assertEqual(reused.createdSegments.length, 0, "accepted file-boundary segments should not be duplicated");
assertEqual(reused.reusedSegments.length, 2, "accepted segments should be reused");
assertEqual(reused.document.observation.segments.length, 2, "alternating segment count remains stable");
console.log("silence-segmenter-test: PASS");
