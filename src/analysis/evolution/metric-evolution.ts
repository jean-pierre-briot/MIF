import type { EntityReference } from "../../core/model.js";
import { reference } from "../../core/model.js";
import type { MifDocument } from "../../document/model.js";
import type { IndicatorTrajectory } from "../../investigation/model.js";

/** First, deliberately small, non-evaluative vocabulary for within-session change. */
export type EvolutionPattern =
  | "sustained-increase"
  | "sustained-decrease"
  | "stable"
  | "fluctuating"
  | "no-clear-pattern"
  | "insufficient-data";
export type EvolutionMetric = "pitchRange" | "pitchIntervalEntropy" | "durationRange";

export interface EvolutionRule {
  readonly ruleId: string;
  readonly version: "0.1.0";
  readonly metric: EvolutionMetric;
  readonly windowSize: number;
  readonly minimumPoints: number;
  readonly minimumNotesPerPoint: number;
  readonly minimumChange: number;
  readonly stabilityTolerance: number;
  readonly unit: string;
  readonly displayName: string;
  readonly quantity: string;
}

export const EVOLUTION_RULES: readonly EvolutionRule[] = Object.freeze([
  Object.freeze({ ruleId: "mif-evolution:pitchRange-window-comparison", version: "0.1.0", metric: "pitchRange", windowSize: 3, minimumPoints: 6, minimumNotesPerPoint: 4, minimumChange: 3, stabilityTolerance: 2, unit: "semitones", displayName: "Pitch range", quantity: "l'\u00e9tendue des hauteurs" }),
  Object.freeze({ ruleId: "mif-evolution:pitchIntervalEntropy-window-comparison", version: "0.1.0", metric: "pitchIntervalEntropy", windowSize: 3, minimumPoints: 6, minimumNotesPerPoint: 5, minimumChange: 0.45, stabilityTolerance: 0.2, unit: "bits", displayName: "Pitch-interval entropy", quantity: "la diversit\u00e9 des intervalles" }),
  Object.freeze({ ruleId: "mif-evolution:durationRange-window-comparison", version: "0.1.0", metric: "durationRange", windowSize: 3, minimumPoints: 6, minimumNotesPerPoint: 4, minimumChange: 0.18, stabilityTolerance: 0.08, unit: "seconds", displayName: "Note-duration range", quantity: "l'\u00e9tendue des dur\u00e9es de notes" })
]);

export interface EvolutionMeasure {
  readonly coordinate: number;
  readonly value: number | null;
  readonly noteCount: number | null;
  readonly sourceResultRef: EntityReference;
  readonly sourceInteractionRef?: EntityReference;
}

export interface EvolutionAssessment {
  readonly metric: EvolutionMetric;
  readonly trajectoryRef: EntityReference<"mif:IndicatorTrajectory">;
  readonly ruleId: string;
  readonly ruleVersion: "0.1.0";
  readonly pattern: EvolutionPattern;
  readonly reason: string;
  readonly firstWindow: readonly EvolutionMeasure[];
  readonly lastWindow: readonly EvolutionMeasure[];
  readonly firstMedian: number | null;
  readonly lastMedian: number | null;
  readonly medianChange: number | null;
  readonly onsetCoordinate?: number;
  readonly ruleParameters: Readonly<Pick<EvolutionRule, "windowSize" | "minimumPoints" | "minimumNotesPerPoint" | "minimumChange" | "stabilityTolerance" | "unit">>;
}

export interface EvolutionClaimProposal {
  readonly statementType: "descriptive-finding";
  readonly status: "proposed";
  readonly text: string;
  readonly evidenceRefs: readonly EntityReference[];
  readonly ruleId: string;
  readonly ruleVersion: "0.1.0";
  readonly diagnostic: string;
  readonly ruleParameters: EvolutionAssessment["ruleParameters"];
  readonly trajectoryRef: EntityReference<"mif:IndicatorTrajectory">;
  readonly scopeSessionId?: string;
  /** No numeric confidence: a quantitative threshold is not epistemic confidence. */
}

