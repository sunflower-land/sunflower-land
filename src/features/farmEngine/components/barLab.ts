import silkscreen700 from "assets/fonts/lab/silkscreen-700.woff2";
import pressStart2p from "assets/fonts/lab/press-start-2p.woff2";
import pixelifySans700 from "assets/fonts/lab/pixelify-sans-700.woff2";
import jersey10 from "assets/fonts/lab/jersey-10.woff2";
import tiny5 from "assets/fonts/lab/tiny5.woff2";

/**
 * Progress-bar lab: style, font and size variants for the in-world timer bar
 * [ProgressBarSprite], switchable live from the BarLabPanel overlay so they
 * can be compared on a real farm. The choice persists in localStorage.
 *
 * Experimental: once a variant is picked, the rest (and this lab) can go.
 */

export type BarStyleId =
  | "inset"
  | "slim"
  | "chunky"
  | "badge"
  | "above"
  | "flat"
  | "classic";

export type BarStyle = {
  id: BarStyleId;
  name: string;
  /**
   * frame: the DOM's white emptyBar art with a 2px fill.
   * pill: drawn bar — optional dark border with clipped corners, full fill.
   */
  kind: "frame" | "pill";
  /** Total height in source px, border included. */
  height: number;
  border: boolean;
  /** Narrowest the bar gets; it grows to fit text written inside it. */
  minWidth: number;
  /** Where the time goes. */
  text: "inside" | "above" | "badge";
  /** Text size multiplier on top of the font's base size. */
  textScale: number;
  /**
   * The time overhangs the bar: white glyphs without their own outline (so
   * the fill shows between them), the outline drawn BEHIND the bar so it
   * only shows where the time overhangs, and the fill running the bar's
   * full height so progress reads through the digits at any percentage.
   */
  inverse?: boolean;
};

export const BAR_STYLES: BarStyle[] = [
  {
    id: "inset",
    name: "Inset",
    kind: "pill",
    height: 7,
    border: true,
    minWidth: 15,
    text: "inside",
    textScale: 1,
  },
  {
    id: "slim",
    name: "Slim (text overlaps)",
    kind: "pill",
    height: 5,
    border: true,
    minWidth: 15,
    text: "inside",
    textScale: 0.9,
    inverse: true,
  },
  {
    id: "chunky",
    name: "Chunky",
    kind: "pill",
    height: 9,
    border: true,
    minWidth: 17,
    text: "inside",
    textScale: 1.15,
  },
  {
    id: "badge",
    name: "Badge on bar",
    kind: "pill",
    height: 4,
    border: true,
    minWidth: 15,
    text: "badge",
    textScale: 0.9,
  },
  {
    id: "above",
    name: "Thin bar, time above",
    kind: "pill",
    height: 4,
    border: true,
    minWidth: 15,
    text: "above",
    textScale: 1,
  },
  {
    id: "flat",
    name: "No border",
    kind: "pill",
    height: 6,
    border: false,
    minWidth: 15,
    text: "inside",
    textScale: 1,
  },
  {
    id: "classic",
    name: "Classic (React)",
    kind: "frame",
    height: 7,
    border: false,
    minWidth: 15,
    text: "above",
    textScale: 1,
  },
];

export type BarFont = {
  id: string;
  name: string;
  family: string;
  weight?: string;
  /**
   * CSS px at user zoom 1 for text inside a 7px bar. Omitted: sized
   * automatically so the digits are AUTO_DIGIT_HEIGHT source px tall.
   */
  basePx?: number;
  /** Black outline thickness, CSS px (Phaser draws half of it outside). */
  stroke: number;
  /** Nudge in source px to centre the digits optically. */
  yNudge: number;
  /** [ProgressBar.tsx] React's 1px black drop shadow instead of an outline. */
  dropShadow?: boolean;
  /** Self-hosted file to register; omitted for faces styles.css declares. */
  url?: string;
  /** Lazily resolved file URL (local fonts) — see LOCAL_FONTS. */
  loadUrl?: () => Promise<string>;
  /**
   * A true pixel font's grid, in font pixels: drawn at exactly one font
   * pixel per source pixel (size multipliers are ignored, they would blur
   * it), and positioned from these metrics so glyphs land on whole pixels.
   */
  pixelGrid?: PixelGrid;
};

export type PixelGrid = {
  /** Font pixels per em. */
  em: number;
  /** Baseline down from the top of the line box (hhea ascender). */
  ascent: number;
  descent: number;
  /** Height of the digits above the baseline. */
  digitHeight: number;
  /** Blank column each glyph's advance carries after it. */
  tracking: number;
};

/**
 * Pixel grids of known local fonts, read from their glyph metrics (one font
 * pixel = 128 units at 2048 units per em for Chevy Ray's fonts).
 */
