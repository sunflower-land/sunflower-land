import type Phaser from "phaser";
import {
  FONT_CHANGE_EVENT,
  FONT_CONFIG,
  getResolvedFontFamily,
} from "lib/utils/fonts";

/**
 * The DOM's body text face for canvas text [lib/utils/fonts.ts].
 *
 * DOM text with no font class renders in `var(--font-family)` at the
 * `--text-<tier>-size` the player's Settings font and language resolve to
 * (Basic for Default, Secondary for Bold, Basis33 for Russian, Ark for
 * Chinese...). Canvas text can't read CSS variables, so engine text that
 * stands in for that DOM text resolves the same values here — never a
 * hard-coded "Basic" — and is restyled live when the player changes the font.
 */

export type UiTextTier = "xxxs" | "xxs" | "xs" | "sm" | "base" | "lg";

/** `var(--font-family)` as a canvas font-family. */
export function uiFontFamily(): string {
  const family = getResolvedFontFamily();
  return family === "sans-serif" ? family : `"${family}", sans-serif`;
}

/** `var(--text-<tier>-size)` in CSS px. */
export function uiFontPx(tier: UiTextTier): number {
  const fallback = FONT_CONFIG.Default[tier][0];
  if (typeof document === "undefined") return fallback;
  const value = parseFloat(
    document.documentElement.style.getPropertyValue(`--text-${tier}-size`),
  );
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** `var(--text-<tier>-line-height)` in CSS px. */
export function uiLineHeightPx(tier: UiTextTier): number {
  const fallback = FONT_CONFIG.Default[tier][1];
  if (typeof document === "undefined") return fallback;
  const value = parseFloat(
    document.documentElement.style.getPropertyValue(
      `--text-${tier}-line-height`,
    ),
  );
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

type Tracked = {
  text: Phaser.GameObjects.Text;
  tier: UiTextTier;
  onChange?: () => void;
};
const tracked = new Set<Tracked>();
/** The entries for each text, so a re-tier doesn't scan every tracked text. */
const byText = new WeakMap<Phaser.GameObjects.Text, Tracked[]>();
let listening = false;

function restyleAll() {
  const family = uiFontFamily();
  tracked.forEach((entry) => {
    if (!entry.text.active) {
      tracked.delete(entry);
      return;
    }
    entry.text.setFontFamily(family);
    entry.text.setFontSize(`${uiFontPx(entry.tier)}px`);
    entry.onChange?.();
  });
}

/**
 * Keep a body-face text in step with the Settings font: when the player
 * picks another font the DOM restyles at once, so this does too. `onChange`
 * lets the owner re-fit whatever is laid out around the text.
 */
export function trackUiText(
  text: Phaser.GameObjects.Text,
  tier: UiTextTier,
  onChange?: () => void,
) {
  if (typeof window !== "undefined" && !listening) {
    listening = true;
    window.addEventListener(FONT_CHANGE_EVENT, restyleAll);
  }
  const entry: Tracked = { text, tier, onChange };
  tracked.add(entry);
  byText.set(text, [...(byText.get(text) ?? []), entry]);
  text.once("destroy", () => {
    tracked.delete(entry);
    byText.delete(text);
  });
}

/** A tracked text now stands in for DOM text of another tier. */
export function retierUiText(text: Phaser.GameObjects.Text, tier: UiTextTier) {
  byText.get(text)?.forEach((entry) => {
    entry.tier = tier;
  });
}
