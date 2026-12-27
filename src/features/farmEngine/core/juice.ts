import type Phaser from "phaser";

/**
 * Small, layered feedback for in-world actions — the "juice". Each effect is
 * tiny on its own; an action reads as responsive when two or three land
 * together within ~100ms of the tap (a flash, a few chips, the sound).
 *
 * House rules these follow (see the art notes in ARCHITECTURE.md):
 * - Whole source pixels only for world art (overlay icons and bubbles that
 *   float above it, readyShake and floatBob, move smoothly). No scale tweens: scaling NEAREST art at our
 *   fractional zoom shimmers, and a scale-up hover was tried and rejected.
 *   The exception is the DOM's own CSS scale animations (animate-pulsate,
 *   bulgeRepeat), ported as-is so the canvas farm matches the DOM one, and
 *   ungated like the CSS.
 * - No soft glows or alpha gradients. Particles are flat 1px squares in
 *   palette colours that vanish, rather than fade.
 * - No camera shake: this is a calm game and players act in long bursts.
 * - Everything is cosmetic and self-cleaning, and callers gate on the
 *   player's "show animations" preference.
 */

type Movable = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

export type Pulse = Phaser.Tweens.Tween & {
  /** Re-apply the current pulse after a renderer reset scale/position. */
  reapply(): void;
};

/**
 * CSS transforms scale about the element's centre. Returns a setter that
 * scales `target` by (kx, ky) of its rest scale with the centre held still,
 * re-basing whenever a renderer moves the target to a new rest position.
 */
function centreScaler(target: Movable) {
  const baseScaleX = target.scaleX;
  const baseScaleY = target.scaleY;
  let baseX = target.x;
  let baseY = target.y;
  let placedX = baseX;
  let placedY = baseY;
  return (kx: number, ky: number) => {
    if (!target.active) return;
    if (target.x !== placedX || target.y !== placedY) {
      baseX = target.x;
      baseY = target.y;
    }
    placedX =
      baseX + (0.5 - target.originX) * target.width * baseScaleX * (1 - kx);
    placedY =
      baseY + (0.5 - target.originY) * target.height * baseScaleY * (1 - ky);
    target.setScale(baseScaleX * kx, baseScaleY * ky);
    target.setPosition(placedX, placedY);
  };
}

/**
 * Runs `frame(value)` from a repeating counter tween, and hands back the
 * tween with `reapply` for renderers that reset the art every pass.
 */
function loopScale(
  scene: Phaser.Scene,
  target: Movable,
  config: { to: number; duration: number; yoyo: boolean; ease: string },
  scaleAt: (value: number) => [number, number],
): Pulse {
  const scale = centreScaler(target);
  let value = 0;
  const apply = () => scale(...scaleAt(value));
  const tween = scene.tweens.addCounter({
    from: 0,
    ...config,
    repeat: -1,
    onUpdate: (counter) => {
      value = counter.getValue() ?? 0;
      apply();
    },
  }) as Pulse;
  tween.reapply = apply;
  target.once("destroy", () => tween.remove());
  return tween;
}

/**
 * [Tailwind `animate-pulsate`, styles.css pulsate] the DOM's helper-cue
 * pulse: scale 1 -> 1.1 -> 1 about the art's centre over 1s, ease-in-out,
 * forever. Like the CSS it runs whatever the "show animations" setting (the
 * DOM never gates it). Follows the target if a renderer moves it, and stops
 * when the target is destroyed.
 */
export function pulsate(scene: Phaser.Scene, target: Movable): Pulse {
  return loopScale(
    scene,
    target,
    { to: 1, duration: 500, yoyo: true, ease: "Sine.easeInOut" },
    (value) => [1 + 0.1 * value, 1 + 0.1 * value],
  );
}

/**
 * [styles.css bulgeRepeat] a squash to scale(1.15, 0.9) and back in the
 * first 300ms of every 1200ms, about the centre. Ungated, like the CSS.
 */
export function bulgeRepeat(scene: Phaser.Scene, target: Movable): Pulse {
  return loopScale(
    scene,
    target,
    { to: 1200, duration: 1200, yoyo: false, ease: "Linear" },
    (ms) => {
      const f = ms < 150 ? ms / 150 : ms < 300 ? (300 - ms) / 150 : 0;
      return [1 + 0.15 * f, 1 - 0.1 * f];
    },
  );
}

/**
 * [Tailwind `transition-opacity`] the DOM's 150ms opacity ease, for art the
 * DOM fades in and out by toggling opacity (the collect hearts).
 */
export function fadeOpacity(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Image,
  alpha: number,
  onComplete?: () => void,
) {
  return scene.tweens.add({
    targets: target,
    alpha,
    duration: 150,
    // cubic-bezier(0.4, 0, 0.2, 1)
    ease: "Cubic.easeOut",
    onComplete,
  });
}

