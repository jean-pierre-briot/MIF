import type { MifDocument } from "./model.js";
import { parseMifDocument } from "../serialization/json.js";
import { validateMifDocument, type ValidationReport } from "../validation/document-validator.js";

export class InvalidMifDocumentError extends Error {
  readonly validation: ValidationReport;

  constructor(validation: ValidationReport) {
    super(`Invalid MIF document: ${validation.issues.map(issue => `${issue.code}: ${issue.message}`).join("; ")}`);
    this.name = "InvalidMifDocumentError";
    this.validation = validation;
  }
}

export interface LoadedMifDocument {
  readonly document: MifDocument;
  readonly validation: ValidationReport;
}

export function loadMifDocument(json: string, requireValid = true): LoadedMifDocument {
  const document = parseMifDocument(json);
  const validation = validateMifDocument(document);
  if (requireValid && !validation.valid) throw new InvalidMifDocumentError(validation);
  return Object.freeze({ document, validation });
}
