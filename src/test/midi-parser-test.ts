import { parseMidi } from "../observation/midi/parser.js";
import { assert, assertEqual } from "./assert.js";
import { twoTrackFixture } from "../examples/synthetic-midi.js";

const parsed = parseMidi(twoTrackFixture());
assertEqual(parsed.format, 1, "MIDI format");
assertEqual(parsed.ticksPerQuarter, 480, "MIDI PPQ");
assertEqual(parsed.tracks.length, 3, "track count including conductor track");
assertEqual(parsed.tracks[1]?.name, "Player", "player track name");
assertEqual(parsed.tracks[2]?.name, "Continuator", "partner track name");
assertEqual(parsed.tracks[1]?.notes.length, 2, "player note count");
assertEqual(parsed.tracks[2]?.notes.length, 1, "partner note count");
assert(Math.abs((parsed.tracks[1]?.notes[0]?.endSeconds ?? 0) - 0.5) < 1e-9, "first note should end at 0.5 seconds");
assert(Math.abs((parsed.tracks[1]?.notes[1]?.endSeconds ?? 0) - 1.5) < 1e-9, "tempo change should affect second note duration");
assert(Math.abs(parsed.durationSeconds - 1.5) < 1e-9, "file duration should use tempo map");
console.log("midi-parser-test: PASS");
