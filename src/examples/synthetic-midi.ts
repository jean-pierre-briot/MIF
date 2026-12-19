interface AbsoluteEvent {
  readonly tick: number;
  readonly bytes: readonly number[];
  readonly order?: number;
}

function uint16(value: number): number[] {
  return [(value >>> 8) & 0xff, value & 0xff];
}

function uint32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function ascii(value: string): number[] {
  return [...value].map(character => character.charCodeAt(0));
}

function variableLength(value: number): number[] {
  if (!Number.isInteger(value) || value < 0) throw new Error(`Invalid variable-length value ${value}`);
  let buffer = value & 0x7f;
  const result: number[] = [];
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  while (true) {
    result.push(buffer & 0xff);
    if ((buffer & 0x80) !== 0) buffer >>= 8;
    else break;
  }
  return result;
}

function trackChunk(events: readonly AbsoluteEvent[], endTick?: number): number[] {
  const sorted = [...events].sort((left, right) => left.tick - right.tick || (left.order ?? 0) - (right.order ?? 0));
  const body: number[] = [];
  let previousTick = 0;
  for (const event of sorted) {
    body.push(...variableLength(event.tick - previousTick), ...event.bytes);
    previousTick = event.tick;
  }
  const finalTick = endTick ?? previousTick;
  body.push(...variableLength(Math.max(0, finalTick - previousTick)), 0xff, 0x2f, 0x00);
  return [...ascii("MTrk"), ...uint32(body.length), ...body];
}

export function trackName(tick: number, name: string): AbsoluteEvent {
  const data = ascii(name);
  return Object.freeze({ tick, bytes: Object.freeze([0xff, 0x03, ...variableLength(data.length), ...data]), order: -10 });
}

export function tempo(tick: number, microsecondsPerQuarter: number): AbsoluteEvent {
  return Object.freeze({
    tick,
    bytes: Object.freeze([0xff, 0x51, 0x03, (microsecondsPerQuarter >>> 16) & 0xff, (microsecondsPerQuarter >>> 8) & 0xff, microsecondsPerQuarter & 0xff]),
    order: -5
  });
}

export function note(channel: number, pitch: number, velocity: number, startTick: number, endTick: number): readonly AbsoluteEvent[] {
  return Object.freeze([
    Object.freeze({ tick: startTick, bytes: Object.freeze([0x90 | channel, pitch, velocity]), order: 0 }),
    Object.freeze({ tick: endTick, bytes: Object.freeze([0x80 | channel, pitch, 0]), order: 1 })
  ]);
}

export function standardMidiFile(format: 0 | 1, ticksPerQuarter: number, tracks: readonly { events: readonly AbsoluteEvent[]; endTick?: number }[]): Uint8Array {
  const header = [...ascii("MThd"), ...uint32(6), ...uint16(format), ...uint16(tracks.length), ...uint16(ticksPerQuarter)];
  return new Uint8Array([...header, ...tracks.flatMap(track => trackChunk(track.events, track.endTick))]);
}

export function twoTrackFixture(): Uint8Array {
  return standardMidiFile(1, 480, [
    { events: [tempo(0, 500_000), tempo(480, 1_000_000)], endTick: 960 },
    { events: [trackName(0, "Player"), ...note(0, 60, 100, 0, 480), ...note(0, 64, 90, 480, 960)], endTick: 960 },
    { events: [trackName(0, "Continuator"), ...note(1, 67, 80, 240, 720)], endTick: 960 }
  ]);
}

export function singleTrackFixture(name: string, pitches: readonly number[]): Uint8Array {
  const events: AbsoluteEvent[] = [trackName(0, name), tempo(0, 500_000)];
  pitches.forEach((pitch, index) => events.push(...note(0, pitch, 96, index * 240, (index + 1) * 240)));
  return standardMidiFile(0, 480, [{ events, endTick: pitches.length * 240 }]);
}

/**
 * Two note-bearing tracks containing four contribution regions.
 * With a 1-second source-local silence threshold this yields:
 * Player 0.0-0.5, Partner 0.75-1.25, Player 2.0-2.75,
 * Partner 2.5-3.0. The last two contributions overlap.
 */
export function segmentedInteractionFixture(): Uint8Array {
  return standardMidiFile(1, 480, [
    { events: [tempo(0, 500_000)], endTick: 2880 },
    {
      events: [
        trackName(0, "Player"),
        ...note(0, 60, 100, 0, 240),
        ...note(0, 64, 96, 240, 480),
        ...note(0, 62, 98, 1920, 2160),
        ...note(0, 65, 94, 2160, 2640)
      ],
      endTick: 2880
    },
    {
      events: [
        trackName(0, "Continuator"),
        ...note(1, 67, 88, 720, 960),
        ...note(1, 71, 84, 960, 1200),
        ...note(1, 69, 86, 2400, 2640),
        ...note(1, 72, 82, 2640, 2880)
      ],
      endTick: 2880
    }
  ]);
}


/** Three independent note-bearing tracks with distinct, partly overlapping contributions. */
export function threeTrackInteractionFixture(): Uint8Array {
  return standardMidiFile(1, 480, [
    { events: [tempo(0, 500_000)], endTick: 3360 },
    { events: [trackName(0, "Player"), ...note(0, 60, 98, 0, 480), ...note(0, 62, 98, 1920, 2400)], endTick: 3360 },
    { events: [trackName(0, "Continuator"), ...note(1, 65, 90, 360, 960), ...note(1, 67, 90, 2400, 2880)], endTick: 3360 },
    { events: [trackName(0, "Second keyboard"), ...note(2, 72, 85, 720, 1440), ...note(2, 74, 85, 2880, 3360)], endTick: 3360 }
  ]);
}
