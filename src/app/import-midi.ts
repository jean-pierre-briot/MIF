import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { RandomIdFactory } from "../core/id.js";
import { createObservationImportDocument } from "../document/import-document.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import type { MidiBinaryResource, ObservationImportResult } from "../observation/adapters/model.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";

function usage(): never {
  throw new Error([
    "Usage:",
    "  npm run import:midi -- two-track <session.mid> [output.mif.json]",
    "  npm run import:midi -- alternating <directory> [output.mif.json]"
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
  return join(dirname(absolutePath), `${basename(absolutePath, extension)}.mif.json`);
}

function importTwoTrack(inputPath: string, ids: RandomIdFactory, createdAt: string): { result: ObservationImportResult; outputPath: string } {
  const absolutePath = resolve(inputPath);
  if (statSync(absolutePath).isDirectory()) throw new Error(`Expected a MIDI file, received directory ${absolutePath}`);
  return {
    result: new TwoTrackMidiAdapter().import({ resource: midiResource(absolutePath) }, { idFactory: ids, now: () => createdAt }),
    outputPath: defaultTwoTrackOutput(absolutePath)
  };
}

function importAlternating(directoryPath: string, ids: RandomIdFactory, createdAt: string): { result: ObservationImportResult; outputPath: string } {
  const absoluteDirectory = resolve(directoryPath);
  if (!statSync(absoluteDirectory).isDirectory()) throw new Error(`Expected a directory, received file ${absoluteDirectory}`);
  const files = readdirSync(absoluteDirectory)
    .filter(name => [".mid", ".midi"].includes(extname(name).toLowerCase()))
    .map(name => midiResource(join(absoluteDirectory, name)));
  if (files.length === 0) throw new Error(`No .mid or .midi files found in ${absoluteDirectory}`);
  return {
    result: new AlternatingMidiFilesAdapter().import({ resources: files }, { idFactory: ids, now: () => createdAt }),
    outputPath: join(absoluteDirectory, "session.mif.json")
  };
}

const [mode, inputPath, requestedOutputPath] = process.argv.slice(2);
if (!mode || !inputPath || (mode !== "two-track" && mode !== "alternating")) usage();

const ids = new RandomIdFactory();
const createdAt = new Date().toISOString();
const imported = mode === "two-track"
  ? importTwoTrack(inputPath, ids, createdAt)
  : importAlternating(inputPath, ids, createdAt);
const outputPath = resolve(requestedOutputPath ?? imported.outputPath);
const document = createObservationImportDocument({
  idFactory: ids,
  importResult: imported.result,
  prototypeVersion: "0.4.0-alpha.7",
  createdAt,
  label: mode === "two-track" ? "Imported multi-track MIDI observation" : "Imported alternating MIDI observation"
});
const validation = validateMifDocument(document);
if (!validation.valid) {
  throw new Error(`Imported MIF document is invalid: ${validation.issues.map(issue => `${issue.code}: ${issue.message}`).join("; ")}`);
}
writeFileSync(outputPath, serializeMifDocument(document));

console.log(`Wrote ${outputPath}`);
console.log(`Mode:             ${mode}`);
console.log(`Traces:           ${document.observation.traces.length}`);
console.log(`Sources:          ${document.observation.sources.length}`);
console.log(`Observed events:  ${document.observation.events.length}`);
console.log(`Source sequences: ${document.observation.sourceSequences.length}`);
console.log(`Segments:         ${document.observation.segments.length}`);
console.log(`Diagnostics:      ${imported.result.diagnostics.length}`);
for (const diagnostic of imported.result.diagnostics) {
  console.log(`${diagnostic.severity.toUpperCase()} ${diagnostic.code}: ${diagnostic.message}`);
}
