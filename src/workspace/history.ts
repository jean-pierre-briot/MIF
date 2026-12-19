import { randomUUID } from "node:crypto";
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { captureMifDocumentSnapshot, restoreMifDocumentSnapshot, type MifDocumentSnapshot } from "../document/snapshot.js";
import type { MifDocument } from "../document/model.js";

/**
 * Local, append-only archive of scientifically significant Workspace document states.
 * This lives OUTSIDE the MIF document model and requires no new EntityReference type.
 * It is deliberately not a TMS or a general-purpose version-control system.
 */
export type WorkspaceHistoryKind =
  | "analysis-created"
  | "review-baseline"
  | "interpretation-reviewed"
  | "pre-overwrite"
  | "manual-checkpoint";

export interface WorkspaceHistoryEntry {
  readonly schemaVersion: "mif-workspace-history-entry-0.1";
  readonly eventId: string;
  readonly capturedAt: string;
  readonly kind: WorkspaceHistoryKind;
  readonly documentId: string;
  readonly snapshotId: string;
  readonly sourceFileName: string;
  readonly parentSnapshotId?: string;
}

export interface WorkspaceHistoryOptions {
  readonly kind: WorkspaceHistoryKind;
  readonly sourceFileName: string;
  readonly capturedAt: string;
  readonly parentSnapshotId?: string;
  /** When rerunning an import/review, avoid a second event for identical source content. */
  readonly deduplicate?: boolean;
}

const SNAPSHOT_ID = /^sha256:[a-f0-9]{64}$/;
const EVENT_FILE = /^[0-9TZ.-]+_[a-f0-9-]{36}\.json$/;

function sessionFolder(sessionDirectory: string): string {
  const folder = resolve(sessionDirectory);
  if (!existsSync(join(folder, "source-manifest.json"))) {
    throw new Error(`Not a MIF Workspace session (no source-manifest.json): ${folder}`);
  }
  return folder;
}

export function isWorkspaceSessionDirectory(sessionDirectory: string): boolean {
  return existsSync(join(resolve(sessionDirectory), "source-manifest.json"));
}

function validateFileName(value: string): void {
  if (value !== basename(value) || !value.endsWith(".mif.json") || value === ".mif.json") {
    throw new Error("Workspace history sourceFileName must be a local .mif.json filename");
  }
}

function validateSnapshotId(snapshotId: string): void {
  if (!SNAPSHOT_ID.test(snapshotId)) throw new Error("Invalid Workspace snapshot identifier");
}

function archivePath(sessionDirectory: string, snapshotId: string): string {
  validateSnapshotId(snapshotId);
  return join(sessionDirectory, "history", "snapshots", `${snapshotId.slice(7)}.snapshot.json.gz`);
}

/**
 * A new file becomes visible only after it has been completely written.
 * `linkSync` fails if the immutable final name exists; it never replaces it.
 */
function writeImmutableFile(finalPath: string, bytes: Uint8Array): boolean {
  const temporary = `${finalPath}.${randomUUID()}.tmp`;
  writeFileSync(temporary, bytes, { flag: "wx", mode: 0o600 });
  try {
    try {
      linkSync(temporary, finalPath);
      return true;
    } catch (cause) {
      if ((cause as Error & { code?: string }).code !== "EEXIST") throw cause;
      return false;
    }
  } finally {
    unlinkSync(temporary);
  }
}

function isHistoryEntry(value: unknown): value is WorkspaceHistoryEntry {
  if (!value || typeof value !== "object") return false;
  const e = value as Record<string, unknown>;
  return e.schemaVersion === "mif-workspace-history-entry-0.1" &&
    typeof e.eventId === "string" && /^[a-f0-9-]{36}$/.test(e.eventId) &&
    typeof e.capturedAt === "string" && Number.isFinite(Date.parse(e.capturedAt)) &&
    (e.kind === "analysis-created" || e.kind === "review-baseline" || e.kind === "interpretation-reviewed" ||
      e.kind === "pre-overwrite" || e.kind === "manual-checkpoint") &&
    typeof e.documentId === "string" && e.documentId.length > 0 &&
    typeof e.snapshotId === "string" && SNAPSHOT_ID.test(e.snapshotId) &&
    typeof e.sourceFileName === "string" && e.sourceFileName === basename(e.sourceFileName) && e.sourceFileName.endsWith(".mif.json") &&
    (e.parentSnapshotId === undefined || (typeof e.parentSnapshotId === "string" && SNAPSHOT_ID.test(e.parentSnapshotId)));
}

