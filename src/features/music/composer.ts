/**
 * The soundtrack's composer. Pure and seeded: no audio, no clock.
 *
 * A SONG is everything one seed decides: a key and tempo within its theme,
 * a band, its figures, and two written tunes of eight bars each - the TUNE
 * itself and a MIDDLE that contrasts with it. Each tune is built the way a
 * song is sung: a two-bar motif, an answer that leaves it open, the motif
 * again, and a cadence home. A section plays one of them; the song goes
 * tune, tune, middle, tune and round.
 *
 * A song can be PERFORMED in turns. Played straight it is the base; the
 * alternating turn passes the tune around bar about; the tumble slips and
 * stumbles and ends each section with the band stopped while the tune falls
 * down the stairs; the tiptoe creeps through on short plucks; the scramble
 * hurries the tune in quicker notes. The mayhem is all of them on one song,
 * a section at a time: the base first, then the others in no fixed order.
 */
import {
  THEMES,
  type Band,
  type BarChord,
  type BassNote,
  type Groove,
  type Harmony,
  type Instrument,
  type MelodyShape,
  type Mischief,
  type Rhythm,
  type SecondPart,
  type Stroke,
  type Theme,
} from "./themes";
import type { ThemeName } from "./tracks";

export type Voice =
  | "lead"
  | "second"
  | "chords"
  | "warmth"
  | "bass"
  | "pot"
  | "pat"
  | "tick"
  | "shaker";

/** The ways a song can be played. */
export const TURN_NAMES = [
  "base",
  "alternating",
  "tumble",
  "tiptoe",
  "scramble",
] as const;
export type TurnName = (typeof TURN_NAMES)[number];

/** A turn played on its own, or the mayhem: all of them in one song. */
export type Performance = TurnName | "mayhem";

/** What the game plays. */
export const GAME_PERFORMANCE: Performance = "mayhem";

/** Who has the tune for a bar: its lead, the chords plucking it short in
 *  octaves, or nobody, and the band plays the bar alone. */
export type Carrier = "lead" | "plucks" | "band";

/** Which of the song's two tunes a section plays. */
export type Part = "tune" | "middle";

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
  carrier: Carrier;
  bpm: number;
  swing: number;
  level: number;
  rootMidi: number;
  scale: number[];
  chordName: string;
  /** 0-1: the section's energy scaled by the requested intensity. */
  energy: number;
  events: NoteEvent[];
}

export interface ComposerParams {
  theme: ThemeName;
  /** The seed of the song. A change of song, theme or performance starts
   *  the new one at the next bar line. */
  song: number;
  /** 0-1. Read every bar, so a change is heard at the next bar line. */
  intensity: number;
  performance?: Performance;
  /** Set for a song's last section, which comes to rest. */
  closing?: boolean;
  /** The section after this one is the closing one. */
  closesNext?: boolean;
}

/** A note of a written tune: where it starts in its eight bars and how
 *  long it is, in beats, and its scale index (0 the root, 7 the octave). */
export interface TuneNote {
  beat: number;
  beats: number;
  index: number;
  strong: boolean;
}

/** Who answers the lead, on the odd bars of an alternating turn. */
export type Cast = Carrier[];

/** Everything a seed decides. */
export interface Song {
  themeName: ThemeName;
  seed: number;
  rootMidi: number;
  bpm: number;
  harmony: Harmony;
  band: Band;
  figure: Stroke[];
  bassFigure: BassNote[];
  groove: Groove;
  secondPart: SecondPart;
  cast: Cast;
  rhythms: { motif: Rhythm; bridge: Rhythm };
  tunes: Record<Part, TuneNote[]>;
  /** The tunes hurried, for the scramble. */
  scrambled: Record<Part, TuneNote[]>;
  /** The answering part's notes for each tune. */
  seconds: Record<Part, TuneNote[]>;
}

type Fall = "tumble" | "stagger" | "scurry";

interface Gags {
  slip: number;
  walkUp: number;
  /** Whether the section ends with the band stopped and the tune falling. */
  stopTime: boolean;
}

interface Section {
  song: Song;
  index: number;
  part: Part;
  turn: TurnName;
  energy: [number, number];
  carriers: Carrier[];
  gags?: Gags;
  sneaking: boolean;
  /** Whether the back of the fourth bar is left to the bass. */
  bassBreak: boolean;
  fall: Fall;
  closing: boolean;
  /** The chord the section after this one opens on. */
  leadsTo: number;
}

export const BEATS_PER_BAR = 4;
export const BARS_PER_SECTION = 8;
const BEATS_PER_PHRASE = 2 * BEATS_PER_BAR;

/** How far a song may move its theme's key, in semitones, and its tempo. */
const KEY_SHIFTS = [-2, -1, 0, 1, 2, 3];
export const TEMPO_SPREAD = 0.04;

/** After its first section a song goes round these. */
const FORM: Part[] = ["tune", "middle", "tune", "tune", "middle", "tune"];

/** How full the band is in each half of a section, from the first. A song
 *  longer than this goes round it again without the first. */
const ARC: Array<[number, number]> = [
  [0.3, 0.5],
  [0.7, 0.8],
  [0.85, 0.9],
  [0.9, 1],
  [0.55, 0.65],
  [0.85, 0.95],
  [1, 0.9],
];
const CLOSING_ENERGY: [number, number] = [0.85, 0.65];

/** The energy at which each layer joins. */
const LAYER_THRESHOLDS: Array<[Voice, number]> = [
  ["chords", 0.1],
  ["bass", 0.3],
  ["lead", 0.4],
  ["warmth", 0.5],
  ["shaker", 0.55],
  ["pot", 0.6],
  ["pat", 0.6],
  ["tick", 0.7],
  ["second", 0.85],
];

/** The bass plays within the octave above this note: round, but never
 *  down where a small speaker cannot follow. */
export const BASS_FLOOR = 40;
const WARMTH_FLOOR = 53;
const WARMTH_BEATS = 3;
const CHORD_STRINGS = 4;

/** The touch across a 4-bar phrase: it leans into the third bar. */
const PHRASE_TOUCH = [0.94, 0.98, 1.04, 0.96];

/** Who answers the lead on the odd bars of an alternating turn. */
const CASTS: Cast[] = [
  ["plucks", "plucks", "plucks", "plucks"],
  ["band", "band", "band", "band"],
  ["plucks", "band", "plucks", "band"],
  ["band", "plucks", "band", "plucks"],
];

/** The turns of the mayhem. The tiptoe is only reached from a tumble: the
 *  fall at the end of the tumble is its lead-in. */
