import { phraseGapConfiguration, WEB_CONTINUATOR_DEFAULT_PHRASE_GAP } from "../analysis/services/phrase-gap.js";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { RandomIdFactory } from "../core/id.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import type { MidiBinaryResource, ObservationImportResult } from "../observation/adapters/model.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { participantResolverForProfile, type ReconstructionProfileId } from "../profiles/reconstruction-profiles.js";
import { serializeMifDocument } from "../serialization/json.js";
import { validateMifDocument } from "../validation/document-validator.js";
import { runReconstructedAnalysisPipeline } from "../analysis/services/reconstructed-analysis-pipeline.js";

function usage(): never {
  throw new Error([
    "Usage:",
    "  npm run analyze:midi -- two-track <session.mid> [output-prefix] [--silence=1.0] [--phrase-gap=1.0] [--phrase-gap-confirmed] [--profile=generic|continuator|guided]",
    "  npm run analyze:midi -- alternating <directory> [output-prefix] [--silence=1.0] [--phrase-gap=1.0] [--phrase-gap-confirmed] [--profile=generic|continuator|guided]",
    "Outputs:",
    "  <output-prefix>.analysis.mif.json",
    "  <output-prefix>.metrics-view.json"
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

function parseSilence(args: readonly string[]): number {
  const flag = args.find(value => value.startsWith("--silence="));
  if (!flag) return 1.0;
  const value = Number.parseFloat(flag.slice("--silence=".length));
  if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid silence threshold: ${flag}`);
  return value;
}

function parseProfile(args: readonly string[]): ReconstructionProfileId {
  const flag = args.find(value => value.startsWith("--profile="));
  if (!flag) return "generic";
  const value = flag.slice("--profile=".length);
  if (value !== "generic" && value !== "continuator" && value !== "guided") {
    throw new Error(`Invalid reconstruction profile: ${flag}`);
  }
  return value;
}

function importInput(mode: string, inputPath: string, ids: RandomIdFactory, now: string): ObservationImportResult {
  const absolute = resolve(inputPath);
  if (mode === "two-track") {
    if (statSync(absolute).isDirectory()) throw new Error(`Expected a MIDI file, received directory ${absolute}`);
    return new TwoTrackMidiAdapter().import(
      { resource: midiResource(absolute) },
      { idFactory: ids, now: () => now }
    );
  }
  if (!statSync(absolute).isDirectory()) throw new Error(`Expected a directory, received file ${absolute}`);
  const files = readdirSync(absolute)
    .filter(name => [".mid", ".midi"].includes(extname(name).toLowerCase()))
    .map(name => midiResource(join(absolute, name)));
  if (files.length === 0) throw new Error(`No .mid or .midi files found in ${absolute}`);
  return new AlternatingMidiFilesAdapter().import(
    { resources: files },
    { idFactory: ids, now: () => now }
  );
}

function defaultPrefix(mode: string, inputPath: string): string {
  const absolute = resolve(inputPath);
  if (mode === "two-track") {
    return join(dirname(absolute), basename(absolute, extname(absolute)));
  }
  return join(absolute, "interaction-session");
}

const args = process.argv.slice(2);
const positional = args.filter(value => !value.startsWith("--"));
const [mode, inputPath, requestedPrefix] = positional;
if (!mode || !inputPath || (mode !== "two-track" && mode !== "alternating")) usage();

const createdAt = new Date().toISOString();
const ids = new RandomIdFactory();
const profile = parseProfile(args);
const silenceThresholdSeconds = parseSilence(args);
const phraseGapFlag = args.find(value => value.startsWith("--phrase-gap="));
if (phraseGapFlag?.slice("--phrase-gap=".length).trim() === "") throw new Error("Missing phrase-gap value");
if (args.includes("--phrase-gap-confirmed") && !phraseGapFlag) throw new Error("Specify --phrase-gap when confirming the experimental value");
const phraseGap = phraseGapFlag
  ? phraseGapConfiguration(Number(phraseGapFlag.slice("--phrase-gap=".length)), args.includes("--phrase-gap-confirmed") ? "experimentConfiguration" : "explicit")
  : profile === "continuator" ? WEB_CONTINUATOR_DEFAULT_PHRASE_GAP : undefined;
const imported = importInput(mode, inputPath, ids, createdAt);
const outputPrefix = resolve(requestedPrefix ?? defaultPrefix(mode, inputPath));
const output = runReconstructedAnalysisPipeline({
  importResult: imported,
  idFactory: ids,
  now: () => createdAt,
  participantResolver: participantResolverForProfile(profile),
  silenceThresholdSeconds,
  ...(phraseGap ? { phraseGap } : {}),
  documentLabel: "Imported, reconstructed, and analysed MIDI interaction"
});
const validation = validateMifDocument(output.document);
if (!validation.valid) {
  throw new Error(`Analysed MIF document is invalid: ${validation.issues.map(issue => `${issue.code}: ${issue.message}`).join("; ")}`);
}
const mifPath = `${outputPrefix}.analysis.mif.json`;
const viewPath = `${outputPrefix}.metrics-view.json`;
writeFileSync(mifPath, serializeMifDocument(output.document));
writeFileSync(viewPath, `${JSON.stringify(output.viewModel, null, 2)}\n`);

console.log(`Wrote ${mifPath}`);
console.log(`Wrote ${viewPath}`);
console.log(`Mode:                    ${mode}`);
console.log(`Profile:                 ${profile}`);
console.log(`Silence threshold:       ${silenceThresholdSeconds} s`);
if (phraseGap) console.log(`Experimental phrase gap: ${phraseGap.seconds} s (${phraseGap.origin})`);
console.log(`Observed events:         ${output.document.observation.events.length}`);
console.log(`Interaction sequences:   ${output.document.interaction.sequences.length}`);
console.log(`Analysis definitions:    ${output.document.analysis.definitions.length}`);
console.log(`Analysis executions:     ${output.document.analysis.executions.length}`);
console.log(`Analysis results:        ${output.document.analysis.results.length}`);
console.log(`Indicator trajectories:  ${output.document.investigation.indicatorTrajectories.length}`);
console.log(`Trajectory summaries:    ${output.analysis.trajectorySummaryResults.length}`);
console.log(`Replayable sequences:    ${output.viewModel.playbackSequences.length}`);
console.log(`View sections:           ${output.viewModel.sections.length}`);
console.log(`Validation:              VALID`);
