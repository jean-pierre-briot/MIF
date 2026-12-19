import type { ObservedMusicalEvent } from "../../observation/model.js";
import { cosineSimilarity } from "./music-descriptors.js";

/** Bounds quadratic comparisons; a skipped comparison is unavailable, not zero. */
export const MAX_SEQUENCE_COMPARISON_CELLS = 4_000_000;

export const sequenceComparisonKeys = [
  "referenceNoteCount", "targetNoteCount", "observedChromaSimilarityCosine", "pitchLcsLength",
  "pitchLcsCoverage", "pitchContiguousCoverage", "intervalLcsCoverage"
] as const;
export type SequenceComparisonKey = typeof sequenceComparisonKeys[number];

/** Include only material beginning strictly before the target's first onset.
 * Simultaneous notes use ascending pitch to give a reproducible linearization.
 * This is a pitch-only first approximation, not polyphonic voice matching. */
export function orderedPitches(events: readonly ObservedMusicalEvent[], before = Infinity): number[] {
  return [...events].filter(event => event.temporalExtent.startSeconds < before)
    .sort((a, b) => a.temporalExtent.startSeconds - b.temporalExtent.startSeconds || a.pitch - b.pitch)
    .map(event => event.pitch);
}

export function lcsAndLongestRun(a: readonly number[], b: readonly number[]): { lcs: number; contiguous: number } | null {
  if (a.length === 0 || b.length === 0 || a.length * b.length > MAX_SEQUENCE_COMPARISON_CELLS) return null;
  // Use the shorter sequence for the row; O(min(m,n)) memory.
  const [rows, cols] = a.length >= b.length ? [a, b] : [b, a];
  const lcs = new Uint32Array(cols.length + 1);
  const run = new Uint32Array(cols.length + 1);
  let contiguous = 0;
  for (const value of rows) {
    let diagonal = 0;
    let runDiagonal = 0;
    for (let j = 1; j <= cols.length; j += 1) {
      const old = lcs[j]!;
      const oldRun = run[j]!;
      if (value === cols[j - 1]) {
        lcs[j] = diagonal + 1;
        run[j] = runDiagonal + 1;
        contiguous = Math.max(contiguous, run[j]!);
      } else {
        lcs[j] = Math.max(lcs[j - 1]!, old);
        run[j] = 0;
      }
      diagonal = old;
      runDiagonal = oldRun;
    }
  }
  return { lcs: lcs[cols.length]!, contiguous };
}

function intervals(pitches: readonly number[]): number[] {
  return pitches.slice(1).map((pitch, index) => pitch - pitches[index]!);
}

function chroma(pitches: readonly number[]): number[] {
  const counts = Array<number>(12).fill(0);
  for (const pitch of pitches) counts[((pitch % 12) + 12) % 12]! += 1;
  return counts;
}

export function compareSequenceMaterial(
  reference: readonly ObservedMusicalEvent[], target: readonly ObservedMusicalEvent[]
): Readonly<Record<SequenceComparisonKey, number | null>> {
  const cutoff = target.reduce((start, event) => Math.min(start, event.temporalExtent.startSeconds), Infinity);
  const a = orderedPitches(reference, cutoff);
  const b = orderedPitches(target);
  const match = lcsAndLongestRun(a, b);
  const ai = intervals(a), bi = intervals(b);
  const intervalMatch = lcsAndLongestRun(ai, bi);
  return Object.freeze({
    referenceNoteCount: b.length ? a.length : null,
    targetNoteCount: b.length,
    observedChromaSimilarityCosine: a.length && b.length ? cosineSimilarity(chroma(a), chroma(b)) : null,
    pitchLcsLength: match?.lcs ?? null,
    pitchLcsCoverage: match ? match.lcs / b.length : null,
    pitchContiguousCoverage: match ? match.contiguous / b.length : null,
    intervalLcsCoverage: intervalMatch ? intervalMatch.lcs / bi.length : null
  });
}
