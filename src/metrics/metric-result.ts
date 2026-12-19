import type { MetricValue } from "./metric-value.js";

export interface MetricProvenance {
  readonly evaluator: string;
  readonly evaluatorVersion?: string;
  readonly parameters?: Readonly<Record<string, unknown>>;
  readonly notes?: readonly string[];
}

/** Immutable scientific product of one metric evaluation. */
export interface MetricResult<V extends MetricValue = MetricValue> {
  readonly metricId: string;
  readonly value: V;
  readonly inputReferences: readonly string[];
  readonly computedAt: Date;
  readonly provenance: MetricProvenance;
}
