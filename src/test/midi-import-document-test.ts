import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { twoTrackFixture } from "../examples/synthetic-midi.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, assertEqual } from "./assert.js";

const ids = new SequentialIdFactory("midi-document-test");
const createdAt = "2026-08-03T00:00:00.000Z";
const importResult = new TwoTrackMidiAdapter().import({ resource: { name: "two-track.mid", bytes: twoTrackFixture() } }, { idFactory: ids, now: () => createdAt });
const document = createObservationImportDocument({ idFactory: ids, importResult, prototypeVersion: "0.4.0-alpha.7", createdAt });
const report = validateMifDocument(document);
assert(report.valid, `MIDI import document should validate: ${report.issues.map(issue => issue.code).join(", ")}`);
assertEqual(document.interaction.sequences.length, 0, "MIDI loading shall not silently reconstruct interaction sequences");
assertEqual(document.observation.segments.length, 0, "two-track loading shall not silently segment turns");
console.log("midi-import-document-test: PASS");