/** EDG32 tones, as [light, mid, dark] per material. */
export const CHIPS = {
  wood: [0xe4a672, 0xb86f50, 0x733e39],
  leaf: [0x63c74d, 0x3e8948, 0x265c42],
  soil: [0xe4a672, 0xb86f50, 0x743f39],
  stone: [0xffffff, 0xc0cbdc, 0x8b9bb4],
  iron: [0xead4aa, 0xc0cbdc, 0x5a6988],
  gold: [0xfee761, 0xfeae34, 0xf77622],
  crimstone: [0xf6757a, 0xe43b44, 0xa22633],
  sunstone: [0xfee761, 0xf77622, 0xbe4a2f],
  crystal: [0xffffff, 0x2ce8f5, 0x0099db],
} as const;

export type ChipMaterial = keyof typeof CHIPS;

/** Bursts alive at once; beyond this new ones are skipped, not queued. */
const MAX_LIVE_BURSTS = 24;
const liveBursts = new WeakMap<Phaser.Scene, number>();

/**
 * A handful of 1px chips thrown up and out from a point, falling under
 * gravity and vanishing. `count` 5–6 for a tap, ~10 for a node breaking.
 */
export function burst(
  scene: Phaser.Scene,
  options: {
    x: number;
    y: number;
    material: ChipMaterial;
    depth: number;
    count?: number;
    /** Horizontal throw in source px. */
    spread?: number;
    /** Peak upward throw in source px. */
    lift?: number;
    durationMs?: number;
  },
) {
  const live = liveBursts.get(scene) ?? 0;
  if (live >= MAX_LIVE_BURSTS) return;
  liveBursts.set(scene, live + 1);

  const {
    x,
    y,
    material,
    depth,
    count = 6,
    spread = 9,
    lift = 9,
    durationMs = 380,
  } = options;
  const colors = CHIPS[material];

  const chips = Array.from({ length: count }, (_, index) => {
    const rect = scene.add
      .rectangle(x, y, 1, 1, colors[index % colors.length])
      .setDepth(depth);
    return {
      rect,
      // Spread evenly, then jitter, so a burst never clumps to one side.
      vx: ((index + 0.5) / count - 0.5) * 2 * spread + (Math.random() - 0.5),
      up: lift * (0.55 + Math.random() * 0.45),
      // Each chip winks out at its own moment late in the arc.
      life: 0.7 + Math.random() * 0.3,
    };
  });

  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: durationMs,
    onUpdate: (tween) => {
      const t = tween.getValue() ?? 0;
      for (const chip of chips) {
        if (!chip.rect.active) continue;
        // Up-and-over arc: rises to `up` at the midpoint, lands a little
        // below where it started.
        const arc = 4 * chip.up * t * (1 - t) - 3 * t * t;
        chip.rect.setPosition(x + chip.vx * t, y - arc);
        if (t >= chip.life) chip.rect.setVisible(false);
      }
    },
    onComplete: () => {
      chips.forEach((chip) => chip.rect.destroy());
      liveBursts.set(scene, Math.max(0, (liveBursts.get(scene) ?? 1) - 1));
    },
  });
}

/**
 * Flash art solid white for a few frames — the classic "that connected"
 * cue. Skipped when the art already carries a tint that means something
 * (landscaping selection, a dimmed invalid target).
 */
export function hitFlash(scene: Phaser.Scene, target: Movable, ms = 55) {
  if (!target.active || target.isTinted) return;
  target.setTintFill(0xffffff);
  scene.time.delayedCall(ms, () => {
    if (target.active) target.clearTint();
  });
}

/**
 * Move art through a sequence of whole-pixel y offsets (ending on 0), one
 * per step. If anything else repositions the art mid-sequence — a renderer
 * re-syncing it — the sequence abandons itself rather than fight for it, so
 * the art can never be left displaced.
 */
const STEP_REST_Y = "juiceStepRestY";

function stepOffsets(
  scene: Phaser.Scene,
  target: Movable,
  offsets: number[],
  stepMs: number,
) {
  const base = target.y;
  let applied = 0;
  // While the steps run, the art's real rest spot, for press() to restore
  // to (a press mid-hop otherwise left the art 1-2px off its tile).
  target.setData(STEP_REST_Y, base);
  offsets.forEach((offset, index) => {
    const apply = () => {
      if (!target.active) return;
      if (target.y !== base + applied) {
        if (target.getData(STEP_REST_Y) === base) {
          target.setData(STEP_REST_Y, undefined);
        }
        return;
      }
      target.y = base + offset;
      applied = offset;
      if (index === offsets.length - 1) target.setData(STEP_REST_Y, undefined);
    };
    if (index === 0) apply();
    else scene.time.delayedCall(index * stepMs, apply);
  });
}

/** Drop into place from just above: for art that has just appeared. */
export function settle(scene: Phaser.Scene, target: Movable) {
  stepOffsets(scene, target, [-3, -1, 1, 0], 40);
}

type Positioned = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Transform;

export type OverlayMotion = {
  /** Stop early and put the target back at its rest position. */
  remove(): void;
};

