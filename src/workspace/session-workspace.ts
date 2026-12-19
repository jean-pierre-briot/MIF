import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { RandomIdFactory } from "../core/id.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import type { MidiBinaryResource, ObservationImportResult, TrackSourceMapping } from "../observation/adapters/model.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { parseMidi } from "../observation/midi/parser.js";
import { participantResolverForProfile } from "../profiles/reconstruction-profiles.js";
import { parseMifDocument, serializeMifDocument } from "../serialization/json.js";
import { archiveWorkspaceDocument, type WorkspaceHistoryEntry } from "./history.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { phraseGapConfiguration, WEB_CONTINUATOR_DEFAULT_PHRASE_GAP } from "../analysis/services/phrase-gap.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";
import type {
  WorkspaceAnalysisRequest,
  WorkspaceTrackMapping,
  WorkspaceMidiInspection,
  WorkspaceSourceManifest,
  WorkspaceUploadFile
} from "./model.js";

const freezeArray = <T>(items: readonly T[]): readonly T[] => Object.freeze([...items]);

export interface WorkspaceAnalysisResult {
  readonly sessionDirectoryName: string;
  readonly sessionDirectoryPath: string;
  readonly analysisDocumentPath: string;
  readonly metricsViewPath: string;
  readonly manifestPath: string;
  readonly sourceDirectoryPath: string;
  readonly documentJson: string;
  readonly metricsViewJson: string;
  readonly manifest: WorkspaceSourceManifest;
  readonly viewModel: ReturnType<typeof runReconstructedAnalysisPipeline>["viewModel"];
  readonly diagnostics: ObservationImportResult["diagnostics"];
  readonly summary: {
    readonly sources: number;
    readonly participants: number;
    readonly observedEvents: number;
    readonly interactionSequences: number;
    readonly analysisResults: number;
    readonly indicatorTrajectories: number;
    readonly trajectorySummaries: number;
    readonly replayableSequences: number;
    readonly segmentsCreated: number;
    readonly segmentsReused: number;
  };
}

export function safeWorkspaceName(value: string): string {
  const normalised = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/\.{2,}/g, ".");
  if (!normalised || normalised === "." || normalised === "..") return "mif-session";
  return normalised.slice(0, 120);
}

function safeFileName(value: string, fallback: string): string {
  const extension = extname(value).toLowerCase();
  const stem = safeWorkspaceName(basename(value, extension)) || fallback;
  const safeExtension = extension === ".mid" || extension === ".midi" ? extension : ".mid";
  return `${stem}${safeExtension}`;
}

function uniqueDirectoryName(root: string, requestedName: string): string {
  const base = safeWorkspaceName(requestedName);
  if (!existsSync(join(root, base))) return base;
  for (let index = 2; index < 10_000; index += 1) {
    const candidate = `${base}-${String(index).padStart(3, "0")}`;
    if (!existsSync(join(root, candidate))) return candidate;
  }
  throw new Error(`Could not allocate a unique workspace directory for ${base}`);
}

function ensureMidiFiles(files: readonly WorkspaceUploadFile[]): void {
  if (files.length === 0) throw new Error("At least one MIDI file is required");
  for (const file of files) {
    const extension = extname(file.name).toLowerCase();
    if (extension !== ".mid" && extension !== ".midi") {
      throw new Error(`Unsupported source file ${file.name}; expected .mid or .midi`);
    }
    if (file.bytes.length === 0) throw new Error(`Source file ${file.name} is empty`);
  }
}

function resource(file: WorkspaceUploadFile): MidiBinaryResource {
  return Object.freeze({
    name: file.name,
    bytes: file.bytes,
    location: file.relativePath ? `browser-selection://${file.relativePath}` : `browser-selection://${file.name}`
  });
}

