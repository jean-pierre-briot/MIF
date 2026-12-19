import type { MifDocument } from "../../document/model.js";
import type { ObservedMusicalEvent } from "../../observation/model.js";
import { continuousSessionEvents } from "./continuous-events.js";
import { eventsForInteractionSequence } from "./sequence-events.js";
import { orderedPitches, lcsAndLongestRun, MAX_SEQUENCE_COMPARISON_CELLS } from "./sequence-similarity.js";
import { cosineSimilarity } from "./music-descriptors.js";

export const REFERENCE_WINDOW_RULE = Object.freeze({
  version: "0.1.0",
  contributionCounts: [1, 3, 5] as const,
  seconds: [10, 30] as const,
  maximumRows: 2500,
  maximumEvidenceReferences: 300_000,
  maximumTotalComparisonCells: 20_000_000
});
type WindowId = "last-1" | "last-3" | "last-5" | "seconds-10" | "seconds-30";
export interface ReferenceContribution {
  readonly sequenceId: string;
  readonly participantId: string;
  readonly order: number;
  readonly events: readonly ObservedMusicalEvent[];
}
export interface ReferenceWindowRow {
  readonly targetParticipantId: string;
  readonly referenceParticipantId: string;
  readonly targetSequenceId: string;
  readonly targetTurn: number;
  readonly targetOrder: number;
  readonly windowId: WindowId;
  readonly referenceSequenceIds: readonly string[];
  readonly referenceEventIds: readonly string[];
  readonly targetEventIds: readonly string[];
  readonly referenceNoteCount: number;
  readonly targetNoteCount: number;
  readonly chromaCosine: number | null;
  readonly pitchLcsCoverage: number | null;
  readonly bestWithinContributionCoverage: number | null;
  readonly status: "available" | "no-prior-material" | "comparison-budget";
}
export interface ReferenceWindowProjection {
  readonly rule: typeof REFERENCE_WINDOW_RULE;
  readonly continuous: boolean;
  readonly status: "available" | "row-limit";
  readonly participants: readonly { participantId: string; participantLabel: string }[];
  readonly rows: readonly ReferenceWindowRow[];
  readonly limitations: string;
}

function chroma(pitches: readonly number[]): number[] {
  const a = Array<number>(12).fill(0);
  for (const pitch of pitches) a[((pitch % 12) + 12) % 12]!++;
  return a;
}
function first(events: readonly ObservedMusicalEvent[]): number {
  return events.reduce((t, event) => Math.min(t, event.temporalExtent.startSeconds), Infinity);
}
function deduplicate(events: readonly ObservedMusicalEvent[]): ObservedMusicalEvent[] {
  return [...new Map(events.map(event => [event.id, event])).values()];
}

/** Ordered historical material, never future or simultaneous attacks in a continuous trace.
 * A time window uses [targetStart - seconds, targetStart). Archive windows use only file order.
 * No contiguous motif is allowed to straddle distinct reconstructed contributions. */
