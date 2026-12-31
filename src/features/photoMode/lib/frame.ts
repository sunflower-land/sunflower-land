import { SUNNYSIDE } from "assets/sunnyside";
import {
  drawLettering,
  loadLetteringFonts,
  measureLettering,
  standardFace,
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
 * pixels per pixel, so it stays readable on a big farm. Only the caption is
 * finer, to be smaller than the title in the same lettering.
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
/** From the label's edge to the caption's outline, at the sides. */
const LABEL_PAD = 5;
/** From the label's border to the caption's outline, above and below. */
const LABEL_GAP = 1;
/** The caption's pixels are this many times finer than the title's. */
const CAPTION_SHRINK = 2;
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

/** The caption lettered for its label: the canvas, and where the text is. */
type LabelText = {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
  /** The label that fits it, in overlay px. */
  labelWidth: number;
  labelHeight: number;
};

/**
 * The caption in the title's own lettering, printed at half the title's size
 * [CAPTION_SHRINK] so it reads as a subtitle, and where its pixels actually
 * are. A font's own measurements include the space after the last letter and
 * room for accents, so text centred by them sits off-centre in a small box.
 * `shrink` is how many of its pixels fit across one of the overlay's.
 */
function letterLabel(caption: string, shrink: number): LabelText {
  // Capitals: no descenders, so the label stays short.
  const text = caption.toUpperCase();
  const face = standardFace(text, "display");
  const width = measureLettering(text, face) + SCRATCH.pad * 2;
  const { canvas, context } = newCanvas(width, SCRATCH.height);
  drawLettering(context, text, face, TITLE_TONES, width / 2, SCRATCH.baseline);
  const { data } = context.getImageData(0, 0, width, SCRATCH.height);
  let left = width;
  let right = -1;
  let top = SCRATCH.height;
  let bottom = -1;
  for (let y = 0; y < SCRATCH.height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  const box =
    right < 0
      ? { left: 0, width, top: 0, height: 0 }
      : { left, width: right - left + 1, top, height: bottom - top + 1 };
  return {
    canvas,
    ...box,
    // Even, so the label sits exactly on the photo's middle.
    labelWidth: Math.ceil(box.width / shrink / 2) * 2 + LABEL_PAD * 2,
    labelHeight:
      Math.ceil(box.height / shrink) + (LABEL_BORDER + LABEL_GAP) * 2,
  };
}

/** The game's Label, still blank, from its border art; sparkles either side. */
function drawLabel(
  context: CanvasRenderingContext2D,
  border: HTMLImageElement,
  text: LabelText,
  centreX: number,
  top: number,
) {
  const { labelWidth: width, labelHeight: height } = text;
  const left = Math.round(centreX - width / 2);
  const right = left + width;
  const b = LABEL_BORDER;

  context.fillStyle = hex(LABEL_FILL);
  context.fillRect(left + 1, top + 1, width - 2, height - 2);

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
    await loadLetteringFonts(title + caption.toUpperCase() + footer, [
      standardFace(title, "display"),
      standardFace(caption.toUpperCase(), "display"),
      standardFace(footer, "caption"),
    ]);
  }
  const art = banner
    ? await Promise.all([
        loadImage(RIBBON_ART),
        loadImage(SUNNYSIDE.ui.orangeBorder),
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
    const [ribbonArt, borderArt] = art;
    // Photo pixels per caption pixel: whole, so it is only about half the size
    // of the title when the overlay's pixels are an odd number across.
    const fine = Math.round(size / CAPTION_SHRINK);
    const text = letterLabel(banner.caption, size / fine);
    const width = Math.max(
      plankFor(banner.title) + RIBBON.cap * 2,
      text.labelWidth + SPARKLE_ROOM * 2,
    );
    // A pixel spare under the label for its sparkles.
    const height = LABEL_TOP + text.labelHeight + 1;
    print(width, height, MARGIN * size, (context, centreX) => {
      drawRibbon(context, ribbonArt, banner.title, centreX, 0);
      drawLabel(context, borderArt, text, centreX, LABEL_TOP);
    });
    // Straight onto the photo, on its finer grid.
    const labelMiddle = (MARGIN + LABEL_TOP + text.labelHeight / 2) * size;
    framed.context.drawImage(
      text.canvas,
      text.left,
      text.top,
      text.width,
      text.height,
      Math.round((framed.canvas.width - text.width * fine) / 2),
      Math.round(labelMiddle - (text.height * fine) / 2),
      text.width * fine,
      text.height * fine,
    );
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
