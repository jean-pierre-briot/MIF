import type { ScalarMetricComputation } from "./metric-runner.js";
import type { ObservedMusicalEvent } from "../../observation/model.js";

export function noteCount(events: readonly ObservedMusicalEvent[]): ScalarMetricComputation {
  return Object.freeze({ value: events.length, unit: "notes", availability: "available" });
}

export function pitchRange(events: readonly ObservedMusicalEvent[]): ScalarMetricComputation {
  if (events.length === 0) {
    return Object.freeze({ value: null, unit: "semitones", availability: "insufficientData" });
  }
  const pitches = events.map(event => event.pitch);
  return Object.freeze({
    value: Math.max(...pitches) - Math.min(...pitches),
    unit: "semitones",
    availability: "available"
  });
}
