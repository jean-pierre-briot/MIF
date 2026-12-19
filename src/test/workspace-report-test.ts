import { readFileSync } from "node:fs";
import { assert } from "./assert.js";

const html = new TextDecoder().decode(readFileSync("web/metrics-report.html"));
const server = new TextDecoder().decode(readFileSync("src/app/workspace-server.ts"));

assert(html.includes('id="workspacePanel"'), "workspace import panel is present");
assert(html.includes('id="logicFileInput"'), "Logic MIDI chooser is present");
assert(html.includes('id="continuatorFolderInput"'), "Web Continuator folder chooser is present");
assert(html.includes('id="trackMappingRows"') && html.includes("selectedTrackMappings"), "explicit multi-producer MIDI mapping controls are present");
assert(html.includes('id="analyzeWorkspace"'), "one-click analysis action is present");
assert(html.includes('id="analysisFileInput"'), "persistent MIF document projection is available from the browser");
assert(html.includes('/api/analyze') && html.includes('/api/inspect-midi'), "browser invokes local pipeline endpoints");
assert(server.includes('workspace/sessions') || server.includes('"workspace", "sessions"'), "server stores sessions in the declared workspace");
assert(server.includes('127.0.0.1'), "workspace server binds only to the local computer");
console.log("workspace-report-test: PASS");
