import type Phaser from "phaser";
import { formatNumber } from "lib/utils/formatNumber";
import { queueImage, runLoader } from "../core/assets";
import { fitWidth } from "../core/pixelArt";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { DPR } from "../core/rendering";

/** [styles.css .yield-text] the React farm's yield face, from the CDN. */
const YIELD_FONT = "Teeny";
let yieldFontLoad: Promise<unknown> | undefined;
/** Set once the load settles: later texts are drawn right the first time. */
let yieldFontSettled = false;
const loadYieldFont = () => {
  if (typeof document === "undefined" || !document.fonts?.load) {
    return Promise.resolve();
  }
  yieldFontLoad ??= document.fonts
    .load(`12px ${YIELD_FONT}`)
    .catch(() => [])
    .finally(() => {
      yieldFontSettled = true;
    });
  return yieldFontLoad;
};

/**
 * [styles.css .yield-text] white Teeny at 12 CSS px, 1px letter spacing and
 * a 2px black outline (the 8-way text-shadow), counter-scaled by
 * PIXEL_SCALE so it reads the same size as the DOM text.
 */
export function yieldText(
  scene: Phaser.Scene,
  x: number,
  text: string,
  color: string,
  y = 0,
): Phaser.GameObjects.Text {
  const label = scene.add
    .text(x, y, text, {
      fontFamily: `"${YIELD_FONT}", monospace`,
      fontSize: "12px",
      color,
      stroke: "#000000",
      strokeThickness: 4,
      resolution: DPR * PIXEL_SCALE,
    })
    .setLetterSpacing(1)
    .setScale(1 / PIXEL_SCALE);
  // Re-rasterise once the face arrives, only while it is still loading.
  const load = loadYieldFont();
  if (!yieldFontSettled) {
    void load.then(() => {
      if (label.active) label.updateText();
    });
  }
  return label;
}

/**
 * Transient in-scene "+N" feedback (the DOM Depleting-component and Plot
 * yield floats), in the React farm's yield text [styles.css .yield-text],
 * popping past full size, settling, then drifting up and fading. Optional
 * leading icon; self-destroys.
 */
export function playYieldFloat(
  scene: Phaser.Scene,
  options: {
    x: number;
    y: number;
    amount: number;
    /** Appended to the number, e.g. "XP" -> "+10XP" [LandPet.tsx]. */
    suffix?: string;
    color?: string;
    icon?: string;
    /** Icon width in source px. */
    iconWidth?: number;
    depth: number;
    durationMs?: number;
    /**
     * "center": `x` is the centre of icon + number, like the DOM's
     * `flex justify-center` strips; default "left" starts them at `x`.
     */
    align?: "left" | "center";
    /**
     * Print the amount as JS does (`+${amount}`) instead of formatNumber's
     * 2dp, like the node Depleting components [DepletingTree.tsx].
     */
    raw?: boolean;
  },
) {
  const {
    x,
    y,
    amount,
    suffix = "",
    // [DepletingTree.tsx] `yield-text text-white`; crops pass their colour.
    color = "#ffffff",
    icon,
    iconWidth = 10,
    depth,
    durationMs = 2000,
    align = "left",
    raw = false,
  } = options;

  // Renderers queue their yield icons up front, but if one slipped through
  // (or a boost drops an unexpected item), load it now rather than rendering
  // Phaser's missing-texture square.
  if (icon && !scene.textures.exists(icon)) {
    queueImage(scene, icon);
    void runLoader(scene).then(() => {
      if (!scene.sys.isActive()) return;
      // One attempt: an icon that failed to load must not re-queue forever.
      // The number still floats, like the DOM's broken <img> beside it.
      playYieldFloat(
        scene,
        scene.textures.exists(icon) ? options : { ...options, icon: undefined },
      );
    });
    return;
  }

  const children: Phaser.GameObjects.GameObject[] = [];
  let cursor = 0;

  if (icon) {
    const image = scene.add.image(cursor, 0, icon).setOrigin(0, 0.5);
    // Exactly iconWidth: the number is laid out after it. Drawing native
    // (SUNNYSIDE/ITEM_DETAILS icons are 16-32px) put the icon on top of it.
    fitWidth(image, iconWidth);
    children.push(image);
    cursor += iconWidth + 2;
  }

  const sign = amount < 0 ? "-" : "+";
  const label = yieldText(
    scene,
    cursor,
    `${sign}${raw ? Math.abs(amount) : formatNumber(Math.abs(amount))}${suffix}`,
    color,
  );
  label.setOrigin(0, 0.55);
  children.push(label);

  if (align === "center") {
    const half = (cursor + label.displayWidth) / 2;
    children.forEach((child) => {
      const placed = child as
        | Phaser.GameObjects.Image
        | Phaser.GameObjects.Text;
      placed.setX(placed.x - half);
    });
  }

  const container = scene.add.container(x, y, children).setDepth(depth);
  container.setAlpha(0);
  container.setScale(0.6);

  // [project-ii DamageNumber] pop past full, settle, drift up, fade the tail.
  const POP_MS = 120;
  const SETTLE_MS = 100;
  const RISE_PX = 10;
  const fadeMs = Math.round(durationMs * 0.35);
  const driftMs = Math.max(1, durationMs - POP_MS - SETTLE_MS);

  scene.tweens.add({
    targets: container,
    scale: 1.3,
    alpha: 1,
    duration: POP_MS,
    ease: "Quad.easeOut",
    onComplete: () => {
      if (!container.active) return;
      scene.tweens.add({
        targets: container,
        scale: 1,
        duration: SETTLE_MS,
        ease: "Quad.easeOut",
      });
      scene.tweens.add({
        targets: container,
        y: y - RISE_PX,
        duration: driftMs,
        ease: "Sine.easeOut",
      });
      scene.tweens.add({
        targets: container,
        alpha: 0,
        delay: Math.max(0, driftMs - fadeMs),
        duration: fadeMs,
        onComplete: () => container.destroy(),
      });
    },
  });
}
