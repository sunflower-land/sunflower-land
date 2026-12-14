import Phaser from "phaser";
import { pixelText } from "features/farmEngine/components/pixelText";
import { DPR } from "features/farmEngine/core/rendering";
import {
  trackUiText,
  uiFontFamily,
  uiFontPx,
  type UiTextTier,
} from "features/farmEngine/core/uiFont";

/**
 * Player names read at the DOM's xs body size, or xxs where the world is
 * drawn at 3 CSS px per art pixel (phones), so a name stays about as wide
 * as its Bumpkin.
 */
const nameTagTier = (worldScale: number): UiTextTier =>
  worldScale >= 4 ? "xs" : "xxs";

const fontLoads = new Map<string, Promise<unknown>>();
const settledFonts = new Set<string>();

/**
 * Canvas text can't pull a webfont in lazily the way DOM text does: the face
 * must be in memory before glyphs are baked. Load the face once per family and
 * hand back the promise while it is pending; undefined once it has settled,
 * so later texts are drawn right the first time with no second raster.
 */
function pendingFontLoad(
  family: string,
  px: number,
): Promise<unknown> | undefined {
  if (settledFonts.has(family)) return undefined;
  if (typeof document === "undefined" || !document.fonts?.load) {
    return undefined;
  }
  let load = fontLoads.get(family);
  if (!load) {
    load = document.fonts
      .load(`${px}px ${family}`)
      .catch(() => undefined)
      .finally(() => settledFonts.add(family));
    fontLoads.set(family, load);
  }
  return load;
}

/**
 * A player's name tag: the player's UI font at a DOM body size, rasterised
 * at device resolution and counter-scaled by `worldScale` (CSS px per art
 * pixel), so it stays sharp on every screen. Follows the Settings font.
 */
export function nameTagText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  { color, worldScale }: { color: string; worldScale: number },
): Phaser.GameObjects.Text {
  const tier = nameTagTier(worldScale);
  const family = uiFontFamily();
  const px = uiFontPx(tier);
  const label = pixelText(scene, x, y, text, {
    color,
    fontFamily: family,
    fontSize: px,
    scale: worldScale,
    shadowColor: "#161424",
    // One texel per device pixel. The text is counter-scaled to CSS px and
    // the camera zooms by DPR x worldScale, so on screen it is drawn at
    // exactly DPR; DPR x worldScale (pixelText's default) would raster
    // worldScale² times the pixels for the same picture, measured at
    // ~150 kB of canvas per name on a phone. NEAREST keeps it sharp when
    // the Bumpkin stands between device pixels.
    resolution: DPR,
    refreshOnFontsReady: false,
  });
  label.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  trackUiText(label, tier);

  const pending = pendingFontLoad(family, px);
  if (pending) {
    void pending.then(() => {
      if (label.active) label.updateText();
    });
  }

  return label;
}

/**
 * Re-fit a name tag made for one world scale to another (the viewport
 * crossed the phone/desktop width). It keeps its first size tier for a
 * later Settings font change.
 */
export function setNameTagScale(
  text: Phaser.GameObjects.Text,
  worldScale: number,
) {
  text.setScale(1 / worldScale);
  text.setFontSize(`${uiFontPx(nameTagTier(worldScale))}px`);
}
