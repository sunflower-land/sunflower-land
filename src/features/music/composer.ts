/**
 * The soundtrack's composer. Pure and seeded: no audio, no clock.
 *
 * The band is a few friends on a farm porch. A guitar is picked all the
 * way through, its thumb keeping the low strings going; an upright
 * bass plays the root and the fifth; a piano drops in a soft chord; and one
 * instrument at a time has the tune, with a second answering where a phrase
 * ends.
 *
 * A SONG is everything one seed decides: a key, who leads and who answers,
 * the chords, and two written tunes of eight bars each - the TUNE itself
 * and a MIDDLE that contrasts with it. Each is built the way a song is
 * sung: a two-bar motif, an answer that leaves it open, the motif again,
 * and a cadence home.
 *
 * A song is PERFORMED in turns, a section of eight bars at a time. The
 * BASE is the plain tune and a small band. In the ALTERNATING turn the
 * lead and the answering instrument trade phrases, the guitar changes its
 * picking and a slow line appears under the tune, where the one waiting can
 * get under it. The MAYHEM is the same
 * tune as a short barn dance: the banjo rolls, the tune is dressed in
 * quicker notes, the bass walks, hands clap and feet stomp, and the last
 * bar stops for the banjo to break. Then the band settles back to the base
 * to end on a chord that is left to ring.
 */
import {
  KEYS,
  PATTERNS,
  PENTATONIC,
  PROGRESSIONS,
  RANGES,
  SCALES,
  SUSTAINED,
  THEMES,
  type BarChord,
  type Instrument,
  type Mode,
  type Part,
  type PatternName,
  type PitchedInstrument,
  type Pluck,
  type SectionPlan,
  type Theme,
  type TurnName,
} from "./themes";
import type { ThemeName } from "./tracks";

export { TURN_NAMES } from "./themes";
export type { Part, TurnName } from "./themes";

export type Voice =
  | "lead"
  | "answer"
  | "counter"
  | "guitar"
  | "thumb"
  | "piano"
  | "bed"
  | "bass"
  | "banjo"
  | "drums";

/** One turn played on its own, or the cycle: every turn in one song, as the
 *  song's form has them. */
export type Performance = TurnName | "cycle";

/** What the game plays. */
export const GAME_PERFORMANCE: Performance = "cycle";

export interface NoteEvent {
  voice: Voice;
  instrument: Instrument;
  /** Offset from the bar line, in beats. */
  beat: number;
  /** Length in beats. */
  beats: number;
  /** MIDI note; 0 for the percussion. */
  midi: number;
  velocity: number;
  /** Its turn in a strum: how many strings the hand has already passed. */
  strum: number;
  /** The semitones below itself a note is slid into from. The band does
   *  not slide; this is always 0. */
  glide: number;
}

export interface Bar {
  index: number;
  sectionIndex: number;
  barInSection: number;
  theme: ThemeName;
  song: number;
  performance: Performance;
  turn: TurnName;
  part: Part;
  /** Who has the tune in this bar. */
  carrier: PitchedInstrument;
  bpm: number;
  swing: number;
  level: number;
  /** The semitones this bar is lifted above the song's own key. */
  lift: number;
  chordName: string;
  /** 0-1: how full the band is. */
  energy: number;
  /** The last bar of the song, held. */
  final: boolean;
  events: NoteEvent[];
}

export interface ComposerParams {
  theme: ThemeName;
  /** The seed of the song. A change of song, theme or performance starts
   *  the new one at the next bar line. */
  song: number;
  /** 0-1. Read every bar: turned down, the percussion and the long notes
   *  drop out first and the piano after them. */
  intensity: number;
  performance?: Performance;
}

/** A note of a written tune: where it starts in its eight bars and how
 *  long it is, in beats, and its place in the scale (0 the tonic, 7 the
 *  octave above, -1 the note below the tonic). */
export interface TuneNote {
  beat: number;
  beats: number;
  index: number;
  strong: boolean;
}

/** Everything a seed decides. */
export interface Song {
  themeName: ThemeName;
  seed: number;
  bpm: number;
  mode: Mode;
  /** The tonic's pitch class. */
  rootPc: number;
  scale: readonly number[];
  lead: PitchedInstrument;
  answer: PitchedInstrument;
  /** Who holds long quiet notes under the band, if anyone. */
  bed?: PitchedInstrument;
  progressions: Record<Part, readonly BarChord[]>;
  tunes: Record<Part, TuneNote[]>;
  /** The lowest and highest places in the scale either tune reaches. */
  span: [number, number];
  patterns: Record<"base" | "alternating", PatternName>;
  form: SectionPlan[];
  /** The semitones the Mayhem is lifted by: two, or none. */
  lift: number;
}

type Random = () => number;

export const BEATS_PER_BAR = 4;
export const BARS_PER_SECTION = 8;

/** How full the band is in each turn. */
const ENERGY: Record<TurnName, number> = {
  base: 0.45,
  alternating: 0.65,
  mayhem: 1,
};

/** Below these the players drop out as the intensity is turned down. */
const DRUMS_FROM = 0.5;
const PIANO_FROM = 0.25;

/** The semitones a Mayhem may be lifted by. */
const LIFT = 2;
const LIFT_CHANCE = 0.6;

/** Where a tune may lie against its tonic: from the fifth below to the
 *  sixth above, a third lower to a seventh above, or the tonic to the
 *  ninth. Each is a ninth wide, which a voice can sing. */
const SPANS: Array<[number, number]> = [
  [-3, 5],
  [-2, 6],
  [0, 8],
];

/** The rhythms of one bar of a tune, in beats; a rest is negative. */
const MOVING = [
  [1, 1, 1, 1],
  [1, 0.5, 0.5, 1, 1],
  [1.5, 0.5, 1, 1],
  [0.5, 0.5, 1, 1, 1],
  [1, 1, 0.5, 0.5, 1],
  [1, 1, 2],
  [2, 1, 1],
  [1.5, 0.5, 2],
];
const RESTING = [
  [2, 2],
  [3, -1],
  [1, 1, 2],
  [2, 1, -1],
  [1.5, 0.5, 2],
];
const SPARSE_MOVING = [
  [1, 1, 2],
  [2, 1, 1],
  [1.5, 0.5, 2],
  [1, 1, 1, 1],
  [3, 1],
  [2, 2],
];
const SPARSE_RESTING = [[2, 2], [3, -1], [2, -2], [4]];
/** A phrase ends on a long note and takes a breath. */
const ENDINGS = [
  [3, -1],
  [2, -2],
  [1, 2, -1],
];

/** How many tunes are written for each one kept. */
const DRAFTS = 36;

/** A held note that grates: a semitone from a note of the chord under it
 *  and this long or longer, in beats. */
const HELD_BEATS = 1.5;
const CLASH_COST = 8;

/** The most the banjo's break is swung: it is sixteenths, which swung far
 *  come out long-long-short-short instead of even. */
const BREAK_SWING = 0.06;

