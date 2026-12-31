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
/** The title's effect in white, so the caption stands apart from the name. */
const CAPTION_TONES: LetteringTones = {
  light: 0xffffff,
  body: 0xffffff,
  edge: 0xc0cbdc,
  outline: 0x181425,
};
export const FOOTER_TONES: LetteringTones = {
  light: 0xffffff,
  body: 0xffffff,
  edge: 0x181425,
  outline: 0x181425,
};

/** One overlay pixel is this many of the photo's art px across. */
const OVERLAY_ACROSS = 220;
const MAX_OVERLAY_PIXEL = 4;

/** Sizes and gaps, in overlay px. */
const MARGIN = 5;
const FOOTER_HEIGHT = 14;
const FOOTER_BASELINE = 10;
/** From the ribbon's top to the caption's baseline: up between its tails. */
const CAPTION_BASELINE = 30;
/** The caption's size next to the title's. */
const CAPTION_SIZE = 2 / 3;
/** The canvas it is lettered on, in its own px: room for accents above. */
const CAPTION_LINE = { height: 26, baseline: 18 };
/** Where the title's baseline sits below the plank's centre [GLYPH_ORIGIN_Y]. */
const TITLE_DROP = 4;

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

/** Print the frame over the capture and encode it; the caller revokes the URL. */
export async function framePhoto(
  capture: Capture,
  frame: PhotoFrame,
): Promise<Photo> {
  const banner = frame.banner && {
    ...frame.banner,
    caption: frame.banner.caption.toUpperCase(),
  };
  if (banner) {
    const { title, caption, footer } = banner;
    await loadLetteringFonts(title + caption + footer, [
      standardFace(title, "display"),
      standardFace(caption, "display"),
      standardFace(footer, "caption"),
    ]);
  }
  const ribbonArt = banner ? await loadImage(RIBBON_ART) : undefined;

  const { scale, artWidth, artHeight } = capture;
  // The photo's art px per overlay px.
  const pixel = Math.max(
    1,
    Math.min(MAX_OVERLAY_PIXEL, Math.round(artWidth / OVERLAY_ACROSS)),
  );
  const size = pixel * scale;
  // Photo pixels per caption pixel: whole, so its letters stay crisp, and
  // the nearest to CAPTION_SIZE that allows.
  const fine = Math.round(size * CAPTION_SIZE);
  const framed = newCanvas(capture.canvas.width, capture.canvas.height);
  framed.context.drawImage(capture.canvas, 0, 0);

  // Each piece is drawn on its own grid (`unit` photo px per pixel: the
  // overlay's unless told otherwise), then scaled up whole and centred.
  const print = (
    width: number,
    height: number,
    top: number,
    draw: (context: CanvasRenderingContext2D, centreX: number) => void,
    unit = size,
  ) => {
    const piece = newCanvas(width, height);
    draw(piece.context, Math.round(width / 2));
    framed.context.drawImage(
      piece.canvas,
      Math.round((framed.canvas.width - width * unit) / 2),
      top,
      width * unit,
      height * unit,
    );
  };

  if (banner && ribbonArt) {
    print(
      plankFor(banner.title) + RIBBON.cap * 2,
      RIBBON.height,
      MARGIN * size,
      (context, centreX) =>
        drawRibbon(context, ribbonArt, banner.title, centreX, 0),
    );
    const captionFace = standardFace(banner.caption, "display");
    print(
      measureLettering(banner.caption, captionFace) + 8,
      CAPTION_LINE.height,
      (MARGIN + CAPTION_BASELINE) * size - CAPTION_LINE.baseline * fine,
      (context, centreX) =>
        drawLettering(
          context,
          banner.caption,
          captionFace,
          CAPTION_TONES,
          centreX,
          CAPTION_LINE.baseline,
        ),
      fine,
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
    letteringPixel: banner ? fine / scale : undefined,
  };
}