/**
 * Drives an overlay's offset along one axis every frame, from `offsetAt`
 * (elapsed ms -> offset in source px). Overlay icons and bubbles sit on top
 * of the world rather than in it, so unlike the art they move by fractional
 * pixels: whole-pixel steps made the `!` alerts jitter. The offset is
 * relative to wherever the target rests: if something else moves it (a
 * re-layout, a landscaping move), the motion carries on from there. Stops
 * when the target is destroyed; `remove` stops it early.
 */
function overlayMotion(
  scene: Phaser.Scene,
  target: Positioned,
  axis: "x" | "y",
  offsetAt: (elapsedMs: number) => number,
): OverlayMotion {
  let base = target[axis];
  let applied = 0;
  const start = scene.time.now;
  const tick = () => {
    if (!target.active) return;
    if (target[axis] !== base + applied) {
      base = target[axis];
      applied = 0;
    }
    const offset = offsetAt(scene.time.now - start);
    if (offset === applied) return;
    target[axis] = base + offset;
    applied = offset;
  };
  scene.events.on("update", tick);
  const remove = () => {
    scene.events.off("update", tick);
    if (target.active && applied !== 0) {
      target[axis] -= applied;
      applied = 0;
    }
  };
  target.once("destroy", () => scene.events.off("update", tick));
  return { remove };
}

/** The CSS `ease` curve's feel between keyframes. */
const easeInOut = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

/**
 * The DOM's `.ready` attention shake [styles.css ready-shake]: once a period,
 * three 1px side-to-side jolts over the first 14% of it, then still. The CSS
 * moves by PIXEL_SCALE CSS px (one source pixel) and eases between its
 * keyframes, so this does too, at sub-pixel precision.
 */
export function readyShake(
  scene: Phaser.Scene,
  target: Positioned,
  periodMs = 4000,
  /**
   * Live gate (the animations setting): a period that starts while it is
   * off stays still, so a toggle takes effect without rebuilding the icon.
   */
  isOn: () => boolean = () => true,
) {
  // Keyframes every 2% of the period, from rest, ending back at rest at 14%.
  const keyframes = [0, 1, -1, 1, -1, 1, -1, 0];
  const segmentMs = periodMs * 0.02;
  const shakeMs = segmentMs * (keyframes.length - 1);
  let period = -1;
  let shaking = false;
  overlayMotion(scene, target, "x", (elapsed) => {
    const current = Math.floor(elapsed / periodMs);
    if (current !== period) {
      period = current;
      shaking = isOn();
    }
    const within = elapsed - current * periodMs;
    if (!shaking || within >= shakeMs) return 0;
    const segment = Math.floor(within / segmentMs);
    const from = keyframes[segment];
    const to = keyframes[segment + 1];
    return from + (to - from) * easeInOut((within % segmentMs) / segmentMs);
  });
}

/**
 * The DOM's `animate-float` [styles.css floating]: a slow bob down and back
 * through 6 CSS px (~2 source px), eased and at sub-pixel precision like the
 * CSS. If something else moves the target, the bob carries on from its new
 * position. Stops when the target is destroyed.
 */
export function floatBob(
  scene: Phaser.Scene,
  target: Positioned,
  {
    periodMs = 3000,
    amplitude = 2,
    isOn = () => true,
  }: {
    periodMs?: number;
    amplitude?: number;
    /** Live gate (the animations setting); off holds the rest position. */
    isOn?: () => boolean;
  } = {},
) {
  return overlayMotion(scene, target, "y", (elapsed) =>
    isOn()
      ? (amplitude * (1 - Math.cos((2 * Math.PI * elapsed) / periodMs))) / 2
      : 0,
  );
}

/** While pressed, where the art springs back to [press]. */
const PRESS_REST_Y = "juicePressRestY";

/**
 * Press feedback: art sinks 1px while the pointer is held on it and springs
 * back on release. Clicks fire on release (so a pan that starts on an entity
 * stays a pan), which leaves the press itself with nothing to show for it —
 * this is the acknowledgement that the touch landed.
 *
 * Returns the release function. Same self-abandoning rule as stepOffsets.
 */
export function press(target: Movable): () => void {
  if (!target.active) return () => undefined;
  // Mid-hop, the rest spot is where the hop started, not where it is now.
  const stepRest = target.getData(STEP_REST_Y) as number | undefined;
  const base = stepRest ?? target.y;
  target.y = base + 1;
  target.setData(PRESS_REST_Y, base);
  return () => {
    if (!target.active) return;
    const rest = target.getData(PRESS_REST_Y) as number | undefined;
    target.setData(PRESS_REST_Y, undefined);
    // Walking moves it by fractions of a pixel: allow for rounding.
    if (rest !== undefined && Math.abs(target.y - (rest + 1)) < 1e-6) {
      target.y = rest;
    }
  };
}

/**
 * The art was moved by `dy` as a whole (an NPC walking): its press and hop
 * rest spots move with it, so a release still springs it back into line.
 */
export function shiftRest(target: Movable, dy: number) {
  if (!target.data) return;
  for (const key of [PRESS_REST_Y, STEP_REST_Y]) {
    const rest = target.getData(key) as number | undefined;
    if (rest !== undefined) target.setData(key, rest + dy);
  }
}
