import type { TemporalExtent } from "../../core/model.js";
import type { MifDocument } from "../../document/model.js";
import type { Execution, MethodVersion, ParameterSet, Derivation } from "../../provenance/model.js";
import type { TemporalRelation } from "../model.js";
import { allenCriterion, matchingAllenRelations, properAllenExtents } from "./allen-intervals.js";

/** A test of a declared temporal predicate, not a new persistent knowledge object. */
export interface TemporalPredicateCheck {
  readonly predicate: string;
  readonly comparisons: readonly Readonly<{
    left: number;
    operator: "<" | "<=";
    right: number;
    satisfied: boolean;
  }>[];
  readonly satisfied: boolean;
}

/** A side-effect-free View of a recognition, its method, and its current inputs. */
export interface TemporalRelationExplanation {
  readonly relation: TemporalRelation;
  readonly outcome: "consistent" | "inconsistent" | "notEvaluable";
  readonly reasons: readonly string[];
  readonly sourceExtent?: TemporalExtent;
  readonly targetExtent?: TemporalExtent;
  readonly derivation?: Derivation;
  readonly execution?: Execution;
  readonly methodVersion?: MethodVersion;
  readonly parameterSet?: ParameterSet;
  readonly epsilonSeconds?: number;
  readonly criterion?: TemporalPredicateCheck;
}

const SUPPORTED_IMPLEMENTATION = "mif:segment-interaction-reconstructor";

const sameRef = (left: { readonly id: string; readonly entityType: string }, right: { readonly id: string; readonly entityType: string }): boolean =>
  left.id === right.id && left.entityType === right.entityType;

function validExtent(extent: TemporalExtent): boolean {
  return Number.isFinite(extent.startSeconds) && Number.isFinite(extent.endSeconds) && extent.startSeconds <= extent.endSeconds;
}

/** Legacy reconstructor 0.1.0 distinguished just seven labels. */
function legacyCriterion(relation: TemporalRelation, a: TemporalExtent, b: TemporalExtent, epsilon: number): TemporalPredicateCheck | undefined {
  if (["before", "meets", "equal"].includes(relation.relationType)) {
    return allenCriterion(relation.relationType, a, b, epsilon);
  }
  // `overlaps` in 0.1.0 was a fallback for intervals that did not match
  // its earlier tests. We can confirm a strict Allen overlap if it happens
  // to hold, but MUST NOT reject other outcomes as an incorrect old label.
  if (["overlaps", "during", "contains"].includes(relation.relationType)) {
    const matches = matchingAllenRelations(a, b, epsilon);
    if (matches.length === 1 && matches[0] === relation.relationType) {
      return allenCriterion(relation.relationType, a, b, epsilon);
    }
  }
  return undefined;
}

/**
 * Rechecks a recorded temporal recognition using the exact rule and epsilon
 * of SegmentInteractionReconstructor 0.1.0. This is a local consistency check
 * against the *current stored* extents, NOT proof of ground-truth timing.
 *
 * Older/manual relations without adequate provenance return notEvaluable;
 * the service never fabricates an algorithm, epsilon, or Justification.
 */
