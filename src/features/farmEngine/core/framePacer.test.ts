import { IDLE_STEP_MS, shouldStep } from "./framePacer";

/** Steps taken over `frames` rAF frames of `periodMs`, carrying owed time. */
const stepsOver = (frames: number, periodMs: number, minStepMs: number) => {
  let owed = 0;
  let steps = 0;
  for (let i = 0; i < frames; i++) {
    owed += periodMs;
    if (shouldStep(owed, minStepMs)) {
      steps += 1;
      owed = 0;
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

  it("does not wait a third frame when two 60 Hz deltas fall just short", () => {
    // 16.6 + 16.6 = 33.2 < 33.33: within the jitter slack.
    expect(shouldStep(33.2, IDLE_STEP_MS)).toBe(true);
    expect(shouldStep(16.7, IDLE_STEP_MS)).toBe(false);
  });
});
