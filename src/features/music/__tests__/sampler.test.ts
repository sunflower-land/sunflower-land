import { describe, expect, it } from "vite-plus/test";
import { crossfadeLoop, planNote, softTopHz } from "../sampler";

describe("crossfadeLoop", () => {
  it("makes the end of the loop run into its start", () => {
    // A ramp: without the crossfade the wrap from 79 back to 20 is a jump.
    const samples = Float32Array.from({ length: 100 }, (_, i) => i);

    crossfadeLoop(samples, 20, 80, 10);

    // The last looped sample has become the one just before the loop start,
    // so the next sample played (20) follows it as it does in the recording.
    expect(samples[79]).toBeCloseTo(19, 5);
    // Halfway through the fade, half of each: (74 + 14) / 2 = 44.
    expect(samples[74]).toBeCloseTo(44, 5);
    // Before the fade, and from the loop start on, nothing has changed.
    expect(samples[69]).toBe(69);
    expect(samples[20]).toBe(20);
    expect(samples[80]).toBe(80);
  });

  it("leaves a steady tone steady", () => {
    const period = 20;
    const samples = Float32Array.from({ length: 400 }, (_, i) =>
      Math.sin((2 * Math.PI * i) / period),
    );
    const before = Float32Array.from(samples);

    // A whole number of periods, so both ends are in phase.
    crossfadeLoop(samples, 100, 300, 40);

    samples.forEach((sample, i) => expect(sample).toBeCloseTo(before[i], 5));
  });

  it("keeps the level of breath and bow noise across the join", () => {
    // Two stretches of noise that have nothing to do with each other, as
    // the air in a held note is from one moment to the next.
    let state = 7;
    const noise = () => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 1073741824 - 1;
    };
    const samples = Float32Array.from({ length: 6000 }, noise);
    const power = (from: number, to: number) =>
      samples.slice(from, to).reduce((sum, x) => sum + x * x, 0) / (to - from);
    const before = power(3000, 5000);

    crossfadeLoop(samples, 2000, 5000, 2000);

    // The middle of the blend is as loud as what was there. Blended half
    // and half without making up for it, it would be at half the power.
    expect(power(3750, 4250) / before).toBeGreaterThan(0.85);
    expect(power(3750, 4250) / before).toBeLessThan(1.15);
    // And it still ends on the sample before the loop's start.
    expect(samples[4999]).toBeCloseTo(samples[1999], 5);
  });

  it("fades over no more than there is before the loop or inside it", () => {
    const samples = Float32Array.from({ length: 100 }, (_, i) => i);

    // Only 5 samples before the loop: the fade is 5 long.
    crossfadeLoop(samples, 5, 60, 30);
    expect(samples[54]).toBe(54);
    expect(samples[59]).toBeCloseTo(4, 5);
  });
});

describe("softTopHz", () => {
  it("leaves a firm note open", () => {
    expect(softTopHz(1)).toBeUndefined();
    expect(softTopHz(0.9)).toBeUndefined();
  });

  it("closes gently as the touch softens", () => {
    const half = softTopHz(0.5) as number;
    const quarter = softTopHz(0.25) as number;

    expect(half).toBeLessThan(20_000);
    expect(quarter).toBeLessThan(half);
    // Gentle: the softest touch still has the pick on the string in it,
    // which is above 5 kHz. 18 kHz less 1.4 octaves is 6.8 kHz.
    expect(softTopHz(0) as number).toBeGreaterThanOrEqual(6000);
  });
});

describe("planNote", () => {
  const held = {
    kind: "sustain" as const,
    loopStartS: 0.4,
    loopEndS: 1.6,
  };

  it("holds a bowed or blown note round its loop and lets it go at its end", () => {
    const plan = planNote(held, { time: 10, seconds: 3 }, 2.5);

    expect(plan.loop).toEqual({ start: 0.4, end: 1.6 });
    // Comes up in 20 ms, starts to die at 10 + 3 and is stopped seven
    // release times of 80 ms later: 13 + 0.56.
    expect(plan.attackS).toBeCloseTo(0.02, 6);
    expect(plan.fadeAt).toBe(13);
    expect(plan.stopAt).toBeCloseTo(13.56, 6);
  });

  it("brings a very short held note up in half its length", () => {
    const plan = planNote(held, { time: 0, seconds: 0.03, attackS: 0.05 }, 2);

    expect(plan.attackS).toBeCloseTo(0.015, 6);
  });

  it("plays a held note with no loop straight through, still let go", () => {
    const plan = planNote({ kind: "sustain" }, { time: 2, seconds: 1 }, 2);

    expect(plan.loop).toBeUndefined();
    expect(plan.fadeAt).toBe(3);
  });

  it("damps a string stopped while it rings and leaves a rung-out one alone", () => {
    const damped = planNote(
      { kind: "pluck" },
      { time: 4, seconds: 0.5, releaseS: 0.1 },
      2,
    );

    expect(damped.loop).toBeUndefined();
    expect(damped.attackS).toBeUndefined();
    expect(damped.fadeAt).toBe(4.5);
    // Seven release times of 100 ms after it is stopped.
    expect(damped.stopAt).toBeCloseTo(5.2, 6);

    // Written longer than the recording lasts: nothing to do.
    expect(planNote({ kind: "pluck" }, { time: 4, seconds: 3 }, 2)).toEqual({});
  });

  it("plays percussion through, whatever length it is written", () => {
    expect(planNote({ kind: "hit" }, { time: 1, seconds: 0.1 }, 0.6)).toEqual(
      {},
    );
  });
});
