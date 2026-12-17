/**
 * What each theme is made of: its chords, the rhythms its tunes are written
 * in, the little band that plays it and how much mischief its turns get up
 * to. The composer (`composer.ts`) turns one of these and a seed into a song.
 *
 * Every list is a choice a song makes for itself. What is not a list is what
 * the theme's songs have in common, and why they belong together.
 */
import type { ThemeName } from "./tracks";

export type Instrument =
  | "toyPiano"
  | "ocarina"
  | "clayUke"
  | "kalimba"
  | "marimba"
  | "bells"
  | "rubberBass"
  | "harmonium"
  | "claypot"
  | "potTap"
  | "thumbPat"
  | "woodTick"
  | "paperShaker";

/** A bar's chord as a scale degree (0 the tonic), or two, the second from
 *  the third beat. */
export type BarChord = number | [number, number];

/** A song's chords: eight bars for its tune and eight for its middle. The
 *  tune's fourth bar is left open and its eighth comes home; the middle ends
 *  on a chord that leads back into the tune. */
export interface Harmony {
  scale: number[];
  verse: BarChord[];
  bridge: BarChord[];
}

/**
 * Two bars of a tune's rhythm in eighths: `x` starts a note, `-` holds it
 * and `.` rests. A `|` between the bars is only for reading.
 */
export type Rhythm = string;

/** How a phrase moves between the notes it leans on. */
export type MelodyShape = "arch" | "rise" | "fall" | "valley" | "hover";

/** One bass note: where it lands and how long it is in beats, its chord tone
 *  (in scale steps above the root), and its weight. */
export type BassNote = [
  beat: number,
  beats: number,
  chordStep: number,
  velocity: number,
];

/** One stroke of the accompaniment. `strings` count up from the chord's
 *  lowest note and are struck in the order given. */
export type Stroke = [
  beat: number,
  beats: number,
  strings: number[],
  velocity: number,
];

/** A bar of percussion, in sixteenths: the low clay pot, a tap on its
 *  shoulder, a thumb pat, a wooden tick and a paper shaker. `fill` is
 *  tapped at the end of a phrase. */
export interface Groove {
  pot: number[];
  tap: number[];
  pat: number[];
  tick: number[];
  shaker: number[];
  fill: number[];
}

/** Who plays a song: the tune, the part that answers it, and the chords.
 *  The middle of a song is led by `second`, with `lead` answering. */
export interface Band {
  lead: Instrument;
  second: Instrument;
  chords: Instrument;
  /** The lowest note the chords reach for. */
  chordFloor: number;
}

/** How the answering part keeps the tune company: a third or a sixth under
 *  its held notes, or the end of each phrase echoed in the gap after it. */
export type SecondPart = "under" | "echo";

/**
 * How far a theme's playful turns go. The tune slips into a held note from
 * the step below, the bass climbs into a chord about to change, the tune
 * tumbles at a section's end, creeps on tiptoe, or scurries.
 */
export interface Mischief {
  slip: number;
  walkUp: number;
  /** How long each note of a tumble is, in beats. */
  fallStep: number;
  /** The quickest note of a scramble, in beats, and the shortest note of
   *  the tune that is broken into a run. */
  scurryStep: number;
  scurryFrom: number;
  /** How hard the tiptoe's plucks and the tumble's hits are played. */
  touch: number;
}

export interface Theme {
  bpm: number;
  /** How late an offbeat eighth lands, as a fraction of an eighth. */
  swing: number;
  rootMidi: number;
  /** The tune's range, in scale steps above the root. */
  leadRange: [low: number, high: number];
  /** How many scale steps higher the middle's tune starts than the tune. */
  bridgeLift: number;
  /** The middle's fullness against the tune's: under 1 it thins out. */
  bridgeEnergy: number;
  /** Whether a soft chord swells under every other bar. */
  warmth: boolean;
  /** How often the bass steps into a chord about to change. */
  bassWalk: number;
  /** Brings every theme out at the same loudness. */
  level: number;
  mischief: Mischief;
  harmonies: Harmony[];
  motifs: Rhythm[];
  cadences: Rhythm[];
  bridges: Rhythm[];
  bridgeCadences: Rhythm[];
  shapes: MelodyShape[];
  bands: Band[];
  secondParts: SecondPart[];
  figures: Stroke[][];
  bassFigures: BassNote[][];
  grooves: Groove[];
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];

