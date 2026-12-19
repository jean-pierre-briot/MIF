import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadMifDocument } from "../document/load-document.js";

function textFile(path: string): string {
  return new TextDecoder().decode(readFileSync(resolve(path)));
}

const [documentPath] = process.argv.slice(2);
if (!documentPath) {
  throw new Error("Usage:\n  npm run inspect:mif -- <document.mif.json>");
}

const loaded = loadMifDocument(textFile(documentPath));
const document = loaded.document;
console.log(`Document:          ${document.label ?? document.id}`);
console.log(`Identifier:        ${document.id}`);
console.log(`MIF version:       ${document.mifVersion}`);
console.log(`Prototype version: ${document.prototypeVersion}`);
console.log(`Created at:        ${document.createdAt}`);
console.log(`Observation events:${String(document.observation.events.length).padStart(8)}`);
console.log(`Interaction seqs:  ${String(document.interaction.sequences.length).padStart(8)}`);
console.log(`Analysis results:  ${String(document.analysis.results.length).padStart(8)}`);
console.log(`Trajectories:      ${String(document.investigation.indicatorTrajectories.length).padStart(8)}`);
console.log(`Claims:            ${String(document.interpretation.claims.length).padStart(8)}`);
console.log("");
console.log("Interaction sessions:");
for (const session of document.interaction.sessions) {
  console.log(`- ${session.label ?? "Interaction session"}`);
  console.log(`  id: ${session.id}`);
  console.log(`  interval: ${session.temporalExtent.startSeconds}..${session.temporalExtent.endSeconds} s`);
  const participantIds = new Set(session.participantRefs.map(item => item.id));
  for (const participant of document.interaction.participants.filter(item => participantIds.has(item.id))) {
    const roles = document.interaction.roleAssignments
      .filter(item => item.scopeRef.id === session.id && item.participantRef.id === participant.id)
      .map(item => item.roleTerm);
    console.log(`  participant: ${participant.label ?? participant.id} [${participant.id}]${roles.length ? ` — ${roles.join(", ")}` : ""}`);
  }
}
console.log("");
console.log("Analysis plans:");
for (const plan of document.investigation.analysisPlans) {
  const trajectoryCount = document.investigation.indicatorTrajectories.filter(item => item.analysisPlanRef.id === plan.id).length;
  console.log(`- ${plan.label ?? "Analysis plan"} [${plan.id}] — ${trajectoryCount} trajectories`);
}
console.log("");
console.log("Validation: VALID");
