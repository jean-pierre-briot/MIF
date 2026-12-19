import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { RandomIdFactory } from "../core/id.js";
import { loadMifDocument } from "../document/load-document.js";
import { singleTrackFixture } from "../examples/synthetic-midi.js";
import { mergeInterpretationDraft } from "../interpretation/draft.js";
import { assert, assertEqual } from "./assert.js";
import { analyseAndArchiveWorkspaceSession } from "../workspace/session-workspace.js";
import { saveReviewedMifDocument } from "../workspace/review-persistence.js";

const workspaceRoot = `/tmp/mif-knowledge-api-${process.pid}-${Date.now()}`;
const sessionsRoot = join(workspaceRoot, "workspace", "sessions");
mkdirSync(join(workspaceRoot, "web"), { recursive: true });
writeFileSync(join(workspaceRoot, "web", "metrics-report.html"), readFileSync("web/metrics-report.html"));
const script = resolve("dist/app/workspace-server.js");
const T1 = "2026-10-23T08:00:00.000Z";
const T2 = "2026-10-23T09:00:00.000Z";
const result = await analyseAndArchiveWorkspaceSession({
  mode: "alternating", sessionName: "Knowledge API", profile: "continuator", silenceThresholdSeconds: 1,
  files: Object.freeze([
    { name: "0001-input.mid", bytes: singleTrackFixture("Player", [60, 62]) },
    { name: "0002-generated.mid", bytes: singleTrackFixture("Continuator", [64, 67]) }
  ])
}, sessionsRoot, () => T1);
const original = loadMifDocument(result.documentJson).document;
const draft = {
  schemaVersion: "mif-interpretation-draft-0.1" as const,
  mifDocumentId: original.id,
  interactionSessionId: original.interaction.sessions[0]!.id,
  exportedAt: T2,
  annotations: Object.freeze([{
    id: "ki-annotation", createdAt: T2, authorLabel: "Therapist", perspective: "therapist" as const,
    claimContent: "This passage may have been influenced by an intervention.",
    claimStatus: "proposed" as const, evidenceRelationType: "contextualises" as const,
    evidenceIds: Object.freeze([original.interaction.sequences[0]!.id])
  }])
};
const merged = mergeInterpretationDraft(original, draft, { idFactory: new RandomIdFactory(), now: () => T2 });
await saveReviewedMifDocument(result.analysisDocumentPath, original, merged.document,
  join(result.sessionDirectoryPath, "Knowledge-API.reviewed.mif.json"), T2);
const port = 35000 + Math.floor(Math.random() * 20000);
const server = spawn(process.execPath, [script, `--port=${port}`, "--no-open"],
  { cwd: workspaceRoot, stdio: "ignore" });
const base = `http://127.0.0.1:${port}`;
async function json(path: string): Promise<{ status: number; body: any }> {
  const response = await fetch(`${base}${path}`);
  const body = await response.json();
  return { status: response.status, body };
}
try {
  let ready = false;
  for (let index = 0; index < 100; index++) {
    try { if ((await json("/api/health")).status === 200) { ready = true; break; } }
    catch { /* server not yet listening */ }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert(ready, "local Workspace server starts for the read-only API smoke test");
  const prefix = `/api/sessions/${encodeURIComponent(result.sessionDirectoryName)}`;
  const timeline = await json(`${prefix}/history`);
  assertEqual(timeline.status, 200, "session history endpoint exists");
  assertEqual(timeline.body.history.length, 2, "the initial and reviewed states are archived");
  const first = timeline.body.history[0];
  const reviewed = timeline.body.history[1];
  const firstPath = `${prefix}/history/sha256-${first.snapshotId.slice(7)}`;
  const firstKnowledge = await json(`${firstPath}/knowledge?event=${first.eventId}`);
  assertEqual(firstKnowledge.status, 200, "knowledge inspector opens initial snapshot");
  assert(firstKnowledge.body.view.temporalRelationCount > 0, "initial analysis contains temporal relations for inspection");
  assert(firstKnowledge.body.view.changesFromParent === null, "first snapshot has no invented historical comparison");
  const relationId = firstKnowledge.body.view.temporalRelations[0].id;
  const recognition = await json(`${firstPath}/knowledge/relations/${encodeURIComponent(relationId)}`);
  assertEqual(recognition.status, 200, "temporal recognition explanation endpoint works");
  assertEqual(recognition.body.explanation.relation.id, relationId, "recognition is anchored to the selected snapshot");

  const reviewedPath = `${prefix}/history/sha256-${reviewed.snapshotId.slice(7)}`;
  const reviewedKnowledge = await json(`${reviewedPath}/knowledge?event=${reviewed.eventId}`);
  assertEqual(reviewedKnowledge.status, 200, "reviewed version is inspectable");
  const reviewedClaimId = merged.claims[0]!.id;
  assert(reviewedKnowledge.body.view.claims.some((c: any) => c.id === reviewedClaimId), "new review Claim appears at T2");
  assert(!firstKnowledge.body.view.claims.some((c: any) => c.id === reviewedClaimId), "new Claim does not appear retroactively at T1");
  assert(reviewedKnowledge.body.view.changesFromParent.some((c: any) => c.claimId === reviewedClaimId && c.kind === "added"),
    "What changed? identifies the newly created Claim");
  const why = await json(`${reviewedPath}/knowledge/claims/${encodeURIComponent(reviewedClaimId)}`);
  assertEqual(why.status, 200, "Why? endpoint works for reviewed Claim");
  assertEqual(why.body.explanation.claim.id, reviewedClaimId, "Why? is anchored to reviewed Claim");
  assert(why.body.explanation.evidence.length > 0, "Why? preserves evidence selection");
  assertEqual(why.body.explanation.justifications.length, 0, "missing explicit reasoning is not silently fabricated");
  const badEvent = await json(`${reviewedPath}/knowledge?event=00000000-0000-0000-0000-000000000001`);
  assertEqual(badEvent.status, 404, "cannot pair a valid snapshot with an unrecorded event");
  const missing = await json(`${prefix}/history/sha256-${"a".repeat(64)}/knowledge`);
  assertEqual(missing.status, 404, "non-archived snapshot is not inspectable");
  const html = await fetch(`${base}/`).then(response => response.text());
  assert(html.includes('id="knowledgePanel"'), "Workspace page includes Knowledge inspector UI");
  assert(html.includes('id="knowledgeTemporalWhy"'), "Workspace page includes deterministic recognition inspector");
  console.log("workspace-knowledge-api-test: PASS");
} finally {
  server.kill("SIGTERM");
}
