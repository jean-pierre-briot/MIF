import { phraseGapConfiguration, type PhraseGapConfiguration } from "../analysis/services/phrase-gap.js";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { projectPersistedSessionAnalysis } from "../analysis/services/persisted-session-analysis.js";
import { loadMifDocument } from "../document/load-document.js";
import { restoreMifDocumentSnapshot } from "../document/snapshot.js";
import { buildSessionMetricsViewModel } from "../presentation/session-metrics-view.js";
import {
  analyseAndArchiveWorkspaceSession,
  inspectWorkspaceMidi,
  listWorkspaceSessions,
  safeWorkspaceName
} from "../workspace/session-workspace.js";
import { listWorkspaceHistory, loadWorkspaceHistorySnapshot, type WorkspaceHistoryEntry } from "../workspace/history.js";
import { projectClaimWhy, projectSnapshotKnowledge } from "../workspace/knowledge-inspector.js";
import { projectInteractionTimeline } from "../workspace/interaction-timeline.js";
import { explainTemporalRelation } from "../interaction/services/temporal-relation-explanation.js";
import { recognizeTemporalSituations } from "../interaction/patterns/temporal-situation-recognizer.js";
import type {
  WorkspaceAnalysisRequest,
  WorkspaceImportMode,
  WorkspaceProfileId,
  WorkspaceTrackMapping,
  WorkspaceUploadFile
} from "../workspace/model.js";

