import type { MifDocument } from "../../document/model.js";
import type { InteractionSequence } from "../../interaction/model.js";
import type { ObservedMusicalEvent } from "../../observation/model.js";

export function eventsForInteractionSequence(
  document: MifDocument,
  sequence: InteractionSequence
): readonly ObservedMusicalEvent[] {
  const segmentIds = new Set(sequence.sourceSegmentRefs.map(reference => reference.id));
  const eventIds = new Set(
    document.observation.segments
      .filter(segment => segmentIds.has(segment.id))
      .flatMap(segment => segment.eventRefs.map(reference => reference.id))
  );
  return Object.freeze(
    document.observation.events
      .filter(event => eventIds.has(event.id))
      .sort((left, right) => left.temporalExtent.startSeconds - right.temporalExtent.startSeconds)
  );
}