const ALL = [0, 1, 2, 3];
const HIGH = [1, 2, 3];
const HIGH_UP = [3, 2, 1];

const groove = (hits: Partial<Groove>): Groove => ({
  pot: [],
  tap: [],
  pat: [],
  tick: [],
  shaker: [],
  fill: [],
  ...hits,
});

/** Fresh and curious: an ocarina or toy piano over a picked clay ukulele. */
const SPRING: Theme = {
  bpm: 100,
  swing: 0.1,
  rootMidi: 55,
  leadRange: [5, 13],
  bridgeLift: 2,
  bridgeEnergy: 0.9,
  warmth: false,
  bassWalk: 0.3,
  level: 1,
  mischief: {
    slip: 0.15,
    walkUp: 0.3,
    fallStep: 0.25,
    scurryStep: 0.5,
    scurryFrom: 1,
    touch: 0.75,
  },
  harmonies: [
    {
      scale: MAJOR,
      verse: [0, 0, 3, 4, 0, 0, [3, 4], 0],
      bridge: [3, 3, 0, 0, 3, 3, 1, 4],
    },
    {
      scale: MAJOR,
      verse: [0, 5, 3, 4, 0, 5, [1, 4], 0],
      bridge: [5, 5, 3, 3, 5, 5, 1, 4],
    },
    {
      scale: MAJOR,
      verse: [0, 3, 0, 4, 0, 3, 4, 0],
      bridge: [3, 4, 2, 5, 1, 4, [3, 1], 4],
    },
    {
      scale: MIXOLYDIAN,
      verse: [0, 6, 0, 3, 0, 6, [3, 6], 0],
      bridge: [3, 3, 6, 6, 3, 3, 1, 6],
    },
  ],
  motifs: [
    "x-x-x-x-|x-----..",
    "x.xxx-x-|x---x-..",
    "xxx-x-x-|x-----x-",
    "x-xxx-x-|x-x-x---",
    "x--xx-x-|x-----..",
  ],
  cadences: ["x-x-x-x-|x-----..", "xxx-x-x-|x-------", "x--xx-x-|x-----.."],
  bridges: ["x---x-x-|x-x-x-..", "x-----x-|x---x-..", "x-x-x---|x-x-x---"],
  bridgeCadences: ["x-x-x-x-|x-------", "x---x---|x-------"],
  shapes: ["arch", "rise", "valley", "hover", "fall"],
  bands: [
    { lead: "ocarina", second: "toyPiano", chords: "clayUke", chordFloor: 55 },
    { lead: "toyPiano", second: "ocarina", chords: "clayUke", chordFloor: 55 },
    { lead: "ocarina", second: "kalimba", chords: "marimba", chordFloor: 50 },
    { lead: "kalimba", second: "ocarina", chords: "clayUke", chordFloor: 55 },
  ],
  secondParts: ["under", "echo"],
  figures: [
    // A roll up and back, a string an eighth.
    [
      [0, 1.5, [0], 0.85],
      [0.5, 1, [1], 0.6],
      [1, 1, [2], 0.7],
      [1.5, 0.5, [3], 0.6],
      [2, 1.5, [0], 0.8],
      [2.5, 1, [1], 0.6],
      [3, 1, [2], 0.7],
      [3.5, 0.5, [3], 0.6],
    ],
    // Two strings pinched, the others picked between.
    [
      [0, 1.5, [0, 3], 0.85],
      [1, 1, [1], 0.6],
      [1.5, 1, [2], 0.65],
      [2, 1.5, [0, 3], 0.8],
      [3, 1, [1], 0.6],
      [3.5, 0.5, [2], 0.6],
    ],
    // A thumb on the beat and a soft brush after it.
    [
      [0, 1, [0], 0.9],
      [1, 0.8, HIGH, 0.6],
      [2, 1, [0], 0.85],
      [3, 0.8, HIGH, 0.6],
      [3.5, 0.4, HIGH_UP, 0.4],
    ],
    // Three, three and two.
    [
      [0, 1.5, [0], 0.9],
      [0.5, 1, [2], 0.6],
      [1, 1, [3], 0.7],
      [1.5, 1, [1], 0.8],
      [2, 1, [2], 0.6],
      [2.5, 1, [3], 0.7],
      [3, 1, [1], 0.8],
      [3.5, 0.5, [2], 0.6],
    ],
    // Spread open and left to ring, two notes after it.
    [
      [0, 3, ALL, 0.7],
      [2.5, 1, [2], 0.6],
      [3, 1, [3], 0.6],
    ],
  ],
  bassFigures: [
    [
      [0, 1.8, 0, 0.95],
      [2, 1.6, 4, 0.8],
    ],
    [
      [0, 1.4, 0, 0.95],
      [1.5, 0.45, 0, 0.6],
      [2, 1.6, 4, 0.8],
    ],
    [
      [0, 0.9, 0, 0.95],
      [1, 0.9, 2, 0.7],
      [2, 0.9, 4, 0.8],
      [3, 0.9, 2, 0.7],
    ],
    [
      [0, 2.6, 0, 0.95],
      [3, 0.9, 4, 0.7],
    ],
  ],
  grooves: [
    groove({ pot: [0], pat: [8], shaker: [2, 6, 10, 14], fill: [14] }),
    groove({ pot: [0, 10], tap: [4, 12], fill: [12, 14] }),
    groove({ pot: [0, 8], tick: [4, 12], shaker: [0, 2, 4, 6, 8, 10, 12, 14] }),
    groove({ pot: [0], tap: [6, 12], shaker: [2, 6, 10, 14], fill: [14] }),
  ],
};

