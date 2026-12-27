import { describe, expect, it } from "vite-plus/test";
import {
  WORLD_MIN_USER_ZOOM,
  WORLD_WHEEL_ZOOM_SENSITIVITY,
  effectiveWorldUserZoom,
  nightLightRadius,
  worldUserZoomRange,
} from "./worldZoom";

describe("worldUserZoomRange", () => {
  it("allows zooming out to half on a map much bigger than the view", () => {
    // 1440 x 900 CSS at 4 CSS px per art px, half zoom: 720 x 450 art px
    // visible, inside a 1600 x 1600 map.
    expect(
      worldUserZoomRange({
        cssWidth: 1440,
        cssHeight: 900,
        worldScale: 4,
        mapWidth: 1600,
        mapHeight: 1600,
      }),
    ).toEqual({ min: WORLD_MIN_USER_ZOOM, max: 1 });
    expect(WORLD_MIN_USER_ZOOM).toBe(0.5);
  });

  it("stops zooming out before the view outgrows the map's width", () => {
    // Visible width at zoom u: 1440 / (4u) <= 600 -> u >= 1440 / 2400 = 0.6
    expect(
      worldUserZoomRange({
        cssWidth: 1440,
        cssHeight: 900,
        worldScale: 4,
        mapWidth: 600,
        mapHeight: 1600,
      }),
    ).toEqual({ min: 0.6, max: 1 });
  });

  it("stops zooming out before the view outgrows the map's height", () => {
    // Phone 390 x 844 at 3: 844 / (3u) <= 400 -> u >= 844 / 1200 = 0.7033
    const { min } = worldUserZoomRange({
      cssWidth: 390,
      cssHeight: 844,
      worldScale: 3,
      mapWidth: 1600,
      mapHeight: 400,
    });
    expect(min).toBeCloseTo(844 / 1200, 10);
  });

  it("allows no zoom out when the map already fits the view", () => {
    // 1440 / 4 = 360 art px visible at zoom 1, map only 320 wide.
    expect(
      worldUserZoomRange({
        cssWidth: 1440,
        cssHeight: 900,
        worldScale: 4,
        mapWidth: 320,
        mapHeight: 320,
      }),
    ).toEqual({ min: 1, max: 1 });
  });
});

describe("effectiveWorldUserZoom", () => {
  it("clamps the remembered zoom to this scene's range", () => {
    expect(effectiveWorldUserZoom(0.5, { min: 0.7, max: 1 })).toBe(0.7);
    expect(effectiveWorldUserZoom(0.8, { min: 0.5, max: 1 })).toBe(0.8);
  });

  it("is 1 where zoom is turned off", () => {
    expect(effectiveWorldUserZoom(0.5, { min: 0.5, max: 1 }, false)).toBe(1);
  });
});

describe("WORLD_WHEEL_ZOOM_SENSITIVITY", () => {
  it("takes about three mouse-wheel notches to reach half zoom", () => {
    // A Chrome notch is 100 CSS px: exp(-100 * s) per notch.
    const perNotch = Math.exp(-100 * WORLD_WHEEL_ZOOM_SENSITIVITY);
    expect(perNotch ** 2).toBeGreaterThan(0.5);
    expect(perNotch ** 3).toBeLessThanOrEqual(0.5);
  });
});

describe("nightLightRadius", () => {
  it("is half the short side on a small screen, whatever the DPR", () => {
    // 375 x 812 CSS: min(375 * 0.5, 500) / 375 = 0.5
    expect(
      nightLightRadius({ cssWidth: 375, cssHeight: 812, userZoom: 1 }),
    ).toBe(0.5);
  });

  it("caps the radius at 500 CSS px on a big screen", () => {
    // 2560 x 1440 CSS: min(720, 500) / 1440 = 0.3472...
    expect(
      nightLightRadius({ cssWidth: 2560, cssHeight: 1440, userZoom: 1 }),
    ).toBeCloseTo(500 / 1440);
  });

  it("shrinks with the player's zoom so it covers the same world", () => {
    // 1440 x 900 CSS: min(450, 500) / 900 = 0.5, then x 0.5
    expect(
      nightLightRadius({ cssWidth: 1440, cssHeight: 900, userZoom: 0.5 }),
    ).toBe(0.25);
  });
});
