/**
 * The band and its five books of songs: who can play, how far each
 * instrument reaches, the shapes a picking hand and a pair of shakers go
 * round, and what each season asks of them. Plain data; the composer
 * (`composer.ts`) does the writing.
 *
 * Every instrument here is one that was recorded, under the same name as in
 * the sample index, so the band can only be asked for what it has.
 */
import type { ThemeName } from "./tracks";

export const PITCHED = [
  "guitar",
  "bass",
  "mandolin",
  "banjo",
  "piano",
  "fiddle",
  "accordion",
  "harmonica",
] as const;

export const PERCUSSION = [
  "shaker",
  "woodblock",
  "clap",
  "tambourine",
  "kick",
  "brush",
  "rim",
  "washboard",
  "stomp",
  "spoons",
] as const;

export type PitchedInstrument = (typeof PITCHED)[number];
export type PercussionInstrument = (typeof PERCUSSION)[number];
export type Instrument = PitchedInstrument | PercussionInstrument;

/** Blown and bowed: a note lasts as long as it is written. The rest are
 *  struck or plucked and ring on by themselves. */
export const SUSTAINED: readonly Instrument[] = [
  "fiddle",
  "accordion",
  "harmonica",
];

/** The notes each instrument is written within, and the note a tune is
 *  centred on when it has one: high in its voice for those that lead, so
 *  the tune lies over what goes with it. Every note is one that was
 *  recorded or lies within three semitones of one. */
export const RANGES: Record<
  PitchedInstrument,
  { low: number; high: number; centre: number }
> = {
  guitar: { low: 42, high: 77, centre: 67 },
  bass: { low: 28, high: 52, centre: 38 },
  mandolin: { low: 59, high: 84, centre: 73 },
  banjo: { low: 59, high: 76, centre: 66 },
  piano: { low: 48, high: 84, centre: 70 },
  fiddle: { low: 55, high: 79, centre: 71 },
  accordion: { low: 50, high: 74, centre: 66 },
  harmonica: { low: 60, high: 86, centre: 73 },
};

/** The most notes an instrument can sound at once: six strings, two
 *  hands, one breath, one bow. */
export const POLYPHONY: Record<PitchedInstrument, number> = {
  guitar: 6,
  piano: 6,
  accordion: 2,
  bass: 1,
  mandolin: 1,
  banjo: 1,
  fiddle: 1,
  harmonica: 1,
};

export type Mode = "major" | "dorian";

export const SCALES: Record<Mode, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};

/** The five degrees of each scale a folk tune leans on. */
export const PENTATONIC: Record<Mode, readonly number[]> = {
  major: [0, 1, 2, 4, 5],
  dorian: [0, 2, 3, 4, 6],
};

/** The keys the band is at home in, as pitch classes of the tonic. */
export const KEYS: Record<Mode, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 10],
  dorian: [2, 4, 7, 9, 11],
};

/** A bar's chord, or its two, by the degree of the scale they stand on
 *  (1 the tonic). */
export type BarChord = number | [number, number];

/** Eight bars of chords for each of a song's two tunes. The tune asks a
 *  question in its first four bars and comes home in its last; the middle
 *  starts away from home and leads back to it. */
export const PROGRESSIONS: Record<
  Mode,
  Record<"tune" | "middle", readonly BarChord[][]>
> = {
  major: {
    tune: [
      [1, 4, 1, 5, 1, 4, [1, 5], 1],
      [1, 1, 4, 5, 1, 1, [4, 5], 1],
      [1, 6, 4, 5, 1, 6, [4, 5], 1],
      [1, 5, 6, 4, 1, 5, [4, 5], 1],
      [1, 4, 5, 5, 1, 4, [2, 5], 1],
      [1, 3, 4, 5, 1, 3, [4, 5], 1],
    ],
    middle: [
      [4, 1, 4, 5, 4, 1, 2, 5],
      [6, 4, 1, 5, 6, 4, 5, 5],
      [4, 4, 1, 1, 2, 2, 5, 5],
      [6, 3, 4, 1, 6, 3, 4, 5],
    ],
  },
  dorian: {
    tune: [
      [1, 7, 1, 4, 1, 7, [3, 7], 1],
      [1, 4, 1, 7, 1, 4, 7, 1],
      [1, 3, 7, 4, 1, 3, [4, 7], 1],
      [1, 1, 7, 4, 1, 1, [7, 5], 1],
    ],
    middle: [
      [3, 7, 1, 4, 3, 7, 4, 7],
      [4, 1, 4, 7, 4, 1, 3, 7],
      [3, 3, 7, 7, 4, 4, 5, 7],
    ],
  },
};

