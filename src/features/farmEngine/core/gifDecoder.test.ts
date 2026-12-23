import { describe, expect, it } from "vite-plus/test";
import { decodeGif } from "./gifDecoder";

const toBuffer = (bytes: number[]) => new Uint8Array(bytes).buffer;

/**
 * A GIF with uncompressed LZW data: each pixel its own code, with a clear
 * code every two pixels so the code size never grows past 3 bits. Palette:
 * 0 red, 1 green, 2 blue, 3 black.
 */
function buildGif(
  width: number,
  height: number,
  frames: {
    pixels: number[];
    delayCs: number;
    transparent?: number;
    disposal: number;
    rect?: { left: number; top: number; width: number; height: number };
  }[],
) {
  const bytes: number[] = [...Array.from("GIF89a", (c) => c.charCodeAt(0))];
  bytes.push(width & 0xff, width >> 8, height & 0xff, height >> 8);
  bytes.push(0x81, 0, 0); // global palette of 4 entries
  bytes.push(255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0);

  for (const frame of frames) {
    const rect = frame.rect ?? { left: 0, top: 0, width, height };
    const transparentFlag = frame.transparent === undefined ? 0 : 1;
    bytes.push(0x21, 0xf9, 4, (frame.disposal << 2) | transparentFlag);
    bytes.push(frame.delayCs & 0xff, frame.delayCs >> 8);
    bytes.push(frame.transparent ?? 0, 0);

    bytes.push(0x2c);
    for (const value of [rect.left, rect.top, rect.width, rect.height]) {
      bytes.push(value & 0xff, value >> 8);
    }
    bytes.push(0);

    const codes: number[] = [];
    frame.pixels.forEach((pixel, index) => {
      if (index % 2 === 0) codes.push(4); // clear
      codes.push(pixel);
    });
    codes.push(5); // end
    const data: number[] = [];
    let datum = 0;
    let bits = 0;
    for (const code of codes) {
      datum |= code << bits;
      bits += 3;
      while (bits >= 8) {
        data.push(datum & 0xff);
        datum >>= 8;
        bits -= 8;
      }
    }
    if (bits > 0) data.push(datum & 0xff);

    bytes.push(2); // min code size
    for (let at = 0; at < data.length; at += 255) {
      const chunk = data.slice(at, at + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return toBuffer(bytes);
}

const pixel = (rgba: Uint8ClampedArray, width: number, x: number, y: number) =>
  Array.from(rgba.slice((y * width + x) * 4, (y * width + x) * 4 + 4));

describe("decodeGif", () => {
  it("rejects data that isn't a GIF", () => {
    expect(decodeGif(toBuffer([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe(
      undefined,
    );
  });

  it("decodes each frame's pixels, transparency and delay", () => {
    const gif = buildGif(2, 2, [
      { pixels: [0, 3, 3, 1], transparent: 3, delayCs: 7, disposal: 1 },
      { pixels: [3, 2, 3, 3], transparent: 3, delayCs: 12, disposal: 1 },
    ]);

    const decoded = decodeGif(gif)!;

    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect(decoded.frames.map((frame) => frame.delayMs)).toEqual([70, 120]);
    const [first, second] = decoded.frames;
    expect(pixel(first.rgba, 2, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixel(first.rgba, 2, 1, 0)).toEqual([0, 0, 0, 0]);
    expect(pixel(first.rgba, 2, 1, 1)).toEqual([0, 255, 0, 255]);
    // Disposal 1 (keep): frame 2 draws over frame 1's pixels.
    expect(pixel(second.rgba, 2, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixel(second.rgba, 2, 1, 0)).toEqual([0, 0, 255, 255]);
    expect(pixel(second.rgba, 2, 1, 1)).toEqual([0, 255, 0, 255]);
  });

  it("clears a frame's rect before the next frame for disposal 2", () => {
    const gif = buildGif(2, 1, [
      { pixels: [0, 1], transparent: 3, delayCs: 7, disposal: 2 },
      { pixels: [3, 2], transparent: 3, delayCs: 7, disposal: 1 },
    ]);

    const [, second] = decodeGif(gif)!.frames;

    expect(pixel(second.rgba, 2, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(pixel(second.rgba, 2, 1, 0)).toEqual([0, 0, 255, 255]);
  });

  it("restores the previous canvas for disposal 3", () => {
    const gif = buildGif(2, 1, [
      { pixels: [0, 0], delayCs: 7, disposal: 1 },
      { pixels: [1, 1], delayCs: 7, disposal: 3 },
      {
        pixels: [2],
        transparent: 3,
        delayCs: 7,
        disposal: 1,
        rect: { left: 1, top: 0, width: 1, height: 1 },
      },
    ]);

    const [, second, third] = decodeGif(gif)!.frames;

    expect(pixel(second.rgba, 2, 0, 0)).toEqual([0, 255, 0, 255]);
    // Frame 2 is undone: frame 3 draws over frame 1.
    expect(pixel(third.rgba, 2, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixel(third.rgba, 2, 1, 0)).toEqual([0, 0, 255, 255]);
  });

  it("decodes compressed LZW written by a real encoder", () => {
    // 4x4, written by sharp/libvips: red (0,0), green (1,0) and (1,2),
    // blue (3,3), every other pixel transparent.
    const bytes = Uint8Array.from(
      atob(
        "R0lGODlhBAAEAIEAAExpcf8AAAAA/wD/ACH/C05FVFNDQVBFMi4wAwEAAAAh+QQFBwAAACwAAAAABAAEAAACBcyACadSADs=",
      ),
      (c) => c.charCodeAt(0),
    );

    const [frame] = decodeGif(bytes.buffer)!.frames;

    expect(pixel(frame.rgba, 4, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixel(frame.rgba, 4, 1, 0)).toEqual([0, 255, 0, 255]);
    expect(pixel(frame.rgba, 4, 1, 2)).toEqual([0, 255, 0, 255]);
    expect(pixel(frame.rgba, 4, 3, 3)).toEqual([0, 0, 255, 255]);
    expect(pixel(frame.rgba, 4, 2, 1)[3]).toBe(0);
  });
});
