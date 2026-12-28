import type Phaser from "phaser";
import { keepPainted } from "../core/bakedTextures";

/**
 * Small art the banners draw for themselves, written as rows of characters:
 * one character per art pixel, "." for none. All EDG32.
 */
export const COLORS: Record<string, string> = {
  k: "#181425",
  w: "#ffffff",
  p: "#f6757a",
  e: "#e43b44",
  m: "#b55088",
  g: "#63c74d",
  d: "#3e8948",
  y: "#fee761",
  o: "#feae34",
  t: "#f77622",
  r: "#be4a2f",
  c: "#2ce8f5",
  b: "#8fd3ff",
  u: "#0099db",
  // Wood, light to dark.
  1: "#e8b796",
  2: "#b86f50",
  3: "#733e39",
  // The television's casing, light to dark.
  7: "#8b9bb4",
  8: "#5a6988",
  9: "#3a4466",
};

const NEAREST = 1;

/**
 * Draw a texture once; returns its key. `draw` runs again after a lost WebGL
 * context, so it must not read textures that may be gone by then.
 */
export function bakeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
  /** Art it draws that may itself be a canvas [keepPainted]. */
  sources?: readonly unknown[],
): string {
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context);
  const texture = scene.textures.addCanvas(key, canvas);
  texture?.setFilter(NEAREST);
  if (context) keepPainted(texture, context, () => draw(context), sources);
  return key;
}

export function bakePixels(
  scene: Phaser.Scene,
  key: string,
  rows: string[],
): string {
  const width = Math.max(...rows.map((row) => row.length));
  return bakeCanvas(scene, key, width, rows.length, (context) =>
    rows.forEach((row, y) =>
      [...row].forEach((pixel, x) => {
        if (!COLORS[pixel]) return;
        context.fillStyle = COLORS[pixel];
        context.fillRect(x, y, 1, 1);
      }),
    ),
  );
}

/** Mid-strike: the head down on the block, the handle out to the right. */
export const GAVEL = [
  ".kkkkkkkkk",
  "k111222233k",
  "k122222233k",
  "k122222233k",
  ".kwyyyyook",
  "..k122233k",
  "..k122233k",
  "..k122233kkkkkkkkkkkkkkkkkkk",
  "..k122233k111111111111111112k",
  "..k122233k222222222222222223k",
  "..k122233k333333333333333333k",
  "..k122233kkkkkkkkkkkkkkkkkkk",
  "..k122233k",
  "..k122233k",
  ".kwyyyyook",
  "k122222233k",
  "k122222233k",
  "k122222333k",
  ".kkkkkkkkk",
];

/** What the gavel comes down on. */
export const GAVEL_BLOCK = [
  "..kkkkkkkkkkkkkkkkkkkkkk..",
  ".k1111111111111111111122k.",
  ".k2222222222222222222233k.",
  "kkkkkkkkkkkkkkkkkkkkkkkkkk",
  "k111222222222222222222233k",
  "k223333333333333333333333k",
  ".kkkkkkkkkkkkkkkkkkkkkkkk.",
];

/** Wearable cards are 100 art px drawn at 1024: three texels to each. */
const CARD_TEXELS = 300;

/**
 * A big square picture (a wearable's card) redrawn small in a white frame.
 * Rimming it at its own size would need a texture no phone can hold. Returns
 * the key, and the scale that shows it `size` art px wide.
 */
export function bakeCard(
  scene: Phaser.Scene,
  art: string,
  size: number,
): { key: string; scale: number } {
  const rim = Math.round(CARD_TEXELS / size);
  const side = CARD_TEXELS + rim * 2;
  const frame = scene.textures.getFrame(art);
  const source = frame.source.image as CanvasImageSource;
  const key = bakeCanvas(
    scene,
    `event-card|${size}|${art}`,
    side,
    side,
    (context) => {
      context.imageSmoothingEnabled = false;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, side, side);
      context.drawImage(
        source,
        frame.cutX,
        frame.cutY,
        frame.cutWidth,
        frame.cutHeight,
        rim,
        rim,
        CARD_TEXELS,
        CARD_TEXELS,
      );
    },
    [source],
  );
  return { key, scale: size / side };
}

const WEDGES = 12;
/** One wedge pair's turn, in steps: the last leads back into the first. */
const SUNBURST_FRAMES = 12;

/** 4x4 ordered dither: pixel art's way to fade without a soft edge. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Rays turning about a centre, baked pose by pose so their pixels stay
 * square where rotating one image would tilt them. Returns the frames' keys.
 */
export function bakeSunburst(
  scene: Phaser.Scene,
  radius: number,
  color: string,
): string[] {
  const size = radius * 2;
  return Array.from({ length: SUNBURST_FRAMES }, (_, frame) =>
    bakeCanvas(
      scene,
      `event-sunburst|${radius}|${color}|${frame}`,
      size,
      size,
      (context) => {
        context.fillStyle = color;
        const turn = frame / SUNBURST_FRAMES;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const dx = x + 0.5 - radius;
            const dy = y + 0.5 - radius;
            const reach = Math.hypot(dx, dy) / radius;
            // Solid to half way out, then thinning to nothing at the rim.
            const cover = Math.min(1, (1 - reach) * 2);
            if (cover * 16 <= BAYER[(y % 4) * 4 + (x % 4)]) continue;
            const pair = (Math.atan2(dy, dx) / (Math.PI * 2)) * WEDGES + turn;
            if (pair - Math.floor(pair) < 0.5) context.fillRect(x, y, 1, 1);
          }
        }
      },
    ),
  );
}
