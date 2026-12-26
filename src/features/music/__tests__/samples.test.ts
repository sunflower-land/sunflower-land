import { describe, expect, it, vi } from "vite-plus/test";
import {
  MAX_STRETCH_SEMITONES,
  RoundRobin,
  SAMPLE_INDEX,
  nearestSources,
  parseSampleIndex,
  pickSource,
  playableRange,
  playbackRate,
  sampleFiles,
  stretchSemitones,
  type SampleNote,
} from "../samples";

const note = (midi: number, cents = 0, file = `n_${midi}.m4a`): SampleNote => ({
  file,
  midi,
  cents,
  lengthS: 2,
  kind: "pluck",
});

describe("nearestSources", () => {
  const notes = [note(48), note(52), note(55), note(60)];

  it("takes the recording of the note itself when there is one", () => {
    expect(nearestSources(notes, 55).map(({ midi }) => midi)).toEqual([55]);
  });

  it("takes the nearest recording", () => {
    expect(nearestSources(notes, 49)[0].midi).toBe(48);
    expect(nearestSources(notes, 51)[0].midi).toBe(52);
    expect(nearestSources(notes, 58)[0].midi).toBe(60);
  });

  it("takes the lower of two equally near, so the note is pitched up", () => {
    // 50 is two semitones from both 48 and 52.
    expect(nearestSources(notes, 50)[0].midi).toBe(48);
  });

  it("is never more than three semitones away inside a set that allows it", () => {
    const set = [40, 45, 50, 55, 60, 64].map((midi) => note(midi));

    for (let midi = 40; midi <= 64; midi++) {
      expect(Math.abs(stretchSemitones(set, midi))).toBeLessThanOrEqual(
        MAX_STRETCH_SEMITONES,
      );
    }
  });

  it("returns every take of the note it chose", () => {
    const takes = [note(60, 0, "a"), note(62, 0, "b"), note(60, 4, "c")];

    expect(nearestSources(takes, 60).map(({ file }) => file)).toEqual([
      "a",
      "c",
    ]);
  });

  it("goes as far as it must when the set has nothing near", () => {
    expect(nearestSources(notes, 72)[0].midi).toBe(60);
    expect(stretchSemitones(notes, 72)).toBe(12);
    expect(stretchSemitones(notes, 40)).toBe(-8);
  });

  it("throws for an instrument with no recordings", () => {
    expect(() => nearestSources([], 60)).toThrow(/no recordings/i);
  });
});

describe("playbackRate", () => {
  it("is 1 for a recording played at its own pitch", () => {
    expect(playbackRate(note(60), 60)).toBe(1);
  });

  it("doubles an octave up and halves an octave down", () => {
    expect(playbackRate(note(60), 72)).toBeCloseTo(2, 10);
    expect(playbackRate(note(60), 48)).toBeCloseTo(0.5, 10);
  });

  it("is a twelfth root of two to the semitone", () => {
    // 2 ** (3 / 12) = 1.189207...
    expect(playbackRate(note(57), 60)).toBeCloseTo(1.189207, 6);
  });

  it("slows a recording that is sharp and quickens one that is flat", () => {
    // 20 cents sharp: 2 ** (-20 / 1200) = 0.988514...
    expect(playbackRate(note(60, 20), 60)).toBeCloseTo(0.988514, 6);
    // 12 cents flat: 2 ** (12 / 1200) = 1.006956...
    expect(playbackRate(note(60, -12), 60)).toBeCloseTo(1.006956, 6);
  });

  it("adds the player's own detune", () => {
    // 2 ** ((200 - 15 + 5) / 1200) = 1.115997...
    expect(playbackRate(note(60, 15), 62, 5)).toBeCloseTo(1.115997, 6);
  });
});

