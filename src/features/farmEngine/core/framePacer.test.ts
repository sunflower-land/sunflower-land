import { IDLE_STEP_MS, carryAfterStep, shouldStep } from "./framePacer";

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
