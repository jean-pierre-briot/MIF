import type { TemporalExtent } from "../../core/model.js";
import type { MifDocument } from "../../document/model.js";
import type { ClaimStatus, EvidenceRelationType } from "../../interpretation/model.js";
import type { InteractionSequence, TemporalRelation } from "../model.js";
import { explainTemporalRelation } from "../services/temporal-relation-explanation.js";

/** A Pattern is a reusable, declarative rule. This prototype does not persist new MIF entities. */
export interface TemporalPatternDefinition {
  readonly id: string;
  readonly version: string;
  readonly label: string;
  readonly sequenceRoles: readonly string[];
  readonly requiredRelations: readonly Readonly<{ from: string; relation: string; to: string }>[];
}

export const BOUNDED_OVERLAP_PATTERN: TemporalPatternDefinition = Object.freeze({
  id: "mif:pattern:before-overlap-before",
  version: "0.1.0",
  label: "Overlap framed by two preceding/following sequences",
  sequenceRoles: Object.freeze(["preceding", "overlapA", "overlapB", "following"]),
  requiredRelations: Object.freeze([
    { from: "preceding", relation: "before", to: "overlapA" },
    { from: "overlapA", relation: "overlaps", to: "overlapB" },
    { from: "overlapB", relation: "before", to: "following" }
  ])
});

export interface CandidateStatement {
  readonly kind: "descriptive-finding" | "hypothesis";
  readonly content: string;
  readonly proposedStatus: ClaimStatus;
  readonly evidenceRelationType: EvidenceRelationType;
  readonly evidenceIds: readonly string[];
  readonly comment: string;
}

export interface SequenceProducer {
  readonly sequenceId: string;
  readonly participantId: string | null;
  readonly participantLabel: string;
  readonly attributionStatus: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
}

/** A recognized Situation is a read-only projection, NOT a new persisted MIF entity. */
export interface RecognizedTemporalSituation {
  readonly id: string;
  readonly patternId: string;
  readonly patternVersion: string;
  readonly sequenceIds: readonly string[];
  readonly evidenceRelationIds: readonly string[];
  readonly extent: TemporalExtent;
  readonly centralOverlapSeconds: number;
  readonly producers: readonly SequenceProducer[];
  readonly centralProducerRelation: "different" | "same" | "unknown";
  readonly explanation: string;
  readonly suggestions: readonly CandidateStatement[];
}

export interface TemporalSituationRecognition {
  readonly schemaVersion: "mif-temporal-situation-recognition-0.1";
  readonly method: "mif:before-overlap-before-recognizer";
  readonly methodVersion: "0.1.0";
  readonly pattern: TemporalPatternDefinition;
  readonly selectedRelationIds: readonly string[];
  readonly evaluatedRelationCount: number;
  readonly situations: readonly RecognizedTemporalSituation[];
  readonly diagnostics: readonly string[];
}

function producerFor(document: MifDocument, sequence: InteractionSequence): SequenceProducer {
  const attributions = document.interaction.participantAttributions.filter(item => item.targetRef.id === sequence.id);
  const timing = { startSeconds: sequence.temporalExtent.startSeconds, endSeconds: sequence.temporalExtent.endSeconds };
  if (attributions.length === 1 && attributions[0]!.participantRefs.length === 1 && attributions[0]!.status !== "unknown") {
    const id = attributions[0]!.participantRefs[0]!.id;
    const participant = document.interaction.participants.find(item => item.id === id);
    if (participant) return Object.freeze({
      sequenceId: sequence.id, ...timing, participantId: id,
      participantLabel: participant.label ?? id, attributionStatus: attributions[0]!.status
    });
  }
  return Object.freeze({ sequenceId: sequence.id, ...timing, participantId: null,
    participantLabel: "Unresolved producer", attributionStatus: "unknown" });
}

function linksByEnd(relations: readonly TemporalRelation[]): Map<string, TemporalRelation[]> {
  const out = new Map<string, TemporalRelation[]>();
  for (const relation of relations) {
    const key = relation.targetRef.id;
    out.set(key, [...(out.get(key) ?? []), relation]);
  }
  return out;
}
function linksByStart(relations: readonly TemporalRelation[]): Map<string, TemporalRelation[]> {
  const out = new Map<string, TemporalRelation[]>();
  for (const relation of relations) {
    const key = relation.sourceRef.id;
    out.set(key, [...(out.get(key) ?? []), relation]);
  }
  return out;
}

/**
 * Side-effect-free Pattern recognition on explicitly recorded TemporalRelations.
 * - Only uniquely replayed, consistent Allen predicates are eligible.
 * - No temporal composition, automatic causal inference, or forced-play detection.
 * - The output can suggest statements for human review, but adds NO Claims to the document.
 * - Caller must anchor this projection to an immutable document snapshot for history.
 */
