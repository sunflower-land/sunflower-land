import { LABEL_STYLES } from "components/ui/Label";
import { PIXEL_SCALE } from "features/game/lib/constants";

/**
 * Drawing helpers for the reward box opening.
 *
 * A scene is a pure function of time: it is told when the box was opened and
 * when the prize became known, and draws that moment. The prize comes back
 * with a save, so `prizeAt` can be any distance after `openedAt` - the scene
 * has a "waiting" beat that repeats for as long as the save takes.
 */

/** Size of the stage in CSS pixels. Fits a 375px wide phone. */
export const STAGE = { width: 320, height: 280 };
export const CENTRE = { x: STAGE.width / 2, y: 140 };
/** Where the bottom of a resting box sits. */
export const GROUND = 206;

/** One art-pixel for effects. Boxes are drawn at twice this. */
const UNIT = PIXEL_SCALE;
export const BOX_SCALE = UNIT * 2;
const PRIZE_SIZE = 96;

/** Colours the UI already uses. */
const COLOURS = {
  white: LABEL_STYLES.danger.textColour,
  gold: LABEL_STYLES.warning.background,
  // brown-100 in tailwind.config.js. A canvas can't use its class.
  cream: "#ead4aa",
  ink: LABEL_STYLES.default.textColour,
};

/** The two colours of the light that comes out with a prize. */
export type Glow = { inner: string; outer: string };

const GOLD_GLOW: Glow = { inner: COLOURS.cream, outer: COLOURS.gold };

/** One colour per key chest, matching the trim on that chest's own art. */
export const CHEST_GLOWS = {
  silver: {
    inner: COLOURS.white,
    outer: LABEL_STYLES.default.background,
  },
  green: {
    // The light green in tailwind.config.js. A canvas can't use its class.
    inner: "#63c74d",
    outer: LABEL_STYLES.success.background,
  },
  gold: GOLD_GLOW,
} satisfies Record<string, Glow>;

export type Sprite = HTMLImageElement;

export type Frame = {
  ctx: CanvasRenderingContext2D;
  /** Milliseconds since the scene was mounted. All times share this clock. */
  now: number;
  openedAt?: number;
  prizeAt?: number;
  box?: Sprite;
  /** Everything the player won. Usually one item. */
  prizes: Sprite[];
};

export type OpeningScene = {
  draw: (frame: Frame) => void;
  /** When the prize has landed and can be named. */
  revealedAt: (openedAt: number, prizeAt: number) => number;
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** 0 → 1 progress of a beat that starts at `from` and lasts `duration`. */
export const progress = (now: number, from: number, duration: number) =>
  clamp((now - from) / duration);

export const easeOut = (p: number) => 1 - (1 - p) ** 3;
/** Overshoots by ~10% and settles. */
export const easeOutBack = (p: number) =>
  1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;

const snap = (value: number) => Math.round(value / UNIT) * UNIT;

/** Stable pseudo-random number in [0, 1) so a frame can be redrawn. */
export const noise = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Draws rows `from` to `to` of a sprite, turned around their centre. */
export const drawRows = (
  ctx: CanvasRenderingContext2D,
  sprite: CanvasImageSource & { width: number; height: number },
  {
    from,
    to,
    x = CENTRE.x,
    bottom,
    scaleX = 1,
    scaleY = 1,
    angle = 0,
  }: {
    from: number;
    to: number;
    x?: number;
    bottom: number;
    scaleX?: number;
    scaleY?: number;
    angle?: number;
  },
) => {
  const width = sprite.width * BOX_SCALE * scaleX;
  const height = (to - from) * BOX_SCALE * scaleY;

  ctx.save();
  ctx.translate(x, bottom - height / 2);
  ctx.rotate(angle);
  ctx.drawImage(
    sprite,
    0,
    from,
    sprite.width,
    to - from,
    -width / 2,
    -height / 2,
    width,
    height,
  );
  ctx.restore();
};

/** The light inside a chest. The rim is its back edge, once the lid is off. */
export const drawOpening = (
  ctx: CanvasRenderingContext2D,
  {
    x = CENTRE.x,
    bottom,
    width,
    height,
    hasRim,
    glow,
  }: {
    x?: number;
    bottom: number;
    width: number;
    height: number;
    hasRim: boolean;
    glow: Glow;
  },
) => {
  if (height <= 0) return;

  const rim = hasRim ? BOX_SCALE : 0;
  ctx.fillStyle = COLOURS.ink;
  ctx.fillRect(x - width / 2, bottom - height, width, height);
  ctx.fillStyle = glow.outer;
  ctx.fillRect(
    x - width / 2 + BOX_SCALE,
    bottom - height + rim,
    width - BOX_SCALE * 2,
    height - rim,
  );
  ctx.fillStyle = glow.inner;
  ctx.fillRect(
    x - width / 2 + BOX_SCALE * 3,
    bottom - height + rim,
    width - BOX_SCALE * 6,
    height - rim,
  );
};

const pixel = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  colour: string,
) => {
  ctx.fillStyle = colour;
  ctx.fillRect(snap(x), snap(y), size, size);
};

