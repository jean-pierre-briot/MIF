import type { MetricResult } from "../metrics/metric-result.js";
import type { DurationValue } from "../metrics/metric-value.js";
import type { MetricResultPresenter } from "../presentation/metric-result-presenter.js";
import type { TextPresentationModel } from "../presentation/presentation-model.js";

export class DurationTextPresenter
implements MetricResultPresenter<DurationValue, TextPresentationModel> {
  readonly presentationType = "text" as const;

  supports(result: MetricResult): result is MetricResult<DurationValue> {
    return result.value.type === "duration";
  }

  present(result: MetricResult<DurationValue>): TextPresentationModel {
    return {
      type: "text",
      text: `${result.metricId}: ${result.value.milliseconds} ms`
    };
  }
}
