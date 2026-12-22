import type Phaser from "phaser";
import { markPhotoUi } from "features/photoMode/lib/photoUi";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { secondsToString, type TimeFormatLength } from "lib/utils/time";
import { isAsciiText } from "lib/utils/textSupport";
import i18n from "lib/i18n";
import { uiFontFamily, uiFontPx } from "../core/uiFont";
import { DEPTHS } from "../core/depths";
import { DPR } from "../core/rendering";
import { outlinedDisplayStyle } from "./outlinedText";
import {
  barLab,
  currentFont,
  displayFont,
  currentSize,
  currentStyle,
  ensureFont,
  fontBasePx,
  type BarStyle,
} from "./barLab";

/**
 * In-world progress bar and timer.
 *
 * The DOM farm's ProgressBar [components/ui/ProgressBar.tsx] is the white
 * emptyBar frame with a 2px fill and the time floating above. The look here
 * is chosen in the bar lab [barLab.ts]: bordered or flat pills with the time
 * inside, a badge, a thin bar with the time above, or the React classic —
 * and the font and size of the time. Every bar restyles live when the choice
 * changes.
 *
 * Callers pass the old 15x7 frame's top-left; every style is drawn centred
 * on that frame and from its top, so positions never need to change.
 */

const LEGACY_WIDTH = 15;
const BORDER_COLOR = 0x181425;
/** Space between the time and the bar's edge, each side, in source px. */
const TEXT_PADDING = 1;

const PROGRESS_COLORS: Record<
  string,
  { color: number; shade: number; backgroundColor: number }
> = {
  progress: { color: 0x63c74d, shade: 0x3e8948, backgroundColor: 0x193c3e },
  health: { color: 0x0099db, shade: 0x124e89, backgroundColor: 0x0d2f6d },
  error: { color: 0xe43b44, shade: 0xa22633, backgroundColor: 0x3e2731 },
  buff: { color: 0xb65389, shade: 0x68386c, backgroundColor: 0x193c3e },
  quantity: { color: 0xffb01e, shade: 0xf77622, backgroundColor: 0x543a2b },
};

export type ProgressBarType = keyof typeof PROGRESS_COLORS;

type Options = {
  /** World position of the old 15x7 frame's top-left (see header). */
  x: number;
  y: number;
  type?: ProgressBarType;
  formatLength: TimeFormatLength;
  depth: number;
};

/**
 * Lift a caller's depth into the bar band, keeping bars in the same order
 * among themselves (entity depths span about ±1000, so this stays within
 * ±1 of the band). Callers already above the band keep their depth.
 */
const barDepth = (depth: number) =>
  depth >= DEPTHS.PROGRESS_BARS - 500
    ? depth
    : DEPTHS.PROGRESS_BARS + depth / 1000;

/**
 * [MovableComponent] while landscaping, react-draggable puts a `transform`
 * on every placement, so each one is its own stacking context: the bar's
 * z-30 copies no longer rise over the rows in front, and the next row's
 * art covers the whole bar (a flower bed under a lava pit hides its timer).
 * Per scene: which scenes confine their bars, and the live bars to re-depth.
 */
const confinedScenes = new WeakSet<Phaser.Scene>();
const liveBars = new WeakMap<Phaser.Scene, Set<ProgressBarSprite>>();

/** Landscaping on/off: bars stack with their owner, or in the bar band. */
export function setProgressBarsConfined(scene: Phaser.Scene, on: boolean) {
  if (on === confinedScenes.has(scene)) return;
  if (on) confinedScenes.add(scene);
  else confinedScenes.delete(scene);
  liveBars.get(scene)?.forEach((bar) => bar.applyDepth());
}

const roundOdd = (value: number) => {
  const whole = Math.ceil(value);
  return whole % 2 ? whole : whole + 1;
};

type Parts = {
  frame?: Phaser.GameObjects.Image;
  borderH?: Phaser.GameObjects.Rectangle;
  borderV?: Phaser.GameObjects.Rectangle;
  background: Phaser.GameObjects.Rectangle;
  fill: Phaser.GameObjects.Rectangle;
  shade?: Phaser.GameObjects.Rectangle;
  badgeH?: Phaser.GameObjects.Rectangle;
  badgeV?: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  /** Overhang styles: the outline, behind the bar (shows on the overhang). */
  outline?: Phaser.GameObjects.Text;
};

const TEXT_DARK = "#181425";
/** Phaser.Textures.FilterMode.NEAREST (the module is type-imported here). */
const NEAREST = 1;

