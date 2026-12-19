import {
  MidiParseError,
  type MidiDiagnostic,
  type MidiTempoEvent,
  type ParsedMidiFile,
  type ParsedMidiNote,
  type ParsedMidiTrack
} from "./model.js";

interface RawMidiNote {
  readonly trackIndex: number;
  readonly channel: number;
  readonly pitch: number;
  readonly velocity: number;
  readonly startTicks: number;
  readonly endTicks: number;
}

interface RawTrack {
  readonly index: number;
  readonly name?: string;
  readonly notes: readonly RawMidiNote[];
  readonly endTick: number;
}

class ByteReader {
  private offsetValue = 0;

  constructor(private readonly bytes: Uint8Array, private readonly limit = bytes.length) {}

  get offset(): number {
    return this.offsetValue;
  }

  get remaining(): number {
    return this.limit - this.offsetValue;
  }

  readUint8(): number {
    this.ensure(1);
    return this.bytes[this.offsetValue++] ?? 0;
  }

  readUint16(): number {
    return (this.readUint8() << 8) | this.readUint8();
  }

  readUint32(): number {
    return ((this.readUint8() * 0x1000000) + (this.readUint8() << 16) + (this.readUint8() << 8) + this.readUint8()) >>> 0;
  }

  readBytes(length: number): Uint8Array {
    this.ensure(length);
    const result = this.bytes.slice(this.offsetValue, this.offsetValue + length);
    this.offsetValue += length;
    return result;
  }

  readAscii(length: number): string {
    return String.fromCharCode(...this.readBytes(length));
  }

  skip(length: number): void {
    this.ensure(length);
    this.offsetValue += length;
  }

