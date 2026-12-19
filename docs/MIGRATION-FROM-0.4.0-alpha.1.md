# Migration from 0.4.0-alpha.1 to 0.4.0-alpha.2

Alpha.2 is additive. Existing alpha.1 model objects and services remain valid.

## New source files

```text
src/observation/midi/
src/observation/adapters/
src/document/import-document.ts
src/examples/synthetic-midi.ts
src/app/demo-midi.ts
src/app/export-midi-json.ts
```

## New exports

The root module now exports the MIDI parser, Source Adapter contracts, both MIDI adapters, and the observation-import document helper.

## Package scripts

```text
npm run demo:midi
npm run demo:midi:json
npm run import:midi -- two-track session.mid
```

## Integration warning

When copying this release over an older checkout, delete and rebuild `dist/` so that removed or renamed compiled files cannot survive:

```bash
rm -rf dist
npm run check
npm test
```