/** The ways a song is played. */
export const TURN_NAMES = ["base", "alternating", "mayhem"] as const;
export type TurnName = (typeof TURN_NAMES)[number];

/** Which of the song's two tunes a section plays. */
export type Part = "tune" | "middle";

/** One section of a song: eight bars of one tune, played one way. */
export type SectionPlan = [TurnName, Part];

/**
 * What a picking hand does in a bar. `T` is the thumb on the chord's root
 * and `t` the thumb on its other bass string; 1, 2 and 3 are the fingers on
 * the three strings above, low to high. `S` brushes down across those three
 * and stops them, `U` flicks back up across two, and `R` rolls the whole
 * chord slowly and lets it ring.
 */
export type PickedString = "T" | "t" | 1 | 2 | 3 | "S" | "U" | "R";
export type Pluck = [beat: number, string: PickedString, velocity: number];

export interface Pattern {
  plain: Pluck[];
  /** How the bar is played where a phrase ends, so no figure goes round
   *  unchanged for long. */
  turned: Pluck[];
}

export const PATTERN_NAMES = [
  "pinch",
  "roll",
  "wave",
  "slow",
  "lilt",
  "boomChick",
] as const;
export type PatternName = (typeof PATTERN_NAMES)[number];

export const PATTERNS: Record<PatternName, Pattern> = {
  // The thumb walks the beat; the fingers fall between.
  pinch: {
    plain: [
      [0, "T", 0.78],
      [0, 3, 0.52],
      [1, "t", 0.6],
      [1.5, 2, 0.48],
      [2, "T", 0.7],
      [2.5, 3, 0.5],
      [3, "t", 0.6],
      [3.5, 2, 0.46],
    ],
    turned: [
      [0, "T", 0.78],
      [0, 3, 0.52],
      [1, "t", 0.6],
      [1.5, 2, 0.48],
      [2, "R", 0.6],
    ],
  },
  // Up through the chord, twice.
  roll: {
    plain: [
      [0, "T", 0.78],
      [0.5, 1, 0.46],
      [1, 2, 0.52],
      [1.5, 3, 0.48],
      [2, "t", 0.66],
      [2.5, 1, 0.44],
      [3, 2, 0.5],
      [3.5, 3, 0.46],
    ],
    turned: [
      [0, "T", 0.78],
      [0.5, 1, 0.46],
      [1, 2, 0.52],
      [1.5, 3, 0.48],
      [2, "t", 0.66],
      [2.5, 3, 0.46],
      [3, 2, 0.48],
      [3.5, 1, 0.42],
    ],
  },
  // Up and back down, with a breath at the end.
  wave: {
    plain: [
      [0, "T", 0.78],
      [0.5, 1, 0.46],
      [1, 2, 0.5],
      [1.5, 3, 0.52],
      [2, 2, 0.48],
      [2.5, 1, 0.44],
      [3, "t", 0.62],
    ],
    turned: [
      [0, "T", 0.78],
      [1, 2, 0.5],
      [1.5, 3, 0.52],
      [2, "R", 0.58],
    ],
  },
  // A few notes and a lot of room.
  slow: {
    plain: [
      [0, "T", 0.72],
      [1, 1, 0.44],
      [1.5, 2, 0.48],
      [2, 3, 0.5],
      [3, 2, 0.42],
    ],
    turned: [
      [0, "T", 0.72],
      [1, 1, 0.44],
      [2, "R", 0.55],
    ],
  },
  // Bass note, brushed chord: an easy sway.
  lilt: {
    plain: [
      [0, "T", 0.78],
      [1, "S", 0.5],
      [1.5, 3, 0.4],
      [2, "t", 0.66],
      [3, "S", 0.5],
      [3.5, 2, 0.4],
    ],
    turned: [
      [0, "T", 0.78],
      [1, "S", 0.5],
      [2, "t", 0.66],
      [2.5, 1, 0.44],
      [3, 2, 0.48],
      [3.5, 3, 0.46],
    ],
  },
  // The barn dance: boom on the beat, chick after it.
  boomChick: {
    plain: [
      [0, "T", 0.86],
      [1, "S", 0.62],
      [2, "t", 0.76],
      [3, "S", 0.62],
      [3.5, "U", 0.4],
    ],
    turned: [
      [0, "T", 0.86],
      [1, "S", 0.62],
      [1.5, "U", 0.4],
      [2, "t", 0.76],
      [3, "S", 0.64],
      [3.5, "U", 0.42],
    ],
  },
};

