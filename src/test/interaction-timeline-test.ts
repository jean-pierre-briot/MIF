import { SequentialIdFactory } from "../core/id.js";
import { buildTemporalPatternFixture } from "../examples/temporal-pattern-fixture.js";
import { mergeInterpretationDraft, type InterpretationDraft } from "../interpretation/draft.js";
import { projectInteractionTimeline } from "../workspace/interaction-timeline.js";
import { assert, assertEqual } from "./assert.js";

const doc = buildTemporalPatternFixture();
const baseline = projectInteractionTimeline(doc, "sha256:test-fixture");
assertEqual(baseline.schemaVersion, "mif-interaction-timeline-0.1", "timeline declares its schema");
assertEqual(baseline.snapshotId, "sha256:test-fixture", "timeline is pinned to a specific snapshot");
assertEqual(baseline.sequences.length, 4, "timeline projects all four recorded sequences");
assertEqual(baseline.relations.map(r => r.relationType).join(","), "before,overlaps,before", "no extra relations are invented");
assertEqual(baseline.agents.length, 2, "distinct producers are shown on their own lanes");
assertEqual(baseline.extent?.startSeconds, 79.4125, "entire session extent starts with earliest sequence");
assertEqual(baseline.extent?.endSeconds, 107.26354166666667, "entire session ends with last sequence");
assertEqual(baseline.statements.length, 0, "no interpretations are invented for an uninterpreted archive");
assert(baseline.sequences.every(item => item.attributionStatus !== "unknown"), "source-grounded agent attributions are preserved");

const relationIds = doc.interaction.temporalRelations.map(item => item.id);
const draft: InterpretationDraft = {
  schemaVersion: "mif-interpretation-draft-0.1", mifDocumentId: doc.id,
  interactionSessionId: doc.interaction.sessions[0]!.id, exportedAt: "2026-10-23T19:10:00.000Z",
  annotations: [{ id: "test-hypothesis", createdAt: "2026-10-23T19:10:00.000Z", authorLabel: "researcher",
    perspective: "researcher", statementType: "hypothesis", claimContent: "Possible musical response, not demonstrated",
    claimStatus: "proposed", evidenceRelationType: "contextualises", evidenceIds: relationIds }]
};
const reviewed = mergeInterpretationDraft(doc, draft, { idFactory: new SequentialIdFactory("timeline-test"),
  now: () => "2026-10-23T19:10:00.000Z" }).document;
const after = projectInteractionTimeline(reviewed, "sha256:reviewed-fixture");
assertEqual(after.statements.length, 1, "recorded Claim can be annotated in the focused View");
assertEqual(after.statements[0]?.statementType, "hypothesis", "hypothesis remains typed");
assertEqual(after.statements[0]?.status, "proposed", "provisional status is not upgraded by projection");
assertEqual(after.statements[0]?.evidenceIds.length, 3, "all linked evidence references are preserved");
assertEqual(after.statements[0]?.sequenceIds.length, 4, "three relations refer to four distinct sequence IDs");
assertEqual(baseline.statements.length, 0, "older snapshot projection cannot gain the new Claim retroactively");
const unknown = projectInteractionTimeline(buildTemporalPatternFixture({ unknownProducers: true }), "sha256:unknown");
assert(unknown.sequences.some(item => item.agentId === null && item.attributionStatus === "unknown"),
  "unknown producers are not assigned invented identities");
assert(unknown.agents.some(item => item.label === "Unresolved producer"), "unknown contributions use a separate lane");
console.log("interaction-timeline-test: PASS");
