import { readFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { RandomIdFactory } from "../core/id.js";
import { mergeInterpretationDraft, parseInterpretationDraft } from "../interpretation/draft.js";
import { parseMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { saveReviewedMifDocument } from "../workspace/review-persistence.js";

function textFile(path: string): string {
  return new TextDecoder().decode(readFileSync(resolve(path)));
}

function defaultOutputPath(documentPath: string): string {
  const absolute = resolve(documentPath);
  const extension = extname(absolute);
  const base = basename(absolute, extension).replace(/\.analysis\.mif$/i, "");
  return join(dirname(absolute), `${base}.reviewed.mif.json`);
}

const [documentPath, draftPath, requestedOutput] = process.argv.slice(2);
if (!documentPath || !draftPath) {
  throw new Error([
    "Usage:",
    "  npm run merge:interpretation -- <session.analysis.mif.json> <session.interpretation-draft.json> [output.reviewed.mif.json]"
  ].join("\n"));
}

const document = parseMifDocument(textFile(documentPath));
const draft = parseInterpretationDraft(textFile(draftPath));
const output = mergeInterpretationDraft(document, draft, {
  idFactory: new RandomIdFactory(),
  now: () => new Date().toISOString()
});
const validation = validateMifDocument(output.document);
if (!validation.valid) {
  throw new Error(`Reviewed MIF document is invalid: ${validation.issues.map(issue => `${issue.code}: ${issue.message}`).join("; ")}`);
}
const outputPath = resolve(requestedOutput ?? defaultOutputPath(documentPath));
const saved = await saveReviewedMifDocument(documentPath, document, output.document, outputPath, new Date().toISOString());
console.log(`Wrote ${saved.outputPath}`);
if (saved.archived) {
  console.log(`Workspace history: ${saved.archived.reviewed.snapshotId}`);
} else {
  console.log("Workspace history: not recorded (file is outside a recognised Workspace session)");
}
console.log(`Claims added:                 ${output.claims.length}`);
console.log(`Evidence relations added:     ${output.evidenceRelations.length}`);
console.log(`Confidence assessments added: ${output.confidenceAssessments.length}`);
console.log("Validation:                   VALID");
