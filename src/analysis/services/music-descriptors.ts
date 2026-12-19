import type { ObservedMusicalEvent } from "../../observation/model.js";
import type { DistributionEntry } from "../model.js";
import type { ScalarMetricComputation } from "./metric-runner.js";

export const CHROMA_NAMES = Object.freeze([
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"
] as const);

export const DEFAULT_RHYTHM_BIN_EDGES = Object.freeze([
  0,
  0.0625,
  0.125,
  0.25,
  0.5,
  1,
  2,
  4,
  Number.POSITIVE_INFINITY
]);

export const DEFAULT_RHYTHM_BIN_LABELS = Object.freeze([
  "< 62.5 ms",
  "62.5-125 ms",
  "125-250 ms",
  "250-500 ms",
  "0.5-1 s",
  "1-2 s",
  "2-4 s",
  ">= 4 s"
]);

export interface DistributionMetricComputation {
  readonly entries: readonly DistributionEntry[];
  readonly normalisation: "counts" | "relativeFrequency" | "probability" | "density";
  readonly sampleSize: number;
  readonly availability: "available" | "insufficientData";
}

function scalar(
  value: number | null,
  unit: string | undefined,
  availability: ScalarMetricComputation["availability"]
): ScalarMetricComputation {
  return Object.freeze({ value, ...(unit ? { unit } : {}), availability });
}

function shannonEntropy(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const probability = count / values.length;
    entropy -= probability * Math.log2(probability);
  }
  return entropy;
}

function orderedEvents(events: readonly ObservedMusicalEvent[]): readonly ObservedMusicalEvent[] {
  return Object.freeze([...events].sort((left, right) =>
    left.temporalExtent.startSeconds - right.temporalExtent.startSeconds
    || left.pitch - right.pitch
    || left.id.localeCompare(right.id)
  ));
}

export function durationRange(events: readonly ObservedMusicalEvent[]): ScalarMetricComputation {
  if (events.length === 0) return scalar(null, "seconds", "insufficientData");
  const durations = events.map(event => event.temporalExtent.endSeconds - event.temporalExtent.startSeconds);
  return scalar(Math.max(...durations) - Math.min(...durations), "seconds", "available");
}

export function velocityRange(events: readonly ObservedMusicalEvent[]): ScalarMetricComputation {
  if (events.length === 0) return scalar(null, "MIDI velocity", "insufficientData");
  const velocities = events.map(event => event.velocity);
  return scalar(Math.max(...velocities) - Math.min(...velocities), "MIDI velocity", "available");
}

export function pitchEntropy(events: readonly ObservedMusicalEvent[]): ScalarMetricComputation {
  const value = shannonEntropy(events.map(event => event.pitch));
  return scalar(value, "bits", value === null ? "insufficientData" : "available");
}

export function chromaEntropy(events: readonly ObservedMusicalEvent[]): ScalarMetricComputation {
  const value = shannonEntropy(events.map(event => ((event.pitch % 12) + 12) % 12));
  return scalar(value, "bits", value === null ? "insufficientData" : "available");
}

export function pitchIntervalEntropy(events: readonly ObservedMusicalEvent[]): ScalarMetricComputation {
  const ordered = orderedEvents(events);
  if (ordered.length < 2) return scalar(null, "bits", "insufficientData");
  const intervals: number[] = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (previous && current) intervals.push(current.pitch - previous.pitch);
  }
  const value = shannonEntropy(intervals);
  return scalar(value, "bits", value === null ? "insufficientData" : "available");
}

function relativeEntries(labels: readonly string[], counts: readonly number[]): readonly DistributionEntry[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  return Object.freeze(labels.map((category, index) => Object.freeze({
    category,
    value: total === 0 ? 0 : (counts[index] ?? 0) / total
  })));
}

