import { describe, expect, it } from "vite-plus/test";
import {
  DUCK_ATTACK_S,
  DUCK_DEPTH,
  DUCK_RELEASE_TAU_S,
  duckDepthAt,
  duckLevelAt,
  duckMusic,
  endMusicFade,
  fadeLevelAt,
  fadeOutMusic,
  nextDuck,
} from "./musicDuck";

describe("duckLevelAt", () => {
  it("is not ducked when there has been no duck", () => {
    expect(duckLevelAt(undefined, 10)).toBe(1);
  });

  it("ramps down in a straight line over the attack", () => {
    const duck = nextDuck(undefined, 10, 0.2, 1);

    expect(DUCK_ATTACK_S).toBe(0.08);
    expect(duckLevelAt(duck, 10)).toBe(1);
    // Half way through 0.08s, half way from 1 to 0.2
    expect(duckLevelAt(duck, 10.04)).toBeCloseTo(0.6, 6);
    expect(duckLevelAt(duck, 10.08)).toBeCloseTo(0.2, 6);
  });

  it("holds at the depth until the release", () => {
    const duck = nextDuck(undefined, 10, 0.2, 1);

    // Attack 0.08s + hold 1s
    expect(duck.releaseAt).toBeCloseTo(11.08, 6);
    expect(duckLevelAt(duck, 10.5)).toBe(0.2);
    expect(duckLevelAt(duck, 11.08)).toBe(0.2);
  });

  it("is about 95% of the way back 1.1s after the release", () => {
    const duck = nextDuck(undefined, 10, 0.2, 1);

    expect(DUCK_RELEASE_TAU_S).toBeCloseTo(1.1 / 3, 6);
    // 1 - 0.8 * e^-3 = 0.9602
    expect(duckLevelAt(duck, 11.08 + 1.1)).toBeCloseTo(0.9602, 4);
    // One time constant: 1 - 0.8 * e^-1 = 0.7057
    expect(duckLevelAt(duck, 11.08 + 1.1 / 3)).toBeCloseTo(0.7057, 4);
    expect(duckLevelAt(duck, 60)).toBeCloseTo(1, 6);
  });
});

describe("nextDuck", () => {
  it("drops a fanfare further than a hero sound", () => {
    expect(DUCK_DEPTH.fanfare).toBe(0.2);
    expect(DUCK_DEPTH.hero).toBe(0.55);
  });

  it("goes deeper when a bigger sound lands on a running duck", () => {
    const hero = nextDuck(undefined, 10, 0.55, 0.4);
    const fanfare = nextDuck(hero, 10.2, 0.2, 2);

    expect(fanfare.from).toBe(0.55);
    expect(fanfare.depth).toBe(0.2);
    expect(duckLevelAt(fanfare, 10.2 + DUCK_ATTACK_S)).toBeCloseTo(0.2, 6);
  });

  it("never lifts the music when a smaller sound lands on a deep duck", () => {
    const fanfare = nextDuck(undefined, 10, 0.2, 2);
    const hero = nextDuck(fanfare, 11, 0.55, 0.4);

    expect(hero.from).toBe(0.2);
    expect(hero.depth).toBe(0.2);
    expect(duckLevelAt(hero, 11.04)).toBe(0.2);
    // Still the fanfare's release: 10 + 0.08 + 2
    expect(hero.releaseAt).toBeCloseTo(12.08, 6);
  });

  it("extends the hold but never shortens it", () => {
    const first = nextDuck(undefined, 10, 0.2, 1);
    const longer = nextDuck(first, 10.5, 0.2, 2);
    const shorter = nextDuck(first, 10.5, 0.2, 0.1);

    // 10.5 + 0.08 + 2
    expect(longer.releaseAt).toBeCloseTo(12.58, 6);
    expect(shorter.releaseAt).toBeCloseTo(first.releaseAt, 6);
  });

  it("starts from the modelled level when it lands mid-release", () => {
    const first = nextDuck(undefined, 10, 0.2, 1);
    // One time constant into the release the music is back to 0.7057
    const now = first.releaseAt + DUCK_RELEASE_TAU_S;
    const second = nextDuck(first, now, 0.55, 0.4);

    expect(second.from).toBeCloseTo(0.7057, 4);
    expect(second.depth).toBe(0.55);
  });

  it("holds where it is when it lands mid-release below the new depth", () => {
    const first = nextDuck(undefined, 10, 0.2, 1);
    // 0.1s into the release: 1 - 0.8 * e^(-0.1 / (1.1 / 3)) = 0.3910
    const second = nextDuck(first, first.releaseAt + 0.1, 0.55, 0.4);

    expect(second.from).toBeCloseTo(0.391, 3);
    expect(second.depth).toBe(second.from);
  });

  it("starts from the modelled level when it lands mid-attack", () => {
    const first = nextDuck(undefined, 10, 0.2, 1);
    const second = nextDuck(first, 10.04, 0.2, 1);

    expect(second.from).toBeCloseTo(0.6, 6);
    expect(duckLevelAt(second, 10.04 + DUCK_ATTACK_S)).toBeCloseTo(0.2, 6);
  });
});

describe("duckDepthAt", () => {
  it("keeps the full dip at full effects volume", () => {
    expect(duckDepthAt(0.2, 1)).toBeCloseTo(0.2, 6);
    expect(duckDepthAt(0.55, 1)).toBeCloseTo(0.55, 6);
  });

  it("does not dip under a sound that cannot be heard", () => {
    expect(duckDepthAt(0.2, 0)).toBe(1);
  });

  it("dips less for a quieter sound", () => {
    // Half of the 0.8 drop: 1 - 0.4
    expect(duckDepthAt(0.2, 0.5)).toBeCloseTo(0.6, 6);
    // A quarter of the 0.45 drop: 1 - 0.1125
    expect(duckDepthAt(0.55, 0.25)).toBeCloseTo(0.8875, 6);
  });

  it("treats a volume outside 0 to 1 as its nearest end", () => {
    expect(duckDepthAt(0.2, 2)).toBeCloseTo(0.2, 6);
    expect(duckDepthAt(0.2, -1)).toBe(1);
  });
});

describe("duckMusic", () => {
  it("does nothing before the music is set up", () => {
    expect(() => duckMusic(DUCK_DEPTH.fanfare, 1.8)).not.toThrow();
    expect(() => duckMusic(DUCK_DEPTH.hero, 0.4, 0.09)).not.toThrow();
  });
});

describe("fadeLevelAt", () => {
  it("goes out in a straight line over 0.8s and stays out", () => {
    const fade = { startAt: 10, from: 1 };

    expect(fadeLevelAt(fade, 10)).toBe(1);
    // A quarter of the way through 0.8s
    expect(fadeLevelAt(fade, 10.2)).toBeCloseTo(0.75, 6);
    expect(fadeLevelAt(fade, 10.8)).toBeCloseTo(0, 6);
    expect(fadeLevelAt(fade, 60)).toBe(0);
  });

  it("starts from where a dip had left the music", () => {
    // Half of 0.2
    expect(fadeLevelAt({ startAt: 10, from: 0.2 }, 10.4)).toBeCloseTo(0.1, 6);
  });
});

describe("fadeOutMusic", () => {
  it("takes no time when there is no music to fade", () => {
    expect(fadeOutMusic()).toBe(0);
    expect(() => endMusicFade()).not.toThrow();
  });
});