/** Sunny and skipping: marimba and toy piano over a chopping ukulele. */
const SUMMER: Theme = {
  bpm: 116,
  swing: 0.3,
  rootMidi: 53,
  leadRange: [6, 14],
  bridgeLift: 2,
  bridgeEnergy: 1,
  warmth: false,
  bassWalk: 0.25,
  level: 1,
  mischief: {
    slip: 0.3,
    walkUp: 0.5,
    fallStep: 0.25,
    scurryStep: 0.5,
    scurryFrom: 1,
    touch: 0.85,
  },
  harmonies: [
    {
      scale: MAJOR,
      verse: [0, 3, 0, 4, 0, 3, [4, 4], 0],
      bridge: [3, 3, 0, 0, 3, 3, 1, 4],
    },
    {
      scale: MAJOR,
      verse: [0, 5, 1, 4, 0, 5, [1, 4], 0],
      bridge: [3, 4, 2, 5, 3, 4, 1, 4],
    },
    {
      scale: MIXOLYDIAN,
      verse: [0, 6, 3, 0, 0, 6, [3, 6], 0],
      bridge: [3, 3, 0, 0, 3, 3, 6, 6],
    },
    {
      scale: MAJOR,
      verse: [0, [0, 4], 5, 4, 0, [0, 4], [3, 4], 0],
      bridge: [5, 5, 3, 3, 5, 5, [1, 3], 4],
    },
  ],
  motifs: [
    "x-xxx-x-|x-x-x-..",
    "xx-xx-x-|x-----..",
    "x-x-x-xx|x-----..",
    "xxx-xxx-|x-x-x...",
    "x-xx-xx-|x-x---..",
  ],
  cadences: ["x-xxx-x-|x-----..", "xxx-x-x-|x-----..", "x-x-x-x-|x-------"],
  bridges: ["x---x---|x-x-x-..", "x-x-x---|x-x-x---", "x---x-x-|x-----.."],
  bridgeCadences: ["x-x-x-x-|x-------", "x---x-x-|x-------"],
  shapes: ["arch", "rise", "valley", "fall", "hover"],
  bands: [
    { lead: "marimba", second: "toyPiano", chords: "clayUke", chordFloor: 57 },
    { lead: "toyPiano", second: "marimba", chords: "clayUke", chordFloor: 57 },
    { lead: "ocarina", second: "marimba", chords: "clayUke", chordFloor: 57 },
    { lead: "marimba", second: "ocarina", chords: "kalimba", chordFloor: 57 },
  ],
  secondParts: ["echo", "under"],
  figures: [
    // Short on every offbeat.
    [
      [0.5, 0.3, ALL, 0.7],
      [1.5, 0.3, ALL, 0.75],
      [2.5, 0.3, ALL, 0.7],
      [3.5, 0.3, ALL, 0.75],
    ],
    // Two and four, an upstroke behind.
    [
      [1, 0.4, ALL, 0.8],
      [1.5, 0.3, HIGH_UP, 0.55],
      [3, 0.4, ALL, 0.8],
      [3.5, 0.3, HIGH_UP, 0.55],
    ],
    // Down, down-up, up-down-up.
    [
      [0, 0.8, ALL, 0.7],
      [1, 0.4, ALL, 0.75],
      [1.5, 0.4, HIGH_UP, 0.55],
      [2.5, 0.4, HIGH_UP, 0.6],
      [3, 0.4, ALL, 0.7],
      [3.5, 0.4, HIGH_UP, 0.55],
    ],
    // Three pushes to the bar.
    [
      [0, 0.7, ALL, 0.75],
      [1.5, 0.7, ALL, 0.75],
      [3, 0.7, HIGH_UP, 0.65],
    ],
    // Picked across, a chop on four.
    [
      [0, 0.9, [0], 0.8],
      [0.5, 0.9, [2], 0.65],
      [1, 0.9, [3], 0.7],
      [1.5, 0.9, [1], 0.75],
      [2, 0.9, [2], 0.65],
      [2.5, 0.5, [3], 0.7],
      [3, 0.3, ALL, 0.7],
    ],
  ],
  bassFigures: [
    [
      [0, 1.3, 0, 0.95],
      [1.5, 1.3, 4, 0.75],
      [3, 0.9, 0, 0.8],
    ],
    [
      [0, 0.9, 0, 0.95],
      [2, 0.45, 4, 0.8],
      [2.5, 1.3, 2, 0.7],
    ],
    [
      [0, 1.4, 0, 0.95],
      [2, 1.4, 4, 0.8],
      [3.5, 0.45, 4, 0.6],
    ],
    [
      [0, 1.3, 0, 0.95],
      [1.5, 0.45, 0, 0.6],
      [2.5, 0.9, 2, 0.7],
      [3.5, 0.45, 4, 0.7],
    ],
  ],
  grooves: [
    groove({ pot: [0, 8], shaker: [0, 2, 4, 6, 8, 10, 12, 14] }),
    groove({ pot: [0, 6, 12], tap: [4], shaker: [2, 6, 10, 14] }),
    groove({ pot: [0], tap: [4, 12], shaker: [2, 6, 10, 14], fill: [10, 14] }),
    groove({ pot: [0, 8], tick: [6, 12], shaker: [0, 4, 8, 12], fill: [14] }),
  ],
};

