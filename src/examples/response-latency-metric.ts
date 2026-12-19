import type { Metric } from "../metrics/metric.js";
import type { MetricContext } from "../metrics/metric-context.js";
import type { MetricDefinition } from "../metrics/metric-definition.js";
import type { MetricResult } from "../metrics/metric-result.js";
import type { DurationValue } from "../metrics/metric-value.js";

export interface ResponseLatencyInput {
  readonly stimulusTime: number;
  readonly responseTime: number;
  readonly timeUnit: "ms";
  readonly stimulusReference: string;
  readonly responseReference: string;
}

export class ResponseLatencyMetric
implements Metric<ResponseLatencyInput, DurationValue> {
  readonly definition: MetricDefinition<DurationValue> = {
    id: "response-latency",
    name: "Response latency",
    description: "Delay between a stimulus and its corresponding response.",
    valueType: "duration"
  };

  evaluate(
    input: ResponseLatencyInput,
    context?: MetricContext
  ): MetricResult<DurationValue> {
    const milliseconds = input.responseTime - input.stimulusTime;

    if (!Number.isFinite(milliseconds) || milliseconds < 0) {
      throw new Error("Response time must be finite and not precede stimulus time.");
    }

    return {
      metricId: this.definition.id,
      value: {
        type: "duration",
        milliseconds
      },
      inputReferences: [input.stimulusReference, input.responseReference],
      computedAt: new Date(),
      provenance: {
        evaluator: "ResponseLatencyMetric",
        evaluatorVersion: "0.3.0",
        ...(context?.parameters === undefined
          ? {}
          : { parameters: context.parameters })
      }
    };
  }
}
