import { SUNNYSIDE } from "assets/sunnyside";
import {
  drawLettering,
  loadLetteringFonts,
  measureLettering,
  standardFace,
  type Face,
  type LetteringTones,
} from "features/farmEngine/eventBanners/pixelLettering";
import {
  PLANK_CENTRE,
  RIBBON,
  RIBBON_ART,
} from "features/farmEngine/eventBanners/ribbon";
import { newCanvas, toPng, type Capture, type Photo } from "./capture";

/**
 * What is printed over a farm photo when the player turns the banner on:
 * the farm's name on a wooden ribbon across the top with how long it has
 * been farmed under it, and the game's address along the bottom. With the
 * banner off the photo is left as it was taken.
 *
 * All of it is pixel art on its own grid, a whole number of the photo's art
 * pixels per pixel, so it stays readable on a big farm.
 */

export type PhotoFrame = {
  /** Left out when the banner is off. */
  banner?: {
    title: string;
    caption: string;
    /** The line along the bottom. */
    footer: string;
  };
};

const TITLE_TONES: LetteringTones = {
  light: 0xffffff,
  body: 0xfee761,
  edge: 0xf77622,
  outline: 0x181425,
};
export const FOOTER_TONES: LetteringTones = {
  light: 0xffffff,
  body: 0xffffff,
  edge: 0x181425,
  outline: 0x181425,
};
/** The day count is the game's reward Label [Label.tsx `warning`]. */
const LABEL_FILL = 0xf09100;
/** Flat text: its rim and extrude are the label's own colour. */
const LABEL_TONES: LetteringTones = {
  light: 0x3e2731,
  body: 0x3e2731,
  edge: LABEL_FILL,
  outline: LABEL_FILL,
};

/** One overlay pixel is this many of the photo's art px across. */
const OVERLAY_ACROSS = 220;
const MAX_OVERLAY_PIXEL = 4;

/** Sizes and gaps, in overlay px. */
const MARGIN = 5;
const FOOTER_HEIGHT = 14;
const FOOTER_BASELINE = 10;
/** The label tucks up between the ribbon's tails, just under its plank. */
const LABEL_TOP = 22;
/** [style.ts pixelizedBorderStyle] the border art's corners. */
const LABEL_BORDER = 2;
/** From the label's edge to the caption's ink. */
const LABEL_PAD = 5;
/** Room either side of the label for its sparkles. */
const SPARKLE_ROOM = 14;
/** Where the title's baseline sits below the plank's centre [GLYPH_ORIGIN_Y]. */
const TITLE_DROP = 4;

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

const SPARKLE_COLORS: Record<string, string> = {
  w: "#ffffff",
  y: "#fee761",
  k: "#181425",
};
const SPARKLE_BIG = [
  "...k...",
  "..kyk..",
  ".kkwkk.",
  "kywwwyk",
  ".kkwkk.",
  "..kyk..",
  "...k...",
];
const SPARKLE_SMALL = [".k.", "kwk", ".k."];

function drawPixels(
  context: CanvasRenderingContext2D,
  rows: string[],
  left: number,
  top: number,
) {
  rows.forEach((row, y) =>
    [...row].forEach((pixel, x) => {
      if (!SPARKLE_COLORS[pixel]) return;
      context.fillStyle = SPARKLE_COLORS[pixel];
      context.fillRect(left + x, top + y, 1, 1);
    }),
  );
}

export const loadImage = (source: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("frame art failed to load"));
    image.src = source;
  });

/** The plank's middle, between its two ends [ribbon.ts]. */
const plankFor = (title: string) =>
  Math.max(
    44,
    Math.round(measureLettering(title, standardFace(title, "display")) / 2) *
      2 -
      12,
  );

export function drawRibbon(
  context: CanvasRenderingContext2D,
  art: HTMLImageElement,
  title: string,
  centreX: number,
  top: number,
) {
  const plank = plankFor(title);
  const left = centreX - plank / 2 - RIBBON.cap;
  const slice = (from: number, width: number, x: number, across: number) =>
    context.drawImage(
      art,
      from,
      0,
      width,
      RIBBON.height,
      x,
      top,
      across,
      RIBBON.height,
    );
  slice(0, RIBBON.cap, left, RIBBON.cap);
  slice(RIBBON.width / 2, 1, left + RIBBON.cap, plank);
  slice(
    RIBBON.width - RIBBON.cap,
    RIBBON.cap,
    left + RIBBON.cap + plank,
    RIBBON.cap,
  );
  drawLettering(
    context,
    title,
    standardFace(title, "display"),
    TITLE_TONES,
    centreX,
    top + PLANK_CENTRE + TITLE_DROP,
  );
}