/**
 * Make a native-size pixel-font Text truly pixel art: the browser still
 * antialiases glyph edges a little, so every pixel is snapped to fully on
 * or off, and the texture scales up NEAREST like the world art. The canvas
 * is tiny (about 10x11 for "5h"), so this is cheap. Re-applied after every
 * redraw: a resized canvas texture can also reset its filter.
 */
function crispen(text: Phaser.GameObjects.Text) {
  const { canvas, context } = text;
  if (canvas.width && canvas.height) {
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const { data } = image;
    for (let index = 3; index < data.length; index += 4) {
      data[index] = data[index] >= 128 ? 255 : 0;
    }
    context.putImageData(image, 0, 0);
    (text.texture as Phaser.Textures.CanvasTexture).refresh();
  }
  text.texture.setFilter(NEAREST);
}

export class ProgressBarSprite {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private colors: (typeof PROGRESS_COLORS)[string];
  private formatLength: TimeFormatLength;
  private percentage = 0;
  private seconds = 0;
  /** Widest the bar has been in this style; it never shrinks (no jitter). */
  private width = LEGACY_WIDTH;
  private style: BarStyle = currentStyle();
  private parts: Parts;
  /**
   * [ProgressBar.tsx] the classic bar is drawn twice: a solid copy at the
   * owner's own depth (so things standing in front cover it), and the copy
   * in the bar band above everything at opacity 50 (frame) / 80 (inside).
   * Together a crop in front reads as see-through over the bar.
   */
  private under?: {
    container: Phaser.GameObjects.Container;
    background: Phaser.GameObjects.Rectangle;
    fill: Phaser.GameObjects.Rectangle;
  };
  private readonly ownerDepth: number;
  private unsubscribe: () => void;
  private destroyed = false;
  /** The time last drawn into the label; undefined forces a redraw. */
  private drawnText: string | undefined;

  constructor(scene: Phaser.Scene, options: Options) {
    const { x, y, type = "progress", formatLength, depth } = options;
    this.scene = scene;
    this.formatLength = formatLength;
    this.colors = PROGRESS_COLORS[type];
    this.ownerDepth = depth;
    this.container = markPhotoUi(scene.add.container(x, y));
    this.applyDepth();
    let bars = liveBars.get(scene);
    if (!bars) liveBars.set(scene, (bars = new Set()));
    bars.add(this);
    this.parts = this.build();
    this.layout();

    this.unsubscribe = barLab.subscribe(() => this.restyle());
    // Rebuild once the face is in: auto-sized fonts only know their size then.
    // Start loading the chosen face; barLab redraws every bar when it lands.
    void ensureFont(currentFont());
  }

  /**
   * The bar band, or — while landscaping confines bars — just over the
   * solid copy at the owner's depth, so the next row covers both.
   */
  applyDepth() {
    this.container.setDepth(
      confinedScenes.has(this.scene)
        ? this.ownerDepth + 0.0005
        : barDepth(this.ownerDepth),
    );
  }

  /** Change the time label's format (a countdown crossing a day). */
  setFormatLength(formatLength: TimeFormatLength) {
    if (formatLength === this.formatLength) return;
    this.formatLength = formatLength;
    this.refreshText();
  }

  /** Update fill + time (fill floored to whole source px). */
  set(percentage: number, seconds: number) {
    this.percentage = Math.max(0, Math.min(percentage, 100));
    this.seconds = seconds;
    this.refreshText();
  }

  private refreshText() {
    if (this.destroyed) return;
    const { label, outline } = this.parts;
    const text =
      this.seconds > 0
        ? secondsToString(this.seconds, {
            length: this.formatLength,
            isShortFormat: true,
          })
        : "";
    // [FruitPatch.tsx:96-100] the DOM bar re-renders only when its own
    // value changes: redraw (and re-upload) the text only when it changes.
    if (text === this.drawnText) {
      this.layout();
      return;
    }
    this.drawnText = text;
    const face = this.labelFace(text);
    for (const part of [label, outline]) {
      if (!part) continue;
      if (face) {
        part.setFontFamily(face.family);
        part.setFontSize(face.size);
        part.setFontStyle(face.weight);
      }
      part.setText(text);
      // A face that finished loading after the text was drawn needs a redraw.
      part.updateText();
      // Native-size pixel fonts scale up crisp, like the rest of the art.
      // Re-applied each time: a resized canvas texture can reset its filter.
      if (displayFont().pixelGrid) crispen(part);
    }
    if (this.inverse()) {
      // The time may overhang the bar's ends; only grow past the whole bar.
      const visible = this.textVisibleWidth();
      if (visible > this.width) this.width = roundOdd(visible);
    } else if (this.style.text === "inside" && this.style.kind === "pill") {
      const needed = label.displayWidth + TEXT_PADDING * 2;
      if (needed > this.width) this.width = roundOdd(needed);
    }
    this.layout();
  }

