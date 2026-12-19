import { ResponseLatencyMetric } from "../examples/response-latency-metric.js";
import { DurationGaugePresenter } from "../examples/duration-gauge-presenter.js";
import { registerablePresenter } from "../presentation/metric-result-presenter.js";
import { PresentationRegistry } from "../presentation/presentation-registry.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function assertThrows(action: () => unknown, message: string): void {
  try {
    action();
  } catch {
    return;
  }
  throw new Error(message);
}

const result = new ResponseLatencyMetric().evaluate({
  stimulusTime: 100,
  responseTime: 386,
  timeUnit: "ms",
  stimulusReference: "stimulus",
  responseReference: "response"
});

const registry = new PresentationRegistry();
registry.register(registerablePresenter(new DurationGaugePresenter(0, 1000)));
const model = registry.present(result, { type: "gauge" });

assert(model.type === "gauge", "Expected a gauge presentation model.");
assert(model.value === 286, "Expected the measured latency.");
assert(model.minimum === 0, "Expected gauge minimum 0.");
assert(model.maximum === 1000, "Expected gauge maximum 1000.");
assert(model.unit === "ms", "Expected milliseconds.");

assertThrows(
  () => new DurationGaugePresenter(100, 100),
  "Invalid gauge bounds should be rejected."
);
console.log("Rendering model test passed.");
