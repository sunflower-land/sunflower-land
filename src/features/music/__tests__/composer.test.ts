import {
  BARS_PER_SECTION,
  BASS_FLOOR,
  BEATS_PER_BAR,
  Composer,
  GAME_PERFORMANCE,
  TEMPO_SPREAD,
  TURN_NAMES,
  barSeconds,
  composeSong,
  layersForEnergy,
  lineCost,
  parseRhythm,
  swungBeat,
  type Bar,
  type NoteEvent,
  type Performance,
  type TurnName,
} from "../composer";
import { writeSong } from "../recital";
import { SOUNDTRACK } from "../soundtrack";
import { THEMES } from "../themes";
import {
  SONG_NAMES,
  SONG_SECONDS,
  THEME_NAMES,
  type ThemeName,
} from "../tracks";

const EVERY_SONG = THEME_NAMES.flatMap((theme) =>
  SOUNDTRACK[theme].map((song) => [theme, song] as const),
);
const PERFORMANCES: Performance[] = [...TURN_NAMES, "mayhem"];

const SIXTEENTHS_PER_BAR = 16;
const PITCHED = ["lead", "second", "chords", "bass", "warmth"];
const PERCUSSION = ["pot", "pat", "tick", "shaker"];

const voiceNotes = (bar: Bar, voice: string) =>
  bar.events.filter((event) => event.voice === voice);

const voicesIn = (bars: Bar[]) =>
  new Set(bars.flatMap((bar) => bar.events.map((event) => event.voice)));

const distinct = (values: unknown[]) => new Set(values).size;

/** A song played live: no closing, as long as asked for. */
const compose = (
  theme: ThemeName,
  song: number,
  performance: Performance,
  bars: number,
) => {
  const composer = new Composer(song);
  return Array.from({ length: bars }, () =>
    composer.nextBar({ theme, song, performance, intensity: 1 }),
  );
};

const sectionsOf = (bars: Bar[]) =>
  Array.from({ length: bars.length / BARS_PER_SECTION }, (_, i) =>
    bars.slice(i * BARS_PER_SECTION, (i + 1) * BARS_PER_SECTION),
  );

const turnsOf = (bars: Bar[]) =>
  sectionsOf(bars).map((section) => section[0].turn);

const inside = (bar: Bar) =>
  bar.events.every(
    ({ beat, beats }) => beat >= 0 && beat + beats <= BEATS_PER_BAR + 1e-9,
  );

const inKey = (bar: Bar) => {
  const key = bar.scale.map((step) => (bar.rootMidi + step) % 12);
  return bar.events
    .filter((event) => event.midi > 0)
    .every(({ midi }) => key.includes(midi % 12));
};

