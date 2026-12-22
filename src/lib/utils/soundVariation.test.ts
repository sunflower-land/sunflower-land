import {
  PANEL_QUIET_MS,
  PRESS_LEAD_MS,
  TALLY_LADDER,
  VARIATION,
  centsToRate,
  createThrottle,
  isPanelQuiet,
  jitter,
  leadAfterPress,
  variedRate,
  variedVolume,
} from "./soundVariation";

// Math.random() stand-ins for the two ends and the middle of the range
const LOWEST = () => 0;
const MIDDLE = () => 0.5;
const HIGHEST = () => 1;

describe("centsToRate", () => {
  it("leaves the pitch alone at 0 cents", () => {
    expect(centsToRate(0)).toBe(1);
  });

  it("doubles the rate an octave up and halves it an octave down", () => {
    expect(centsToRate(1200)).toBe(2);
    expect(centsToRate(-1200)).toBe(0.5);
  });

  it("is a fifth at 700 cents", () => {
    // 2^(700/1200)
    expect(centsToRate(700)).toBeCloseTo(1.4983, 4);
  });
});

describe("jitter", () => {
  it("spans -range to +range around 0", () => {
    expect(jitter(60, LOWEST)).toBe(-60);
    expect(jitter(60, MIDDLE)).toBe(0);
    expect(jitter(60, HIGHEST)).toBe(60);
  });
});

describe("variedRate", () => {
  // 2^(cents/1200) at each class's widest swing
  const BOUNDS: Record<keyof typeof VARIATION, [number, number]> = {
    tonal: [0.9857, 1.0145], // +/-25
    ui: [0.9772, 1.0234], // +/-40
    refuse: [0.9772, 1.0234], // +/-40
    tap: [0.9659, 1.0353], // +/-60
    work: [0.9439, 1.0595], // +/-100
    voice: [0.9439, 1.0595], // +/-100
    whoosh: [0.9223, 1.0842], // +/-140
    steady: [1, 1], // as recorded
  };

  it.each(Object.entries(BOUNDS))(
    "keeps a %s cue inside its pitch range",
    (name, [lowest, highest]) => {
      const { cents } = VARIATION[name as keyof typeof VARIATION];

      expect(variedRate(cents, 0, LOWEST)).toBeCloseTo(lowest, 4);
      expect(variedRate(cents, 0, MIDDLE)).toBe(1);
      expect(variedRate(cents, 0, HIGHEST)).toBeCloseTo(highest, 4);
    },
  );

  it("adds a fixed shift on top of the random one", () => {
    // The tab is the button's file 300 cents up: 2^(300/1200)
    expect(variedRate(60, 300, MIDDLE)).toBeCloseTo(1.1892, 4);
    // 300 - 60 and 300 + 60 cents
    expect(variedRate(60, 300, LOWEST)).toBeCloseTo(1.1487, 4);
    expect(variedRate(60, 300, HIGHEST)).toBeCloseTo(1.2311, 4);
  });

  it("keeps jingles tighter than taps, and taps tighter than work", () => {
    expect(VARIATION.tonal.cents).toBeLessThan(VARIATION.ui.cents);
    expect(VARIATION.ui.cents).toBeLessThan(VARIATION.tap.cents);
    expect(VARIATION.tap.cents).toBeLessThan(VARIATION.work.cents);
    expect(VARIATION.work.cents).toBeLessThan(VARIATION.whoosh.cents);
  });
});

