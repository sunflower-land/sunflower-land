import type Phaser from "phaser";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { formatNumber } from "lib/utils/formatNumber";
import { fitWidth, outlinedTexture } from "../../core/pixelArt";
import { yieldText } from "../../components/YieldFloat";

/**
 * The animal houses' DOM feedback animations, frame for frame:
 * [styles.css bounce-drop] the produce drop, [Cow.tsx / LevelProgress.tsx
 * <Transition>] the "+N" XP and "Level Up!" texts, and [ProgressBar.tsx
 * AnimatedBar] the XP bar's spring.
 */

/** CSS `cubic-bezier(x1, y1, x2, y2)` as an easing function of progress. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    // Newton first, bisection as the fallback (as browsers do).
    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-5) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 30; i++) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-5) break;
      if (value < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}

const EASE = cubicBezier(0.25, 0.1, 0.25, 1); // CSS `ease`
const EASE_OUT_CUBIC = cubicBezier(0.215, 0.61, 0.355, 1);
const EASE_IN_QUINT = cubicBezier(0.755, 0.05, 0.855, 0.06);
/** Tailwind's `transition` default timing function. */
const TAILWIND_EASE = cubicBezier(0.4, 0, 0.2, 1);

/** CSS px (the DOM board's units) -> world px. */
const css = (px: number) => px / PIXEL_SCALE;

type DropFrame = {
  at: number;
  /** translateX as a fraction of the element's own width. */
  x: number;
  y: number;
  scaleY: number;
  alpha: number;
  /** Timing function into the next keyframe. */
  ease: (t: number) => number;
};

/** [styles.css @keyframes bounce-drop] */
const BOUNCE_DROP: DropFrame[] = [
  { at: 0, x: -0.8, y: 0, scaleY: 1, alpha: 1, ease: EASE_OUT_CUBIC },
  {
    at: 0.4,
    x: -1.4,
    y: css(-20),
    scaleY: 1.1,
    alpha: 1,
    ease: EASE_IN_QUINT,
  },
  {
    at: 0.43,
    x: -1.4,
    y: css(-20),
    scaleY: 1.1,
    alpha: 1,
    ease: EASE_IN_QUINT,
  },
  {
    at: 0.7,
    x: -1.5,
    y: css(-5),
    scaleY: 1.05,
    alpha: 1,
    ease: EASE_IN_QUINT,
  },
  // The 80% block sets `transition-timing-function`, which animations
  // ignore: its segment runs on the default `ease`.
  { at: 0.8, x: -1.6, y: 0, scaleY: 0.95, alpha: 0.5, ease: EASE },
  { at: 0.9, x: -1.7, y: css(-4), scaleY: 1.02, alpha: 0.7, ease: EASE },
  { at: 1, x: -1.7, y: 0, scaleY: 1, alpha: 0, ease: EASE },
];

const sampleDrop = (progress: number) => {
  const next = BOUNCE_DROP.findIndex((frame) => frame.at >= progress);
  if (next <= 0) return BOUNCE_DROP[Math.max(0, next)];
  const from = BOUNCE_DROP[next - 1];
  const to = BOUNCE_DROP[next];
  const t = from.ease((progress - from.at) / (to.at - from.at));
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    x: lerp(from.x, to.x),
    y: lerp(from.y, to.y),
    scaleY: lerp(from.scaleY, to.scaleY),
    alpha: lerp(from.alpha, to.alpha),
  };
};

/** [ProduceDrops.tsx] how long `showDrops` keeps the drops mounted. */
export const DROPS_SHOWN_MS = 1400;
const DROP_MS = 900;
const DROP_STAGGER_MS = 400;
/** `w-4` icon, `mb-0.5` under it. */
const DROP_ICON = css(16);
const DROP_ICON_MARGIN = css(2);
/** `text-xs` line box. */
const DROP_LINE = css(16);

/**
 * [ProduceDrops.tsx] one item's `+N [icon]` row, bouncing out to the left
 * [styles.css .bounce-drop: 0.9s, `forwards`, delayed 400ms per item, origin
 * centre-bottom]. With `forwards` and no `backwards`, a delayed row sits
 * untransformed at its box until its delay ends — that is the shipped look.
 *
 * `box` is the element's absolute box in world px: its left edge, its
 * bottom edge and the y its content is centred on (`items-center`).
 */
