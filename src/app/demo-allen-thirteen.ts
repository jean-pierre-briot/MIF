import { classifyAllenRelation, allenCriterion } from "../interaction/services/allen-intervals.js";

// Synthetic examples for every Allen basic relation; no patient data here.
const intervals: readonly [string, readonly [number, number], readonly [number, number]][] = [
  ["before", [0, 2], [3, 5]],
  ["meets", [0, 2], [2, 5]],
  ["overlaps", [0, 3], [2, 5]],
  ["starts", [0, 3], [0, 5]],
  ["during", [2, 4], [0, 6]],
  ["finishes", [2, 6], [0, 6]],
  ["equal", [0, 6], [0, 6]],
  ["after", [3, 5], [0, 2]],
  ["metBy", [2, 5], [0, 2]],
  ["overlappedBy", [2, 5], [0, 3]],
  ["startedBy", [0, 5], [0, 3]],
  ["contains", [0, 6], [2, 4]],
  ["finishedBy", [0, 6], [2, 6]]
];
const epsilon = 1e-6;
for (const [expected, left, right] of intervals) {
  const a = {startSeconds:left[0],endSeconds:left[1]};
  const b = {startSeconds:right[0],endSeconds:right[1]};
  const classified = classifyAllenRelation(a, b, epsilon);
  if (classified !== expected) throw new Error(`Unexpected ${classified} instead of ${expected}`);
  console.log(`${expected.padEnd(14)} A=[${left.join(",")}]  B=[${right.join(",")}]  checked`);
}
const a = {startSeconds:92.446875, endSeconds:96.63229166666667};
const b = {startSeconds:96.22604166666667, endSeconds:102.51979166666668};
const type = classifyAllenRelation(a, b, epsilon);
console.log("\nUser-supplied recorded interval bounds (not inferred intent):");
console.log(`  relation: ${type}; temporal overlap: ${(a.endSeconds - b.startSeconds).toFixed(6)} s`);
if (type) console.log(`  predicate: ${allenCriterion(type,a,b,epsilon).predicate}`);
console.log("\nThis illustrates 13 basic relations; no composition, closure or causal inference is performed.");
