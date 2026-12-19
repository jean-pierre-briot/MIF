export interface MidiDiagnostic {
  readonly severity: "warning" | "error";
  readonly code: string;
  readonly message: string;
  readonly trackIndex?: number;
  readonly tick?: number;
}

export interface MidiTempoEvent {
  readonly tick: number;
  readonly microsecondsPerQuarter: number;
  readonly trackIndex: number;
  readonly eventOrder: number;
}

export interface ParsedMidiNote {
  readonly trackIndex: number;
  readonly channel: number;
  readonly pitch: number;
  readonly velocity: number;
  readonly startTicks: number;
  readonly endTicks: number;
  readonly startSeconds: number;
  readonly endSeconds: number;
}

export interface ParsedMidiTrack {
  readonly index: number;
  readonly name?: string;
  readonly notes: readonly ParsedMidiNote[];
  readonly endTick: number;
  readonly endSeconds: number;
}

export interface ParsedMidiFile {
  readonly format: number;
  readonly ticksPerQuarter: number;
  readonly tracks: readonly ParsedMidiTrack[];
  readonly tempos: readonly MidiTempoEvent[];
  readonly durationSeconds: number;
  readonly diagnostics: readonly MidiDiagnostic[];
}

export class MidiParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MidiParseError";
  }
}