/** Mellow and amber: mostly dorian, slow, with a soft reed chord swelling. */
const AUTUMN: Theme = {
  bpm: 88,
  swing: 0.18,
  rootMidi: 50,
  leadRange: [6, 15],
  bridgeLift: 2,
  bridgeEnergy: 0.85,
  warmth: true,
  bassWalk: 0.25,
  level: 1.1,
  mischief: {
    slip: 0.12,
    walkUp: 0.25,
    fallStep: 0.5,
    scurryStep: 0.5,
    scurryFrom: 1,
    touch: 0.7,
  },
  harmonies: [
    {
      scale: DORIAN,
      verse: [0, 3, 0, 6, 0, 3, 6, 0],
      bridge: [2, 6, 3, 0, 2, 6, 3, 3],
    },
    {
      scale: AEOLIAN,
      verse: [0, 5, 2, 6, 0, 5, [3, 6], 0],
      bridge: [5, 5, 2, 2, 3, 3, 6, 6],
    },
    {
      scale: MAJOR,
      verse: [0, 5, 3, 4, 0, 5, [1, 4], 0],
      bridge: [3, 3, 0, 5, 1, 1, [3, 4], 4],
    },
    {
      scale: DORIAN,
      verse: [0, 0, 3, 3, 0, 0, [6, 3], 0],
      bridge: [6, 6, 3, 3, 6, 6, [2, 3], 3],
    },
  ],
  motifs: [
    "x---x-x-|x-----..",
    "x-x-x---|x-----..",
    "x--xx-x-|x-x---..",
    "x-----x-|x-x-x-..",
    "x-x-x-x-|x-------",
  ],
  cadences: ["x---x-x-|x-------", "x-x-x-x-|x-----..", "x--xx-x-|x-------"],
  bridges: ["x-------|x-x-x-..", "x-----x-|x-------", "x---x---|x-----.."],
  bridgeCadences: ["x---x---|x-------", "x-x-x-x-|x-------"],
  shapes: ["arch", "fall", "valley", "hover", "rise"],
  bands: [
    { lead: "ocarina", second: "kalimba", chords: "clayUke", chordFloor: 52 },
    { lead: "kalimba", second: "ocarina", chords: "marimba", chordFloor: 50 },
    { lead: "toyPiano", second: "ocarina", chords: "clayUke", chordFloor: 52 },
    { lead: "ocarina", second: "marimba", chords: "kalimba", chordFloor: 55 },
  ],
  secondParts: ["under", "echo"],
  figures: [
    // A slow roll up, a string a beat.
    [
      [0, 2, [0], 0.85],
      [1, 1.5, [1], 0.6],
      [2, 1.5, [2], 0.7],
      [3, 1, [3], 0.6],
    ],
    // Rolled up the strings and left to ring.
    [
      [0, 3.5, [0, 1, 2, 3], 0.7],
      [3, 1, [2], 0.55],
    ],
    // Up and back down in eighths.
    [
      [0, 1, [0], 0.85],
      [0.5, 1, [1], 0.55],
      [1, 1, [2], 0.6],
      [1.5, 1, [3], 0.6],
      [2, 1, [2], 0.7],
      [2.5, 1, [1], 0.55],
      [3, 1, [2], 0.6],
    ],
    // A thumb and two pinches.
    [
      [0, 1.5, [0], 0.9],
      [1, 0.9, [2, 3], 0.6],
      [2, 1.5, [1], 0.8],
      [3, 0.9, [2, 3], 0.6],
    ],
    // Long, then a soft touch on the and of three.
    [
      [0, 2.5, [0, 2], 0.8],
      [2.5, 1.5, [1, 3], 0.6],
    ],
  ],
  bassFigures: [
    [
      [0, 1.8, 0, 0.95],
      [2, 1.6, 4, 0.8],
    ],
    [[0, 3.4, 0, 0.95]],
    [
      [0, 2.6, 0, 0.95],
      [3, 0.9, 4, 0.7],
    ],
    [
      [0, 1.4, 0, 0.95],
      [1.5, 0.9, 4, 0.65],
      [3, 0.9, 2, 0.7],
    ],
  ],
  grooves: [
    groove({ pat: [0, 8], shaker: [4, 12] }),
    groove({ pot: [0], tap: [12], shaker: [2, 6, 10, 14] }),
    groove({ pot: [0, 10], tick: [4, 12], fill: [14] }),
    groove({ pat: [0], tap: [8], shaker: [4, 12], fill: [12, 14] }),
  ],
};

