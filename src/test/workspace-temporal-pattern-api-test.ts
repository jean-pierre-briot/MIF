import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildTemporalPatternFixture } from "../examples/temporal-pattern-fixture.js";
import { archiveWorkspaceDocument } from "../workspace/history.js";
import { assert, assertEqual } from "./assert.js";

const root = `/tmp/mif-pattern-api-${process.pid}-${Date.now()}`;
const sessionName = "Pattern-Candidate";
const folder = join(root, "workspace", "sessions", sessionName);
mkdirSync(join(root, "web"), {recursive:true});
mkdirSync(folder, {recursive:true});
writeFileSync(join(root, "web", "metrics-report.html"), readFileSync("web/metrics-report.html"));
writeFileSync(join(folder, "source-manifest.json"), "{}\n");
const document = buildTemporalPatternFixture();
const archived = await archiveWorkspaceDocument(folder, document, {
  kind:"analysis-created", sourceFileName:`${sessionName}.analysis.mif.json`, capturedAt:"2026-10-23T18:00:00.000Z"
});
const relations = document.interaction.temporalRelations.map(item => item.id);
const port = 35000 + Math.floor(Math.random()*20000);
const server = spawn(process.execPath, [resolve("dist/app/workspace-server.js"), `--port=${port}`, "--no-open"],
  {cwd:root,stdio:"ignore"});
const prefix = `/api/sessions/${sessionName}/history/sha256-${archived.snapshotId.slice(7)}/knowledge/patterns`;
async function json(path: string): Promise<{status:number;body:any}> {
  const response = await fetch(`http://127.0.0.1:${port}${path}`);
  return {status:response.status,body:await response.json()};
}
try {
  let ready = false;
  for(let n=0;n<100;n++) {
    try { if((await json("/api/health")).status === 200) {ready=true;break;} } catch { /* not yet ready */ }
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert(ready,"Workspace server ready for Pattern API test");
  const query = relations.slice().reverse().map(id=>`relation=${encodeURIComponent(id)}`).join("&");
  const found = await json(`${prefix}?${query}`);
  assertEqual(found.status,200,"snapshot pattern recognition route responds");
  assertEqual(found.body.snapshotId,archived.snapshotId,"results are tied to an immutable scientific state");
  assertEqual(found.body.recognition.situations.length,1,"endpoint recognizes connected four-sequence Pattern");
  assertEqual(found.body.recognition.situations[0].suggestions.length,3,"endpoint proposes reviewed Claims and alternative hypotheses");
  const short = await json(`${prefix}?relation=${encodeURIComponent(relations[0]!)}`);
  assertEqual(short.status,200,"incomplete selection is not an HTTP error");
  assertEqual(short.body.recognition.situations.length,0,"incomplete relation chain produces no fabricated Situation");
  assertEqual((await json(prefix)).status,400,"explicit evidence selection is required");
  assertEqual((await json(`/api/sessions/${sessionName}/history/sha256-${"a".repeat(64)}/knowledge/patterns?${query}`)).status,404,
    "unarchived snapshot cannot be used for a newly invented recognition");
  console.log("workspace-temporal-pattern-api-test: PASS");
} finally { server.kill("SIGTERM"); }
