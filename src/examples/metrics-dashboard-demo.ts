import { ResponseLatencyMetric } from "./response-latency-metric.js";
import { DurationMeasurePresenter } from "./duration-measure-presenter.js";
import { DurationGaugePresenter } from "./duration-gauge-presenter.js";
import { registerablePresenter } from "../presentation/metric-result-presenter.js";
import { PresentationRegistry } from "../presentation/presentation-registry.js";
import { HtmlMeasureRenderer } from "../rendering/html/html-measure-renderer.js";
import { HtmlGaugeRenderer } from "../rendering/html/html-gauge-renderer.js";
import type {
  GaugePresentationModel,
  MeasurePresentationModel
} from "../presentation/presentation-model.js";

export function renderMetricsDashboard(container: HTMLElement): void {
  const metric = new ResponseLatencyMetric();
  const result = metric.evaluate({
    stimulusTime: 1000,
    responseTime: 1286,
    timeUnit: "ms",
    stimulusReference: "observation-stimulus-1",
    responseReference: "observation-response-1"
  });

  const registry = new PresentationRegistry();
  registry.register(registerablePresenter(new DurationMeasurePresenter()));
  registry.register(registerablePresenter(new DurationGaugePresenter(0, 1000)));

  const measure = registry.present(result, { type: "measure" });
  const gauge = registry.present(result, { type: "gauge" });

  if (measure.type !== "measure" || gauge.type !== "gauge") {
    throw new Error("Unexpected presentation model returned by registry.");
  }

  const measureRenderer = new HtmlMeasureRenderer();
  const gaugeRenderer = new HtmlGaugeRenderer();
  container.replaceChildren(
    measureRenderer.render(measure as MeasurePresentationModel),
    gaugeRenderer.render(gauge as GaugePresentationModel)
  );
}