export function playProduceDrop(
  scene: Phaser.Scene,
  options: {
    box: { left: number; bottom: number; centreY: number };
    amount: number;
    icon?: string;
    index: number;
    depth: number;
  },
) {
  const { box, amount, icon, index, depth } = options;

  const label = yieldText(scene, 0, `+${formatNumber(amount)}`, "#ffffff");
  label.setOrigin(0, 0.5);
  const textWidth = label.width / PIXEL_SCALE;
  const children: Phaser.GameObjects.GameObject[] = [label];

  let width = textWidth;
  if (icon && scene.textures.exists(icon)) {
    // `img-highlight`: the 1 CSS px white rim.
    const outlined = outlinedTexture(scene, icon, css(1));
    const image = scene.add
      .image(0, 0, outlined?.key ?? icon)
      .setOrigin(0, 0.5);
    if (outlined) {
      const frame = scene.textures.get(icon).get();
      const scale = DROP_ICON / frame.cutWidth;
      image.setScale(outlined.scale * scale);
      image.setX(textWidth - outlined.pad * scale);
    } else {
      fitWidth(image, DROP_ICON);
      image.setX(textWidth);
    }
    children.push(image);
    width += DROP_ICON;
    // The icon's margin box is centred, so the icon sits half its margin up.
    image.setY(box.centreY - box.bottom - DROP_ICON_MARGIN / 2);
  }
  label.setPosition(-width / 2, box.centreY - box.bottom);
  children.forEach((child) => {
    const object = child as unknown as { x: number };
    if (object !== (label as unknown)) object.x -= width / 2;
  });

  // Origin centre-bottom, so scaleY squashes onto the box's bottom edge.
  const originX = box.left + width / 2;
  const container = scene.add
    .container(originX, box.bottom, children)
    .setDepth(depth);

  const apply = (progress: number) => {
    const frame = sampleDrop(progress);
    container.setPosition(originX + frame.x * width, box.bottom + frame.y);
    container.setScale(1, frame.scaleY);
    container.setAlpha(frame.alpha);
  };
  if (index === 0) apply(0);
  const tween = scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: DROP_MS,
    delay: index * DROP_STAGGER_MS,
    onUpdate: (counter) => apply(counter.getValue() ?? 0),
    onComplete: () => apply(1),
  });
  // [Cow.tsx] the drops unmount when the claim lands, mid-animation or not.
  scene.time.delayedCall(DROPS_SHOWN_MS, () => {
    tween.remove();
    container.destroy();
  });
}

/**
 * [Cow.tsx feed XP / LevelProgress.tsx level-up <Transition>]: fades in
 * while rising 16 CSS px over 200ms, holds, then fades out over 100ms.
 * `y` is the text's top edge; the text is centred on `x`.
 */
export function playTransitionText(
  scene: Phaser.Scene,
  options: {
    x: number;
    y: number;
    text: string;
    color: string;
    depth: number;
    /** How long `show` stays true. */
    shownMs: number;
  },
) {
  const { x, y, text, color, depth, shownMs } = options;
  // `text-sm` line box: 20 CSS px, the glyphs centred in it.
  const label = yieldText(scene, x, text, color, y + css(20) / 2)
    .setOrigin(0.5, 0.5)
    .setDepth(depth);
  const restY = label.y;
  const rise = css(16);
  label.setAlpha(0);
  label.setY(restY + rise);
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: 200,
    onUpdate: (counter) => {
      const t = TAILWIND_EASE(counter.getValue() ?? 0);
      label.setAlpha(t);
      label.setY(restY + rise * (1 - t));
    },
  });
  scene.time.delayedCall(shownMs, () => {
    if (!label.active) return;
    const from = label.alpha;
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 100,
      onUpdate: (counter) => {
        if (!label.active) return;
        label.setAlpha(from * (1 - TAILWIND_EASE(counter.getValue() ?? 0)));
      },
      onComplete: () => label.destroy(),
    });
  });
  return label;
}

/**
 * [ProgressBar.tsx AnimatedBar] react-spring `{ tension: 120, friction: 30,
 * clamp: true }` (mass 1): an overdamped spring, so its step response is a
 * closed form. Progress in seconds -> fraction of the way to the target.
 */
const OMEGA = Math.sqrt(120);
const ZETA = 30 / (2 * Math.sqrt(120));
const ROOT_A = -OMEGA * (ZETA - Math.sqrt(ZETA * ZETA - 1));
const ROOT_B = -OMEGA * (ZETA + Math.sqrt(ZETA * ZETA - 1));
export const SPRING_SETTLE_MS = 1200;
export const springStep = (seconds: number) =>
  Math.min(
    1,
    1 -
      (ROOT_B * Math.exp(ROOT_A * seconds) -
        ROOT_A * Math.exp(ROOT_B * seconds)) /
        (ROOT_B - ROOT_A),
  );
