import type { MifDocument } from "../document/model.js";

/** A read-only, snapshot-scoped projection for a focus+context timeline.
 *  It never infers intent, forced playback, turns, or therapeutic effects.
 */
export interface TimelineSequence {
  readonly id: string;
  readonly label: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly agentId: string | null;
  readonly agentLabel: string;
  readonly attributionStatus: string;
}

export interface TimelineAgent {
  readonly id: string;
  readonly label: string;
  readonly attributionStatus: string;
}

export interface TimelineRelation {
  readonly id: string;
  readonly relationType: string;
  readonly sourceId: string;
  readonly targetId: string;
}

export interface TimelineStatement {
  readonly id: string;
  readonly content: string;
  readonly statementType: string;
  readonly status: string;
  readonly evidenceIds: readonly string[];
  readonly sequenceIds: readonly string[];
}

export interface InteractionTimelineView {
  readonly schemaVersion: "mif-interaction-timeline-0.1";
  readonly documentId: string;
  readonly snapshotId: string;
  readonly extent: Readonly<{ startSeconds: number; endSeconds: number }> | null;
  readonly agents: readonly TimelineAgent[];
  readonly sequences: readonly TimelineSequence[];
  readonly relations: readonly TimelineRelation[];
  readonly statements: readonly TimelineStatement[];
}

const UNKNOWN_ID = "mif:unresolved-producer";
const UNKNOWN_LABEL = "Unresolved producer";

export function projectInteractionTimeline(document: MifDocument, snapshotId: string): InteractionTimelineView {
  const participants = new Map(document.interaction.participants.map(item => [item.id, item]));
  const attributions = new Map<string, typeof document.interaction.participantAttributions[number][]>();
  for (const attribution of document.interaction.participantAttributions) {
    const key = attribution.targetRef.id;
    attributions.set(key, [...(attributions.get(key) ?? []), attribution]);
  }
  const agents = new Map<string, TimelineAgent>();
  const sequences: TimelineSequence[] = [];
  for (const sequence of document.interaction.sequences) {
    const possible = attributions.get(sequence.id) ?? [];
    const single = possible.length === 1 && possible[0]!.participantRefs.length === 1 &&
      possible[0]!.status !== "unknown" ? possible[0] : undefined;
    const participant = single ? participants.get(single.participantRefs[0]!.id) : undefined;
    // Do not invent a producer when attribution is missing, ambiguous, or unresolved.
    const agentId = participant?.id ?? null;
    const agentLabel = participant?.label || (participant ? participant.id : UNKNOWN_LABEL);
    const attributionStatus = participant ? single!.status : "unknown";
    if (!agents.has(agentId ?? UNKNOWN_ID)) agents.set(agentId ?? UNKNOWN_ID,
      Object.freeze({ id: agentId ?? UNKNOWN_ID, label: agentLabel, attributionStatus }));
    const {startSeconds, endSeconds} = sequence.temporalExtent;
    if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || endSeconds < startSeconds) continue;
    sequences.push(Object.freeze({ id: sequence.id, label: sequence.label || sequence.id,
      startSeconds, endSeconds, agentId, agentLabel, attributionStatus }));
  }
  sequences.sort((a, b) => a.startSeconds - b.startSeconds || a.endSeconds - b.endSeconds || a.id.localeCompare(b.id));
  const order = new Map(sequences.map(item => [item.id, item]));
  const relations: TimelineRelation[] = document.interaction.temporalRelations
    .filter(item => order.has(item.sourceRef.id) && order.has(item.targetRef.id))
    .map(item => Object.freeze({ id: item.id, relationType: item.relationType,
      sourceId: item.sourceRef.id, targetId: item.targetRef.id }));
  const relById = new Map(relations.map(item => [item.id, item]));
  const statements: TimelineStatement[] = document.interpretation.claims.map(claim => {
    const ids = [...new Set(document.interpretation.evidenceRelations
      .filter(link => link.claimRef.id === claim.id).map(link => link.evidenceRef.id))];
    const linkedSequenceIds = new Set<string>();
    for (const id of [...ids, ...claim.scopeRefs.map(ref => ref.id)]) {
      if (order.has(id)) linkedSequenceIds.add(id);
      const relation = relById.get(id);
      if (relation) { linkedSequenceIds.add(relation.sourceId); linkedSequenceIds.add(relation.targetId); }
    }
    return Object.freeze({ id: claim.id, content: claim.content,
      statementType: claim.statementType || "unspecified", status: claim.status,
      evidenceIds: Object.freeze(ids), sequenceIds: Object.freeze([...linkedSequenceIds]) });
  });
  const earliest = sequences.length ? sequences[0]!.startSeconds : 0;
  const latest = sequences.reduce((max, item) => Math.max(max, item.endSeconds), earliest);
  return Object.freeze({ schemaVersion: "mif-interaction-timeline-0.1", documentId: document.id, snapshotId,
    extent: sequences.length ? Object.freeze({startSeconds: earliest, endSeconds: latest}) : null,
    agents: Object.freeze([...agents.values()]), sequences: Object.freeze(sequences),
    relations: Object.freeze(relations), statements: Object.freeze(statements) });
}
