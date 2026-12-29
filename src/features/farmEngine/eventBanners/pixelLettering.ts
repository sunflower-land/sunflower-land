import type Phaser from "phaser";
import { keepPainted } from "../core/bakedTextures";
import { uiFontFamily } from "../core/uiFont";

/**
 * Lettering drawn as pixel art: each glyph is rasterised at the pixel font's
 * own grid, hardened to on/off pixels, then given a dark outline and a one
 * pixel extrude, and shown NEAREST like any sprite. Unlike a canvas Text
 * [outlinedText.ts] its pixels are the same size as the art around it, and
 * each letter is its own image so a title can be animated letter by letter.
 */

export type LetteringTones = {
  /** Top edge of each stroke, then its body. */
  light: number;
  body: number;
  /** The one-pixel extrude under the strokes. */
  edge: number;
  outline: number;
};

/** The grid each pixel face is drawn on; the rest of them use 16. */
const FACE_GRID: Record<string, number> = { Ark: 12 };
const DEFAULT_GRID = 16;

/** Faces that don't survive being hardened, and what stands in for them. */
const DISPLAY_FACE: Record<string, string> = {
  Basic: "Secondary",
  "sans-serif": "Secondary",
  "Paytone One": "Secondary",
  "Russo One": "Born2bSporty",
};

export type LetteringWeight = "display" | "caption";

export type Face = { font: string; family: string };

const faceOf = (family: string): Face => ({
  family,
  font: `${FACE_GRID[family] ?? DEFAULT_GRID}px "${family}", sans-serif`,
});

/** The player's own Settings font. */
function faceFor(weight: LetteringWeight): Face {
  // `"Basic", sans-serif` -> Basic
  const chosen = uiFontFamily().split(",")[0].replace(/"/g, "").trim();
  return faceOf(
    weight === "display" ? (DISPLAY_FACE[chosen] ?? chosen) : chosen,
  );
}

const ASCII = /^[\x20-\x7e]*$/;
const LATIN = /^[\x20-\x7e\p{Script=Latin}]*$/u;
const LATIN_OR_CYRILLIC = /^[\x20-\x7e\p{Script=Latin}\p{Script=Cyrillic}]*$/u;

/**
 * The same pixel face for everyone, whatever font or language they play in:
 * the game's default, or for a line with letters it lacks, the pixel face
 * that has them all. One face per line, so its letters always match.
 */
export function standardFace(text: string, weight: LetteringWeight): Face {
  if (weight === "display") {
    if (ASCII.test(text)) return faceOf("Secondary");
    return faceOf(LATIN_OR_CYRILLIC.test(text) ? "Born2bSporty" : "Ark");
  }
  if (ASCII.test(text)) return faceOf("Basic");
  if (LATIN.test(text)) return faceOf("BasicVi");
  return faceOf(LATIN_OR_CYRILLIC.test(text) ? "Basis33" : "Ark");
}

/**
 * Canvas text can't lazily pull a webfont: have it in memory first. The
 * player's own faces, unless given others.
 */
export async function loadLetteringFonts(
  text: string,
  faces: Face[] = [faceFor("display"), faceFor("caption")],
) {
  try {
    await Promise.all(faces.map(({ font }) => document.fonts.load(font, text)));
  } catch {
    // The canvas falls back to sans-serif.
  }
}

const splitGraphemes = (text: string): string[] =>
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? [...new Intl.Segmenter().segment(text)].map(({ segment }) => segment)
    : Array.from(text);

/** Room around a glyph for the outline, and for the extrude below it. */
const PAD = 1;
const EXTRUDE = 1;
/** Rows reserved above and below the baseline: tall accents, descenders. */
const ASCENT = 16;
const DESCENT = 6;
/**
 * Glyphs are drawn this many times larger and read back in blocks: drawn at
 * the grid itself, the browser's smoothing greys out thin diagonals.
 */
const OVERSAMPLE = 4;
/** Share of a block that must be inked for its pixel to be on. */
const COVERAGE_ON = 0.45;

export type Glyph = {
  key: string;
  /** Centre of the glyph, in art px from the centre of the line. */
  x: number;
};

export type Lettering = { glyphs: Glyph[]; width: number };

const rgb = (color: number) => [
  (color >> 16) & 0xff,
  (color >> 8) & 0xff,
  color & 0xff,
];

/**
 * One glyph on its own canvas: the ink starts PAD + 1 px in, on a baseline
 * PAD + ASCENT px down. `draw` paints it again.
 */
function paintGlyph(
  grapheme: string,
  font: string,
  advance: number,
  tones: LetteringTones,
) {
  // Overhanging strokes get a pixel of slack on both sides.
  const width = advance + 2 + PAD * 2;
  const height = ASCENT + DESCENT + PAD * 2 + EXTRUDE;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return undefined;

  const large = document.createElement("canvas");
  large.width = width * OVERSAMPLE;
  large.height = height * OVERSAMPLE;
  const ink = large.getContext("2d", { willReadFrequently: true });
  if (!ink) return undefined;
  ink.scale(OVERSAMPLE, OVERSAMPLE);
  ink.font = font;
  ink.textBaseline = "alphabetic";
  ink.fillText(grapheme, PAD + 1, PAD + ASCENT);
  const source = ink.getImageData(0, 0, large.width, large.height).data;
  const coverage = new Float32Array(width * height);
  for (let y = 0; y < large.height; y++) {
    for (let x = 0; x < large.width; x++) {
      const pixel =
        Math.floor(y / OVERSAMPLE) * width + Math.floor(x / OVERSAMPLE);
      coverage[pixel] +=
        source[(y * large.width + x) * 4 + 3] / 255 / OVERSAMPLE ** 2;
    }
  }
  const on = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < width &&
    y < height &&
    coverage[y * width + x] >= COVERAGE_ON;
  // The strokes with their extrude: what the outline goes round.
  const solid = (x: number, y: number) => on(x, y) || on(x, y - EXTRUDE);

  const out = context.createImageData(width, height);
  const paint = (x: number, y: number, color: number) =>
    out.data.set([...rgb(color), 255], (y * width + x) * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (on(x, y)) paint(x, y, on(x, y - 1) ? tones.body : tones.light);
      else if (solid(x, y)) paint(x, y, tones.edge);
      else {
        const rim = [-1, 0, 1].some((dy) =>
          [-1, 0, 1].some((dx) => solid(x + dx, y + dy)),
        );
        if (rim) paint(x, y, tones.outline);
      }
    }
  }
  const draw = () => context.putImageData(out, 0, 0);
  draw();
  return { canvas, context, draw };
}

