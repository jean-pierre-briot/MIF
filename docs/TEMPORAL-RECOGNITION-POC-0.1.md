# Temporal recognition explanation PoC 0.1

This additive experiment extends the preceding Justification/Claim-History PoC, while keeping the package version and the MIF document schema unchanged.

## Added

- `src/interaction/services/temporal-relation-explanation.ts`: side-effect-free, explicit explanation of `before`, `meets` and `equal` for the known SegmentInteractionReconstructor method/version. It refuses to guess when lineage or epsilon is missing.
- `src/examples/allen-before-fixture.ts`: synthetic A=[0,2], B=[3,5] observation and full reconstruction pipeline. Contains **no real MIDI or patient data**.
- `src/app/demo-allen-why.ts`: command-line demonstration of the evaluated interval predicate and provenance.
- `src/test/temporal-recognition-justification-test.ts`: positive, negative, unknown, epsilon, equality, serialization and nonmutation cases.
- `docs/ADR-TEMPORAL-RECOGNITION-EXPLANATION-0.1.md`: design rationale and limitations.

## Running

```sh
npm test
npm run demo:allen:why
```

In the example, epsilon=0.000001 s, A.endSeconds=2, B.startSeconds=3. Therefore the recognized `before` predicate tests `2 < 2.999999`, which is true.

## Deliberate limits

The CLI does not change stored knowledge, does not apply a TMS, and cannot inspect all thirteen Allen relations. Neither temporal relation recognition nor its local consistency check establishes causality or a therapeutic effect. A persistent record of historical recognition validity would need version-stable input values. See the ADR.
