import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadMifDocument } from "../document/load-document.js";

function textFile(path: string): string {
  return new TextDecoder().decode(readFileSync(resolve(path)));
}

const [documentPath] = process.argv.slice(2);
if (!documentPath) {
  throw new Error("Usage:\n  npm run validate:mif -- <document.mif.json>");
}

const loaded = loadMifDocument(textFile(documentPath), false);
console.log(`Document:          ${loaded.document.id}`);
console.log(`MIF version:       ${loaded.document.mifVersion}`);
console.log(`Prototype version: ${loaded.document.prototypeVersion}`);
console.log(`Validation:        ${loaded.validation.valid ? "VALID" : "INVALID"}`);
for (const issue of loaded.validation.issues) {
  console.log(`${issue.severity.toUpperCase()} ${issue.code}${issue.entityId ? ` [${issue.entityId}]` : ""}: ${issue.message}`);
}
if (!loaded.validation.valid) process.exitCode = 1;
