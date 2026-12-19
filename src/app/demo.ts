import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { globalSlope } from "../analysis/services/trajectory-builder.js";
import { validateMifDocument } from "../validation/document-validator.js";

const document = buildReferenceSessionDocument();
const report = validateMifDocument(document);
const trajectoryLines = document.investigation.indicatorTrajectories.map(trajectory => {
  const values = trajectory.points.map(point => point.value ?? "missing").join(", ");
  const slope = globalSlope(trajectory);
  return `- ${trajectory.label}: [${values}], slope=${slope ?? "undefined"}`;
});

console.log([
  "Music Interaction Framework — Reference Kernel 0.4.0-alpha.7",
  "-------------------------------------------------------------",
  `MIF Reference Model:  ${document.mifVersion}`,
  `Observation events:   ${document.observation.events.length}`,
  `Interaction sequences:${document.interaction.sequences.length}`,
  `Analysis executions:  ${document.analysis.executions.length}`,
  `Metric results:       ${document.analysis.results.length}`,
  `Indicator trajectories:${document.investigation.indicatorTrajectories.length}`,
  `Claims:               ${document.interpretation.claims.length}`,
  `Derivations:          ${document.provenance.derivations.length}`,
  `Validation:           ${report.valid ? "VALID" : "INVALID"}`,
  "",
  "Trajectories",
  ...trajectoryLines,
  "",
  "Interpretive claim",
  `- ${document.interpretation.claims[0]?.content ?? "none"}`
].join("\n"));

if (!report.valid) {
  report.issues.forEach(issue => console.error(`${issue.severity}: ${issue.code}: ${issue.message}`));
  throw new Error("Reference document validation failed");
}
