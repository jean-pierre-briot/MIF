import { SequentialIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { twoTrackFixture } from "../examples/synthetic-midi.js";
import { validateMifDocument } from "../validation/document-validator.js";

const ids = new SequentialIdFactory("midi-demo");
const nowValue = "2026-08-03T00:00:00.000Z";
const result = new TwoTrackMidiAdapter().import({
  resource: { name: "synthetic-logic-two-track.mid", bytes: twoTrackFixture() }
}, { idFactory: ids, now: () => nowValue });
const document = createObservationImportDocument({
  idFactory: ids,
  importResult: result,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt: nowValue,
  label: "Synthetic two-track MIDI import example"
});
const validation = validateMifDocument(document);

console.log("Music Interaction Framework — MIDI Source Adapters 0.4.0-alpha.7");
console.log("--------------------------------------------------------------");
console.log(`MIDI traces:          ${document.observation.traces.length}`);
console.log(`Sources:              ${document.observation.sources.length}`);
console.log(`Observed note events: ${document.observation.events.length}`);
console.log(`Source sequences:     ${document.observation.sourceSequences.length}`);
console.log(`Segments inferred:    ${document.observation.segments.length}`);
console.log(`Import derivations:   ${document.provenance.derivations.length}`);
console.log(`Diagnostics:          ${result.diagnostics.length}`);
console.log(`Validation:           ${validation.valid ? "VALID" : "INVALID"}`);
for (const source of document.observation.sources) {
  const sequence = document.observation.sourceSequences.find(candidate => candidate.sourceRef.id === source.id);
  console.log(`- ${source.label}: ${sequence?.eventRefs.length ?? 0} note(s), ${sequence?.temporalExtent.endSeconds ?? 0}s`);
}
if (!validation.valid) {
  throw new Error(`MIDI demo validation failed: ${validation.issues.map(issue => issue.code).join(", ")}`);
}