const LOCAL_PIXEL_GRIDS: Record<string, PixelGrid> = {
  "habit_narrow.ttf": {
    em: 16,
    ascent: 10,
    descent: 1,
    digitHeight: 7,
    tracking: 1,
  },
};

/** Digit height, in source px, that auto-sized fonts are scaled to. */
const AUTO_DIGIT_HEIGHT = 5;
const PIXEL_SCALE_CSS = 2.625;

/**
 * Fonts from the owner's local library, dropped into the GITIGNORED
 * src/assets/fonts/local/ folder. Several are licensed for personal use and
 * this repo is public, so they never ship: the glob only exists in dev builds
 * (a production build compiles it to an empty object), and the folder is
 * absent everywhere else.
 */
const LOCAL_FONT_FILES: Record<string, () => Promise<string>> = import.meta.env
  .DEV
  ? (import.meta.glob("/src/assets/fonts/local/*.{ttf,TTF,otf,OTF}", {
      query: "?url",
      import: "default",
    }) as Record<string, () => Promise<string>>)
  : {};

const LOCAL_FONTS: BarFont[] = Object.entries(LOCAL_FONT_FILES)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, loadUrl], index) => {
    const file = path.split("/").pop() ?? path;
    return {
      id: `local-${file}`,
      name: file.replace(/\.(ttf|otf)$/i, ""),
      family: `LabLocal${index}`,
      stroke: 5.25,
      yNudge: 0,
      loadUrl,
      pixelGrid: LOCAL_PIXEL_GRIDS[file],
    };
  });

// Pixel faces are sized so one font pixel lands on (or near) one source
// pixel: PIXEL_SCALE 2.625 CSS px per source px.
export const BAR_FONTS: BarFont[] = [
  {
    // [ProgressBar.tsx] the React farm's timer: `font-pixel` ("Secondary")
    // with `text-shadow: 1px 1px black`. Its computed size on the farm is
    // 22px (inherited), measured in the React farm at zoom 1.
    id: "react",
    name: "React (/play pixel)",
    family: "Secondary",
    basePx: 22,
    stroke: 0,
    yNudge: 0,
    dropShadow: true,
  },
  {
    id: "grandstander",
    name: "Grandstander",
    family: "Grandstander",
    weight: "900",
    basePx: 12,
    stroke: 12 * 0.15 * 2,
    yNudge: 0,
  },
  {
    id: "silkscreen",
    name: "Silkscreen Bold",
    family: "LabSilkscreen",
    basePx: 10.5,
    stroke: 5.25,
    yNudge: 0,
    url: silkscreen700,
  },
  {
    id: "pressStart",
    name: "Press Start 2P",
    family: "LabPressStart",
    basePx: 8.75,
    stroke: 5.25,
    yNudge: 0.5,
    url: pressStart2p,
  },
  {
    id: "pixelify",
    name: "Pixelify Sans Bold",
    family: "LabPixelify",
    basePx: 15.75,
    stroke: 5.25,
    yNudge: 0,
    url: pixelifySans700,
  },
  {
    id: "jersey",
    name: "Jersey 10",
    family: "LabJersey",
    basePx: 18.375,
    stroke: 5.25,
    yNudge: 0,
    url: jersey10,
  },
  {
    id: "tiny5",
    name: "Tiny5",
    family: "LabTiny5",
    basePx: 15.75,
    stroke: 5.25,
    yNudge: 0,
    url: tiny5,
  },
  {
    id: "secondary",
    name: "Secondary (game pixel)",
    family: "Secondary",
    basePx: 18,
    stroke: 5.25,
    yNudge: 0,
  },
  {
    id: "basic",
    name: "Basic (game UI)",
    family: "Basic",
    basePx: 16,
    stroke: 5.25,
    yNudge: 0,
  },
  {
    id: "born2bSporty",
    name: "Born2bSporty",
    family: "Born2bSporty",
    basePx: 16,
    stroke: 5.25,
    yNudge: 0,
  },
  {
    id: "basis33",
    name: "Basis33",
    family: "Basis33",
    basePx: 16,
    stroke: 5.25,
    yNudge: 0,
  },
  {
    id: "teeny",
    name: "Teeny",
    family: "Teeny",
    basePx: 13,
    stroke: 5.25,
    yNudge: 0,
  },
  ...LOCAL_FONTS,
];

export const BAR_SIZES = [
  { id: "xs", name: "Smaller", scale: 0.8 },
  { id: "s", name: "Small", scale: 0.9 },
  { id: "m", name: "Medium", scale: 1 },
  { id: "l", name: "Large", scale: 1.15 },
] as const;

export type BarLabChoice = { style: string; font: string; size: string };

const STORAGE_KEY = "phaserFarm.barLab.choice";
/**
 * Owner's call (2026-12-05): timers look exactly like the React farm — the
 * emptyBar frame with the `font-pixel` time above it [ProgressBar.tsx].
 * The other styles and faces stay in the lab.
 */
