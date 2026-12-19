import { readFileSync } from "node:fs";
import { buildTemporalPatternFixture } from "../examples/temporal-pattern-fixture.js";
import { loadMifDocument } from "../document/load-document.js";
import { recognizeTemporalSituations } from "../interaction/patterns/temporal-situation-recognizer.js";

// Usage: npm run demo:patterns -- [path/to/session.analysis.mif.json]
// Without a filename, use synthetic phrases, never a clinical recording.
const path = process.argv[2];
const document = path === undefined ? buildTemporalPatternFixture() : loadMifDocument(readFileSync(path, "utf8")).document;
const recognition = recognizeTemporalSituations(document);
console.log(JSON.stringify({
  documentId: document.id,
  method: `${recognition.method} v${recognition.methodVersion}`,
  pattern: recognition.pattern,
  evaluatedRelationCount: recognition.evaluatedRelationCount,
  configurations: recognition.situations.map((item, i) => ({
    number: i+1, sequenceIds: item.sequenceIds,
    evidenceRelationIds: item.evidenceRelationIds,
    centralOverlapSeconds: item.centralOverlapSeconds,
    centralProducerRelation: item.centralProducerRelation,
    producers: item.producers.map(producer => ({ participant: producer.participantLabel,
      startSeconds: producer.startSeconds, endSeconds: producer.endSeconds })),
    suggestions: item.suggestions.map(s => ({kind:s.kind, status:s.proposedStatus,
      evidenceRelation:s.evidenceRelationType,content:s.content}))
  })),
  diagnostics: recognition.diagnostics
}, null, 2));
