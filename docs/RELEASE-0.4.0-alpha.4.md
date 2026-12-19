# Release 0.4.0-alpha.4 — Interaction Analysis and Trajectories

## Added

- contribution-level metrics over reconstructed `InteractionSequence` objects;
- scalar and distribution metric execution services;
- duration-weighted chroma profiles;
- duration and positive-IOI distributions;
- cosine similarity and Jensen-Shannon divergence;
- explicit response and following-partner pairing policies;
- signed response-gap metric;
- stable semantic identifiers for AnalysisDefinitions;
- generated ResearchQuestion, AnalysisIntent, TargetConstructs, Operationalisations, and AnalysisPlan;
- participant and directional IndicatorTrajectories;
- `SessionMetricsViewModel` presentation contract;
- standalone Plotly report with A4 landscape print support;
- `analyze:midi` command producing MIF and ViewModel JSON files;
- four new executable tests;
- stronger analysis-result validation.

## Compatibility

Alpha.4 is additive over alpha.3. Existing import, segmentation, and reconstruction commands remain available.

## Tested

- fourteen automated tests pass;
- synthetic four-contribution interaction validates;
- `ProjetTest2Pistes3.mid` validates end to end;
- the forced-generation test trace validates with 182 events and 13 reconstructed contributions.

## Not yet included

- automatic forced-generation qualification;
- change-point or regime detection;
- smoothing and robust trend models;
- persistent participatory annotations;
- direct loading of the full MIF document by the HTML report;
- complete migration of the historical ContinuatorJS visualiser.