const ACTS: Array<{ turn: TurnName; follows?: TurnName }> = [
  { turn: "base" },
  { turn: "alternating" },
  { turn: "tumble" },
  { turn: "tiptoe", follows: "tumble" },
  { turn: "scramble" },
];

const TIPTOE = ACTS.findIndex(({ turn }) => turn === "tiptoe");

/** Turns a song may end on: they come to rest on the tonic. */
const CLOSING_TURNS: TurnName[] = ["base", "alternating"];

const FALLS: Fall[] = ["tumble", "stagger", "scurry"];
const STAGGER_STEPS = [0, -2, -1, -3, -2, -4, -3, -5];
const FALL_START_BEAT = 0.5;
const FALL_BEATS = 2;
const THUMP_BEATS = [3, 3.5];
const BREAK_BEAT = 2;

/** A tiptoed note, plucked in octaves. */
const PLUCK_BEATS = 0.45;
const PLUCK_OCTAVES = [-12, 0];

const SLIP_BEATS = 0.125;
const SLIP_MIN_BEATS = 0.9;

/** How a note of the tune is struck: firmer where it leans. */
const STRONG_TOUCH = 0.9;
const WEAK_TOUCH = 0.72;

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "Eb",
  "E",
  "F",
  "F#",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];

type Random = () => number;

const mod = (value: number, modulus: number) =>
  ((value % modulus) + modulus) % modulus;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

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

/** Where a beat actually lands once offbeat eighths are swung late. */
export function swungBeat(beat: number, swing: number): number {
  const isOffbeatEighth = Math.abs(mod(beat * 2, 2) - 1) < 1e-6;
  return isOffbeatEighth ? beat + swing / 2 : beat;
}

export function layersForEnergy(energy: number): Voice[] {
  return LAYER_THRESHOLDS.filter(([, threshold]) => energy >= threshold).map(
    ([voice]) => voice,
  );
}

export function barSeconds(bar: Pick<Bar, "bpm">): number {
  return (BEATS_PER_BAR * 60) / bar.bpm;
}

/** The chord under a beat of a bar. */
function chordOf(chord: BarChord, beat: number): number {
  return Array.isArray(chord) ? chord[beat < 2 ? 0 : 1] : chord;
}

/** The chord under a beat of a tune, counted from its first bar line. */
function chordAt(progression: BarChord[], beat: number): number {
  const bar = clamp(
    Math.floor(beat / BEATS_PER_BAR),
    0,
    progression.length - 1,
  );
  return chordOf(progression[bar], beat - bar * BEATS_PER_BAR);
}

/** The same seed is the same song, whatever came before it. */
export function composeSong(themeName: ThemeName, seed: number): Song {
  const theme = THEMES[themeName];
  const random = createRng(seed);

  const rootMidi = theme.rootMidi + pick(KEY_SHIFTS, random);
  const tempo = 1 - TEMPO_SPREAD + random() * 2 * TEMPO_SPREAD;
  const harmony = pick(theme.harmonies, random);
  const band = pick(theme.bands, random);
  const figure = pick(theme.figures, random);
  const bassFigure = pick(theme.bassFigures, random);
  const groove = pick(theme.grooves, random);
  const secondPart = pick(theme.secondParts, random);
  const cast = pick(CASTS, random);
  const motif = pick(theme.motifs, random);
  const bridge = pick(theme.bridges, random);

  const tune = composeTune(
    harmony.verse,
    theme,
    {
      motif,
      cadence: pick(theme.cadences, random),
      shape: pick(theme.shapes, random),
      lift: 0,
      endsOpen: false,
    },
    random,
  );
  const middle = composeTune(
    harmony.bridge,
    theme,
    {
      motif: bridge,
      cadence: pick(theme.bridgeCadences, random),
      shape: pick(theme.shapes, random),
      lift: theme.bridgeLift,
      from: tune[0].index,
      endsOpen: true,
    },
    random,
  );
  const scramble = (notes: TuneNote[]) => scrambleTune(notes, theme, random);
  const second = (notes: TuneNote[], progression: BarChord[]) =>
    secondLine(notes, progression, secondPart);

  return {
    themeName,
    seed,
    rootMidi,
    bpm: Math.round(theme.bpm * tempo),
    harmony,
    band,
    figure,
    bassFigure,
    groove,
    secondPart,
    cast,
    rhythms: { motif, bridge },
    tunes: { tune, middle },
    scrambled: {
      tune: scramble(tune),
      middle: scramble(middle),
    },
    seconds: {
      tune: second(tune, harmony.verse),
      middle: second(middle, harmony.bridge),
    },
  };
}

export class Composer {
  private readonly random: Random;
  private section: Section | undefined;
  private playing: {
    theme: ThemeName;
    song: number;
    performance: Performance;
  } = { theme: "spring", song: -1, performance: "base" };
  private barInSection = 0;
  private barIndex = 0;
  private sectionsInSong = 0;
  private actIndex = 0;
  private actsPlayed = new Set<number>();

  /** This seed only varies the performance: the touch on a note, where the
   *  bass trips, the order of the mayhem's turns. The songs come from
   *  `params`. */
  constructor(seed: number) {
    this.random = createRng(seed);
  }

  nextBar(params: ComposerParams): Bar {
    const section = this.sectionFor(params);
    const { song } = section;
    const theme = THEMES[song.themeName];
    const barInSection = this.barInSection;
    const progression = progressionOf(song, section.part);
    const degree = chordOf(progression[barInSection], 0);
    const half = barInSection < BARS_PER_SECTION / 2 ? 0 : 1;
    const energy = clamp(params.intensity * section.energy[half], 0, 1);
    const layers = layersForEnergy(energy);
    const resting = section.closing && barInSection === BARS_PER_SECTION - 1;
    const carrier: Carrier = section.sneaking
      ? "plucks"
      : section.carriers[barInSection];

    let events: NoteEvent[];

    if (resting) {
      events = this.restingBar(song, section.part).filter((event) =>
        layers.includes(event.voice),
      );
    } else {
      const written = [
        ...this.tuneBar(song, section),
        ...this.secondBar(song, section),
        ...this.chordBar(song, progression),
        ...this.bassBar(theme, section, progression),
        ...this.warmthBar(theme, song, degree),
        ...this.grooveBar(song.groove),
      ].filter((event) => layers.includes(event.voice));
      const shared = section.sneaking
        ? written
        : shareTune(carrier, written, song.band);

      events = section.gags
        ? this.stageBar(section, section.gags, theme, shared)
        : shared;
    }

    const bar: Bar = {
      index: this.barIndex,
      sectionIndex: section.index,
      barInSection,
      theme: song.themeName,
      song: song.seed,
      performance: this.playing.performance,
      turn: section.turn,
      part: section.part,
      carrier: resting ? "lead" : carrier,
      bpm: song.bpm,
      swing: theme.swing,
      level: theme.level,
      rootMidi: song.rootMidi,
      scale: song.harmony.scale,
      chordName: chordName(song, degree),
      energy,
      events,
    };

    this.barIndex += 1;
    this.barInSection += 1;
    return bar;
  }