/** The slow line stays this many semitones or more clear of the tune. */
const COUNTER_CLEAR = 3;

/** The chords, the picking fingers and the long notes are usually voiced
 *  from these notes up, and come down as far as the second of each pair to
 *  stay under a tune that lies low. */
const PIANO_CHORDS_FROM: [usual: number, least: number] = [57, 48];
const FINGERS_FROM: [usual: number, least: number] = [55, 50];
const BED_FROM: Record<string, [usual: number, least: number]> = {
  accordion: [57, 50],
  fiddle: [60, 55],
};

/** A tune that comes down to this note or lower is in among the banjo's
 *  roll, which then lies back by this much. */
const BANJO_SHARES_BELOW = 66;
const BANJO_LAID_BACK = 0.82;

const mod = (value: number, by: number) => ((value % by) + by) % by;

const pick = <T>(options: readonly T[], random: Random): T =>
  options[Math.floor(random() * options.length)];

/** mulberry32: small, fast, and the same sequence in every browser. */
export function createRng(seed: number): Random {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A generator of its own for one bar's one part, so a bar can be written
 *  without the bars before it. */
function rngFor(seed: number, place: number, salt: number): Random {
  const mixed =
    Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^
    Math.imul(place + 1, 0xc2b2ae35) ^
    Math.imul(salt + 1, 0x27d4eb2f);
  return createRng(mixed >>> 0);
}

/**
 * Where a beat lands once the bar is swung: the first half of every beat
 * is stretched and the second squeezed, so an offbeat eighth falls
 * `swing / 2` of a beat late and quicker notes keep their places around it.
 */
export function swungBeat(beat: number, swing: number): number {
  const whole = Math.floor(beat);
  const part = beat - whole;
  const half = 0.5 + swing / 2;

  return (
    whole +
    (part < 0.5 ? part * 2 * half : half + (part - 0.5) * 2 * (1 - half))
  );
}

export function barSeconds(bar: Pick<Bar, "bpm">): number {
  return (BEATS_PER_BAR * 60) / bar.bpm;
}

// ---------------------------------------------------------------------------
// Scales and chords
// ---------------------------------------------------------------------------

/** The semitones a place in the scale lies above the tonic. */
export function semitonesOf(scale: readonly number[], index: number): number {
  return scale[mod(index, 7)] + 12 * Math.floor(index / 7);
}

/** The chord a bar has on one of its beats. */
export function chordAt(chord: BarChord, beat: number): number {
  return Array.isArray(chord) ? chord[beat < 2 ? 0 : 1] : chord;
}

/** A bar's chords and the beats each lasts. */
function spansOf(chord: BarChord): Array<[beat: number, beats: number]> {
  return Array.isArray(chord)
    ? [
        [0, 2],
        [2, 2],
      ]
    : [[0, 4]];
}

const isChordTone = (index: number, degree: number) =>
  [0, 2, 4].includes(mod(index - (degree - 1), 7));

/** The pitch classes of a chord's root, third and fifth. */
function chordPcs(song: Song, degree: number, lift: number): number[] {
  return [0, 2, 4].map((step) =>
    mod(song.rootPc + lift + semitonesOf(song.scale, degree - 1 + step), 12),
  );
}

/** The lowest note at or above `low` with the pitch class `pc`. */
const noteFrom = (pc: number, low: number) => low + mod(pc - low, 12);

/** The chord's notes going up from `low`, however many are asked for. */
function tonesFrom(pcs: number[], low: number, count: number): number[] {
  const tones: number[] = [];

  for (let midi = low; tones.length < count; midi++) {
    if (pcs.includes(mod(midi, 12))) tones.push(midi);
  }
  return tones;
}

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII"];

function chordName(chord: BarChord): string {
  return (Array.isArray(chord) ? chord : [chord])
    .map((degree) => NUMERALS[degree - 1])
    .join(" ");
}

/** Brings a note into an instrument's range by octaves. */
function within(instrument: PitchedInstrument, midi: number): number {
  const { low, high } = RANGES[instrument];
  let note = midi;

  while (note < low) note += 12;
  while (note > high) note -= 12;
  return note;
}

/**
 * The tonic an instrument plays a tune from: the octave that keeps the
 * whole of the tune's span inside the instrument and nearest the middle of
 * its voice. Nothing if no octave holds it.
 */
export function tonicFor(
  song: Pick<Song, "rootPc" | "scale" | "span">,
  instrument: PitchedInstrument,
  lift = 0,
): number | undefined {
  const { low, high, centre } = RANGES[instrument];
  const bottom = semitonesOf(song.scale, song.span[0]);
  const top = semitonesOf(song.scale, song.span[1]);
  let best: number | undefined;

  for (let tonic = noteFrom(mod(song.rootPc + lift, 12), 12); ; tonic += 12) {
    if (tonic + top > high) break;
    if (tonic + bottom < low) continue;

    const middle = tonic + (bottom + top) / 2;
    if (
      best === undefined ||
      Math.abs(middle - centre) < Math.abs(best + (bottom + top) / 2 - centre)
    ) {
      best = tonic;
    }
  }

  return best;
}

/** The note an instrument plays for a place in the song's scale. */
function pitchFor(
  song: Song,
  instrument: PitchedInstrument,
  index: number,
  lift: number,
): number {
  const tonic =
    tonicFor(song, instrument, lift) ??
    noteFrom(mod(song.rootPc + lift, 12), RANGES[instrument].centre - 6);

  return within(instrument, tonic + semitonesOf(song.scale, index));
}

// ---------------------------------------------------------------------------
// Writing a tune
// ---------------------------------------------------------------------------

interface Slot {
  beat: number;
  beats: number;
  strong: boolean;
}

function slotsOf(cells: number[][]): Slot[] {
  return cells.flatMap((cell, bar) => {
    let beat = 0;

    return cell.flatMap((length) => {
      const at = beat;
      beat += Math.abs(length);
      if (length < 0) return [];

      return [
        {
          beat: bar * BEATS_PER_BAR + at,
          beats: length,
          strong: at === 0 || at === 2 || length >= 2,
        },
      ];
    });
  });
}

const sameCell = (a: number[], b: number[]) => a.join() === b.join();

/** A tune's rhythm: the motif's two bars, a bar that moves and a long
 *  note, the motif again, and a bar that moves into the last long note. */
function writeRhythm(
  random: Random,
  sparse: boolean,
  unlike?: number[],
): number[][] {
  const moving = sparse ? SPARSE_MOVING : MOVING;
  const resting = sparse ? SPARSE_RESTING : RESTING;
  const opening = pick(
    moving.filter((cell) => !unlike || !sameCell(cell, unlike)),
    random,
  );
  const reply = pick(resting, random);
  const third = random() < 0.6 ? opening : pick(moving, random);

  return [
    opening,
    reply,
    third,
    pick(ENDINGS, random),
    opening,
    reply,
    pick(moving, random),
    pick(ENDINGS, random),
  ];
}

interface Walk {
  mode: Mode;
  span: [number, number];
  chords: readonly BarChord[];
}

const degreeAt = (chords: readonly BarChord[], beat: number) =>
  chordAt(chords[Math.floor(beat / BEATS_PER_BAR)], beat % BEATS_PER_BAR);

/** The step weights of a sung line: mostly the next note, sometimes a
 *  third, seldom a fourth, and a repeat now and then. */
const STEP_WEIGHTS = [1, 5, 2.4, 0.6];

/**
 * Walks a run of notes from `from`: chord notes where the beat is strong,
 * the pentatonic between them, by step and small leap, turning back after
 * a leap, and arriving on one of `goals` if there are any.
 */
function walk(
  random: Random,
  { mode, span, chords }: Walk,
  slots: Slot[],
  from: number | undefined,
  goals: number[] | undefined,
  rising: boolean,
): number[] {
  const line: number[] = [];
  let last = from;
  let step = 0;

  slots.forEach((slot, i) => {
    const degree = degreeAt(chords, slot.beat);
    const left = slots.length - 1 - i;
    const options: number[] = [];
    const weights: number[] = [];

    for (let index = span[0]; index <= span[1]; index++) {
      const move = last === undefined ? 0 : index - last;
      const size = Math.abs(move);
      const chordTone = isChordTone(index, degree);
      const pentatonic = PENTATONIC[mode].includes(mod(index, 7));
      let weight: number;

      if (goals && left === 0) {
        if (!goals.includes(index)) continue;
        weight = size > 3 ? 0.05 : STEP_WEIGHTS[size] + (size === 1 ? 4 : 0);
      } else if (last === undefined) {
        // A tune opens on a note of its chord, in the middle of its span.
        if (!chordTone || !pentatonic) continue;
        weight = 1 / (1 + Math.abs(index - (span[0] + span[1]) / 2));
        if (rising) weight *= index > (span[0] + span[1]) / 2 ? 3 : 1;
      } else {
        if (size > 3) continue;
        weight = STEP_WEIGHTS[size];
        if (size === 0 && step === 0) weight *= 0.1;
        weight *= slot.strong ? (chordTone ? 5 : 0.2) : pentatonic ? 2.5 : 0.45;
        // A leap is answered by a step back the other way.
        if (Math.abs(step) >= 3 && Math.sign(move) === Math.sign(step)) {
          weight *= 0.15;
        }
        // The first half of a phrase leans one way, the second the other.
        const lean = i < slots.length / 2 === rising ? 1 : -1;
        if (Math.sign(move) === lean) weight *= 1.5;
        // It must still be able to reach where the phrase ends.
        if (goals) {
          const away = Math.min(...goals.map((goal) => Math.abs(goal - index)));
          if (away > 2 * left) continue;
          if (left === 1 && away === 1) weight *= 2.5;
        }
      }

      options.push(index);
      weights.push(weight);
    }

    let chosen = options[0] ?? last ?? 0;
    let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);

    for (let option = 0; option < options.length; option++) {
      roll -= weights[option];
      if (roll <= 0) {
        chosen = options[option];
        break;
      }
    }

    step = last === undefined ? 0 : chosen - last;
    last = chosen;
    line.push(chosen);
  });

  return line;
}

