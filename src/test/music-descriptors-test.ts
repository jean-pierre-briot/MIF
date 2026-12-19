import { temporalExtent } from "../core/model.js";
import type { ObservedMusicalEvent } from "../observation/model.js";
import {
  chromaDistribution,
  chromaEntropy,
  cosineSimilarity,
  durationDistribution,
  jensenShannonDivergence,
  pitchIntervalEntropy,
  positiveIoiDistribution
} from "../analysis/services/music-descriptors.js";
import { assert, assertEqual } from "./assert.js";

const events: readonly ObservedMusicalEvent[] = Object.freeze([
  Object.freeze({ id: "e1", entityType: "mif:ObservedMusicalEvent", sourceRef: { id: "s", entityType: "mif:Source" as const }, temporalExtent: temporalExtent(0, 0.25), pitch: 60, velocity: 80 }),
  Object.freeze({ id: "e2", entityType: "mif:ObservedMusicalEvent", sourceRef: { id: "s", entityType: "mif:Source" as const }, temporalExtent: temporalExtent(0, 0.5), pitch: 64, velocity: 90 }),
  Object.freeze({ id: "e3", entityType: "mif:ObservedMusicalEvent", sourceRef: { id: "s", entityType: "mif:Source" as const }, temporalExtent: temporalExtent(0.5, 1.0), pitch: 67, velocity: 100 })
]);

const chroma = chromaDistribution(events);
assertEqual(chroma.sampleSize, 3, "chroma sample size");
assertEqual(chroma.entries.length, 12, "twelve chroma categories");
assert(Math.abs(chroma.entries.reduce((sum, item) => sum + item.value, 0) - 1) < 1e-12, "chroma distribution normalized");
assertEqual(durationDistribution(events).entries.length, 8, "duration bins");
assertEqual(positiveIoiDistribution(events).sampleSize, 1, "simultaneous onsets excluded from positive IOI sequence");
assert(chromaEntropy(events).value !== null, "chroma entropy available");
assert(pitchIntervalEntropy(events).value !== null, "interval entropy available");
assertEqual(cosineSimilarity([1, 0], [1, 0]), 1, "identical cosine profiles");
assertEqual(jensenShannonDivergence([1, 0], [1, 0]), 0, "identical JS profiles");
console.log("music-descriptors-test: PASS");
