import {
  AFK_AFTER_MS,
  IdleStrolls,
  MAX_STROLLERS,
  STROLL_RADIUS_PX,
} from "./idleStroll";
import { createPlazaGrid } from "./plazaGuide";
import type { Sample } from "./snapshotInterpolation";

const HOME_AREA = { left: 300, top: 200, right: 500, bottom: 400 };
const HOME = { x: 400, y: 300 };
const WALK = 50;

const strolls = () =>
  new IdleStrolls({
    grid: () => createPlazaGrid({ width: 60, height: 50, collisions: [] }),
    homeArea: HOME_AREA,
    random: () => 0.5,
  });

const out = (): Sample => ({ x: 0, y: 0, moving: false });

/** Step one player for `ms`, a frame at a time, standing at `at`. */
const run = (
  idle: IdleStrolls,
  id: string,
  at: { x: number; y: number },
  ms: number,
  drawn = { ...at },
) => {
  let sample: Sample | undefined;
  for (let t = 0; t < ms; t += 100) {
    sample = idle.step(id, at, drawn, 100, WALK, out());
    if (sample) {
      drawn.x = sample.x;
      drawn.y = sample.y;
    }
  }
  return { sample, drawn };
};

describe("IdleStrolls", () => {
  it("leaves a player standing until they have been away a while", () => {
    const idle = strolls();
    const { sample } = run(idle, "a", HOME, AFK_AFTER_MS - 1_000);

    expect(sample).toBeUndefined();
    expect(idle.isAway("a")).toBe(false);
  });

  it("strolls an away player who never left the spawn", () => {
    const idle = strolls();
    run(idle, "a", HOME, AFK_AFTER_MS + 100);
    expect(idle.isAway("a")).toBe(true);

    const { drawn } = run(idle, "a", HOME, 20_000);
    const distance = Math.hypot(drawn.x - HOME.x, drawn.y - HOME.y);
    expect(distance).toBeGreaterThan(0);
    // A tile of slack: spots are tile centres
    expect(distance).toBeLessThanOrEqual(STROLL_RADIUS_PX + 16);
  });

  it("leaves an away player alone where they walked to", () => {
    const idle = strolls();
    const byTheAuction = { x: 700, y: 600 };
    const { sample } = run(idle, "a", byTheAuction, AFK_AFTER_MS * 2);

    expect(sample).toBeUndefined();
    expect(idle.isAway("a")).toBe(false);
  });

  it("walks a stroller back once they move again, then hands them back", () => {
    const idle = strolls();
    run(idle, "a", HOME, AFK_AFTER_MS + 100);
    const { drawn } = run(idle, "a", HOME, 20_000);

    const moved = { x: HOME.x + 8, y: HOME.y };
    const back = run(idle, "a", moved, 10_000, drawn);

    expect(idle.isAway("a")).toBe(false);
    expect(idle.drawnAt("a")).toBeUndefined();
    expect(back.drawn).toEqual(moved);
  });

  it("strolls no more than the cap at once", () => {
    const idle = strolls();
    for (let i = 0; i < MAX_STROLLERS + 5; i++) {
      idle.step(`p${i}`, HOME, HOME, AFK_AFTER_MS + 1, WALK, out());
    }

    expect(idle.activeCount).toBe(MAX_STROLLERS);
  });

  it("frees a stroller's place when they leave", () => {
    const idle = strolls();
    idle.step("a", HOME, HOME, AFK_AFTER_MS + 1, WALK, out());
    idle.forget("a");

    expect(idle.activeCount).toBe(0);
  });
});