/** Whether a place in the scale lies a semitone from a note of the chord
 *  on `degree` without being one itself. */
function grates(mode: Mode, index: number, degree: number): boolean {
  if (isChordTone(index, degree)) return false;

  const scale = SCALES[mode];
  const own = mod(semitonesOf(scale, index), 12);

  return [0, 2, 4].some((step) => {
    const apart = mod(own - semitonesOf(scale, degree - 1 + step), 12);
    return apart === 1 || apart === 11;
  });
}

/** How far a tune is from one that sings: too many leaps or repeats, too
 *  narrow, too far outside the pentatonic, or, where its `chords` are
 *  given, holding a note a semitone from one of theirs. Lower is better. */
export function tuneCost(
  tune: TuneNote[],
  mode: Mode,
  chords?: readonly BarChord[],
): number {
  const moves = tune.slice(1).map((note, i) => note.index - tune[i].index);
  const sizes = moves.map(Math.abs);
  const count = (test: (size: number, i: number) => boolean) =>
    sizes.filter(test).length;
  const indices = tune.map(({ index }) => index);
  const width = Math.max(...indices) - Math.min(...indices);
  const outside = indices.filter(
    (index) => !PENTATONIC[mode].includes(mod(index, 7)),
  ).length;
  const clashes = chords
    ? tune.filter(
        ({ beat, beats, index }) =>
          beats >= HELD_BEATS && grates(mode, index, degreeAt(chords, beat)),
      ).length
    : 0;

  return (
    CLASH_COST * clashes +
    2 * Math.max(0, count((size) => size === 3) - 3) +
    5 * count((size) => size > 4) +
    2 * count((size) => size === 4) +
    1.5 * Math.max(0, count((size) => size === 0) - 3) +
    4 * count((size, i) => size === 0 && sizes[i + 1] === 0) +
    (width < 4 ? 6 : width < 5 ? 2 : 0) +
    0.8 * outside
  );
}

/** One draft of a tune over its chords. */
function draftTune(
  random: Random,
  walked: Walk,
  cells: number[][],
  part: Part,
): TuneNote[] {
  const { span, chords } = walked;
  const slots = slotsOf(cells);
  const inBars = (first: number, last: number) =>
    slots.filter(
      ({ beat }) =>
        beat >= first * BEATS_PER_BAR && beat < (last + 1) * BEATS_PER_BAR,
    );
  const places = Array.from(
    { length: span[1] - span[0] + 1 },
    (_, i) => span[0] + i,
  );
  const chordTones = (bar: number) =>
    places.filter((index) => isChordTone(index, degreeAt(chords, bar * 4 + 3)));
  const home = places.filter((index) => mod(index, 7) === 0);
  // The question ends away from home; the answer on it. The middle ends
  // wherever its last chord leaves it, to lead back to the tune.
  const away = chordTones(3).filter((index) => mod(index, 7) !== 0);
  const open = away.length > 0 ? away : chordTones(3);
  const close =
    part === "tune" || degreeAt(chords, 31) === 1 ? home : chordTones(7);
  const rising = random() < 0.6;

  const motif = walk(
    random,
    walked,
    inBars(0, 1),
    undefined,
    undefined,
    rising,
  );
  const question = walk(
    random,
    walked,
    inBars(2, 3),
    motif.at(-1),
    open,
    !rising,
  );
  // The motif comes back as it was, moved only where the chord under a
  // strong note has changed.
  const again = inBars(4, 5).map((slot, i) => {
    const degree = degreeAt(chords, slot.beat);
    if (!slot.strong || isChordTone(motif[i], degree)) return motif[i];

    return (
      [1, -1, 2, -2]
        .map((move) => motif[i] + move)
        .find(
          (index) =>
            index >= span[0] && index <= span[1] && isChordTone(index, degree),
        ) ?? motif[i]
    );
  });
  const cadence = walk(
    random,
    walked,
    inBars(6, 7),
    again.at(-1),
    close,
    rising,
  );

  return [...motif, ...question, ...again, ...cadence].map((index, i) => ({
    ...slots[i],
    index,
  }));
}

