# Investigation PoC 2 — MIF 0.4.0-alpha.7-investigation.2

Incremental extension of PoC 1. No change to the scientific MIF document schema, previous metric definitions or matrix.

## Producer identity

Every note-bearing track initially gets a distinct producer instance, with its own editable role and automatically generated label. Tracks with a shared explicitly selected instance share role and label. Renaming an instance does not change its identity; two instances with identical labels remain distinct (with a warning). Source identities and note provenance are preserved. The optional two-channel suggestion is a routing hypothesis to review. When more than one actor has the same role, automatic labels receive suffixes. The keys are scoped to the import, not persistent cross-session identities.

## Historical reference windows

For a reconstructed target contribution, the reference producer can be the target producer (self) or any other participant. Only singly attributed contributions are considered. Select the last 1, 3 or 5 contributions, or the 10 or 30 seconds before the target (continuous MIDI only). Windows may contain fewer contributions if history is short. Include only reference attacks strictly before the target's first onset on real timelines; exclude simultaneous and future attacks. For a phrase archive, prior contribution order is used; its synthesized time does not support real-time windows. Exact same-pitch LCS target coverage and chroma cosine use the available reference contents. The longest contiguous match is restricted to individual reference contributions. The table shows reference and target lengths, score modalities, and can link the notes as evidence.

No prior material or an exhausted computational budget is unavailable, not zero. Chroma remains available when the quadratic match is skipped. Bounds: 2,500 rows, 300,000 stored note-ID references, 4M LCS cells per combined comparison and 20M total cells (including the per-contribution matching). Exact reference contribution and note IDs are recorded in the view. Deterministic pitch ordering within simultaneous onsets is not voice reconstruction. Larger reference windows naturally offer more matching opportunities; a high score is not proof of imitation or copying.

## Multidimensional regime assessment

Continues the original onset-only rule separately. For one actor, aggregate the register, velocity, positive note duration and number of notes at each exactly simultaneous attack. Evaluate all admissible two-phase splits in an actual continuous trace: at least 6 attacks per phase, at most 512 attacks overall. IOIs exclude the boundary-bridging interval. Candidate axes require a minimum change in the median (2.5x IOI, 5 MIDI pitch steps, 12 MIDI velocity units, 2x duration, 1 note per onset), directional support >=70%, and reduction of L1 dispersion >=25% (log-transformed IOI/duration). Require at least two qualifying axes at the same split. Rank by number of supporting axes, then mean dispersion reduction, then earliest split on exact ties. Inspect the candidate boundary and supporting medians and notes. These provisional criteria may abstain; axes may be correlated.

Both investigations are deterministic exploratory projections of source-grounded observations persisted in the metrics view, not automatic Claims or new persisted AnalysisResults. Previous scientific documents remain readable; reanalyse raw observations using PoC 2 to obtain new projections. More general episode selection, parameter calibration, multi-transition analysis and integration into the formal analysis/justification model are future work.