  private sectionFor(params: ComposerParams): Section {
    const performance = params.performance ?? GAME_PERFORMANCE;
    const changed =
      this.playing.theme !== params.theme ||
      this.playing.song !== params.song ||
      this.playing.performance !== performance;

    if (this.section && !changed && this.barInSection < BARS_PER_SECTION) {
      return this.section;
    }

    if (changed || !this.section) {
      this.sectionsInSong = 0;
      this.playing = { theme: params.theme, song: params.song, performance };
    }

    this.section = this.composeSection(
      changed || !this.section
        ? composeSong(params.theme, params.song)
        : this.section.song,
      performance,
      params.closing ?? false,
      params.closesNext ?? false,
    );
    this.barInSection = 0;
    this.sectionsInSong += 1;
    return this.section;
  }

  private composeSection(
    song: Song,
    performance: Performance,
    closing: boolean,
    closesNext: boolean,
  ): Section {
    const theme = THEMES[song.themeName];
    const index = this.sectionsInSong;
    const part: Part =
      closing || index === 0 ? "tune" : FORM[(index - 1) % FORM.length];
    const nextPart: Part = closesNext ? "tune" : FORM[index % FORM.length];
    const arc = closing
      ? CLOSING_ENERGY
      : ARC[index < ARC.length ? index : 1 + ((index - 1) % (ARC.length - 1))];
    const scale = part === "middle" ? theme.bridgeEnergy : 1;
    const { turn, sneaking } = this.turnFor(performance, index, closing);
    const gags = gagsFor(turn, performance, theme.mischief);

    const section: Section = {
      song,
      index,
      part,
      turn,
      energy: [arc[0] * scale, arc[1] * scale],
      carriers: Array.from({ length: BARS_PER_SECTION }, (_, bar) =>
        turn === "alternating" && bar % 2 === 1
          ? song.cast[(bar >> 1) % song.cast.length]
          : "lead",
      ),
      gags,
      sneaking,
      bassBreak: false,
      fall: "tumble",
      closing,
      leadsTo: chordOf(progressionOf(song, nextPart)[0], 0),
    };

    // Drawn only where the section has gags, so the base and the
    // alternating turn write the sections they always wrote.
    if (gags) {
      section.bassBreak = this.chance(0.5);
      section.fall = pick(FALLS, this.random);
    }

    return section;
  }

  /** The turn a section is played in. On its own a turn plays every
   *  section, except the tiptoe, which creeps after each tumble. */
  private turnFor(
    performance: Performance,
    index: number,
    closing: boolean,
  ): { turn: TurnName; sneaking: boolean } {
    if (performance === "mayhem") {
      const turn = this.nextAct(index, closing);
      return { turn, sneaking: turn === "tiptoe" };
    }

    if (performance === "tiptoe") {
      const sneaking = index % 2 === 1 && !closing;
      return { turn: sneaking ? "tiptoe" : "tumble", sneaking };
    }

    return { turn: performance, sneaking: false };
  }

  /** The base opens, so the song is heard plain before anything is done to
   *  it; after that any turn but the one just played, the tiptoe only after
   *  a tumble, and the last section one that comes to rest. */
  private nextAct(index: number, closing: boolean): TurnName {
    if (index === 0) {
      this.actIndex = 0;
      this.actsPlayed = new Set([0]);
      return ACTS[0].turn;
    }

    const playing = ACTS[this.actIndex].turn;
    const open = ACTS.map((_, i) => i).filter(
      (i) =>
        i !== this.actIndex &&
        (ACTS[i].follows ?? playing) === playing &&
        (!closing || CLOSING_TURNS.includes(ACTS[i].turn)),
    );
    // Each turn is heard once before any comes round again, so even a
    // short song plays them all. The tiptoe is waited for after a tumble.
    const fresh = open.filter((i) => !this.actsPlayed.has(i));
    const waiting = !this.actsPlayed.has(TIPTOE);
    const next =
      fresh.length === 0
        ? open
        : waiting && open.includes(TIPTOE)
          ? [TIPTOE]
          : fresh;

    this.actIndex = pick(next, this.random);
    this.actsPlayed.add(this.actIndex);
    return ACTS[this.actIndex].turn;
  }

  private tuneBar(song: Song, section: Section): NoteEvent[] {
    const notes =
      section.turn === "scramble"
        ? song.scrambled[section.part]
        : song.tunes[section.part];
    const instrument = leadOf(song, section.part);
    const phraseBar = this.barInSection % 4;

    return notesInBar(notes, this.barInSection).map(
      ({ beat, beats, index, strong }) => ({
        voice: "lead",
        instrument,
        beat,
        beats,
        midi: scaleMidi(song, index),
        velocity:
          (strong ? STRONG_TOUCH : WEAK_TOUCH + this.random() * 0.1) *
          PHRASE_TOUCH[phraseBar],
        strum: 0,
      }),
    );
  }

  private secondBar(song: Song, section: Section): NoteEvent[] {
    const instrument = answerOf(song, section.part);

    return notesInBar(song.seconds[section.part], this.barInSection).map(
      ({ beat, beats, index }) => ({
        voice: "second",
        instrument,
        beat,
        beats,
        midi: scaleMidi(song, index),
        velocity: 0.62 + this.random() * 0.08,
        strum: 0,
      }),
    );
  }

  private chordBar(song: Song, progression: BarChord[]): NoteEvent[] {
    const chord = progression[this.barInSection];

    return song.figure.flatMap(([beat, beats, strings, velocity]) => {
      const voicing = voiceChord(song, chordOf(chord, beat));
      const touch = velocity * (0.94 + this.random() * 0.12);

      return strings.map((string, strum) => ({
        voice: "chords" as const,
        instrument: song.band.chords,
        beat,
        beats,
        midi: voicing[string],
        velocity: touch,
        strum,
      }));
    });
  }