function writeTune(
  random: Random,
  walked: Walk,
  cells: number[][],
  part: Part,
): TuneNote[] {
  let best: TuneNote[] = [];
  let bestCost = Infinity;

  for (let draft = 0; draft < DRAFTS; draft++) {
    const tune = draftTune(random, walked, cells, part);
    const cost = tuneCost(tune, walked.mode, walked.chords);

    if (cost < bestCost) {
      best = tune;
      bestCost = cost;
    }
  }

  return best;
}

// ---------------------------------------------------------------------------
// A song
// ---------------------------------------------------------------------------

const THEME_SALT: Record<ThemeName, number> = {
  spring: 0x51,
  summer: 0x52,
  autumn: 0x53,
  winter: 0x54,
  village: 0x55,
};

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const copy = [...items];

  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Who dresses the tune in the Mayhem: a fiddle or a mandolin if the song
 *  has one, for theirs are the hands for quick notes. */
export function mayhemCarrier(
  song: Pick<Song, "lead" | "answer">,
): PitchedInstrument {
  const nimble: PitchedInstrument[] = ["fiddle", "mandolin"];

  if (nimble.includes(song.lead)) return song.lead;
  if (nimble.includes(song.answer)) return song.answer;
  return song.lead;
}

export function composeSong(themeName: ThemeName, seed: number): Song {
  const theme = THEMES[themeName];
  const random = createRng(Math.imul(seed ^ THEME_SALT[themeName], 0x9e3779b1));

  const mode = pick(theme.modes, random);
  const scale = SCALES[mode];
  const lead = pick(theme.leads, random);
  const answer = pick(
    theme.answers.filter((instrument) => instrument !== lead),
    random,
  );
  const beds = theme.beds.filter(
    (instrument) => instrument !== lead && instrument !== answer,
  );
  const bed = beds.length > 0 ? pick(beds, random) : undefined;
  const span = pick(SPANS, random);

  // A key in which both the lead and the answer can play any tune that
  // might be written in the span.
  const keys = shuffled(KEYS[mode], random);
  const rootPc =
    keys.find((pc) =>
      [lead, answer].every(
        (instrument) =>
          tonicFor({ rootPc: pc, scale, span }, instrument) !== undefined,
      ),
    ) ?? keys[0];
  const wantsLift = random() < LIFT_CHANCE;

  const progressions: Record<Part, readonly BarChord[]> = {
    tune: pick(PROGRESSIONS[mode].tune, random),
    middle: pick(PROGRESSIONS[mode].middle, random),
  };
  const tuneCells = writeRhythm(random, theme.sparse);
  const middleCells = writeRhythm(random, theme.sparse, tuneCells[0]);
  const tunes: Record<Part, TuneNote[]> = {
    tune: writeTune(
      random,
      { mode, span, chords: progressions.tune },
      tuneCells,
      "tune",
    ),
    middle: writeTune(
      random,
      { mode, span, chords: progressions.middle },
      middleCells,
      "middle",
    ),
  };

  // What the tunes turned out to reach, which may be less than the span
  // they were given: each instrument then takes them in the octave that
  // suits it best, a lead as high as it sounds well.
  const places = [...tunes.tune, ...tunes.middle].map(({ index }) => index);
  const reach: [number, number] = [Math.min(...places), Math.max(...places)];

  // The Mayhem goes up a tone where the one who plays it can follow.
  const carrier = mayhemCarrier({ lead, answer });
  const home = tonicFor({ rootPc, scale, span: reach }, carrier);
  const lifted = tonicFor({ rootPc, scale, span: reach }, carrier, LIFT);
  const lift =
    wantsLift && home !== undefined && lifted === home + LIFT ? LIFT : 0;

  const base = pick(theme.patterns.base, random);
  const alternating = pick(
    theme.patterns.alternating.filter((name) => name !== base),
    random,
  );

  return {
    themeName,
    seed,
    bpm: theme.bpm,
    mode,
    rootPc,
    scale,
    lead,
    answer,
    bed,
    progressions,
    tunes,
    span: reach,
    patterns: { base, alternating },
    form: pick(theme.forms, random),
    lift,
  };
}

/** The sections a performance goes round. On its own a turn plays the tune
 *  twice, the middle and the tune again, and never ends. */
export function planOf(song: Song, performance: Performance): SectionPlan[] {
  if (performance === "cycle") return song.form;

  return [
    [performance, "tune"],
    [performance, "tune"],
    [performance, "middle"],
    [performance, "tune"],
  ];
}

// ---------------------------------------------------------------------------
// A section
// ---------------------------------------------------------------------------

interface Section {
  song: Song;
  theme: Theme;
  index: number;
  turn: TurnName;
  part: Part;
  lift: number;
  /** The song opens here: the band comes in a few at a time. */
  opening: boolean;
  /** The song ends here, on a held chord. */
  closing: boolean;
  chords: readonly BarChord[];
  tune: TuneNote[];
  /** Who has the tune in each bar. */
  carriers: PitchedInstrument[];
  /** The lowest note each bar's carrier plays anywhere in the section's
   *  tune: what is played under the tune keeps below it. */
  tuneLow: number[];
  pattern: PatternName;
  /** The first note of whatever comes next, for a fill to lead into. */
  leadsTo: number;
  /** The chord whatever comes next opens on. */
  nextDegree: number;
}

const clampTo = (value: number, [low, high]: [number, number]) =>
  Math.min(high, Math.max(low, value));

/**
 * Dresses a tune for the dance: a quarter note becomes two eighths that
 * pass or lean towards the next note, and a half note turns about itself.
 * The long notes where phrases end are left alone.
 */
export function ornament(
  tune: TuneNote[],
  span: [number, number],
  random: Random,
): TuneNote[] {
  return tune.flatMap((note, i) => {
    const next = tune[i + 1]?.index ?? note.index;
    const towards = Math.sign(next - note.index);
    const far = Math.abs(next - note.index) >= 2;

    if (note.beats === 1 && random() < 0.65) {
      // Through the gap to a note a third away; round a neighbour to one
      // that is next door or the same.
      const second = far
        ? note.index + towards
        : note.index + (towards > 0 ? -1 : 1);

      return [
        { ...note, beats: 0.5 },
        {
          beat: note.beat + 0.5,
          beats: 0.5,
          index: clampTo(second, span),
          strong: false,
        },
      ];
    }

    if (note.beats === 2 && random() < 0.8) {
      const neighbour = note.index + 1 <= span[1] ? 1 : -1;

      return [
        { ...note, beats: 1 },
        {
          beat: note.beat + 1,
          beats: 0.5,
          index: note.index + neighbour,
          strong: false,
        },
        { beat: note.beat + 1.5, beats: 0.5, index: note.index, strong: false },
      ];
    }

    return [note];
  });
}