describe("a song", () => {
  it.each(EVERY_SONG)("is the same every time: %s %i", (theme, song) => {
    expect(writeSong(theme, song)).toEqual(writeSong(theme, song));
  });

  it("keeps its key, tempo and tune when it is performed afresh", () => {
    const perform = (performance: number) =>
      new Composer(performance).nextBar({
        theme: "village",
        song: SOUNDTRACK.village[1],
        intensity: 1,
      });
    const [one, other] = [perform(1), perform(2)];

    expect(other).not.toEqual(one);
    expect([other.rootMidi, other.bpm]).toEqual([one.rootMidi, one.bpm]);
    expect(voiceNotes(other, "lead").map(({ midi }) => midi)).toEqual(
      voiceNotes(one, "lead").map(({ midi }) => midi),
    );
  });

  it.each(EVERY_SONG)("stays in its key: %s %i", (theme, song) => {
    expect(writeSong(theme, song).every(inKey)).toBe(true);
  });

  it.each(EVERY_SONG)(
    "stays in its instruments' reach: %s %i",
    (theme, song) => {
      const [low, high] = THEMES[theme].leadRange;

      for (const bar of writeSong(theme, song)) {
        // A passing note may sit a step outside the range, a slip one more.
        const noteAt = (index: number) =>
          bar.rootMidi + 12 * Math.floor(index / 7) + bar.scale[index % 7];

        for (const { midi } of voiceNotes(bar, "lead")) {
          expect(midi).toBeGreaterThanOrEqual(noteAt(low - 2));
          expect(midi).toBeLessThanOrEqual(noteAt(high + 1));
        }
        for (const { midi } of voiceNotes(bar, "bass")) {
          // A climb into the tonic may start a fifth under the floor, and a
          // step into the next chord may pass the top.
          expect(midi).toBeGreaterThanOrEqual(BASS_FLOOR - 7);
          expect(midi).toBeLessThanOrEqual(BASS_FLOOR + 13);
        }
      }
    },
  );

  it.each(EVERY_SONG)(
    "leaves no bar without chords or overrun: %s %i",
    (theme, song) => {
      for (const bar of writeSong(theme, song)) {
        expect(voiceNotes(bar, "chords").length).toBeGreaterThan(0);
        expect(inside(bar)).toBe(true);
      }
    },
  );

  it.each(EVERY_SONG)("lasts about three minutes: %s %i", (theme, song) => {
    const bars = writeSong(theme, song);
    const seconds = bars.length * barSeconds(bars[0]);

    expect(bars.length % BARS_PER_SECTION).toBe(0);
    expect(seconds).toBeGreaterThanOrEqual(SONG_SECONDS);
    expect(seconds).toBeLessThanOrEqual(185);
  });

  it.each(EVERY_SONG)(
    "comes to rest on its tonic, played straight: %s %i",
    (theme, song) => {
      const bars = writeSong(theme, song);
      const last = bars.at(-1) as Bar;
      const tonic = last.rootMidi % 12;

      expect(["base", "alternating"]).toContain(last.turn);
      expect(voiceNotes(last, "lead").map(({ midi }) => midi % 12)).toEqual([
        tonic,
      ]);
      expect(voiceNotes(last, "bass").map(({ midi }) => midi % 12)).toEqual([
        tonic,
      ]);
    },
  );

  it.each(EVERY_SONG)(
    "plays every turn of the mayhem before it ends: %s %i",
    (theme, song) => {
      expect(new Set(turnsOf(writeSong(theme, song)))).toEqual(
        new Set(TURN_NAMES),
      );
    },
  );

  it("gives way to another at the next bar line", () => {
    const composer = new Composer(1);
    const [first, second] = SOUNDTRACK.spring;
    const play = (song: number) =>
      composer.nextBar({ theme: "spring", song, intensity: 1 });

    play(first);
    play(first);
    const bar = play(second);

    expect(bar.song).toBe(second);
    expect([bar.sectionIndex, bar.barInSection]).toEqual([0, 0]);
  });
});

describe("a written tune", () => {
  it.each(EVERY_SONG)(
    "is sung in steps and turns back after a leap: %s %i",
    (theme, song) => {
      const written = composeSong(theme, song);

      for (const notes of Object.values(written.tunes)) {
        for (let phrase = 0; phrase < 4; phrase++) {
          const line = notes
            .filter((note) => Math.floor(note.beat / 8) === phrase)
            .map(({ index }) => index);

          for (let i = 1; i < line.length; i++) {
            // Nothing wider than a sixth inside a phrase.
            expect(Math.abs(line[i] - line[i - 1])).toBeLessThanOrEqual(5);
          }
          expect(lineCost(line) / line.length).toBeLessThan(1.2);
        }
      }
    },
  );

  it.each(EVERY_SONG)(
    "comes home at its end, and its middle does not: %s %i",
    (theme, song) => {
      const { tunes } = composeSong(theme, song);

      expect((tunes.tune.at(-1)?.index ?? 1) % 7).toBe(0);
      expect((tunes.middle.at(-1)?.index ?? 0) % 7).not.toBe(0);
    },
  );

  it.each(EVERY_SONG)(
    "says its motif again in its fifth bar: %s %i",
    (theme, song) => {
      const { tunes, harmony } = composeSong(theme, song);
      const phrase = (n: number) =>
        tunes.tune
          .filter((note) => Math.floor(note.beat / 8) === n)
          .map(({ beats, index }) => [beats, index]);
      const sameChords =
        JSON.stringify(harmony.verse.slice(0, 2)) ===
        JSON.stringify(harmony.verse.slice(4, 6));

      // Always the same rhythm; the same notes where the chords allow.
      expect(phrase(2).map(([beats]) => beats)).toEqual(
        phrase(0).map(([beats]) => beats),
      );
      if (sameChords) expect(phrase(2)).toEqual(phrase(0));
    },
  );
});