  /**
   * [ProgressBar.tsx] the React timer's face depends on the label: a
   * non-ASCII time (Chinese "1小时") uses the locale body face at
   * `--text-xxs-size`, zh-CN uses Ark at 14px, and everyone else the 22px
   * `font-pixel`. Without this, CJK glyphs fall back to a system face at the
   * pixel font's 22px and tower over the bar. Only the React font follows
   * this; the lab's other faces keep their own sizing.
   */
  private labelFace(
    text: string,
  ): { family: string; size: string; weight: string } | undefined {
    const font = displayFont();
    if (!font.dropShadow) return undefined;
    const multiplier = this.style.textScale * currentSize().scale;
    if (!isAsciiText(text.replace(/\u00a0/g, " "))) {
      return {
        family: uiFontFamily(),
        size: `${uiFontPx("xxs") * multiplier}px`,
        weight: i18n.language === "zh-CN" ? "900" : "normal",
      };
    }
    if (i18n.language === "zh-CN") {
      return {
        family: `"Ark", sans-serif`,
        size: `${14 * multiplier}px`,
        weight: "900",
      };
    }
    return {
      family: `"${font.family}", monospace`,
      size: `${fontBasePx(font) * multiplier}px`,
      weight: "normal",
    };
  }

  private restyle() {
    if (this.destroyed) return;
    this.container.removeAll(true);
    // Emptied, not replaced: a rebuild while a photo is being taken must keep
    // the container the photo hid, or the new one would never be shown again.
    this.under?.container.removeAll(true);
    this.style = currentStyle();
    if (this.style.kind !== "frame") {
      this.under?.container.destroy();
      this.under = undefined;
    }
    this.width = Math.max(LEGACY_WIDTH, this.style.minWidth);
    this.parts = this.build();
    this.drawnText = undefined;
    this.refreshText();
  }

  /**
   * The time as a Text. `variant` only matters for overhang styles: the
   * light glyphs carry no outline (it would fill the gaps that let the fill
   * show through), and the outline copy is dark glyphs + dark stroke.
   */
  private makeLabel(
    variant: "plain" | "light" | "outline" = "plain",
  ): Phaser.GameObjects.Text {
    const font = displayFont();
    const grid = font.pixelGrid;
    // Pixel fonts render at their native size — one canvas pixel per font
    // pixel, at resolution 1 — and are scaled up NEAREST like the world art
    // (see the end of this method). Other faces are drawn at CSS size and
    // counter-scaled by PIXEL_SCALE, at device resolution.
    const px = grid
      ? grid.em
      : fontBasePx(font) * this.style.textScale * currentSize().scale;
    const stroke =
      variant === "plain" || variant === "outline"
        ? grid
          ? 2 // native px: shows exactly one pixel outside the glyph
          : font.stroke
        : 0;
    const color = variant === "outline" ? TEXT_DARK : "#ffffff";
    const style: Phaser.Types.GameObjects.Text.TextStyle = font.dropShadow
      ? {
          fontFamily: `"${font.family}", monospace`,
          fontSize: `${px}px`,
          color: variant === "outline" ? TEXT_DARK : "#ffffff",
          resolution: DPR * PIXEL_SCALE,
        }
      : font.id === "grandstander"
        ? {
            ...outlinedDisplayStyle({
              fontPx: px,
              // Classic keeps the pre-lab 1px hard drop under the timer.
              shadowOffsetY: this.style.id === "classic" ? 1 : 0,
              fill: color,
            }),
            ...(variant === "light" ? { strokeThickness: 0 } : {}),
          }
        : {
            fontFamily: `"${font.family}", monospace`,
            fontSize: `${px}px`,
            fontStyle: font.weight ?? "normal",
            color,
            stroke: TEXT_DARK,
            strokeThickness: stroke,
            resolution: grid ? 1 : DPR * PIXEL_SCALE,
            // Pixel fonts: the true line metrics, so the baseline (and the
            // glyphs) sit exactly where positionText puts them.
            ...(grid
              ? {
                  metrics: {
                    ascent: grid.ascent,
                    descent: grid.descent,
                    fontSize: grid.ascent + grid.descent,
                  },
                }
              : {}),
          };
    const label = this.scene.add
      .text(0, 0, "", style)
      .setScale(grid ? 1 : 1 / PIXEL_SCALE);
    // [ProgressBar.tsx] text-shadow: 1px 1px black (CSS px). Canvas shadow
    // offsets ignore the resolution scale, so 1 CSS px is `resolution` px.
    if (font.dropShadow && variant !== "light") {
      const offset = DPR * PIXEL_SCALE;
      label.setShadow(offset, offset, "#000000", 0);
    }
    if (grid) label.setOrigin(0, 0);
    else label.setOrigin(0.5, this.style.text === "above" ? 1 : 0.5);
    return label;
  }

