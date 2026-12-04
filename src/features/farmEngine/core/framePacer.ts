import type Phaser from "phaser";

/**
 * Two-speed frame loop for the farm engine.
 *
 * Phaser has no dirty tracking: every rAF it updates and redraws every scene
 * in full, whether or not anything on screen moved. On a resting farm the only
 * motion is slow — sprite sheets at 14 fps or less, cloud bob, water drift, a
 * boat on a 100 s sail — so drawing it 60 (or 120) times a second is wasted
 * work. While nothing is being touched and the camera is still, the pacer lets
 * Phaser step at IDLE_STEP_MS instead; any input, camera motion, fade or game
 * state change puts it back on every frame at once.
 *
 * A skipped rAF does nothing: the delta it would have stepped is carried into
 * the next step, so animations, tweens and timers advance by the same total
 * and land where they would have. Wall-clock work (growth stages, bars) reads
 * Date.now() and is unaffected.
 */

/** Step period while idle: 30 fps, every other frame on a 60 Hz display. */
export const IDLE_STEP_MS = 1000 / 30;

/**
 * Step period while a modal covers the world: 15 fps. The world is dimmed
 * behind the backdrop and deaf to input, and its sprite sheets run at 14 fps
 * or less, so only slow tweens get (slightly) steppier.
 */
export const MODAL_STEP_MS = 1000 / 15;

/** How long after the last input or state change the loop stays at full rate. */
export const ACTIVE_HOLD_MS = 500;

/**
 * rAF deltas jitter around the display period (16.6-16.8 ms at 60 Hz), so two
 * frames can sum to a hair under 33.3 ms. Without slack an idle step would
 * often wait a third frame.
 */
const SLACK_MS = 1.5;

/** DOM input that means the player is doing something. Captured on window:
 *  hovering the HUD or a modal also counts, which only errs towards full rate. */
const INPUT_EVENTS = [
  "pointerdown",
  "pointermove",
  "wheel",
  "keydown",
  "touchstart",
] as const;

/**
 * Whether a frame with `owedMs` of un-stepped time should step, given the
 * minimum period. Pure, for the tests.
 */
export const shouldStep = (owedMs: number, minStepMs: number): boolean =>
  minStepMs <= 0 || owedMs + SLACK_MS >= minStepMs;

/**
 * Scheduling time kept after a step. Keeping the overshoot (instead of
 * zeroing it) is what makes refresh rates that don't divide by 30 (75, 100,
 * 144, 165 Hz) average the target rate rather than round down to fewer steps.
 * It never exceeds one period, so a long frame can't be followed by a burst.
 * Pure, for the tests.
 */
export const carryAfterStep = (schedMs: number, minStepMs: number): number =>
  minStepMs <= 0 ? 0 : Math.min(schedMs - minStepMs, minStepMs);

/** True while something in a scene is moving and needs every frame. */
export type ActivitySource = () => boolean;

export type FramePacer = {
  /** Hold full rate for ACTIVE_HOLD_MS from now (a state change, a tap). */
  noteActivity(): void;
  /** Register a source polled each frame; returns its removal. */
  addActivitySource(source: ActivitySource): () => void;
  /**
   * Hold the step period at no less than `stepMs` for `reason` (undefined
   * lifts it), whatever the activity. The slowest floor wins.
   */
  setFloor(reason: string, stepMs: number | undefined): void;
  dispose(): void;
};

/**
 * Wrap `game.step`. Must run before the game boots: TimeStep binds the step
 * method when the loop starts.
 */
export function installFramePacer(game: Phaser.Game): FramePacer {
  const sources = new Set<ActivitySource>();
  const floors = new Map<string, number>();
  let floorMs = 0;
  let lastActivity = performance.now();
  /** Time not yet handed to Phaser: the next step's delta. */
  let owed = 0;
  /** Time towards the next scheduled step; keeps the remainder after one. */
  let sched = 0;

  const noteActivity = () => {
    lastActivity = performance.now();
  };
  INPUT_EVENTS.forEach((type) =>
    window.addEventListener(type, noteActivity, {
      capture: true,
      passive: true,
    }),
  );

  const isIdle = (): boolean => {
    if (performance.now() - lastActivity < ACTIVE_HOLD_MS) return false;
    // A press held still (a drag paused mid-gesture) is not idle.
    const pointers = game.input?.pointers;
    if (pointers) {
      for (const pointer of pointers) if (pointer.isDown) return false;
    }
    for (const source of sources) if (source()) return false;
    return true;
  };

  const minStepMs = () =>
    floorMs >= IDLE_STEP_MS
      ? floorMs
      : Math.max(floorMs, isIdle() ? IDLE_STEP_MS : 0);

  const step = game.step.bind(game);
  const game_ = game as Phaser.Game & { pendingDestroy: boolean };
  game.step = (time: number, delta: number) => {
    owed += delta;
    sched += delta;
    const min = minStepMs();
    // A pending destroy runs on the next step; never hold it back.
    if (!game_.pendingDestroy && !shouldStep(sched, min)) return;
    const total = owed;
    owed = 0;
    sched = carryAfterStep(sched, min);
    step(time, total);
  };

  return {
    noteActivity,
    addActivitySource(source) {
      sources.add(source);
      return () => {
        sources.delete(source);
      };
    },
    setFloor(reason, stepMs) {
      if (stepMs === undefined) floors.delete(reason);
      else floors.set(reason, stepMs);
      floorMs = Math.max(0, ...floors.values());
      // Leaving a floor restores full rate on the very next frame.
      if (stepMs === undefined) noteActivity();
    },
    dispose() {
      INPUT_EVENTS.forEach((type) =>
        window.removeEventListener(type, noteActivity, { capture: true }),
      );
      sources.clear();
      floors.clear();
    },
  };
}
