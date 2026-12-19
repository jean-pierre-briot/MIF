import { readFileSync } from "node:fs";
import { assert } from "./assert.js";

const html = new TextDecoder().decode(readFileSync("web/metrics-report.html"));

assert(html.includes("This is a MIF analysis document, not a metrics-view document"), "analysis documents receive a specific loading error");
assert(html.includes('id="selectionFeedback"'), "selection feedback bar exists");
assert(html.includes('id="quickPlay"'), "quick playback control exists");
assert(html.includes('id="goToReview"'), "linked-listening navigation control exists");
assert(html.includes("A chart click selects evidence only"), "selection semantics are explicit");
assert(html.includes("selected-evidence"), "selected chart or summary is visibly marked");
assert(html.includes('id="knowledgeUseAsEvidence"'), "temporal relation can be selected as a review-draft evidence reference");
assert(html.includes("verifiedRelationId"), "evidence selection is bound to a verified archived relation");
assert(!html.includes('selectionDescription").innerHTML'), "selection label is rendered as text, not interpreted HTML");
console.log("metrics-report-ux-test: PASS");