const SALT = { section: 1, fill: 2, bass: 3, shape: 4 };

function sectionOf(
  song: Song,
  performance: Performance,
  index: number,
): Section {
  const theme = THEMES[song.themeName];
  const plan = planOf(song, performance);
  const [turn, part] = plan[index];
  const [, nextPart] = plan[(index + 1) % plan.length];
  const random = rngFor(song.seed, index, SALT.section);
  const lift = turn === "mayhem" ? song.lift : 0;
  const { lead, answer } = song;

  // The lead and the answer take a phrase each, two bars or four.
  const trades =
    random() < 0.6
      ? [lead, lead, answer, answer, lead, lead, answer, answer]
      : [lead, lead, lead, lead, answer, answer, answer, answer];
  const carriers =
    turn === "alternating"
      ? trades
      : Array.from({ length: BARS_PER_SECTION }, () =>
          turn === "mayhem" ? mayhemCarrier(song) : lead,
        );

  const written = song.tunes[part];
  const tune =
    turn === "mayhem" ? ornament(written, song.span, random) : written;

  const lowestFor = (instrument: PitchedInstrument) =>
    Math.min(
      ...tune.map((written) => pitchFor(song, instrument, written.index, lift)),
    );

  return {
    song,
    theme,
    index,
    turn,
    part,
    lift,
    opening: performance === "cycle" && index === 0,
    closing: performance === "cycle" && index === plan.length - 1,
    chords: song.progressions[part],
    tune,
    carriers,
    tuneLow: carriers.map(lowestFor),
    pattern: turn === "mayhem" ? "boomChick" : song.patterns[turn],
    leadsTo: song.tunes[nextPart][0].index,
    nextDegree: chordAt(song.progressions[nextPart][0], 0),
  };
}

// ---------------------------------------------------------------------------
// A bar
// ---------------------------------------------------------------------------

interface Writing {
  section: Section;
  /** The bar's place in its section. */
  bar: number;
  chord: BarChord;
  /** The last bar of the song: everyone lands and lets it ring. */
  final: boolean;
  /** The last bar of a Mayhem: the band stops and the banjo breaks. */
  stopped: boolean;
  /** Where a phrase ends: the figures turn. */
  turned: boolean;
  /** Who plays a fill in this bar and the beat it starts on. */
  fill?: { instrument: PitchedInstrument; beat: number };
  random: Random;
}

const note = (
  voice: Voice,
  instrument: Instrument,
  beat: number,
  beats: number,
  midi: number,
  velocity: number,
  strum = 0,
): NoteEvent => ({
  voice,
  instrument,
  beat,
  beats,
  midi,
  velocity,
  strum,
  glide: 0,
});

const isSustained = (instrument: Instrument) => SUSTAINED.includes(instrument);

/** Where a part that usually starts from `usual` starts instead to stay
 *  under a tune whose lowest note is `tuneLow`: an octave under that note,
 *  but no lower than `least`. */
const under = (tuneLow: number, [usual, least]: [number, number]) =>
  Math.min(usual, Math.max(least, tuneLow - 12));

/** The tune's notes that start in a bar, as beats from its bar line. */
function tuneIn(section: Section, bar: number): TuneNote[] {
  const first = bar * BEATS_PER_BAR;

  return section.tune
    .filter(({ beat }) => beat >= first && beat < first + BEATS_PER_BAR)
    .map((written) => ({ ...written, beat: written.beat - first }));
}

/** The tune's notes in this bar, from whoever has it. Whoever that is,
 *  the tune is the lead voice: the answer is what is played around it. */
function tuneBar(writing: Writing): NoteEvent[] {
  const { section, bar, final, stopped } = writing;
  const { song, lift } = section;
  const instrument = section.carriers[bar];
  const voice: Voice = "lead";

  return tuneIn(section, bar).flatMap((written, i, inBar) => {
    const { beat } = written;
    // The band has stopped: only the downbeat is sung, and cut short.
    if (stopped && beat >= 1) return [];

    const midi = pitchFor(song, instrument, written.index, lift);
    const last = i === inBar.length - 1;
    const velocity = (written.strong ? 0.86 : 0.72) + (beat === 0 ? 0.04 : 0);
    const length = stopped ? Math.min(1, written.beats) : written.beats;

    if (final && last) {
      // The last note of the song is held under the ringing chord: blown
      // or bowed to the bar line, or plucked and left to ring.
      return [
        note(
          voice,
          instrument,
          beat,
          isSustained(instrument) ? 4 : 8,
          midi,
          velocity,
        ),
      ];
    }

    if (isSustained(instrument)) {
      // A breath before a rest, a bow change before another note.
      const held = length >= 2 ? length * 0.9 : length * 0.95;
      return [note(voice, instrument, beat, held, midi, velocity)];
    }

    return [note(voice, instrument, beat, length, midi, velocity)];
  });
}

/** The pentatonic notes of the tune's span, bottom to top. */
function ladderOf(song: Song): number[] {
  const rungs: number[] = [];

  for (let index = song.span[0]; index <= song.span[1]; index++) {
    if (PENTATONIC[song.mode].includes(mod(index, 7))) rungs.push(index);
  }
  return rungs;
}

/** The ways a fill arrives beside the note it leads to, as steps along the
 *  ladder from that note. */
const FILL_SHAPES = [
  [-3, -2, -1],
  [3, 2, 1],
  [1, 2, 1],
  [-1, -2, -1],
  [-4, -3, -2, -1],
  [4, 3, 2, 1],
  [-2, -1, 1],
];

/** Who answers where this bar's phrase ends, if anyone does. */
function fillFor(
  section: Section,
  bar: number,
  random: Random,
): Writing["fill"] {
  const { song, turn, closing } = section;
  const idle = section.carriers[bar] === song.lead ? song.answer : song.lead;
  const ends = bar === 3 || bar === 7;

  if (!ends || (closing && bar === 7)) return undefined;
  // The Mayhem's last bar is the banjo's; the first section is left bare.
  if (turn === "mayhem" && bar === 7) return undefined;
  if (turn !== "mayhem" && bar === 3 && random() < 0.4) return undefined;
  if (section.opening && bar === 3) return undefined;

  return { instrument: idle, beat: random() < 0.5 ? 2 : 2.5 };
}

/** A few notes from the answering instrument, up or down the pentatonic
 *  to stop beside the note the tune takes up on. */
