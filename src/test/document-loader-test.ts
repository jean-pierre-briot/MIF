import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { InvalidMifDocumentError, loadMifDocument } from "../document/load-document.js";
import { serializeMifDocument } from "../serialization/json.js";
import { assert, assertEqual } from "./assert.js";

const source = buildReferenceSessionDocument();
const loaded = loadMifDocument(serializeMifDocument(source));
assert(loaded.validation.valid, "valid persisted document accepted");
assertEqual(loaded.document.id, source.id, "document identifier preserved");

const invalid = JSON.parse(serializeMifDocument(source)) as { observation: { events: { pitch: number }[] } };
invalid.observation.events[0]!.pitch = 200;
const permissive = loadMifDocument(JSON.stringify(invalid), false);
assert(!permissive.validation.valid, "invalid persisted document can be inspected without acceptance");
let rejected = false;
try {
  loadMifDocument(JSON.stringify(invalid));
} catch (error) {
  rejected = error instanceof InvalidMifDocumentError;
}
assert(rejected, "invalid persisted document rejected by default");
let malformedRejected = false;
try {
  loadMifDocument(JSON.stringify({ id: "broken", entityType: "mif:Document", mifVersion: "0.4a", prototypeVersion: "x", createdAt: "now", extensions: [] }));
} catch (error) {
  malformedRejected = error instanceof Error && error.message.includes("observation");
}
assert(malformedRejected, "structurally incomplete document rejected before semantic validation");
console.log("document-loader-test: PASS");