  /** Whether the time overhangs the bar (outline behind it, full fill). */
  private inverse(): boolean {
    return !!this.style.inverse;
  }

  /** Width the glyphs actually cover, in source px (no trailing tracking). */
  private textVisibleWidth(): number {
    const { label } = this.parts;
    if (!label.text) return 0;
    const grid = displayFont().pixelGrid;
    return grid ? label.displayWidth - grid.tracking : label.displayWidth;
  }

  private build(): Parts {
    const { scene, style, colors } = this;
    const rect = (color: number) =>
      scene.add.rectangle(0, 0, 1, 1, color).setOrigin(0, 0);
    this.width = Math.max(this.width, style.minWidth);

    if (style.kind === "frame") {
      const frame = scene.add
        .image(0, 0, SUNNYSIDE.ui.emptyBar)
        .setOrigin(0, 0);
      frame.setScale(LEGACY_WIDTH / frame.width);
      const background = rect(colors.backgroundColor);
      const fill = rect(colors.color);
      const label = this.makeLabel();
      this.container.add([frame, background, fill, label]);
      // [ProgressBar.tsx] the z-30 copies: frame opacity-50, inside 80.
      frame.setAlpha(0.5);
      background.setAlpha(0.8);
      fill.setAlpha(0.8);
      // ...over a solid copy at the owner's depth.
      const underFrame = scene.add
        .image(0, 0, SUNNYSIDE.ui.emptyBar)
        .setOrigin(0, 0);
      underFrame.setScale(LEGACY_WIDTH / underFrame.width);
      const underBackground = rect(colors.backgroundColor);
      const underFill = rect(colors.color);
      const underContainer =
        this.under?.container ??
        markPhotoUi(
          scene.add
            .container(this.container.x, this.container.y)
            .setDepth(this.ownerDepth)
            .setVisible(this.container.visible),
        );
      underContainer.add([underFrame, underBackground, underFill]);
      this.under = {
        container: underContainer,
        background: underBackground,
        fill: underFill,
      };
      return { frame, background, fill, label };
    }

    const borderH = style.border ? rect(BORDER_COLOR) : undefined;
    const borderV = style.border ? rect(BORDER_COLOR) : undefined;
    const background = rect(colors.backgroundColor);
    const fill = rect(colors.color);
    const inner = style.height - (style.border ? 2 : 0);
    const shade = inner >= 3 ? rect(colors.shade) : undefined;
    const badgeH = style.text === "badge" ? rect(BORDER_COLOR) : undefined;
    const badgeV = style.text === "badge" ? rect(BORDER_COLOR) : undefined;
    const inverse = this.inverse();
    const outline = inverse ? this.makeLabel("outline") : undefined;
    const label = this.makeLabel(inverse ? "light" : "plain");
    this.container.add(
      [
        outline,
        borderH,
        borderV,
        background,
        fill,
        shade,
        badgeH,
        badgeV,
        label,
      ].filter((part): part is NonNullable<typeof part> => !!part),
    );
    return {
      borderH,
      borderV,
      background,
      fill,
      shade,
      badgeH,
      badgeV,
      label,
      outline,
    };
  }