const DEFAULT: BarLabChoice = {
  style: "classic",
  font: "react",
  size: "m",
};

const read = (): BarLabChoice => {
  // Outside the lab, always the default: a choice saved while trying the lab
  // must not restyle every timer for good.
  if (!barLabEnabled()) return DEFAULT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT, ...JSON.parse(raw) } : DEFAULT;
  } catch {
    return DEFAULT;
  }
};

let choice = read();
const listeners = new Set<() => void>();

export const barLab = {
  get: () => choice,
  set(next: Partial<BarLabChoice>) {
    choice = { ...choice, ...next };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
    } catch {
      // per-session only without storage
    }
    void ensureFont(currentFont()).then(() => listeners.forEach((l) => l()));
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const currentStyle = () =>
  BAR_STYLES.find((style) => style.id === choice.style) ?? BAR_STYLES[0];
const ready = new Set<string>();

/**
 * Whether the browser can draw with this face right now. Not
 * `document.fonts.check`: that returns true when NO face of the family is
 * registered yet (nothing to load), which is exactly the state of a local
 * font before its file has been fetched.
 */
function isLoaded(font: BarFont): boolean {
  try {
    let found = false;
    document.fonts.forEach((face) => {
      if (face.family.replace(/["']/g, "") === font.family) {
        found ||= face.status === "loaded";
      }
    });
    return found;
  } catch {
    return false;
  }
}

/**
 * The face to actually draw with: the chosen one once it has loaded, else
 * the first entry (Grandstander, which the farm already has in memory).
 * Drawing a face that isn't in yet gets the browser's fallback monospace —
 * sized and placed with the chosen font's metrics, which made the time far
 * too big for the bar.
 */
export const displayFont = (): BarFont => {
  const font = currentFont();
  if (font === BAR_FONTS[0]) return font;
  if (ready.has(font.id) || isLoaded(font)) {
    ready.add(font.id);
    return font;
  }
  void ensureFont(font);
  return BAR_FONTS[0];
};

export const currentFont = () =>
  BAR_FONTS.find((font) => font.id === choice.font) ?? BAR_FONTS[0];
export const currentSize = () =>
  BAR_SIZES.find((size) => size.id === choice.size) ?? BAR_SIZES[2];

const loads = new Map<string, Promise<unknown>>();

/**
 * Canvas text only uses a face that is already in memory, so register the
 * lab files and load whichever face is picked before drawing with it.
 */
export function ensureFont(font: BarFont): Promise<unknown> {
  if (typeof document === "undefined") return Promise.resolve();
  let load = loads.get(font.id);
  if (!load) {
    try {
      if (font.url || font.loadUrl) {
        const url = font.url
          ? Promise.resolve(font.url)
          : (font.loadUrl as () => Promise<string>)();
        load = url.then((resolved) => {
          const face = new FontFace(font.family, `url(${resolved})`);
          document.fonts.add(face);
          return face.load();
        });
      } else {
        load = document.fonts.load(
          `${font.weight ?? "400"} 16px "${font.family}"`,
        );
      }
    } catch {
      load = Promise.resolve();
    }
    load = load
      .catch(() => undefined)
      .then(() => {
        measure(font);
        if (isLoaded(font)) {
          ready.add(font.id);
          // Bars drawn before the face arrived redraw in it now.
          listeners.forEach((listener) => listener());
        }
      });
    loads.set(font.id, load);
  }
  return load;
}

const measured = new Map<string, number>();

/** Size a font without a basePx so its digits are AUTO_DIGIT_HEIGHT tall. */
function measure(font: BarFont) {
  if (font.basePx !== undefined || font.pixelGrid || measured.has(font.id))
    return;
  try {
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return;
    context.font = `${font.weight ?? "400"} 100px "${font.family}"`;
    const digits = context.measureText("0123456789").actualBoundingBoxAscent;
    if (digits > 0) {
      measured.set(
        font.id,
        (AUTO_DIGIT_HEIGHT * PIXEL_SCALE_CSS * 100) / digits,
      );
    }
  } catch {
    // keeps the fallback size
  }
}

/** The font's size in CSS px before the style and size multipliers. */
export const fontBasePx = (font: BarFont) =>
  font.pixelGrid
    ? font.pixelGrid.em * PIXEL_SCALE_CSS
    : (font.basePx ?? measured.get(font.id) ?? 13);

/** Whether the lab panel should show (dev builds, or opted in). */
export function barLabEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    if (new URLSearchParams(window.location.search).has("barlab")) {
      localStorage.setItem("phaserFarm.barLab", "1");
    }
    return localStorage.getItem("phaserFarm.barLab") === "1";
  } catch {
    return false;
  }
}