/** Draws a box standing on `bottom`, squashed around its feet. */
export const drawBox = (
  ctx: CanvasRenderingContext2D,
  box: CanvasImageSource & { width: number; height: number },
  {
    x = CENTRE.x,
    bottom = GROUND,
    scaleX = 1,
    scaleY = 1,
  }: { x?: number; bottom?: number; scaleX?: number; scaleY?: number } = {},
) => {
  const width = box.width * BOX_SCALE * scaleX;
  const height = box.height * BOX_SCALE * scaleY;
  ctx.drawImage(box, x - width / 2, bottom - height, width, height);
};

export const drawShadow = (
  ctx: CanvasRenderingContext2D,
  width: number,
  y = GROUND,
) => {
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = COLOURS.ink;
  ctx.fillRect(
    snap(CENTRE.x - width / 2),
    snap(y - UNIT),
    snap(width),
    UNIT * 2,
  );
  ctx.fillRect(
    snap(CENTRE.x - width / 2 + UNIT * 2),
    snap(y - UNIT * 2),
    snap(width - UNIT * 4),
    UNIT * 4,
  );
  ctx.globalAlpha = 1;
};

/** Draws a sprite centred in a square slot, keeping its aspect ratio. */
const drawFitted = (
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  x: number,
  y: number,
  size: number,
) => {
  if (!sprite.width || !sprite.height) return;

  const scale = size / Math.max(sprite.width, sprite.height);
  const width = sprite.width * scale;
  const height = sprite.height * scale;

  // Wearables ship as large images. Shrinking those without smoothing drops
  // whole pixels, so only upscaled art stays hard-edged.
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.drawImage(sprite, x - width / 2, y - height / 2, width, height);
  ctx.imageSmoothingEnabled = false;
};

/** One prize fills the stage. More share it, in rows of up to four. */
const getPrizeLayout = (count: number) => {
  const columns = Math.min(count, count <= 4 ? 2 : count <= 9 ? 3 : 4);
  const rows = Math.ceil(count / columns);
  const size = PRIZE_SIZE * ([1, 0.7, 0.55, 0.45][columns - 1] ?? 0.45);

  return { columns, rows, size };
};

/** How tall the prizes are together, for standing them on something. */
export const getPrizesHeight = (count: number) => {
  if (!count) return 0;

  const { rows, size } = getPrizeLayout(count);
  return size + (rows - 1) * size * 1.2;
};

export const drawPrizes = (
  ctx: CanvasRenderingContext2D,
  prizes: Sprite[],
  { x = CENTRE.x, y = CENTRE.y - 20, scale = 1 } = {},
) => {
  if (scale <= 0) return;

  const { columns, rows, size } = getPrizeLayout(prizes.length);
  const gap = size * 1.2 * scale;

  prizes.forEach((prize, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, prizes.length - row * columns);

    drawFitted(
      ctx,
      prize,
      x + ((index % columns) - (inRow - 1) / 2) * gap,
      y + (row - (rows - 1) / 2) * gap,
      size * scale,
    );
  });
};

