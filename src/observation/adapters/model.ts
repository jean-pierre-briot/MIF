import type { IdFactory } from "../../core/id.js";
import type { ObservationModel, SourceKind } from "../model.js";
import type { ProvenanceModel } from "../../provenance/model.js";

export interface MidiBinaryResource {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly location?: string;
  readonly checksum?: string;
}

export interface AdapterDiagnostic {
  readonly severity: "info" | "warning" | "error";
  readonly code: string;
  readonly message: string;
  readonly resourceName?: string;
  readonly trackIndex?: number;
}

export interface SourceAdapterContext {
  readonly idFactory: IdFactory;
  readonly now: () => string;
  readonly responsibleAgentLabel?: string;
}

export interface ObservationImportResult {
  readonly observation: ObservationModel;
  readonly provenance: ProvenanceModel;
  readonly diagnostics: readonly AdapterDiagnostic[];
}

export interface SourceAdapter<TInput> {
  readonly adapterId: string;
  readonly version: string;
  import(input: TInput, context: SourceAdapterContext): ObservationImportResult;
}

export interface TrackSourceMapping {
  readonly trackIndex: number;
  readonly sourceKind: SourceKind;
  readonly label: string;
  readonly sourceKey?: string;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}