/** Reads only event metadata. Older sessions without a history directory return []. */
export function listWorkspaceHistory(sessionDirectory: string): readonly WorkspaceHistoryEntry[] {
  const folder = sessionFolder(sessionDirectory);
  const eventsDirectory = join(folder, "history", "events");
  if (!existsSync(eventsDirectory)) return Object.freeze([]);
  const entries = readdirSync(eventsDirectory).filter(name => EVENT_FILE.test(name)).sort().map(name => {
    const entry: unknown = JSON.parse(readFileSync(join(eventsDirectory, name), "utf8"));
    if (!isHistoryEntry(entry)) throw new Error(`Invalid Workspace history event: ${name}`);
    return Object.freeze(entry);
  });
  return Object.freeze(entries);
}

/** The archived document is integrity-checked and validated on every read. */
export async function loadWorkspaceHistorySnapshot(sessionDirectory: string, snapshotId: string): Promise<MifDocumentSnapshot> {
  const folder = sessionFolder(sessionDirectory);
  const path = archivePath(folder, snapshotId);
  const snapshot = JSON.parse(new TextDecoder().decode(gunzipSync(readFileSync(path)))) as MifDocumentSnapshot;
  if (snapshot.snapshotId !== snapshotId) throw new Error("Snapshot file does not match its requested identifier");
  await restoreMifDocumentSnapshot(snapshot);
  return snapshot;
}

/**
 * Durable checkpoint, then independent immutable event record. If the process is
 * interrupted between the two, the complete snapshot remains recoverable, but
 * the timeline may omit its event. We do not silently rewrite a previous event.
 */
export async function archiveWorkspaceDocument(
  sessionDirectory: string,
  document: MifDocument,
  options: WorkspaceHistoryOptions
): Promise<WorkspaceHistoryEntry> {
  const folder = sessionFolder(sessionDirectory);
  validateFileName(options.sourceFileName);
  const time = new Date(options.capturedAt);
  if (!Number.isFinite(time.getTime())) throw new Error("Invalid Workspace history timestamp");
  const capturedAt = time.toISOString();
  if (options.parentSnapshotId !== undefined) {
    validateSnapshotId(options.parentSnapshotId);
    const parent = await loadWorkspaceHistorySnapshot(folder, options.parentSnapshotId);
    if (parent.documentRef.id !== document.id) throw new Error("History parent belongs to a different MIF document");
  }
  const snapshot = await captureMifDocumentSnapshot(document, capturedAt);
  if (options.deduplicate) {
    const matched = listWorkspaceHistory(folder).find(entry =>
      entry.sourceFileName === options.sourceFileName && entry.snapshotId === snapshot.snapshotId
    );
    if (matched) return matched;
  }
  const snapshots = join(folder, "history", "snapshots");
  const events = join(folder, "history", "events");
  mkdirSync(snapshots, { recursive: true });
  mkdirSync(events, { recursive: true });

  const destination = archivePath(folder, snapshot.snapshotId);
  const written = writeImmutableFile(destination, gzipSync(Buffer.from(JSON.stringify(snapshot), "utf8")));
  if (!written) {
    const previous = await loadWorkspaceHistorySnapshot(folder, snapshot.snapshotId);
    if (previous.documentJson !== snapshot.documentJson || previous.documentRef.id !== snapshot.documentRef.id) {
      throw new Error("Existing immutable snapshot differs from requested contents");
    }
  }

  const eventId = randomUUID();
  const entry: WorkspaceHistoryEntry = Object.freeze({
    schemaVersion: "mif-workspace-history-entry-0.1",
    eventId,
    capturedAt,
    kind: options.kind,
    documentId: document.id,
    snapshotId: snapshot.snapshotId,
    sourceFileName: options.sourceFileName,
    ...(options.parentSnapshotId === undefined ? {} : { parentSnapshotId: options.parentSnapshotId })
  });
  const eventName = `${capturedAt.replace(/:/g, "-")}_${eventId}.json`;
  const created = writeImmutableFile(join(events, eventName), Buffer.from(`${JSON.stringify(entry, null, 2)}\n`, "utf8"));
  if (!created) throw new Error("Unexpected Workspace history event-id collision");
  return entry;
}
