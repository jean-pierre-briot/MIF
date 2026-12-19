import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { parseMifDocument, serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, equal } from "./assert.js";

const original = buildReferenceSessionDocument();
const parsed = parseMifDocument(serializeMifDocument(original));
const report = validateMifDocument(parsed);
assert(report.valid, "round-tripped document must validate");
equal(parsed.id, original.id, "document identity must survive JSON round trip");
equal(parsed.provenance.derivations.length, original.provenance.derivations.length, "derivation count must survive round trip");

const trajectory = parsed.investigation.indicatorTrajectories[0];
assert(trajectory, "trajectory must exist");
const derivation = parsed.provenance.derivations.find(item => item.derivedRef.id === trajectory.id);
assert(derivation, "trajectory must have a derivation");
assert(derivation.inputRefs.length >= 2, "trajectory derivation must preserve its source results");

console.log("serialization-validation-test: PASS");
