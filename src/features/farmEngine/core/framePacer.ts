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
 * Full rate is capped at 60 steps a second. On 120-240 Hz monitors every rAF
 * redrew the whole canvas (2-4x the GPU work of a 60 Hz screen) for art that
 * animates at 14 fps or less.
 *
 * The cap is lifted while the camera moves (`moving`): the DOM farm scrolled
 * on the compositor at the display's own rate, and a 60 cap on a 90 Hz phone
 * steps 22, 11, 22, 11 ms — the view judders through every drag and glide.
 */
export const FULL_STEP_MS = 1000 / 60;

/**
 * A wheel event within this long counts as the camera moving: trackpad
 * scrolls and their momentum arrive as a stream of wheel events.
 */
const WHEEL_MOVING_MS = 150;

/**
 * Deep idle: after DEEP_IDLE_AFTER_MS with no input at all (hovering
 * included) and nothing moving, step at 15 fps. Sprite sheets (14 fps or
 * less) look the same; only cloud and water drift get steppier.
 */
export const DEEP_IDLE_STEP_MS = 1000 / 15;
export const DEEP_IDLE_AFTER_MS = 5000;

/**
 * The window lost focus (another app or monitor in front): 10 fps until the
 * player comes back. A hidden tab is paused outright [engineHost.ts].
 */
export const UNFOCUSED_STEP_MS = 1000 / 10;

/**
 * Idle step periods; a power profile slows them for battery or low power.
 * `capMs`, when set, is the shortest step in every state, camera motion
 * included.
 */
export type PowerProfile = {
  idleMs: number;
  deepIdleMs: number;
  capMs?: number;
};

export const NORMAL_POWER: PowerProfile = {
  idleMs: IDLE_STEP_MS,
  deepIdleMs: DEEP_IDLE_STEP_MS,
};
/** A laptop on battery. */
export const BATTERY_POWER: PowerProfile = {
  idleMs: 1000 / 20,
  deepIdleMs: 1000 / 10,
};
/**
 * WebGL is software-rendered (hardware acceleration off or a blocklisted
 * driver): every frame is rasterised on the CPU, so each step costs a share
 * of a core. 30 fps at most, 15 idle, 10 deep idle.
 */
export const SOFTWARE_POWER: PowerProfile = {
  idleMs: 1000 / 15,
  deepIdleMs: 1000 / 10,
  capMs: 1000 / 30,
};
/** The player turned animations off: the world rests almost still. */
export const LOW_POWER: PowerProfile = {
  idleMs: 1000 / 10,
  deepIdleMs: 1000 / 5,
};

/**
 * rAF deltas jitter around the display period (16.6-16.8 ms at 60 Hz), so two
 * frames can sum to a hair under 33.3 ms. Without slack an idle step would
 * often wait a third frame.
 */
const SLACK_MS = 1.5;

/** DOM input that means the player is doing something. Captured on window:
 *  input over the HUD or a modal also counts, which only errs towards full
 *  rate. A pointermove only counts with a button or finger down (a drag);
 *  plain hovering keeps the idle rate [HOVER_EVENTS]. */
const INPUT_EVENTS = [
  "pointerdown",
  "wheel",
  "keydown",
  "touchstart",
  "touchmove",
] as const;

/**
 * Pick the step period. Pure, for the tests.
 * - `floorMs`: the slowest floor (modal, unfocused) wins over everything.
 * - `moving`: the camera is being dragged, scrolled or is gliding: every
 *   display frame, uncapped.
 * - `active`: input, a press or a moving scene: full rate (capped at 60).
 * - otherwise idle, or deep idle once `quietMs` (time since any input,
 *   hovering included, or motion) passes DEEP_IDLE_AFTER_MS.
 */
export const pickStepMs = ({
  floorMs,
  active,
  moving = false,
  quietMs,
  profile,
}: {
  floorMs: number;
  active: boolean;
  moving?: boolean;
  quietMs: number;
  profile: PowerProfile;
}): number => {
  const floor = Math.max(floorMs, profile.capMs ?? 0);
  if (moving) return floor;
  const base = active
    ? FULL_STEP_MS
    : quietMs >= DEEP_IDLE_AFTER_MS
      ? profile.deepIdleMs
      : profile.idleMs;
  return Math.max(floor, base);
};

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
  minStepMs <= 0
    ? 0
    : // Never negative: a step taken inside the slack would otherwise owe
      // the shortfall, and at a 60 Hz cap those debts add up to a dropped
      // frame every ~20.
      Math.max(0, Math.min(schedMs - minStepMs, minStepMs));

/** True while something in a scene is moving and needs every frame. */
export type ActivitySource = () => boolean;

/** True while a scene's camera is moving (glide, eased pan or zoom). */
export type MotionSource = () => boolean;

