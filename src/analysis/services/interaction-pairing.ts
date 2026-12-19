import type { InteractionSequence, ParticipantAttribution } from "../../interaction/model.js";

export interface ParticipantSequence {
  readonly sequence: InteractionSequence;
  readonly participantId: string;
  readonly participantTurn: number;
}

export interface DirectionalSequencePair {
  readonly pairingKind: "response" | "followingPartner" | "self";
  readonly reference: ParticipantSequence;
  readonly target: ParticipantSequence;
}

export function participantSequences(
  sequences: readonly InteractionSequence[],
  attributions: readonly ParticipantAttribution[]
): readonly ParticipantSequence[] {
  const participantIdsBySequence = new Map(
    attributions.map(attribution => [
      attribution.targetRef.id,
      attribution.participantRefs.map(reference => reference.id)
    ])
  );
  const counters = new Map<string, number>();
  const result: ParticipantSequence[] = [];
  const ordered = [...sequences].sort((left, right) =>
    (left.order ?? Number.MAX_SAFE_INTEGER) - (right.order ?? Number.MAX_SAFE_INTEGER)
    || left.temporalExtent.startSeconds - right.temporalExtent.startSeconds
  );
  for (const sequence of ordered) {
    const participantId = participantIdsBySequence.get(sequence.id)?.[0];
    if (participantId === undefined) continue;
    const turn = (counters.get(participantId) ?? 0) + 1;
    counters.set(participantId, turn);
    result.push(Object.freeze({ sequence, participantId, participantTurn: turn }));
  }
  return Object.freeze(result);
}

export function directionalPairs(
  sequences: readonly ParticipantSequence[],
  targetParticipantId: string
): readonly DirectionalSequencePair[] {
  const ordered = [...sequences].sort((left, right) =>
    (left.sequence.order ?? Number.MAX_SAFE_INTEGER) - (right.sequence.order ?? Number.MAX_SAFE_INTEGER)
  );
  const pairs: DirectionalSequencePair[] = [];
  for (let index = 0; index < ordered.length; index += 1) {
    const target = ordered[index];
    if (!target || target.participantId !== targetParticipantId) continue;
    for (let previousIndex = index - 1; previousIndex >= 0; previousIndex -= 1) {
      const reference = ordered[previousIndex];
      if (reference && reference.participantId !== targetParticipantId) {
        pairs.push(Object.freeze({ pairingKind: "response", reference, target }));
        break;
      }
    }
    for (let followingIndex = index + 1; followingIndex < ordered.length; followingIndex += 1) {
      const partner = ordered[followingIndex];
      if (partner && partner.participantId !== targetParticipantId) {
        pairs.push(Object.freeze({ pairingKind: "followingPartner", reference: target, target: partner }));
        break;
      }
    }
  }
  return Object.freeze(pairs);
}

/** Compare every producer with its own immediately preceding contribution. */
export function selfPairs(sequences: readonly ParticipantSequence[]): readonly DirectionalSequencePair[] {
  const previous = new Map<string, ParticipantSequence>();
  const pairs: DirectionalSequencePair[] = [];
  for (const target of sequences) {
    const reference = previous.get(target.participantId);
    if (reference) pairs.push(Object.freeze({ pairingKind: "self", reference, target }));
    previous.set(target.participantId, target);
  }
  return Object.freeze(pairs);
}

export function comparisonGroupKey(pair: DirectionalSequencePair): string {
  return pair.pairingKind === "self" ? `self:${pair.target.participantId}` : pair.pairingKind;
}
