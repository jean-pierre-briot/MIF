import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { assert, equal } from "./assert.js";

const document = buildReferenceSessionDocument();
const report = validateMifDocument(document);
assert(report.valid, `reference document must validate: ${report.issues.map(issue => issue.code).join(", ")}`);

equal(document.observation.sessions.length, 1, "one ObservationSession expected");
equal(document.interaction.sessions.length, 1, "one InteractionSession expected");
assert(document.observation.sessions[0]?.id !== document.interaction.sessions[0]?.id, "ObservationSession and InteractionSession identities must differ");
assert(document.observation.sources.every(source => source.entityType === "mif:Source"), "Sources must remain observation objects");
assert(document.interaction.participants.every(participant => participant.entityType === "mif:Participant"), "Participants must remain interaction objects");
assert(document.interaction.sequences.every(sequence => sequence.sourceSegmentRefs.length === 1), "each prototype sequence must preserve its source Segment");

console.log("model-kernel-test: PASS");