  readVariableLength(): number {
    let value = 0;
    for (let index = 0; index < 4; index += 1) {
      const byte = this.readUint8();
      value = (value << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    throw new MidiParseError("Invalid MIDI variable-length quantity");
  }

  subReader(length: number): ByteReader {
    return new ByteReader(this.readBytes(length));
  }

  private ensure(length: number): void {
    if (length < 0 || this.offsetValue + length > this.limit) {
      throw new MidiParseError(`Unexpected end of MIDI data at byte ${this.offsetValue}`);
    }
  }
}

function systemMessageDataLength(status: number): number | undefined {
  switch (status) {
    case 0xf1:
    case 0xf3:
      return 1;
    case 0xf2:
      return 2;
    case 0xf6:
    case 0xf8:
    case 0xf9:
    case 0xfa:
    case 0xfb:
    case 0xfc:
    case 0xfd:
    case 0xfe:
      return 0;
    default:
      return undefined;
  }
}

function parseTrack(reader: ByteReader, trackIndex: number, diagnostics: MidiDiagnostic[], tempos: MidiTempoEvent[]): RawTrack {
  let tick = 0;
  let eventOrder = 0;
  let runningStatus: number | undefined;
  let name: string | undefined;
  const notes: RawMidiNote[] = [];
  const active = new Map<string, Array<{ startTicks: number; velocity: number }>>();

  const closeNote = (channel: number, pitch: number): void => {
    const key = `${channel}:${pitch}`;
    const queue = active.get(key);
    const start = queue?.shift();
    if (!start) {
      diagnostics.push({ severity: "warning", code: "MIDI_UNMATCHED_NOTE_OFF", message: `Note-off without matching note-on for channel ${channel}, pitch ${pitch}`, trackIndex, tick });
      return;
    }
    if (queue?.length === 0) active.delete(key);
    notes.push(Object.freeze({ trackIndex, channel, pitch, velocity: start.velocity, startTicks: start.startTicks, endTicks: tick }));
  };

  while (reader.remaining > 0) {
    const delta = reader.readVariableLength();
    tick += delta;
    eventOrder += 1;

    const first = reader.readUint8();
    let status: number;
    let firstData: number | undefined;
    if (first < 0x80) {
      if (runningStatus === undefined) throw new MidiParseError(`Running status used without prior status in track ${trackIndex}`);
      status = runningStatus;
      firstData = first;
    } else {
      status = first;
    }

    if (status === 0xff) {
      runningStatus = undefined;
      const metaType = reader.readUint8();
      const length = reader.readVariableLength();
      const data = reader.readBytes(length);
      if (metaType === 0x03 && name === undefined) {
        name = new TextDecoder().decode(data);
      } else if (metaType === 0x51 && data.length === 3) {
        const microsecondsPerQuarter = ((data[0] ?? 0) << 16) | ((data[1] ?? 0) << 8) | (data[2] ?? 0);
        if (microsecondsPerQuarter > 0) tempos.push(Object.freeze({ tick, microsecondsPerQuarter, trackIndex, eventOrder }));
      } else if (metaType === 0x2f) {
        break;
      }
      continue;
    }

    if (status === 0xf0 || status === 0xf7) {
      runningStatus = undefined;
      reader.skip(reader.readVariableLength());
      continue;
    }

    if (status >= 0xf0) {
      runningStatus = undefined;
      const length = systemMessageDataLength(status);
      if (length === undefined) throw new MidiParseError(`Unsupported MIDI system status 0x${status.toString(16)}`);
      const consumed = firstData === undefined ? 0 : 1;
      if (length > consumed) reader.skip(length - consumed);
      continue;
    }

    runningStatus = status;
    const messageType = status & 0xf0;
    const channel = status & 0x0f;
    const dataLength = messageType === 0xc0 || messageType === 0xd0 ? 1 : 2;
    const data1 = firstData ?? reader.readUint8();
    const data2 = dataLength === 2 ? reader.readUint8() : 0;

    if (messageType === 0x90 && data2 > 0) {
      const key = `${channel}:${data1}`;
      const queue = active.get(key) ?? [];
      queue.push({ startTicks: tick, velocity: data2 });
      active.set(key, queue);
    } else if (messageType === 0x80 || (messageType === 0x90 && data2 === 0)) {
      closeNote(channel, data1);
    }
  }

  for (const [key, starts] of active) {
    const [channelText, pitchText] = key.split(":");
    const channel = Number(channelText);
    const pitch = Number(pitchText);
    for (const start of starts) {
      diagnostics.push({ severity: "warning", code: "MIDI_UNCLOSED_NOTE", message: `Unclosed note was ended at track boundary for channel ${channel}, pitch ${pitch}`, trackIndex, tick });
      notes.push(Object.freeze({ trackIndex, channel, pitch, velocity: start.velocity, startTicks: start.startTicks, endTicks: Math.max(start.startTicks, tick) }));
    }
  }

  notes.sort((left, right) => left.startTicks - right.startTicks || left.pitch - right.pitch || left.channel - right.channel);
  return Object.freeze({ index: trackIndex, ...(name === undefined ? {} : { name }), notes: Object.freeze(notes), endTick: tick });
}

function normaliseTempos(tempos: readonly MidiTempoEvent[]): readonly MidiTempoEvent[] {
  const sorted = [...tempos].sort((left, right) => left.tick - right.tick || left.trackIndex - right.trackIndex || left.eventOrder - right.eventOrder);
  const byTick = new Map<number, MidiTempoEvent>();
  byTick.set(0, Object.freeze({ tick: 0, microsecondsPerQuarter: 500_000, trackIndex: -1, eventOrder: -1 }));
  for (const tempo of sorted) byTick.set(tempo.tick, tempo);
  return Object.freeze([...byTick.values()].sort((left, right) => left.tick - right.tick));
}

function tickToSeconds(tick: number, ticksPerQuarter: number, tempos: readonly MidiTempoEvent[]): number {
  let seconds = 0;
  let previousTick = 0;
  let microsecondsPerQuarter = tempos[0]?.microsecondsPerQuarter ?? 500_000;
  for (let index = 1; index < tempos.length; index += 1) {
    const tempo = tempos[index];
    if (!tempo || tempo.tick > tick) break;
    seconds += ((tempo.tick - previousTick) * microsecondsPerQuarter) / ticksPerQuarter / 1_000_000;
    previousTick = tempo.tick;
    microsecondsPerQuarter = tempo.microsecondsPerQuarter;
  }
  seconds += ((tick - previousTick) * microsecondsPerQuarter) / ticksPerQuarter / 1_000_000;
  return seconds;
}

export function parseMidi(bytes: Uint8Array): ParsedMidiFile {
  const reader = new ByteReader(bytes);
  if (reader.readAscii(4) !== "MThd") throw new MidiParseError("MIDI header chunk MThd not found");
  const headerLength = reader.readUint32();
  if (headerLength < 6) throw new MidiParseError(`Invalid MIDI header length ${headerLength}`);
  const format = reader.readUint16();
  if (format !== 0 && format !== 1) throw new MidiParseError(`MIDI format ${format} is not supported by this prototype`);
  const declaredTrackCount = reader.readUint16();
  const division = reader.readUint16();
  if ((division & 0x8000) !== 0) throw new MidiParseError("SMPTE MIDI time division is not supported by this prototype");
  const ticksPerQuarter = division;
  if (ticksPerQuarter <= 0) throw new MidiParseError("MIDI ticks-per-quarter must be positive");
  if (headerLength > 6) reader.skip(headerLength - 6);

  const diagnostics: MidiDiagnostic[] = [];
  const tempoEvents: MidiTempoEvent[] = [];
  const rawTracks: RawTrack[] = [];

  for (let trackIndex = 0; trackIndex < declaredTrackCount; trackIndex += 1) {
    if (reader.remaining < 8) throw new MidiParseError(`Missing track chunk ${trackIndex}`);
    const chunkType = reader.readAscii(4);
    const chunkLength = reader.readUint32();
    if (chunkType !== "MTrk") throw new MidiParseError(`Expected MTrk chunk, found ${chunkType}`);
    rawTracks.push(parseTrack(reader.subReader(chunkLength), trackIndex, diagnostics, tempoEvents));
  }

  if (reader.remaining > 0) {
    diagnostics.push({ severity: "warning", code: "MIDI_TRAILING_DATA", message: `${reader.remaining} trailing byte(s) after declared tracks` });
  }

  const tempos = normaliseTempos(tempoEvents);
  const tracks: ParsedMidiTrack[] = rawTracks.map(track => {
    const notes: ParsedMidiNote[] = track.notes.map(note => Object.freeze({
      ...note,
      startSeconds: tickToSeconds(note.startTicks, ticksPerQuarter, tempos),
      endSeconds: tickToSeconds(note.endTicks, ticksPerQuarter, tempos)
    }));
    return Object.freeze({
      index: track.index,
      ...(track.name === undefined ? {} : { name: track.name }),
      notes: Object.freeze(notes),
      endTick: track.endTick,
      endSeconds: tickToSeconds(track.endTick, ticksPerQuarter, tempos)
    });
  });

  return Object.freeze({
    format,
    ticksPerQuarter,
    tracks: Object.freeze(tracks),
    tempos,
    durationSeconds: Math.max(0, ...tracks.map(track => track.endSeconds)),
    diagnostics: Object.freeze(diagnostics)
  });
}
