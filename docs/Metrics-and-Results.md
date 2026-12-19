# Metrics and Results

**Release:** 0.3  
**Status:** Draft for review

## Purpose

This release introduces the first executable measurement layer of the Music Interaction Framework (MIF). It separates scientific computation, abstract communication and concrete rendering.

## Core pipeline

```text
Knowledge / observations
        |
        v
Metric
        | computes
        v
MetricResult
        |
        v
PresentationRegistry
        | selects
        v
Presenter
        | produces
        v
PresentationModel
        |
        v
Renderer
        | produces
        v
Concrete output
```

## MetricDefinition

A `MetricDefinition` states the scientific identity and meaning of a metric. It does not compute values.

## Metric

A `Metric<I, V>` receives typed input and an optional `MetricContext`, then returns an immutable `MetricResult<V>`.

A metric does not render, retain or mutate results.

## MetricResult

A `MetricResult` is a scientific product. It contains:

- the metric identifier;
- a typed value;
- references to the evaluated inputs;
- computation time;
- provenance.

It contains no presentation or rendering information.

## MetricValue

Metric values are explicit discriminated unions rather than unqualified primitive numbers. Release 0.3 includes scalar, duration, percentage, labelled-vector and time-series values.

## PresentationModel

A `PresentationModel` describes what should be communicated while remaining independent from HTML, React, SVG, Markdown or any graphical library.

A result may have several presentation models. For example, the same duration result may become a measure card, a sentence or a table cell.

## Presenter

A `Presenter` transforms a supported `MetricResult` into one requested kind of `PresentationModel`.

It makes communication decisions, but does not perform final rendering.

## PresentationRegistry

The `PresentationRegistry` is neither a presentation nor an abstract visualisation. It is a selection and delegation mechanism.

Given a result and a requested presentation type, it finds a compatible registered Presenter and delegates creation of the Presentation Model.

The registry:

- does not compute metrics;
- does not construct domain knowledge;
- does not render output;
- contains no switch over all known metric types.

## Renderer

A `Renderer<P, O>` converts a technology-independent Presentation Model into concrete output such as Markdown, HTML, React elements, SVG or a chart-library specification.

Renderer selection remains explicit in Release 0.3. A future `RendererRegistry` may be added without changing the metric layer.

## Complete example

```text
ResponseLatencyMetric
        v
MetricResult<DurationValue> = 286 ms
        v
PresentationRegistry
        v
DurationMeasurePresenter
        v
MeasurePresentationModel
        v
MarkdownMeasureRenderer
        v
**Response latency:** 286 ms
```

## Design principles

- **DP-001 — Separate facts from knowledge.**
- **DP-002 — Knowledge is immutable.**
- **DP-003 — Results are immutable scientific products.**
- **DP-004 — Presentation depends on results, never on metric implementations.**
- **DP-005 — Processors do not present.**
- **DP-006 — Presentation Models are technology-independent.**
- **DP-007 — Renderers implement concrete output strategies.**
- **DP-008 — Registries select and delegate; they do not compute or render.**