function fillBar(writing: Writing): NoteEvent[] {
  const { section, bar, fill, random } = writing;
  if (!fill) return [];

  const { song, lift } = section;
  const { instrument } = fill;
  const voice: Voice = "answer";
  const ladder = ladderOf(song);
  const target =
    bar === 7
      ? section.leadsTo
      : (section.tune.find(({ beat }) => beat >= (bar + 1) * BEATS_PER_BAR)
          ?.index ?? 0);
  const rung = ladder.reduce(
    (best, index, i) =>
      Math.abs(index - target) < Math.abs(ladder[best] - target) ? i : best,
    0,
  );
  const count = Math.round((BEATS_PER_BAR - fill.beat) * 2);
  const shapes = FILL_SHAPES.filter(
    (shape) =>
      shape.length <= count &&
      shape.every((move) => ladder[rung + move] !== undefined),
  );
  if (shapes.length === 0) return [];

  const shape = pick(shapes, random);
  const start = BEATS_PER_BAR - shape.length / 2;

  return shape.map((move, i) =>
    note(
      voice,
      instrument,
      start + i / 2,
      isSustained(instrument) ? 0.47 : 0.5,
      pitchFor(song, instrument, ladder[rung + move], lift),
      i === shape.length - 1 ? 0.7 : 0.62,
    ),
  );
}

/** The slow line under the tune in the alternating turn's second phrase:
 *  a note of the chord a third or more below what the tune is sounding,
 *  from whoever is waiting. Nothing where their instrument cannot get
 *  under the tune. */
function counterBar(writing: Writing): NoteEvent[] {
  const { section, bar, chord, fill, final } = writing;
  const { song, lift } = section;
  if (section.turn !== "alternating" || bar < 4 || final) return [];

  const carrier = section.carriers[bar];
  const idle = carrier === song.lead ? song.answer : song.lead;
  // The guitar is busy picking.
  if (idle === "guitar") return [];

  const first = bar * BEATS_PER_BAR;

  return spansOf(chord).flatMap(([beat, beats]) => {
    const end = fill ? Math.min(beat + beats, fill.beat) : beat + beats;
    if (end - beat < 1) return [];

    // Everything the tune sounds while the line is held.
    const sung = section.tune.filter(
      (written) =>
        written.beat < first + end &&
        written.beat + written.beats > first + beat,
    );
    if (sung.length === 0) return [];

    const heard = sung.map(({ index }) => pitchFor(song, carrier, index, lift));
    const pcs = chordPcs(song, chordAt(chord, beat), lift);
    const { low, high } = RANGES[idle];

    // Under the tune where the one waiting can get under it, and over it
    // where it cannot: never among the tune's own notes.
    let midi = Math.min(Math.min(...heard) - COUNTER_CLEAR, high);
    while (!pcs.includes(mod(midi, 12))) midi--;

    if (midi < low) {
      midi = Math.max(Math.max(...heard) + COUNTER_CLEAR, low);
      while (!pcs.includes(mod(midi, 12))) midi++;
      if (midi > high) return [];
    }

    return [
      note(
        "counter",
        idle,
        beat,
        (end - beat) * (isSustained(idle) ? 0.92 : 1),
        midi,
        0.5,
      ),
    ];
  });
}

/** A chord as the guitar holds it: two bass strings for the thumb, three
 *  strings for the fingers, from `from` up, and one more on top. */
function guitarShape(pcs: number[], from: number) {
  const root = noteFrom(pcs[0], RANGES.guitar.low);
  const other = root + 7 <= 54 ? root + 7 : root - 5;
  const [first, second, third, top] = tonesFrom(pcs, from, 4);

  return { root, other, fingers: [first, second, third], top };
}

function guitarBar(writing: Writing): NoteEvent[] {
  const { section, bar, chord, final, stopped, turned, fill } = writing;
  const { song, lift } = section;
  const carrying = section.carriers[bar] === "guitar";
  const sung = tuneIn(section, bar);
  const sungMidis = carrying
    ? sung.map(({ index }) => pitchFor(song, "guitar", index, lift))
    : [];
  const shapeAt = (beat: number) =>
    guitarShape(
      chordPcs(song, chordAt(chord, beat), lift),
      under(section.tuneLow[bar], FINGERS_FROM),
    );
  const roll = (beat: number, beats: number, velocity: number) => {
    const { root, other, fingers, top } = shapeAt(beat);

    return [...new Set([root, other, ...fingers, top])]
      .sort((a, b) => a - b)
      .map((midi, strum) =>
        note("guitar", "guitar", beat, beats, midi, velocity, strum),
      );
  };

  if (final) {
    const strings = roll(0, 8, 0.8);
    if (!carrying) return strings;

    // The last note of the tune is under a finger: its string is left out
    // of the roll, or the top one if the tune is on none of them.
    const held = strings.filter(({ midi }) => !sungMidis.includes(midi));
    return (held.length < strings.length ? held : strings.slice(0, -1)).map(
      (event, strum) => ({ ...event, strum }),
    );
  }
  if (stopped) {
    // One brushed chord, stopped at once.
    return shapeAt(0).fingers.map((midi, strum) =>
      note("guitar", "guitar", 0, 0.5, midi, 0.7, strum),
    );
  }

  const filling = fill?.instrument === "guitar" ? fill.beat : BEATS_PER_BAR;
  const pattern = PATTERNS[section.pattern][turned ? "turned" : "plain"];
  // With the tune in its fingers the guitar keeps its thumb going and
  // picks in the gaps: a finger plucks only where the tune has no note of
  // its own to start, and nothing is brushed or rolled.
  const plucks: Pluck[] = pattern.filter(([beat, string]) => {
    if (string === "T" || string === "t") return true;
    if (beat >= filling - 0.01) return false;
    if (!carrying) return string !== "R" || fill?.instrument !== "guitar";

    return (
      typeof string === "number" &&
      !sung.some((written) => Math.abs(written.beat - beat) < 0.01)
    );
  });
  const rolled = plucks.find(([, string]) => string === "R")?.[0];
  const until = Math.min(BEATS_PER_BAR, rolled ?? BEATS_PER_BAR);
  const twoChords = Array.isArray(chord);

  return plucks.flatMap(([beat, string, velocity]) => {
    const { root, other, fingers } = shapeAt(beat);

    switch (string) {
      case "T":
      case "t": {
        // A new chord is met on its root.
        const onRoot = string === "T" || (twoChords && beat >= 2);
        const beats = Math.min(2, until - beat);

        return beats > 0
          ? [
              note(
                "thumb",
                "guitar",
                beat,
                beats,
                onRoot ? root : other,
                velocity,
              ),
            ]
          : [];
      }
      case "S":
        return fingers.map((midi, strum) =>
          note("guitar", "guitar", beat, 0.4, midi, velocity, strum),
        );
      case "U":
        return [fingers[2], fingers[1]].map((midi, strum) =>
          note("guitar", "guitar", beat, 0.3, midi, velocity, strum),
        );
      case "R":
        return roll(beat, BEATS_PER_BAR - beat, velocity);
      default: {
        const beats = Math.min(1.5, until - beat);
        const midi = fingers[string - 1];
        // A string the tune is on is left to the tune.
        if (beats <= 0 || sungMidis.includes(midi)) return [];

        return [note("guitar", "guitar", beat, beats, midi, velocity)];
      }
    }
  });
}

