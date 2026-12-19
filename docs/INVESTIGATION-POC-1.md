# Investigation PoC 1 — MIF 0.4.0-alpha.7-investigation.1

Source baseline: commit `f7ad7e6db5c463616f50743df0a6b17f5e6a3226` on `mif-justification-allen-poc`. This is an incremental, experimental release; the six-component reference model and MIF document schema remain unchanged.

## Run

```sh
npm ci
npm test
npm run workspace
```

Use the source mapping to assign the correct producers. For multi-track MIDI, note-bearing tracks are distinct Sources; confirm grouping, not simply the label or MIDI channel.

### 1. Metric display matrix

After an analysis or view load, the report offers rows for metrics and columns for participants or comparison groups. Select individual cells, entire rows or columns, all/none, or Suggested view, then Apply selection. Only selected charts are instantiated. Summaries can be filtered separately. The selection changes presentation/print only; it does not alter the document, recalculation, stored results or existing review draft. All metrics remain computed. The suggested configuration is deliberately compact for new views; older views initially display all charts. Selection is transient UI state and currently resets on loading another view.

### 2. Recurrence, intra-actor and inter-actor comparisons

- Each actor is compared with its **immediately preceding own** reconstructed contribution (none for the first one).
- Existing closest-preceding partner and closest-following partner comparisons remain. For following partners, the display and trajectory align on the original target actor's turn.
- Existing distribution similarities still describe complete reconstructed sequences. Their trend is not evidence of causal borrowing. The new **available-material** comparison uses reference notes that begin strictly before the target's first observed note onset. For phrase archives the time axis is synthetic, so this is file order, not confirmed audible playback.
- New comparison results: reference/target note counts; note-count chroma cosine; absolute-pitch LCS length and directed LCS coverage (length / target note count); longest contiguous exact-pitch match coverage; signed successive pitch-interval LCS coverage. Each stored result is input-bound to two InteractionSequences with versioned method, parameters, derivation, trajectory and summary. Same-time attacks within a sequence are ordered by ascending pitch.
- A missing pair is not a score of zero. When no reference note is available, its count is zero and the similarities are undefined; a genuine mismatch is zero. Interval LCS requires at least two notes per side. Quadratic comparisons beyond 4 million cells are skipped (null). All coverage ratios are directed, not symmetric. Reference length and very short target sequences bias interpretation. These pitch-only implementations use standard dynamic programming; they do not import MusiMetrics or assess intent, plagiarism, or clinical change.

### 3. Experimental phrase gap vs MIF segmentation

For Continuator profile, the workspace exposes a phrase gap value (Web default 1.0 s) *and* its provenance: unverified default, explicit assumption, or confirmed experimental setting. The value is passed independently of `silenceThresholdSeconds` (MIF's choice), persisted in the source manifest and analysis ParameterSet, and shown on the metrics view. Other profiles do not assume this default. An invalid or non-default value labelled as method default is rejected.

CLI:
```sh
npm run analyze:midi -- two-track session.mid results/session --profile=continuator --silence=0.8 --phrase-gap=1.0 --phrase-gap-confirmed
```
Use `--phrase-gap-confirmed` only for a confirmed experimental value and omit both flags to retain the unverified Web default on a Continuator profile. The phrase gap does not modify segmentation, establish a generation request, or estimate system latency.

### 4. Two exploratory observation-level projections

- **Onset-spacing regime candidate**: in a continuous MIDI trace, for each singly attributed participant, group exactly simultaneous attacks and compare all admissible two-phase splits; exclude the bridging IOI. Require at least 5 positive inter-onset intervals per phase, median ratio >=2.5, >=25% reduction in within-phase log-IOI absolute-deviation cost, >=70% directional support. Pick the admissible split maximizing the dispersion reduction (then median ratio), or abstain. Scope 12–512 distinct onsets. Evidence event IDs and rule parameters are in the view. Thresholds are exploratory and uncalibrated; this is not a general recognition of musical regimes.
- **Directional overlap observations**: report an attacking actor while another actor still has an older note according to MIDI note events (strict onset < attack < release). Simultaneous attacks do not create a direction by arbitrary order. Distinguish attacks with own older notes still held from attacks after release of own notes. Times are MIDI time and relative to first target attack. Neither silence perception nor generation/playback intention is inferred. Only actual continuous time (the multitrack adapter, not concatenated archives) is applicable.

Both are deterministic review-time projections from the observation layer, with explicit rule/method and evidence IDs. They are saved in the metrics view and reproducible from the MIF document; **not** new persistent AnalysisResults or automatically generated Claims. Boundary/overlap event IDs can be added manually to the existing review draft. Do not interpret only the boundary notes as sufficient support for a regime claim; the full phase evidence is in the view JSON.

## Validation and limitations

- Full TypeScript build and existing test suite; added previously standalone producer-grouping and metric-evolution tests, plus investigation-next tests.
- Legacy documents remain readable; new results reproject without recomputing persisted metrics. Observation-level diagnostics are refreshed by the new view projector.
- No patient recordings or private result documents are included. The UI retains its existing Plotly CDN dependency.
- Next: selectable longer reference windows / episode-level reconstruction, duration and polyphonic motif encodings, more balanced comparison normalization, assessment sensitivity to segmentation, additional regime dimensions and explicit scientific provenance/persistence of candidate regimes. Use this PoC for investigation, not automatic evaluation.