  private bassBar(
    theme: Theme,
    section: Section,
    progression: BarChord[],
  ): NoteEvent[] {
    const { song } = section;
    const chord = progression[this.barInSection];
    const figure = song.bassFigure.map(([beat, beats, chordStep, velocity]) =>
      bassNote(
        beat,
        beats,
        bassMidi(song, chordOf(chord, beat) + chordStep),
        velocity,
      ),
    );
    const last = chordOf(chord, BEATS_PER_BAR - 1);
    const next =
      this.barInSection === BARS_PER_SECTION - 1
        ? section.leadsTo
        : chordOf(progression[this.barInSection + 1], 0);

    if (next === last || !this.chance(theme.bassWalk)) return figure;

    // The last beat steps into the next chord's root from beside it.
    const lastBeat = BEATS_PER_BAR - 1;
    const side = this.chance(0.5) ? 1 : -1;

    return [
      ...figure
        .filter((note) => note.beat < lastBeat)
        .map((note) => ({
          ...note,
          beats: Math.min(note.beats, lastBeat - note.beat),
        })),
      bassNote(
        lastBeat,
        0.9,
        scaleNeighbour(song, bassMidi(song, next), side),
        0.72,
      ),
    ];
  }

  /** A soft chord that swells and is gone, under every other bar. */
  private warmthBar(theme: Theme, song: Song, degree: number): NoteEvent[] {
    if (!theme.warmth || this.barInSection % 2 === 1) return [];

    return [0, 2, 4].map((step) => ({
      voice: "warmth" as const,
      instrument: "harmonium" as const,
      beat: 0,
      beats: WARMTH_BEATS,
      midi: foldMidi(scaleMidi(song, degree + step), WARMTH_FLOOR),
      velocity: 0.7,
      strum: 0,
    }));
  }

  private grooveBar(groove: Groove): NoteEvent[] {
    const phraseEnd = this.barInSection % 4 === 3;
    const hit = (
      voice: Voice,
      instrument: Instrument,
      step: number,
      velocity: number,
    ): NoteEvent =>
      percussion(voice, instrument, step, velocity + this.random() * 0.1);

    return [
      ...groove.pot.map((step) =>
        hit("pot", "claypot", step, step === 0 ? 0.85 : 0.65),
      ),
      ...groove.tap.map((step) => hit("pot", "potTap", step, 0.6)),
      ...(phraseEnd ? groove.fill : []).map((step) =>
        hit("pot", "potTap", step, 0.45),
      ),
      ...groove.pat.map((step) => hit("pat", "thumbPat", step, 0.75)),
      ...groove.tick.map((step) => hit("tick", "woodTick", step, 0.6)),
      ...groove.shaker.map((step) =>
        hit("shaker", "paperShaker", step, step % 4 === 2 ? 0.8 : 0.5),
      ),
    ];
  }

  /** The song's last bar: the tonic, spread open and left to ring. */
  private restingBar(song: Song, part: Part): NoteEvent[] {
    const tonic = nearestTonic(
      song.tunes[part].at(-1)?.index ?? 7,
      THEMES[song.themeName].leadRange,
    );

    return [
      ...voiceChord(song, 0).map((midi, strum) => ({
        voice: "chords" as const,
        instrument: song.band.chords,
        beat: 0,
        beats: BEATS_PER_BAR,
        midi,
        velocity: 0.65,
        strum,
      })),
      bassNote(0, BEATS_PER_BAR, bassMidi(song, 0), 0.8),
      {
        voice: "lead",
        instrument: leadOf(song, part),
        beat: 0,
        beats: BEATS_PER_BAR,
        midi: scaleMidi(song, tonic),
        velocity: 0.75,
        strum: 0,
      },
    ];
  }

  /** A bar as a playful turn plays it. A creeping section is all creep;
   *  otherwise the section's last bar may be a tumble, the back of its
   *  fourth may be left to the bass, and any other bar may trip into the
   *  next chord. */
  private stageBar(
    section: Section,
    gags: Gags,
    theme: Theme,
    written: NoteEvent[],
  ): NoteEvent[] {
    const { song } = section;
    const progression = progressionOf(song, section.part);
    const bar = this.barInSection;
    const sectionEnd = bar === BARS_PER_SECTION - 1;
    const degree = chordOf(progression[bar], BEATS_PER_BAR - 1);
    const next = sectionEnd
      ? section.leadsTo
      : chordOf(progression[bar + 1], 0);

    if (section.sneaking) {
      return this.sneakBar(section, theme.mischief, written, sectionEnd);
    }
    if (gags.stopTime && sectionEnd) {
      return this.tumbleBar(
        section,
        theme,
        chordOf(progression[bar], 0),
        written,
      );
    }
    if (gags.stopTime && bar === 3 && section.bassBreak) {
      return this.slipInto(
        song,
        this.bassBreakBar(song, degree, next, written),
        gags.slip,
      );
    }

    const trips = next !== degree && this.chance(gags.walkUp);
    const band = trips
      ? [
          ...written
            .filter(
              (event) => event.voice !== "bass" || event.beat < THUMP_BEATS[0],
            )
            .map((event) =>
              event.voice === "bass"
                ? {
                    ...event,
                    beats: Math.min(event.beats, THUMP_BEATS[0] - event.beat),
                  }
                : event,
            ),
          ...climbInto(song, next),
        ]
      : written;

    return this.slipInto(song, band, gags.slip);
  }

  /** On tiptoe: the tune plucked short in octaves where the chords were,
   *  the bass a soft step behind it and a tick on each beat. The section
   *  ends with a paper roll rising and the bass climbing into what comes
   *  next. The creep never stops: it keeps time to its last beat. */
  private sneakBar(
    section: Section,
    mischief: Mischief,
    written: NoteEvent[],
    sectionEnd: boolean,
  ): NoteEvent[] {
    const { song } = section;
    const climbs = (event: NoteEvent) => sectionEnd && event.beat >= BREAK_BEAT;

    const creep: NoteEvent[] = [
      ...written
        .filter((event) => event.voice === "lead")
        .flatMap((event) => tiptoed(event))
        .flatMap((event) => plucked(event, song.band, mischief.touch)),
      ...written
        .filter((event) => event.voice === "bass" && !climbs(event))
        .map((event) => ({
          ...event,
          beats: Math.min(event.beats, 0.4),
          velocity: event.velocity * mischief.touch,
        })),
      ...Array.from({ length: BEATS_PER_BAR }, (_, beat) =>
        percussion("tick", "woodTick", beat * 4, 0.45 * mischief.touch),
      ),
    ];

    if (!sectionEnd) {
      // A paper shuffle between the ticks, and a bass note late in every
      // bar, so the creep walks on without a hole.
      creep.push(
        ...[2, 6, 10, 14].map((step) =>
          percussion("shaker", "paperShaker", step, 0.3 * mischief.touch),
        ),
      );
      const late = creep.some(
        (event) => event.voice === "bass" && event.beat >= BREAK_BEAT,
      );
      const root = written.find((event) => event.voice === "bass");
      return late || !root
        ? creep
        : [
            ...creep,
            {
              ...root,
              beat: BREAK_BEAT,
              beats: 0.4,
              velocity: root.velocity * mischief.touch * 0.9,
            },
          ];
    }

    const rollSteps = (BEATS_PER_BAR - BREAK_BEAT) * 4;

    return [
      ...creep,
      ...Array.from({ length: rollSteps }, (_, step) =>
        percussion(
          "shaker",
          "paperShaker",
          BREAK_BEAT * 4 + step,
          (0.25 + (step / rollSteps) * 0.6) * mischief.touch,
        ),
      ),
      ...climbInto(song, section.leadsTo, 4).map((note) => ({
        ...note,
        velocity: note.velocity * mischief.touch,
      })),
    ];
  }

