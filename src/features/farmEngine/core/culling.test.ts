import { overlaps, type Cullable } from "./culling";

const object = (fields: Partial<Cullable>) =>
  ({
    x: 0,
    y: 0,
    width: 16,
    height: 16,
    originX: 0.5,
    originY: 0.5,
    _scaleX: 1,
    _scaleY: 1,
    _rotation: 0,
    ...fields,
  }) as Cullable;

// The view rectangle used throughout: x 0..100, y 0..100.
const inView = (fields: Partial<Cullable>) =>
  overlaps(object(fields), 0, 0, 100, 100);

describe("culling overlaps", () => {
  it("keeps an object inside the view", () => {
    expect(inView({ x: 50, y: 50 })).toBe(true);
  });

  it("keeps an object whose origin is off screen but whose art reaches in", () => {
    // A tall building anchored at its base, 20 px below the view: its 64 px
    // of art (origin at the bottom) reach 44 px into the view.
    expect(
      inView({ x: 50, y: 120, height: 64, originX: 0.5, originY: 1 }),
    ).toBe(true);
  });

  it("culls an object entirely past each edge", () => {
    expect(inView({ x: -9, y: 50 })).toBe(false); // right edge at -1
    expect(inView({ x: 109, y: 50 })).toBe(false);
    expect(inView({ x: 50, y: -9 })).toBe(false);
    expect(inView({ x: 50, y: 109 })).toBe(false);
  });

  it("keeps an object exactly touching an edge", () => {
    expect(inView({ x: -8, y: 50 })).toBe(true); // right edge at 0
  });

  it("applies scale to the size", () => {
    // 16 px at scale 3 is 48 px wide, centred at -20: right edge at 4.
    expect(inView({ x: -20, y: 50, _scaleX: 3 })).toBe(true);
    expect(inView({ x: -20, y: 50 })).toBe(false);
  });

  it("mirrors the origin for a flipped (negative) scale", () => {
    // Origin at the left edge, so the art runs right from x... unless the
    // scale is negative, when it runs left.
    const base = { x: -4, y: 50, originX: 0 };
    expect(inView(base)).toBe(true);
    expect(inView({ ...base, _scaleX: -1 })).toBe(false);
  });

  it("tests a rotated object by a circle that holds any angle", () => {
    // A 64 px-long bar at origin (0, 0.5) pointing left at -32 px
    // would reach back into the view once rotated by 180 degrees.
    expect(
      inView({ x: 30, y: 50, width: 64, originX: 1, _rotation: Math.PI }),
    ).toBe(true);
    expect(
      inView({ x: -100, y: 50, width: 64, originX: 1, _rotation: Math.PI }),
    ).toBe(false);
  });
});
