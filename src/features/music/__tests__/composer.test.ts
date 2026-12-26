import { describe, expect, it, vi } from "vite-plus/test";
import { readFileSync, readdirSync } from "fs";
import path from "path";

import { SEATS } from "../band";
import {
  BARS_PER_SECTION,
  BEATS_PER_BAR,
  Composer,
  GAME_PERFORMANCE,
  TURN_NAMES,
  barSeconds,
  chordAt,
  composeSong,
  createRng,
  mayhemCarrier,
  ornament,
  semitonesOf,
  swungBeat,
  tonicFor,
  tuneCost,
  writeBar,
  type Bar,
  type NoteEvent,
  type Song,
  type TuneNote,
} from "../composer";
import { writeSong } from "../recital";
import {
  MAX_STRETCH_SEMITONES,
  SAMPLE_INDEX,
  playableRange,
  stretchSemitones,
} from "../samples";
import { SOUNDTRACK } from "../soundtrack";
import {
  PENTATONIC,
  PERCUSSION,
  PITCHED,
  POLYPHONY,
  RANGES,
  SUSTAINED,
  THEMES,
  type Instrument,
  type PitchedInstrument,
  type TurnName,
} from "../themes";
import {
  SONG_NAMES,
  THEME_NAMES,
  TRACK_TAIL_S,
  type ThemeName,
} from "../tracks";

const EVERY_SONG = THEME_NAMES.flatMap((theme) =>
  SOUNDTRACK[theme].map((seed) => [theme, seed] as const),
);

const mod = (value: number, by: number) => ((value % by) + by) % by;

const sectionsOf = (bars: Bar[]) =>
  Array.from({ length: bars.length / BARS_PER_SECTION }, (_, i) =>
    bars.slice(i * BARS_PER_SECTION, (i + 1) * BARS_PER_SECTION),
  );

const turnsOf = (bars: Bar[]) =>
  sectionsOf(bars).map((section) => section[0].turn);

const barsIn = (bars: Bar[], turn: TurnName) =>
  bars.filter((bar) => bar.turn === turn);

const played = (bar: Bar, instrument: Instrument) =>
  bar.events.filter((event) => event.instrument === instrument);

const voiced = (bar: Bar, voice: string) =>
  bar.events.filter((event) => event.voice === voice);

const isPitched = (event: NoteEvent) => event.midi > 0;

/** The last bar of a Mayhem, where the band stops for the banjo. */
const isBreak = (bar: Bar) =>
  bar.turn === "mayhem" &&
  bar.barInSection === BARS_PER_SECTION - 1 &&
  !bar.final;

const signature = (events: NoteEvent[]) =>
  JSON.stringify(
    events
      .map(({ voice, instrument, beat, beats, midi }) => [
        voice,
        instrument,
        beat,
        beats,
        midi,
      ])
      .sort(),
  );

/** The longest run of bars in a row that are the same by `sign`; a bar
 *  with nothing in it breaks a run. */
const longestRun = (bars: Bar[], sign: (bar: Bar) => string | undefined) => {
  let longest = 0;
  let run = 0;
  let last: string | undefined;

  for (const bar of bars) {
    const now = sign(bar);
    run = now !== undefined && now === last ? run + 1 : 1;
    last = now;
    if (now !== undefined) longest = Math.max(longest, run);
  }
  return longest;
};

/** The most notes an instrument has sounding at once, by their written
 *  lengths. */
const mostAtOnce = (bars: Bar[], instrument: Instrument) => {
  const notes = bars.flatMap((bar, i) =>
    played(bar, instrument).map(({ beat, beats }) => {
      const start = i * BEATS_PER_BAR + beat;
      return [start, start + beats] as const;
    }),
  );

  return notes.reduce(
    (most, [start]) =>
      Math.max(
        most,
        notes.filter(([from, to]) => from <= start + 1e-6 && to > start + 1e-6)
          .length,
      ),
    0,
  );
};

const pitchClassOf = (song: Song, index: number, lift: number) =>
  mod(song.rootPc + lift + semitonesOf(song.scale, index), 12);

