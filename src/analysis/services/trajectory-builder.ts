import type { EntityReference } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type { IdFactory } from "../../core/id.js";
import type { ScalarResult } from "../model.js";
import type { IndicatorTrajectory } from "../../investigation/model.js";
import type { Derivation } from "../../provenance/model.js";

export interface TrajectorySourcePoint {
  readonly coordinate: number;
  readonly result: ScalarResult;
  readonly sourceInteractionRef?: EntityReference;
}

export interface TrajectoryBuildRequest {
  readonly idFactory: IdFactory;
  readonly label: string;
  readonly indicatorSpecificationRef: EntityReference<"mif:IndicatorSpecification">;
  readonly analysisPlanRef: EntityReference<"mif:AnalysisPlan">;
  readonly domain: string;
  readonly points: readonly TrajectorySourcePoint[];
  readonly unit?: string;
  readonly executionRef: EntityReference;
}

export function buildIndicatorTrajectory(
  request: TrajectoryBuildRequest
): { readonly trajectory: IndicatorTrajectory; readonly derivation: Derivation } {
  const sorted = [...request.points].sort((left, right) => left.coordinate - right.coordinate);
  const availability = sorted.every(point => point.result.availability === "available")
    ? "available"
    : sorted.some(point => point.result.availability === "available")
      ? "partiallyAvailable"
      : "unavailable";

  const trajectory: IndicatorTrajectory = Object.freeze({
    id: request.idFactory.next("indicator-trajectory"),
    entityType: "mif:IndicatorTrajectory",
    label: request.label,
    indicatorSpecificationRef: request.indicatorSpecificationRef,
    analysisPlanRef: request.analysisPlanRef,
    domain: request.domain,
    points: Object.freeze(sorted.map(point => Object.freeze({
      coordinate: point.coordinate,
      value: typeof point.result.value === "number" ? point.result.value : null,
      sourceResultRef: reference(point.result),
      ...(point.sourceInteractionRef ? { sourceInteractionRef: point.sourceInteractionRef } : {})
    }))),
    availability,
    ...(request.unit ? { unit: request.unit } : {})
  });

  const derivation: Derivation = Object.freeze({
    id: request.idFactory.next("derivation"),
    entityType: "mif:Derivation",
    label: `${request.label} derivation`,
    derivedRef: reference(trajectory),
    inputRefs: Object.freeze(sorted.map(point => reference(point.result))),
    executionRef: request.executionRef,
    derivationType: "summarisedFrom"
  });

  return Object.freeze({ trajectory, derivation });
}

export function globalSlope(trajectory: IndicatorTrajectory): number | null {
  const numericPoints = trajectory.points.filter(
    (point): point is typeof point & { readonly value: number } => typeof point.value === "number"
  );
  if (numericPoints.length < 2) return null;

  const meanX = numericPoints.reduce((sum, point) => sum + point.coordinate, 0) / numericPoints.length;
  const meanY = numericPoints.reduce((sum, point) => sum + point.value, 0) / numericPoints.length;
  const numerator = numericPoints.reduce(
    (sum, point) => sum + (point.coordinate - meanX) * (point.value - meanY),
    0
  );
  const denominator = numericPoints.reduce(
    (sum, point) => sum + (point.coordinate - meanX) ** 2,
    0
  );
  return denominator === 0 ? null : numerator / denominator;
}