describe.each(THEME_NAMES)("the %s theme", (name) => {
  const theme = THEMES[name];
  const songs = SOUNDTRACK[name].map((seed) => composeSong(name, seed));

  it("has rhythms of two whole bars that never hold over a bar line", () => {
    const rhythms = [
      ...theme.motifs,
      ...theme.cadences,
      ...theme.bridges,
      ...theme.bridgeCadences,
    ];

    for (const rhythm of rhythms) {
      const eighths = rhythm.replace(/\|/g, "");
      expect(eighths).toMatch(/^x[x.-]{7}[x.][x.-]{7}$/);
      expect(parseRhythm(rhythm).length).toBeGreaterThan(1);
    }
    for (const cadence of [...theme.cadences, ...theme.bridgeCadences]) {
      // The phrase lands on its last bar's downbeat and holds it.
      expect(cadence.replace(/\|/g, "").slice(8, 12)).toBe("x---");
    }
  });

  it("has chords that set out from home and come back to it", () => {
    for (const { verse, bridge } of theme.harmonies) {
      expect(verse).toHaveLength(BARS_PER_SECTION);
      expect(bridge).toHaveLength(BARS_PER_SECTION);
      expect(verse[0]).toBe(0);
      expect(verse.at(-1)).toBe(0);
      expect(bridge.at(-1)).not.toBe(0);
    }
  });

  it("has figures that stay inside a bar", () => {
    const strokes = [...theme.figures, ...theme.bassFigures].flat();
    for (const [beat, beats] of strokes) {
      expect(beat + beats).toBeLessThanOrEqual(BEATS_PER_BAR);
    }

    for (const groove of theme.grooves) {
      for (const step of Object.values(groove).flat()) {
        expect(step).toBeLessThan(SIXTEENTHS_PER_BAR);
      }
    }
  });

  it("keeps a beat in every groove, so a tumble never stops the music", () => {
    for (const groove of theme.grooves) {
      const hits = Object.entries(groove)
        .filter(([lane]) => lane !== "fill")
        .flatMap(([, steps]) => steps);
      expect(hits.length).toBeGreaterThan(0);
    }
  });

  it("has five songs that differ in tune, groove and band", () => {
    expect(songs).toHaveLength(SONG_NAMES[name].length);
    expect(distinct(songs.map((song) => song.figure))).toBe(5);
    expect(
      distinct(songs.map((song) => song.tunes.tune.map((n) => n.index).join())),
    ).toBe(5);
    expect(distinct(songs.map((song) => song.rhythms.motif))).toBeGreaterThan(
      3,
    );
    expect(distinct(songs.map((song) => song.harmony))).toBeGreaterThan(2);
    expect(distinct(songs.map((song) => song.band))).toBeGreaterThan(2);
    expect(distinct(songs.map((song) => song.groove))).toBeGreaterThan(2);
  });

  it("keeps its songs near one tempo", () => {
    for (const { bpm } of songs) {
      const drift = Math.abs(bpm / theme.bpm - 1);
      expect(drift).toBeLessThanOrEqual(TEMPO_SPREAD + 0.01);
    }
  });

  it("never follows a song with one in the same key, round the end too", () => {
    songs.forEach((song, i) => {
      const next = songs[(i + 1) % songs.length];
      expect(next.rootMidi % 12).not.toBe(song.rootMidi % 12);
    });
  });
});