  /** The band hits the downbeat and drops out; the tune goes over with only
   *  the beat under it; two thumps on the chord, and the next bar picks
   *  everyone up again. The percussion plays on: a gap is the tune and the
   *  chords leaving, never the beat. */
  private tumbleBar(
    section: Section,
    theme: Theme,
    degree: number,
    written: NoteEvent[],
  ): NoteEvent[] {
    const { song } = section;
    const { mischief, leadRange } = theme;
    const [low, high] = leadRange;
    const touch = mischief.touch;
    const chord = (beat: number, velocity: number): NoteEvent[] =>
      voiceChord(song, degree).map((midi, strum) => ({
        voice: "chords" as const,
        instrument: song.band.chords,
        beat,
        beats: 0.3,
        midi,
        velocity,
        strum,
      }));
    const top = clamp(nearestChordTone(high - 1, degree), low + 6, high);
    const instrument = leadOf(song, section.part);
    const kit = written.filter(isPercussion);
    const [thump, landing] = THUMP_BEATS;

    return [
      ...(kit.length > 0
        ? kit
        : [0, 4, 8, 12].map((step) =>
            percussion("pat", "thumbPat", step, 0.5 * touch),
          )),
      bassNote(0, 0.4, bassMidi(song, degree), touch),
      ...chord(0, 0.85 * touch),
      {
        voice: "lead",
        instrument,
        beat: 0,
        beats: 0.4,
        midi: scaleMidi(song, top),
        velocity: 0.95 * touch,
        strum: 0,
      },
      ...fallRun(section.fall, mischief.fallStep, top).map((index, step) => ({
        voice: "lead" as const,
        instrument,
        beat: FALL_START_BEAT + step * mischief.fallStep,
        beats: mischief.fallStep * 0.9,
        midi: scaleMidi(song, index),
        velocity: (0.9 - step * 0.03) * touch,
        strum: 0,
      })),
      bassNote(thump, 0.3, bassMidi(song, degree + 4), 0.85 * touch),
      bassNote(landing, 0.4, bassMidi(song, degree), touch),
      ...chord(landing, 0.8 * touch),
      percussion("pot", "potTap", landing * 4, 0.8 * touch),
    ];
  }

  /** The tune and the chords play half the bar and leave the rest to the
   *  bass, which answers and climbs into the next chord. */
  private bassBreakBar(
    song: Song,
    degree: number,
    next: number,
    written: NoteEvent[],
  ): NoteEvent[] {
    return [
      ...written
        .filter((event) => isPercussion(event) || event.beat < BREAK_BEAT)
        .map((event) =>
          isPercussion(event)
            ? event
            : {
                ...event,
                beats: Math.min(event.beats, BREAK_BEAT - event.beat),
              },
        ),
      bassNote(BREAK_BEAT, 0.4, bassMidi(song, degree), 0.9),
      ...climbInto(song, next),
    ];
  }

  /** A held note of the tune slipped into from the step below. */
  private slipInto(
    song: Song,
    events: NoteEvent[],
    chance: number,
  ): NoteEvent[] {
    return events.flatMap((event) => {
      const slips =
        event.voice === "lead" &&
        event.beats >= SLIP_MIN_BEATS &&
        this.chance(chance);
      if (!slips) return [event];

      return [
        {
          ...event,
          beats: SLIP_BEATS * 0.9,
          midi: scaleNeighbour(song, event.midi, -1),
          velocity: event.velocity * 0.65,
        },
        {
          ...event,
          beat: event.beat + SLIP_BEATS,
          beats: event.beats - SLIP_BEATS,
        },
      ];
    });
  }

  private chance(probability: number): boolean {
    return this.random() < probability;
  }
}

function gagsFor(
  turn: TurnName,
  performance: Performance,
  mischief: Mischief,
): Gags | undefined {
  switch (turn) {
    case "base":
    case "alternating":
      return undefined;
    case "tumble":
      return { slip: mischief.slip, walkUp: mischief.walkUp, stopTime: true };
    case "tiptoe":
      return { slip: 0, walkUp: 0, stopTime: false };
    case "scramble":
      // On its own the scramble runs on; in the mayhem it falls over too.
      return {
        slip: mischief.slip,
        walkUp: Math.min(1, mischief.walkUp * 1.2),
        stopTime: performance === "mayhem",
      };
  }
}

const progressionOf = (song: Song, part: Part) =>
  part === "tune" ? song.harmony.verse : song.harmony.bridge;

/** The tune's player: the band's lead, and its second in the middle. */
const leadOf = (song: Song, part: Part) =>
  part === "tune" ? song.band.lead : song.band.second;

const answerOf = (song: Song, part: Part) =>
  part === "tune" ? song.band.second : song.band.lead;

function notesInBar(notes: TuneNote[], bar: number): TuneNote[] {
  const start = bar * BEATS_PER_BAR;

  return notes
    .filter((note) => note.beat >= start && note.beat < start + BEATS_PER_BAR)
    .map((note) => ({ ...note, beat: note.beat - start }));
}

/** A held note crept through: plucked again on each beat it lasts, softer
 *  each time, so the creep never leaves a hole. */
function tiptoed(event: NoteEvent): NoteEvent[] {
  const steps = Math.max(1, Math.floor(event.beats));

  return Array.from({ length: steps }, (_, step) => ({
    ...event,
    beat: event.beat + step,
    beats: step === steps - 1 ? event.beats - step : 1,
    velocity: event.velocity * (1 - step * 0.12),
  }));
}

/** A note of the tune plucked short, in octaves, by the chords' player. */
function plucked(event: NoteEvent, band: Band, touch: number): NoteEvent[] {
  return PLUCK_OCTAVES.map((octave) => ({
    ...event,
    voice: "chords" as const,
    instrument: band.chords,
    midi: event.midi + octave,
    beats: Math.min(event.beats, PLUCK_BEATS),
    velocity:
      (octave === 0 ? 0.9 : 0.7) * touch * Math.min(1, event.velocity / 0.8),
    strum: 0,
  }));
}

