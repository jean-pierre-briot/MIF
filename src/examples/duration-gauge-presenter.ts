import type { MetricResult } from "../metrics/metric-result.js";
import type { DurationValue } from "../metrics/metric-value.js";
import type { MetricResultPresenter } from "../presentation/metric-result-presenter.js";
import type { GaugePresentationModel } from "../presentation/presentation-model.js";

export class DurationGaugePresenter
implements MetricResultPresenter<DurationValue, GaugePresentationModel> {
  readonly presentationType = "gauge" as const;

  constructor(
    private readonly minimum = 0,
    private readonly maximum = 1000
  ) {
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum) || maximum <= minimum) {
      throw new Error("Gauge maximum must be finite and greater than minimum.");
    }
  }

  supports(result: MetricResult): result is MetricResult<DurationValue> {
    return result.value.type === "duration";
  }

  present(result: MetricResult<DurationValue>): GaugePresentationModel {
    return {
      type: "gauge",
      label: humanizeMetricId(result.metricId),
      value: result.value.milliseconds,
      minimum: this.minimum,
      maximum: this.maximum,
      unit: "ms",
      description: "Position of the measured latency on the configured scale."
    };
  }
}

function humanizeMetricId(metricId: string): string {
  const text = metricId.replaceAll("-", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