  private layout() {
    const { style, parts } = this;
    const font = displayFont();
    const centreX = LEGACY_WIDTH / 2;

    if (style.kind === "frame" && parts.frame) {
      // [ProgressBar.tsx] 11x2 fill inset at (2,2); time floats above.
      const fillWidth = Math.floor((11 * this.percentage) / 100);
      parts.background.setPosition(2, 2).setSize(11, 2);
      parts.fill.setPosition(2, 2).setSize(fillWidth, 2);
      parts.fill.setVisible(fillWidth > 0);
      this.under?.background.setPosition(2, 2).setSize(11, 2);
      this.under?.fill.setPosition(2, 2).setSize(fillWidth, 2);
      this.under?.fill.setVisible(fillWidth > 0);
      parts.label.setPosition(centreX, 1 + font.yNudge);
      return;
    }

    const width = this.width;
    const left = centreX - width / 2;
    const height = style.height;
    const edge = style.border ? 1 : 0;
    const inner = width - edge * 2;
    const innerHeight = height - edge * 2;

    // Two overlapping rects make the border with its corners clipped.
    parts.borderH?.setPosition(left + 1, 0).setSize(width - 2, height);
    parts.borderV?.setPosition(left, 1).setSize(width, height - 2);
    parts.background.setPosition(left + edge, edge).setSize(inner, innerHeight);
    const fillWidth = Math.floor((inner * this.percentage) / 100);
    // Inverse styles: the fill runs the bar's full height (over the top and
    // bottom border), so dark glyph pixels over it sit on bright fill for
    // every row the bar spans, not just the 3 inner ones.
    const inverse = this.inverse();
    const fillTop = inverse ? 0 : edge;
    const fillHeight = inverse ? height : innerHeight;
    parts.fill.setPosition(left + edge, fillTop).setSize(fillWidth, fillHeight);
    parts.shade
      ?.setPosition(left + edge, fillTop + fillHeight - 1)
      .setSize(fillWidth, 1);
    parts.fill.setVisible(fillWidth > 0);
    parts.shade?.setVisible(fillWidth > 0);

    const hasText = parts.label.text.length > 0;
    if (style.text === "above") {
      parts.label.setPosition(centreX, -1 + font.yNudge);
    } else if (style.text === "badge") {
      // A dark tag centred on the bar, holding the time.
      const badgeWidth = roundOdd(parts.label.displayWidth + 2);
      const badgeHeight = Math.max(
        height + 2,
        Math.ceil(parts.label.displayHeight * 0.6) + 2,
      );
      const top = height / 2 - badgeHeight / 2;
      const badgeLeft = centreX - badgeWidth / 2;
      parts.badgeH
        ?.setPosition(badgeLeft + 1, top)
        .setSize(badgeWidth - 2, badgeHeight);
      parts.badgeV
        ?.setPosition(badgeLeft, top + 1)
        .setSize(badgeWidth, badgeHeight - 2);
      parts.badgeH?.setVisible(hasText);
      parts.badgeV?.setVisible(hasText);
      parts.label.setPosition(centreX, height / 2 + font.yNudge);
    } else if (inverse) {
      this.positionInverse();
    } else {
      parts.label.setPosition(centreX, height / 2 + font.yNudge);
    }
  }

  /**
   * Overhanging time: centred on the bar with glyphs on whole source pixels.
   * White glyphs with no outline of their own, so the fill shows between
   * them; the outline copy sits behind the bar and only shows where the
   * time overhangs it.
   */
  private positionInverse() {
    const { parts, style } = this;
    const { label, outline } = parts;
    const font = displayFont();
    const grid = font.pixelGrid;
    const centreX = LEGACY_WIDTH / 2;

    if (grid) {
      // Digits centred on the bar: for 7px digits on a 5px bar, one pixel
      // over each edge. Snapped down so they land on the pixel grid.
      const digitTop = Math.floor((style.height - grid.digitHeight) / 2);
      const textTop = digitTop - (grid.ascent - grid.digitHeight);
      const textLeft = Math.floor(centreX - this.textVisibleWidth() / 2);
      label.setPosition(textLeft, textTop);
      // The stroke pads the outline copy by one pixel on every side.
      outline?.setPosition(textLeft - 1, textTop - 1);
    } else {
      const y = style.height / 2 + font.yNudge;
      label.setPosition(centreX, y);
      outline?.setPosition(centreX, y);
    }
  }

  setVisible(visible: boolean) {
    this.container.setVisible(visible);
    this.under?.container.setVisible(visible);
  }

  setPosition(x: number, y: number) {
    this.container.setPosition(x, y);
    this.under?.container.setPosition(x, y);
  }

  destroy() {
    this.destroyed = true;
    liveBars.get(this.scene)?.delete(this);
    this.unsubscribe();
    this.container.destroy();
    this.under?.container.destroy();
  }
}