function importRequest(
  request: WorkspaceAnalysisRequest,
  ids: RandomIdFactory,
  createdAt: string
): ObservationImportResult {
  ensureMidiFiles(request.files);
  if (request.mode === "two-track") {
    if (request.files.length !== 1) throw new Error("Logic/two-track import requires exactly one MIDI file");
    const input = request.files[0]!;
    const declaredInstances = new Map<string, WorkspaceTrackMapping>();
    for (const mapping of request.trackMappings ?? []) {
      const key = mapping.producerKey?.trim();
      if (!key?.startsWith("reviewed:instance:")) continue;
      const prior = declaredInstances.get(key);
      if (prior && (prior.sourceKind !== mapping.sourceKind || prior.label !== mapping.label)) {
        throw new Error("Conflicting role or label for the same explicitly declared producer instance");
      }
      declaredInstances.set(key, mapping);
    }
    const mappings: readonly TrackSourceMapping[] | undefined = request.trackMappings?.map(mapping => Object.freeze({
      trackIndex: mapping.trackIndex,
      sourceKind: mapping.sourceKind,
      label: mapping.label,
      ...(mapping.producerKey === undefined ? {} : { metadata: { producerKey: mapping.producerKey } })
    }));
    return new TwoTrackMidiAdapter().import(
      {
        resource: resource(input),
        ...(mappings === undefined ? {} : { trackMappings: freezeArray(mappings) })
      },
      { idFactory: ids, now: () => createdAt, responsibleAgentLabel: "MIF local workspace user" }
    );
  }
  return new AlternatingMidiFilesAdapter().import(
    { resources: freezeArray(request.files.map(resource)) },
    { idFactory: ids, now: () => createdAt, responsibleAgentLabel: "MIF local workspace user" }
  );
}

export function inspectWorkspaceMidi(file: WorkspaceUploadFile): WorkspaceMidiInspection {
  const parsed = parseMidi(file.bytes);
  return Object.freeze({
    fileName: file.name,
    format: parsed.format,
    ticksPerQuarter: parsed.ticksPerQuarter,
    durationSeconds: parsed.durationSeconds,
    tracks: freezeArray(parsed.tracks.map(track => {
      const channels = [...new Set(track.notes.map(note => note.channel + 1))].sort((left, right) => left - right);
      const firstStart = track.notes.length > 0 ? Math.min(...track.notes.map(note => note.startSeconds)) : null;
      return Object.freeze({
        index: track.index,
        displayNumber: track.index + 1,
        name: track.name || `Track ${track.index + 1}`,
        noteCount: track.notes.length,
        channels: freezeArray(channels),
        startSeconds: firstStart,
        endSeconds: track.endSeconds
      });
    })),
    diagnostics: freezeArray(parsed.diagnostics.map(item => Object.freeze({
      severity: item.severity,
      code: item.code,
      message: item.message,
      ...(item.trackIndex === undefined ? {} : { trackIndex: item.trackIndex })
    })))
  });
}

function storeSources(
  sourceDirectory: string,
  files: readonly WorkspaceUploadFile[]
): readonly { readonly file: WorkspaceUploadFile; readonly storedFileName: string }[] {
  mkdirSync(sourceDirectory, { recursive: true });
  const allocated = new Set<string>();
  return freezeArray(files.map((file, index) => {
    const proposed = safeFileName(file.name, `source-${index + 1}`);
    let storedFileName = proposed;
    let suffix = 2;
    while (allocated.has(storedFileName) || existsSync(join(sourceDirectory, storedFileName))) {
      const extension = extname(proposed);
      storedFileName = `${basename(proposed, extension)}-${suffix}${extension}`;
      suffix += 1;
    }
    allocated.add(storedFileName);
    writeFileSync(join(sourceDirectory, storedFileName), file.bytes);
    return Object.freeze({ file, storedFileName });
  }));
}

