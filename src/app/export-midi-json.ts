import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { twoTrackFixture } from "../examples/synthetic-midi.js";
import { serializeMifDocument } from "../serialization/json.js";

const ids = new SequentialIdFactory("midi-example");
const createdAt = "2026-08-03T00:00:00.000Z";
const importResult = new TwoTrackMidiAdapter().import({
  resource: { name: "synthetic-logic-two-track.mid", bytes: twoTrackFixture() }
}, { idFactory: ids, now: () => createdAt });
const document = createObservationImportDocument({
  idFactory: ids,
  importResult,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt,
  label: "MIF 0.4a synthetic MIDI observation import"
});
console.log(serializeMifDocument(document));
