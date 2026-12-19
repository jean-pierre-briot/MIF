import { ResponseLatencyMetric } from "./response-latency-metric.js";
import { DurationMeasurePresenter } from "./duration-measure-presenter.js";
import { MarkdownMeasureRenderer } from "./markdown-measure-renderer.js";
import { registerablePresenter } from "../presentation/metric-result-presenter.js";
import { PresentationRegistry } from "../presentation/presentation-registry.js";

const metric = new ResponseLatencyMetric();
const result = metric.evaluate({
  stimulusTime: 1_000,
  responseTime: 1_286,
  timeUnit: "ms",
  stimulusReference: "observation:stimulus-1",
  responseReference: "observation:response-1"
});

const registry = new PresentationRegistry();
registry.register(registerablePresenter(new DurationMeasurePresenter()));

const presentation = registry.present(result, { type: "measure" });
const renderer = new MarkdownMeasureRenderer();

if (!renderer.supports(presentation)) {
  throw new Error("The selected renderer does not support this presentation model.");
}

console.log(renderer.render(presentation));
