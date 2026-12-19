import { readFileSync } from "node:fs";
import { assert } from "./assert.js";
const html = readFileSync("web/metrics-report.html", "utf8");
const js = readFileSync("web/interaction-timeline.js", "utf8");
for (const id of ["interactionTimeline", "tlOverview", "tlDetail", "tlFocusEvidence", "tlZoomIn", "tlZoomOut",
  "tlShowContext", "tlStatements", "tlRelations"]) {
  assert(html.includes(`id="${id}"`), `timeline control ${id} exists`);
}
assert(html.includes('/web/interaction-timeline.js'), "timeline script is served through the local Workspace server");
assert(html.includes("window.mifTimeline?.setEvidence"), "evidence selection updates timeline focus");
assert(html.includes("window.mifTimeline?.setDrafts"), "draft Claims update the timeline annotations");
assert(js.includes("state.context"), "surrounding sequences can be hidden while selecting evidence");
assert(js.includes("currentView") === false, "timeline rendering does not depend on an implicit global view-model");
assert(js.includes("textContent") && !js.includes("innerHTML"), "user statement text is never inserted as HTML");
assert(js.includes('status === "proposed"'), "provisional annotations have distinct styling");
console.log("interaction-timeline-ui-test: PASS");