export type FramePacer = {
  /** Hold full rate for ACTIVE_HOLD_MS from now (a state change, a tap). */
  noteActivity(): void;
  /** Register a source polled each frame; returns its removal. */
  addActivitySource(source: ActivitySource): () => void;
  /** Register a camera-motion source polled each frame; returns its removal. */
  addMotionSource(source: MotionSource): () => void;
  /**
   * Hold the step period at no less than `stepMs` for `reason` (undefined
   * lifts it), whatever the activity. The slowest floor wins.
   */
  setFloor(reason: string, stepMs: number | undefined): void;
  /** Slow the idle rates (battery, animations off). */
  setPowerProfile(profile: PowerProfile): void;
  /** Steps taken in the last second, for diagnostics. */
  stepsPerSecond(): number;
  dispose(): void;
};

/**
 * Wrap `game.step`. Must run before the game boots: TimeStep binds the step
 * method when the loop starts.
 */
export function installFramePacer(game: Phaser.Game): FramePacer {
  const sources = new Set<ActivitySource>();
  const motionSources = new Set<MotionSource>();
  let lastWheel = -Infinity;
  const floors = new Map<string, number>();
  let floorMs = 0;
  let lastActivity = performance.now();
  /** Last input of any kind, hovering included, or scene motion. */
  let lastStir = performance.now();
  let profile = NORMAL_POWER;
  const stepTimes: number[] = [];
  /** Time not yet handed to Phaser: the next step's delta. */
  let owed = 0;
  /** Time towards the next scheduled step; keeps the remainder after one. */
  let sched = 0;

  const noteActivity = () => {
    lastActivity = performance.now();
    lastStir = lastActivity;
    // Any real input means the player is here, whatever focus says (some
    // webviews never report focus).
    if (floors.has("unfocused")) setFloor("unfocused", undefined);
  };
  const onWheel = () => {
    lastWheel = performance.now();
  };
  window.addEventListener("wheel", onWheel, { capture: true, passive: true });
  const onPointerMove = (event: PointerEvent) => {
    if (event.buttons !== 0 || event.pointerType === "touch") noteActivity();
    else lastStir = performance.now();
  };
  INPUT_EVENTS.forEach((type) =>
    window.addEventListener(type, noteActivity, {
      capture: true,
      passive: true,
    }),
  );
  window.addEventListener("pointermove", onPointerMove, {
    capture: true,
    passive: true,
  });
  // Only a real blur slows the loop, never the initial focus state: some
  // embedded browsers report no focus while the player is looking.
  const onBlur = () => setFloor("unfocused", UNFOCUSED_STEP_MS);
  const onFocus = () => setFloor("unfocused", undefined);
  window.addEventListener("blur", onBlur);
  window.addEventListener("focus", onFocus);

  const isIdle = (): boolean => {
    if (performance.now() - lastActivity < ACTIVE_HOLD_MS) return false;
    // A press held still (a drag paused mid-gesture) is not idle.
    const pointers = game.input?.pointers;
    if (pointers) {
      for (const pointer of pointers) if (pointer.isDown) return false;
    }
    for (const source of sources) {
      if (source()) {
        lastStir = performance.now();
        return false;
      }
    }
    return true;
  };

  /** A drag, a wheel scroll or a glide/eased camera move is under way. */
  const isMoving = (): boolean => {
    if (performance.now() - lastWheel < WHEEL_MOVING_MS) return true;
    const pointers = game.input?.pointers;
    if (pointers) {
      for (const pointer of pointers) if (pointer.isDown) return true;
    }
    for (const source of motionSources) if (source()) return true;
    return false;
  };

  const minStepMs = () =>
    pickStepMs({
      floorMs,
      active: !isIdle(),
      moving: isMoving(),
      quietMs: performance.now() - lastStir,
      profile,
    });

  function setFloor(reason: string, stepMs: number | undefined) {
    if (stepMs === undefined) {
      if (!floors.delete(reason)) return;
    } else floors.set(reason, stepMs);
    floorMs = Math.max(0, ...floors.values());
    // Leaving a floor restores full rate on the very next frame.
    if (stepMs === undefined) {
      lastActivity = performance.now();
      lastStir = lastActivity;
    }
  }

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
    const now = performance.now();
    stepTimes.push(now);
    while (stepTimes.length && now - stepTimes[0] > 1000) stepTimes.shift();
    // Phaser set `loop.delta` to the last display frame alone. Whatever reads
    // it during the step (scene code, Phaser's pointer smoothing) must see
    // the time the step covers, or it runs slow whenever frames are skipped:
    // half speed at the 60 fps cap on a 120 Hz display.
    game.loop.delta = total;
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
    addMotionSource(source) {
      motionSources.add(source);
      return () => {
        motionSources.delete(source);
      };
    },
    setFloor,
    setPowerProfile(next) {
      profile = next;
    },
    stepsPerSecond() {
      const now = performance.now();
      return stepTimes.filter((t) => now - t <= 1000).length;
    },
    dispose() {
      INPUT_EVENTS.forEach((type) =>
        window.removeEventListener(type, noteActivity, { capture: true }),
      );
      window.removeEventListener("pointermove", onPointerMove, {
        capture: true,
      });
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      sources.clear();
      motionSources.clear();
      floors.clear();
    },
  };
}