/** A bar with its tune given to whoever has it. The chords put their own
 *  part down to pluck it; a bar left to the band keeps everything but the
 *  tune and its answer. The beat and the chords never leave. */
function shareTune(
  carrier: Carrier,
  written: NoteEvent[],
  band: Band,
): NoteEvent[] {
  switch (carrier) {
    case "lead":
      return written;
    case "plucks":
      return written
        .filter((event) => event.voice !== "chords" && event.voice !== "second")
        .flatMap((event) =>
          event.voice === "lead" ? plucked(event, band, 1) : [event],
        );
    case "band":
      return written.filter(
        (event) => event.voice !== "lead" && event.voice !== "second",
      );
  }
}

const PERCUSSION: Voice[] = ["pot", "pat", "tick", "shaker"];
const isPercussion = (event: NoteEvent) => PERCUSSION.includes(event.voice);

const percussion = (
  voice: Voice,
  instrument: Instrument,
  step: number,
  velocity: number,
): NoteEvent => ({
  voice,
  instrument,
  beat: step / 4,
  beats: 0.25,
  midi: 0,
  velocity,
  strum: 0,
});

/** The tune going over: down the stairs, reeling two down and one back, or
 *  up and straight off the edge. As scale indices from the top. */
function fallRun(fall: Fall, step: number, top: number): number[] {
  const count = Math.round(FALL_BEATS / step);

  switch (fall) {
    case "tumble":
      return Array.from({ length: count }, (_, i) => top - 1 - i);
    case "stagger":
      return STAGGER_STEPS.slice(0, count).map((steps) => top + steps);
    case "scurry": {
      const run = Array.from(
        { length: count - 1 },
        (_, i) => top - count + 2 + i,
      );
      return [...run, top - 7];
    }
  }
}

/** The bass's last notes of a bar, climbing the scale into the root of the
 *  chord that follows. */
function climbInto(song: Song, degree: number, notes = 2): NoteEvent[] {
  const target = bassMidi(song, degree);
  const below: number[] = [];
  let midi = target;

  for (let i = 0; i < notes; i++) {
    midi = scaleNeighbour(song, midi, -1);
    below.unshift(midi);
  }

  const start = BEATS_PER_BAR - notes / 2;
  return below.map((note, i) =>
    bassNote(start + i / 2, 0.4, note, 0.7 + (i / notes) * 0.2),
  );
}

/** The MIDI note at a scale index, where 0 is the root and 7 the octave. */
function scaleMidi(song: Song, index: number): number {
  return (
    song.rootMidi +
    12 * Math.floor(index / 7) +
    song.harmony.scale[mod(index, 7)]
  );
}

/** Octave-shift a note into the octave that starts at `floor`. */
const foldMidi = (midi: number, floor: number) => floor + mod(midi - floor, 12);

const bassMidi = (song: Song, index: number) =>
  foldMidi(scaleMidi(song, index), BASS_FLOOR);

const bassNote = (
  beat: number,
  beats: number,
  midi: number,
  velocity: number,
): NoteEvent => ({
  voice: "bass",
  instrument: "rubberBass",
  beat,
  beats,
  midi,
  velocity,
  strum: 0,
});

/** The nearest note of the song's scale above or below one that is in it. */
function scaleNeighbour(song: Song, midi: number, side: 1 | -1): number {
  const inScale = (note: number) =>
    song.harmony.scale.includes(mod(note - song.rootMidi, 12));
  return inScale(midi + side) ? midi + side : midi + side * 2;
}

/** A chord as a small instrument holds it: the root at the bottom, then
 *  whichever chord tones lie above it, close together. */
function voiceChord(song: Song, degree: number): number[] {
  const floor = song.band.chordFloor;
  const root = foldMidi(scaleMidi(song, degree), floor);
  const tones = new Set(
    [0, 2, 4].map((step) => mod(scaleMidi(song, degree + step), 12)),
  );
  const strings = [root];
  let midi = root + 3;

  while (strings.length < CHORD_STRINGS) {
    if (tones.has(mod(midi, 12))) strings.push(midi);
    midi += 1;
  }

  return strings;
}

function isChordTone(index: number, degree: number): boolean {
  return [0, 2, 4].includes(mod(index - degree, 7));
}

/** A triad's tones are never more than one scale step from any note. */
function nearestChordTone(index: number, degree: number, lean = 1): number {
  return (
    [index, index + lean, index - lean].find((near) =>
      isChordTone(near, degree),
    ) ?? index
  );
}

function nearestTonic(index: number, [low, high]: [number, number]): number {
  const tonic = Math.round(index / 7) * 7;
  if (tonic > high) return tonic - 7;
  return tonic < low ? tonic + 7 : tonic;
}

/** A tune that runs past its range turns back, rather than jumping an
 *  octave. */
function intoRange(index: number, [low, high]: [number, number]): number {
  const turned =
    index > high ? 2 * high - index : index < low ? 2 * low - index : index;
  return clamp(turned, low, high);
}

function chordName(song: Song, degree: number): string {
  const root = scaleMidi(song, degree);
  const third = scaleMidi(song, degree + 2) - root;
  const fifth = scaleMidi(song, degree + 4) - root;
  const quality = fifth === 6 ? "dim" : third === 3 ? "m" : "";
  return `${NOTE_NAMES[mod(root, 12)]}${quality}`;
}

// ---------------------------------------------------------------------------
// Writing the tunes

interface Slot {
  beat: number;
  beats: number;
  strong: boolean;
}

/** Two bars of a rhythm as notes. A note leans (is strong) where it falls
 *  on the first or third beat, where it is held, and at either end. */
export function parseRhythm(rhythm: Rhythm): Slot[] {
  const eighths = rhythm.replace(/\|/g, "");
  const slots: Slot[] = [];

  for (let i = 0; i < eighths.length; i++) {
    if (eighths[i] !== "x") continue;

    let length = 1;
    while (eighths[i + length] === "-") length += 1;
    slots.push({
      beat: i / 2,
      beats: length / 2,
      strong: i % 4 === 0 || length >= 3,
    });
  }

  slots[0].strong = true;
  slots[slots.length - 1].strong = true;
  return slots;
}

interface TunePlan {
  motif: Rhythm;
  cadence: Rhythm;
  shape: MelodyShape;
  /** Scale steps above the tune's first note that this one starts. */
  lift: number;
  from?: number;
  /** Whether the last phrase ends away from home, to lead back. */
  endsOpen: boolean;
}

