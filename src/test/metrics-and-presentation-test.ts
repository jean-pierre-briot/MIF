import { DurationMeasurePresenter } from "../examples/duration-measure-presenter.js";
import { DurationTextPresenter } from "../examples/duration-text-presenter.js";
import { MarkdownMeasureRenderer } from "../examples/markdown-measure-renderer.js";
import { ResponseLatencyMetric } from "../examples/response-latency-metric.js";
import { registerablePresenter } from "../presentation/metric-result-presenter.js";
import { PresentationRegistry } from "../presentation/presentation-registry.js";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertJsonEqual(actual: unknown, expected: unknown, message: string): void {
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);
  if (actualJson !== expectedJson) {
    throw new Error(`${message}\nExpected: ${expectedJson}\nActual:   ${actualJson}`);
  }
}

function assertThrows(action: () => unknown, pattern: RegExp, message: string): void {
  try {
    action();
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    if (pattern.test(text)) {
      return;
    }
    throw new Error(`${message}\nUnexpected error: ${text}`);
  }
  throw new Error(`${message}\nNo error was thrown.`);
}

const metric = new ResponseLatencyMetric();
const result = metric.evaluate({
  stimulusTime: 500,
  responseTime: 786,
  timeUnit: "ms",
  stimulusReference: "observation:stimulus",
  responseReference: "observation:response"
});

assert(result.value.type === "duration", "Expected a duration result.");
assert(result.value.milliseconds === 286, "Expected a latency of 286 ms.");
assertJsonEqual(
  result.inputReferences,
  ["observation:stimulus", "observation:response"],
  "Input references should be preserved."
);

const registry = new PresentationRegistry();
registry.register(registerablePresenter(new DurationMeasurePresenter()));
registry.register(registerablePresenter(new DurationTextPresenter()));

const measure = registry.present(result, { type: "measure" });
assertJsonEqual(
  measure,
  {
    type: "measure",
    label: "Response latency",
    value: 286,
    unit: "ms"
  },
  "The measure presenter should produce the expected model."
);

const text = registry.present(result, { type: "text" });
assertJsonEqual(
  text,
  {
    type: "text",
    text: "response-latency: 286 ms"
  },
  "The same result should support a second presentation intention."
);

const renderer = new MarkdownMeasureRenderer();
assert(renderer.supports(measure), "The Markdown measure renderer should support the model.");
assert(
  renderer.render(measure) === "**Response latency:** 286 ms",
  "The Markdown rendering should match the expected output."
);

assertThrows(
  () => registry.present(result, { type: "chart" }),
  /No presenter registered/,
  "An unsupported presentation request should fail explicitly."
);

assertThrows(
  () => metric.evaluate({
    stimulusTime: 900,
    responseTime: 800,
    timeUnit: "ms",
    stimulusReference: "observation:stimulus-invalid",
    responseReference: "observation:response-invalid"
  }),
  /must be finite and not precede/,
  "A response preceding its stimulus should be rejected."
);

console.log("Metrics and presentation tests passed.");