function bakeGlyph(
  scene: Phaser.Scene,
  key: string,
  grapheme: string,
  font: string,
  advance: number,
  tones: LetteringTones,
) {
  const glyph = paintGlyph(grapheme, font, advance, tones);
  if (!glyph) return false;
  const texture = scene.textures.addCanvas(key, glyph.canvas);
  texture?.setFilter(1 /* NEAREST */);
  keepPainted(texture, glyph.context, glyph.draw);
  return true;
}

/** How wide `text` letters, in art px. */
export function measureLettering(text: string, face: Face) {
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) return 0;
  measure.font = face.font;
  return Math.round(measure.measureText(text).width);
}

/**
 * The same lettering drawn straight onto a 2D canvas (a photo, not a scene):
 * `text` centred on `centreX`, on the baseline `baselineY`. Call after
 * loadLetteringFonts.
 */
export function drawLettering(
  context: CanvasRenderingContext2D,
  text: string,
  { font }: Face,
  tones: LetteringTones,
  centreX: number,
  baselineY: number,
) {
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) return;
  measure.font = font;
  const start = Math.round(centreX - measure.measureText(text).width / 2);
  let prefix = "";
  splitGraphemes(text).forEach((grapheme) => {
    const left = Math.round(measure.measureText(prefix).width);
    prefix += grapheme;
    if (!grapheme.trim()) return;
    const advance = Math.ceil(measure.measureText(grapheme).width);
    const glyph = paintGlyph(grapheme, font, advance, tones);
    if (!glyph) return;
    context.drawImage(
      glyph.canvas,
      start + left - (PAD + 1),
      Math.round(baselineY) - (PAD + ASCENT),
    );
  });
}

/**
 * Bake `text` into one texture per letter. Call after loadLetteringFonts;
 * `bakedKeys` collects the textures made, for the owner to remove.
 */
export function bakeLettering(
  scene: Phaser.Scene,
  text: string,
  weight: LetteringWeight,
  tones: LetteringTones,
  bakedKeys: Set<string>,
): Lettering {
  const { font } = faceFor(weight);
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) return { glyphs: [], width: 0 };
  measure.font = font;

  const graphemes = splitGraphemes(text);
  const width = Math.round(measure.measureText(text).width);
  const toneKey = Object.values(tones).join("-");
  let prefix = "";
  const glyphs = graphemes.flatMap((grapheme): Glyph[] => {
    const left = Math.round(measure.measureText(prefix).width);
    prefix += grapheme;
    if (!grapheme.trim()) return [];
    const advance = Math.ceil(measure.measureText(grapheme).width);
    const key = `event-letter|${font}|${toneKey}|${grapheme}`;
    if (!scene.textures.exists(key)) {
      if (!bakeGlyph(scene, key, grapheme, font, advance, tones)) return [];
      bakedKeys.add(key);
    }
    return [{ key, x: left + advance / 2 - width / 2 }];
  });
  return { glyphs, width };
}

/** Where a glyph's baseline sits in its texture, as an origin. */
export const GLYPH_ORIGIN_Y =
  (PAD + ASCENT - 4) / (ASCENT + DESCENT + PAD * 2 + EXTRUDE);
