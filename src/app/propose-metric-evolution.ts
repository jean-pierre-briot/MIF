import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadMifDocument } from "../document/load-document.js";
import { proposeMetricEvolution } from "../analysis/evolution/metric-evolution.js";

const input = process.argv[2];
const output = process.argv[3];
if (!input) throw new Error("Usage: node dist/app/propose-metric-evolution.js <session.analysis.mif.json> [output-proposals.json]");
const document = loadMifDocument(new TextDecoder().decode(readFileSync(resolve(input)))).document;
const projection = proposeMetricEvolution(document, new Date().toISOString());
const file = resolve(output ?? `${input}.evolution-proposals.json`);
writeFileSync(file, `${JSON.stringify(projection, null, 2)}\n`);
const trajectoryLabels = new Map(document.investigation.indicatorTrajectories.map(item => [item.id, item.label ?? item.id]));
const escapeTable = (value: string): string => value.replace(/\|/g, "\\|").replace(/[\r\n]/g, " ");
const lines: string[] = [
  "# MIF - Metric evolution: read-only review report",
  "",
  `- Source document: \`${projection.sourceDocumentId}\``,
  `- Generated: ${projection.generatedAt}`,
  `- Metric trajectories examined: ${projection.assessments.length}`,
  `- Proposed descriptive findings: ${projection.proposals.length}`,
  "",
  "## All assessments (including abstentions)",
  "",
  "| Metric trajectory | Pattern | First-window median | Last-window median | Reason |",
  "| --- | --- | ---: | ---: | --- |"
];
for (const assessment of projection.assessments) {
  lines.push(`| ${escapeTable(trajectoryLabels.get(assessment.trajectoryRef.id) ?? assessment.trajectoryRef.id)} | ${assessment.pattern} | ${assessment.firstMedian ?? "-"} | ${assessment.lastMedian ?? "-"} | ${escapeTable(assessment.reason)} |`);
}
lines.push("", "## Proposals requiring human review", "");
if (projection.proposals.length === 0) lines.push("No robust proposed findings under the current exploratory rules.", "");
for (const proposal of projection.proposals) {
  lines.push(`### ${escapeTable(trajectoryLabels.get(proposal.trajectoryRef.id) ?? proposal.trajectoryRef.id)}`);
  lines.push("", proposal.text, "", `- Status: ${proposal.status}`, `- Rule: \`${proposal.ruleId}\` v${proposal.ruleVersion}`, `- Parameters: \`${JSON.stringify(proposal.ruleParameters)}\``, `- Supporting MIF entities: ${proposal.evidenceRefs.length}`, `- Scope session ID: \`${proposal.scopeSessionId ?? "unknown"}\``, "", proposal.diagnostic, "");
}
lines.push("## Important limitations", "", ...projection.limitations.map(item => `- ${item}`), "");
const markdownPath = file.endsWith(".json") ? `${file.slice(0, -5)}.md` : `${file}.md`;
writeFileSync(markdownPath, `${lines.join("\n")}\n`);
console.log(`Wrote ${file}`);
console.log(`Wrote ${markdownPath}`);
console.log(`${projection.assessments.length} trajectories examined; ${projection.proposals.length} descriptive findings proposed.`);
for (const assessment of projection.assessments) console.log(`  ${trajectoryLabels.get(assessment.trajectoryRef.id) ?? assessment.trajectoryRef.id}: ${assessment.pattern}`);
for (const proposal of projection.proposals) console.log(`- ${proposal.text}`);
console.log("These are review proposals, not validated Claims. No MIF document has been modified.");