/** The piano: a soft chord now and then, the tune an octave up in places,
 *  and a light offbeat in the dance. Nothing if it has the tune. */
function pianoBar(writing: Writing): NoteEvent[] {
  const { section, bar, chord, final, stopped } = writing;
  const { song, lift, turn } = section;
  if (song.lead === "piano" || song.answer === "piano") return [];

  const chordFrom = (
    beat: number,
    beats: number,
    velocity: number,
    rolled = true,
  ) =>
    tonesFrom(
      chordPcs(song, chordAt(chord, beat), lift),
      under(section.tuneLow[bar], PIANO_CHORDS_FROM),
      3,
    ).map((midi, strum) =>
      note("piano", "piano", beat, beats, midi, velocity, rolled ? strum : 0),
    );

  if (final) {
    const [root] = chordPcs(song, 1, lift);
    return [
      note("piano", "piano", 0, 8, noteFrom(root, 48), 0.55),
      ...chordFrom(0, 8, 0.55).map((event) => ({
        ...event,
        strum: event.strum + 1,
      })),
    ];
  }
  if (stopped) return chordFrom(0, 0.5, 0.6, false);
  if (section.opening && bar < 4) return [];

  if (turn === "mayhem") {
    return [1, 3].flatMap((beat) => chordFrom(beat, 0.5, 0.5, false));
  }

  // The second phrase of a later verse: the tune again, an octave up.
  const doubles =
    turn === "base" && section.index > 0 && section.part === "tune" && bar >= 4;
  if (doubles) {
    const lead = section.carriers[bar];
    const first = bar * BEATS_PER_BAR;

    return section.tune
      .filter(({ beat }) => beat >= first && beat < first + BEATS_PER_BAR)
      .map((written) => {
        const sung = pitchFor(song, lead, written.index, lift);
        const above = sung + 12 <= RANGES.piano.high ? sung + 12 : sung - 12;

        return note(
          "piano",
          "piano",
          written.beat - first,
          written.beats,
          within("piano", above),
          written.strong ? 0.5 : 0.42,
        );
      });
  }

  // More of it when the guitar's fingers are busy with the tune.
  const everyBar = turn === "alternating" || section.carriers[bar] === "guitar";
  if (!everyBar && bar % 2 === 1) return [];

  return spansOf(chord)
    .filter(([beat]) => beat === 0 || everyBar)
    .flatMap(([beat, beats]) => chordFrom(beat, Math.min(3, beats), 0.44));
}

/** Long quiet notes under the band. */
function bedBar(writing: Writing): NoteEvent[] {
  const { section, bar, chord, final, stopped } = writing;
  const { song, theme, lift, turn } = section;
  const { bed } = song;

  if (!bed || stopped || section.opening) return [];
  if (!theme.bedIn.includes(turn)) return [];

  return spansOf(chord).flatMap(([beat, beats]) => {
    const pcs = chordPcs(song, chordAt(chord, beat), lift);
    const from = under(section.tuneLow[bar], BED_FROM[bed] ?? BED_FROM.fiddle);
    const tones = tonesFrom(pcs, from, bed === "accordion" ? 2 : 1);

    return tones.map((midi) =>
      note("bed", bed, beat, final ? 4.5 : beats * 0.96, midi, 0.5),
    );
  });
}

/** The scale note just under `midi`, for the bass to step up from. */
function stepBelow(song: Song, midi: number, lift: number): number {
  for (let below = midi - 1; ; below--) {
    const pc = mod(below - song.rootPc - lift, 12);
    if (song.scale.includes(pc)) return below;
  }
}

/** The scale note just over `midi`. */
function stepAbove(song: Song, midi: number, lift: number): number {
  for (let above = midi + 1; ; above++) {
    const pc = mod(above - song.rootPc - lift, 12);
    if (song.scale.includes(pc)) return above;
  }
}

/** The furthest the bass drops to the note it steps into the next bar
 *  from: a fifth. Further than that it comes down from over the note. */
const BASS_DROP = 7;

/** The scale note beside `target` that the bass steps into it from: the one
 *  under it, unless that is a long way down from where the bass is. */
function approach(song: Song, from: number, target: number, lift: number) {
  const below = stepBelow(song, target, lift);
  return from - below > BASS_DROP ? stepAbove(song, target, lift) : below;
}

function bassBar(writing: Writing): NoteEvent[] {
  const { section, bar, chord, final, stopped, random } = writing;
  const { song, theme, lift, turn } = section;
  // The roots lie from A up to the G sharp above it: low enough to be a
  // bass and high enough to be heard on a small speaker.
  const rootOf = (degree: number) =>
    noteFrom(chordPcs(song, degree, lift)[0], 33);
  const toneOf = (degree: number, step: 1 | 2) => {
    const root = rootOf(degree);
    const tone = noteFrom(chordPcs(song, degree, lift)[step], root);
    // The fifth goes under a high root, as a bass player's hand would.
    return step === 2 && root >= 40 ? tone - 12 : tone;
  };
  const play = (beat: number, beats: number, midi: number, velocity: number) =>
    note("bass", "bass", beat, beats, within("bass", midi), velocity);

  const first = chordAt(chord, 0);
  const second = chordAt(chord, 2);
  const next =
    bar === 7 ? section.nextDegree : chordAt(section.chords[bar + 1], 0);

  if (final) return [play(0, 8, rootOf(first), 0.85)];
  if (stopped) {
    // Down on the one, then by way of the home key's fifth to wherever the
    // song goes next.
    const homeRoot = (degree: number) =>
      noteFrom(chordPcs(song, degree, 0)[0], 33);

    return [
      play(0, 0.75, rootOf(first), 0.9),
      play(2, 0.9, homeRoot(5), 0.75),
      play(
        3,
        0.9,
        approach(song, homeRoot(5), homeRoot(section.nextDegree), 0),
        0.8,
      ),
    ];
  }

  if (turn === "mayhem") {
    // Walking: root, third, fifth and a step into the next bar.
    const into = approach(
      song,
      first === second ? toneOf(first, 2) : rootOf(second),
      rootOf(next),
      lift,
    );

    return first === second
      ? [
          play(0, 0.95, rootOf(first), 0.88),
          play(1, 0.95, toneOf(first, 1), 0.72),
          play(2, 0.95, toneOf(first, 2), 0.8),
          play(3, 0.95, next === first ? toneOf(first, 1) : into, 0.72),
        ]
      : [
          play(0, 0.95, rootOf(first), 0.88),
          play(1, 0.95, toneOf(first, 2), 0.72),
          play(2, 0.95, rootOf(second), 0.8),
          play(3, 0.95, into, 0.72),
        ];
  }

  if (first !== second) {
    return [
      play(0, 1.9, rootOf(first), 0.85),
      play(2, 1.9, rootOf(second), 0.8),
    ];
  }

  if (theme.longBass && turn === "base") {
    return [play(0, 3.6, rootOf(first), 0.82)];
  }

  // Two to the bar, and now and then a step up into a new chord.
  const steps = next !== first && random() < 0.5;

  return [
    play(0, 1.9, rootOf(first), 0.86),
    play(2, steps ? 1.45 : 1.9, toneOf(first, 2), 0.74),
    ...(steps
      ? [
          play(
            3.5,
            0.5,
            approach(song, toneOf(first, 2), rootOf(next), lift),
            0.66,
          ),
        ]
      : []),
  ];
}

