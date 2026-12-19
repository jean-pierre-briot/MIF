import { buildReferenceSessionDocument } from "../examples/reference-session.js";
import { globalSlope } from "../analysis/services/trajectory-builder.js";
import { assert, equal } from "./assert.js";

const document = buildReferenceSessionDocument();
const countTrajectory = document.investigation.indicatorTrajectories.find(item => item.label === "Player note-count trajectory");
const rangeTrajectory = document.investigation.indicatorTrajectories.find(item => item.label === "Player pitch-range trajectory");
assert(countTrajectory, "note-count trajectory must exist");
assert(rangeTrajectory, "pitch-range trajectory must exist");

equal(countTrajectory.points[0]?.value, 4, "first player contribution note count");
equal(countTrajectory.points[1]?.value, 6, "second player contribution note count");
equal(rangeTrajectory.points[0]?.value, 5, "first player pitch range");
equal(rangeTrajectory.points[1]?.value, 12, "second player pitch range");
assert((globalSlope(countTrajectory) ?? 0) > 0, "note-count trajectory slope must be positive");
assert((globalSlope(rangeTrajectory) ?? 0) > 0, "pitch-range trajectory slope must be positive");

console.log("metric-trajectory-test: PASS");
