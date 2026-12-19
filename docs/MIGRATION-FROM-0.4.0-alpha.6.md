# Migration from 0.4.0-alpha.6 to 0.4.0-alpha.7

Alpha.7 is additive. Existing CLI commands, MIF documents, metrics-view documents, and interpretation drafts remain supported.

## New startup workflow

```bash
npm run workspace
```

The browser interface becomes the preferred path for interactive session work. Existing commands remain available for automation and reproducible scripts:

```bash
npm run analyze:midi -- ...
npm run project:metrics-view -- ...
npm run validate:mif -- ...
```

## New ignored directory

`workspace/` is now ignored by Git because it contains copied source traces and generated research-session documents. Move any existing workspace data before switching branches only when it has been stored inside a tracked path.

## No schema migration

- MIF version remains `0.4a`.
- Metrics-view schema remains `mif-metrics-view-0.2`.
- Interpretation-draft schema remains `mif-interpretation-draft-0.1`.
- The new source manifest uses `mif-workspace-source-manifest-0.1`.
