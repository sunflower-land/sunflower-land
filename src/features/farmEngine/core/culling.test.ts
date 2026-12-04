import type Phaser from "phaser";
import {
  installCameraCulling,
  overlaps,
  RETEST_FRAMES,
  type Cullable,
} from "./culling";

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

describe("installCameraCulling", () => {
  type Child = Cullable & { willRender: () => boolean };
  const child = (fields: Partial<Cullable>) =>
    ({
      ...object(fields),
      type: "Image",
      scrollFactorX: 1,
      scrollFactorY: 1,
      willRender: () => true,
    }) as unknown as Child;

  const setup = () => {
    const camera = {
      worldView: {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        right: 100,
        bottom: 100,
      },
    };
    const cameras = {} as {
      getVisibleChildren: (children: Child[], camera: unknown) => Child[];
    };
    installCameraCulling({ cameras } as unknown as Phaser.Scene);
    const draw = (children: Child[]) => [
      ...cameras.getVisibleChildren(children, camera),
    ];
    const moveCamera = (x: number) => {
      camera.worldView = { ...camera.worldView, x, right: x + 100 };
    };
    return { draw, moveCamera };
  };

  it("leaves out objects off screen and keeps those on it", () => {
    const { draw } = setup();
    const near = child({ x: 50, y: 50 });
    const far = child({ x: 500, y: 50 });
    expect(draw([near, far])).toEqual([near]);
  });

  it("keeps objects of other types and parallax objects whatever their position", () => {
    const { draw } = setup();
    const container = { ...child({ x: 500 }), type: "Container" } as Child;
    const parallax = { ...child({ x: 500 }), scrollFactorX: 0.5 } as Child;
    expect(draw([container, parallax])).toEqual([container, parallax]);
  });

  it("re-tests everything on the frame the camera moves", () => {
    const { draw, moveCamera } = setup();
    const far = child({ x: 500, y: 50 });
    expect(draw([far])).toEqual([]);
    moveCamera(450);
    expect(draw([far])).toEqual([far]);
  });

  it("finds an object that moved into view on its own within RETEST_FRAMES frames", () => {
    const { draw } = setup();
    const walker = child({ x: 500, y: 50 });
    const list = [walker];
    expect(draw(list)).toEqual([]);
    walker.x = 50;
    const seen: boolean[] = [];
    for (let i = 0; i < RETEST_FRAMES; i++) seen.push(draw(list).length > 0);
    expect(seen).toContain(true);
    // And from then on it stays drawn.
    expect(draw(list)).toEqual([walker]);
  });

  it("does not re-test every object every frame while the camera is still", () => {
    const { draw } = setup();
    const objects = Array.from({ length: 8 }, () => child({ x: 500, y: 50 }));
    draw(objects); // the camera "moved" (first frame): all tested, all culled
    objects.forEach((o) => (o.x = 50));
    // Next still frame: only a quarter are re-tested and come back.
    expect(draw(objects)).toHaveLength(8 / RETEST_FRAMES);
  });
});
