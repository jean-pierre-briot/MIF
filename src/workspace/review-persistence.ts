import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import type { MifDocument } from "../document/model.js";
import { loadMifDocument } from "../document/load-document.js";
import { serializeMifDocument } from "../serialization/json.js";
import { archiveWorkspaceDocument, isWorkspaceSessionDirectory, type WorkspaceHistoryEntry } from "./history.js";

export interface WorkspaceReviewSaveResult {
  readonly outputPath: string;
  /** Absent for CLI operations outside a recognised Workspace session. */
  readonly archived?: Readonly<{
    readonly baseline: WorkspaceHistoryEntry;
    readonly previousOutput?: WorkspaceHistoryEntry;
    readonly reviewed: WorkspaceHistoryEntry;
  }>;
}

function atomicWriteOutput(path: string, content: string): void {
  const temp = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temp, content, { flag: "wx", mode: 0o600 });
  try {
    renameSync(temp, path);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
}

/**
 * Retains the input document before an interpretive revision, any overwritten
 * reviewed document before replacement, and the newly committed review afterward.
 * The pre-existing CLI behaviour outside Workspace sessions is preserved.
 */
export async function saveReviewedMifDocument(
  inputPath: string,
  original: MifDocument,
  reviewed: MifDocument,
  outputPath: string,
  recordedAt: string
): Promise<WorkspaceReviewSaveResult> {
  const input = resolve(inputPath);
  const output = resolve(outputPath);
  if (original.id !== reviewed.id) throw new Error("Review must preserve the MIF document identity");
  loadMifDocument(serializeMifDocument(reviewed));
  const sessionDirectory = dirname(input);
  const archive = isWorkspaceSessionDirectory(sessionDirectory) && dirname(output) === sessionDirectory &&
    basename(input).endsWith(".mif.json") && basename(output).endsWith(".mif.json");

  let baseline: WorkspaceHistoryEntry | undefined;
  let previousOutput: WorkspaceHistoryEntry | undefined;
  if (archive) {
    baseline = await archiveWorkspaceDocument(sessionDirectory, original, {
      kind: "review-baseline", sourceFileName: basename(input), capturedAt: recordedAt, deduplicate: true
    });
    if (existsSync(output) && output !== input) {
      const previousDocument = loadMifDocument(new TextDecoder().decode(readFileSync(output))).document;
      if (previousDocument.id !== original.id) throw new Error("Existing reviewed output belongs to another document");
      previousOutput = await archiveWorkspaceDocument(sessionDirectory, previousDocument, {
        kind: "pre-overwrite", sourceFileName: basename(output), capturedAt: recordedAt,
        parentSnapshotId: baseline.snapshotId
      });
    }
  }

  atomicWriteOutput(output, serializeMifDocument(reviewed));
  if (!archive || !baseline) return Object.freeze({ outputPath: output });
  const reviewedEntry = await archiveWorkspaceDocument(sessionDirectory, reviewed, {
    kind: "interpretation-reviewed", sourceFileName: basename(output), capturedAt: recordedAt,
    parentSnapshotId: previousOutput?.snapshotId ?? baseline.snapshotId
  });
  return Object.freeze({
    outputPath: output,
    archived: Object.freeze({ baseline, ...(previousOutput ? { previousOutput } : {}), reviewed: reviewedEntry })
  });
}
