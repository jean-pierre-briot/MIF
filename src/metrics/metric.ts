import type { MetricContext } from "./metric-context.js";
import type { MetricDefinition } from "./metric-definition.js";
import type { MetricResult } from "./metric-result.js";
import type { MetricValue } from "./metric-value.js";

export interface Metric<I, V extends MetricValue> {
  readonly definition: MetricDefinition<V>;
  evaluate(input: I, context?: MetricContext): MetricResult<V>;
}
