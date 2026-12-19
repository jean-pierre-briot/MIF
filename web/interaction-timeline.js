/* MIF Interaction Timeline — focus + context projection, read-only scientific view.
   No new Pattern, Situation, turn or forced-play classification is inferred here. */
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const W = 980, LEFT = 152, RIGHT = 24, WIDTH = W - LEFT - RIGHT;
  const palette = ["#376f9d", "#258273", "#ad7a41", "#7865a3", "#a45b69", "#557c82"];
  const state = {
    timeline: null, serial: 0, evidenceIds: [], draftDocumentId: "", drafts: [],
    candidates: [], detail: null, context: false, manual: false
  };
  const $ = id => document.getElementById(id);
  const fmt = n => Number(n).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const svg = (name, attrs = {}, value = undefined) => {
    const node = document.createElementNS(NS, name);
    for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, String(val));
    if (value !== undefined) node.textContent = String(value);
    return node;
  };
  const make = (name, className = "", text = "") => {
    const node = document.createElement(name);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const sequenceMap = () => new Map((state.timeline?.sequences || []).map(item => [item.id, item]));
  const relationMap = () => new Map((state.timeline?.relations || []).map(item => [item.id, item]));
  const selectedSequences = () => {
    const byId = sequenceMap(), relations = relationMap(), ids = new Set();
    for (const id of state.evidenceIds) {
      if (byId.has(id)) ids.add(id);
      const relation = relations.get(id);
      if (relation) { ids.add(relation.sourceId); ids.add(relation.targetId); }
    }
    return ids;
  };
  const hasCurrentEvidence = () => !!(state.timeline && state.draftDocumentId === state.timeline.documentId);

  function renderMessage(text) { $("tlMessage").textContent = text; }
  function setContext(value) { state.context = value; $("tlShowContext").checked = value; }
  function setWindow(start, end) {
    const extent = state.timeline?.extent;
    if (!extent) return;
    const full = Math.max(0.01, extent.endSeconds - extent.startSeconds);
    const requestedSpan = Math.min(full, Math.max(1.5, end - start));
    const center = (start + end) / 2;
    const s = full <= requestedSpan ? extent.startSeconds :
      clamp(center - requestedSpan / 2, extent.startSeconds, extent.endSeconds - requestedSpan);
    state.detail = { startSeconds: s, endSeconds: s + requestedSpan };
  }
  function focusEvidence() {
    const byId = sequenceMap();
    const sequences = [...selectedSequences()].map(id => byId.get(id)).filter(Boolean);
    if (!sequences.length) return false;
    const start = Math.min(...sequences.map(item => item.startSeconds));
    const end = Math.max(...sequences.map(item => item.endSeconds));
    const margin = Math.max(1.5, (end - start) * .13);
    setWindow(start - margin, end + margin);
    state.manual = false;
    setContext(false);
    draw();
    return true;
  }
  function plot(holder, windowRange, overview) {
    holder.replaceChildren();
    const data = state.timeline;
    if (!data?.extent) return;
    const agents = data.agents.length ? data.agents : [{ id: "empty", label: "Unresolved producer" }];
    const rowH = overview ? 24 : 52;
    const top = overview ? 24 : 34;
    const height = top + agents.length * rowH + (overview ? 33 : 49);
    const chart = svg("svg", { viewBox: `0 0 ${W} ${height}`, role: "img",
      "aria-label": overview ? "Whole session and current detail window" : "Sequences in the selected time interval" });
    const start = windowRange.startSeconds, end = windowRange.endSeconds;
    const span = Math.max(.001, end - start);
    const x = sec => LEFT + (sec - start) / span * WIDTH;
    const selected = selectedSequences();
    const lanes = new Map(agents.map((agent, i) => [agent.id, i]));
    const useEvidenceFilter = !overview && !state.context && hasCurrentEvidence() && selected.size > 0;
    const colour = new Map(agents.map((agent, i) => [agent.id, palette[i % palette.length]]));
    // Grid and time axis: time is always absolute relative to the recorded session.
    for (let k = 0; k <= 5; k++) {
      const t = start + span * k / 5;
      const axisX = x(t);
      chart.appendChild(svg("line", { x1: axisX, x2: axisX, y1: 13, y2: top + agents.length * rowH,
        class: "tl-grid-line" }));
      chart.appendChild(svg("text", { x: axisX, y: height - 12, "font-size": 12,
        fill: "#586977", "text-anchor": k === 0 ? "start" : k === 5 ? "end" : "middle" }, `${fmt(t)} s`));
    }
    for (const [index, agent] of agents.entries()) {
      const y = top + index * rowH;
      const shortLabel = agent.label.length > 19 ? agent.label.slice(0, 18) + "…" : agent.label;
      const text = svg("text", { x: LEFT - 12, y: y + rowH / 2 + 4,
        "text-anchor": "end", "font-size": overview ? 12 : 13, fill: "#243a4c" }, shortLabel);
      text.appendChild(svg("title", {}, agent.label));
      chart.appendChild(text);
      chart.appendChild(svg("line", { x1: LEFT, x2: W - RIGHT, y1: y + rowH / 2 + 9,
        y2: y + rowH / 2 + 9, stroke: "#eef2f5" }));
    }
    // All-session context always displays every sequence. Focus is evidence-only by default.
    for (const seq of data.sequences) {
      if (seq.endSeconds < start || seq.startSeconds > end) continue;
      if (useEvidenceFilter && !selected.has(seq.id)) continue;
      const lane = lanes.get(seq.agentId || "mif:unresolved-producer");
      if (lane === undefined) continue;
      const begin = Math.max(start, seq.startSeconds), finish = Math.min(end, seq.endSeconds);
      const left = clamp(x(begin), LEFT, W - RIGHT);
      const width = Math.max(2, x(finish) - left);
      const y = top + lane * rowH + (overview ? 4 : 8);
      const rect = svg("rect", { x: left, y, width, height: overview ? 14 : 31, rx: overview ? 3 : 5,
        fill: colour.get(seq.agentId || "mif:unresolved-producer") || "#64748b",
        opacity: selected.size && !selected.has(seq.id) ? .42 : .90,
        stroke: selected.has(seq.id) ? "#182d3e" : "#fff", "stroke-width": selected.has(seq.id) ? 2.4 : 1,
        class: "tl-seq" });
      const tooltip = `${seq.label}\n${seq.agentLabel} (${seq.attributionStatus})\n` +
        `${fmt(seq.startSeconds)}–${fmt(seq.endSeconds)} s\n${seq.id}`;
      rect.appendChild(svg("title", {}, tooltip));
      chart.appendChild(rect);
      if (!overview) {
        rect.setAttribute("tabindex", "0");
        rect.setAttribute("role", "button");
        rect.setAttribute("aria-label", `Add ${seq.label} as evidence`);
        const choose = () => {
          if (!hasCurrentEvidence()) { renderMessage("This historical version is read-only relative to the current review document."); return; }
          const cb = window.mifTimelineAddSequenceEvidence;
          if (typeof cb === "function") cb(seq);
        };
        rect.addEventListener("click", choose);
        rect.addEventListener("keydown", ev => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); choose(); }
        });
        if (width >= 42) {
          const index = data.sequences.findIndex(item => item.id === seq.id) + 1;
          chart.appendChild(svg("text", { x: left + 7, y: y + 20, fill: "white", "font-size": 12,
            "pointer-events": "none" }, `S${index}`));
        }
      }
    }
    // A translucent viewport in the global context prevents losing the episode in the whole recording.
    if (overview && state.detail) {
      chart.appendChild(svg("rect", { x: clamp(x(state.detail.startSeconds), LEFT, W - RIGHT), y: 12,
        width: Math.max(3, Math.min(W - RIGHT, x(state.detail.endSeconds)) - Math.max(LEFT, x(state.detail.startSeconds))),
        height: agents.length * rowH + 17, fill: "#a6bac8", "fill-opacity": ".14",
        stroke: "#294d6b", "stroke-width": "2", "pointer-events": "none", rx: 2 }));
    }
    if (overview) {
      chart.style.cursor = "crosshair";
      chart.setAttribute("tabindex", "0");
      chart.setAttribute("role", "button");
      chart.setAttribute("aria-label", "Click to center the detailed timeline on this moment");
      chart.addEventListener("click", ev => {
        const rect = chart.getBoundingClientRect();
        const px = (ev.clientX - rect.left) / Math.max(1, rect.width) * W;
        const t = start + clamp((px - LEFT) / WIDTH, 0, 1) * span;
        const currentSpan = state.detail ? state.detail.endSeconds - state.detail.startSeconds : Math.min(22, span);
        setWindow(t - currentSpan / 2, t + currentSpan / 2);
        state.manual = true;
        setContext(true);
        draw();
      });
      chart.addEventListener("keydown", ev => {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); focusEvidence(); }
      });
    }
    holder.appendChild(chart);
  }
  function summarizeRelations() {
    const holder = $("tlRelations"); holder.replaceChildren();
    if (!state.timeline) return;
    const byId = sequenceMap();
    const byRelation = relationMap();
    const index = new Map(state.timeline.sequences.map((item, n) => [item.id, n + 1]));
    let count = 0;
    for (const id of state.evidenceIds) {
      const relation = byRelation.get(id);
      if (!relation) continue;
      const s = byId.get(relation.sourceId), t = byId.get(relation.targetId);
      if (!s || !t) continue;
      const el = make("span", "tl-statement", `${relation.relationType} · S${index.get(s.id)} → S${index.get(t.id)}`);
      el.title = `${relation.id}\n${s.label}\n${t.label}`;
      holder.appendChild(el); count++;
    }
    if (!count && hasCurrentEvidence()) holder.appendChild(make("span", "ki-note", "Select temporal relations to highlight their endpoint sequences."));
  }
  function drawStatements() {
    const target = $("tlStatements"); target.replaceChildren();
    if (!state.timeline) return;
    const byRelation = relationMap(), bySequence = sequenceMap();
    const focusIds = selectedSequences();
    const currentlyVisible = new Set(state.timeline.sequences.filter(item => state.detail &&
      item.startSeconds <= state.detail.endSeconds && item.endSeconds >= state.detail.startSeconds).map(item => item.id));
    const applies = ids => ids.some(id => focusIds.has(id) || currentlyVisible.has(id));
    const note = (text, kind, status, origin) => {
      const clipped = text.length > 170 ? text.slice(0, 167) + "…" : text;
      const className = status === "proposed" || status === "undetermined" ? "proposed" :
        status === "contested" ? "contested" : status === "rejected" || status === "superseded" ? status : "";
      const block = make("div", `tl-statement ${className}`, clipped);
      block.title = text;
      block.appendChild(make("small", "", `${kind} · ${status} · ${origin}`));
      target.appendChild(block);
    };
    let visible = 0;
    for (const claim of state.timeline.statements) {
      if (!applies(claim.sequenceIds)) continue;
      note(claim.content, claim.statementType, claim.status, "archived"); visible++;
      if (visible >= 5) break;
    }
    if (hasCurrentEvidence()) for (const draft of state.drafts) {
      if (visible >= 6) break;
      const ids = new Set();
      for (const ref of draft.evidenceIds || []) {
        if (bySequence.has(ref)) ids.add(ref);
        const rel = byRelation.get(ref);
        if (rel) { ids.add(rel.sourceId); ids.add(rel.targetId); }
      }
      if (!applies([...ids])) continue;
      note(draft.claimContent, draft.statementType || "unspecified", draft.claimStatus || "proposed", "unsaved draft");
      visible++;
    }
    for (const candidate of state.candidates || []) {
      if (visible >= 7) break;
      if (!applies(candidate.sequenceIds || [])) continue;
      note("Candidate pattern: before → overlaps → before (not yet a recorded Situation)",
        "recognized configuration", "proposed", "read-only recognizer"); visible++;
    }
    if (!visible) target.appendChild(make("span", "ki-note", "No recorded or draft statement linked to the visible episode."));
  }
  function draw() {
    const data = state.timeline;
    if (!data?.extent) return;
    if (!state.detail) setWindow(data.extent.startSeconds, data.extent.startSeconds + Math.min(22, data.extent.endSeconds - data.extent.startSeconds));
    plot($("tlOverview"), data.extent, true);
    plot($("tlDetail"), state.detail, false);
    summarizeRelations(); drawStatements();
    const count = selectedSequences().size;
    const relations = state.evidenceIds.filter(id => relationMap().has(id)).length;
    const mode = count && !state.context && hasCurrentEvidence() ? "evidence only" : "all sequences in this window";
    const time = `${fmt(state.detail.startSeconds)}–${fmt(state.detail.endSeconds)} s`;
    renderMessage(`${data.sequences.length} reconstructed sequences · ${data.agents.length} agent lane(s) · ` +
      `${count} selected sequence(s), ${relations} relation(s) · detail ${time} (${mode}).`);
    $("tlFocusEvidence").disabled = !count || !hasCurrentEvidence();
    $("tlZoomIn").disabled = false; $("tlZoomOut").disabled = false;
  }
  function zoom(factor) {
    if (!state.detail) return;
    const mid = (state.detail.startSeconds + state.detail.endSeconds) / 2;
    const halfSpan = (state.detail.endSeconds - state.detail.startSeconds) * factor / 2;
    setWindow(mid - halfSpan, mid + halfSpan); draw();
  }
  function reset() {
    state.serial++; state.timeline = null; state.evidenceIds = []; state.draftDocumentId = "";
    state.drafts = []; state.candidates = []; state.detail = null; state.context = false; state.manual = false;
    $("interactionTimeline").hidden = true;
    $("tlOverview").replaceChildren(); $("tlDetail").replaceChildren();
    $("tlStatements").replaceChildren(); $("tlRelations").replaceChildren();
    $("tlMessage").textContent = ""; setContext(false);
  }
  async function load(snapshotPath, expectedSnapshotId, expectedDocumentId) {
    const token = ++state.serial;
    state.timeline = null; state.detail = null;
    $("interactionTimeline").hidden = false;
    renderMessage("Loading the archived sequence timeline…");
    try {
      const result = await fetch(`${snapshotPath}/knowledge/timeline`, { cache: "no-store" });
      if (!result.ok) throw new Error(`HTTP ${result.status}`);
      const { snapshotId, timeline } = await result.json();
      if (token !== state.serial) return;
      if (snapshotId !== expectedSnapshotId || timeline.snapshotId !== expectedSnapshotId || timeline.documentId !== expectedDocumentId) {
        throw new Error("The retrieved timeline does not match the requested scientific snapshot");
      }
      state.timeline = timeline;
      if (!timeline.extent) { renderMessage("No reconstructed sequence in this scientific snapshot."); return; }
      if (!focusEvidence()) {
        setWindow(timeline.extent.startSeconds, timeline.extent.startSeconds + Math.min(22,
          timeline.extent.endSeconds - timeline.extent.startSeconds));
        draw();
      }
    } catch (error) {
      if (token !== state.serial) return;
      renderMessage(`Interaction timeline unavailable: ${error.message}`);
    }
  }
  function setEvidence(items, documentId) {
    const ids = (items || []).map(item => typeof item === "string" ? item : item.id).filter(Boolean);
    const changed = ids.join("|") !== state.evidenceIds.join("|") || state.draftDocumentId !== documentId;
    state.evidenceIds = ids;
    state.draftDocumentId = documentId || "";
    if (state.timeline && changed && hasCurrentEvidence() && !focusEvidence()) draw();
  }
  function setDrafts(items) { state.drafts = (items || []).slice(); drawStatements(); }
  function setCandidates(items) { state.candidates = (items || []).slice(); drawStatements(); }
  $("tlFocusEvidence").addEventListener("click", () => { if (!focusEvidence()) renderMessage("Select a temporal relation or sequence first."); });
  $("tlZoomIn").addEventListener("click", () => zoom(.65));
  $("tlZoomOut").addEventListener("click", () => zoom(1.55));
  $("tlShowContext").addEventListener("change", ev => { state.context = ev.target.checked; draw(); });
  window.mifTimeline = Object.freeze({ reset, load, setEvidence, setDrafts, setCandidates });
})();
