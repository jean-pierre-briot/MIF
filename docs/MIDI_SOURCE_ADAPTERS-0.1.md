# MIDI Source Adapters 0.1

## Common contract

A Source Adapter consumes externally supplied resources and returns:

```text
ObservationModel
ProvenanceModel
AdapterDiagnostic[]
```

The caller supplies an `IdFactory` and a clock function. This makes identifiers and timestamps deterministic in tests while allowing production applications to choose their own policies.

## Binary resource boundary

The adapters accept:

```ts
interface MidiBinaryResource {
  name: string;
  bytes: Uint8Array;
  location?: string;
  checksum?: string;
}
```

This keeps the kernel independent from browser and Node file-system APIs.

In a browser:

```ts
const resource = {
  name: file.name,
  bytes: new Uint8Array(await file.arrayBuffer())
};
```

A Node application can similarly convert the result of `readFile` to a `Uint8Array`.

## AlternatingMidiFilesAdapter

The adapter assumes that each file boundary is meaningful in the source corpus. It creates one `SourceSequence` and, by default, one accepted `Segment` per file.

The following policies are explicit parameters:

- natural filename ordering;
- filename-to-role classification;
- concatenation of file-local timelines;
- optional inter-sequence gap;
- creation or omission of accepted Segments.

A filename classification failure produces an `unknown` Source and a warning rather than silently inventing a role.

## TwoTrackMidiAdapter

The adapter can process a file with more than two physical track chunks. When mappings are absent, it selects the first two tracks that actually contain notes, which permits a conductor track at index 0.

Track mappings describe Sources, not Participants. For example:

```ts
{ trackIndex: 2, sourceKind: "referencePerformer", label: "Reference musician" }
```

No Segment is created merely because notes are on different tracks.

## MIDI parser semantics

The parser currently preserves note-level data and tempo mapping. It supports:

- note-on and note-off, including note-on with velocity zero;
- running status;
- track names;
- tempo changes;
- format 0 and format 1;
- PPQ timing.

Unmatched note-off messages produce warnings. Notes left open at the end of a track are closed at the track boundary and produce warnings.

## Next processing boundary

```text
ObservationModel
    -> Segmenter
    -> Candidate or accepted Segments
    -> InteractionReconstructor
    -> InteractionSequences and ParticipantAttributions
```

The Segmenter and Reconstructor will be separate services with separate Methods, Executions, parameters, diagnostics, and provenance.

## Command-line entry point

```bash
npm run import:midi -- two-track session.mid [output.mif.json]
npm run import:midi -- alternating ./session-files [output.mif.json]
```

The command validates the resulting observation-only `MifDocument` before writing it. The initial command-line mode uses automatic track mapping; explicit mapping is available through the TypeScript API.
