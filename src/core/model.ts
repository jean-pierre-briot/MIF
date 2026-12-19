export type EntityId = string;
export type MifVersion = "0.4a";

export interface MifEntity<TType extends string = string> {
  readonly id: EntityId;
  readonly entityType: TType;
  readonly label?: string;
}

export interface VersionedEntity<TType extends string = string> extends MifEntity<TType> {
  readonly version: string;
}

export interface EntityReference<TType extends string = string> {
  readonly id: EntityId;
  readonly entityType: TType;
}

export interface TemporalExtent {
  readonly startSeconds: number;
  readonly endSeconds: number;
}

export type EpistemicStatus = "observed" | "inferred" | "hypothesized" | "unknown";
export type ResultAvailability =
  | "available"
  | "partiallyAvailable"
  | "undefined"
  | "notApplicable"
  | "insufficientData"
  | "unavailable";

export interface ExtensionUse {
  readonly extensionId: string;
  readonly version: string;
  readonly namespace: string;
}

export function reference<T extends MifEntity>(entity: T): EntityReference<T["entityType"]> {
  return Object.freeze({ id: entity.id, entityType: entity.entityType });
}

export function temporalExtent(startSeconds: number, endSeconds: number): TemporalExtent {
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds)) {
    throw new Error("Temporal extent boundaries must be finite numbers");
  }
  if (endSeconds < startSeconds) {
    throw new Error(`Temporal extent ends before it starts: ${startSeconds}..${endSeconds}`);
  }
  return Object.freeze({ startSeconds, endSeconds });
}
