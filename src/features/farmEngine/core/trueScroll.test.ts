import { describe, expect, it } from "vite-plus/test";
import { snapToDeviceGrid } from "./trueScroll";

describe("snapToDeviceGrid", () => {
  it("rounds a scroll to the nearest whole buffer pixel", () => {
    // zoom 8: 10.06 world px = 80.48 buffer px -> 80 -> 10
    expect(snapToDeviceGrid(10.06, 8)).toBe(10);
    // 10.07 * 8 = 80.56 -> 81 -> 10.125
    expect(snapToDeviceGrid(10.07, 8)).toBe(10.125);
  });

  it("snaps to fractional world units at fractional zoom", () => {
    // zoom 5.25: 3.1 * 5.25 = 16.275 -> 16 -> 16 / 5.25
    expect(snapToDeviceGrid(3.1, 5.25)).toBeCloseTo(16 / 5.25, 10);
  });

  it("leaves values already on the grid alone", () => {
    expect(snapToDeviceGrid(12.5, 4)).toBe(12.5);
  });
});
