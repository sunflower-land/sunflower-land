import { describe, expect, it } from "vite-plus/test";
import {
  type Area,
  inAnyArea,
  remoteFootprint,
  remoteInAnyArea,
} from "./hiddenAreas";

describe("remoteFootprint", () => {
  it("is the box the old remote-player body covered", () => {
    // The body was 16 x 20 at offset 0, on a 16 x 16 container with its
    // origin in the middle: 8 px left/up of the position, 12 px down.
    expect(remoteFootprint(100, 50)).toEqual({
      left: 92,
      top: 42,
      right: 108,
      bottom: 62,
    });
  });
});

describe("inAnyArea", () => {
  const clubHouse: Area = { left: 100, top: 100, right: 200, bottom: 150 };

  it("is true when the boxes overlap", () => {
    expect(
      inAnyArea({ left: 190, top: 140, right: 210, bottom: 160 }, [clubHouse]),
    ).toBe(true);
  });

  it("is false when the boxes only touch, like Arcade's overlap test", () => {
    expect(
      inAnyArea({ left: 200, top: 120, right: 210, bottom: 130 }, [clubHouse]),
    ).toBe(false);
    expect(
      inAnyArea({ left: 150, top: 80, right: 160, bottom: 100 }, [clubHouse]),
    ).toBe(false);
    expect(
      inAnyArea({ left: 90, top: 120, right: 100, bottom: 130 }, [clubHouse]),
    ).toBe(false);
    expect(
      inAnyArea({ left: 150, top: 150, right: 160, bottom: 170 }, [clubHouse]),
    ).toBe(false);
  });

  it("is false when the boxes are apart", () => {
    expect(
      inAnyArea({ left: 0, top: 0, right: 10, bottom: 10 }, [clubHouse]),
    ).toBe(false);
  });

  it("checks every area", () => {
    const other: Area = { left: 0, top: 0, right: 20, bottom: 20 };
    expect(
      inAnyArea({ left: 5, top: 5, right: 6, bottom: 6 }, [clubHouse, other]),
    ).toBe(true);
  });

  it("is false with no areas", () => {
    expect(inAnyArea({ left: 0, top: 0, right: 1, bottom: 1 }, [])).toBe(false);
  });
});

describe("remoteInAnyArea", () => {
  it("tests a remote player's footprint without building it", () => {
    const areas: Area[] = [{ left: 100, top: 100, right: 200, bottom: 150 }];
    // Footprint of (95, 90) is 87..103 x 82..102: overlaps by 3 x 2.
    expect(remoteInAnyArea(95, 90, areas)).toBe(true);
    // Footprint of (92, 90) ends at x 100: only touches.
    expect(remoteInAnyArea(92, 90, areas)).toBe(false);
    // Footprint of (150, 80) ends at y 100: only touches.
    expect(remoteInAnyArea(150, 80, areas)).toBe(false);
    // Footprint of (150, 158) starts at y 150: only touches.
    expect(remoteInAnyArea(150, 158, areas)).toBe(false);
    for (const [x, y] of [
      [95, 90],
      [92, 90],
      [150, 80],
      [150, 158],
      [150, 120],
    ]) {
      expect(remoteInAnyArea(x, y, areas)).toBe(
        inAnyArea(remoteFootprint(x, y), areas),
      );
    }
  });
});
