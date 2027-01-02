import Phaser from "phaser";
import type { PaintColour } from "features/game/types/paint";
import { keepPainted } from "./bakedTextures";

/**
 * Painted collectibles: a recoloured copy of a texture, baked once per
 * (texture, colour) into a canvas texture and drawn like any other sprite.
 * Nothing runs per frame and painted sprites still batch with the farm.
 *
 * Each paint is an 8-shade ramp, dark to light, hue-shifted the way the art
 * is shaded (darks lean cool, lights lean warm or cyan). The art's distinct
 * shades are spread over shades 1-6 ("Rich"): the darkest shade is kept for
 * outlines and the palest tint is left out, so whites read as the paint's
 * colour rather than as near-white.
 */
export const PAINT_RAMPS: Record<PaintColour, readonly string[]> = {
  Blue: [
    "#181425",
    "#262b44",
    "#1d3a6e",
    "#124e89",
    "#1a74b8",
    "#0099db",
    "#2ce8f5",
    "#b9f5fb",
  ],
  Red: [
    "#3e2731",
    "#5c2434",
    "#a22633",
    "#c9303c",
    "#e43b44",
    "#f6757a",
    "#f7a5a0",
    "#fbd6cf",
  ],
  Green: [
    "#193c3e",
    "#265c42",
    "#2f7445",
    "#3e8948",
    "#52a84b",
    "#63c74d",
    "#a6dd5f",
    "#e0f08a",
  ],
  Purple: [
    "#181425",
    "#2e2245",
    "#4a2b5e",
    "#68386c",
    "#8e4579",
    "#b55088",
    "#e07aa6",
    "#f4b6c9",
  ],
  Gold: [
    "#3e2731",
    "#7e4c37",
    "#a65b0b",
    "#f28510",
    "#fba017",
    "#ffc111",
    "#fdd045",
    "#fceba0",
  ],
};

/** Ramp shades the art's own shades are spread over. */
const FILL_FROM = 1;
const FILL_TO = 6;
/** Below this alpha a pixel is a baked shadow, left as it is. */
const SOLID_ALPHA = 200;
/** Relative luminance (0-255) below which a dark edge pixel is an outline. */
const OUTLINE_LUMINANCE = 60;

const hex = (colour: string): [number, number, number] => [
  parseInt(colour.slice(1, 3), 16),
  parseInt(colour.slice(3, 5), 16),
  parseInt(colour.slice(5, 7), 16),
];

const luminance = (r: number, g: number, b: number) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

const linear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/**
 * Perceived lightness (CIELAB L*, 0-100). Plain luminance rates saturated
 * reds and blues as dark, which sinks a red hat to the ramp's near-black.
 */
const lightness = (r: number, g: number, b: number) => {
  const y = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
};

/**
 * Recolour `pixels` in place with `colour`'s ramp. The whole item is
 * painted. The art's distinct shades are ranked by lightness and placed on
 * the ramp halfway between their rank (every shade stays distinct) and
 * their actual lightness (the original contrast survives). Outlines (the
 * art's darkest colour along its silhouette) take the ramp's darkest shade.
 */
export function paintPixels(pixels: ImageData, colour: PaintColour) {
  const ramp = PAINT_RAMPS[colour].map(hex);
  const { data, width, height } = pixels;
  const count = width * height;

  const solid = (p: number) => data[p * 4 + 3] >= SOLID_ALPHA;
  const lum = (p: number) =>
    luminance(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]);

  let darkest = Infinity;
  for (let p = 0; p < count; p++) {
    if (solid(p)) darkest = Math.min(darkest, lum(p));
  }
  const outlineColour = (p: number) => {
    const l = lum(p);
    return l < OUTLINE_LUMINANCE && l <= Math.max(darkest, 40) + 2;
  };
  const onSilhouette = (p: number) => {
    const x = p % width;
    const y = (p - x) / width;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) return true;
      if (!solid(ny * width + nx)) return true;
    }
    return false;
  };

  const fill: number[] = [];
  const outline: number[] = [];
  const levels = new Set<number>();
  const level = (p: number) =>
    Math.round(lightness(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]));
  for (let p = 0; p < count; p++) {
    if (!solid(p)) continue;
    if (outlineColour(p)) {
      if (onSilhouette(p)) outline.push(p);
      continue;
    }
    fill.push(p);
    levels.add(level(p));
  }

  const sorted = [...levels].sort((a, b) => a - b);
  const k = sorted.length;
  const min = sorted[0];
  const max = sorted[k - 1];
  const shadeFor = new Map<number, number>();
  sorted.forEach((l, i) => {
    // One-shade art is all face (a joined tile has no lip): paint it light,
    // like the face of art that has a darker shade too.
    const rank = k === 1 ? 1 : i / (k - 1);
    const value = max === min ? 1 : (l - min) / (max - min);
    shadeFor.set(
      l,
      FILL_FROM + Math.round(((rank + value) / 2) * (FILL_TO - FILL_FROM)),
    );
  });

  const set = (p: number, [r, g, b]: [number, number, number]) => {
    data[p * 4] = r;
    data[p * 4 + 1] = g;
    data[p * 4 + 2] = b;
  };
  fill.forEach((p) => set(p, ramp[shadeFor.get(level(p)) ?? FILL_FROM]));
  outline.forEach((p) => set(p, ramp[0]));
}