describe("the turns", () => {
  const SONGS = EVERY_SONG.filter((_, i) => i % 3 === 0);
  const LONG = BARS_PER_SECTION * 24;

  it.each(PERFORMANCES)(
    "keeps every note of %s inside its bar and its key",
    (performance) => {
      for (const [theme, song] of SONGS) {
        const bars = compose(theme, song, performance, BARS_PER_SECTION * 6);
        expect(bars.every(inside)).toBe(true);
        expect(bars.every(inKey)).toBe(true);
      }
    },
  );

  it.each(PERFORMANCES)("writes %s the same for the same seed", (turn) => {
    const [theme, song] = SONGS[1];
    expect(compose(theme, song, turn, 48)).toEqual(
      compose(theme, song, turn, 48),
    );
  });

  it.each(THEME_NAMES)(
    "plays the %s mayhem as a revue: the base first, then its five turns in no fixed order",
    (theme) => {
      const orders = new Set<string>();
      const followers = new Set<TurnName>();

      for (const song of SOUNDTRACK[theme]) {
        const mayhem = compose(theme, song, "mayhem", LONG);
        const base = compose(theme, song, "base", BARS_PER_SECTION);
        const turns = turnsOf(mayhem);

        orders.add(turns.join());

        // The opening turn is the song the base writes from the same seed.
        expect(turns[0]).toBe("base");
        expect(mayhem.slice(0, BARS_PER_SECTION)).toEqual(
          base.map((bar) => ({ ...bar, performance: "mayhem" })),
        );

        expect(new Set(turns)).toEqual(new Set(TURN_NAMES));
        expect(turns.every((turn, i) => turn !== turns[i - 1])).toBe(true);

        // The creep is only reached from a tumble, whose fall leads into it.
        turns.forEach((turn, i) => {
          if (turn === "tiptoe") expect(turns[i - 1]).toBe("tumble");
          if (turns[i - 1] === "tumble") followers.add(turn);
        });

        sectionsOf(mayhem).forEach((section, i) => {
          const turn = turns[i];
          const body = section.slice(0, BARS_PER_SECTION - 1);
          const last = section[BARS_PER_SECTION - 1];
          const fall = last.events.filter(
            (event) =>
              event.beat > 0 && event.beat < 3 && PITCHED.includes(event.voice),
          );
          const falls =
            fall.length > 3 && fall.every((event) => event.voice === "lead");

          expect(voicesIn(body).has("lead")).toBe(turn !== "tiptoe");
          // Only the alternating turn gives any of the tune away.
          if (turn !== "alternating" && turn !== "tiptoe") {
            expect(section.every((bar) => bar.carrier === "lead")).toBe(true);
          }
          expect(falls).toBe(turn === "tumble" || turn === "scramble");
        });
      }

      expect(orders.size).toBeGreaterThan(1);
      expect(followers).toEqual(
        new Set(["base", "alternating", "tiptoe", "scramble"]),
      );
    },
  );

  it("gives the tune away only on the odd bars of the alternating turn", () => {
    const shared = EVERY_SONG.flatMap(([theme, song]) =>
      compose(theme, song, "alternating", BARS_PER_SECTION * 3),
    );

    expect(shared.some((bar) => bar.carrier !== "lead")).toBe(true);
    for (const bar of shared) {
      expect(bar.carrier === "lead").toBe(bar.barInSection % 2 === 0);
      if (bar.carrier !== "lead") {
        expect(voiceNotes(bar, "lead")).toHaveLength(0);
      }
    }
  });

  it("ends each tumble with the band stopped and the tune falling over the beat", () => {
    for (const [theme, song] of SONGS) {
      for (const section of sectionsOf(
        compose(theme, song, "tumble", BARS_PER_SECTION * 4),
      )) {
        const last = section[BARS_PER_SECTION - 1];
        const during = last.events.filter(
          (event) => event.beat > 0 && event.beat < 3,
        );
        const pitched = during.filter((event) => PITCHED.includes(event.voice));

        expect(pitched.length).toBeGreaterThan(3);
        expect(pitched.every((event) => event.voice === "lead")).toBe(true);
        expect(during.some((event) => PERCUSSION.includes(event.voice))).toBe(
          true,
        );
        expect(voiceNotes(last, "bass").map(({ beat }) => beat)).toEqual([
          0, 3, 3.5,
        ]);
      }
    }
  });

  it("creeps through every other tiptoe section on plucks, ticking each beat", () => {
    for (const [theme, song] of SONGS) {
      sectionsOf(compose(theme, song, "tiptoe", BARS_PER_SECTION * 4)).forEach(
        (section, index) => {
          const creeping = index % 2 === 1;
          const body = section.slice(0, BARS_PER_SECTION - 1);

          expect(section[0].turn).toBe(creeping ? "tiptoe" : "tumble");
          expect(voicesIn(body).has("lead")).toBe(!creeping);
          if (!creeping) return;

          expect(voicesIn(body).has("pot")).toBe(false);
          for (const bar of section) {
            expect(voiceNotes(bar, "tick").map(({ beat }) => beat)).toEqual([
              0, 1, 2, 3,
            ]);
            expect(
              bar.events.some(
                (event) => event.voice === "bass" && event.beat >= 2,
              ),
            ).toBe(true);
          }

          const roll = voiceNotes(section[BARS_PER_SECTION - 1], "shaker");
          expect(roll.map(({ beat }) => beat)).toEqual([
            2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75,
          ]);
        },
      );
    }
  });

  it.each(THEME_NAMES)("scrambles the %s tune in quicker notes", (theme) => {
    const lengths = (performance: Performance) =>
      SOUNDTRACK[theme].flatMap((song) =>
        compose(theme, song, performance, BARS_PER_SECTION * 4).flatMap((bar) =>
          voiceNotes(bar, "lead").map(({ beats }) => beats),
        ),
      );
    const quick = THEMES[theme].mischief.scurryStep;
    const count = (all: number[]) =>
      all.filter((beats) => beats <= quick + 1e-9).length;

    expect(count(lengths("scramble"))).toBeGreaterThan(
      count(lengths("base")) * 1.3,
    );
  });

  it("leaves the base as it was written", () => {
    for (const [theme, song] of SONGS) {
      const bars = compose(theme, song, "base", BARS_PER_SECTION * 6);
      expect(bars.every((bar) => bar.turn === "base")).toBe(true);
      expect(bars.every((bar) => bar.carrier === "lead")).toBe(true);
      expect(voicesIn(bars).has("lead")).toBe(true);
    }
  });

  it("never has the bass play two notes at once", () => {
    for (const [theme, song] of EVERY_SONG) {
      for (const bar of writeSong(theme, song)) {
        const bass = voiceNotes(bar, "bass").sort((a, b) => a.beat - b.beat);

        bass.slice(1).forEach((note, index) => {
          const before = bass[index];
          expect(before.beat + before.beats).toBeLessThanOrEqual(
            note.beat + 1e-9,
          );
        });
      }
    }
  });

  it("leads the bass into the chord the next section opens on", () => {
    // A walk or a climb ends a step under or over the root it is going to:
    // one or two semitones away.
    const walks = (note: NoteEvent) =>
      note.beat === BEATS_PER_BAR - 1 &&
      note.beats === 0.9 &&
      note.velocity === 0.72;
    let checked = 0;

    for (const [theme, song] of EVERY_SONG) {
      const sections = sectionsOf(writeSong(theme, song));

      sections.slice(0, -1).forEach((section, index) => {
        const bass = voiceNotes(section[BARS_PER_SECTION - 1], "bass").sort(
          (a, b) => a.beat - b.beat,
        );
        // The tiptoe always climbs out; any other section may walk out.
        const last =
          section[0].turn === "tiptoe" ? bass.pop() : bass.find(walks);
        const opening = voiceNotes(sections[index + 1][0], "bass").sort(
          (a, b) => a.beat - b.beat,
        )[0];
        if (!last || !opening) return;

        const apart = Math.abs(last.midi - opening.midi) % 12;
        expect([1, 2, 10, 11]).toContain(apart);
        checked += 1;
      });
    }

    expect(checked).toBeGreaterThan(10);
  });

  it("records what the game plays", () => {
    expect(GAME_PERFORMANCE).toBe("mayhem");
  });
});

describe("layersForEnergy", () => {
  it("adds players as the energy rises", () => {
    expect(layersForEnergy(0)).toEqual([]);
    expect(layersForEnergy(0.2)).toEqual(["chords"]);
    expect(layersForEnergy(0.45)).toEqual(["chords", "bass", "lead"]);
    expect(layersForEnergy(1)).toHaveLength(9);
  });
});

describe("swungBeat", () => {
  it("delays only the offbeat eighths", () => {
    expect(swungBeat(1, 0.2)).toBe(1);
    expect(swungBeat(1.25, 0.2)).toBe(1.25);
    expect(swungBeat(1.5, 0.2)).toBeCloseTo(1.6);
  });
});
