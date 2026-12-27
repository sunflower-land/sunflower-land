import { describe, expect, it } from "vite-plus/test";
import {
  AFK_AFTER_MS,
  IdleStrolls,
  MAX_RETURN_PX,
  MAX_STROLLERS,
} from "./idleStroll";
import { createPlazaGrid } from "./plazaGuide";
import type { Sample } from "./snapshotInterpolation";

const HOME_AREA = { left: 300, top: 200, right: 500, bottom: 400 };
const HOME = { x: 400, y: 300 };
const WALK = 50;
/** One a short walk from home, one across the map. */
const NEAR_NPC = { x: 500, y: 300 };
const FAR_NPC = { x: 800, y: 600 };

const strolls = (npcs = [NEAR_NPC, FAR_NPC], random = () => 0) =>
  new IdleStrolls({
    grid: () => createPlazaGrid({ width: 60, height: 50, collisions: [] }),
    homeArea: HOME_AREA,
    npcs: () => npcs,
    random,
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

  it("walks an away player up to an NPC and turns them to face it", () => {
    const idle = strolls([NEAR_NPC]);
    const { sample } = run(idle, "a", HOME, AFK_AFTER_MS + 5_000);

    expect(idle.isAway("a")).toBe(true);
    expect(sample?.moving).toBe(false);
    const { x, y } = sample as Sample;
    const distance = Math.hypot(x - NEAR_NPC.x, y - NEAR_NPC.y);
    // In talking distance, and not on top of them
    expect(distance).toBeGreaterThanOrEqual(20);
    expect(distance).toBeLessThanOrEqual(40);
    expect(sample?.facing).toBe(x < NEAR_NPC.x ? "right" : "left");
  });

  it("goes on to another NPC after a stop", () => {
    const idle = strolls();
    const drawn = { ...HOME };
    const visits: string[] = [];
    for (let t = 0; t < AFK_AFTER_MS + 60_000; t += 100) {
      run(idle, "a", HOME, 100, drawn);
      const at = [NEAR_NPC, FAR_NPC].find(
        (npc) => Math.hypot(drawn.x - npc.x, drawn.y - npc.y) <= 40,
      );
      const visit = at === NEAR_NPC ? "near" : at === FAR_NPC ? "far" : "";
      if (visit && visits[visits.length - 1] !== visit) visits.push(visit);
    }

    expect(visits.slice(0, 3)).toEqual(["near", "far", "near"]);
  });

  it("doesn't stop two strollers on the same spot", () => {
    const idle = strolls([NEAR_NPC]);
    const a = run(idle, "a", HOME, AFK_AFTER_MS + 3_500).drawn;
    const b = run(idle, "b", HOME, AFK_AFTER_MS + 3_500).drawn;

    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(12);
  });

  it("leaves an away player alone where they walked to", () => {
    const idle = strolls();
    const byTheAuction = { x: 700, y: 600 };
    const { sample } = run(idle, "a", byTheAuction, AFK_AFTER_MS * 2);

    expect(sample).toBeUndefined();
    expect(idle.isAway("a")).toBe(false);
  });

  it("walks a stroller back once they move again, then hands them back", () => {
    const idle = strolls([NEAR_NPC]);
    const { drawn } = run(idle, "a", HOME, AFK_AFTER_MS + 5_000);

    const moved = { x: HOME.x + 8, y: HOME.y };
    const back = run(idle, "a", moved, 10_000, drawn);

    expect(idle.isAway("a")).toBe(false);
    expect(idle.drawnAt("a")).toBeUndefined();
    expect(back.drawn).toEqual(moved);
  });

  it("hands a stroller straight back when they are far off", () => {
    const idle = strolls([FAR_NPC]);
    const { drawn } = run(idle, "a", HOME, AFK_AFTER_MS + 12_000);
    expect(Math.hypot(drawn.x - HOME.x, drawn.y - HOME.y)).toBeGreaterThan(
      MAX_RETURN_PX,
    );

    const moved = { x: HOME.x + 8, y: HOME.y };
    expect(idle.step("a", moved, drawn, 100, WALK, out())).toBeUndefined();
    expect(idle.isAway("a")).toBe(false);
    expect(idle.activeCount).toBe(0);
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
