import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { RandomIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { SegmentInteractionReconstructor } from "../interaction/reconstruction/segment-reconstructor.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import type { AdapterDiagnostic, MidiBinaryResource, ObservationImportResult } from "../observation/adapters/model.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { SilenceSegmenter } from "../observation/segmentation/silence-segmenter.js";
import { participantResolverForProfile, type ReconstructionProfileId } from "../profiles/reconstruction-profiles.js";
import { serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";

function usage(): never {
  throw new Error([
    "Usage:",
    "  npm run reconstruct:midi -- two-track <session.mid> [output.mif.json] [--silence=1.0] [--profile=generic|continuator|guided]",
    "  npm run reconstruct:midi -- alternating <directory> [output.mif.json] [--silence=1.0] [--profile=generic|continuator|guided]"
  ].join("\n"));
}

function midiResource(path: string): MidiBinaryResource {
  const absolutePath = resolve(path);
  return Object.freeze({
    name: basename(absolutePath),
    bytes: new Uint8Array(readFileSync(absolutePath)),
    location: absolutePath
  });
}

function defaultTwoTrackOutput(inputPath: string): string {
  const absolutePath = resolve(inputPath);
  const extension = extname(absolutePath);
  return join(dirname(absolutePath), `${basename(absolutePath, extension)}.interaction.mif.json`);
}

function importTwoTrack(
  inputPath: string,
  ids: RandomIdFactory,
  createdAt: string
): { result: ObservationImportResult; outputPath: string } {
  const absolutePath = resolve(inputPath);
  if (statSync(absolutePath).isDirectory()) {
    throw new Error(`Expected a MIDI file, received directory ${absolutePath}`);
  }
  return {
    result: new TwoTrackMidiAdapter().import(
      { resource: midiResource(absolutePath) },
      { idFactory: ids, now: () => createdAt }
    ),
    outputPath: defaultTwoTrackOutput(absolutePath)
  };
}

function importAlternating(
  directoryPath: string,
  ids: RandomIdFactory,
  createdAt: string
): { result: ObservationImportResult; outputPath: string } {
  const absoluteDirectory = resolve(directoryPath);
  if (!statSync(absoluteDirectory).isDirectory()) {
    throw new Error(`Expected a directory, received file ${absoluteDirectory}`);
  }
  const files = readdirSync(absoluteDirectory)
    .filter(name => [".mid", ".midi"].includes(extname(name).toLowerCase()))
    .map(name => midiResource(join(absoluteDirectory, name)));
  if (files.length === 0) {
    throw new Error(`No .mid or .midi files found in ${absoluteDirectory}`);
  }
  return {
    result: new AlternatingMidiFilesAdapter().import(
      { resources: files },
      { idFactory: ids, now: () => createdAt }
    ),
    outputPath: join(absoluteDirectory, "interaction-session.mif.json")
  };
}

function parseSilence(args: readonly string[]): number {
  const flag = args.find(value => value.startsWith("--silence="));
  if (flag === undefined) return 1.0;
  const value = Number.parseFloat(flag.slice("--silence=".length));
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Invalid silence threshold: ${flag}`);
  }
  return value;
}

function parseProfile(args: readonly string[]): ReconstructionProfileId {
  const flag = args.find(value => value.startsWith("--profile="));
  if (flag === undefined) return "generic";
  const value = flag.slice("--profile=".length);
  if (value !== "generic" && value !== "continuator" && value !== "guided") {
    throw new Error(`Invalid reconstruction profile: ${flag}`);
  }
  return value;
}

const args = process.argv.slice(2);
const positional = args.filter(value => !value.startsWith("--"));
const [mode, inputPath, requestedOutputPath] = positional;
if (!mode || !inputPath || (mode !== "two-track" && mode !== "alternating")) usage();

const silenceThresholdSeconds = parseSilence(args);
const profile = parseProfile(args);
const ids = new RandomIdFactory();
const createdAt = new Date().toISOString();
const imported = mode === "two-track"
  ? importTwoTrack(inputPath, ids, createdAt)
  : importAlternating(inputPath, ids, createdAt);
const outputPath = resolve(requestedOutputPath ?? imported.outputPath);
const observationDocument = createObservationImportDocument({
  idFactory: ids,
  importResult: imported.result,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt,
  label: mode === "two-track"
    ? "Imported and reconstructed multi-track MIDI interaction"
    : "Imported and reconstructed alternating MIDI interaction"
});
const segmented = new SilenceSegmenter({ silenceThresholdSeconds }).segmentDocument(
  observationDocument,
  { idFactory: ids, now: () => createdAt }
);
const reconstructed = new SegmentInteractionReconstructor({
  reconstructionStatus: "preferred",
  participantResolver: participantResolverForProfile(profile)
}).reconstructDocument(
  segmented.document,
  { idFactory: ids, now: () => createdAt }
);
const document = reconstructed.document;
const validation = validateMifDocument(document);
if (!validation.valid) {
  throw new Error(`Reconstructed MIF document is invalid: ${validation.issues.map(issue => `${issue.code}: ${issue.message}`).join("; ")}`);
}
writeFileSync(outputPath, serializeMifDocument(document));

const allDiagnostics: readonly AdapterDiagnostic[] = imported.result.diagnostics;
console.log(`Wrote ${outputPath}`);
console.log(`Mode:                  ${mode}`);
console.log(`Silence threshold:     ${silenceThresholdSeconds} s`);
console.log(`Profile:               ${profile}`);
console.log(`Traces:                ${document.observation.traces.length}`);
console.log(`Sources:               ${document.observation.sources.length}`);
console.log(`Observed events:       ${document.observation.events.length}`);
console.log(`Source sequences:      ${document.observation.sourceSequences.length}`);
console.log(`Segments:              ${document.observation.segments.length}`);
console.log(`Segments created now:  ${segmented.createdSegments.length}`);
console.log(`Segments reused:       ${segmented.reusedSegments.length}`);
console.log(`Participants:          ${document.interaction.participants.length}`);
console.log(`Interaction sequences: ${document.interaction.sequences.length}`);
console.log(`Temporal relations:    ${document.interaction.temporalRelations.length}`);
console.log(`Validation:            VALID`);
for (const diagnostic of allDiagnostics) {
  console.log(`${diagnostic.severity.toUpperCase()} ${diagnostic.code}: ${diagnostic.message}`);
}
for (const diagnostic of segmented.diagnostics) {
  console.log(`${diagnostic.severity.toUpperCase()} ${diagnostic.code}: ${diagnostic.message}`);
}
for (const diagnostic of reconstructed.diagnostics) {
  console.log(`${diagnostic.severity.toUpperCase()} ${diagnostic.code}: ${diagnostic.message}`);
}
