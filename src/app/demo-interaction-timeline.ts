import { buildTemporalPatternFixture } from "../examples/temporal-pattern-fixture.js";
import { projectInteractionTimeline } from "../workspace/interaction-timeline.js";

const doc = buildTemporalPatternFixture();
const timeline = projectInteractionTimeline(doc, "sha256:synthetic-example");
const relations = timeline.relations;
const selected = new Set<string>();
for (const relation of relations) { selected.add(relation.sourceId); selected.add(relation.targetId); }
console.log(JSON.stringify({
  method: "Read-only focus + context timeline projection (no inference)",
  fullSessionExtent: timeline.extent,
  agentLanes: timeline.agents,
  totalSequences: timeline.sequences.length,
  selectedTemporalRelations: relations,
  focusedSequences: timeline.sequences.filter(sequence => selected.has(sequence.id)),
  note: "No automatic statement is presented as confirmed; forced-play and intent are not inferred."
}, null, 2));
