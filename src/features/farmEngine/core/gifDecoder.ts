/**
 * A small GIF decoder: every frame, fully composited, as RGBA.
 *
 * Buds are GIFs [lib/buds/types.ts getBudImage]. WebCodecs' ImageDecoder
 * would decode them, but WebKit's loses their transparency, so on iOS every
 * bud fell back to its still first frame: no movement, and no aura where the
 * aura only shows in later frames (player report). GIF is simple enough to
 * decode in script, the same way on every browser.
 *
 * Pure (no DOM), for the tests.
 */

export type GifFrame = {
  /** The whole canvas after this frame is drawn, RGBA, row-major. */
  rgba: Uint8ClampedArray<ArrayBuffer>;
  /** How long the frame shows, in ms (0 when the file gives none). */
  delayMs: number;
};

export type DecodedGif = {
  width: number;
  height: number;
  frames: GifFrame[];
};

const readPalette = (bytes: Uint8Array, at: number, size: number) =>
  bytes.subarray(at, at + size * 3);

/** Concatenate the image's data sub-blocks; returns the bytes and next pos. */
function readSubBlocks(bytes: Uint8Array, at: number) {
  let length = 0;
  let pos = at;
  while (pos < bytes.length && bytes[pos] !== 0) {
    length += bytes[pos];
    pos += bytes[pos] + 1;
  }
  const data = new Uint8Array(length);
  let out = 0;
  pos = at;
  while (pos < bytes.length && bytes[pos] !== 0) {
    const size = bytes[pos];
    data.set(bytes.subarray(pos + 1, pos + 1 + size), out);
    out += size;
    pos += size + 1;
  }
  return { data, next: pos + 1 };
}

/** GIF's variable-width LZW, into `pixelCount` palette indices. */
function lzwDecode(minCodeSize: number, data: Uint8Array, pixelCount: number) {
  const output = new Uint8Array(pixelCount);
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  const prefix = new Int16Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4097);

  let codeSize = minCodeSize + 1;
  let codeMask = (1 << codeSize) - 1;
  let available = clear + 2;
  let previous = -1;
  let first = 0;
  let bits = 0;
  let datum = 0;
  let out = 0;

  for (let code = 0; code < clear; code++) suffix[code] = code;

  let index = 0;
  while (out < pixelCount) {
    if (bits < codeSize) {
      if (index >= data.length) break;
      datum |= data[index++] << bits;
      bits += 8;
      continue;
    }
    const code = datum & codeMask;
    datum >>= codeSize;
    bits -= codeSize;

    if (code === clear) {
      codeSize = minCodeSize + 1;
      codeMask = (1 << codeSize) - 1;
      available = clear + 2;
      previous = -1;
      continue;
    }
    if (code === end) break;

    if (previous === -1) {
      output[out++] = suffix[code];
      previous = code;
      first = code;
      continue;
    }

    let top = 0;
    let current = code;
    if (code >= available) {
      // KwKwK: the code being defined right now.
      stack[top++] = first;
      current = previous;
    }
    while (current >= clear) {
      stack[top++] = suffix[current];
      current = prefix[current];
    }
    first = suffix[current];
    stack[top++] = first;

    if (available < 4096) {
      prefix[available] = previous;
      suffix[available] = first;
      available++;
      if ((available & codeMask) === 0 && available < 4096) {
        codeSize++;
        codeMask = (1 << codeSize) - 1;
      }
    }
    previous = code;

    while (top > 0 && out < pixelCount) output[out++] = stack[--top];
  }
  return output;
}

/** Row order of an interlaced image: passes from rows 0, 4, 2, 1. */
function interlacedRows(height: number) {
  const rows: number[] = [];
  for (const [start, stepBy] of [
    [0, 8],
    [4, 8],
    [2, 4],
    [1, 2],
  ]) {
    for (let row = start; row < height; row += stepBy) rows.push(row);
  }
  return rows;
}

/**
 * Decode a GIF. Returns undefined for data that isn't a GIF or is cut short
 * before its first frame.
 */
export function decodeGif(buffer: ArrayBuffer): DecodedGif | undefined {
  const bytes = new Uint8Array(buffer);
  const signature = String.fromCharCode(...bytes.subarray(0, 6));
  if (signature !== "GIF87a" && signature !== "GIF89a") return undefined;

  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  if (!width || !height) return undefined;
  const packed = bytes[10];
  let pos = 13;
  let globalPalette: Uint8Array | undefined;
  if (packed & 0x80) {
    const size = 1 << ((packed & 0x07) + 1);
    globalPalette = readPalette(bytes, pos, size);
    pos += size * 3;
  }

  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames: GifFrame[] = [];
  let delayMs = 0;
  let transparent = -1;
  let disposal = 0;

  while (pos < bytes.length) {
    const block = bytes[pos++];

    if (block === 0x3b) break; // trailer

    if (block === 0x21) {
      const label = bytes[pos++];
      if (label === 0xf9) {
        // Graphic control extension: delay, transparency, disposal.
        const flags = bytes[pos + 1];
        delayMs = (bytes[pos + 2] | (bytes[pos + 3] << 8)) * 10;
        transparent = flags & 0x01 ? bytes[pos + 4] : -1;
        disposal = (flags >> 2) & 0x07;
      }
      pos = readSubBlocks(bytes, pos).next;
      continue;
    }

    if (block !== 0x2c) break; // unknown block: stop with what we have

    const left = bytes[pos] | (bytes[pos + 1] << 8);
    const top = bytes[pos + 2] | (bytes[pos + 3] << 8);
    const frameWidth = bytes[pos + 4] | (bytes[pos + 5] << 8);
    const frameHeight = bytes[pos + 6] | (bytes[pos + 7] << 8);
    const flags = bytes[pos + 8];
    pos += 9;
    let palette = globalPalette;
    if (flags & 0x80) {
      const size = 1 << ((flags & 0x07) + 1);
      palette = readPalette(bytes, pos, size);
      pos += size * 3;
    }
    const minCodeSize = bytes[pos++];
    const { data, next } = readSubBlocks(bytes, pos);
    pos = next;
    if (!palette || minCodeSize < 1 || minCodeSize > 11) break;

    const indices = lzwDecode(minCodeSize, data, frameWidth * frameHeight);
    const rows =
      flags & 0x40
        ? interlacedRows(frameHeight)
        : Array.from({ length: frameHeight }, (_, row) => row);

    // Disposal 3 restores the canvas as it was before this frame.
    const before = disposal === 3 ? canvas.slice() : undefined;

    rows.forEach((row, sourceRow) => {
      const y = top + row;
      if (y >= height) return;
      for (let column = 0; column < frameWidth; column++) {
        const x = left + column;
        if (x >= width) continue;
        const index = indices[sourceRow * frameWidth + column];
        if (index === transparent) continue;
        const target = (y * width + x) * 4;
        canvas[target] = palette![index * 3];
        canvas[target + 1] = palette![index * 3 + 1];
        canvas[target + 2] = palette![index * 3 + 2];
        canvas[target + 3] = 255;
      }
    });

    frames.push({ rgba: canvas.slice(), delayMs });

    if (disposal === 2) {
      // Restore to background: browsers clear the frame's rect.
      for (let y = top; y < Math.min(height, top + frameHeight); y++) {
        const start = (y * width + left) * 4;
        const stop = (y * width + Math.min(width, left + frameWidth)) * 4;
        canvas.fill(0, start, stop);
      }
    } else if (before) {
      canvas.set(before);
    }
    delayMs = 0;
    transparent = -1;
    disposal = 0;
  }

  return frames.length ? { width, height, frames } : undefined;
}