const paintRays = (
  ctx: CanvasRenderingContext2D,
  step: number,
  strength: number,
  y: number,
  glow: Glow,
) => {
  const cell = UNIT * 2;
  const radius = 128 * strength;
  const cells = Math.ceil(radius / cell);
  const turn = step * 0.05;

  for (let row = -cells; row <= cells; row++) {
    for (let column = -cells; column <= cells; column++) {
      const distance = Math.hypot(column, row) / cells;
      if (distance > 1) continue;

      const angle = (Math.atan2(row, column) + turn) / (Math.PI * 2);
      if ((((angle * 10) % 1) + 1) % 1 > 0.5) continue;

      const isEven = (row + column) % 2 === 0;
      if (distance > 0.72 && !isEven) continue;
      if (distance > 0.88 && row % 2 !== 0) continue;

      ctx.fillStyle = distance < 0.45 ? glow.inner : glow.outer;
      // Whole pixels, or neighbouring cells leave hairline seams.
      const left = Math.round(CENTRE.x + column * cell);
      const top = Math.round(y + row * cell);
      ctx.fillRect(
        left,
        top,
        Math.round(CENTRE.x + (column + 1) * cell) - left,
        Math.round(y + (row + 1) * cell) - top,
      );
    }
  }
};

let rays: { canvas: HTMLCanvasElement; key: string } | undefined;

/** Turning sunbeams made of chunky pixels that dither out at the edge. */
export const drawRays = (
  ctx: CanvasRenderingContext2D,
  now: number,
  strength: number,
  y = CENTRE.y - 20,
  glow: Glow = GOLD_GLOW,
) => {
  if (strength <= 0) return;

  // Step the rotation so it reads as sprite animation, not a smooth spin.
  const step = Math.floor(now / 90);
  const key = `${step}|${strength}|${y}|${glow.inner}|${glow.outer}`;

  // The rays are thousands of cells and turn until the prize is collected, so
  // only repaint them when they move. Other frames copy the last painting.
  if (rays?.key !== key) {
    const canvas = rays?.canvas ?? document.createElement("canvas");
    canvas.width = STAGE.width;
    canvas.height = STAGE.height;
    const raysCtx = canvas.getContext("2d");
    if (!raysCtx) return;

    paintRays(raysCtx, step, strength, y, glow);
    rays = { canvas, key };
  }

  ctx.drawImage(rays.canvas, 0, 0);
};

/** A fountain of square sparks thrown from a point. */
export const drawSparks = (
  ctx: CanvasRenderingContext2D,
  age: number,
  {
    y,
    count = 26,
    glow = GOLD_GLOW,
  }: { y: number; count?: number; glow?: Glow },
) => {
  const life = 620;
  if (age < 0 || age > life) return;

  const colours = [COLOURS.white, glow.inner, glow.outer];
  const seconds = age / 1000;

  for (let index = 0; index < count; index++) {
    const angle = noise(index) * Math.PI * 2;
    const speed = 160 + noise(index + 50) * 260;
    const size = UNIT * (age > life * 0.6 ? 1 : 2);

    pixel(
      ctx,
      CENTRE.x + Math.cos(angle) * speed * seconds,
      y + (Math.sin(angle) * speed - 140) * seconds + 620 * seconds * seconds,
      size,
      colours[index % colours.length],
    );
  }
};

const silhouettes = new WeakMap<Sprite, HTMLCanvasElement>();

/** The sprite filled with white, for a one-beat impact flash. */
export const getSilhouette = (sprite: Sprite) => {
  const cached = silhouettes.get(sprite);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = sprite.width;
  canvas.height = sprite.height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.drawImage(sprite, 0, 0);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = COLOURS.white;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  silhouettes.set(sprite, canvas);
  return canvas;
};