/**
 * Eight bars of tune in four two-bar phrases: the motif; an answer in its
 * rhythm, moved a step and left open; the motif again; and a cadence. The
 * notes that lean sit on the chord and the others pass between them by
 * step, so the line can be sung.
 */
function composeTune(
  progression: BarChord[],
  theme: Theme,
  plan: TunePlan,
  random: Random,
): TuneNote[] {
  const range = theme.leadRange;
  const [low, high] = range;
  const motif = parseRhythm(plan.motif);
  const cadence = parseRhythm(plan.cadence);
  const chordsFrom = (offset: number) => (beat: number) =>
    chordAt(progression, offset + beat);

  // The first note: a tone of the opening chord in the lower middle of the
  // range, or a lift above the tune's own first note.
  const opening = chordOf(progression[0], 0);
  const start =
    plan.from === undefined
      ? nearestChordTone(startFor(plan.shape, range, random), opening)
      : clamp(
          nearestChordTone(plan.from + plan.lift, opening),
          low + 1,
          high - 2,
        );

  const first = shapeSkeleton(
    motif,
    chordsFrom(0),
    start,
    plan.shape,
    range,
    random,
  );
  const phrase1 = realize(motif, first, range, random);

  // The answer: the motif a step away, its last note left open.
  const shift = plan.from === undefined ? pick([1, -1], random) : -1;
  const answerChords = chordsFrom(BEATS_PER_PHRASE);
  const answerSkeleton = first.map((index, i) =>
    intoRange(
      nearestChordTone(
        index + shift,
        answerChords(strongSlots(motif)[i].beat),
        Math.sign(shift) || 1,
      ),
      range,
    ),
  );
  const answerEnd = strongSlots(motif).at(-1) as Slot;
  answerSkeleton[answerSkeleton.length - 1] = openTone(
    answerSkeleton.at(-1) as number,
    answerChords(answerEnd.beat),
    range,
  );
  const phrase2 = realize(motif, answerSkeleton, range, random);

  // The motif again: the same notes where the chords are the same.
  const againChords = chordsFrom(2 * BEATS_PER_PHRASE);
  const againSkeleton = first.map((index, i) =>
    intoRange(
      nearestChordTone(index, againChords(strongSlots(motif)[i].beat)),
      range,
    ),
  );
  const phrase3 = againSkeleton.every((index, i) => index === first[i])
    ? phrase1.map((note) => ({ ...note }))
    : realize(motif, againSkeleton, range, random);

  // The cadence: from where the motif left off, down to the tonic, or to an
  // open tone that leads back.
  const cadenceChords = chordsFrom(3 * BEATS_PER_PHRASE);
  const cadenceStrong = strongSlots(cadence);
  const lastChord = cadenceChords(cadenceStrong.at(-1)?.beat ?? 0);
  const from = (phrase3.at(-1) as TuneNote).index;
  const end = plan.endsOpen
    ? openTone(from - 1, lastChord, range)
    : nearestTonic(from - 2, range);
  // The cadence comes down into its last note, a step at a time between
  // the notes it leans on.
  const fall = Math.max(2, cadenceStrong.length - 1);
  const cadenceStart = clamp(
    nearestChordTone(end + fall, cadenceChords(0)),
    end + 1,
    high + 1,
  );
  const cadenceSkeleton = cadenceStrong.map((slot, i) => {
    if (i === 0) return cadenceStart;
    if (i === cadenceStrong.length - 1) return end;
    const along = i / (cadenceStrong.length - 1);
    return nearestChordTone(
      Math.round(cadenceStart + (end - cadenceStart) * along),
      cadenceChords(slot.beat),
      -1,
    );
  });
  for (let i = cadenceSkeleton.length - 2; i > 0; i--) {
    cadenceSkeleton[i] = Math.max(
      cadenceSkeleton[i],
      cadenceSkeleton[i + 1] + 1,
    );
  }
  for (let i = 1; i < cadenceSkeleton.length - 1; i++) {
    cadenceSkeleton[i] = Math.min(
      cadenceSkeleton[i],
      cadenceSkeleton[i - 1] - 1,
    );
  }
  const phrase4 = realize(cadence, cadenceSkeleton, range, random);

  return [phrase1, phrase2, phrase3, phrase4].flatMap((phrase, i) =>
    phrase.map((note) => ({ ...note, beat: note.beat + i * BEATS_PER_PHRASE })),
  );
}

const strongSlots = (slots: Slot[]) => slots.filter((slot) => slot.strong);

/** Where a tune of a shape starts: a rising one low, a falling one high. */
function startFor(
  shape: MelodyShape,
  [low, high]: [number, number],
  random: Random,
): number {
  const middle = Math.round((low + high) / 2);
  const wobble = Math.floor(random() * 3) - 1;

  switch (shape) {
    case "rise":
    case "valley":
      return low + 3 + wobble + (shape === "valley" ? 2 : 0);
    case "fall":
      return high - 3 + wobble;
    case "arch":
      return middle - 2 + wobble;
    case "hover":
      return middle + wobble;
  }
}

/** A tone of the chord to leave a phrase on: anything but the tonic. */
function openTone(
  index: number,
  degree: number,
  range: [number, number],
): number {
  const options = [0, 1, -1, 2, -2, 3, -3]
    .map((by) => intoRange(index + by, range))
    .filter((near) => isChordTone(near, degree) && mod(near, 7) !== 0);
  return options[0] ?? intoRange(nearestChordTone(index, degree), range);
}

/** The notes a phrase leans on, moving in its shape over its chords. */
function shapeSkeleton(
  slots: Slot[],
  chords: (beat: number) => number,
  start: number,
  shape: MelodyShape,
  range: [number, number],
  random: Random,
): number[] {
  const strong = strongSlots(slots);
  const skeleton = [start];
  const count = strong.length;

  for (let i = 1; i < count; i++) {
    const firstHalf = i <= count / 2;
    const step = pick([1, 2, 2], random);
    let move: number;

    switch (shape) {
      case "arch":
        move = firstHalf ? step : -step;
        break;
      case "valley":
        move = firstHalf ? -step : step;
        break;
      case "rise":
        move = i === count - 1 ? -1 : step;
        break;
      case "fall":
        move = i === 1 ? 1 : -step;
        break;
      case "hover":
        move = pick([-1, 1, 0], random);
        break;
    }

    const previous = skeleton[i - 1];
    let next = intoRange(
      nearestChordTone(
        previous + move,
        chords(strong[i].beat),
        Math.sign(move) || 1,
      ),
      range,
    );

    // A note that leans should move, unless the shape hovers.
    if (next === previous && shape !== "hover") {
      const lean = Math.sign(move) || 1;
      next = intoRange(
        nearestChordTone(previous + 2 * lean, chords(strong[i].beat), lean),
        range,
      );
    }
    const kept = clamp(next, start - 4, start + 5);
    skeleton.push(
      nearestChordTone(
        kept,
        chords(strong[i].beat),
        Math.sign(start - kept) || 1,
      ),
    );
  }

  // A motif comes back near where it set out, so it can go round again.
  const last = skeleton.length - 1;
  if (last > 0 && Math.abs(skeleton[last] - start) > 3) {
    const lean = Math.sign(start - skeleton[last]);
    skeleton[last] = nearestChordTone(
      start - 3 * Math.sign(start - skeleton[last]),
      chords(strong[last].beat),
      lean,
    );
  }

  return skeleton;
}

