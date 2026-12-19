import type { MetricResult } from "../metrics/metric-result.js";
import type { PresentationModel, PresentationType } from "./presentation-model.js";
import type { RegisteredMetricResultPresenter } from "./metric-result-presenter.js";

export interface PresentationRequest {
  readonly type: PresentationType;
}

/** Selects a presenter; it neither computes metrics nor renders output. */
export class PresentationRegistry {
  readonly #presenters: RegisteredMetricResultPresenter[] = [];

  register(presenter: RegisteredMetricResultPresenter): void {
    this.#presenters.push(presenter);
  }

  present(result: MetricResult, request: PresentationRequest): PresentationModel {
    const presenter = this.#presenters.find(
      (candidate) =>
        candidate.presentationType === request.type && candidate.supports(result)
    );

    if (presenter === undefined) {
      throw new Error(
        `No presenter registered for metric value '${result.value.type}' ` +
        `and presentation type '${request.type}'.`
      );
    }

    return presenter.present(result);
  }
}