export function chromaDistribution(events: readonly ObservedMusicalEvent[]): DistributionMetricComputation {
  const durations = new Array<number>(12).fill(0);
  for (const event of events) {
    const chroma = ((event.pitch % 12) + 12) % 12;
    durations[chroma] = (durations[chroma] ?? 0)
      + Math.max(0, event.temporalExtent.endSeconds - event.temporalExtent.startSeconds);
  }
  return Object.freeze({
    entries: relativeEntries(CHROMA_NAMES, durations),
    normalisation: "relativeFrequency",
    sampleSize: events.length,
    availability: events.length === 0 ? "insufficientData" : "available"
  });
}

function binnedDistribution(
  values: readonly number[],
  labels: readonly string[],
  edges: readonly number[]
): DistributionMetricComputation {
  if (edges.length !== labels.length + 1) {
    throw new Error("A binned distribution requires one more edge than label");
  }
  const counts = new Array<number>(labels.length).fill(0);
  for (const value of values) {
    if (!Number.isFinite(value) || value < 0) continue;
    for (let index = 0; index < labels.length; index += 1) {
      const lower = edges[index];
      const upper = edges[index + 1];
      if (lower !== undefined && upper !== undefined && value >= lower && value < upper) {
        counts[index] = (counts[index] ?? 0) + 1;
        break;
      }
    }
  }
  return Object.freeze({
    entries: relativeEntries(labels, counts),
    normalisation: "relativeFrequency",
    sampleSize: values.length,
    availability: values.length === 0 ? "insufficientData" : "available"
  });
}

export function durationDistribution(
  events: readonly ObservedMusicalEvent[],
  labels: readonly string[] = DEFAULT_RHYTHM_BIN_LABELS,
  edges: readonly number[] = DEFAULT_RHYTHM_BIN_EDGES
): DistributionMetricComputation {
  return binnedDistribution(
    events.map(event => event.temporalExtent.endSeconds - event.temporalExtent.startSeconds),
    labels,
    edges
  );
}

export function positiveIoiDistribution(
  events: readonly ObservedMusicalEvent[],
  labels: readonly string[] = DEFAULT_RHYTHM_BIN_LABELS,
  edges: readonly number[] = DEFAULT_RHYTHM_BIN_EDGES,
  epsilon = 1e-6
): DistributionMetricComputation {
  const onsets = orderedEvents(events).map(event => event.temporalExtent.startSeconds);
  const distinct: number[] = [];
  for (const onset of onsets) {
    const previous = distinct[distinct.length - 1];
    if (previous === undefined || onset - previous > epsilon) distinct.push(onset);
  }
  const positiveIois: number[] = [];
  for (let index = 1; index < distinct.length; index += 1) {
    const previous = distinct[index - 1];
    const current = distinct[index];
    if (previous !== undefined && current !== undefined && current - previous > epsilon) {
      positiveIois.push(current - previous);
    }
  }
  return binnedDistribution(positiveIois, labels, edges);
}

export function distributionValues(entries: readonly DistributionEntry[]): readonly number[] {
  return Object.freeze(entries.map(entry => entry.value));
}

function usable(values: readonly number[]): boolean {
  return values.some(value => Number.isFinite(value) && value > 0);
}

export function cosineSimilarity(left: readonly number[], right: readonly number[]): number | null {
  if (left.length !== right.length || !usable(left) || !usable(right)) return null;
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    const leftValue = left[index] ?? 0;
    const rightValue = right[index] ?? 0;
    dot += leftValue * rightValue;
    leftNorm += leftValue * leftValue;
    rightNorm += rightValue * rightValue;
  }
  const denominator = Math.sqrt(leftNorm) * Math.sqrt(rightNorm);
  return denominator > 0 ? dot / denominator : null;
}

function distributionEntropy(values: readonly number[]): number {
  return values.reduce((entropy, value) => value > 0 ? entropy - value * Math.log2(value) : entropy, 0);
}

export function jensenShannonDivergence(left: readonly number[], right: readonly number[]): number | null {
  if (left.length !== right.length || !usable(left) || !usable(right)) return null;
  const midpoint = left.map((value, index) => (value + (right[index] ?? 0)) / 2);
  return distributionEntropy(midpoint)
    - (distributionEntropy(left) + distributionEntropy(right)) / 2;
}
