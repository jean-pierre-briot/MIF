# MIF 0.4.0-alpha.5 — Review-interface corrective patch

This corrective patch does not change the MIF reference model or the metrics-view schema.

It improves the browser review workflow by:

- making chart clicks explicitly select evidence without automatically playing it or creating a Claim;
- displaying a persistent selected-evidence bar with `Play selected` and `Go to Linked listening` actions;
- visibly marking the selected chart or trajectory-summary row;
- distinguishing a persistent `mif:Document` from a `*.metrics-view.json` file during loading;
- preserving the currently rendered valid report when an incompatible file is selected;
- adding `npm run demo:files` to generate the demonstration analysis and metrics-view documents;
- adding a static regression test for these interface contracts.