export function recognizeTemporalSituations(
  document: MifDocument,
  selectedRelationIds?: readonly string[],
  limit = 30
): TemporalSituationRecognition {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("Situation limit must be in 1..100");
  if (selectedRelationIds && selectedRelationIds.length > 40) throw new Error("Select no more than 40 temporal relations");
  const selectedIds = selectedRelationIds === undefined
    ? document.interaction.temporalRelations.map(relation => relation.id)
    : [...new Set(selectedRelationIds)];
  const allById = new Map(document.interaction.temporalRelations.map(item => [item.id, item]));
  const sequences = new Map(document.interaction.sequences.map(item => [item.id, item]));
  const diagnostics: string[] = [];
  const valid: TemporalRelation[] = [];
  for (const id of selectedIds) {
    const relation = allById.get(id);
    if (!relation) { diagnostics.push(`Relation ${id} is absent from this document`); continue; }
    if (relation.sourceRef.entityType !== "mif:InteractionSequence" || relation.targetRef.entityType !== "mif:InteractionSequence" ||
      !sequences.has(relation.sourceRef.id) || !sequences.has(relation.targetRef.id)) {
      diagnostics.push(`Relation ${id} does not connect two resolvable InteractionSequences`); continue;
    }
    const explanation = explainTemporalRelation(document, id);
    if (explanation.outcome !== "consistent") {
      diagnostics.push(`Relation ${id} (${relation.relationType}) was excluded: ${explanation.outcome}`);
      continue;
    }
    valid.push(relation);
  }
  const before = valid.filter(item => item.relationType === "before");
  const overlaps = valid.filter(item => item.relationType === "overlaps");
  const previousFor = linksByEnd(before);
  const nextFor = linksByStart(before);
  const situations: RecognizedTemporalSituation[] = [];
  const seen = new Set<string>();
  outer: for (const middle of overlaps) {
    for (const preceding of previousFor.get(middle.sourceRef.id) ?? []) {
      for (const following of nextFor.get(middle.targetRef.id) ?? []) {
        const ids = [preceding.sourceRef.id, middle.sourceRef.id, middle.targetRef.id, following.targetRef.id];
        if (new Set(ids).size !== 4) continue;
        const segment = ids.map(id => sequences.get(id));
        if (segment.some(item => !item)) continue;
        const [s0, s1, s2, s3] = segment as InteractionSequence[];
        if (s0!.interactionSessionRef.id !== s1!.interactionSessionRef.id ||
          s1!.interactionSessionRef.id !== s2!.interactionSessionRef.id ||
          s2!.interactionSessionRef.id !== s3!.interactionSessionRef.id) continue;
        const sequenceKey = ids.join("|");
        if (seen.has(sequenceKey)) continue;
        seen.add(sequenceKey);
        const overlapSeconds = Math.min(s1!.temporalExtent.endSeconds, s2!.temporalExtent.endSeconds) -
          Math.max(s1!.temporalExtent.startSeconds, s2!.temporalExtent.startSeconds);
        if (overlapSeconds <= 0) continue;
        const relationIds = Object.freeze([preceding.id, middle.id, following.id]);
        const producerBindings = Object.freeze([s0!,s1!,s2!,s3!].map(sequence => producerFor(document, sequence)));
        const a = producerBindings[1]!, b = producerBindings[2]!;
        const producerRelation = a.participantId && b.participantId
          ? a.participantId === b.participantId ? "same" as const : "different" as const
          : "unknown" as const;
        const start = Math.min(...segment.map(item => item!.temporalExtent.startSeconds));
        const end = Math.max(...segment.map(item => item!.temporalExtent.endSeconds));
        const explanation = "The three archived Allen relations were independently replayed as consistent: " +
          "preceding before overlapA; overlapA overlaps overlapB; overlapB before following. " +
          "This is a temporal configuration, not evidence of intentional response or forced playback.";
        const fmt = (value: number) => value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
        const suggestions: CandidateStatement[] = [
          Object.freeze({
            kind: "descriptive-finding", proposedStatus: "proposed", evidenceRelationType: "supports",
            evidenceIds: relationIds,
            content: `Four recorded sequences exhibit a before–overlaps–before pattern; the central overlap lasts ${fmt(overlapSeconds)} s.`,
            comment: `Automatically suggested by ${BOUNDED_OVERLAP_PATTERN.id} v${BOUNDED_OVERLAP_PATTERN.version}. ${explanation} Review before acceptance.`
          }),
          Object.freeze({
            kind: "hypothesis", proposedStatus: "proposed", evidenceRelationType: "contextualises",
            evidenceIds: relationIds,
            content: "The central overlap may reflect an interactional response or musical exchange between the contributions.",
            comment: "Alternative explanation to examine: temporal overlap alone does not establish agency, direction of influence or intention."
          }),
          Object.freeze({
            kind: "hypothesis", proposedStatus: "proposed", evidenceRelationType: "contextualises",
            evidenceIds: relationIds,
            content: "The central overlap may instead reflect independently timed activity, reconstruction boundaries or a controlled intervention.",
            comment: "Alternative explanation to examine, not inferred from MIDI alone. A forced-play command needs independent evidence."
          })
        ];
        situations.push(Object.freeze({
          id: `candidate-situation:${s0!.id}|${s1!.id}|${s2!.id}|${s3!.id}`,
          patternId: BOUNDED_OVERLAP_PATTERN.id,
          patternVersion: BOUNDED_OVERLAP_PATTERN.version,
          sequenceIds: Object.freeze(ids), evidenceRelationIds: relationIds,
          extent: Object.freeze({ startSeconds: start, endSeconds: end }),
          centralOverlapSeconds: overlapSeconds, producers: producerBindings,
          centralProducerRelation: producerRelation, explanation,
          suggestions: Object.freeze(suggestions)
        }));
        if (situations.length >= limit) {
          diagnostics.push(`Result limited to ${limit} matched configurations`);
          break outer;
        }
      }
    }
  }
  return Object.freeze({
    schemaVersion: "mif-temporal-situation-recognition-0.1", method: "mif:before-overlap-before-recognizer",
    methodVersion: "0.1.0", pattern: BOUNDED_OVERLAP_PATTERN,
    selectedRelationIds: Object.freeze(selectedIds), evaluatedRelationCount: valid.length,
    situations: Object.freeze(situations), diagnostics: Object.freeze(diagnostics)
  });
}
