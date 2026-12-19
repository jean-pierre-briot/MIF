import type { MetricValue } from "./metric-value.js";

export interface MetricDefinition<V extends MetricValue = MetricValue> {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly valueType: V["type"];
  readonly references?: readonly string[];
}
