import { describe, expect, it } from "vite-plus/test";
import { newPetFollow, PET_CROWDED_PX, stepPetFollow } from "./petFollow";
import { newWalker } from "./remoteWalker";
import type { Sample } from "./snapshotInterpolation";

const WALK = 50;
const FRAME_MS = 20;

const petAt = (x: number, y: number) => newPetFollow(newWalker(x, y));

/** Walk the owner by (vx, vy) px a second for `ms`; every frame's sample. */
const walk = (
  pet: ReturnType<typeof petAt>,
  owner: { x: number; y: number },
  [vx, vy]: [number, number],
  ms: number,
) => {
  const samples: (Sample & { ownerX: number })[] = [];
  for (let t = 0; t < ms; t += FRAME_MS) {
    owner.x += (vx * FRAME_MS) / 1000;
    owner.y += (vy * FRAME_MS) / 1000;
    const out: Sample = { x: 0, y: 0, moving: false };
    stepPetFollow(pet, owner, FRAME_MS, WALK, out);
    samples.push({ ...out, ownerX: owner.x });
  }
  return samples;
};

describe("stepPetFollow", () => {
  it("stands facing its owner until they walk off", () => {
    const [sample] = walk(petAt(100, 100), { x: 118, y: 100 }, [0, 0], 20);

    expect(sample).toMatchObject({ x: 100, y: 100, moving: false });
    expect(sample.facing).toBe("right");
  });

  it("follows behind a walking owner, facing the way they go", () => {
    const pet = petAt(100, 100);
    const owner = { x: 115, y: 100 };
    const last = walk(pet, owner, [WALK, 0], 3_000).pop()!;

    expect(last.moving).toBe(true);
    expect(last.facing).toBe("right");
    // A lead (22) plus how far a steady walker trails (50 px/s * 0.3 s = 15)
    expect(owner.x - last.x).toBeGreaterThan(22);
    expect(owner.x - last.x).toBeLessThan(39);
  });

  it("never walks away from an owner who turns round", () => {
    const pet = petAt(100, 100);
    const owner = { x: 115, y: 100 };
    walk(pet, owner, [WALK, 0], 2_000);
    const samples = walk(pet, owner, [-WALK, 0], 3_000);

    samples.forEach((sample, i) => {
      if (i === 0) return;
      const step = sample.x - samples[i - 1].x;
      const toOwner = sample.ownerX - samples[i - 1].x;
      expect(step * toOwner).toBeGreaterThanOrEqual(0);
    });
    expect(samples[samples.length - 1].facing).toBe("left");
  });

  it("keeps its side when the owner walks straight up", () => {
    const pet = petAt(115, 100);
    const owner = { x: 100, y: 100 };
    const samples = walk(pet, owner, [0, -WALK], 3_000);

    samples.forEach(({ x, facing }) => {
      expect(x).toBeGreaterThanOrEqual(owner.x);
      expect(facing).not.toBe("right");
    });
  });

  it("steps out from under an owner who stops on top of it", () => {
    const pet = petAt(100, 100);
    const owner = { x: 102, y: 100 };
    const samples = walk(pet, owner, [0, 0], 2_000);
    const last = samples[samples.length - 1];

    expect(Math.hypot(last.x - owner.x, last.y - owner.y)).toBeGreaterThan(
      PET_CROWDED_PX - 0.01,
    );
    expect(last.moving).toBe(false);
    // Stepped left, then turned back to its owner
    expect(samples.some(({ facing }) => facing === "left")).toBe(true);
    expect(last.facing).toBe("right");
  });
});
