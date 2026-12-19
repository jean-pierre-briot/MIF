import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const nowValue = "2026-08-04T00:00:00.000Z";
const ids = new SequentialIdFactory("reconstruction-test");
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "segmented-interaction.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const baseDocument = createObservationImportDocument({
  idFactory: ids,
  importResult: imported,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt: nowValue
});
const segmented = new SilenceSegmenter({ silenceThresholdSeconds: 1.0 }).segmentDocument(
  baseDocument,
  { idFactory: ids, now: () => nowValue }
);
const reconstructed = new SegmentInteractionReconstructor().reconstructDocument(
  segmented.document,
  { idFactory: ids, now: () => nowValue }
);
const document = reconstructed.document;

assertEqual(document.interaction.reconstructions.length, 1, "reconstruction count");
assertEqual(document.interaction.sessions.length, 1, "interaction session count");
assertEqual(document.interaction.participants.length, 2, "Source kinds should map to two distinct Participants");
assertEqual(document.interaction.sequences.length, 4, "one InteractionSequence per accepted Segment");
assertEqual(document.interaction.participantAttributions.length, 4, "one attribution per sequence");
assertEqual(document.interaction.roleAssignments.length, 2, "one role assignment per participant");
assertEqual(document.interaction.qualifications.length, 4, "one contribution qualification per sequence");
assertEqual(document.interaction.temporalRelations.length, 3, "consecutive sequence temporal relations");
assertEqual(document.interaction.temporalRelations[0]?.relationType, "before", "first temporal relation");
assertEqual(document.interaction.temporalRelations[1]?.relationType, "before", "second temporal relation");
assertEqual(document.interaction.temporalRelations[2]?.relationType, "overlaps", "overlap must remain explicit");
assertEqual(document.provenance.executions.length, 3, "import, segmentation, and reconstruction executions");
assertEqual(document.provenance.executions[2]?.executionKind, "reconstruction", "reconstruction execution kind");
assert(document.observation.sources.every(source =>
  document.interaction.participants.every(participant => participant.id !== source.id)
), "Source and Participant identities must remain distinct");
assert(document.interaction.sequences.every(sequence => sequence.sourceSegmentRefs.length === 1), "sequence provenance boundary");
assert(validateMifDocument(document).valid, "reconstructed document should validate");
console.log("interaction-reconstruction-test: PASS");
