import { describe, expect, it } from "vite-plus/test";
import {
  MAX_USER_ZOOM,
  MIN_USER_ZOOM,
  PINCH_ZOOM_SENSITIVITY,
  ZOOM_EASE_MS,
  clampUserZoom,
  easeUserZoom,
  pinchClearedDeadZone,
  pinchUserZoom,
  wheelDeltaCssPx,
  wheelZoomTarget,
} from "./userZoom";

describe("clampUserZoom", () => {
  it("keeps a zoom inside the farm's 0.5..1 range by default", () => {
    expect(MIN_USER_ZOOM).toBe(0.5);
    expect(MAX_USER_ZOOM).toBe(1);
    expect(clampUserZoom(0.2)).toBe(0.5);
    expect(clampUserZoom(0.75)).toBe(0.75);
    expect(clampUserZoom(1.4)).toBe(1);
  });

  it("takes a narrower range", () => {
    expect(clampUserZoom(0.5, { min: 0.8, max: 1 })).toBe(0.8);
  });
});

describe("wheelZoomTarget", () => {
  it("zooms out multiplicatively on a positive delta", () => {
    // 1 * exp(-50 * 0.01) = exp(-0.5) = 0.6065...
    expect(
      wheelZoomTarget({
        from: 1,
        deltaCssPx: 50,
        sensitivity: PINCH_ZOOM_SENSITIVITY,
      }),
    ).toBeCloseTo(Math.exp(-0.5), 10);
  });

  it("zooms in on a negative delta, up to the max", () => {
    // 0.6 * exp(20 * 0.01) = 0.6 * 1.2214 = 0.7328
    expect(
      wheelZoomTarget({ from: 0.6, deltaCssPx: -20, sensitivity: 0.01 }),
    ).toBeCloseTo(0.6 * Math.exp(0.2), 10);
    expect(
      wheelZoomTarget({ from: 0.9, deltaCssPx: -500, sensitivity: 0.01 }),
    ).toBe(1);
  });

  it("clamps to the range it is given", () => {
    expect(
      wheelZoomTarget({
        from: 0.9,
        deltaCssPx: 500,
        sensitivity: 0.01,
        range: { min: 0.7, max: 1 },
      }),
    ).toBe(0.7);
  });
});

describe("easeUserZoom", () => {
  it("covers 63% of the way in one time constant", () => {
    // 1 + (0.5 - 1) * (1 - e^-1) = 1 - 0.5 * 0.632 = 0.684
    expect(easeUserZoom(1, 0.5, ZOOM_EASE_MS)).toBeCloseTo(
      1 - 0.5 * (1 - Math.exp(-1)),
      10,
    );
  });

  it("lands exactly on the target once within 0.002 of it", () => {
    expect(easeUserZoom(0.5015, 0.5, 16)).toBe(0.5);
  });

  it("does not move with no time passed", () => {
    expect(easeUserZoom(0.8, 0.5, 0)).toBe(0.8);
  });
});

describe("pinchClearedDeadZone", () => {
  it("only arms once the finger gap changes by the dead zone", () => {
    expect(pinchClearedDeadZone(200, 215, 16)).toBe(false);
    expect(pinchClearedDeadZone(200, 216, 16)).toBe(true);
    expect(pinchClearedDeadZone(200, 184, 16)).toBe(true);
  });
});

describe("pinchUserZoom", () => {
  it("scales the start zoom by the finger gap ratio", () => {
    // 0.9 * 150 / 200 = 0.675
    expect(
      pinchUserZoom({ startZoom: 0.9, startDistance: 200, distance: 150 }),
    ).toBeCloseTo(0.675, 10);
  });

  it("clamps to the range", () => {
    expect(
      pinchUserZoom({
        startZoom: 0.9,
        startDistance: 200,
        distance: 50,
        range: { min: 0.6, max: 1 },
      }),
    ).toBe(0.6);
    expect(
      pinchUserZoom({ startZoom: 0.9, startDistance: 100, distance: 300 }),
    ).toBe(1);
  });

  it("keeps the start zoom for a degenerate start gap", () => {
    expect(
      pinchUserZoom({ startZoom: 0.7, startDistance: 0, distance: 120 }),
    ).toBe(0.7);
  });
});

describe("wheelDeltaCssPx", () => {
  it("passes pixel deltas through", () => {
    expect(wheelDeltaCssPx(12, 0, 800)).toBe(12);
  });

  it("converts Firefox line deltas at 33 CSS px a line", () => {
    expect(wheelDeltaCssPx(3, 1, 800)).toBe(99);
  });

  it("converts page deltas to the page height", () => {
    expect(wheelDeltaCssPx(1, 2, 800)).toBe(800);
  });
});