/**
 * One percussion player's bar: a row of eight eighths or sixteen
 * sixteenths. `X` is an accent, `x` a plain hit, `o` a soft one and `.`
 * nothing.
 */
export type KitRow = [
  instrument: PercussionInstrument,
  row: string,
  velocity: number,
];
export type Kit = KitRow[];

export interface Theme {
  bpm: number;
  /** How late the offbeat eighths fall, 0 for straight. */
  swing: number;
  /** The swing of the Mayhem, where it is not the song's own. A banjo
   *  rolling in sixteenths wants nearly straight time: swung far, its roll
   *  comes out long-long-short-short instead of even. */
  mayhemSwing?: number;
  /** The theme's trim in the mix. */
  level: number;
  /** A mode is picked from these, so one listed twice is twice as likely. */
  modes: Mode[];
  leads: PitchedInstrument[];
  answers: PitchedInstrument[];
  /** Who may hold the long quiet notes under the band. */
  beds: PitchedInstrument[];
  /** The turns in which those long notes are heard. */
  bedIn: TurnName[];
  /** Slow tunes of few notes. */
  sparse: boolean;
  /** One long bass note to the bar, where the others play two. */
  longBass: boolean;
  /** Whether the banjo rolls in sixteenths in the Mayhem or keeps to
   *  eighths, for a gentler dance. */
  quickRolls: boolean;
  patterns: { base: PatternName[]; alternating: PatternName[] };
  kits: Record<TurnName, Kit>;
  /** The orders a song's sections may come in. */
  forms: SectionPlan[][];
}

const LONG_FORMS: SectionPlan[][] = [
  [
    ["base", "tune"],
    ["base", "tune"],
    ["alternating", "tune"],
    ["alternating", "middle"],
    ["mayhem", "tune"],
    ["base", "middle"],
    ["alternating", "tune"],
    ["mayhem", "tune"],
    ["base", "tune"],
  ],
  [
    ["base", "tune"],
    ["alternating", "tune"],
    ["alternating", "middle"],
    ["mayhem", "tune"],
    ["base", "tune"],
    ["alternating", "middle"],
    ["alternating", "tune"],
    ["mayhem", "tune"],
    ["base", "tune"],
  ],
];

/** The most a dance with a sixteenth-note roll is swung. */
const STRAIGHTISH = 0.06;

const SPRING: Theme = {
  bpm: 96,
  swing: 0.06,
  level: 1,
  modes: ["major"],
  leads: ["guitar", "mandolin"],
  answers: ["mandolin", "harmonica", "piano", "fiddle"],
  beds: ["accordion", "fiddle"],
  bedIn: ["alternating"],
  sparse: false,
  longBass: false,
  quickRolls: true,
  patterns: { base: ["roll", "pinch"], alternating: ["wave", "pinch"] },
  kits: {
    base: [
      ["shaker", ".x.x.x.x", 0.5],
      ["kick", "x.......", 0.55],
    ],
    alternating: [
      ["shaker", "oxoxoxox", 0.55],
      ["kick", "x...o...", 0.55],
      ["rim", "..x...x.", 0.5],
    ],
    mayhem: [
      ["tambourine", ".x.x.x.x", 0.6],
      ["kick", "X...x...", 0.75],
      ["clap", "..x...x.", 0.7],
      ["stomp", "x...x...", 0.6],
    ],
  },
  forms: LONG_FORMS,
};

const SUMMER: Theme = {
  bpm: 100,
  swing: 0.2,
  mayhemSwing: STRAIGHTISH,
  level: 1,
  modes: ["major"],
  leads: ["harmonica", "fiddle"],
  answers: ["guitar", "mandolin", "piano", "fiddle", "harmonica"],
  beds: ["accordion"],
  bedIn: ["alternating"],
  sparse: false,
  longBass: false,
  quickRolls: true,
  patterns: { base: ["lilt", "pinch"], alternating: ["pinch", "roll"] },
  kits: {
    base: [
      ["shaker", ".x.x.x.x", 0.5],
      ["kick", "x...o...", 0.55],
      ["woodblock", "......x.", 0.45],
    ],
    alternating: [
      ["shaker", "oxoxoxox", 0.55],
      ["kick", "x...o...", 0.55],
      ["brush", "..x...x.", 0.55],
    ],
    mayhem: [
      ["tambourine", "x.xxx.xx", 0.55],
      ["kick", "X...x...", 0.75],
      ["clap", "..x...x.", 0.7],
      ["stomp", "x...x...", 0.6],
      ["spoons", "...x...x", 0.5],
    ],
  },
  forms: LONG_FORMS,
};

