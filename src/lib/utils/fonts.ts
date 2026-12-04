const LOCAL_STORAGE_KEY = "settings.font";

/**
 * Fired on `window` after `changeFont` applies a font. Canvas text can't
 * follow the CSS variables on its own, so engine text listens for this.
 */
export const FONT_CHANGE_EVENT = "sfl:fontchange";

export function cacheFont(font: Font) {
  localStorage.setItem(LOCAL_STORAGE_KEY, font);
}

export function getCachedFont(): Font {
  const cached = localStorage.getItem(LOCAL_STORAGE_KEY);

  if (!cached || !FONT_CONFIG[cached as Font]) {
    return "Default";
  }

  return cached as Font;
}

export type Font = "Default" | "Bold" | "Sans Serif" | "Chunky (Old)";

interface FontSettings {
  fontFamily: string;
  // Below `xxs` - for tight, fixed-size UI chrome (e.g. world speech-bubble
  // badges) rather than general body copy. 10px is the baseline for regular
  // fonts (matches every font whose xxs is the common [14,14] tier, as well
  // as Basic's own xxs-scaled value); bolder/wider fonts (Secondary,
  // Born2bSporty) get a smaller xxxs so they don't overrun the same box.
  xxxs: [number, number];
  xxs: [number, number];
  xs: [number, number];
  sm: [number, number];
  base: [number, number];
  lg: [number, number];
}
export const FONT_CONFIG: Record<Font, FontSettings> = {
  Default: {
    fontFamily: "Basic",
    xxxs: [14, 10],
    xxs: [20, 14],
    xs: [24, 16],
    sm: [30, 20],
    base: [36, 26],
    lg: [42, 32],
  },
  "Sans Serif": {
    fontFamily: "sans-serif",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
  Bold: {
    fontFamily: "Secondary",
    xxxs: [12, 8],
    xxs: [18, 12],
    xs: [24, 14],
    sm: [30, 20],
    base: [36, 26],
    lg: [42, 32],
  },
  "Chunky (Old)": {
    fontFamily: "Paytone One",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
};

export const CYRILLIC_FONT_CONFIG: Record<Font, FontSettings> = {
  Default: {
    fontFamily: "Basis33",
    xxxs: [14, 12],
    xxs: [18, 14],
    xs: [20, 16],
    sm: [26, 22],
    base: [32, 26],
    lg: [40, 32],
  },
  "Sans Serif": {
    fontFamily: "sans-serif",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
  Bold: {
    fontFamily: "Born2bSporty",
    xxxs: [14, 12],
    xxs: [14, 12],
    xs: [18, 16],
    sm: [22, 20],
    base: [30, 26],
    lg: [34, 30],
  },
  "Chunky (Old)": {
    fontFamily: "Russo One",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [24, 24],
    lg: [28, 28],
  },
};

export const CHINESE_FONT_CONFIG: Partial<Record<Font, FontSettings>> = {
  Default: {
    // Pixel
    fontFamily: "Ark",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
  "Sans Serif": {
    fontFamily: "sans-serif",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
};

// HintVi.ttf ("BasicVi") extends m5x7 with all 134 Vietnamese letters, using
// taller line heights so stacked uppercase tones never touch the previous
// line's descenders. Bold keeps Born2bSporty; Paytone One ships a subset.
export const VIETNAMESE_FONT_CONFIG: Partial<Record<Font, FontSettings>> = {
  Default: {
    fontFamily: "BasicVi",
    xxxs: [14, 14],
    xxs: [20, 19],
    xs: [24, 23],
    sm: [30, 28],
    base: [36, 34],
    lg: [42, 39],
  },
  "Sans Serif": {
    fontFamily: "sans-serif",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
  Bold: {
    fontFamily: "Born2bSporty",
    xxxs: [14, 12],
    xxs: [14, 12],
    xs: [18, 16],
    sm: [22, 20],
    base: [30, 26],
    lg: [34, 30],
  },
  "Chunky (Old)": {
    fontFamily: "Paytone One",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
};

export const KOREAN_FONT_CONFIG: Partial<Record<Font, FontSettings>> = {
  Default: {
    fontFamily: "Noto Serif KR",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
  "Sans Serif": {
    fontFamily: "sans-serif",
    xxxs: [10, 10],
    xxs: [14, 14],
    xs: [16, 16],
    sm: [18, 18],
    base: [25, 25],
    lg: [30, 30],
  },
};

export function initialiseFont() {
  const font = getCachedFont();

  changeFont(font);
}

/**
 * The font family currently resolved for the player's language + font
 * choice (set on `documentElement` by `setFontProperties`). Phaser can't see
 * CSS `var(--font-family)`, so anything drawing text outside the DOM (e.g.
 * `scene.add.text`) needs the literal font name - read it fresh each time
 * rather than caching, since the player can change it live from Settings.
 */
export function getResolvedFontFamily(): string {
  const value =
    document.documentElement.style.getPropertyValue("--font-family");

  return value || "sans-serif";
}

function setFontProperties(config: FontSettings) {
  document.documentElement.style.setProperty(
    "--font-family",
    config.fontFamily,
  );
  document.documentElement.style.setProperty(
    "--text-xxxs-size",
    `${config.xxxs[0]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-xxxs-line-height",
    `${config.xxxs[1]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-xxs-size",
    `${config.xxs[0]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-xxs-line-height",
    `${config.xxs[1]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-xs-size",
    `${config.xs[0]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-xs-line-height",
    `${config.xs[1]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-sm-size",
    `${config.sm[0]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-sm-line-height",
    `${config.sm[1]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-base-size",
    `${config.base[0]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-base-line-height",
    `${config.base[1]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-lg-size",
    `${config.lg[0]}px`,
  );
  document.documentElement.style.setProperty(
    "--text-lg-line-height",
    `${config.lg[1]}px`,
  );
}

/**
 * The font shown for `lang`. If a saved font is missing from the Vietnamese
 * config, Vietnamese uses its own Default rather than a system font. The saved
 * choice itself is kept for when the language changes.
 */
export function getActiveFont(font: Font, lang: string): Font {
  return lang === "vi" && !VIETNAMESE_FONT_CONFIG[font] ? "Default" : font;
}

export function changeFont(requestedFont: Font) {
  const lang = localStorage.getItem("language") || "en";
  const font = getActiveFont(requestedFont, lang);
  const config = (() => {
    switch (lang) {
      case "ru":
        return CYRILLIC_FONT_CONFIG[font];
      case "zh-CN":
        return CHINESE_FONT_CONFIG[font];
      case "ko":
        return KOREAN_FONT_CONFIG[font];
      case "vi":
        return VIETNAMESE_FONT_CONFIG[font];
      default:
        return FONT_CONFIG[font];
    }
  })();

  if (config) {
    setFontProperties(config);
  } else {
    // Use a fallback configuration if the specified font is not found
    setFontProperties({
      fontFamily: "sans-serif",
      xxxs: [10, 10],
      xxs: [14, 14],
      xs: [16, 16],
      sm: [18, 18],
      base: [25, 25],
      lg: [30, 30],
    });
  }

  cacheFont(requestedFont);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(FONT_CHANGE_EVENT));
  }
}
