import type { MetricResult } from "../metrics/metric-result.js";
import type { DurationValue } from "../metrics/metric-value.js";
import type { MetricResultPresenter } from "../presentation/metric-result-presenter.js";
import type { MeasurePresentationModel } from "../presentation/presentation-model.js";

export class DurationMeasurePresenter
implements MetricResultPresenter<DurationValue, MeasurePresentationModel> {
  readonly presentationType = "measure" as const;

  supports(result: MetricResult): result is MetricResult<DurationValue> {
    return result.value.type === "duration";
  }

  present(result: MetricResult<DurationValue>): MeasurePresentationModel {
    return {
      type: "measure",
      label: humanizeMetricId(result.metricId),
      value: result.value.milliseconds,
      unit: "ms"
    };
  }
}

function humanizeMetricId(metricId: string): string {
  const text = metricId.replaceAll("-", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
