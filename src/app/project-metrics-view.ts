import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { projectPersistedSessionAnalysis } from "../analysis/services/persisted-session-analysis.js";
import { loadMifDocument } from "../document/load-document.js";
import { buildSessionMetricsViewModel } from "../presentation/session-metrics-view.js";

function textFile(path: string): string {
  return new TextDecoder().decode(readFileSync(resolve(path)));
}

function option(args: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`;
  return args.find(value => value.startsWith(prefix))?.slice(prefix.length);
}

function defaultOutputPath(documentPath: string): string {
  const absolute = resolve(documentPath);
  const extension = extname(absolute);
  const base = basename(absolute, extension)
    .replace(/\.analysis\.mif$/i, "")
    .replace(/\.reviewed\.mif$/i, "")
    .replace(/\.mif$/i, "");
  return join(dirname(absolute), `${base}.metrics-view.json`);
}

const args = process.argv.slice(2);
const positional = args.filter(value => !value.startsWith("--"));
const [documentPath, requestedOutput] = positional;
if (!documentPath) {
  throw new Error([
    "Usage:",
    "  npm run project:metrics-view -- <session.analysis.mif.json> [output.metrics-view.json] [--session=<id>] [--target=<participant-id>] [--plan=<analysis-plan-id>]",
    "The command projects persisted analysis results; it does not recompute metrics or re-import MIDI."
  ].join("\n"));
}

const loaded = loadMifDocument(textFile(documentPath));
const sessionId = option(args, "session");
const targetParticipantId = option(args, "target");
const analysisPlanId = option(args, "plan");
const projection = projectPersistedSessionAnalysis(loaded.document, {
  ...(sessionId ? { interactionSessionId: sessionId } : {}),
  ...(targetParticipantId ? { targetParticipantId } : {}),
  ...(analysisPlanId ? { analysisPlanId } : {})
});
const generatedAt = new Date().toISOString();
const viewModel = buildSessionMetricsViewModel(loaded.document, projection.analysis, generatedAt);
const outputPath = resolve(requestedOutput ?? defaultOutputPath(documentPath));
writeFileSync(outputPath, `${JSON.stringify(viewModel, null, 2)}\n`);

console.log(`Wrote ${outputPath}`);
console.log(`MIF document:             ${loaded.document.id}`);
console.log(`Interaction session:      ${projection.analysis.interactionSessionId}`);
console.log(`Analysis plan:            ${projection.analysisPlanId}`);
console.log(`Target participant:       ${projection.analysis.targetParticipantId}`);
console.log(`Sequence records:         ${projection.analysis.sequenceRecords.length}`);
console.log(`Directional pairs:        ${projection.analysis.pairRecords.length}`);
console.log(`Indicator trajectories:   ${projection.analysis.createdTrajectories.length}`);
console.log(`Trajectory summaries:     ${projection.analysis.trajectorySummaryResults.length}`);
console.log(`Replayable sequences:     ${viewModel.playbackSequences.length}`);
console.log("Validation:               VALID");
console.log("Projection:               persisted results only; no metric recomputation");
