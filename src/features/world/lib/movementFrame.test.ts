import { describe, expect, it } from "vite-plus/test";
import {
  decodeMovementFrame,
  encodeMovementFrame,
  MOVEMENT_ENTRY_BYTES,
  MOVEMENT_FRAME_VERSION,
  quantisePosition,
} from "./movementFrame";

/**
 * The byte layout is shared with the server, whose own test asserts the SAME
 * bytes for the same fixture. Change both or neither.
 */
const FIXTURE_ENTRIES = [
  { pid: 1, x: 0, y: 0 },
  { pid: 513, x: 300, y: -2 },
  { pid: 65535, x: 32767, y: -32768 },
];

// prettier-ignore
const FIXTURE_BYTES = [
  1, // format version
  1, 0, 0, 0, 0, 0, // pid 1, x 0, y 0
  1, 2, 44, 1, 254, 255, // pid 513, x 300, y -2
  255, 255, 255, 127, 0, 128, // pid 65535, x 32767, y -32768
];

describe("movementFrame", () => {
  it("encodes the shared fixture to the agreed bytes", () => {
    const bytes = encodeMovementFrame(FIXTURE_ENTRIES);

    expect(Array.from(bytes)).toEqual(FIXTURE_BYTES);
    expect(bytes.length).toBe(1 + 3 * MOVEMENT_ENTRY_BYTES);
    expect(MOVEMENT_FRAME_VERSION).toBe(1);
    expect(MOVEMENT_ENTRY_BYTES).toBe(6);
  });

  it("decodes the agreed bytes back to the fixture", () => {
    const seen: { pid: number; x: number; y: number }[] = [];
    const count = decodeMovementFrame(
      Uint8Array.from(FIXTURE_BYTES),
      (pid, x, y) => seen.push({ pid, x, y }),
    );

    expect(count).toBe(3);
    expect(seen).toEqual(FIXTURE_ENTRIES);
  });

  it("encodes an empty frame as just the version byte", () => {
    expect(Array.from(encodeMovementFrame([]))).toEqual([1]);
  });

  it("rounds and clamps positions to 16-bit integers", () => {
    const bytes = encodeMovementFrame([
      { pid: 7, x: 12.6, y: -0.4 },
      { pid: 8, x: 40000, y: -40000 },
      { pid: 9, x: Number.NaN, y: 2.5 },
    ]);
    const seen: number[][] = [];
    decodeMovementFrame(bytes, (pid, x, y) => seen.push([pid, x, y]));

    expect(seen).toEqual([
      [7, 13, 0],
      [8, 32767, -32768],
      [9, 0, 3],
    ]);
  });

  it("ignores frames of another version and trailing partial entries", () => {
    const other = Uint8Array.from([2, 1, 0, 0, 0, 0, 0]);
    expect(decodeMovementFrame(other, () => undefined)).toBe(0);

    const truncated = Uint8Array.from(FIXTURE_BYTES.slice(0, 10));
    const seen: number[] = [];
    expect(decodeMovementFrame(truncated, (pid) => seen.push(pid))).toBe(1);
    expect(seen).toEqual([1]);
  });

  it("reads a byte view that does not start at offset 0", () => {
    const backing = new Uint8Array(4 + FIXTURE_BYTES.length);
    backing.set(FIXTURE_BYTES, 4);
    const view = backing.subarray(4);
    const seen: number[] = [];
    decodeMovementFrame(view, (pid) => seen.push(pid));
    expect(seen).toEqual([1, 513, 65535]);
  });

  it("quantises a position the way the frame stores it", () => {
    expect(quantisePosition(10.5)).toBe(11);
    expect(quantisePosition(-10.5)).toBe(-10);
    expect(quantisePosition(99999)).toBe(32767);
    expect(quantisePosition(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