const AUTUMN: Theme = {
  bpm: 88,
  swing: 0.1,
  mayhemSwing: STRAIGHTISH,
  level: 1,
  modes: ["major", "dorian", "dorian"],
  leads: ["fiddle", "guitar"],
  answers: ["mandolin", "piano", "harmonica", "fiddle"],
  beds: ["accordion"],
  bedIn: ["base", "alternating", "mayhem"],
  sparse: false,
  longBass: false,
  quickRolls: true,
  patterns: { base: ["pinch", "wave"], alternating: ["roll", "wave"] },
  kits: {
    base: [
      ["brush", "..x...x.", 0.5],
      ["kick", "x.......", 0.5],
    ],
    alternating: [
      ["brush", "..x...x.", 0.55],
      ["kick", "x...o...", 0.5],
      ["shaker", ".x.x.x.x", 0.45],
    ],
    mayhem: [
      ["tambourine", "..x...x.", 0.6],
      ["kick", "X...x...", 0.72],
      ["clap", "..x...x.", 0.65],
      ["stomp", "x...x...", 0.6],
      ["washboard", ".x...x..", 0.5],
    ],
  },
  forms: [
    [
      ["base", "tune"],
      ["base", "tune"],
      ["alternating", "middle"],
      ["alternating", "tune"],
      ["mayhem", "tune"],
      ["base", "middle"],
      ["mayhem", "tune"],
      ["base", "tune"],
    ],
    [
      ["base", "tune"],
      ["alternating", "tune"],
      ["alternating", "middle"],
      ["mayhem", "tune"],
      ["base", "tune"],
      ["alternating", "middle"],
      ["mayhem", "tune"],
      ["base", "tune"],
    ],
  ],
};

const WINTER: Theme = {
  bpm: 76,
  swing: 0.08,
  mayhemSwing: 0.3,
  level: 1,
  modes: ["major", "major", "dorian"],
  leads: ["piano", "guitar"],
  answers: ["guitar", "piano", "harmonica", "fiddle", "mandolin"],
  beds: ["accordion", "fiddle"],
  bedIn: ["alternating"],
  sparse: true,
  longBass: true,
  quickRolls: false,
  patterns: { base: ["slow"], alternating: ["wave"] },
  kits: {
    base: [],
    alternating: [["brush", "......x.", 0.4]],
    mayhem: [
      ["shaker", ".x.x.x.x", 0.45],
      ["rim", "..x...x.", 0.5],
      ["kick", "x.......", 0.5],
      ["tambourine", "......x.", 0.4],
    ],
  },
  forms: [
    [
      ["base", "tune"],
      ["base", "tune"],
      ["alternating", "middle"],
      ["alternating", "tune"],
      ["mayhem", "tune"],
      ["base", "tune"],
    ],
    [
      ["base", "tune"],
      ["alternating", "tune"],
      ["alternating", "middle"],
      ["mayhem", "tune"],
      ["base", "middle"],
      ["base", "tune"],
    ],
  ],
};

const VILLAGE: Theme = {
  bpm: 104,
  swing: 0.14,
  mayhemSwing: STRAIGHTISH,
  level: 1,
  modes: ["major"],
  leads: ["mandolin", "fiddle", "accordion"],
  answers: ["fiddle", "mandolin", "accordion", "harmonica"],
  beds: ["accordion", "fiddle"],
  bedIn: ["alternating", "mayhem"],
  sparse: false,
  longBass: false,
  quickRolls: true,
  patterns: { base: ["pinch", "lilt"], alternating: ["roll", "lilt"] },
  kits: {
    base: [
      ["shaker", "x.x.x.x.", 0.5],
      ["kick", "x...x...", 0.55],
      ["woodblock", "..x...x.", 0.45],
    ],
    alternating: [
      ["shaker", "xoxoxoxo", 0.55],
      ["kick", "x...x...", 0.55],
      ["rim", "..x...x.", 0.5],
      ["brush", "......x.", 0.45],
    ],
    mayhem: [
      ["tambourine", ".x.x.x.x", 0.6],
      ["kick", "X...x...", 0.75],
      ["clap", "..x...x.", 0.7],
      ["stomp", "x...x...", 0.6],
      ["spoons", ".x.x.xxx", 0.5],
    ],
  },
  forms: LONG_FORMS,
};

export const THEMES: Record<ThemeName, Theme> = {
  spring: SPRING,
  summer: SUMMER,
  autumn: AUTUMN,
  winter: WINTER,
  village: VILLAGE,
};