describe("variedVolume", () => {
  it("varies the level by 12% either side", () => {
    // 0.25 * 0.88 and 0.25 * 1.12
    expect(variedVolume(0.25, 0.12, 1, LOWEST)).toBeCloseTo(0.22, 6);
    expect(variedVolume(0.25, 0.12, 1, MIDDLE)).toBeCloseTo(0.25, 6);
    expect(variedVolume(0.25, 0.12, 1, HIGHEST)).toBeCloseTo(0.28, 6);
  });

  it("gives every class but the steady one that 12%", () => {
    const { steady, ...varied } = VARIATION;

    expect(steady.gainJitter).toBe(0);
    Object.values(varied).forEach(({ gainJitter }) => {
      expect(gainJitter).toBe(0.12);
    });
  });

  it("scales a stem that sits back", () => {
    // 0.2 * 0.7
    expect(variedVolume(0.2, 0.12, 0.7, MIDDLE)).toBeCloseTo(0.14, 6);
  });

  it("never passes full volume", () => {
    expect(variedVolume(0.95, 0.12, 1, HIGHEST)).toBe(1);
  });

  it("leaves a steady cue at its own level", () => {
    const { gainJitter } = VARIATION.steady;

    expect(variedVolume(0.12, gainJitter, 1, LOWEST)).toBe(0.12);
    expect(variedVolume(0.12, gainJitter, 1, HIGHEST)).toBe(0.12);
  });
});

describe("throttles", () => {
  it("repeats most cues after 60ms, refusals and jingles after 250ms", () => {
    expect(VARIATION.tap.throttleMs).toBe(60);
    expect(VARIATION.work.throttleMs).toBe(60);
    expect(VARIATION.refuse.throttleMs).toBe(250);
    expect(VARIATION.tonal.throttleMs).toBe(250);
  });

  it("drops a repeat of the same cue inside its window", () => {
    const throttle = createThrottle();

    expect(throttle("harvest", 60, 1000)).toBe(true);
    expect(throttle("harvest", 60, 1059)).toBe(false);
    expect(throttle("harvest", 60, 1060)).toBe(true);
  });

  it("measures from the last play, not from a dropped repeat", () => {
    const throttle = createThrottle();

    expect(throttle("refuse", 250, 0)).toBe(true);
    expect(throttle("refuse", 250, 200)).toBe(false);
    expect(throttle("refuse", 250, 250)).toBe(true);
  });

  it("drops a second call held back to the same start", () => {
    const throttle = createThrottle();

    // A press at 0 holds both calls back to 90: 5 + 85 and 66 + 24
    expect(throttle("harvest", 60, 5 + 85)).toBe(true);
    expect(throttle("harvest", 60, 66 + 24)).toBe(false);
    // 150 is the first start a full window after 90
    expect(throttle("harvest", 60, 149)).toBe(false);
    expect(throttle("harvest", 60, 150)).toBe(true);
  });

  it("lets a different cue play in the same frame", () => {
    const throttle = createThrottle();

    expect(throttle("claim_reward", 250, 1000)).toBe(true);
    expect(throttle("sparkle", 250, 1000)).toBe(true);
  });
});

describe("TALLY_LADDER", () => {
  it("is a major pentatonic run up one octave", () => {
    expect(TALLY_LADDER).toEqual([0, 200, 400, 700, 900, 1200]);
  });

  it("ends an octave up", () => {
    expect(centsToRate(TALLY_LADDER[TALLY_LADDER.length - 1])).toBe(2);
  });

  it("steps further than any cue's pitch variation", () => {
    const widest = Math.max(
      ...Object.values(VARIATION).map(({ cents }) => cents),
    );

    TALLY_LADDER.slice(1).forEach((cents, index) => {
      expect(cents - TALLY_LADDER[index]).toBeGreaterThan(widest);
    });
  });
});

describe("one sound per gesture", () => {
  it("starts an outcome 90ms after the press", () => {
    expect(PRESS_LEAD_MS).toBe(90);
    expect(leadAfterPress(1000, 1000)).toBe(90);
    // The handler took 30ms to get to the sound
    expect(leadAfterPress(1000, 1030)).toBe(60);
  });

  it("does not delay a sound with no recent press", () => {
    expect(leadAfterPress(1000, 1090)).toBe(0);
    expect(leadAfterPress(1000, 5000)).toBe(0);
    expect(leadAfterPress(-Infinity, 1000)).toBe(0);
  });

  it("keeps a panel quiet for 150ms after a control sounded", () => {
    expect(PANEL_QUIET_MS).toBe(150);
    expect(isPanelQuiet(1000, 1149)).toBe(true);
    expect(isPanelQuiet(1000, 1150)).toBe(false);
    expect(isPanelQuiet(-Infinity, 1000)).toBe(false);
  });
});
