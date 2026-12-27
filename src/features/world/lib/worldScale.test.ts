import { describe, expect, it } from "vite-plus/test";
import {
  centredViewportOffset,
  fittedWorldScale,
  worldScaleForViewport,
} from "./worldScale";

describe("worldScaleForViewport", () => {
  it("draws each art pixel at 3 CSS px on narrow viewports", () => {
    expect(worldScaleForViewport(375)).toBe(3);
    expect(worldScaleForViewport(499)).toBe(3);
  });

  it("draws each art pixel at 4 CSS px from 500 CSS px wide", () => {
    expect(worldScaleForViewport(500)).toBe(4);
    expect(worldScaleForViewport(1440)).toBe(4);
  });
});

describe("fittedWorldScale", () => {
  const kingdom = { mapWidth: 480, mapHeight: 384 };

  it("keeps the normal scale at phone and Full HD sizes", () => {
    expect(
      fittedWorldScale({ ...kingdom, cssWidth: 390, cssHeight: 844 }),
    ).toBe(3);
    expect(
      fittedWorldScale({ ...kingdom, cssWidth: 1920, cssHeight: 1080 }),
    ).toBe(4);
  });

  it("fills a larger desktop viewport when the map fits", () => {
    expect(
      fittedWorldScale({ ...kingdom, cssWidth: 2560, cssHeight: 1440 }),
    ).toBe(2560 / kingdom.mapWidth);
  });

  it("keeps at least the Full HD vertical view on ultrawide screens", () => {
    const zoom = fittedWorldScale({
      ...kingdom,
      cssWidth: 3440,
      cssHeight: 1440,
    });
    expect(1440 / zoom).toBe(1080 / 4);
  });

  it("fits by height when a taller display would otherwise letterbox", () => {
    expect(
      fittedWorldScale({ ...kingdom, cssWidth: 1920, cssHeight: 1600 }),
    ).toBe(1600 / kingdom.mapHeight);
  });

  it("keeps small rooms centred at their original scale", () => {
    expect(
      fittedWorldScale({
        cssWidth: 2560,
        cssHeight: 1440,
        mapWidth: 320,
        mapHeight: 320,
      }),
    ).toBe(4);
  });

  it("keeps the base scale for large maps that already cover the viewport", () => {
    expect(
      fittedWorldScale({
        cssWidth: 2560,
        cssHeight: 1440,
        mapWidth: 880,
        mapHeight: 512,
      }),
    ).toBe(4);
  });
});

describe("centredViewportOffset", () => {
  it("centres a map narrower than the canvas", () => {
    // Map 320 world px at zoom 8 = 2560 buffer px, canvas 2880 wide:
    // (2880 - 2560) / 2 = 160
    expect(
      centredViewportOffset({
        canvasWidth: 2880,
        canvasHeight: 1800,
        worldWidth: 320,
        worldHeight: 400,
        zoom: 8,
      }),
    ).toEqual({ x: 160, y: 0 });
  });

  it("never offsets a map larger than the canvas", () => {
    expect(
      centredViewportOffset({
        canvasWidth: 780,
        canvasHeight: 1688,
        worldWidth: 880,
        worldHeight: 512,
        zoom: 6,
      }),
    ).toEqual({ x: 0, y: 0 });
  });

  it("lands on whole buffer pixels", () => {
    // (1000 - 99 * 5) / 2 = 252.5 -> 252
    expect(
      centredViewportOffset({
        canvasWidth: 1000,
        canvasHeight: 1000,
        worldWidth: 99,
        worldHeight: 99,
        zoom: 5,
      }),
    ).toEqual({ x: 252, y: 252 });
  });
});
