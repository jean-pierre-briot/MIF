import type { MifDocument } from "../../document/model.js";
import type { ObservedMusicalEvent } from "../../observation/model.js";
import { eventsForInteractionSequence } from "./sequence-events.js";

export interface AttributedEvents {
  readonly participantId: string;
  readonly participantLabel: string;
  readonly events: readonly ObservedMusicalEvent[];
}

/** Single-MIDI-file import supplies one actual timeline; phrase archives do not. */
export function continuousSessionEvents(document: MifDocument, sessionId: string): {
  readonly continuous: boolean;
  readonly actors: readonly AttributedEvents[];
} {
  const session = document.interaction.sessions.find(item => item.id === sessionId);
  if (!session) return { continuous: false, actors: [] };
  const reconstruction = document.interaction.reconstructions.find(item => item.id === session.reconstructionRef.id);
  const observationIds = new Set(reconstruction?.observationSessionRefs.map(item => item.id) ?? []);
  const importExecution = document.provenance.executions.find(item => item.executionKind === "import"
    && item.outputRefs.some(ref => observationIds.has(ref.id)));
  const parameters = document.provenance.parameterSets.find(item => item.id === importExecution?.parameterSetRef.id);
  const continuous = observationIds.size === 1 && parameters?.values.some(item => item.name === "trackMappingPolicy") === true;
  const sequenceIds = new Set(session.sequenceRefs.map(ref => ref.id));
  const attributionIds = new Set(session.participantAttributionRefs.map(ref => ref.id));
  const sequences = new Map(document.interaction.sequences.filter(item => sequenceIds.has(item.id)).map(item => [item.id, item]));
  const attributions = document.interaction.participantAttributions.filter(item => attributionIds.has(item.id));
  const actors = session.participantRefs.map(participant => {
    const events = new Map<string, ObservedMusicalEvent>();
    for (const attribution of attributions) {
      if (attribution.participantRefs.length !== 1 || attribution.participantRefs[0]?.id !== participant.id) continue;
      const sequence = sequences.get(attribution.targetRef.id);
      if (!sequence) continue;
      for (const event of eventsForInteractionSequence(document, sequence)) events.set(event.id,event);
    }
    return Object.freeze({
      participantId: participant.id,
      participantLabel: document.interaction.participants.find(item => item.id === participant.id)?.label ?? participant.id,
      events: Object.freeze([...events.values()])
    });
  });
  return { continuous, actors: Object.freeze(actors) };
}
