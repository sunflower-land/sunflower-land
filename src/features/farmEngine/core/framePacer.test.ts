import { describe, expect, it } from "vite-plus/test";
import type Phaser from "phaser";
import {
  BATTERY_POWER,
  DEEP_IDLE_AFTER_MS,
  DEEP_IDLE_STEP_MS,
  FULL_STEP_MS,
  IDLE_STEP_MS,
  LOW_POWER,
  MODAL_STEP_MS,
  NORMAL_POWER,
  SOFTWARE_POWER,
  UNFOCUSED_STEP_MS,
  carryAfterStep,
  installFramePacer,
  pickStepMs,
  shouldStep,
} from "./framePacer";

/** Steps taken over `frames` rAF frames of `periodMs`, carrying the remainder. */
const stepsOver = (frames: number, periodMs: number, minStepMs: number) => {
  let sched = 0;
  let steps = 0;
  for (let i = 0; i < frames; i++) {
    sched += periodMs;
    if (shouldStep(sched, minStepMs)) {
      steps += 1;
      sched = carryAfterStep(sched, minStepMs);
    }
  }
  return steps;
};

describe("framePacer shouldStep", () => {
  it("steps every frame at full rate", () => {
    expect(stepsOver(120, 1000 / 60, 0)).toBe(120);
  });

  it("idles at 30 steps a second on 60, 90 and 120 Hz displays", () => {
    // 60 Hz: every 2nd frame; 90 Hz: every 3rd; 120 Hz: every 4th.
    expect(stepsOver(60, 1000 / 60, IDLE_STEP_MS)).toBe(30);
    expect(stepsOver(90, 1000 / 90, IDLE_STEP_MS)).toBe(30);
    expect(stepsOver(120, 1000 / 120, IDLE_STEP_MS)).toBe(30);
  });

  it("averages 30 steps a second on refresh rates that don't divide by 30", () => {
    // Over 2 s: 75 Hz alternates 3 and 2 frames, 100 Hz 4/3/3, and so on.
    // Dropping the overshoot instead gave 50 (75/100 Hz), 58 (144 Hz), 55 (165 Hz).
    for (const hz of [75, 100, 144, 165, 240]) {
      const steps = stepsOver(hz * 2, 1000 / hz, IDLE_STEP_MS);
      expect(steps).toBeGreaterThanOrEqual(59);
      expect(steps).toBeLessThanOrEqual(61);
    }
  });

  it("does not wait a third frame when two 60 Hz deltas fall just short", () => {
    // 16.6 + 16.6 = 33.2 < 33.33: within the jitter slack.
    expect(shouldStep(33.2, IDLE_STEP_MS)).toBe(true);
    expect(shouldStep(16.7, IDLE_STEP_MS)).toBe(false);
  });

  it("carries at most one period, so a long gap can't cause a burst", () => {
    expect(carryAfterStep(500, IDLE_STEP_MS)).toBe(IDLE_STEP_MS);
    expect(carryAfterStep(40, 0)).toBe(0);
  });
});

describe("framePacer full-rate cap", () => {
  it("steps every frame of a 60 Hz display, jitter included", () => {
    let sched = 0;
    let steps = 0;
    for (let i = 0; i < 600; i++) {
      // 16.6 / 16.7 ms deltas, as rAF reports them on a 60 Hz screen.
      sched += i % 2 ? 16.6 : 16.7;
      if (shouldStep(sched, FULL_STEP_MS)) {
        steps += 1;
        sched = carryAfterStep(sched, FULL_STEP_MS);
      }
    }
    expect(steps).toBe(600);
  });

  it("caps 120-240 Hz displays at about 60 steps a second", () => {
    for (const hz of [120, 144, 165, 240]) {
      const steps = stepsOver(hz * 2, 1000 / hz, FULL_STEP_MS);
      expect(steps).toBeGreaterThanOrEqual(112);
      expect(steps).toBeLessThanOrEqual(124);
    }
  });
});

