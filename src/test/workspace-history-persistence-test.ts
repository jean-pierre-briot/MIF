import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { RandomIdFactory } from "../core/id.js";
import { reference } from "../core/model.js";
import { loadMifDocument } from "../document/load-document.js";
import { restoreMifDocumentSnapshot } from "../document/snapshot.js";
import { singleTrackFixture } from "../examples/synthetic-midi.js";
import { mergeInterpretationDraft } from "../interpretation/draft.js";
import { applyClaimStatusRevision } from "../interpretation/justification-service.js";
import type { ClaimStatusRevision } from "../interpretation/model.js";
import { assert, assertEqual } from "./assert.js";
import { listWorkspaceHistory, loadWorkspaceHistorySnapshot } from "../workspace/history.js";
import { analyseAndArchiveWorkspaceSession } from "../workspace/session-workspace.js";
import { saveReviewedMifDocument } from "../workspace/review-persistence.js";

const T1 = "2026-10-22T15:00:00.000Z";
const T2 = "2026-10-22T15:01:00.000Z";
const T3 = "2026-10-22T15:02:00.000Z";
const T4 = "2026-10-22T15:03:00.000Z";

async function main(): Promise<void> {
  const root = `/tmp/mif-workspace-history-poc-${Date.now()}`;
  const result = await analyseAndArchiveWorkspaceSession({
    mode: "alternating", sessionName: "History Example", profile: "continuator", silenceThresholdSeconds: 1,
    files: Object.freeze([
      { name: "0001-input.mid", bytes: singleTrackFixture("Player", [60, 62]) },
      { name: "0002-generated.mid", bytes: singleTrackFixture("Continuator", [64, 67]) }
    ])
  }, root, () => T1);
  const folder = result.sessionDirectoryPath;
  const initial = loadMifDocument(result.documentJson).document;
  let timeline = listWorkspaceHistory(folder);
  assertEqual(timeline.length, 1, "new Workspace session automatically archives its first MIF document");
  assertEqual(timeline[0]?.kind, "analysis-created", "initial event records its purpose");
  assertEqual(timeline[0]?.snapshotId, result.historyEntry.snapshotId, "initial event and API result refer to the same snapshot");
  assertEqual((await restoreMifDocumentSnapshot(await loadWorkspaceHistorySnapshot(folder, result.historyEntry.snapshotId))).id, initial.id,
    "archived Workspace document is usable and integrity checked");
  const initialArchivePath = join(folder, "history", "snapshots", `${result.historyEntry.snapshotId.slice(7)}.snapshot.json.gz`);
  assert(existsSync(initialArchivePath), "compressed history file exists on disk");
  assert(readFileSync(initialArchivePath).length < result.documentJson.length, "compressed history uses less disk space than formatted JSON");

  const draft = {
    schemaVersion: "mif-interpretation-draft-0.1" as const,
    mifDocumentId: initial.id,
    interactionSessionId: initial.interaction.sessions[0]!.id,
    exportedAt: T2,
    annotations: Object.freeze([{
      id: "therapist-review-1", createdAt: T2, authorLabel: "Therapist", perspective: "therapist" as const,
      claimContent: "Patient may have responded to an external musical intervention.",
      claimStatus: "proposed" as const, evidenceRelationType: "supports" as const,
      evidenceIds: Object.freeze([initial.interaction.sequences[0]!.id])
    }])
  };
  const merged = mergeInterpretationDraft(initial, draft, { idFactory: new RandomIdFactory(), now: () => T2 });
  const reviewedPath = join(folder, "History-Example.reviewed.mif.json");
  const saved = await saveReviewedMifDocument(result.analysisDocumentPath, initial, merged.document, reviewedPath, T2);
  assert(saved.archived !== undefined, "a Workspace review automatically creates persistent history");
  timeline = listWorkspaceHistory(folder);
  assertEqual(timeline.length, 2, "unchanged initial state was deduplicated rather than copied to the event log");
  assertEqual(timeline[1]?.kind, "interpretation-reviewed", "successful review is recorded");
  assertEqual(timeline[1]?.parentSnapshotId, timeline[0]?.snapshotId, "review has its source document as parent");
  const reviewedV1 = saved.archived!.reviewed.snapshotId;
  assertEqual(loadMifDocument(new TextDecoder().decode(readFileSync(reviewedPath))).document.interpretation.claims.length,
    merged.document.interpretation.claims.length, "actual reviewed output was saved");
  const claim = merged.claims[0]!;
  const agent = merged.responsibleAgents[0]!;
  const revised = applyClaimStatusRevision(merged.document, Object.freeze<ClaimStatusRevision>({
    id: "history-example:status-revision-1", entityType: "mif:ClaimStatusRevision", claimRef: reference(claim),
    fromStatus: "proposed", toStatus: "contested", reason: "Alternative musical explanation is plausible",
    evidenceRefs: Object.freeze([]), justificationRefs: Object.freeze([]),
    responsibleAgentRef: reference(agent), recordedAt: T3
  }));
  const savedAgain = await saveReviewedMifDocument(reviewedPath, merged.document, revised, reviewedPath, T3);
  assert(savedAgain.archived !== undefined, "status revision saved to the same reviewed file is archived");
  timeline = listWorkspaceHistory(folder);
  assertEqual(timeline.length, 3, "later review creates another version, without duplication of the previous content");
  assertEqual(timeline[2]?.parentSnapshotId, reviewedV1, "status revision is linked to the reviewed state it replaced");
  assertEqual((await restoreMifDocumentSnapshot(await loadWorkspaceHistorySnapshot(folder, reviewedV1))).interpretation.claims.find(c => c.id === claim.id)?.status,
    "proposed", "previous reviewed status is still accessible");
  assertEqual((await restoreMifDocumentSnapshot(await loadWorkspaceHistorySnapshot(folder, savedAgain.archived!.reviewed.snapshotId))).interpretation.claims.find(c => c.id === claim.id)?.status,
    "contested", "new review status is accessible");
  assertEqual(loadMifDocument(new TextDecoder().decode(readFileSync(reviewedPath))).document.interpretation.claims.find(c => c.id === claim.id)?.status,
    "contested", "current Workspace reviewed file contains the latest status");

  // The common CLI pattern rereads the ORIGINAL analysis but replaces an existing
  // .reviewed.mif.json output. The previous reviewed output must remain archived.
  const revisedAgain = applyClaimStatusRevision(revised, Object.freeze<ClaimStatusRevision>({
    id: "history-example:status-revision-2", entityType: "mif:ClaimStatusRevision", claimRef: reference(claim),
    fromStatus: "contested", toStatus: "undetermined", reason: "Evidence could not decide between explanations",
    evidenceRefs: Object.freeze([]), justificationRefs: Object.freeze([]),
    responsibleAgentRef: reference(agent), recordedAt: T4
  }));
  const overwritten = await saveReviewedMifDocument(result.analysisDocumentPath, initial, revisedAgain, reviewedPath, T4);
  assert(overwritten.archived?.previousOutput !== undefined, "overwriting an earlier reviewed file archives its old contents first");
  assertEqual(overwritten.archived!.previousOutput!.snapshotId, savedAgain.archived!.reviewed.snapshotId,
    "pre-overwrite checkpoint is linked to the exact document replaced");
  assertEqual(overwritten.archived!.reviewed.parentSnapshotId, savedAgain.archived!.reviewed.snapshotId,
    "new review records the prior output as its parent, not the earlier raw analysis");
  timeline = listWorkspaceHistory(folder);
  assertEqual(timeline.length, 5, "pre-overwrite and replacement are both recorded without modifying earlier entries");
  assertEqual(loadMifDocument(new TextDecoder().decode(readFileSync(reviewedPath))).document.interpretation.claims.find(c => c.id === claim.id)?.status,
    "undetermined", "the latest file reflects its most recent explicit revision");

  // Independently altered archive contents must never pass integrity verification.
  const corruptedPath = join(folder, "history", "snapshots", `${reviewedV1.slice(7)}.snapshot.json.gz`);
  const envelope = JSON.parse(new TextDecoder().decode(gunzipSync(readFileSync(corruptedPath))));
  envelope.documentJson = envelope.documentJson.replace('"0.4a"', '"0.4b"');
  writeFileSync(corruptedPath, gzipSync(Buffer.from(JSON.stringify(envelope), "utf8")));
  let detectedCorruption = false;
  try { await loadWorkspaceHistorySnapshot(folder, reviewedV1); } catch { detectedCorruption = true; }
  assert(detectedCorruption, "archive corruption is rejected, not silently attributed to old evidence");

  let rejectedUnsafeId = false;
  try { await loadWorkspaceHistorySnapshot(folder, "../../source-manifest.json"); } catch { rejectedUnsafeId = true; }
  assert(rejectedUnsafeId, "history loader rejects non-content-addressed paths");
  assertEqual(listWorkspaceHistory(folder).length, 5, "an invalid snapshot does not rewrite historical event metadata");
  assertEqual(basename(dirname(result.analysisDocumentPath)), result.sessionDirectoryName, "history remains session-local");
  console.log("workspace-history-persistence-test: PASS");
}
await main();
