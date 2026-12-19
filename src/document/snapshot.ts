import type { EntityReference, MifEntity } from "../core/model.js";
import { allEntities } from "./entities.js";
import type { MifDocument } from "./model.js";
import { parseMifDocument, serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";

/** An external, content-addressed document version. Not an entity inside MifDocument. */
export interface MifDocumentSnapshot {
  readonly format: "mif-document-snapshot-0.1";
  readonly snapshotId: string;
  readonly capturedAt: string;
  readonly documentRef: EntityReference<"mif:Document">;
  /** The complete compact JSON as it was captured. Do not silently regenerate it. */
  readonly documentJson: string;
}

/** Identifies an entity *in a specific retained document version*. */
export interface SnapshotEntityReference<TType extends string = string> extends EntityReference<TType> {
  readonly snapshotId: string;
}

function failIfInvalid(document: MifDocument): void {
  const report = validateMifDocument(document);
  if (!report.valid) {
    throw new Error(`Cannot archive an invalid MIF document: ${report.issues.filter(issue => issue.severity === "error").map(issue => issue.code).join(", ")}`);
  }
}

async function sha256(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("SHA-256 requires a Web Crypto compatible runtime");
  }
  const bytes = new TextEncoder().encode(value);
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Captures exact serialized evidence independently from the caller's mutable
 * in-memory document. A stable content digest identifies this version.
 * The caller is responsible for durably retaining the returned snapshot.
 */
export async function captureMifDocumentSnapshot(document: MifDocument, capturedAt: string): Promise<MifDocumentSnapshot> {
  if (!Number.isFinite(Date.parse(capturedAt))) throw new Error("capturedAt must be a valid timestamp");
  failIfInvalid(document);
  const documentJson = serializeMifDocument(document, false);
  const digest = await sha256(documentJson);
  return Object.freeze({
    format: "mif-document-snapshot-0.1" as const,
    snapshotId: `sha256:${digest}`,
    capturedAt,
    documentRef: Object.freeze({ id: document.id, entityType: "mif:Document" as const }),
    documentJson
  });
}

/** Verify the captured bytes before reconstructing any historical evidence. */
export async function restoreMifDocumentSnapshot(snapshot: MifDocumentSnapshot): Promise<MifDocument> {
  if (snapshot.format !== "mif-document-snapshot-0.1") {
    throw new Error("Unsupported MIF document-snapshot format");
  }
  const digest = await sha256(snapshot.documentJson);
  if (snapshot.snapshotId !== `sha256:${digest}`) {
    throw new Error("Snapshot contents do not match their SHA-256 content identifier");
  }
  const document = parseMifDocument(snapshot.documentJson);
  if (snapshot.documentRef.entityType !== "mif:Document" || document.id !== snapshot.documentRef.id) {
    throw new Error("Snapshot document reference does not match its contents");
  }
  failIfInvalid(document);
  return document;
}

/** This lightweight external reference requires no migration of EntityReference. */
export function referenceAtSnapshot<TType extends string>(snapshot: MifDocumentSnapshot, ref: EntityReference<TType>): SnapshotEntityReference<TType> {
  return Object.freeze({ ...ref, snapshotId: snapshot.snapshotId });
}

/** Resolves the entity against the selected historical version, never today's document. */
export async function resolveSnapshotEntity(snapshot: MifDocumentSnapshot, ref: SnapshotEntityReference): Promise<MifEntity> {
  if (snapshot.snapshotId !== ref.snapshotId) {
    throw new Error("SnapshotEntityReference points to a different document version");
  }
  const historicalDocument = await restoreMifDocumentSnapshot(snapshot);
  const entity = allEntities(historicalDocument).find(item => item.id === ref.id && item.entityType === ref.entityType);
  if (!entity) throw new Error(`Entity ${ref.entityType}/${ref.id} is absent from snapshot ${ref.snapshotId}`);
  return entity;
}