export function explainTemporalRelation(document: MifDocument, relationId: string): TemporalRelationExplanation {
  const relation = document.interaction.temporalRelations.find(item => item.id === relationId);
  if (!relation) throw new Error(`Unknown TemporalRelation ${relationId}`);
  const unavailable = (reason: string, extras: Partial<TemporalRelationExplanation> = {}): TemporalRelationExplanation =>
    Object.freeze({ relation, outcome: "notEvaluable" as const, reasons: Object.freeze([reason]), ...extras });

  const source = document.interaction.sequences.find(item => item.id === relation.sourceRef.id && sameRef(item, relation.sourceRef));
  const target = document.interaction.sequences.find(item => item.id === relation.targetRef.id && sameRef(item, relation.targetRef));
  if (!source || !target) return unavailable("One or both input InteractionSequences cannot be resolved");
  const sourceExtent = source.temporalExtent;
  const targetExtent = target.temporalExtent;
  const extents = { sourceExtent, targetExtent };
  if (!validExtent(sourceExtent) || !validExtent(targetExtent)) return unavailable("One or both temporal extents are invalid", extents);

  const candidates = document.provenance.derivations.filter(item => sameRef(item.derivedRef, relation));
  if (candidates.length !== 1) return unavailable(`Expected exactly one Derivation for the temporal relation; found ${candidates.length}`, extents);
  const derivation = candidates[0]!;
  if (derivation.derivationType !== "reconstructedFrom" ||
      derivation.inputRefs.length !== 2 ||
      !derivation.inputRefs.some(ref => sameRef(ref, source)) ||
      !derivation.inputRefs.some(ref => sameRef(ref, target))) {
    return unavailable("Derivation does not identify the exact two inputs of this relation", { ...extents, derivation });
  }
  const execution = document.provenance.executions.find(item => sameRef(item, derivation.executionRef));
  if (!execution || execution.executionKind !== "reconstruction" ||
      !["completed", "completedWithWarnings"].includes(execution.status) ||
      !execution.outputRefs.some(ref => sameRef(ref, relation))) {
    return unavailable("Reconstruction Execution is missing, incomplete or not linked to this relation", { ...extents, derivation });
  }
  const methodVersion = document.provenance.methodVersions.find(item => sameRef(item, execution.methodVersionRef));
  if (!methodVersion || methodVersion.implementation !== SUPPORTED_IMPLEMENTATION ||
      !["0.1.0", "0.2.0"].includes(methodVersion.version)) {
    return unavailable("The recorded method/version is not the supported segment interval comparator", { ...extents, derivation, execution });
  }
  const parameterSet = document.provenance.parameterSets.find(item => sameRef(item, execution.parameterSetRef));
  const epsilonEntries = parameterSet?.values.filter(item => item.name === "relationEpsilonSeconds") ?? [];
  const epsilon = epsilonEntries.length === 1 ? epsilonEntries[0]?.value : undefined;
  if (!parameterSet || typeof epsilon !== "number" || !Number.isFinite(epsilon) || epsilon < 0) {
    return unavailable("Missing or invalid recorded relationEpsilonSeconds parameter", { ...extents, derivation, execution, methodVersion });
  }
  const common = { ...extents, derivation, execution, methodVersion, parameterSet, epsilonSeconds: epsilon };
  if (methodVersion.version === "0.1.0") {
    const check = legacyCriterion(relation, sourceExtent, targetExtent, epsilon);
    if (!check) return unavailable(
      `Relation '${relation.relationType}' is not safely reinterpretable as a single Allen basic relation: the recorded 0.1.0 classifier used seven categories and a broad 'overlaps' fallback`, common
    );
    return Object.freeze({ relation, outcome: check.satisfied ? "consistent" as const : "inconsistent" as const,
      reasons: Object.freeze([
        check.satisfied ? "The recorded 0.1.0 predicate holds on the current extents" : "The recorded 0.1.0 predicate fails on the current extents",
        ...(relation.relationType === "overlaps" ? ["Strict Allen overlap is independently confirmed; legacy 0.1.0 could also label other configurations overlaps"] : [])
      ]), ...common, criterion: check });
  }

  if (!properAllenExtents(sourceExtent, targetExtent, epsilon)) {
    return unavailable("Allen basic relations require two positive-duration intervals longer than epsilonSeconds", common);
  }
  const matches = matchingAllenRelations(sourceExtent, targetExtent, epsilon);
  if (matches.length !== 1) {
    return unavailable(`No unique Allen basic relation at the recorded epsilon (${matches.length} matches: ${matches.join(", ") || "none"})`, common);
  }
  const check = allenCriterion(relation.relationType, sourceExtent, targetExtent, epsilon);
  return Object.freeze({
    relation,
    outcome: check.satisfied ? "consistent" as const : "inconsistent" as const,
    reasons: Object.freeze(check.satisfied
      ? ["Recorded Allen basic predicate holds uniquely for the archived extents and epsilon"]
      : [`Recorded predicate fails; the unique matching Allen basic relation is '${matches[0]}'`]),
    ...common,
    criterion: check
  });
}