/** The texture key a painted copy of `key` is registered under. */
export const paintedKey = (key: string, colour: PaintColour) =>
  `paint:${colour}:${key}`;

/**
 * Register a painted copy of texture `key` (if it isn't already) and return
 * its key, or `key` itself when the source can't be read.
 *
 * Every frame of the source keeps its name and rect, so a painted
 * spritesheet animates with the same frame indices. A texture that borrows
 * a shared atlas page is cropped to its own rect first, so only its pixels
 * are painted and the ramp is fitted to its shades alone.
 */
export function ensurePaintedTexture(
  scene: Phaser.Scene,
  key: string,
  colour: PaintColour,
): string {
  const target = paintedKey(key, colour);
  const textures = scene.textures;
  if (textures.exists(target)) return target;
  if (!textures.exists(key)) return key;

  const source = textures.get(key);
  const base = source.get("__BASE");
  const image = source.getSourceImage() as CanvasImageSource & {
    width: number;
    height: number;
  };
  // An atlas alias is a lone __BASE frame inside a bigger page: crop to it.
  const crop =
    source.frameTotal <= 1 &&
    (base.cutX !== 0 ||
      base.cutY !== 0 ||
      base.cutWidth !== image.width ||
      base.cutHeight !== image.height);
  const sx = crop ? base.cutX : 0;
  const sy = crop ? base.cutY : 0;
  const width = crop ? base.cutWidth : image.width;
  const height = crop ? base.cutHeight : image.height;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return key;

  const draw = () => {
    context.clearRect(0, 0, width, height);
    context.drawImage(image, sx, sy, width, height, 0, 0, width, height);
    let pixels: ImageData;
    try {
      pixels = context.getImageData(0, 0, width, height);
    } catch {
      // A cross-origin image without CORS taints the canvas.
      return false;
    }
    paintPixels(pixels, colour);
    context.putImageData(pixels, 0, 0);
  };
  if (draw() === false) return key;

  const painted = textures.addCanvas(target, canvas);
  if (!painted) return key;
  if (!crop) {
    source.getFrameNames().forEach((name) => {
      const frame = source.get(name);
      painted.add(
        name,
        0,
        frame.cutX,
        frame.cutY,
        frame.cutWidth,
        frame.cutHeight,
      );
    });
  }
  painted.setFilter(Phaser.Textures.FilterMode.NEAREST);
  // The source may itself be a canvas (a padded sheet): it repaints first.
  keepPainted(painted, context, draw, [image]);
  return target;
}

/**
 * Point `object` at the painted copy of its texture, or back at the
 * original when `colour` is undefined. An animated sprite gets a painted
 * copy of its loop, built from the original's frame list.
 */
export function applyPaint(
  scene: Phaser.Scene,
  object: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite,
  colour: PaintColour | undefined,
) {
  const current = object.texture.key;
  const originalKey = current.startsWith("paint:")
    ? current.slice(current.indexOf(":", 6) + 1)
    : current;
  const wanted = colour
    ? ensurePaintedTexture(scene, originalKey, colour)
    : originalKey;

  if ("anims" in object && object.anims.currentAnim) {
    const anim = object.anims.currentAnim;
    const baseAnimKey = anim.key.startsWith("paint:")
      ? anim.key.slice(anim.key.indexOf(":", 6) + 1)
      : anim.key;
    const animKey = colour ? paintedKey(baseAnimKey, colour) : baseAnimKey;
    if (anim.key === animKey) return;
    if (colour && !scene.anims.exists(animKey)) {
      const original = scene.anims.get(baseAnimKey);
      if (!original) return;
      scene.anims.create({
        key: animKey,
        frames: original.frames.map((frame) => ({
          key: wanted,
          frame: frame.textureFrame,
          duration: frame.duration,
        })),
        frameRate: original.frameRate,
        repeat: original.repeat,
      });
    }
    object.play(animKey);
    return;
  }

  if (current !== wanted) object.setTexture(wanted, object.frame.name);
}
