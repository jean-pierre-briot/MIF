import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildTemporalPatternFixture } from "../examples/temporal-pattern-fixture.js";
import { archiveWorkspaceDocument } from "../workspace/history.js";
import { assert, assertEqual } from "./assert.js";

const root = `/tmp/mif-timeline-api-${process.pid}-${Date.now()}`;
const name = "Timeline-Fixture";
const dir = join(root, "workspace", "sessions", name);
mkdirSync(join(root, "web"), {recursive:true}); mkdirSync(dir, {recursive:true});
for (const file of ["metrics-report.html", "interaction-timeline.js"]) {
  writeFileSync(join(root, "web", file), readFileSync(`web/${file}`));
}
writeFileSync(join(dir, "source-manifest.json"), "{}\n");
const doc = buildTemporalPatternFixture();
const archived = await archiveWorkspaceDocument(dir, doc,
  {kind: "analysis-created", sourceFileName: `${name}.analysis.mif.json`, capturedAt: "2026-10-23T19:00:00.000Z"});
const port = 35000 + Math.floor(Math.random()*20000);
const server = spawn(process.execPath, [resolve("dist/app/workspace-server.js"), `--port=${port}`, "--no-open"],
  {cwd:root, stdio:"ignore"});
const base = `http://127.0.0.1:${port}`;
const url = `/api/sessions/${name}/history/sha256-${archived.snapshotId.slice(7)}/knowledge/timeline`;
try {
  let ready = false;
  for (let i=0;i<120;i++) {
    try { if ((await fetch(`${base}/api/health`)).ok) { ready = true; break; } } catch { /* not yet ready */ }
    await new Promise(resolve => setTimeout(resolve,40));
  }
  assert(ready, "workspace responds");
  const result = await fetch(`${base}${url}`);
  assertEqual(result.status,200, "timeline endpoint serves recorded sessions");
  const response = await result.json() as any;
  assertEqual(response.timeline.snapshotId, archived.snapshotId, "snapshot ownership is explicit");
  assertEqual(response.timeline.sequences.length, 4, "timeline contains complete time-stamped sequences");
  assertEqual(response.timeline.relations.length,3, "timeline keeps the relation references");
  const javascript = await fetch(`${base}/web/interaction-timeline.js`);
  assertEqual(javascript.status,200,"local timeline visualization script is available");
  assert((javascript.headers.get("content-type") || "").includes("javascript"), "script uses correct media type");
  const missing = await fetch(`${base}/api/sessions/${name}/history/sha256-${"f".repeat(64)}/knowledge/timeline`);
  assertEqual(missing.status,404,"no fabricated snapshot is allowed");
  console.log("workspace-interaction-timeline-api-test: PASS");
} finally { server.kill("SIGTERM"); }