/** Hushed and snug: toy piano and bells in the snow, hardly a beat. */
const WINTER: Theme = {
  bpm: 76,
  swing: 0.12,
  rootMidi: 51,
  leadRange: [7, 15],
  bridgeLift: 0,
  bridgeEnergy: 0.8,
  warmth: true,
  bassWalk: 0.15,
  level: 1.15,
  mischief: {
    slip: 0.06,
    walkUp: 0.15,
    fallStep: 0.5,
    scurryStep: 0.5,
    scurryFrom: 2,
    touch: 0.55,
  },
  harmonies: [
    {
      scale: MAJOR,
      verse: [0, 3, 0, 4, 0, 3, [1, 4], 0],
      bridge: [5, 5, 3, 3, 1, 1, 4, 4],
    },
    {
      scale: MAJOR,
      verse: [0, [0, 3], 5, 4, 0, [0, 3], [3, 4], 0],
      bridge: [3, 3, 2, 5, 1, 1, 3, 4],
    },
    {
      scale: MAJOR,
      verse: [0, 2, 3, 4, 0, 2, [3, 4], 0],
      bridge: [5, 3, 5, 3, 1, 4, 1, 4],
    },
    {
      scale: AEOLIAN,
      verse: [0, 5, 3, 4, 0, 5, [3, 6], 0],
      bridge: [2, 2, 5, 5, 3, 3, 6, 6],
    },
  ],
  motifs: [
    "x---x---|x-----..",
    "x-x-x---|x-----..",
    "x-----x-|x-----..",
    "x---x-x-|x-------",
    "x-x-x-x-|x-----..",
  ],
  cadences: ["x---x---|x-------", "x-x-x---|x-------"],
  bridges: ["x-------|x-------", "x-----x-|x-------", "x-------|x---x-.."],
  bridgeCadences: ["x---x---|x-------", "x-------|x-------"],
  shapes: ["arch", "hover", "fall", "valley"],
  bands: [
    { lead: "toyPiano", second: "bells", chords: "kalimba", chordFloor: 55 },
    { lead: "ocarina", second: "toyPiano", chords: "kalimba", chordFloor: 55 },
    { lead: "kalimba", second: "bells", chords: "marimba", chordFloor: 50 },
    { lead: "toyPiano", second: "ocarina", chords: "clayUke", chordFloor: 55 },
  ],
  secondParts: ["echo", "under"],
  figures: [
    // One note a beat, up the chord.
    [
      [0, 2, [0], 0.75],
      [1, 1.5, [1], 0.5],
      [2, 1.5, [2], 0.6],
      [3, 1, [3], 0.5],
    ],
    // The chord spread open and left to ring.
    [[0, 4, [0, 1, 2, 3], 0.6]],
    // Two notes, a breath, two more.
    [
      [0, 1.5, [0], 0.7],
      [0.5, 1.5, [2], 0.5],
      [2, 1.5, [1], 0.65],
      [2.5, 1.5, [3], 0.5],
    ],
    // A falling ripple from the top.
    [
      [0, 1.5, [3], 0.6],
      [0.5, 1.5, [2], 0.5],
      [1, 1.5, [1], 0.5],
      [1.5, 2.5, [0], 0.6],
    ],
    // Low and high, rocking.
    [
      [0, 1, [0], 0.7],
      [1, 1, [3], 0.5],
      [2, 1, [1], 0.6],
      [3, 1, [3], 0.5],
    ],
  ],
  bassFigures: [
    [[0, 3.6, 0, 0.85]],
    [
      [0, 1.8, 0, 0.85],
      [2, 1.6, 4, 0.7],
    ],
    [
      [0, 2.8, 0, 0.85],
      [3, 0.9, 2, 0.6],
    ],
  ],
  grooves: [
    groove({ pat: [0, 8] }),
    groove({ pat: [0], shaker: [8] }),
    groove({ pat: [0, 8], tick: [12] }),
  ],
};

