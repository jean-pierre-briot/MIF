import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { segmentedInteractionFixture } from "../examples/synthetic-midi.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import { continuatorParticipantResolver } from "../profiles/reconstruction-profiles.js";
import { serializeMifDocument } from "../serialization/json.js";

const ids = new SequentialIdFactory("interaction-example");
const nowValue = "2026-08-04T00:00:00.000Z";
const imported = new TwoTrackMidiAdapter().import({
  resource: { name: "synthetic-segmented-interaction.mid", bytes: segmentedInteractionFixture() }
}, { idFactory: ids, now: () => nowValue });
const document = createObservationImportDocument({
  idFactory: ids,
  importResult: imported,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt: nowValue,
  label: "Synthetic segmented and reconstructed MIDI interaction"
});
const segmented = new SilenceSegmenter({ silenceThresholdSeconds: 1.0 }).segmentDocument(
  document,
  { idFactory: ids, now: () => nowValue }
);
const reconstructed = new SegmentInteractionReconstructor({
  reconstructionStatus: "preferred",
  participantResolver: continuatorParticipantResolver
}).reconstructDocument(
  segmented.document,
  { idFactory: ids, now: () => nowValue }
);
console.log(serializeMifDocument(reconstructed.document));
