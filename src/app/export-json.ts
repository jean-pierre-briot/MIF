import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";

const document = buildReferenceSessionDocument();
const report = validateMifDocument(document);
if (!report.valid) throw new Error("Cannot export invalid reference document");
console.log(serializeMifDocument(document));