export interface DocumentEvolutionProjection {
  readonly schemaVersion: "mif-metric-evolution-proposals-0.1";
  readonly sourceDocumentId: string;
  readonly generatedAt: string;
  readonly assessments: readonly EvolutionAssessment[];
  readonly proposals: readonly EvolutionClaimProposal[];
  readonly limitations: readonly string[];
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

function sameOrIncreasing(points: readonly EvolutionMeasure[], bound: number): boolean {
  return points.every(point => typeof point.value === "number" && point.value >= bound);
}

function sameOrDecreasing(points: readonly EvolutionMeasure[], bound: number): boolean {
  return points.every(point => typeof point.value === "number" && point.value <= bound);
}

export function assessMetricEvolution(
  trajectory: IndicatorTrajectory,
  rule: EvolutionRule,
  noteCountsBySequence: ReadonlyMap<string, number>
): EvolutionAssessment {
  const points: EvolutionMeasure[] = trajectory.points.map(point => Object.freeze({
    coordinate: point.coordinate,
    value: point.value,
    noteCount: point.sourceInteractionRef ? noteCountsBySequence.get(point.sourceInteractionRef.id) ?? null : null,
    sourceResultRef: point.sourceResultRef,
    ...(point.sourceInteractionRef ? { sourceInteractionRef: point.sourceInteractionRef } : {})
  }));
  const ordered = [...points].sort((a, b) => a.coordinate - b.coordinate);
  const firstWindow = Object.freeze(ordered.slice(0, rule.windowSize));
  const lastWindow = Object.freeze(ordered.slice(-rule.windowSize));
  const base = {
    metric: rule.metric,
    trajectoryRef: reference(trajectory),
    ruleId: rule.ruleId,
    ruleVersion: rule.version,
    firstWindow,
    lastWindow,
    ruleParameters: Object.freeze({ windowSize: rule.windowSize, minimumPoints: rule.minimumPoints, minimumNotesPerPoint: rule.minimumNotesPerPoint, minimumChange: rule.minimumChange, stabilityTolerance: rule.stabilityTolerance, unit: rule.unit })
  } as const;
  const insufficient = (reason: string): EvolutionAssessment => Object.freeze({
    ...base, pattern: "insufficient-data", reason, firstMedian: null, lastMedian: null, medianChange: null
  });
  if (ordered.length < rule.minimumPoints || ordered.length < 2 * rule.windowSize) {
    return insufficient(`At least ${Math.max(rule.minimumPoints, 2 * rule.windowSize)} points are required; found ${ordered.length}.`);
  }
  if (ordered.some((point, index) =>
    !Number.isFinite(point.coordinate)
    || (index > 0 && point.coordinate <= ordered[index - 1]!.coordinate)
    || typeof point.value !== "number" || !Number.isFinite(point.value)
  )) return insufficient("Missing/non-finite values or duplicate contribution coordinates; do not infer a trend across gaps.");
  if (ordered.some(point => point.noteCount === null || point.noteCount < rule.minimumNotesPerPoint)) {
    return insufficient(`Each contribution requires at least ${rule.minimumNotesPerPoint} MIDI notes with traceable note counts.`);
  }

  const beginning = median(firstWindow.map(point => point.value!));
  const end = median(lastWindow.map(point => point.value!));
  const change = end - beginning;
  const values = ordered.map(point => point.value!);
  let pattern: EvolutionPattern = "no-clear-pattern";
  if (change >= rule.minimumChange && sameOrIncreasing(lastWindow, beginning + rule.minimumChange)
      && Math.min(...lastWindow.map(point => point.value!)) > Math.max(...firstWindow.map(point => point.value!))) {
    pattern = "sustained-increase";
  } else if (change <= -rule.minimumChange && sameOrDecreasing(lastWindow, beginning - rule.minimumChange)
      && Math.max(...lastWindow.map(point => point.value!)) < Math.min(...firstWindow.map(point => point.value!))) {
    pattern = "sustained-decrease";
  } else if (Math.max(...values) - Math.min(...values) <= rule.stabilityTolerance) {
    pattern = "stable";
  } else {
    const notableDirections: number[] = [];
    for (let index = 1; index < values.length; index++) {
      const delta = values[index]! - values[index - 1]!;
      if (Math.abs(delta) >= rule.minimumChange) notableDirections.push(Math.sign(delta));
    }
    const reversals = notableDirections.slice(1).filter((direction, index) => direction !== notableDirections[index]).length;
    if (reversals >= 2 && Math.max(...values) - Math.min(...values) >= 2 * rule.minimumChange) {
      pattern = "fluctuating";
    }
  }
  let onsetCoordinate: number | undefined;
  if (pattern === "sustained-increase" || pattern === "sustained-decrease") {
    for (let index = rule.windowSize; index < ordered.length - rule.windowSize + 1; index++) {
      const suffix = ordered.slice(index);
      const bound = beginning + (pattern === "sustained-increase" ? rule.minimumChange : -rule.minimumChange);
      if (pattern === "sustained-increase" ? sameOrIncreasing(suffix, bound) : sameOrDecreasing(suffix, bound)) {
        onsetCoordinate = ordered[index]!.coordinate;
        break;
      }
    }
  }
  return Object.freeze({
    ...base, pattern,
    reason: pattern === "no-clear-pattern"
      ? "The configured rule does not establish a separated and persistent change; no descriptive claim is proposed."
      : `Comparison of the first and last ${rule.windowSize} contributions. Sustained changes additionally require non-overlapping first/last value ranges; thresholds are exploratory, not calibrated.`,
    firstMedian: beginning,
    lastMedian: end,
    medianChange: change,
    ...(onsetCoordinate === undefined ? {} : { onsetCoordinate })
  });
}

function numericLabel(value: number): string {
  return Number(value.toFixed(3)).toLocaleString("fr-FR", { maximumFractionDigits: 3 });
}

function textFor(assessment: EvolutionAssessment, rule: EvolutionRule, participant: string): string | null {
  const first = assessment.firstWindow;
  const last = assessment.lastWindow;
  const start = first[0]?.coordinate;
  const end = last[last.length - 1]?.coordinate;
  const shift = assessment.medianChange;
  if (start === undefined || end === undefined || shift === null) return null;
  const bounds = `entre les contributions ${numericLabel(start)} et ${numericLabel(end)}`;
  if (assessment.pattern === "sustained-increase" || assessment.pattern === "sustained-decrease") {
    const direction = assessment.pattern === "sustained-increase" ? "augmente" : "diminue";
    const onset = assessment.onsetCoordinate === undefined ? "" : ` (seuil respect\u00e9 depuis la contribution ${numericLabel(assessment.onsetCoordinate)})`;
    return `Pour ${participant}, ${rule.quantity} ${direction} ${bounds} : m\u00e9dianes des ${rule.windowSize} premi\u00e8res et ${rule.windowSize} derni\u00e8res contributions de ${numericLabel(assessment.firstMedian!)} a ${numericLabel(assessment.lastMedian!)} ${rule.unit} (variation ${numericLabel(shift)} ${rule.unit})${onset}.`;
  }
  if (assessment.pattern === "stable") return `Pour ${participant}, ${rule.quantity} reste dans une plage de ${numericLabel(rule.stabilityTolerance)} ${rule.unit} ${bounds} (selon le seuil exploratoire de stabilit\u00e9).`;
  if (assessment.pattern === "fluctuating") return `Pour ${participant}, ${rule.quantity} pr\u00e9sente plusieurs variations importantes de sens oppos\u00e9 ${bounds}, sans tendance soutenue suivant la r\u00e8gle configur\u00e9e.`;
  return null;
}

function uniqueEvidence(trajectory: IndicatorTrajectory): readonly EntityReference[] {
  // All contributing points are referenced (not only the endpoints): an onset
  // claim must retain its intermediate support too.
  const refs = [reference(trajectory), ...trajectory.points.flatMap(point => [point.sourceResultRef, ...(point.sourceInteractionRef ? [point.sourceInteractionRef] : [])])];
  return Object.freeze([...new Map(refs.map(item => [item.id, item])).values()]);
}

/** Read-only projection; it does not add Claims to the MifDocument. */
export function proposeMetricEvolution(
  document: MifDocument,
  generatedAt: string,
  rules: readonly EvolutionRule[] = EVOLUTION_RULES
): DocumentEvolutionProjection {
  const definitions = new Map(document.analysis.definitions.map(def => [def.id, def]));
  const specifications = new Map(document.investigation.indicatorSpecifications.map(spec => [spec.id, spec]));
  const sequences = new Map(document.interaction.sequences.map(seq => [seq.id, seq]));
  const attributionBySequence = new Map(document.interaction.participantAttributions.map(a => [a.targetRef.id, a]));
  const participants = new Map(document.interaction.participants.map(p => [p.id, p]));
  const metricOf = (trajectory: IndicatorTrajectory): string | null => {
    const spec = specifications.get(trajectory.indicatorSpecificationRef.id);
    const keys = spec?.analysisDefinitionRefs.map(ref => definitions.get(ref.id)?.semanticIdentifier?.replace(/^mif-metric:/, "")).filter((key): key is string => !!key) ?? [];
    return keys.length === 1 ? keys[0]! : null;
  };
  const noteCountBySequence = new Map<string, number>();
  const scalarResults = new Map(document.analysis.results.filter(item => item.entityType === "mif:ScalarResult").map(item => [item.id, item]));
  for (const trajectory of document.investigation.indicatorTrajectories) {
    if (metricOf(trajectory) !== "noteCount") continue;
    for (const point of trajectory.points) {
      if (!point.sourceInteractionRef) continue;
      const scalar = scalarResults.get(point.sourceResultRef.id);
      const value = scalar?.entityType === "mif:ScalarResult" ? scalar.value : null;
      if (typeof value === "number" && Number.isInteger(value) && value >= 0) noteCountBySequence.set(point.sourceInteractionRef.id, value);
    }
  }
  const assessments: EvolutionAssessment[] = [];
  const proposals: EvolutionClaimProposal[] = [];
  for (const trajectory of document.investigation.indicatorTrajectories) {
    const rule = rules.find(item => item.metric === metricOf(trajectory));
    if (!rule) continue;
    const assessment = assessMetricEvolution(trajectory, rule, noteCountBySequence);
    assessments.push(assessment);
    // Fluctuations are useful diagnostics, but not yet robust enough for automatic statements.
    if (["insufficient-data", "no-clear-pattern", "fluctuating"].includes(assessment.pattern)) continue;
    const seqRef = trajectory.points.find(point => point.sourceInteractionRef)?.sourceInteractionRef;
    const attribution = seqRef ? attributionBySequence.get(seqRef.id) : undefined;
    const participantId = attribution?.participantRefs[0]?.id;
    const participantLabel = participantId ? participants.get(participantId)?.label ?? "participant non identifie" : "participant non identifie";
    const content = textFor(assessment, rule, participantLabel);
    if (!content) continue;
    const sessionIds = new Set(trajectory.points.map(point => point.sourceInteractionRef && sequences.get(point.sourceInteractionRef.id)?.interactionSessionRef.id).filter((v): v is string => !!v));
    if (sessionIds.size !== 1) continue; // cross-session identity and comparability need explicit review
    proposals.push(Object.freeze({
      statementType: "descriptive-finding",
      status: "proposed",
      text: content,
      evidenceRefs: uniqueEvidence(trajectory),
      ruleId: rule.ruleId,
      ruleVersion: rule.version,
      diagnostic: `${assessment.reason} Note counts checked for every point. No musical intention or clinical benefit inferred.`,
      ruleParameters: assessment.ruleParameters,
      trajectoryRef: reference(trajectory),
      scopeSessionId: [...sessionIds][0]!
    }));
  }
  return Object.freeze({
    schemaVersion: "mif-metric-evolution-proposals-0.1",
    sourceDocumentId: document.id,
    generatedAt,
    assessments: Object.freeze(assessments),
    proposals: Object.freeze(proposals),
    limitations: Object.freeze([
      "Exploratory thresholds only; not calibrated on a population or validated clinically.",
      "Within-session participant-local contributions only; no cross-session identity matching.",
      "Pitch/duration extrema and entropy may change with note count; minimum note-count gates are not full corrections.",
      "Proposed statements require human review; no change of Claim status or clinical interpretation is automatic."
    ])
  });
}