describe("a song", () => {
  it.each(EVERY_SONG)(
    "%s %i is the same notes every time it is written",
    (theme, seed) => {
      expect(writeSong(theme, seed)).toEqual(writeSong(theme, seed));
    },
  );

  it("is written without the clock or the dice", () => {
    const random = vi.spyOn(Math, "random");
    const now = vi.spyOn(Date, "now");

    writeSong("spring", SOUNDTRACK.spring[0]);
    writeSong("winter", SOUNDTRACK.winter[0]);

    expect(random).not.toHaveBeenCalled();
    expect(now).not.toHaveBeenCalled();
    random.mockRestore();
    now.mockRestore();
  });

  it("is played live as it is recorded, and goes round when it ends", () => {
    const [theme, seed] = ["village", SOUNDTRACK.village[0]] as const;
    const recorded = writeSong(theme, seed);
    const composer = new Composer();
    const live = Array.from({ length: recorded.length + 1 }, () =>
      composer.nextBar({ theme, song: seed, intensity: 1 }),
    );

    expect(live.slice(0, recorded.length)).toEqual(recorded);
    expect(live[recorded.length].events).toEqual(recorded[0].events);
    expect(live[recorded.length].turn).toBe("base");
  });

  it("gives way to another at the next bar line", () => {
    const composer = new Composer();
    const first = { theme: "spring" as ThemeName, song: 7, intensity: 1 };

    composer.nextBar(first);
    composer.nextBar(first);
    const changed = composer.nextBar({ ...first, theme: "winter" });

    expect(changed.theme).toBe("winter");
    expect(changed.index).toBe(0);
    expect(changed.bpm).toBe(THEMES.winter.bpm);
  });

  it.each(EVERY_SONG)(
    "%s %i restates its one tune in every turn",
    (theme, seed) => {
      const song = composeSong(theme, seed);

      for (const section of sectionsOf(writeSong(theme, seed))) {
        const { part } = section[0];

        for (const written of song.tunes[part]) {
          const bar = section[Math.floor(written.beat / BEATS_PER_BAR)];
          const beat = written.beat % BEATS_PER_BAR;
          // The band stops under the break: only its downbeat is sung.
          if (isBreak(bar) && beat >= 1) continue;

          const sung = played(bar, bar.carrier).filter(
            (event) =>
              event.beat === beat &&
              (event.voice === "lead" || event.voice === "answer"),
          );

          expect(sung.map(({ midi }) => midi % 12)).toContain(
            pitchClassOf(song, written.index, bar.lift),
          );
        }
      }
    },
  );

  it("drops the percussion and long notes first, then the piano, as it is turned down", () => {
    const song = composeSong("village", SOUNDTRACK.village[1]);
    const voicesAt = (intensity: number) =>
      new Set(
        Array.from({ length: 16 }, (_, i) =>
          writeBar(song, "alternating", i, intensity),
        ).flatMap((bar) => bar.events.map(({ voice }) => voice)),
      );

    expect([...voicesAt(1)]).toEqual(
      expect.arrayContaining(["drums", "bed", "piano", "guitar", "bass"]),
    );
    expect(voicesAt(0.4).has("drums")).toBe(false);
    expect(voicesAt(0.4).has("bed")).toBe(false);
    expect(voicesAt(0.4).has("piano")).toBe(true);
    expect(voicesAt(0.1).has("piano")).toBe(false);
    expect(voicesAt(0.1).has("guitar")).toBe(true);
    expect(voicesAt(0.1).has("bass")).toBe(true);
  });
});

