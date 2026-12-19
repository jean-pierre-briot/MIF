import { buildAllenBeforeFixture } from "../examples/allen-before-fixture.js";
import { explainTemporalRelation } from "../interaction/services/temporal-relation-explanation.js";

const document = buildAllenBeforeFixture();
const relation = document.interaction.temporalRelations[0]!;
const explanation = explainTemporalRelation(document, relation.id);
console.log(JSON.stringify({
  example: "Synthetic temporal relation A before B (not patient data)",
  relation: explanation.relation.relationType,
  sourceInterval: explanation.sourceExtent,
  targetInterval: explanation.targetExtent,
  epsilonSeconds: explanation.epsilonSeconds,
  derivedFrom: explanation.derivation?.inputRefs,
  method: explanation.methodVersion?.implementation,
  methodVersion: explanation.methodVersion?.version,
  predicate: explanation.criterion,
  outcome: explanation.outcome,
  reasons: explanation.reasons
}, null, 2));
