import type Phaser from "phaser";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { DPR } from "../core/rendering";

/**
 * The engine's text primitive: the DOM's `font-pixel` face ("Secondary") at
 * its inherited 16px em, counter-scaled by PIXEL_SCALE so world text reads
 * the same size as DOM text, rasterised at physical resolution.
 *
 * Games with another base magnification (the world draws art at 3 or 4 CSS
 * px per pixel) pass it as `scale`, so the text still reads `fontSize` CSS px.
 */
export function pixelText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  options: {
    color?: string;
    shadow?: boolean;
    /** Shadow colour (default black). */
    shadowColor?: string;
    /** Em size in CSS px (DOM inherited default: 16). */
    fontSize?: number;
    /** DOM face to match (default: the `font-pixel` "Secondary"). */
    fontFamily?: string;
    /** CSS px per world unit at camera zoom DPR (default: PIXEL_SCALE). */
    scale?: number;
    /** Raster resolution (default: DPR x scale). */
    resolution?: number;
    /**
     * Re-render once `document.fonts.ready` settles (default true). Callers
     * that make many texts and wait for their face themselves turn it off.
     */
    refreshOnFontsReady?: boolean;
  } = {},
): Phaser.GameObjects.Text {
  const {
    color = "#ffffff",
    shadow = true,
    shadowColor = "#000000",
    fontSize = 16,
    fontFamily = "Secondary",
    scale = PIXEL_SCALE,
    resolution = DPR * scale,
    refreshOnFontsReady = true,
  } = options;
  const label = scene.add
    .text(x, y, text, {
      fontFamily,
      fontSize: `${fontSize}px`,
      color,
      resolution,
    })
    .setScale(1 / scale);
  if (shadow) label.setShadow(1, 1, shadowColor, 0);

  // Re-render once the webfont is in, so it doesn't stick with the fallback.
  if (
    refreshOnFontsReady &&
    typeof document !== "undefined" &&
    document.fonts?.ready
  ) {
    void document.fonts.ready.then(() => {
      if (label.active) label.updateText();
    });
  }
  return label;
}