/** Scratch room around lettering being measured. */
const SCRATCH = { pad: 4, height: 28, baseline: 18 };

/**
 * `text` lettered on a scratch canvas, and where its ink actually is. A
 * font's own measurements include the space after the last letter and room
 * for accents, so text centred by them sits off-centre in a small box.
 */
function inked(text: string, face: Face, tones: LetteringTones) {
  const width = measureLettering(text, face) + SCRATCH.pad * 2;
  const { canvas, context } = newCanvas(width, SCRATCH.height);
  drawLettering(context, text, face, tones, width / 2, SCRATCH.baseline);
  const { data } = context.getImageData(0, 0, width, SCRATCH.height);
  const ink = [
    (tones.body >> 16) & 0xff,
    (tones.body >> 8) & 0xff,
    tones.body & 0xff,
  ];
  let left = width;
  let right = -1;
  let top = SCRATCH.height;
  let bottom = -1;
  for (let y = 0; y < SCRATCH.height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      if (data[at + 3] === 0) continue;
      if (ink.some((value, channel) => data[at + channel] !== value)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return { canvas, left: 0, width, top: 0, height: 0 };
  return {
    canvas,
    left,
    width: right - left + 1,
    top,
    height: bottom - top + 1,
  };
}

/** [Preloader.ts] the world's name-tag face: 3x5 letters on a 5 px pitch. */
const SMALL_FACE = {
  art: "world/Teeny Tiny Pixls5.png",
  first: 32,
  last: 126,
  pitch: 5,
  advance: 4,
  height: 5,
};

/** The caption lettered for its label: the canvas, and where the text is. */
type LabelText = {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  /** What the text is centred by; descenders hang below it. */
  height: number;
  labelHeight: number;
};

/**
 * The caption in the small face, or in a full pixel font (taller, on a taller
 * label) when it has letters the small face lacks.
 */
function letterLabel(caption: string, small: HTMLImageElement): LabelText {
  const codes = Array.from(caption.toUpperCase(), (letter) =>
    letter.codePointAt(0),
  );
  const fits = codes.every(
    (code) =>
      code !== undefined && code >= SMALL_FACE.first && code <= SMALL_FACE.last,
  );
  if (!fits) {
    const face = standardFace(caption, "caption");
    const text = inked(caption, face, LABEL_TONES);
    // Centred by a digit's height, so a descender doesn't lift the line.
    const digit = inked("0", face, LABEL_TONES);
    return {
      canvas: text.canvas,
      left: text.left,
      top: digit.top,
      width: text.width,
      height: digit.height,
      labelHeight: 15,
    };
  }
  // No gap after the last letter.
  const width = codes.length * SMALL_FACE.advance - 1;
  const { canvas, context } = newCanvas(width, SMALL_FACE.height);
  codes.forEach((code, index) =>
    context.drawImage(
      small,
      ((code ?? SMALL_FACE.first) - SMALL_FACE.first) * SMALL_FACE.pitch,
      0,
      SMALL_FACE.advance,
      SMALL_FACE.height,
      index * SMALL_FACE.advance,
      0,
      SMALL_FACE.advance,
      SMALL_FACE.height,
    ),
  );
  // The face's own colour gives way to the label's text colour.
  context.globalCompositeOperation = "source-in";
  context.fillStyle = hex(LABEL_TONES.body);
  context.fillRect(0, 0, width, SMALL_FACE.height);
  return {
    canvas,
    left: 0,
    top: 0,
    width,
    height: SMALL_FACE.height,
    labelHeight: 11,
  };
}

/** The game's Label, drawn from its border art, sparkles either side. */
function drawLabel(
  context: CanvasRenderingContext2D,
  border: HTMLImageElement,
  text: LabelText,
  centreX: number,
  top: number,
) {
  const width = text.width + LABEL_PAD * 2;
  const height = text.labelHeight;
  const left = Math.round(centreX - width / 2);
  const right = left + width;
  const b = LABEL_BORDER;

  context.fillStyle = hex(LABEL_FILL);
  context.fillRect(left + 1, top + 1, width - 2, height - 2);
  // The lettering's rim is the label's colour: keep it inside the border.
  context.save();
  context.beginPath();
  context.rect(left + b, top + b, width - b * 2, height - b * 2);
  context.clip();
  const below = text.canvas.height - text.top;
  context.drawImage(
    text.canvas,
    text.left,
    text.top,
    text.width,
    below,
    left + LABEL_PAD,
    top + Math.round((height - text.height) / 2),
    text.width,
    below,
  );
  context.restore();

  // The border art nine-sliced: corners as they are, edges stretched.
  const far = border.width - b;
  const middle = border.width - b * 2;
  const columns = [
    [0, b, left, b],
    [b, middle, left + b, width - b * 2],
    [far, b, right - b, b],
  ];
  const rows = [
    [0, b, top, b],
    [b, middle, top + b, height - b * 2],
    [far, b, top + height - b, b],
  ];
  rows.forEach(([sy, sh, dy, dh], row) =>
    columns.forEach(([sx, sw, dx, dw], column) => {
      if (row === 1 && column === 1) return;
      context.drawImage(border, sx, sy, sw, sh, dx, dy, dw, dh);
    }),
  );

  const middleY = top + Math.floor(height / 2);
  drawPixels(context, SPARKLE_BIG, left - 10, middleY - 2);
  drawPixels(context, SPARKLE_SMALL, left - 5, middleY + 4);
  drawPixels(context, SPARKLE_BIG, right + 3, middleY - 3);
  drawPixels(context, SPARKLE_SMALL, right + 8, middleY + 4);
}

/** Print the frame over the capture and encode it; the caller revokes the URL. */
export async function framePhoto(
  capture: Capture,
  frame: PhotoFrame,
): Promise<Photo> {
  const { banner } = frame;
  if (banner) {
    const { title, caption, footer } = banner;
    await loadLetteringFonts(title + caption + footer, [
      standardFace(title, "display"),
      standardFace(caption, "caption"),
      standardFace(footer, "caption"),
    ]);
  }
  const art = banner
    ? await Promise.all([
        loadImage(RIBBON_ART),
        loadImage(SUNNYSIDE.ui.orangeBorder),
        loadImage(SMALL_FACE.art),
      ])
    : undefined;

  const { scale, artWidth, artHeight } = capture;
  // The photo's art px per overlay px.
  const pixel = Math.max(
    1,
    Math.min(MAX_OVERLAY_PIXEL, Math.round(artWidth / OVERLAY_ACROSS)),
  );
  const size = pixel * scale;
  const framed = newCanvas(capture.canvas.width, capture.canvas.height);
  framed.context.drawImage(capture.canvas, 0, 0);

  // Each piece is drawn at the overlay's own grid, then scaled up whole and
  // centred on the photo.
  const print = (
    width: number,
    height: number,
    top: number,
    draw: (context: CanvasRenderingContext2D, centreX: number) => void,
  ) => {
    const piece = newCanvas(width, height);
    draw(piece.context, Math.round(width / 2));
    framed.context.drawImage(
      piece.canvas,
      Math.round((framed.canvas.width - width * size) / 2),
      top,
      width * size,
      height * size,
    );
  };

  if (banner && art) {
    const [ribbonArt, borderArt, smallFace] = art;
    const text = letterLabel(banner.caption, smallFace);
    const width = Math.max(
      plankFor(banner.title) + RIBBON.cap * 2,
      text.width + (LABEL_PAD + SPARKLE_ROOM) * 2,
    );
    // A pixel spare under the label for its sparkles.
    const height = LABEL_TOP + text.labelHeight + 1;
    print(width, height, MARGIN * size, (context, centreX) => {
      drawRibbon(context, ribbonArt, banner.title, centreX, 0);
      drawLabel(context, borderArt, text, centreX, LABEL_TOP);
    });
    print(
      measureLettering(banner.footer, standardFace(banner.footer, "caption")) +
        8,
      FOOTER_HEIGHT,
      framed.canvas.height - (FOOTER_HEIGHT + MARGIN - 2) * size,
      (context, centreX) =>
        drawLettering(
          context,
          banner.footer,
          standardFace(banner.footer, "caption"),
          FOOTER_TONES,
          centreX,
          FOOTER_BASELINE,
        ),
    );
  }

  return {
    url: URL.createObjectURL(await toPng(framed.canvas)),
    artWidth,
    artHeight,
  };
}
