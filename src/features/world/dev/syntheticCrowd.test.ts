import { describe, expect, it } from "vite-plus/test";
import { tokenUriBuilder } from "lib/utils/tokenUriBuilder";
import {
  buildCrowd,
  buildOutfits,
  createRandom,
  parseCrowdOptions,
  stepCrowd,
  type CrowdOptions,
} from "./syntheticCrowd";

const BOUNDS = { x: 0, y: 0, width: 880, height: 512 };
const CENTRE = { x: 424, y: 312 };

const options = (overrides: Partial<CrowdOptions> = {}): CrowdOptions => ({
  ...parseCrowdOptions("?crowd=100")!,
  ...overrides,
});

describe("parseCrowdOptions", () => {
  it("is off without a crowd param", () => {
    expect(parseCrowdOptions("")).toBeUndefined();
    expect(parseCrowdOptions("?fixture=new")).toBeUndefined();
    expect(parseCrowdOptions("?crowd=0")).toBeUndefined();
    expect(parseCrowdOptions("?crowd=abc")).toBeUndefined();
  });

  it("reads every param", () => {
    expect(
      parseCrowdOptions(
        "?crowd=600&unique=0.25&moving=0.5&aura=0.1&pets=0.2&layout=cluster&seed=7&chat=2&factions=0.5&crowdScene=beach",
      ),
    ).toEqual({
      count: 600,
      unique: 0.25,
      moving: 0.5,
      aura: 0.1,
      pets: 0.2,
      factions: 0.5,
      chatPerSecond: 2,
      layout: "cluster",
      seed: 7,
      scene: "beach",
    });
  });

  it("defaults and clamps", () => {
    expect(parseCrowdOptions("?crowd=5000&unique=3&moving=-1")).toEqual({
      count: 2000,
      unique: 1,
      moving: 0,
      aura: 0,
      pets: 0,
      factions: 0.25,
      chatPerSecond: 0,
      layout: "spread",
      seed: 1,
      scene: undefined,
    });
  });

  it("caps the chat rate, so a huge one can't lock up the tab", () => {
    expect(parseCrowdOptions("?crowd=1&chat=1e308")?.chatPerSecond).toBe(100);
    expect(parseCrowdOptions("?crowd=1&chat=0.5")?.chatPerSecond).toBe(0.5);
  });
});

describe("buildOutfits", () => {
  it("makes the requested number of distinct outfits", () => {
    const outfits = buildOutfits({
      distinct: 50,
      aura: 0,
      random: createRandom(1),
    });

    expect(outfits).toHaveLength(50);
    expect(new Set(outfits.map((o) => tokenUriBuilder(o))).size).toBe(50);
    outfits.forEach((outfit) => {
      expect(outfit.body).toBeDefined();
      expect(outfit.shirt).toBeDefined();
      expect(outfit.pants).toBeDefined();
      expect(outfit.aura).toBeUndefined();
    });
  });

  it("puts an aura on the requested share of outfits", () => {
    const outfits = buildOutfits({
      distinct: 20,
      aura: 0.25,
      random: createRandom(1),
    });

    // 20 outfits x 0.25 = 5 with an aura
    expect(outfits.filter((o) => o.aura).length).toBe(5);
  });

  it("is deterministic for a seed", () => {
    const a = buildOutfits({
      distinct: 10,
      aura: 0.1,
      random: createRandom(3),
    });
    const b = buildOutfits({
      distinct: 10,
      aura: 0.1,
      random: createRandom(3),
    });
    expect(a).toEqual(b);
  });
});

describe("buildCrowd", () => {
  it("shares outfits by the unique ratio", () => {
    const crowd = buildCrowd({
      options: options({ count: 100, unique: 0.1 }),
      bounds: BOUNDS,
      centre: CENTRE,
    });

    expect(crowd).toHaveLength(100);
    // 100 players x 0.1 = 10 distinct outfits
    expect(new Set(crowd.map((c) => tokenUriBuilder(c.clothing))).size).toBe(
      10,
    );
  });

  it("keeps every player inside the bounds and counts movers and pets", () => {
    const crowd = buildCrowd({
      options: options({ count: 200, moving: 0.5, pets: 0.2 }),
      bounds: BOUNDS,
      centre: CENTRE,
    });

    crowd.forEach((c) => {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x).toBeLessThanOrEqual(880);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeLessThanOrEqual(512);
    });
    // 200 x 0.5 = 100 movers, 200 x 0.2 = 40 pets
    expect(crowd.filter((c) => c.moving).length).toBe(100);
    expect(crowd.filter((c) => c.pet).length).toBe(40);
  });

  it("clusters around the centre", () => {
    const crowd = buildCrowd({
      options: options({ count: 300, layout: "cluster" }),
      bounds: BOUNDS,
      centre: CENTRE,
    });
    const meanX = crowd.reduce((sum, c) => sum + c.x, 0) / crowd.length;
    const meanY = crowd.reduce((sum, c) => sum + c.y, 0) / crowd.length;

    expect(Math.abs(meanX - CENTRE.x)).toBeLessThan(10);
    expect(Math.abs(meanY - CENTRE.y)).toBeLessThan(10);
    crowd.forEach((c) => {
      expect(Math.hypot(c.x - CENTRE.x, c.y - CENTRE.y)).toBeLessThan(200);
    });
  });
});

describe("stepCrowd", () => {
  it("walks movers at walking speed and leaves the rest still", () => {
    const crowd = buildCrowd({
      options: options({ count: 20, moving: 0.5 }),
      bounds: BOUNDS,
      centre: CENTRE,
    });
    crowd.forEach((c) => (c.pauseMs = 0));
    const before = crowd.map((c) => ({ x: c.x, y: c.y }));

    stepCrowd({
      crowd,
      dtMs: 100,
      speed: 50,
      bounds: BOUNDS,
      centre: CENTRE,
      layout: "spread",
      random: createRandom(2),
    });

    crowd.forEach((c, i) => {
      const moved = Math.hypot(c.x - before[i].x, c.y - before[i].y);
      // 50 px/s x 0.1 s = 5 px, or less when the target was closer
      expect(moved).toBeLessThanOrEqual(5.0001);
      if (!c.moving) expect(moved).toBe(0);
    });
    expect(
      crowd.filter(
        (c, i) => Math.hypot(c.x - before[i].x, c.y - before[i].y) > 0,
      ).length,
    ).toBeGreaterThan(0);
  });

  it("stays inside the bounds over a long walk", () => {
    const crowd = buildCrowd({
      options: options({ count: 30, moving: 1 }),
      bounds: BOUNDS,
      centre: CENTRE,
    });
    const random = createRandom(5);
    for (let i = 0; i < 2000; i++) {
      stepCrowd({
        crowd,
        dtMs: 100,
        speed: 50,
        bounds: BOUNDS,
        centre: CENTRE,
        layout: "spread",
        random,
      });
    }
    crowd.forEach((c) => {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x).toBeLessThanOrEqual(880);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeLessThanOrEqual(512);
    });
  });
});