/** The notes between the ones that lean, found by trying every short path
 *  and keeping a smooth one: steps over skips, a skip turned back by a step,
 *  and few repeated notes. */
function realize(
  slots: Slot[],
  skeleton: number[],
  range: [number, number],
  random: Random,
): TuneNote[] {
  const indices: number[] = [];
  let strongAt = 0;
  let previous = skeleton[0];
  let weak: number[] = [];

  const flush = (target: number) => {
    indices.push(...passing(previous, target, weak.length, range, random));
    weak = [];
  };

  slots.forEach((slot, i) => {
    if (!slot.strong) {
      weak.push(i);
      return;
    }

    const target = skeleton[strongAt];
    if (i > 0) flush(target);
    indices.push(target);
    previous = target;
    strongAt += 1;
  });

  return slots.map((slot, i) => ({
    beat: slot.beat,
    beats: slot.beats,
    index: indices[i],
    strong: slot.strong,
  }));
}

/** `count` notes taking a line from `from` to `to`. */
export function passing(
  from: number,
  to: number,
  count: number,
  [low, high]: [number, number],
  random: Random,
): number[] {
  if (count === 0) return [];

  const paths: Array<{ path: number[]; cost: number }> = [];
  const walk = (path: number[], at: number) => {
    if (path.length === count) {
      paths.push({ path, cost: lineCost([from, ...path, to]) });
      return;
    }
    for (let by = -2; by <= 2; by++) {
      const next = at + by;
      if (next < low - 1 || next > high + 1) continue;
      walk([...path, next], next);
    }
  };

  walk([], from);

  const best = Math.min(...paths.map(({ cost }) => cost));
  const good = paths.filter(({ cost }) => cost <= best + 0.4);
  return pick(good, random).path;
}

/** How hard a line is to sing. */
export function lineCost(line: number[]): number {
  let cost = 0;

  for (let i = 1; i < line.length; i++) {
    const step = line[i] - line[i - 1];
    const before = i > 1 ? line[i - 1] - line[i - 2] : 0;
    const size = Math.abs(step);

    cost += size === 0 ? 1.3 : size === 1 ? 0 : size === 2 ? 0.6 : size * 1.2;
    // A skip should be turned back by a step the other way.
    if (Math.abs(before) >= 2 && Math.sign(step) === Math.sign(before)) {
      cost += size >= 2 ? 1.5 : 0.5;
    }
    if (before !== 0 && step !== 0 && Math.sign(step) !== Math.sign(before)) {
      cost += 0.2;
    }
  }

  return cost;
}

/** The tune hurried: a held note gives the back of its length to a run of
 *  quicker notes into the note that follows it. */
function scrambleTune(
  notes: TuneNote[],
  theme: Theme,
  random: Random,
): TuneNote[] {
  const { scurryStep, scurryFrom } = theme.mischief;

  return notes.flatMap((note, i) => {
    const next = notes[i + 1];
    const joined =
      next && Math.abs(next.beat - (note.beat + note.beats)) < 1e-6;
    if (!joined || note.beats < scurryFrom) return [note];

    const runBeats = Math.min(
      note.beats - scurryStep,
      note.beats >= 2 ? 1 : 0.5,
    );
    const count = Math.round(runBeats / scurryStep);
    if (count < 1) return [note];

    const held = note.beats - count * scurryStep;
    const run = passing(note.index, next.index, count, theme.leadRange, random);

    return [
      { ...note, beats: held },
      ...run.map((index, step) => ({
        beat: note.beat + held + step * scurryStep,
        beats: scurryStep,
        index,
        strong: false,
      })),
    ];
  });
}

/** The answering part: a third or sixth under the tune's held notes, or
 *  the end of each phrase echoed in the gap after it. */
function secondLine(
  notes: TuneNote[],
  progression: BarChord[],
  part: SecondPart,
): TuneNote[] {
  if (part === "under") {
    return notes
      .filter((note) => note.beats >= 1)
      .map((note) => {
        const degree = chordAt(progression, note.beat);
        let below = note.index - 2;
        while (!isChordTone(below, degree)) below -= 1;
        return { ...note, index: below, strong: false };
      });
  }

  // While the tune holds a phrase's last note, the answer sings the turn
  // that led to it back, coming to rest a third below.
  const echoes: TuneNote[] = [];

  for (let phrase = 0; phrase < BARS_PER_SECTION / 2; phrase++) {
    const end = (phrase + 1) * BEATS_PER_PHRASE;
    const inPhrase = notes.filter(
      (note) => note.beat >= end - BEATS_PER_PHRASE && note.beat < end,
    );
    const held = inPhrase.at(-1);
    if (!held || held.beats < 2 || inPhrase.length < 3) continue;

    const start = held.beat + 1;
    const room = Math.min(end, Math.floor(held.beat / 4) * 4 + 4) - start;
    const count = room >= 2 ? 3 : room >= 1.5 ? 2 : 0;
    if (count === 0) continue;

    const degree = chordAt(progression, held.beat);
    let below = held.index - 2;
    while (!isChordTone(below, degree)) below -= 1;
    const turn = [
      ...inPhrase.slice(-count, -1).map(({ index }) => index),
      below,
    ];

    turn.forEach((index, i) =>
      echoes.push({
        beat: start + i * 0.5,
        beats: i === turn.length - 1 ? 1 : 0.5,
        index,
        strong: false,
      }),
    );
  }

  return echoes;
}

/** A tune as note names, for reading. */
export function tuneNames(song: Song, part: Part): string {
  return song.tunes[part]
    .map(({ index, beats }) => {
      const midi = scaleMidi(song, index);
      return `${NOTE_NAMES[mod(midi, 12)]}${Math.floor(midi / 12) - 1}${
        beats >= 2 ? "-" : ""
      }`;
    })
    .join(" ");
}