/** The banjo's roll through the chord. */
function banjoBar(writing: Writing): NoteEvent[] {
  const { section, bar, chord, final, stopped } = writing;
  const { song, theme, lift } = section;
  if (section.turn !== "mayhem" || final) return [];

  if (stopped) {
    // The break: up and over the chord that leads home, getting louder.
    const pcs = chordPcs(song, 5, 0);
    const tones = tonesFrom(pcs, 59, 5);
    const order = [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 2, 1];

    return order.map((tone, i) =>
      note(
        "banjo",
        "banjo",
        1 + i / 4,
        0.25,
        within("banjo", tones[tone]),
        0.55 + 0.03 * i,
      ),
    );
  }

  // Sixteenths, forwards through the chord and back by turns, so no two
  // bars running roll the same way; eighths where the dance is a gentle one.
  const quick = theme.quickRolls;
  const step = quick ? 0.25 : 0.5;
  const order = !quick
    ? [0, 1, 2, 1]
    : bar % 2 === 0
      ? [0, 1, 2, 0, 1, 2, 0, 1]
      : [2, 1, 0, 2, 1, 0, 1, 2];

  // With the tune down among its notes the banjo lies back.
  const touch =
    section.tuneLow[bar] <= BANJO_SHARES_BELOW ? BANJO_LAID_BACK : 1;

  return Array.from({ length: BEATS_PER_BAR / step }, (_, i) => {
    const beat = i * step;
    const tones = tonesFrom(chordPcs(song, chordAt(chord, beat), lift), 59, 3);
    const onBeat = Number.isInteger(beat);

    return note(
      "banjo",
      "banjo",
      beat,
      step,
      tones[order[i % order.length]],
      (onBeat ? 0.66 : 0.52) * touch,
    );
  });
}

const HIT_VELOCITY: Record<string, number> = { X: 1.2, x: 1, o: 0.6 };

function drumsBar(writing: Writing): NoteEvent[] {
  const { section, bar, final, stopped, turned } = writing;
  const kit = section.theme.kits[section.turn];
  if (section.opening && bar < 4) return [];

  const hits = kit.flatMap(([instrument, row, velocity]) =>
    [...row].flatMap((mark, i) => {
      const beat = (i * BEATS_PER_BAR) / row.length;
      const weight = HIT_VELOCITY[mark];

      return weight === undefined
        ? []
        : [note("drums", instrument, beat, 0.25, 0, velocity * weight)];
    }),
  );

  // Everyone lands together and leaves the chord alone.
  if (final) return hits.filter(({ beat }) => beat === 0);
  if (stopped) {
    return [
      ...hits.filter(({ beat }) => beat === 0),
      ...hits
        .filter(({ instrument, beat }) => instrument === "clap" && beat === 1)
        .flatMap((clap) => [
          { ...clap, beat: 2 },
          { ...clap, beat: 3 },
        ]),
    ];
  }
  if (!turned || kit.length === 0) return hits;

  // Where a phrase ends the first player adds a little run to the bar line.
  const [instrument, , velocity] = kit[0];
  return [
    ...hits,
    note("drums", instrument, 3.25, 0.25, 0, velocity * 0.55),
    note("drums", instrument, 3.75, 0.25, 0, velocity * 0.7),
  ];
}

/** One string, key or reed sounds a note once: where two parts of a bar ask
 *  the same instrument for the same note on the same beat, the first to
 *  ask - the tune before what goes with it - has it. */
function withoutDoubles(events: NoteEvent[]): NoteEvent[] {
  const asked = new Set<string>();

  return events.filter(({ instrument, midi, beat }) => {
    if (midi === 0) return true;

    const key = `${instrument}:${midi}:${beat}`;
    if (asked.has(key)) return false;
    asked.add(key);
    return true;
  });
}

/** One bar of a song, wherever it is: `index` counts from the song's first
 *  bar and goes round when the performance has been played through. */
export function writeBar(
  song: Song,
  performance: Performance,
  index: number,
  intensity = 1,
): Bar {
  const plan = planOf(song, performance);
  const sectionIndex = Math.floor(index / BARS_PER_SECTION) % plan.length;
  const bar = index % BARS_PER_SECTION;
  const section = sectionOf(song, performance, sectionIndex);
  const { theme, turn } = section;
  const place = sectionIndex * BARS_PER_SECTION + bar;
  const last = bar === BARS_PER_SECTION - 1;

  const writing: Writing = {
    section,
    bar,
    chord: section.chords[bar],
    final: section.closing && last,
    stopped: turn === "mayhem" && last && !section.closing,
    turned: bar === 3 || bar === 7,
    fill: fillFor(section, bar, rngFor(song.seed, place, SALT.fill)),
    random: rngFor(song.seed, place, SALT.bass),
  };
  const filling = { ...writing, random: rngFor(song.seed, place, SALT.shape) };

  const swing =
    turn === "mayhem" ? (theme.mayhemSwing ?? theme.swing) : theme.swing;

  const events = withoutDoubles([
    ...tuneBar(writing),
    ...fillBar(filling),
    ...counterBar(writing),
    ...guitarBar(writing),
    ...bassBar(writing),
    ...banjoBar(writing),
    ...(intensity >= PIANO_FROM ? pianoBar(writing) : []),
    ...(intensity >= DRUMS_FROM
      ? [...bedBar(writing), ...drumsBar(writing)]
      : []),
  ]);

  return {
    index,
    sectionIndex,
    barInSection: bar,
    theme: song.themeName,
    song: song.seed,
    performance,
    turn,
    part: section.part,
    carrier: section.carriers[bar],
    bpm: song.bpm,
    swing: writing.stopped ? Math.min(swing, BREAK_SWING) : swing,
    level: theme.level,
    lift: section.lift,
    chordName: chordName(section.chords[bar]),
    energy: ENERGY[turn] * (0.5 + 0.5 * intensity),
    final: writing.final,
    events,
  };
}

/** Writes a song a bar at a time, for the live player. */
export class Composer {
  private playing = "";
  private song: Song | undefined;
  private index = 0;

  nextBar(params: ComposerParams): Bar {
    const performance = params.performance ?? GAME_PERFORMANCE;
    const playing = `${params.theme}:${params.song}:${performance}`;

    if (!this.song || playing !== this.playing) {
      this.playing = playing;
      this.song = composeSong(params.theme, params.song);
      this.index = 0;
    }

    return writeBar(this.song, performance, this.index++, params.intensity);
  }
}