describe("RoundRobin", () => {
  const takes = ["a", "b", "c"];

  it("goes round the takes in turn", () => {
    const robin = new RoundRobin(7);
    const first = Array.from({ length: 6 }, () => robin.next("g:60", takes));

    expect(new Set(first.slice(0, 3))).toEqual(new Set(takes));
    expect(first.slice(3)).toEqual(first.slice(0, 3));
  });

  it("is the same for the same seed", () => {
    const one = new RoundRobin(1234);
    const two = new RoundRobin(1234);

    for (let i = 0; i < 10; i++) {
      expect(one.next("g:60", takes)).toBe(two.next("g:60", takes));
    }
  });

  it("starts in different places for different seeds or notes", () => {
    const starts = new Set<string>();

    for (let seed = 0; seed < 40; seed++) {
      starts.add(new RoundRobin(seed).next("g:60", takes));
    }
    expect(starts.size).toBe(3);

    const robin = new RoundRobin(5);
    const keys = Array.from({ length: 40 }, (_, i) =>
      robin.next(`g:${i}`, takes),
    );
    expect(new Set(keys).size).toBe(3);
  });

  it("keeps a count for each note", () => {
    const robin = new RoundRobin(3);
    const lone = new RoundRobin(3);

    robin.next("g:60", takes);
    robin.next("g:62", takes);
    lone.next("g:60", takes);

    expect(robin.next("g:60", takes)).toBe(lone.next("g:60", takes));
  });

  it("does not use Math.random", () => {
    const spy = vi.spyOn(Math, "random");

    new RoundRobin(9).next("g:60", takes);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("pickSource", () => {
  it("alternates the takes of the nearest note", () => {
    const notes = [note(60, 0, "a"), note(60, 3, "b"), note(67, 0, "c")];
    const robin = new RoundRobin(11);
    const picked = Array.from(
      { length: 4 },
      () => pickSource("piano", notes, 61, robin).file,
    );

    expect(new Set(picked)).toEqual(new Set(["a", "b"]));
    expect(picked[0]).not.toBe(picked[1]);
    expect(picked.slice(2)).toEqual(picked.slice(0, 2));
  });
});

describe("playableRange", () => {
  it("reaches three semitones past the lowest and highest recordings", () => {
    expect(playableRange([note(48), note(52), note(60)])).toEqual({
      low: 45,
      high: 63,
    });
  });

  it("is nothing for percussion", () => {
    const hit: SampleNote = { ...note(0), kind: "hit" };
    expect(playableRange([hit])).toBeUndefined();
  });
});

describe("parseSampleIndex", () => {
  const good = {
    file: "whistle_1.m4a",
    midi: 74,
    cents: -3,
    lengthS: 1.9,
    kind: "sustain",
    loopStartS: 0.5,
    loopEndS: 1.4,
  };

  it("accepts the recorded format", () => {
    expect(parseSampleIndex({ whistle: [good] })).toEqual({ whistle: [good] });
  });

  it.each([
    ["an unknown kind", { ...good, kind: "bowed" }],
    ["a missing file", { ...good, file: "" }],
    ["a fractional note", { ...good, midi: 74.4 }],
    ["a loop that ends before it starts", { ...good, loopEndS: 0.2 }],
    ["a loop past the end of the file", { ...good, loopEndS: 2.5 }],
    ["half a loop", { ...good, loopEndS: undefined }],
    ["no length", { ...good, lengthS: 0 }],
  ])("rejects %s, naming the entry", (_, entry) => {
    expect(() => parseSampleIndex({ whistle: [entry] })).toThrow(/whistle/);
  });

  it("rejects an instrument with no recordings", () => {
    expect(() => parseSampleIndex({ whistle: [] })).toThrow(/whistle/);
  });

  it("rejects an instrument that mixes kinds", () => {
    expect(() =>
      parseSampleIndex({ whistle: [good, { ...good, kind: "hit" }] }),
    ).toThrow(/whistle/);
  });
});

describe("the index in use", () => {
  it("names each file once", () => {
    const files = sampleFiles(SAMPLE_INDEX);

    expect(files.length).toBeGreaterThan(0);
    expect(new Set(files).size).toBe(files.length);
  });

  it("names every file after its instrument", () => {
    for (const [instrument, notes] of Object.entries(SAMPLE_INDEX)) {
      for (const { file } of notes) {
        expect(file).toMatch(new RegExp(`^${instrument}_\\d+\\.m4a$`));
      }
    }
  });
});
