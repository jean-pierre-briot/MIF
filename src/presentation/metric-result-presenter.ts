import type { MetricResult } from "../metrics/metric-result.js";
import type { MetricValue } from "../metrics/metric-value.js";
import type { PresentationModel } from "./presentation-model.js";

export interface MetricResultPresenter<
  V extends MetricValue,
  P extends PresentationModel
> {
  readonly presentationType: P["type"];
  supports(result: MetricResult): result is MetricResult<V>;
  present(result: MetricResult<V>): P;
}

/** Runtime-erased view used internally by the heterogeneous registry. */
export interface RegisteredMetricResultPresenter {
  readonly presentationType: PresentationModel["type"];
  supports(result: MetricResult): boolean;
  present(result: MetricResult): PresentationModel;
}

export function registerablePresenter<
  V extends MetricValue,
  P extends PresentationModel
>(presenter: MetricResultPresenter<V, P>): RegisteredMetricResultPresenter {
  return {
    presentationType: presenter.presentationType,
    supports: (result) => presenter.supports(result),
    present: (result) => {
      if (!presenter.supports(result)) {
        throw new Error("Presenter received an unsupported metric result.");
      }
      return presenter.present(result);
    }
  };
}