/** A friendly toy-band bustle: two to the bar, everyone joining in. */
const VILLAGE: Theme = {
  bpm: 120,
  swing: 0.06,
  rootMidi: 48,
  leadRange: [8, 16],
  bridgeLift: 2,
  bridgeEnergy: 1,
  warmth: false,
  bassWalk: 0.35,
  level: 1,
  mischief: {
    slip: 0.3,
    walkUp: 0.6,
    fallStep: 0.25,
    scurryStep: 0.25,
    scurryFrom: 1,
    touch: 0.85,
  },
  harmonies: [
    {
      scale: MAJOR,
      verse: [0, 0, 4, 4, 0, 0, [4, 4], 0],
      bridge: [3, 3, 0, 0, 1, 1, [4, 4], 4],
    },
    {
      scale: MAJOR,
      verse: [0, 5, 1, 4, 0, 5, [1, 4], 0],
      bridge: [3, 3, 0, 5, 1, 4, [0, 1], 4],
    },
    {
      scale: MAJOR,
      verse: [0, 3, 0, 4, 0, 3, [4, 4], 0],
      bridge: [5, 5, 1, 1, 4, 4, 0, 4],
    },
    {
      scale: MIXOLYDIAN,
      verse: [0, 0, 6, 3, 0, 0, [6, 3], 0],
      bridge: [3, 3, 6, 6, 3, 3, 1, 6],
    },
  ],
  motifs: [
    "x-xxx-x-|x-x-x-..",
    "xxx-xxx-|x---x-..",
    "x-x-xxx-|x-x-x---",
    "xxxxx-x-|x-----..",
    "x-xx-xx-|x-x-x-..",
  ],
  cadences: ["x-x-x-x-|x-----..", "xxx-x-x-|x-------", "x-xxx-x-|x-----.."],
  bridges: ["x-x-x-x-|x---x---", "x---x-x-|x-x-x-..", "x-x-x---|x-x-x---"],
  bridgeCadences: ["x-x-x-x-|x-------", "xxx-x-x-|x-------"],
  shapes: ["arch", "rise", "valley", "hover", "fall"],
  bands: [
    { lead: "ocarina", second: "toyPiano", chords: "clayUke", chordFloor: 55 },
    { lead: "toyPiano", second: "ocarina", chords: "marimba", chordFloor: 52 },
    { lead: "marimba", second: "toyPiano", chords: "clayUke", chordFloor: 55 },
    { lead: "ocarina", second: "bells", chords: "marimba", chordFloor: 52 },
  ],
  secondParts: ["echo", "under"],
  figures: [
    // The off-beats of a two-step.
    [
      [1, 0.45, ALL, 0.8],
      [3, 0.45, ALL, 0.8],
    ],
    // Two and four, a skip before four.
    [
      [1, 0.45, ALL, 0.8],
      [2.5, 0.3, HIGH, 0.55],
      [3, 0.45, ALL, 0.8],
    ],
    // Every off-beat eighth.
    [
      [0.5, 0.3, HIGH, 0.65],
      [1.5, 0.3, HIGH, 0.7],
      [2.5, 0.3, HIGH, 0.65],
      [3.5, 0.3, HIGH, 0.7],
    ],
    // Picked across the strings.
    [
      [0, 0.5, [0], 0.8],
      [0.5, 0.5, [2], 0.6],
      [1, 0.5, [3], 0.7],
      [1.5, 0.5, [1], 0.6],
      [2, 0.5, [0], 0.8],
      [2.5, 0.5, [2], 0.6],
      [3, 0.5, [3], 0.7],
      [3.5, 0.5, [2], 0.6],
    ],
    // Two, three and the and of four.
    [
      [1, 0.45, ALL, 0.75],
      [2, 0.45, HIGH, 0.6],
      [3.5, 0.3, ALL, 0.7],
    ],
  ],
  bassFigures: [
    [
      [0, 0.9, 0, 0.95],
      [2, 0.9, 4, 0.8],
    ],
    [
      [0, 0.9, 0, 0.95],
      [1.5, 0.45, 2, 0.6],
      [2, 0.9, 4, 0.8],
    ],
    [
      [0, 0.9, 0, 0.95],
      [1, 0.9, 2, 0.7],
      [2, 0.9, 4, 0.8],
      [3, 0.9, 2, 0.7],
    ],
    [
      [0, 0.9, 0, 0.95],
      [2, 0.9, 0, 0.75],
      [3, 0.9, 4, 0.7],
    ],
  ],
  grooves: [
    groove({ pot: [0, 8], tick: [4, 12], shaker: [2, 6, 10, 14] }),
    groove({ pot: [0, 6, 8], tap: [4, 12], fill: [14] }),
    groove({ pot: [0, 8], tap: [12], shaker: [0, 2, 4, 6, 8, 10, 12, 14] }),
    groove({ pot: [0], pat: [8], tick: [4, 12], fill: [12, 14] }),
  ],
};

export const THEMES: Record<ThemeName, Theme> = {
  spring: SPRING,
  summer: SUMMER,
  autumn: AUTUMN,
  winter: WINTER,
  village: VILLAGE,
};