export function analyseWorkspaceSession(
  request: WorkspaceAnalysisRequest,
  workspaceRoot: string,
  now: () => string = () => new Date().toISOString()
): WorkspaceAnalysisResult {
  if (!Number.isFinite(request.silenceThresholdSeconds) || request.silenceThresholdSeconds < 0) {
    throw new Error("Silence threshold must be a finite non-negative number");
  }
  if (request.profile !== "generic" && request.profile !== "continuator" && request.profile !== "guided") {
    throw new Error(`Unsupported reconstruction profile ${String(request.profile)}`);
  }
  const phraseGap = request.phraseGap
    ? phraseGapConfiguration(request.phraseGap.seconds, request.phraseGap.origin)
    : request.profile === "continuator" ? WEB_CONTINUATOR_DEFAULT_PHRASE_GAP : undefined;
  ensureMidiFiles(request.files);
  const absoluteRoot = resolve(workspaceRoot);
  mkdirSync(absoluteRoot, { recursive: true });
  const sessionDirectoryName = uniqueDirectoryName(absoluteRoot, request.sessionName);
  const sessionDirectoryPath = join(absoluteRoot, sessionDirectoryName);
  const sourceDirectoryPath = join(sessionDirectoryPath, "source");
  mkdirSync(sessionDirectoryPath, { recursive: true });

  const createdAt = now();
  const ids = new RandomIdFactory();
  const imported = importRequest(request, ids, createdAt);
  const output = runReconstructedAnalysisPipeline({
    importResult: imported,
    idFactory: ids,
    now: () => createdAt,
    participantResolver: participantResolverForProfile(request.profile),
    silenceThresholdSeconds: request.silenceThresholdSeconds,
    ...(phraseGap ? { phraseGap } : {}),
    documentLabel: `Workspace analysis — ${sessionDirectoryName}`
  });
  const validation = validateMifDocument(output.document);
  if (!validation.valid) {
    throw new Error(`Analysed MIF document is invalid: ${validation.issues.map(issue => `${issue.code}: ${issue.message}`).join("; ")}`);
  }

  const storedSources = storeSources(sourceDirectoryPath, request.files);
  const manifest: WorkspaceSourceManifest = Object.freeze({
    schemaVersion: "mif-workspace-source-manifest-0.1",
    createdAt,
    sessionName: sessionDirectoryName,
    mode: request.mode,
    profile: request.profile,
    silenceThresholdSeconds: request.silenceThresholdSeconds,
    ...(phraseGap ? { phraseGap } : {}),
    files: freezeArray(storedSources.map(item => Object.freeze({
      name: item.file.name,
      ...(item.file.relativePath === undefined ? {} : { relativePath: item.file.relativePath }),
      sizeBytes: item.file.bytes.length,
      storedFileName: item.storedFileName
    }))),
    ...(request.trackMappings === undefined ? {} : { trackMappings: freezeArray(request.trackMappings) })
  });

  const baseName = sessionDirectoryName;
  const analysisDocumentPath = join(sessionDirectoryPath, `${baseName}.analysis.mif.json`);
  const metricsViewPath = join(sessionDirectoryPath, `${baseName}.metrics-view.json`);
  const manifestPath = join(sessionDirectoryPath, "source-manifest.json");
  const documentJson = serializeMifDocument(output.document);
  const metricsViewJson = `${JSON.stringify(output.viewModel, null, 2)}\n`;
  writeFileSync(analysisDocumentPath, documentJson);
  writeFileSync(metricsViewPath, metricsViewJson);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  return Object.freeze({
    sessionDirectoryName,
    sessionDirectoryPath,
    analysisDocumentPath,
    metricsViewPath,
    manifestPath,
    sourceDirectoryPath,
    documentJson,
    metricsViewJson,
    manifest,
    viewModel: output.viewModel,
    diagnostics: imported.diagnostics,
    summary: Object.freeze({
      sources: output.document.observation.sources.length,
      participants: output.document.interaction.participants.length,
      observedEvents: output.document.observation.events.length,
      interactionSequences: output.document.interaction.sequences.length,
      analysisResults: output.document.analysis.results.length,
      indicatorTrajectories: output.document.investigation.indicatorTrajectories.length,
      trajectorySummaries: output.analysis.trajectorySummaryResults.length,
      replayableSequences: output.viewModel.playbackSequences.length,
      segmentsCreated: output.segmentsCreated,
      segmentsReused: output.segmentsReused
    })
  });
}

/**
 * Browser/Workspace entry point: preserve the initial scientific state after
 * the existing synchronous import/analysis has been safely written to disk.
 * The original analyseWorkspaceSession signature remains unchanged for callers.
 */
export async function analyseAndArchiveWorkspaceSession(
  request: WorkspaceAnalysisRequest,
  workspaceRoot: string,
  now: () => string = () => new Date().toISOString()
): Promise<WorkspaceAnalysisResult & { readonly historyEntry: WorkspaceHistoryEntry }> {
  const result = analyseWorkspaceSession(request, workspaceRoot, now);
  const entry = await archiveWorkspaceDocument(result.sessionDirectoryPath, parseMifDocument(result.documentJson), {
    kind: "analysis-created",
    sourceFileName: basename(result.analysisDocumentPath),
    capturedAt: result.manifest.createdAt
  });
  return Object.freeze({ ...result, historyEntry: entry });
}

export function listWorkspaceSessions(workspaceRoot: string): readonly string[] {
  const absoluteRoot = resolve(workspaceRoot);
  if (!existsSync(absoluteRoot)) return Object.freeze([]);
  return freezeArray(readdirSync(absoluteRoot)
    .filter(name => existsSync(join(absoluteRoot, name, `${name}.metrics-view.json`)))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" })));
}
