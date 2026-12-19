import type { InteractionSequence, ParticipantAttribution } from "../interaction/model.js";
import { directionalPairs, participantSequences } from "../analysis/services/interaction-pairing.js";
import { temporalExtent } from "../core/model.js";
import { assertEqual } from "./assert.js";

const sessionRef = { id: "session", entityType: "mif:InteractionSession" as const };
const sequences: readonly InteractionSequence[] = Object.freeze([
  Object.freeze({ id: "q1", entityType: "mif:InteractionSequence", interactionSessionRef: sessionRef, sourceSegmentRefs: Object.freeze([{ id: "s1", entityType: "mif:Segment" as const }]), temporalExtent: temporalExtent(0, 1), order: 1 }),
  Object.freeze({ id: "q2", entityType: "mif:InteractionSequence", interactionSessionRef: sessionRef, sourceSegmentRefs: Object.freeze([{ id: "s2", entityType: "mif:Segment" as const }]), temporalExtent: temporalExtent(1.2, 2), order: 2 }),
  Object.freeze({ id: "q3", entityType: "mif:InteractionSequence", interactionSessionRef: sessionRef, sourceSegmentRefs: Object.freeze([{ id: "s3", entityType: "mif:Segment" as const }]), temporalExtent: temporalExtent(2.3, 3), order: 3 }),
  Object.freeze({ id: "q4", entityType: "mif:InteractionSequence", interactionSessionRef: sessionRef, sourceSegmentRefs: Object.freeze([{ id: "s4", entityType: "mif:Segment" as const }]), temporalExtent: temporalExtent(3.2, 4), order: 4 })
]);
const attributions: readonly ParticipantAttribution[] = Object.freeze(sequences.map((sequence, index) => Object.freeze({
  id: `a${index + 1}`,
  entityType: "mif:ParticipantAttribution" as const,
  targetRef: { id: sequence.id, entityType: "mif:InteractionSequence" as const },
  participantRefs: Object.freeze([{ id: index % 2 === 0 ? "player" : "partner", entityType: "mif:Participant" as const }]),
  status: "inferred" as const,
  detectionMethod: "test",
  supportingRefs: Object.freeze([])
})));
const attributed = participantSequences(sequences, attributions);
const pairs = directionalPairs(attributed, "player");
assertEqual(attributed[2]?.participantTurn, 2, "participant-local turn numbering");
assertEqual(pairs.filter(pair => pair.pairingKind === "response").length, 1, "first player contribution has no preceding partner");
assertEqual(pairs.filter(pair => pair.pairingKind === "followingPartner").length, 2, "both player contributions have a following partner");
assertEqual(pairs.find(pair => pair.pairingKind === "response")?.reference.sequence.id, "q2", "closest preceding partner selected");
console.log("interaction-pairing-test: PASS");
