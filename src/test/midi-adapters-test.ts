import { SequentialIdFactory } from "../core/id.js";
import { AlternatingMidiFilesAdapter } from "../observation/adapters/alternating-midi-files.js";
import { TwoTrackMidiAdapter } from "../observation/adapters/two-track-midi.js";
import { assert, assertEqual } from "./assert.js";
import { singleTrackFixture, twoTrackFixture } from "../examples/synthetic-midi.js";

const now = () => "2026-08-03T00:00:00.000Z";
const alternating = new AlternatingMidiFilesAdapter({ interSequenceGapSeconds: 0.1 }).import({
  resources: [
    { name: "0002-generated.mid", bytes: singleTrackFixture("Continuator", [67]) },
    { name: "0001-input.mid", bytes: singleTrackFixture("Player", [60, 64]) }
  ]
}, { idFactory: new SequentialIdFactory("alternating-test"), now });

assertEqual(alternating.observation.traces.length, 2, "alternating trace count");
assertEqual(alternating.observation.sources.length, 2, "alternating source count");
assertEqual(alternating.observation.sourceSequences.length, 2, "one sequence per file");
assertEqual(alternating.observation.segments.length, 2, "file boundaries become accepted segments");
assertEqual(alternating.observation.events.length, 3, "alternating note count");
assertEqual(alternating.observation.sourceSequences[0]?.correlationId, "0001-input.mid", "natural filename ordering");
assert(Math.abs((alternating.observation.sourceSequences[1]?.temporalExtent.startSeconds ?? 0) - 0.6) < 1e-9, "second file should follow first file plus configured gap");
assertEqual(alternating.provenance.executions.length, 1, "alternating import execution");
assert(alternating.provenance.derivations.length > 0, "alternating import derivations");

const twoTrack = new TwoTrackMidiAdapter().import({
  resource: { name: "logic-session.mid", bytes: twoTrackFixture() }
}, { idFactory: new SequentialIdFactory("two-track-test"), now });

assertEqual(twoTrack.observation.traces.length, 1, "two-track trace count");
assertEqual(twoTrack.observation.sources.length, 2, "automatic mapping should select first two note-bearing tracks");
assertEqual(twoTrack.observation.sources[0]?.label, "Player", "first note-bearing track label");
assertEqual(twoTrack.observation.sources[1]?.label, "Continuator", "second note-bearing track label");
assertEqual(twoTrack.observation.sourceSequences.length, 2, "one source sequence per mapped track");
assertEqual(twoTrack.observation.segments.length, 0, "loader must not infer turns from track data");
assertEqual(twoTrack.observation.events.length, 3, "two-track note count");
assert(Math.abs((twoTrack.observation.sessions[0]?.temporalExtent.endSeconds ?? 0) - 1.5) < 1e-9, "two-track session duration");
assertEqual(twoTrack.provenance.executions.length, 1, "two-track import execution");
console.log("midi-adapters-test: PASS");
