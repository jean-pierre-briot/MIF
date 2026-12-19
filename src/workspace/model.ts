import type { PhraseGapConfiguration } from "../analysis/services/phrase-gap.js";
import type { SourceKind } from "../observation/model.js";

export type WorkspaceImportMode = "two-track" | "alternating";
export type WorkspaceProfileId = "generic" | "continuator" | "guided";

export interface WorkspaceUploadFile {
  readonly name: string;
  readonly relativePath?: string;
  readonly bytes: Uint8Array;
}

export interface WorkspaceTrackMapping {
  readonly trackIndex: number;
  readonly sourceKind: SourceKind;
  readonly label: string;
  /** Explicit identity shared by several MIDI tracks from one musical producer. */
  readonly producerKey?: string;
}

export interface WorkspaceAnalysisRequest {
  readonly mode: WorkspaceImportMode;
  readonly sessionName: string;
  readonly profile: WorkspaceProfileId;
  readonly silenceThresholdSeconds: number;
  /** Optional experimental configuration, separate from segmentation. */
  readonly phraseGap?: PhraseGapConfiguration;
  readonly files: readonly WorkspaceUploadFile[];
  readonly trackMappings?: readonly WorkspaceTrackMapping[];
}

export interface WorkspaceMidiTrackInspection {
  readonly index: number;
  readonly displayNumber: number;
  readonly name: string;
  readonly noteCount: number;
  readonly channels: readonly number[];
  readonly startSeconds: number | null;
  readonly endSeconds: number;
}

export interface WorkspaceMidiInspection {
  readonly fileName: string;
  readonly format: number;
  readonly ticksPerQuarter: number;
  readonly durationSeconds: number;
  readonly tracks: readonly WorkspaceMidiTrackInspection[];
  readonly diagnostics: readonly {
    readonly severity: "warning" | "error";
    readonly code: string;
    readonly message: string;
    readonly trackIndex?: number;
  }[];
}

export interface WorkspaceSourceManifest {
  readonly schemaVersion: "mif-workspace-source-manifest-0.1";
  readonly createdAt: string;
  readonly sessionName: string;
  readonly mode: WorkspaceImportMode;
  readonly profile: WorkspaceProfileId;
  readonly silenceThresholdSeconds: number;
  /** Optional experimental configuration, separate from segmentation. */
  readonly phraseGap?: PhraseGapConfiguration;
  readonly files: readonly {
    readonly name: string;
    readonly relativePath?: string;
    readonly sizeBytes: number;
    readonly storedFileName: string;
  }[];
  readonly trackMappings?: readonly WorkspaceTrackMapping[];
}