describe("framePacer pickStepMs", () => {
  const base = { floorMs: 0, quietMs: 0, profile: NORMAL_POWER };

  it("runs at the 60 fps cap while active", () => {
    expect(pickStepMs({ ...base, active: true })).toBe(FULL_STEP_MS);
  });

  it("idles at 30 fps, then 15 fps after five quiet seconds", () => {
    expect(pickStepMs({ ...base, active: false })).toBe(IDLE_STEP_MS);
    expect(
      pickStepMs({ ...base, active: false, quietMs: DEEP_IDLE_AFTER_MS }),
    ).toBe(DEEP_IDLE_STEP_MS);
  });

  it("steps on every display frame while the camera moves", () => {
    // A drag, wheel scroll or glide runs at the display's own rate (90/120
    // Hz phones), like the DOM farm's native scroll did.
    expect(pickStepMs({ ...base, active: true, moving: true })).toBe(0);
    expect(pickStepMs({ ...base, active: false, moving: true })).toBe(0);
    // A modal or blur floor still wins.
    expect(
      pickStepMs({
        ...base,
        active: true,
        moving: true,
        floorMs: MODAL_STEP_MS,
      }),
    ).toBe(MODAL_STEP_MS);
  });

  it("gives an even cadence on a 90 Hz screen while moving", () => {
    // Under the 60 cap a 90 Hz screen stepped 22.2, 11.1, 22.2, 11.1 ms:
    // the farm judders while scrolling. Uncapped, every frame is 11.1 ms.
    let sched = 0;
    let steps = 0;
    for (let i = 0; i < 90; i++) {
      sched += 1000 / 90;
      if (shouldStep(sched, 0)) {
        steps += 1;
        sched = carryAfterStep(sched, 0);
      }
    }
    expect(steps).toBe(90);
  });

  it("lets a floor win over activity", () => {
    expect(
      pickStepMs({ ...base, active: true, floorMs: UNFOCUSED_STEP_MS }),
    ).toBe(UNFOCUSED_STEP_MS);
    expect(pickStepMs({ ...base, active: true, floorMs: MODAL_STEP_MS })).toBe(
      MODAL_STEP_MS,
    );
  });

  it("slows only the idle rates on battery and low power", () => {
    // Battery: 20 fps idle (50 ms), 10 fps deep idle (100 ms).
    expect(pickStepMs({ ...base, active: false, profile: BATTERY_POWER })).toBe(
      50,
    );
    // Low power: 10 fps idle (100 ms), 5 fps deep idle (200 ms).
    expect(
      pickStepMs({
        ...base,
        active: false,
        quietMs: DEEP_IDLE_AFTER_MS,
        profile: LOW_POWER,
      }),
    ).toBe(200);
    expect(pickStepMs({ ...base, active: true, profile: LOW_POWER })).toBe(
      FULL_STEP_MS,
    );
  });

  it("caps software rendering at 30 fps, moving included, and idles at 15 / 10", () => {
    const software = { ...base, profile: SOFTWARE_POWER };
    // 1000 / 30 = 33.3 ms while active, dragging or gliding.
    expect(pickStepMs({ ...software, active: true })).toBeCloseTo(33.33, 1);
    expect(pickStepMs({ ...software, active: true, moving: true })).toBeCloseTo(
      33.33,
      1,
    );
    // Idle 1000 / 15 = 66.7 ms; deep idle 1000 / 10 = 100 ms.
    expect(pickStepMs({ ...software, active: false })).toBeCloseTo(66.67, 1);
    expect(
      pickStepMs({ ...software, active: false, quietMs: DEEP_IDLE_AFTER_MS }),
    ).toBe(100);
    // A slower floor still wins.
    expect(
      pickStepMs({ ...software, active: true, floorMs: UNFOCUSED_STEP_MS }),
    ).toBe(UNFOCUSED_STEP_MS);
  });
});

describe("installFramePacer", () => {
  it("reports the whole step's time as the loop delta on a 120 Hz display", () => {
    // Phaser sets `loop.delta` to the last display frame (8.33 ms at 120 Hz)
    // before each call. At the 60 fps cap every other frame is skipped, so a
    // step covers 16.67 ms: code that moves by `game.loop.delta` (the Mayor's
    // tour, the giveaway games) ran at half speed.
    const stepped: number[] = [];
    const seen: number[] = [];
    const game = {
      loop: { delta: 0 },
      pendingDestroy: false,
      step: (_time: number, delta: number) => {
        stepped.push(delta);
        seen.push(game.loop.delta);
      },
    };
    const pacer = installFramePacer(game as unknown as Phaser.Game);
    // Keeps the full rate (60 fps cap) rather than idling
    pacer.addActivitySource(() => true);

    const frameMs = 1000 / 120;
    for (let frame = 1; frame <= 120; frame++) {
      game.loop.delta = frameMs;
      game.step(frame * frameMs, frameMs);
    }
    pacer.dispose();

    // 120 frames, 60 steps of two frames each
    expect(stepped).toHaveLength(60);
    const total = seen.reduce((sum, delta) => sum + delta, 0);
    expect(total).toBeCloseTo(1000);
    seen.forEach((delta, index) => expect(delta).toBe(stepped[index]));
  });
});
