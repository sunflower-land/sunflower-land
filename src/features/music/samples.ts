/**
 * The band's recordings: every instrument is a handful of single notes that
 * were recorded, measured and written down in `sampleIndex.json`. A note of
 * the music is played by taking the nearest recording and running it a
 * little faster or slower.
 *
 * This file is the index and the arithmetic, with no audio in it, so it can
 * be tested. `sampler.ts` fetches the files and plays them.
 */
import rawIndex from "./sampleIndex.json";

/** How a recording is played: a `pluck` is struck and left to ring, a
 *  `sustain` is held for as long as the note is written, and a `hit` is
 *  percussion with no pitch. */
export type SampleKind = "pluck" | "sustain" | "hit";

export interface SampleNote {
  /** The file's name in the instruments folder. */
  file: string;
  /** The nearest MIDI note to the pitch that was measured; 0 for a hit. */
  midi: number;
  /** How far the recording is from that note, in cents; 0 for a hit. */
  cents: number;
  /** The usable length of the recording, in seconds. */
  lengthS: number;
  kind: SampleKind;
  /** The steady stretch a held note goes round, in seconds. */
  loopStartS?: number;
  loopEndS?: number;
}

/** Each instrument's recordings. Several may share a note: they are takes of
 *  it, played in turn. */
export type SampleIndex = Readonly<Record<string, readonly SampleNote[]>>;

/** The furthest a recording is meant to be moved from its own pitch. Past
 *  this it stops sounding like the instrument. */
export const MAX_STRETCH_SEMITONES = 3;

const KINDS: readonly SampleKind[] = ["pluck", "sustain", "hit"];

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function parseNote(instrument: string, entry: unknown): SampleNote {
  const fail = (problem: string): never => {
    throw new Error(
      `Sample index: ${instrument} has an entry with ${problem}: ${JSON.stringify(entry)}`,
    );
  };

  if (typeof entry !== "object" || entry === null) return fail("no fields");

  const { file, midi, cents, lengthS, kind, loopStartS, loopEndS } =
    entry as Record<string, unknown>;

  if (typeof file !== "string" || file === "") return fail("no file");
  if (!KINDS.includes(kind as SampleKind)) return fail("an unknown kind");
  if (!isNumber(midi) || !Number.isInteger(midi)) return fail("a bad midi");
  if (!isNumber(cents)) return fail("bad cents");
  if (!isNumber(lengthS) || lengthS <= 0) return fail("a bad length");

  const note: SampleNote = {
    file,
    midi,
    cents,
    lengthS,
    kind: kind as SampleKind,
  };

  if (loopStartS === undefined && loopEndS === undefined) return note;
  if (!isNumber(loopStartS) || !isNumber(loopEndS)) return fail("half a loop");
  if (loopStartS < 0 || loopEndS <= loopStartS || loopEndS > lengthS) {
    return fail("a loop outside the recording");
  }

  return { ...note, loopStartS, loopEndS };
}

/** Checks an index as it is read, so a slip in it is reported by name
 *  rather than heard as a wrong note. */
export function parseSampleIndex(raw: unknown): SampleIndex {
  const index: Record<string, SampleNote[]> = {};

  for (const [instrument, entries] of Object.entries(
    raw as Record<string, unknown>,
  )) {
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error(`Sample index: ${instrument} has no recordings.`);
    }

    const notes = entries.map((entry) => parseNote(instrument, entry));

    if (notes.some(({ kind }) => kind !== notes[0].kind)) {
      throw new Error(`Sample index: ${instrument} mixes kinds of recording.`);
    }

    index[instrument] = notes;
  }

  return index;
}

export const SAMPLE_INDEX: SampleIndex = parseSampleIndex(rawIndex);

/** Every file the index names. */
export function sampleFiles(index: SampleIndex): string[] {
  return Object.values(index).flatMap((notes) => notes.map(({ file }) => file));
}

/** The takes of the recorded note nearest to `targetMidi`. Of two equally
 *  near the lower is taken: a recording pitched up keeps its character
 *  better than one pitched down. */
export function nearestSources(
  notes: readonly SampleNote[],
  targetMidi: number,
): SampleNote[] {
  if (notes.length === 0) throw new Error("An instrument has no recordings.");

  const nearest = notes.reduce((best, note) => {
    const distance = Math.abs(note.midi - targetMidi);
    const bestDistance = Math.abs(best - targetMidi);

    return distance < bestDistance ||
      (distance === bestDistance && note.midi < best)
      ? note.midi
      : best;
  }, notes[0].midi);

  return notes.filter(({ midi }) => midi === nearest);
}

/** The semitones the nearest recording is moved to sound `targetMidi`: up
 *  when positive. */
export function stretchSemitones(
  notes: readonly SampleNote[],
  targetMidi: number,
): number {
  return targetMidi - nearestSources(notes, targetMidi)[0].midi;
}

/** How fast a recording is run to sound `targetMidi`: the semitones between
 *  them, less what the recording was measured to be out by, plus whatever
 *  the player adds. */
export function playbackRate(
  source: Pick<SampleNote, "midi" | "cents">,
  targetMidi: number,
  detuneCents = 0,
): number {
  const cents = (targetMidi - source.midi) * 100 - source.cents + detuneCents;
  return 2 ** (cents / 1200);
}

/** The notes an instrument can play without a recording moving further than
 *  it should. Nothing for percussion. */
export function playableRange(
  notes: readonly SampleNote[],
): { low: number; high: number } | undefined {
  const pitched = notes.filter(({ kind }) => kind !== "hit");
  if (pitched.length === 0) return undefined;

  const midis = pitched.map(({ midi }) => midi);

  return {
    low: Math.min(...midis) - MAX_STRETCH_SEMITONES,
    high: Math.max(...midis) + MAX_STRETCH_SEMITONES,
  };
}

/** FNV-1a: enough to start each note's takes in its own place. */
function hash(seed: number, key: string): number {
  let mixed = (0x811c9dc5 ^ seed) >>> 0;

  for (let i = 0; i < key.length; i++) {
    mixed = Math.imul(mixed ^ key.charCodeAt(i), 0x01000193) >>> 0;
  }

  // The low bits of FNV are its weakest: fold the high ones in.
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

/** Goes round a note's takes in turn, so the same recording is not heard
 *  twice running. Where each note starts comes from the seed, so a song
 *  recorded twice is the same twice. */
export class RoundRobin {
  private readonly turns = new Map<string, number>();

  constructor(private readonly seed: number) {}

  next<T>(key: string, takes: readonly T[]): T {
    const turn = this.turns.get(key) ?? hash(this.seed, key) % takes.length;

    this.turns.set(key, (turn + 1) % takes.length);
    return takes[turn % takes.length];
  }
}

/** The recording to play for `targetMidi`: the nearest note, and whichever
 *  of its takes is next. */
export function pickSource(
  instrument: string,
  notes: readonly SampleNote[],
  targetMidi: number,
  robin: RoundRobin,
): SampleNote {
  const takes = nearestSources(notes, targetMidi);
  return robin.next(`${instrument}:${takes[0].midi}`, takes);
}
