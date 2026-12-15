import {
  LEAD_MS,
  MAX_PACE,
  TELEPORT_PX,
  WALK_HOLD_MS,
  isResting,
  newWalker,
  placeWalker,
  stepWalker,
} from "./remoteWalker";

const WALK_SPEED = 50;
const FRAME_MS = 1000 / 60;

/**
 * A player walking right at 50 px/s whose positions arrive at `arrivals`
 * (ms). Returns the distance drawn on each 60 fps frame until `untilMs`.
 */
const drawWalk = (arrivals: number[], untilMs: number) => {
  const walker = newWalker(0, 0);
  const goal = { x: 0, y: 0 };
  const steps: number[] = [];
  let next = 0;
  for (let t = FRAME_MS; t <= untilMs; t += FRAME_MS) {
    while (next < arrivals.length && arrivals[next] <= t) {
      goal.x = (arrivals[next] * WALK_SPEED) / 1000;
      next++;
    }
    const before = walker.x;
    stepWalker(walker, goal, FRAME_MS, WALK_SPEED);
    steps.push(walker.x - before);
  }
  return { steps, walker, goal };
};

const every = (ms: number, untilMs: number) => {
  const times: number[] = [];
  for (let t = ms; t <= untilMs; t += ms) times.push(t);
  return times;
};

describe("stepWalker", () => {
  it("walks at walking speed behind a steady walker, never stopping", () => {
    const { steps, walker, goal } = drawWalk(every(100, 4000), 4000);

    // Once under way (after 1 s): 50 px/s is 0.833 px a frame
    const cruising = steps.slice(60);
    expect(Math.min(...cruising)).toBeGreaterThan(0.7);
    expect(Math.max(...cruising)).toBeLessThan(0.97);
    // Trailing by about LEAD_MS of walking: 50 px/s * 0.3 s = 15 px
    expect(goal.x - walker.x).toBeGreaterThan(10);
    expect(goal.x - walker.x).toBeLessThan(20);
    expect((WALK_SPEED * LEAD_MS) / 1000).toBe(15);
  });

  it("keeps walking through late and missing updates", () => {
    // The live Plaza's rhythm: every seventh update is 200 ms after the last
    const arrivals = every(100, 4000).filter((_, index) => index % 7 !== 6);
    const { steps } = drawWalk(arrivals, 4000);

    const cruising = steps.slice(60);
    expect(Math.min(...cruising)).toBeGreaterThan(0.6);
    expect(Math.max(...cruising)).toBeLessThan(1.1);
  });

  it("catches up after a stall without jumping", () => {
    // Nothing arrives between 1 s and 2 s, then updates resume: the newest
    // position is suddenly 50 px on
    const arrivals = [...every(100, 1000), ...every(100, 4000).slice(19)];
    const { steps, walker, goal } = drawWalk(arrivals, 4000);

    // Never faster than MAX_PACE: 2 * 50 px/s is 1.667 px a frame
    expect(MAX_PACE).toBe(2);
    expect(Math.max(...steps)).toBeLessThanOrEqual(1.667);
    expect(goal.x - walker.x).toBeLessThan(20);
  });

  it("moves the same distance at 60 and 120 fps", () => {
    const goal = { x: 40, y: 0 };
    const at60 = newWalker(0, 0);
    const at120 = newWalker(0, 0);
    for (let frame = 0; frame < 30; frame++) {
      stepWalker(at60, goal, 1000 / 60, WALK_SPEED);
    }
    for (let frame = 0; frame < 60; frame++) {
      stepWalker(at120, goal, 1000 / 120, WALK_SPEED);
    }

    expect(Math.abs(at60.x - at120.x)).toBeLessThan(1);
  });

  it("lands on the position, then idles after the walk hold", () => {
    const walker = newWalker(0, 0);
    const goal = { x: 3, y: 4 };
    let sample = stepWalker(walker, goal, 1000, WALK_SPEED);

    expect(sample).toMatchObject({ x: 3, y: 4, moving: true });
    expect(isResting(walker, goal)).toBe(false);

    sample = stepWalker(walker, goal, WALK_HOLD_MS - 1, WALK_SPEED);
    expect(sample.moving).toBe(true);

    sample = stepWalker(walker, goal, 1, WALK_SPEED);
    expect(sample.moving).toBe(false);
    expect(isResting(walker, goal)).toBe(true);
  });

  it("is put there when the position is too far to be a walk", () => {
    const walker = newWalker(0, 0);
    const sample = stepWalker(
      walker,
      { x: TELEPORT_PX + 1, y: 0 },
      FRAME_MS,
      WALK_SPEED,
    );

    expect(sample).toMatchObject({
      x: TELEPORT_PX + 1,
      y: 0,
      moving: false,
      snapped: true,
    });
  });

  it("walks a distance just inside the teleport range", () => {
    const walker = newWalker(0, 0);
    const sample = stepWalker(
      walker,
      { x: TELEPORT_PX, y: 0 },
      FRAME_MS,
      WALK_SPEED,
    );

    expect(sample.snapped).toBe(false);
    expect(walker.x).toBeGreaterThan(0);
    expect(walker.x).toBeLessThan(2);
  });

  it("is put there when asked to snap", () => {
    const walker = newWalker(0, 0);
    const sample = stepWalker(
      walker,
      { x: 10, y: 0 },
      FRAME_MS,
      WALK_SPEED,
      undefined,
      true,
    );

    expect(sample).toMatchObject({ x: 10, y: 0, moving: false, snapped: true });
  });

  it("faces the way it walks, and keeps its facing straight up or down", () => {
    const right = stepWalker(newWalker(0, 0), { x: 10, y: 0 }, 16, WALK_SPEED);
    const left = stepWalker(newWalker(0, 0), { x: -10, y: 0 }, 16, WALK_SPEED);
    const up = stepWalker(newWalker(0, 0), { x: 0.2, y: -10 }, 16, WALK_SPEED);

    expect(right.facing).toBe("right");
    expect(left.facing).toBe("left");
    expect(up.facing).toBeUndefined();
    expect(up.moving).toBe(true);
  });

  it("fills the object it is given", () => {
    const out = { x: 0, y: 0, moving: false, snapped: true };
    const result = stepWalker(
      newWalker(0, 0),
      { x: 10, y: 0 },
      16,
      WALK_SPEED,
      out,
    );

    expect(result).toBe(out);
    expect(out.snapped).toBe(false);
  });
});

describe("placeWalker", () => {
  it("stands a walker somewhere without walking there", () => {
    // Mid-walk towards x 100 when it is placed on x 100
    const walker = newWalker(0, 0);
    stepWalker(walker, { x: 100, y: 0 }, FRAME_MS, WALK_SPEED);
    placeWalker(walker, 100, 0);

    expect(isResting(walker, { x: 100, y: 0 })).toBe(true);
    const sample = stepWalker(walker, { x: 100, y: 0 }, FRAME_MS, WALK_SPEED);
    expect(sample).toMatchObject({ x: 100, y: 0, moving: false });
  });
});
