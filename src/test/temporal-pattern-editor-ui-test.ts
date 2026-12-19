import { readFileSync } from "node:fs";
import { assert } from "./assert.js";

// Static regression guard for the local, review-first workflow. Live-browser
// validation remains a separate QA step, not a claim made by this test.
const html = readFileSync("web/metrics-report.html", "utf8");
for (const id of ["recognizePattern", "patternFeedback", "patternResults", "statementType",
  "reviewTemporalEvidence", "reviewEvidenceSelected", "knowledgePanel", "reviewSection"]) {
  assert(html.includes(`id="${id}"`), `UI exposes ${id}`);
}
assert(html.indexOf('id="knowledgePanel"') > html.indexOf('id="reviewSection"'),
  "historical knowledge inspection now belongs to the co-interpretation area, not above the metrics charts");
assert(html.includes('function recognizeSelectedPattern()'), "selected temporal relations can be analyzed as a configuration");
assert(html.includes("suggestion.evidenceIds"), "suggestion draft retains all pattern evidence IDs");
assert(html.includes('document.getElementById("statementType").value = suggestion.kind'),
  "rule-based finding/hypothesis types are disclosed in the editor");
assert(html.includes('document.getElementById("confidence").value = ""'),
  "a generated candidate never inherits a numeric confidence");
assert(html.includes('"A candidate statement was copied into the editor. Review and edit it, then click Add statement; nothing was recorded automatically."'),
  "UI explains that candidate generation is not automatic scientific acceptance");
console.log("temporal-pattern-editor-ui-test: PASS");
