import type { MifDocument } from "../../document/model.js";
import type { ObservedMusicalEvent } from "../../observation/model.js";
import { continuousSessionEvents, type AttributedEvents } from "./continuous-events.js";

export interface OverlapEntry {
  readonly timeSeconds: number;
  readonly enteringParticipantId: string;
  readonly enteringParticipantLabel: string;
  readonly heldParticipantId: string;
  readonly heldParticipantLabel: string;
  readonly ownNotesAlreadyHeld: boolean;
  readonly attackEventIds: readonly string[];
  readonly heldEventIds: readonly string[];
  readonly longestRemainingHeldSeconds: number;
}
export interface OverlapEntryProjection {
  readonly method: "mif-overlap-entries-0.1";
  readonly status: "available" | "not-applicable";
  readonly entries: readonly OverlapEntry[];
  readonly limitations: string;
}
type TaggedEvent = { actor: AttributedEvents; event: ObservedMusicalEvent };

/** A directional note-on observation, not an inferred turn interruption.
 * Strict half-open MIDI note extents: older onset < attack < older note end.
 * Equal-time note-ons never create direction by arbitrary tie-breaking.
 */
export function crossActorOnsets(actors: readonly AttributedEvents[]): readonly OverlapEntry[] {
  const events: TaggedEvent[] = actors.flatMap(actor => actor.events.map(event => ({ actor, event })));
  events.sort((a,b) => a.event.temporalExtent.startSeconds - b.event.temporalExtent.startSeconds);
  let active: TaggedEvent[] = [];
  const entries: OverlapEntry[] = [];
  for (let index=0; index<events.length;) {
    const time = events[index]!.event.temporalExtent.startSeconds;
    let end = index+1;
    while (end < events.length && events[end]!.event.temporalExtent.startSeconds === time) end++;
    const group = events.slice(index,end);
    active = active.filter(item => item.event.temporalExtent.endSeconds > time);
    const attacks = new Map<string,TaggedEvent[]>();
    const held = new Map<string,TaggedEvent[]>();
    for (const [items,map] of [[group,attacks],[active,held]] as const) {
      for (const item of items) {
        const list=map.get(item.actor.participantId) ?? [];
        list.push(item); map.set(item.actor.participantId,list);
      }
    }
    for (const [attackingId, attacking] of attacks) for (const [heldId, holding] of held) {
      if (attackingId === heldId) continue;
      entries.push(Object.freeze({
        timeSeconds: time,
        enteringParticipantId: attackingId, enteringParticipantLabel: attacking[0]!.actor.participantLabel,
        heldParticipantId: heldId, heldParticipantLabel: holding[0]!.actor.participantLabel,
        ownNotesAlreadyHeld: held.has(attackingId),
        attackEventIds: Object.freeze(attacking.map(item=>item.event.id)),
        heldEventIds: Object.freeze(holding.map(item=>item.event.id)),
        longestRemainingHeldSeconds: holding.reduce((remaining,item)=>Math.max(remaining,item.event.temporalExtent.endSeconds-time),0)
      }));
    }
    active.push(...group.filter(item=>item.event.temporalExtent.endSeconds>time));
    index=end;
  }
  return Object.freeze(entries);
}
export function projectOverlapEntries(document: MifDocument, sessionId: string): OverlapEntryProjection {
  const {continuous,actors}=continuousSessionEvents(document,sessionId);
  return Object.freeze({
    method:"mif-overlap-entries-0.1",
    status:continuous?"available":"not-applicable",
    entries:continuous?crossActorOnsets(actors):[],
    limitations: "Directional recorded note attacks while another participant has an older unreleased MIDI note. Equal-time attacks are not ordered. Does not reconstruct sustain acoustics, intent, requests, generation latency or playback interruption; concatenated phrase archives are not applicable."
  });
}