const cwd = process.cwd();
const webRoot = resolve(cwd, "web");
const workspaceRoot = resolve(cwd, "workspace", "sessions");
const args = process.argv.slice(2);
const portFlag = args.find(value => value.startsWith("--port="));
const port = portFlag ? Number.parseInt(portFlag.slice("--port=".length), 10) : 8765;
const autoOpen = !args.includes("--no-open");
const maxBodyBytes = 250 * 1024 * 1024;

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid workspace port: ${String(port)}`);

interface JsonUploadFile {
  readonly name?: unknown;
  readonly relativePath?: unknown;
  readonly base64?: unknown;
}

function sendJson(response: any, status: number, value: unknown): void {
  const body = `${JSON.stringify(value, null, 2)}\n`;
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store"
  });
  response.end(body);
}

function sendBytes(response: any, status: number, bytes: Uint8Array, contentType: string): void {
  response.writeHead(status, {
    "content-type": contentType,
    "content-length": bytes.length,
    "cache-control": "no-store"
  });
  response.end(bytes);
}

function contentType(path: string): string {
  switch (extname(path).toLowerCase()) {
    case ".html": return "text/html; charset=utf-8";
    case ".json": return "application/json; charset=utf-8";
    case ".js": return "text/javascript; charset=utf-8";
    case ".css": return "text/css; charset=utf-8";
    case ".mid":
    case ".midi": return "audio/midi";
    default: return "application/octet-stream";
  }
}

async function readJson(request: any): Promise<any> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of request) {
    const bytes = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    total += bytes.length;
    if (total > maxBodyBytes) throw new Error(`Request exceeds ${Math.round(maxBodyBytes / 1024 / 1024)} MB limit`);
    chunks.push(bytes);
  }
  const body = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)));
  if (body.length === 0) return {};
  return JSON.parse(body.toString("utf8"));
}

function uploadFile(value: JsonUploadFile, index: number): WorkspaceUploadFile {
  if (!value || typeof value !== "object") throw new Error(`Uploaded file ${index + 1} is invalid`);
  if (typeof value.name !== "string" || !value.name.trim()) throw new Error(`Uploaded file ${index + 1} has no name`);
  if (typeof value.base64 !== "string" || !value.base64) throw new Error(`Uploaded file ${value.name} has no data`);
  const bytes = new Uint8Array(Buffer.from(value.base64, "base64"));
  return Object.freeze({
    name: basename(value.name),
    ...(typeof value.relativePath === "string" && value.relativePath ? { relativePath: value.relativePath } : {}),
    bytes
  });
}

function parseMode(value: unknown): WorkspaceImportMode {
  if (value === "two-track" || value === "alternating") return value;
  throw new Error(`Unsupported import mode ${String(value)}`);
}

function parseProfile(value: unknown): WorkspaceProfileId {
  if (value === "generic" || value === "continuator" || value === "guided") return value;
  throw new Error(`Unsupported reconstruction profile ${String(value)}`);
}

function parseTrackMappings(value: unknown): readonly WorkspaceTrackMapping[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) throw new Error("trackMappings must be an array");
  return Object.freeze(value.map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`Track mapping ${index + 1} is invalid`);
    const record = item as Record<string, unknown>;
    if (!Number.isInteger(record.trackIndex) || Number(record.trackIndex) < 0) throw new Error(`Track mapping ${index + 1} has an invalid trackIndex`);
    if (record.sourceKind !== "humanInput" && record.sourceKind !== "generatedOutput" && record.sourceKind !== "referencePerformer" && record.sourceKind !== "annotation" && record.sourceKind !== "unknown") {
      throw new Error(`Track mapping ${index + 1} has an invalid sourceKind`);
    }
    if (typeof record.label !== "string" || !record.label.trim()) throw new Error(`Track mapping ${index + 1} has no label`);
    return Object.freeze({
      trackIndex: Number(record.trackIndex),
      sourceKind: record.sourceKind,
      label: record.label.trim(),
      ...(typeof record.producerKey === "string" && record.producerKey.trim()
        ? { producerKey: record.producerKey.trim() } : {})
    });
  }));
}

function publicSessionLinks(sessionName: string): Readonly<Record<string, string>> {
  const encoded = encodeURIComponent(sessionName);
  return Object.freeze({
    metricsView: `/api/sessions/${encoded}/metrics-view`,
    analysisDocument: `/api/sessions/${encoded}/analysis`,
    manifest: `/api/sessions/${encoded}/manifest`,
    history: `/api/sessions/${encoded}/history`
  });
}

/** A history lookup must remain inside an existing session, and refer to an indexed event. */
function historyContext(sessionNameRaw: string, snapshotDigest: string, eventId?: string): Readonly<{
  readonly sessionDirectory: string;
  readonly snapshotId: string;
  readonly event: WorkspaceHistoryEntry;
}> | null {
  const name = decodeURIComponent(sessionNameRaw);
  if (name !== safeWorkspaceName(name)) throw new Error("Invalid session name");
  const sessionDirectory = join(workspaceRoot, name);
  if (!existsSync(join(sessionDirectory, "source-manifest.json"))) return null;
  const snapshotId = `sha256:${snapshotDigest}`;
  if (eventId !== undefined && !/^[a-f0-9-]{36}$/.test(eventId)) throw new Error("Invalid history event identifier");
  const event = listWorkspaceHistory(sessionDirectory).find(item =>
    item.snapshotId === snapshotId && (eventId === undefined || item.eventId === eventId));
  if (!event) return null;
  return { sessionDirectory, snapshotId, event };
}

function serveSessionFile(response: any, sessionNameRaw: string, kind: string): void {
  const sessionName = safeWorkspaceName(decodeURIComponent(sessionNameRaw));
  let fileName: string;
  if (kind === "metrics-view") fileName = `${sessionName}.metrics-view.json`;
  else if (kind === "analysis") fileName = `${sessionName}.analysis.mif.json`;
  else if (kind === "manifest") fileName = "source-manifest.json";
  else throw new Error(`Unsupported session resource ${kind}`);
  const path = join(workspaceRoot, sessionName, fileName);
  if (!existsSync(path)) {
    sendJson(response, 404, { error: `Session resource not found: ${sessionName}/${fileName}` });
    return;
  }
  sendBytes(response, 200, readFileSync(path), "application/json; charset=utf-8");
}

const server = createServer(async (request: any, response: any) => {
  try {
    const url = new URL(request.url || "/", `http://${request.headers.host || `127.0.0.1:${port}`}`);
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/web/metrics-report.html")) {
      sendBytes(response, 200, readFileSync(join(webRoot, "metrics-report.html")), "text/html; charset=utf-8");
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, { status: "ok", prototypeVersion: "0.4.0-alpha.7-investigation.2", workspaceRoot });
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/sessions") {
      const sessions = listWorkspaceSessions(workspaceRoot).map(name => ({ name, links: publicSessionLinks(name) }));
      sendJson(response, 200, { sessions });
      return;
    }
    // Read-only history endpoints. Snapshot identifiers are strict SHA-256 hex,
    // not arbitrary filesystem paths; history is local to the selected session.
    const historyMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/history$/);
    if (request.method === "GET" && historyMatch) {
      const suppliedName = decodeURIComponent(historyMatch[1]!);
      if (suppliedName !== safeWorkspaceName(suppliedName)) throw new Error("Invalid session name");
      const sessionPath = join(workspaceRoot, suppliedName);
      if (!existsSync(join(sessionPath, "source-manifest.json"))) {
        sendJson(response, 404, { error: "Session not found" });
        return;
      }
      const history = listWorkspaceHistory(sessionPath).map(entry => ({
        ...entry,
        snapshotUrl: `/api/sessions/${encodeURIComponent(suppliedName)}/history/sha256-${entry.snapshotId.slice(7)}`
      }));
      sendJson(response, 200, { sessionName: suppliedName, history });
      return;
    }
    const snapshotMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/history\/sha256-([a-f0-9]{64})$/);
    if (request.method === "GET" && snapshotMatch) {
      const suppliedName = decodeURIComponent(snapshotMatch[1]!);
      if (suppliedName !== safeWorkspaceName(suppliedName)) throw new Error("Invalid session name");
      const sessionPath = join(workspaceRoot, suppliedName);
      if (!existsSync(join(sessionPath, "source-manifest.json"))) {
        sendJson(response, 404, { error: "Session not found" });
        return;
      }
      const snapshotId = `sha256:${snapshotMatch[2]!}`;
      if (!existsSync(join(sessionPath, "history", "snapshots", `${snapshotMatch[2]!}.snapshot.json.gz`))) {
        sendJson(response, 404, { error: "Historical snapshot not found" });
        return;
      }
      const archived = await loadWorkspaceHistorySnapshot(sessionPath, snapshotId);
      sendJson(response, 200, archived);
      return;
    }
    // Small read-only scientific projections; do not return whole archived documents to the UI.
    const knowledgeMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/history\/sha256-([a-f0-9]{64})\/knowledge$/);
    if (request.method === "GET" && knowledgeMatch) {
      const context = historyContext(knowledgeMatch[1]!, knowledgeMatch[2]!, url.searchParams.get("event") ?? undefined);
      if (!context) { sendJson(response, 404, { error: "Historical session snapshot not found" }); return; }
      const envelope = await loadWorkspaceHistorySnapshot(context.sessionDirectory, context.snapshotId);
      const document = await restoreMifDocumentSnapshot(envelope);
      const parent = context.event.parentSnapshotId;
      const parentDocument = parent
        ? await restoreMifDocumentSnapshot(await loadWorkspaceHistorySnapshot(context.sessionDirectory, parent))
        : undefined;
      sendJson(response, 200, {
        event: context.event,
        view: projectSnapshotKnowledge(document, context.snapshotId,
          parent && parentDocument ? { snapshotId: parent, document: parentDocument } : undefined)
      });
      return;
    }
    // Focus+context Interaction Timeline: read-only, pinned to a recorded scientific snapshot.
    const timelineMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/history\/sha256-([a-f0-9]{64})\/knowledge\/timeline$/);
    if (request.method === "GET" && timelineMatch) {
      const context = historyContext(timelineMatch[1]!, timelineMatch[2]!);
      if (!context) { sendJson(response, 404, { error: "Historical session snapshot not found" }); return; }
      const envelope = await loadWorkspaceHistorySnapshot(context.sessionDirectory, context.snapshotId);
      const document = await restoreMifDocumentSnapshot(envelope);
      sendJson(response, 200, { snapshotId: context.snapshotId, timeline: projectInteractionTimeline(document, context.snapshotId) });
      return;
    }
    const whyMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/history\/sha256-([a-f0-9]{64})\/knowledge\/claims\/([^/]+)$/);
    if (request.method === "GET" && whyMatch) {
      const context = historyContext(whyMatch[1]!, whyMatch[2]!);
      if (!context) { sendJson(response, 404, { error: "Historical session snapshot not found" }); return; }
      const claimId = decodeURIComponent(whyMatch[3]!);
      if (!claimId || claimId.length > 512) throw new Error("Invalid Claim identifier");
      const envelope = await loadWorkspaceHistorySnapshot(context.sessionDirectory, context.snapshotId);
      const document = await restoreMifDocumentSnapshot(envelope);
      sendJson(response, 200, {
        snapshotId: context.snapshotId,
        explanation: projectClaimWhy(document, claimId)
      });
      return;
    }
    // Read-only, snapshot-pinned recognition of a composed temporal Pattern.
    const patternMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/history\/sha256-([a-f0-9]{64})\/knowledge\/patterns$/);
    if (request.method === "GET" && patternMatch) {
      const context = historyContext(patternMatch[1]!, patternMatch[2]!);
      if (!context) { sendJson(response, 404, { error: "Historical session snapshot not found" }); return; }
      const selected = url.searchParams.getAll("relation");
      if (selected.length === 0) { sendJson(response, 400, { error: "Select at least one recorded temporal relation" }); return; }
      if (selected.length > 40 || selected.some(id => !id || id.length > 512)) {
        sendJson(response, 400, { error: "Invalid temporal relation selection" }); return;
      }
      const archived = await loadWorkspaceHistorySnapshot(context.sessionDirectory, context.snapshotId);
      const document = await restoreMifDocumentSnapshot(archived);
      sendJson(response, 200, { snapshotId: context.snapshotId,
        recognition: recognizeTemporalSituations(document, selected) });
      return;
    }
    const recognitionMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/history\/sha256-([a-f0-9]{64})\/knowledge\/relations\/([^/]+)$/);
    if (request.method === "GET" && recognitionMatch) {
      const context = historyContext(recognitionMatch[1]!, recognitionMatch[2]!);
      if (!context) { sendJson(response, 404, { error: "Historical session snapshot not found" }); return; }
      const relationId = decodeURIComponent(recognitionMatch[3]!);
      if (!relationId || relationId.length > 512) throw new Error("Invalid temporal relation identifier");
      const envelope = await loadWorkspaceHistorySnapshot(context.sessionDirectory, context.snapshotId);
      const document = await restoreMifDocumentSnapshot(envelope);
      sendJson(response, 200, { snapshotId: context.snapshotId, explanation: explainTemporalRelation(document, relationId) });
      return;
    }
    const sessionMatch = url.pathname.match(/^\/api\/sessions\/([^/]+)\/(metrics-view|analysis|manifest)$/);
    if (request.method === "GET" && sessionMatch) {
      serveSessionFile(response, sessionMatch[1]!, sessionMatch[2]!);
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/inspect-midi") {
      const body = await readJson(request);
      const file = uploadFile(body.file as JsonUploadFile, 0);
      sendJson(response, 200, { inspection: inspectWorkspaceMidi(file) });
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/analyze") {
      const body = await readJson(request) as Record<string, unknown>;
      const rawFiles = body.files;
      if (!Array.isArray(rawFiles)) throw new Error("files must be an array");
      const files = Object.freeze(rawFiles.map((item, index) => uploadFile(item as JsonUploadFile, index)));
      const threshold = Number(body.silenceThresholdSeconds ?? 1.0);
      let phraseGap: PhraseGapConfiguration | undefined;
      if (body.phraseGap !== undefined) {
        if (!body.phraseGap || typeof body.phraseGap !== "object") throw new Error("phraseGap must be an object");
        const gap = body.phraseGap as Record<string, unknown>;
        if (typeof gap.seconds !== "number" || typeof gap.origin !== "string") throw new Error("Invalid phrase gap configuration");
        phraseGap = phraseGapConfiguration(gap.seconds, gap.origin as PhraseGapConfiguration["origin"]);
      }
      const analysisRequest: WorkspaceAnalysisRequest = Object.freeze({
        mode: parseMode(body.mode),
        sessionName: typeof body.sessionName === "string" ? body.sessionName : "mif-session",
        profile: parseProfile(body.profile ?? "continuator"),
        silenceThresholdSeconds: threshold,
        ...(phraseGap ? { phraseGap } : {}),
        files,
        ...(body.trackMappings === undefined ? {} : { trackMappings: parseTrackMappings(body.trackMappings)! })
      });
      const result = await analyseAndArchiveWorkspaceSession(analysisRequest, workspaceRoot);
      sendJson(response, 200, {
        sessionName: result.sessionDirectoryName,
        archivedSnapshotId: result.historyEntry.snapshotId,
        links: publicSessionLinks(result.sessionDirectoryName),
        summary: result.summary,
        diagnostics: result.diagnostics,
        manifest: result.manifest,
        viewModel: result.viewModel
      });
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/project-view") {
      const body = await readJson(request) as Record<string, unknown>;
      if (typeof body.documentJson !== "string") throw new Error("documentJson must be a string");
      const loaded = loadMifDocument(body.documentJson);
      const projection = projectPersistedSessionAnalysis(loaded.document, {
        ...(typeof body.interactionSessionId === "string" ? { interactionSessionId: body.interactionSessionId } : {}),
        ...(typeof body.targetParticipantId === "string" ? { targetParticipantId: body.targetParticipantId } : {}),
        ...(typeof body.analysisPlanId === "string" ? { analysisPlanId: body.analysisPlanId } : {})
      });
      const viewModel = buildSessionMetricsViewModel(loaded.document, projection.analysis, new Date().toISOString());
      sendJson(response, 200, {
        viewModel,
        projection: {
          interactionSessionId: projection.analysis.interactionSessionId,
          targetParticipantId: projection.analysis.targetParticipantId,
          analysisPlanId: projection.analysisPlanId,
          sequenceRecords: projection.analysis.sequenceRecords.length,
          directionalPairs: projection.analysis.pairRecords.length
        }
      });
      return;
    }
    if (request.method === "GET" && url.pathname.startsWith("/web/")) {
      const relative = url.pathname.slice("/web/".length);
      if (!relative || relative.includes("..") || relative.includes("\\")) {
        sendJson(response, 400, { error: "Invalid web resource path" });
        return;
      }
      const path = join(webRoot, relative);
      if (!existsSync(path)) {
        sendJson(response, 404, { error: "Web resource not found" });
        return;
      }
      sendBytes(response, 200, readFileSync(path), contentType(path));
      return;
    }
    sendJson(response, 404, { error: `No route for ${request.method} ${url.pathname}` });
  } catch (cause) {
    console.error(cause);
    const message = cause instanceof Error ? cause.message : String(cause);
    sendJson(response, 400, { error: message });
  }
});

server.listen(port, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${port}/`;
  console.log("Music Interaction Framework — Local Session Workspace 0.4.0-alpha.7-investigation.2");
  console.log(`Workspace: ${workspaceRoot}`);
  console.log(`Open:      ${url}`);
  console.log("Stop:      Ctrl-C");
  if (autoOpen) {
    try {
      const command = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
      const commandArgs = process.platform === "win32" ? ["/c", "start", "", url] : [url];
      const child = spawn(command, commandArgs, { detached: true, stdio: "ignore" });
      child.unref();
    } catch (cause) {
      console.warn(`Could not open the browser automatically: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }
});
