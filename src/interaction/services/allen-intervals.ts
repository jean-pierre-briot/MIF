import type { TemporalExtent } from "../../core/model.js";
import type { TemporalRelationType } from "../model.js";

/** The thirteen basic Allen relations (not composition or a constraint solver). */
export const ALLEN_RELATIONS = Object.freeze([
  "before", "meets", "overlaps", "starts", "during", "finishes", "equal",
  "after", "metBy", "overlappedBy", "startedBy", "contains", "finishedBy"
] as const satisfies readonly TemporalRelationType[]);

export interface AllenComparison {
  readonly left: number;
  readonly operator: "<" | "<=";
  readonly right: number;
  readonly satisfied: boolean;
}

export interface AllenPredicateCheck {
  readonly predicate: string;
  readonly comparisons: readonly AllenComparison[];
  readonly satisfied: boolean;
}

/**
 * Every strict comparison has a margin epsilon, and each boundary equality
 * allows a deviation <= epsilon. This does NOT make the Allen algebra fuzzy:
 * a unique admissible basic relation is required before the reconstructor
 * asserts a label. Tiny/ambiguous intervals cause it to abstain.
 */
export function allenCriterion(
  relationType: TemporalRelationType,
  a: TemporalExtent,
  b: TemporalExtent,
  epsilon: number
): AllenPredicateCheck {
  const clauses: string[] = [];
  const comparisons: AllenComparison[] = [];
  const lt = (left: number, leftLabel: string, right: number, rightLabel: string) => {
    clauses.push(`${leftLabel} < ${rightLabel} - epsilonSeconds`);
    comparisons.push(Object.freeze({ left, operator: "<" as const, right: right - epsilon, satisfied: left < right - epsilon }));
  };
  const eq = (left: number, leftLabel: string, right: number, rightLabel: string) => {
    clauses.push(`abs(${leftLabel} - ${rightLabel}) <= epsilonSeconds`);
    comparisons.push(Object.freeze({ left: Math.abs(left - right), operator: "<=" as const,
      right: epsilon, satisfied: Math.abs(left - right) <= epsilon }));
  };
  const as = a.startSeconds, ae = a.endSeconds, bs = b.startSeconds, be = b.endSeconds;
  const aStart = () => "A.startSeconds", aEnd = () => "A.endSeconds";
  const bStart = () => "B.startSeconds", bEnd = () => "B.endSeconds";
  switch (relationType) {
    case "before": lt(ae, aEnd(), bs, bStart()); break;
    case "meets": eq(ae, aEnd(), bs, bStart()); break;
    case "overlaps":
      lt(as, aStart(), bs, bStart()); lt(bs, bStart(), ae, aEnd()); lt(ae, aEnd(), be, bEnd()); break;
    case "starts": eq(as, aStart(), bs, bStart()); lt(ae, aEnd(), be, bEnd()); break;
    case "during": lt(bs, bStart(), as, aStart()); lt(ae, aEnd(), be, bEnd()); break;
    case "finishes": lt(bs, bStart(), as, aStart()); eq(ae, aEnd(), be, bEnd()); break;
    case "equal": eq(as, aStart(), bs, bStart()); eq(ae, aEnd(), be, bEnd()); break;
    case "after": lt(be, bEnd(), as, aStart()); break;
    case "metBy": eq(as, aStart(), be, bEnd()); break;
    case "overlappedBy":
      lt(bs, bStart(), as, aStart()); lt(as, aStart(), be, bEnd()); lt(be, bEnd(), ae, aEnd()); break;
    case "startedBy": eq(as, aStart(), bs, bStart()); lt(be, bEnd(), ae, aEnd()); break;
    case "contains": lt(as, aStart(), bs, bStart()); lt(be, bEnd(), ae, aEnd()); break;
    case "finishedBy": lt(as, aStart(), bs, bStart()); eq(ae, aEnd(), be, bEnd()); break;
  }
  return Object.freeze({ predicate: clauses.join(" AND "), comparisons: Object.freeze(comparisons),
    satisfied: comparisons.every(item => item.satisfied) });
}

/** Allen's thirteen relations concern proper (nonzero-duration) intervals. */
export function properAllenExtents(a: TemporalExtent, b: TemporalExtent, epsilon: number): boolean {
  return Number.isFinite(epsilon) && epsilon >= 0 &&
    [a.startSeconds, a.endSeconds, b.startSeconds, b.endSeconds].every(Number.isFinite) &&
    a.endSeconds - a.startSeconds > epsilon && b.endSeconds - b.startSeconds > epsilon;
}

/** Multiple matches under an epsilon-tolerance are ambiguous, never forced. */
export function matchingAllenRelations(a: TemporalExtent, b: TemporalExtent, epsilon: number): readonly TemporalRelationType[] {
  if (!properAllenExtents(a, b, epsilon)) return Object.freeze([]);
  return Object.freeze(ALLEN_RELATIONS.filter(type => allenCriterion(type, a, b, epsilon).satisfied));
}

/** Undefined means insufficient temporal resolution or ambiguous evidence. */
export function classifyAllenRelation(a: TemporalExtent, b: TemporalExtent, epsilon: number): TemporalRelationType | undefined {
  const matches = matchingAllenRelations(a, b, epsilon);
  return matches.length === 1 ? matches[0] : undefined;
}
