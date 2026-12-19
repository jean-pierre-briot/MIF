import type { MifDocument } from "../../document/model.js";
import type { ObservedMusicalEvent } from "../../observation/model.js";
import { continuousSessionEvents } from "../services/continuous-events.js";

export const ONSET_REGIME_RULE = Object.freeze({
  id: "mif-regime:two-phase-onset-spacing",
  version: "0.1.0",
  minimumIoisPerPhase: 5,
  minimumMedianRatio: 2.5,
  minimumDispersionReduction: 0.25,
  minimumDirectionalFraction: 0.70,
  maximumOnsets: 512
});

interface Onset {
  readonly seconds: number;
  readonly eventIds: readonly string[];
}
export interface OnsetRegimePhase {
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly onsetCount: number;
  readonly medianIoiSeconds: number;
  readonly evidenceEventIds: readonly string[];
}
export interface OnsetRegimeAssessment {
  readonly participantId: string;
  readonly participantLabel: string;
  readonly status: "candidate" | "no-clear-transition" | "insufficient-data" | "not-applicable";
  readonly reason: string;
  readonly onsetCount: number;
  readonly rule: typeof ONSET_REGIME_RULE;
  readonly direction?: "closer-onsets" | "more-spaced-onsets";
  readonly before?: OnsetRegimePhase;
  readonly after?: OnsetRegimePhase;
  readonly medianRatio?: number;
  readonly dispersionReduction?: number;
  readonly boundaryEventIds?: readonly string[];
}

function median(values: readonly number[]): number {
  const a = [...values].sort((x,y) => x-y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid]! : (a[mid - 1]! + a[mid]!) / 2;
}
function l1(values: readonly number[]): number {
  const middle = median(values);
  return values.reduce((sum, value) => sum + Math.abs(value - middle), 0);
}
function groupOnsets(events: readonly ObservedMusicalEvent[]): Onset[] {
  const map = new Map<number, Set<string>>();
  for (const event of events) {
    const time = event.temporalExtent.startSeconds;
    if (!Number.isFinite(time)) continue;
    const ids = map.get(time) ?? new Set<string>();
    ids.add(event.id); map.set(time, ids);
  }
  return [...map].sort((a,b) => a[0] - b[0]).map(([seconds, ids]) => ({ seconds, eventIds: Object.freeze([...ids].sort()) }));
}
function phase(onsets: readonly Onset[], intervalMedian: number): OnsetRegimePhase {
  return Object.freeze({
    startSeconds: onsets[0]!.seconds, endSeconds: onsets[onsets.length - 1]!.seconds,
    onsetCount: onsets.length, medianIoiSeconds: intervalMedian,
    evidenceEventIds: Object.freeze(onsets.flatMap(point => point.eventIds))
  });
}

/** Exploratory two-phase split; no intrinsic "good"/"bad" direction or inferred intention.
 * Only actual continuous-session timing is suitable. Search all admissible splits;
 * the bridge IOI is always excluded from both phases and the cost baseline.
 */
export function assessOnsetRegime(participantId: string, participantLabel: string,
  events: readonly ObservedMusicalEvent[], continuous: boolean): OnsetRegimeAssessment {
  const onsets = groupOnsets(events);
  const base = { participantId, participantLabel, onsetCount: onsets.length, rule: ONSET_REGIME_RULE };
  if (!continuous) return { ...base, status: "not-applicable", reason: "Actual session timing is not attested (e.g. concatenated phrase archives)." };
  const rule = ONSET_REGIME_RULE;
  const minimum = rule.minimumIoisPerPhase + 1;
  if (onsets.length < 2 * minimum || onsets.length > rule.maximumOnsets) {
    return { ...base, status: "insufficient-data", reason: `Requires ${2 * minimum}–${rule.maximumOnsets} distinct attacks; no automatic split outside this pilot range.` };
  }
  const iois = onsets.slice(1).map((point,i) => point.seconds - onsets[i]!.seconds);
  let best: { split: number; before: number; after: number; ratio: number; improvement: number } | undefined;
  for (let split = minimum; split <= onsets.length - minimum; split += 1) {
    const before = iois.slice(0, split - 1), after = iois.slice(split);
    const a = median(before), b = median(after);
    const ratio = Math.max(a,b) / Math.min(a,b);
    if (ratio < rule.minimumMedianRatio) continue;
    const direction = Math.sign(a - b);
    const aFraction = before.filter(value => direction * (value - b) > 0).length / before.length;
    const bFraction = after.filter(value => direction * (a - value) > 0).length / after.length;
    if (Math.min(aFraction,bFraction) < rule.minimumDirectionalFraction) continue;
    const beforeLog = before.map(Math.log), afterLog = after.map(Math.log);
    const initial = l1([...beforeLog, ...afterLog]);
    const improvement = initial > 0 ? 1 - (l1(beforeLog) + l1(afterLog)) / initial : 0;
    if (improvement < rule.minimumDispersionReduction) continue;
    if (!best || improvement > best.improvement || (improvement === best.improvement && ratio > best.ratio)) {
      best = { split, before: a, after: b, ratio, improvement };
    }
  }
  if (!best) return { ...base, status: "no-clear-transition", reason: "No split meets the provisional support, median-ratio and dispersion criteria." };
  return Object.freeze({
    ...base, status: "candidate",
    reason: "Exploratory two-phase split; the boundary is an interval, not an inferred event or cause. Criteria are provisional and selection is retrospective.",
    direction: best.after < best.before ? "closer-onsets" : "more-spaced-onsets",
    before: phase(onsets.slice(0, best.split), best.before),
    after: phase(onsets.slice(best.split), best.after),
    medianRatio: best.ratio, dispersionReduction: best.improvement,
    boundaryEventIds: Object.freeze([...onsets[best.split - 1]!.eventIds, ...onsets[best.split]!.eventIds])
  });
}

/** A separate exploratory projection from the observation layer. Does not create Claims. */
export function projectOnsetRegimes(document: MifDocument, sessionId: string): readonly OnsetRegimeAssessment[] {
  const { continuous, actors } = continuousSessionEvents(document, sessionId);
  return Object.freeze(actors.map(actor => assessOnsetRegime(actor.participantId, actor.participantLabel, actor.events, continuous)));
}