describe("a written tune", () => {
  const TUNES = EVERY_SONG.flatMap(([theme, seed]) => {
    const song = composeSong(theme, seed);
    return (["tune", "middle"] as const).map(
      (part) => [theme, seed, part, song, song.tunes[part]] as const,
    );
  });

  const inBar = (tune: TuneNote[], bar: number) =>
    tune.filter(({ beat }) => Math.floor(beat / BEATS_PER_BAR) === bar);

  it.each(TUNES)(
    "%s %i's %s is eight bars that fit a voice",
    (_theme, _seed, _part, song, tune) => {
      const indices = tune.map(({ index }) => index);

      expect(tune.every(({ beat, beats }) => beat + beats <= 32)).toBe(true);
      for (let bar = 0; bar < 8; bar++) {
        expect(inBar(tune, bar).length).toBeGreaterThan(0);
      }
      // No wider than a ninth, and inside the span the song was given.
      expect(Math.max(...indices) - Math.min(...indices)).toBeLessThanOrEqual(
        8,
      );
      expect(Math.min(...indices)).toBeGreaterThanOrEqual(song.span[0]);
      expect(Math.max(...indices)).toBeLessThanOrEqual(song.span[1]);
    },
  );

  it.each(TUNES)(
    "%s %i's %s moves by step and small leap, mostly in the pentatonic",
    (_theme, _seed, _part, song, tune) => {
      const moves = tune
        .slice(1)
        .map((note, i) => Math.abs(note.index - tune[i].index));
      const near = moves.filter((move) => move <= 2).length;
      const pentatonic = tune.filter(({ index }) =>
        PENTATONIC[song.mode].includes(mod(index, 7)),
      ).length;

      // Nothing wider than a fifth, even where one phrase ends and the next
      // begins; three moves in four are a third or less.
      expect(Math.max(...moves)).toBeLessThanOrEqual(4);
      expect(near / moves.length).toBeGreaterThanOrEqual(0.75);
      expect(pentatonic / tune.length).toBeGreaterThanOrEqual(0.85);
      expect(tuneCost(tune, song.mode)).toBeLessThanOrEqual(1.6);
    },
  );

  it.each(TUNES)(
    "%s %i's %s says its motif twice and breathes where phrases end",
    (_theme, _seed, _part, _song, tune) => {
      const rhythm = (bar: number) =>
        inBar(tune, bar).map(({ beat, beats }) => [beat % 4, beats]);
      const sounding = (bar: number) =>
        inBar(tune, bar).reduce((sum, { beats }) => sum + beats, 0);

      expect(rhythm(4)).toEqual(rhythm(0));
      expect(rhythm(5)).toEqual(rhythm(1));
      // Both phrases end on a long note with a rest after it.
      for (const bar of [3, 7]) {
        expect(inBar(tune, bar).at(-1)?.beats).toBeGreaterThanOrEqual(2);
        expect(sounding(bar)).toBeLessThan(BEATS_PER_BAR);
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i asks a question and answers it on the tonic",
    (theme, seed) => {
      const { tune } = composeSong(theme, seed).tunes;
      const question = inBar(tune, 3).at(-1) as TuneNote;
      const answer = tune.at(-1) as TuneNote;

      expect(mod(question.index, 7)).not.toBe(0);
      expect(mod(answer.index, 7)).toBe(0);
    },
  );

  it.each(EVERY_SONG)(
    "%s %i holds no long note a semitone from its chord",
    (theme, seed) => {
      const { tunes, progressions, scale } = composeSong(theme, seed);
      const pitchClass = (index: number) => mod(semitonesOf(scale, index), 12);

      for (const part of ["tune", "middle"] as const) {
        // Held: a beat and a half or longer.
        for (const { beat, beats, index } of tunes[part]) {
          if (beats < 1.5) continue;

          const bar = Math.floor(beat / BEATS_PER_BAR);
          const degree = chordAt(progressions[part][bar], beat % BEATS_PER_BAR);
          const chord = [0, 2, 4].map((step) => pitchClass(degree - 1 + step));
          const apart = chord.map((tone) => mod(pitchClass(index) - tone, 12));

          expect(
            apart.includes(0) || !apart.some((by) => by === 1 || by === 11),
          ).toBe(true);
        }
      }
    },
  );

  it("prices a long note that grates on its chord out of any song", () => {
    // In the major, the fourth held over the tonic chord is a semitone
    // above its third; passed through quickly it is not held.
    const held: TuneNote[] = [
      { beat: 0, beats: 2, index: 3, strong: true },
      { beat: 2, beats: 2, index: 2, strong: true },
    ];
    const passing: TuneNote[] = [
      { beat: 0, beats: 1, index: 3, strong: true },
      { beat: 1, beats: 3, index: 2, strong: false },
    ];

    expect(tuneCost(held, "major", [1]) - tuneCost(held, "major")).toBe(8);
    expect(tuneCost(passing, "major", [1])).toBe(tuneCost(passing, "major"));
  });

  it("prices a tune of leaps and repeats above one that sings", () => {
    const tuneOf = (indices: number[]): TuneNote[] =>
      indices.map((index, beat) => ({ beat, beats: 1, index, strong: false }));

    // Steps and thirds in the major pentatonic, a sixth wide: nothing owed.
    expect(tuneCost(tuneOf([0, 1, 2, 4, 5, 4, 2, 1, 0]), "major")).toBe(0);
    // Three leaps of a sixth at 5 each.
    expect(tuneCost(tuneOf([0, 5, 0, 5, 4, 2, 1, 0]), "major")).toBe(15);
    // Five notes outside the pentatonic at 0.8 each: 3, 3, 6, 6 and 3.
    expect(
      tuneCost(tuneOf([0, 1, 3, 3, 4, 6, 6, 4, 3, 2]), "major"),
    ).toBeCloseTo(4);
  });
});

describe("the soundtrack", () => {
  const SONGS = EVERY_SONG.map(([theme, seed]) => composeSong(theme, seed));
  const songsOf = (theme: ThemeName) =>
    SONGS.filter((song) => song.themeName === theme);

  it("has five songs for every theme, each with a name", () => {
    for (const theme of THEME_NAMES) {
      expect(SOUNDTRACK[theme]).toHaveLength(5);
      expect(SONG_NAMES[theme]).toHaveLength(5);
      expect(new Set(SOUNDTRACK[theme]).size).toBe(5);
    }
  });

  it("has twenty-five tunes, no two alike", () => {
    const tunes = SONGS.map(({ tunes: { tune } }) =>
      tune.map(({ beat, index }) => `${beat}:${index}`).join(),
    );
    const openings = SONGS.map(({ tunes: { tune } }) =>
      tune
        .filter(({ beat }) => beat < 8)
        .map(({ beat, index }) => `${beat}:${index}`)
        .join(),
    );

    expect(new Set(tunes).size).toBe(25);
    expect(new Set(openings).size).toBe(25);
  });

  it.each(THEME_NAMES)(
    "gives each of %s's songs a key and a pair of players of its own",
    (theme) => {
      const songs = songsOf(theme);
      const pairs = songs.map(({ lead, answer }) => `${lead}/${answer}`);

      expect(new Set(songs.map(({ rootPc }) => rootPc)).size).toBe(5);
      expect(new Set(pairs).size).toBe(5);
      // Every lead the theme has is heard, and none more than three times.
      for (const lead of THEMES[theme].leads) {
        const count = songs.filter((song) => song.lead === lead).length;
        expect(count).toBeGreaterThanOrEqual(1);
        expect(count).toBeLessThanOrEqual(3);
      }
    },
  );

  it.each(THEME_NAMES)("gives %s five tunes that open differently", (theme) => {
    // The first two bars of each tune on a grid of eighths, as steps from
    // its first note. Two openings are alike by the share of the grid
    // places either uses where both have the same note.
    const opening = (tune: TuneNote[]) => {
      const grid = new Map<number, number>();
      for (const { beat, index } of tune) {
        if (beat < 2 * BEATS_PER_BAR) grid.set(beat * 2, index - tune[0].index);
      }
      return grid;
    };
    const alike = (a: Map<number, number>, b: Map<number, number>) => {
      const places = new Set([...a.keys(), ...b.keys()]);
      const same = [...places].filter((at) => a.get(at) === b.get(at));
      return same.length / places.size;
    };
    const openings = SOUNDTRACK[theme].map((seed) =>
      opening(composeSong(theme, seed).tunes.tune),
    );

    openings.forEach((one, i) =>
      openings.slice(i + 1).forEach((other) => {
        expect(alike(one, other)).toBeLessThanOrEqual(0.6);
      }),
    );
  });

  it("is led by the players each season was given", () => {
    const leads = (theme: ThemeName) =>
      [...new Set(songsOf(theme).map(({ lead }) => lead))].sort();

    expect(leads("spring")).toEqual(["guitar", "mandolin"]);
    expect(leads("summer")).toEqual(["fiddle", "harmonica"]);
    expect(leads("autumn")).toEqual(["fiddle", "guitar"]);
    expect(leads("winter")).toEqual(["guitar", "piano"]);
    expect(leads("village")).toEqual(["accordion", "fiddle", "mandolin"]);
  });

  it("is in the major, with a dorian colour only in autumn and winter", () => {
    const dorian = (theme: ThemeName) =>
      songsOf(theme).filter(({ mode }) => mode === "dorian").length;

    expect(dorian("spring")).toBe(0);
    expect(dorian("summer")).toBe(0);
    expect(dorian("village")).toBe(0);
    expect(dorian("autumn")).toBe(2);
    expect(dorian("winter")).toBe(1);
  });

  it("never has the lead answer itself or hold the long notes too", () => {
    for (const song of SONGS) {
      expect(song.answer).not.toBe(song.lead);
      expect([song.lead, song.answer]).not.toContain(song.bed);
    }
  });

  it("is in keys where the lead and the answer can both play the whole tune", () => {
    for (const song of SONGS) {
      expect(tonicFor(song, song.lead)).toBeDefined();
      expect(tonicFor(song, song.answer)).toBeDefined();
    }
  });
});

describe("the seasons", () => {
  it("are each at one tempo: winter slowest, the village quickest", () => {
    expect(THEMES.spring.bpm).toBe(96);
    expect(THEMES.summer.bpm).toBe(100);
    expect(THEMES.autumn.bpm).toBe(88);
    expect(THEMES.winter.bpm).toBe(76);
    expect(THEMES.village.bpm).toBe(104);

    for (const [theme, seed] of EVERY_SONG) {
      const tempos = new Set(writeSong(theme, seed).map(({ bpm }) => bpm));
      expect([...tempos]).toEqual([THEMES[theme].bpm]);
    }
  });

  it("swing a little, summer the most, and winter's dance lilts", () => {
    const swings = THEME_NAMES.map((theme) => THEMES[theme].swing);

    expect(Math.max(...swings)).toBe(THEMES.summer.swing);
    expect(THEMES.summer.swing).toBe(0.2);
    expect(swings.every((swing) => swing > 0 && swing <= 0.2)).toBe(true);

    const winter = writeSong("winter", SOUNDTRACK.winter[0]);
    // All but the bar of the banjo's break, which is sixteenths.
    expect(
      new Set(
        barsIn(winter, "mayhem")
          .filter((bar) => !isBreak(bar))
          .map(({ swing }) => swing),
      ),
    ).toEqual(new Set([0.3]));
    expect(new Set(barsIn(winter, "base").map(({ swing }) => swing))).toEqual(
      new Set([0.08]),
    );
  });

  it("play a sixteenth-note roll nearly straight, so it comes out even", () => {
    for (const [theme, seed] of EVERY_SONG) {
      for (const bar of barsIn(writeSong(theme, seed), "mayhem")) {
        const rolls = played(bar, "banjo").length > 2 * BEATS_PER_BAR;
        if (rolls) expect(bar.swing).toBeLessThanOrEqual(0.1);
      }
    }
    // Swung at 0.06, the offbeat eighth is 3% of a beat late.
    expect(swungBeat(0.5, 0.06)).toBeCloseTo(0.53, 6);
  });

  it("leave winter almost without percussion", () => {
    const hitsPerBar = (theme: ThemeName, turn: TurnName) => {
      const bars = SOUNDTRACK[theme].flatMap((seed) =>
        barsIn(writeSong(theme, seed), turn),
      );
      return (
        bars.reduce((sum, bar) => sum + voiced(bar, "drums").length, 0) /
        bars.length
      );
    };

    expect(hitsPerBar("winter", "base")).toBe(0);
    expect(hitsPerBar("winter", "alternating")).toBeLessThan(2);
    for (const theme of ["spring", "summer", "autumn", "village"] as const) {
      expect(hitsPerBar(theme, "base")).toBeGreaterThan(2);
      expect(hitsPerBar("winter", "mayhem")).toBeLessThan(
        hitsPerBar(theme, "mayhem"),
      );
    }
  });

  it("keep the claps and stomps for the Mayhem, and out of winter's", () => {
    const rowdy: Instrument[] = ["clap", "stomp"];

    for (const [theme, seed] of EVERY_SONG) {
      const bars = writeSong(theme, seed);
      const heardIn = (turn: TurnName) =>
        barsIn(bars, turn).some((bar) =>
          bar.events.some(({ instrument }) => rowdy.includes(instrument)),
        );

      expect(heardIn("base")).toBe(false);
      expect(heardIn("alternating")).toBe(false);
      expect(heardIn("mayhem")).toBe(theme !== "winter");
    }
  });
});

describe("the turns", () => {
  it("are the base, the alternating turn and the Mayhem", () => {
    expect(TURN_NAMES).toEqual(["base", "alternating", "mayhem"]);
    expect(GAME_PERFORMANCE).toBe("cycle");
  });

  it.each(EVERY_SONG)(
    "%s %i goes base, alternating, Mayhem and settles back to the base",
    (theme, seed) => {
      const turns = turnsOf(writeSong(theme, seed));

      expect(turns[0]).toBe("base");
      expect(turns.at(-1)).toBe("base");
      expect(new Set(turns)).toEqual(new Set(TURN_NAMES));
      // The Mayhem is come to by way of the alternating turn, is one
      // section long, and the base follows it.
      expect(turns.indexOf("alternating")).toBeLessThan(
        turns.indexOf("mayhem"),
      );
      turns.forEach((turn, i) => {
        if (turn !== "mayhem") return;
        expect(turns[i - 1]).not.toBe("mayhem");
        expect(turns[i + 1]).toBe("base");
      });
    },
  );

  it.each(EVERY_SONG)(
    "%s %i changes turn every eight or sixteen bars",
    (theme, seed) => {
      const turns = turnsOf(writeSong(theme, seed));
      const runs: number[] = [];

      turns.forEach((turn, i) => {
        if (turn === turns[i - 1]) runs[runs.length - 1] += BARS_PER_SECTION;
        else runs.push(BARS_PER_SECTION);
      });

      expect(runs.every((bars) => bars === 8 || bars === 16)).toBe(true);
    },
  );

  it("keeps the Mayhem to a minority of every song", () => {
    const share = (theme: ThemeName, seed: number) => {
      const bars = writeSong(theme, seed);
      return barsIn(bars, "mayhem").length / bars.length;
    };

    for (const [theme, seed] of EVERY_SONG) {
      // Two sections in nine, two in eight, or winter's one in six.
      const expected =
        theme === "winter" ? 8 / 48 : theme === "autumn" ? 16 / 64 : 16 / 72;

      expect(share(theme, seed)).toBeCloseTo(expected, 10);
      expect(share(theme, seed)).toBeGreaterThanOrEqual(0.15);
      expect(share(theme, seed)).toBeLessThanOrEqual(0.25);
    }
  });

  it.each(EVERY_SONG)(
    "%s %i gives the base to the lead alone, with the answer at phrase ends",
    (theme, seed) => {
      const song = composeSong(theme, seed);

      for (const bar of barsIn(writeSong(theme, seed), "base")) {
        expect(bar.carrier).toBe(song.lead);
        expect(played(bar, "banjo")).toHaveLength(0);
        expect(voiced(bar, "counter")).toHaveLength(0);

        const answers = played(bar, song.answer).filter(
          ({ voice }) => voice === "answer",
        );
        if (answers.length === 0) continue;
        // A few notes after the lead's long note has begun, to the bar line.
        expect([3, 7]).toContain(bar.barInSection);
        expect(answers.every(({ beat }) => beat >= 2)).toBe(true);
        expect(answers.length).toBeLessThanOrEqual(4);
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i trades phrases in the alternating turn, over a new picking and a slow line",
    (theme, seed) => {
      const song = composeSong(theme, seed);
      const sections = sectionsOf(writeSong(theme, seed)).filter(
        ([first]) => first.turn === "alternating",
      );

      expect(song.patterns.alternating).not.toBe(song.patterns.base);

      for (const section of sections) {
        const carriers = section.map(({ carrier }) => carrier);
        const answering = carriers.filter((who) => who === song.answer).length;

        // Half the section each, in phrases of two bars or four.
        expect(answering).toBe(4);
        expect(carriers.slice(0, 2)).toEqual([song.lead, song.lead]);
        expect(carriers.slice(6)).toEqual([song.answer, song.answer]);
        expect(section.every((bar) => played(bar, "banjo").length === 0)).toBe(
          true,
        );

        // The slow line is the one who is waiting, in the second phrase,
        // unless that is the guitar, whose hands are full.
        const counter = section.flatMap((bar) =>
          voiced(bar, "counter").map((event) => ({ bar, event })),
        );
        for (const { bar, event } of counter) {
          expect(bar.barInSection).toBeGreaterThanOrEqual(4);
          expect(event.instrument).not.toBe(bar.carrier);
          expect(event.instrument).not.toBe("guitar");
          expect(event.beats).toBeGreaterThanOrEqual(1);

          // It lies clear of every tune note it is held against, all under
          // them or all over them, and never among them.
          const against = voiced(bar, "lead")
            .filter(
              (sung) =>
                sung.beat < event.beat + event.beats &&
                sung.beat + sung.beats > event.beat,
            )
            .map(({ midi }) => midi);
          expect(against.length).toBeGreaterThan(0);
          expect(
            event.midi <= Math.min(...against) - 3 ||
              event.midi >= Math.max(...against) + 3,
          ).toBe(true);
        }
        if (song.lead !== "guitar" && song.answer !== "guitar") {
          expect(counter.length).toBeGreaterThanOrEqual(4);
        }
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i makes a barn dance of the Mayhem",
    (theme, seed) => {
      const song = composeSong(theme, seed);
      const bars = writeSong(theme, seed);
      const dance = barsIn(bars, "mayhem").filter((bar) => !isBreak(bar));
      const onsets = (some: Bar[]) =>
        some.reduce((sum, bar) => sum + bar.events.length, 0) / some.length;

      for (const bar of dance) {
        expect(bar.carrier).toBe(mayhemCarrier(song));
        expect(bar.lift).toBe(song.lift);
        // The bass walks a note to the beat and the guitar goes boom on
        // the one and the three.
        // Sixteenths, or eighths in winter's gentle dance.
        expect(played(bar, "banjo")).toHaveLength(theme === "winter" ? 8 : 16);
        expect(played(bar, "bass").map(({ beat }) => beat)).toEqual([
          0, 1, 2, 3,
        ]);
        expect(voiced(bar, "thumb").map(({ beat }) => beat)).toEqual([0, 2]);
        expect(played(bar, "kick").length).toBeGreaterThanOrEqual(1);
      }

      // Clearly busier than the plain tune: half as many notes again.
      expect(onsets(dance)).toBeGreaterThan(1.5 * onsets(barsIn(bars, "base")));
      expect([0, 2]).toContain(song.lift);
      expect(barsIn(bars, "base").every(({ lift }) => lift === 0)).toBe(true);
    },
  );

  it.each(EVERY_SONG)(
    "%s %i dresses the Mayhem's tune in quicker notes",
    (theme, seed) => {
      const bars = writeSong(theme, seed);
      const sung = (turn: TurnName) =>
        barsIn(bars, turn)
          .filter((bar) => bar.part === "tune" && !isBreak(bar) && !bar.final)
          .flatMap((bar) =>
            played(bar, bar.carrier).filter(
              ({ voice, beats }) =>
                (voice === "lead" || voice === "answer") && beats >= 0.4,
            ),
          );
      const eighths = (turn: TurnName) =>
        sung(turn).filter(({ beats }) => beats <= 0.5).length /
        sung(turn).length;

      expect(eighths("mayhem")).toBeGreaterThan(eighths("base") + 0.2);
    },
  );

  it.each(EVERY_SONG)(
    "%s %i stops the band for the banjo's break and steps home",
    (theme, seed) => {
      const song = composeSong(theme, seed);
      const breaks = writeSong(theme, seed).filter(isBreak);

      expect(breaks.length).toBeGreaterThan(0);

      for (const bar of breaks) {
        const after = bar.events.filter(({ beat }) => beat >= 1);
        const playing = new Set(after.map(({ instrument }) => instrument));

        // Everyone lands on the one; after it only the banjo, the bass
        // stepping up and a pair of claps are heard.
        expect(played(bar, "guitar").every(({ beat }) => beat === 0)).toBe(
          true,
        );
        expect([...playing].sort()).toEqual(
          theme === "winter" ? ["banjo", "bass"] : ["banjo", "bass", "clap"],
        );
        // Twelve sixteenths over the chord that leads back to the home
        // key, whatever key the dance was in.
        const fifth = [4, 6, 8].map((index) => pitchClassOf(song, index, 0));
        const rolled = played(bar, "banjo");
        expect(rolled).toHaveLength(12);
        expect(rolled.every(({ midi }) => fifth.includes(midi % 12))).toBe(
          true,
        );
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i ends on a held tonic chord that is left to ring",
    (theme, seed) => {
      const song = composeSong(theme, seed);
      const bars = writeSong(theme, seed);
      const last = bars.at(-1) as Bar;
      const tonic = [0, 2, 4].map((index) => pitchClassOf(song, index, 0));
      const lastSung = played(last, song.lead)
        .filter(({ voice }) => voice === "lead")
        .at(-1) as NoteEvent;

      expect(bars.filter(({ final }) => final)).toEqual([last]);
      expect(last.turn).toBe("base");
      expect(last.part).toBe("tune");

      // The guitar rolls the whole chord and the bass takes the root.
      // A guitar that has the tune leaves the tune's own note to the tune.
      const strings = voiced(last, "guitar");
      expect(strings.length).toBeGreaterThanOrEqual(
        last.carrier === "guitar" ? 4 : 5,
      );
      if (last.carrier === "guitar") {
        expect(strings.every(({ midi }) => midi !== lastSung.midi)).toBe(true);
      }
      expect(strings.every(({ beat, beats }) => beat === 0 && beats >= 4)).toBe(
        true,
      );
      expect(strings.every(({ midi }) => tonic.includes(midi % 12))).toBe(true);
      expect(played(last, "bass")).toHaveLength(1);
      expect(played(last, "bass")[0].midi % 12).toBe(tonic[0]);
      expect(played(last, "bass")[0].beats).toBeGreaterThanOrEqual(4);

      // The tune comes to rest on the tonic and is held.
      expect(lastSung.midi % 12).toBe(tonic[0]);
      expect(lastSung.beats).toBeGreaterThanOrEqual(4);
      // No fill is played over it and the percussion only lands.
      expect(voiced(last, "answer")).toHaveLength(0);
      expect(voiced(last, "drums").every(({ beat }) => beat === 0)).toBe(true);
    },
  );

  it("brings the band in a few at a time", () => {
    for (const [theme, seed] of EVERY_SONG) {
      const opening = writeSong(theme, seed).slice(0, 4);

      for (const bar of opening) {
        const voices = new Set(bar.events.map(({ voice }) => voice));
        // Only the tune, the guitar and the bass.
        expect(["bass", "guitar", "lead", "thumb"]).toEqual(
          expect.arrayContaining([...voices]),
        );
        expect(voices.has("lead")).toBe(true);
        expect(voices.has("bass")).toBe(true);
      }
    }
  });
});

describe("the band", () => {
  it("is all recorded instruments, each seated under its own name", () => {
    const recorded = Object.keys(SAMPLE_INDEX).sort();

    expect([...PITCHED, ...PERCUSSION].sort()).toEqual(recorded);
    expect(Object.keys(SEATS).sort()).toEqual(recorded);

    for (const [instrument, seat] of Object.entries(SEATS)) {
      expect(seat.sample).toBe(instrument);
    }
    for (const instrument of PERCUSSION) {
      expect(SAMPLE_INDEX[instrument][0].kind).toBe("hit");
    }
    for (const instrument of PITCHED) {
      expect(SAMPLE_INDEX[instrument][0].kind).toBe(
        SUSTAINED.includes(instrument) ? "sustain" : "pluck",
      );
    }
  });

  it("makes no sound of its own: nothing in the music is an oscillator", () => {
    const folder = path.join(__dirname, "..");
    const sources = [folder, path.join(folder, "lab")].flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => name.endsWith(".ts"))
        .map((name) => readFileSync(path.join(dir, name), "utf8")),
    );

    expect(sources.length).toBeGreaterThan(8);
    for (const source of sources) {
      expect(source).not.toMatch(
        /OscillatorNode|createOscillator|PeriodicWave|ConstantSourceNode/,
      );
    }
  });

  it.each(PITCHED)(
    "writes the %s only where a recording reaches",
    (instrument) => {
      const { low, high, centre } = RANGES[instrument];
      const recorded = playableRange(SAMPLE_INDEX[instrument]);

      expect(low).toBeGreaterThanOrEqual(recorded?.low ?? Infinity);
      expect(high).toBeLessThanOrEqual(recorded?.high ?? -Infinity);
      expect(centre).toBeGreaterThan(low);
      expect(centre).toBeLessThan(high);

      for (let midi = low; midi <= high; midi++) {
        expect(
          Math.abs(stretchSemitones(SAMPLE_INDEX[instrument], midi)),
        ).toBeLessThanOrEqual(MAX_STRETCH_SEMITONES);
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i keeps every player inside their instrument",
    (theme, seed) => {
      for (const bar of writeSong(theme, seed)) {
        for (const event of bar.events) {
          if (PERCUSSION.includes(event.instrument as never)) {
            expect(event.midi).toBe(0);
            expect(event.voice).toBe("drums");
            continue;
          }

          const { low, high } = RANGES[event.instrument as PitchedInstrument];
          expect(event.midi).toBeGreaterThanOrEqual(low);
          expect(event.midi).toBeLessThanOrEqual(high);
        }
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i asks no player for more notes at once than they have hands for",
    (theme, seed) => {
      const bars = writeSong(theme, seed);

      for (const instrument of PITCHED) {
        expect(mostAtOnce(bars, instrument)).toBeLessThanOrEqual(
          POLYPHONY[instrument],
        );
      }
    },
  );

  it("gives the bass and every blown or bowed player one note at a time", () => {
    expect(POLYPHONY.guitar).toBe(6);
    expect(POLYPHONY.piano).toBe(6);
    expect(POLYPHONY.accordion).toBe(2);
    for (const instrument of [
      "bass",
      "mandolin",
      "banjo",
      "fiddle",
      "harmonica",
    ] as const) {
      expect(POLYPHONY[instrument]).toBe(1);
    }
  });

  it.each(EVERY_SONG)(
    "%s %i never plays the same bar more than four times running",
    (theme, seed) => {
      const bars = writeSong(theme, seed);
      const part = (instruments: readonly Instrument[]) => (bar: Bar) => {
        const events = bar.events.filter(({ instrument }) =>
          instruments.includes(instrument),
        );
        return events.length > 0 ? signature(events) : undefined;
      };

      expect(longestRun(bars, (bar) => signature(bar.events))).toBe(1);
      expect(longestRun(bars, part(["guitar"]))).toBeLessThanOrEqual(4);
      expect(longestRun(bars, part(["bass"]))).toBeLessThanOrEqual(4);
      expect(longestRun(bars, part(PERCUSSION))).toBeLessThanOrEqual(4);
    },
  );

  it.each(EVERY_SONG)(
    "%s %i accents the strong beats and stays inside the bar",
    (theme, seed) => {
      const bars = writeSong(theme, seed);
      const mean = (events: NoteEvent[]) =>
        events.reduce((sum, { velocity }) => sum + velocity, 0) / events.length;
      const picked = bars
        .filter((bar) => bar.turn !== "mayhem" && !bar.final)
        .flatMap((bar) => played(bar, "guitar"));

      for (const bar of bars) {
        for (const { beat, beats, velocity, strum, glide } of bar.events) {
          expect(beat).toBeGreaterThanOrEqual(0);
          expect(beat).toBeLessThan(BEATS_PER_BAR);
          expect(beats).toBeGreaterThan(0);
          expect(velocity).toBeGreaterThan(0.2);
          expect(velocity).toBeLessThanOrEqual(1);
          expect(strum).toBeLessThanOrEqual(5);
          expect(glide).toBe(0);
        }
      }

      // The thumb on the one is the firmest thing the guitar does.
      expect(
        mean(
          picked.filter(({ voice, beat }) => voice === "thumb" && beat === 0),
        ),
      ).toBeGreaterThan(
        mean(picked.filter(({ voice }) => voice === "guitar")) + 0.15,
      );
    },
  );

  it.each(EVERY_SONG)(
    "%s %i strikes every note once: nobody shakes a long one",
    (theme, seed) => {
      for (const bar of writeSong(theme, seed)) {
        // Nothing is quicker than a sixteenth, and no player is asked for
        // the same note twice at the same moment.
        const pitched = bar.events.filter(isPitched);
        expect(pitched.every(({ beats }) => beats >= 0.2)).toBe(true);

        const struck = pitched.map(
          ({ instrument, midi, beat }) => `${instrument} ${midi} ${beat}`,
        );
        expect(new Set(struck).size).toBe(struck.length);
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i walks its bass by step and never leaps more than an octave",
    (theme, seed) => {
      const bars = writeSong(theme, seed);
      const line = bars.flatMap((bar) =>
        played(bar, "bass")
          .slice()
          .sort((a, b) => a.beat - b.beat)
          .map(({ midi }) => midi),
      );
      const leaps = line.slice(1).map((midi, i) => Math.abs(midi - line[i]));

      expect(Math.max(...leaps)).toBeLessThanOrEqual(12);

      // In the dance it walks: three different notes or more in a bar.
      for (const bar of barsIn(bars, "mayhem").filter((b) => !isBreak(b))) {
        const walked = new Set(played(bar, "bass").map(({ midi }) => midi));
        expect(walked.size).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it.each(EVERY_SONG)(
    "%s %i grows from the base to the alternating turn to the Mayhem",
    (theme, seed) => {
      const bars = writeSong(theme, seed).filter(({ final }) => !final);
      const busy = (turn: TurnName) => {
        const some = barsIn(bars, turn);
        return (
          some.reduce((sum, bar) => sum + bar.events.length, 0) / some.length
        );
      };

      // A quarter as many notes again at each step, or more.
      expect(busy("alternating")).toBeGreaterThan(1.25 * busy("base"));
      expect(busy("mayhem")).toBeGreaterThan(1.25 * busy("alternating"));
    },
  );

  it.each(EVERY_SONG)(
    "%s %i keeps a guitar that has the tune picking under it",
    (theme, seed) => {
      const bars = writeSong(theme, seed).filter(
        (bar) => bar.carrier === "guitar" && bar.turn === "base" && !bar.final,
      );

      for (const bar of bars) {
        const sung = voiced(bar, "lead").map(({ midi }) => midi);
        const fingers = voiced(bar, "guitar");

        expect(voiced(bar, "thumb").length).toBeGreaterThanOrEqual(1);
        // Its fingers never double a note of the tune it is playing.
        expect(fingers.every(({ midi }) => !sung.includes(midi))).toBe(true);
      }
      // After the opening, where the band comes in, it is more than thumb
      // and tune: on average a finger or more to the bar.
      const later = bars.filter(({ index }) => index >= 4);
      if (later.length > 0) {
        expect(
          later.reduce((sum, bar) => sum + voiced(bar, "guitar").length, 0) /
            later.length,
        ).toBeGreaterThanOrEqual(1);
      }
    },
  );
});

describe("the soundtrack as it is recorded", () => {
  const seconds = (theme: ThemeName, seed: number) =>
    writeSong(theme, seed).reduce((sum, bar) => sum + barSeconds(bar), 0) +
    TRACK_TAIL_S;

  it("makes every song between two and a half and three and a half minutes", () => {
    // Bars times four beats at the season's tempo, plus the tail:
    // 72 x 4 x 60/96 + 3, 72 x 240/100 + 3, 64 x 240/88 + 3,
    // 48 x 240/76 + 3 and 72 x 240/104 + 3.
    const expected: Record<ThemeName, number> = {
      spring: 183,
      summer: 175.8,
      autumn: 177.5,
      winter: 154.6,
      village: 169.2,
    };

    for (const [theme, seed] of EVERY_SONG) {
      expect(seconds(theme, seed)).toBeCloseTo(expected[theme], 1);
      expect(seconds(theme, seed)).toBeGreaterThanOrEqual(150);
      expect(seconds(theme, seed)).toBeLessThanOrEqual(200);
    }
  });

  it("is whole sections of eight bars", () => {
    for (const [theme, seed] of EVERY_SONG) {
      const bars = writeSong(theme, seed);

      expect(bars.length % BARS_PER_SECTION).toBe(0);
      bars.forEach((bar, i) => {
        expect(bar.index).toBe(i);
        expect(bar.barInSection).toBe(i % BARS_PER_SECTION);
        expect(bar.sectionIndex).toBe(Math.floor(i / BARS_PER_SECTION));
      });
    }
  });

  it("can play one turn alone, which never ends", () => {
    const [theme, seed] = ["summer", SOUNDTRACK.summer[0]] as const;

    for (const turn of TURN_NAMES) {
      const bars = writeSong(theme, seed, turn);

      expect(bars).toHaveLength(32);
      expect(new Set(bars.map((bar) => bar.turn))).toEqual(new Set([turn]));
      expect(
        bars.map(({ part }) => part).filter((_, i) => i % 8 === 0),
      ).toEqual(["tune", "tune", "middle", "tune"]);
      expect(bars.some(({ final }) => final)).toBe(false);
    }
  });
});

describe("ornament", () => {
  const plain = (beat: number, beats: number, index: number): TuneNote => ({
    beat,
    beats,
    index,
    strong: true,
  });
  const always = () => 0;
  const never = () => 0.99;

  it("passes through the gap to a note a third away", () => {
    expect(
      ornament([plain(0, 1, 0), plain(1, 1, 2)], [-3, 5], always).slice(0, 2),
    ).toEqual([
      { beat: 0, beats: 0.5, index: 0, strong: true },
      { beat: 0.5, beats: 0.5, index: 1, strong: false },
    ]);
  });

  it("leans on a neighbour before a note next door", () => {
    // Going up a step it dips below first; going down, above.
    expect(
      ornament([plain(0, 1, 2), plain(1, 3, 3)], [-3, 5], always)[1].index,
    ).toBe(1);
    expect(
      ornament([plain(0, 1, 2), plain(1, 3, 1)], [-3, 5], always)[1].index,
    ).toBe(3);
  });

  it("turns about a half note and leaves a long one alone", () => {
    expect(ornament([plain(0, 2, 4)], [-3, 5], always)).toEqual([
      { beat: 0, beats: 1, index: 4, strong: true },
      { beat: 1, beats: 0.5, index: 5, strong: false },
      { beat: 1.5, beats: 0.5, index: 4, strong: false },
    ]);
    // At the top of the span the turn goes under.
    expect(ornament([plain(0, 2, 5)], [-3, 5], always)[1].index).toBe(4);
    expect(ornament([plain(0, 3, 4)], [-3, 5], always)).toEqual([
      plain(0, 3, 4),
    ]);
  });

  it("leaves some notes as they were", () => {
    const tune = [plain(0, 1, 0), plain(1, 2, 2)];
    expect(ornament(tune, [-3, 5], never)).toEqual(tune);
  });
});

describe("swungBeat", () => {
  it("lands an offbeat eighth late and leaves the beat alone", () => {
    expect(swungBeat(0, 0.2)).toBe(0);
    expect(swungBeat(3, 0.2)).toBe(3);
    // Half the swing late: 0.5 + 0.2 / 2.
    expect(swungBeat(0.5, 0.2)).toBeCloseTo(0.6);
    expect(swungBeat(2.5, 0.2)).toBeCloseTo(2.6);
    expect(swungBeat(1.5, 0)).toBe(1.5);
  });

  it("keeps quicker notes evenly either side of the offbeat", () => {
    // The first half of the beat is stretched to 0.6, the second squeezed
    // to 0.4, so the sixteenths fall at half of each.
    expect(swungBeat(0.25, 0.2)).toBeCloseTo(0.3);
    expect(swungBeat(0.75, 0.2)).toBeCloseTo(0.8);

    const beats = Array.from({ length: 33 }, (_, i) => i / 8);
    const swung = beats.map((beat) => swungBeat(beat, 0.3));
    expect(swung.every((at, i) => i === 0 || at > swung[i - 1])).toBe(true);
  });
});

describe("createRng", () => {
  it("is the same sequence for the same seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    const c = createRng(43);

    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(a()).not.toBe(c());
  });
});
