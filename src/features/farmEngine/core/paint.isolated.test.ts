import { describe, expect, it, vi } from "vite-plus/test";
import { PAINT_RAMPS, paintPixels } from "./paint";

// Phaser needs a real canvas to load; recolouring pixels doesn't use it.
vi.mock("phaser", () => ({ default: {} }));

const FACE = [0x00, 0x95, 0xe9, 255];
const LIP = [0x12, 0x4e, 0x89, 255];

const image = (width: number, pixels: number[][]) =>
  ({
    data: new Uint8ClampedArray(pixels.flat()),
    width,
    height: pixels.length / width,
  }) as ImageData;

describe("paintPixels", () => {
  it("paints a tile's face the same shade with or without its lip", () => {
    const tile = image(2, [FACE, FACE, LIP, LIP]);
    const connectedTile = image(2, [FACE, FACE]);

    paintPixels(tile, "Red");
    paintPixels(connectedTile, "Red");

    // The lightest fill shade: #f7a5a0.
    expect(PAINT_RAMPS.Red[6]).toBe("#f7a5a0");
    expect(Array.from(tile.data.slice(0, 4))).toEqual([0xf7, 0xa5, 0xa0, 255]);
    expect(Array.from(connectedTile.data.slice(0, 4))).toEqual([
      0xf7, 0xa5, 0xa0, 255,
    ]);
  });
});