export function compareReferenceWindows(
  contributions: readonly ReferenceContribution[],
  participants: ReferenceWindowProjection["participants"], continuous: boolean
): ReferenceWindowProjection {
  const rule = REFERENCE_WINDOW_RULE;
  const base = {
    rule, continuous, participants,
    limitations: "Target = one reconstructed contribution. Last-N uses up to N prior contributions (possibly partial); time windows use prior note onsets. LCS is ordered exact-pitch target coverage, not proof of copying or intention; larger histories have more matching opportunities. Best contiguous coverage is within one reference contribution only. Simultaneous pitches are ordered ascending; no voice matching. Archive time is synthetic: only order-based windows are offered."
  };
  const sorted = [...contributions].filter(item => item.events.length > 0)
    .sort((a,b) => continuous ? first(a.events)-first(b.events) || a.order-b.order : a.order-b.order);
  const windows = [
    ...rule.contributionCounts.map(n => ({ id: `last-${n}` as WindowId, count: n, seconds: 0 })),
    ...(continuous ? rule.seconds.map(n => ({ id: `seconds-${n}` as WindowId, count: 0, seconds: n })) : [])
  ];
  if (sorted.length * participants.length * windows.length > rule.maximumRows) return { ...base, status:"row-limit", rows:[] };
  let budget = rule.maximumTotalComparisonCells;
  let evidenceCount = 0;
  const turns = new Map<string, number>();
  const rows: ReferenceWindowRow[] = [];
  for (const target of sorted) {
    const turn = (turns.get(target.participantId) ?? 0) + 1;
    turns.set(target.participantId,turn);
    const cutoff = first(target.events);
    const targetEvents = deduplicate(target.events);
    const b = orderedPitches(targetEvents);
    for (const actor of participants) {
      const prior = sorted.filter(ref => ref.participantId === actor.participantId && ref.sequenceId !== target.sequenceId
        && (continuous ? first(ref.events) < cutoff : ref.order < target.order));
      for (const window of windows) {
        const parts = (window.count ? prior.slice(-window.count) : prior).map(ref => ({
          sequenceId: ref.sequenceId,
          events: deduplicate(ref.events.filter(event => !continuous || (
            event.temporalExtent.startSeconds < cutoff && (!window.seconds || event.temporalExtent.startSeconds >= cutoff-window.seconds))))
        })).filter(part => part.events.length > 0);
        const refs = deduplicate(parts.flatMap(part => part.events));
        evidenceCount += refs.length + targetEvents.length;
        if (evidenceCount > rule.maximumEvidenceReferences) return { ...base, status:"row-limit", rows:[] };
        const a = continuous ? orderedPitches(refs) : orderedPitchesInContributionOrder(parts);
        const cells = a.length*b.length + parts.reduce((n,p) => n + p.events.length*b.length,0);
        const allowed = a.length*b.length <= MAX_SEQUENCE_COMPARISON_CELLS && cells <= budget;
        let lcs: number | null = null, contiguous: number | null = null;
        if (a.length && allowed) {
          budget -= cells;
          lcs = lcsAndLongestRun(a,b)?.lcs ?? null;
          contiguous = Math.max(...parts.map(part => lcsAndLongestRun(orderedPitches(part.events),b)?.contiguous ?? 0));
        }
        rows.push({
          targetParticipantId: target.participantId, referenceParticipantId: actor.participantId,
          targetSequenceId: target.sequenceId, targetTurn: turn, targetOrder: target.order, windowId: window.id,
          referenceSequenceIds: parts.map(part => part.sequenceId), referenceEventIds: refs.map(e => e.id),
          targetEventIds: targetEvents.map(e => e.id), referenceNoteCount: a.length, targetNoteCount: b.length,
          chromaCosine: a.length ? cosineSimilarity(chroma(a),chroma(b)) : null,
          pitchLcsCoverage: lcs === null ? null : lcs/b.length,
          bestWithinContributionCoverage: contiguous === null ? null : contiguous/b.length,
          status: !a.length ? "no-prior-material" : allowed ? "available" : "comparison-budget"
        });
      }
    }
  }
  return { ...base, status:"available", rows };
}
function orderedPitchesInContributionOrder(parts: readonly {events:readonly ObservedMusicalEvent[]}[]): number[] {
  const seen = new Set<string>();
  return parts.flatMap(part => orderedPitches(part.events.filter(e => {
    if (seen.has(e.id)) return false; seen.add(e.id); return true;
  })));
}

export function projectReferenceWindows(document: MifDocument, sessionId: string): ReferenceWindowProjection {
  const { continuous, actors } = continuousSessionEvents(document, sessionId);
  const participants = actors.map(({participantId,participantLabel})=>({participantId,participantLabel}));
  const session = document.interaction.sessions.find(item => item.id === sessionId);
  const attributionIds = new Set(session?.participantAttributionRefs.map(ref=>ref.id) ?? []);
  const attribution = new Map<string, Set<string>>();
  for (const a of document.interaction.participantAttributions) {
    if (!attributionIds.has(a.id)) continue;
    const ids=attribution.get(a.targetRef.id) ?? new Set<string>();
    for (const ref of a.participantRefs) ids.add(ref.id);
    attribution.set(a.targetRef.id,ids);
  }
  const contributions = document.interaction.sequences.filter(seq=>seq.interactionSessionRef.id===sessionId)
    .flatMap((seq,index) => {
      const ids=attribution.get(seq.id);
      if (ids?.size !== 1) return [];
      return [{sequenceId:seq.id, participantId:[...ids][0]!, order:seq.order ?? index+1, events:eventsForInteractionSequence(document,seq)}];
    });
  return compareReferenceWindows(contributions,participants,continuous);
}
