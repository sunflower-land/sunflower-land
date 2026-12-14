import { getResolvedFontFamily } from "lib/utils/fonts";
import { isAsciiText } from "lib/utils/textSupport";
import { WORLD_USER_ZOOM_EVENT } from "../lib/worldZoom";

/** The nine-patch reaches this far below its text, in art px. */
const BUBBLE_BELOW_TEXT = 2.5;

export class SpeechBubble extends Phaser.GameObjects.Container {
  text: Phaser.GameObjects.BitmapText | Phaser.GameObjects.Text;
  bubble: Phaser.GameObjects.BitmapText;
  private direction: "left" | "right";
  /** The text's size at scale 1, in world px. */
  private textSize: { width: number; height: number };

  constructor(scene: Phaser.Scene, text: string, direction: "left" | "right") {
    super(scene, 0, 0);
    this.scene = scene;

    const MAX_WIDTH = 100;

    // The "pixelmix" bitmap font is a fixed image atlas, not a real font -
    // scripts it has no glyphs for (Cyrillic, CJK, etc.) render blank, so
    // those fall back to a real font instead (see createFallbackText).
    this.text = isAsciiText(text)
      ? this.createBitmapText(text, MAX_WIDTH)
      : this.createFallbackText(text, MAX_WIDTH);

    const bounds = this.text.getBounds();

    this.bubble = (this.scene.add as any).rexNinePatch2({
      x: bounds.centerX - 0.3,
      y: bounds.centerY + 0.5,
      width: bounds.width + 6,
      height: bounds.height + 4,
      key: "speech_bubble",
      columns: [5, 2, 2],
      rows: [2, 3, 4],
      baseFrame: undefined,
      getFrameNameCallback: undefined,
    });

    this.bubble.setScale(direction === "right" ? 1 : -1, 1);

    this.add(this.bubble);
    this.add(this.text);

    this.bubble.setAlpha(0.8);

    this.direction = direction;
    this.textSize = { width: bounds.width, height: bounds.height };
    this.fit((scene as { playerZoom?: number }).playerZoom ?? 1);

    // Chat stays readable when the player zooms out [BaseScene]: held at
    // its CSS size, like name tags.
    scene.events.on(WORLD_USER_ZOOM_EVENT, this.fit, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      scene.events.off(WORLD_USER_ZOOM_EVENT, this.fit, this);
    });
  }

  /**
   * Counter-scale by the player's zoom, growing up and away from the
   * Bumpkin: the bubble's bottom edge (BUBBLE_BELOW_TEXT under the text)
   * stays where it sits at zoom 1, just above the Bumpkin's head.
   */
  private fit(userZoom: number) {
    // A resize can change the world scale [BaseScene.onCanvasResize]: keep
    // the fallback face sharp. A zoom alone leaves baseZoom, and the text, as is.
    const baseZoom = (this.scene as { baseZoom?: number }).baseZoom;
    if (
      this.text instanceof Phaser.GameObjects.Text &&
      baseZoom &&
      this.text.style.resolution !== baseZoom
    ) {
      this.text.setResolution(baseZoom);
    }

    const scale = 1 / (userZoom || 1);
    const bottom = -12 + BUBBLE_BELOW_TEXT;
    this.setScale(scale);
    this.setPosition(
      this.direction === "right" ? 2 : -this.textSize.width * scale,
      bottom - (this.textSize.height + BUBBLE_BELOW_TEXT) * scale,
    );
  }

  private createBitmapText(text: string, maxWidth: number) {
    const MAX_CHARS_PER_LINE = 40;

    return this.scene.add
      .bitmapText(
        0,
        0,
        "pixelmix",
        this.wordWrap(text, MAX_CHARS_PER_LINE),
        3.5,
      )
      .setMaxWidth(maxWidth);
  }

  // Real (non-bitmap) font for scripts the pixel atlas can't render. Reads
  // the player's font settings so it matches whatever they picked for the
  // rest of the UI (see FontSettings.tsx / lib/utils/fonts.ts) - read fresh
  // rather than cached, since that choice can change while the world scene
  // is already running.
  private createFallbackText(text: string, maxWidth: number) {
    const fontFamily = getResolvedFontFamily();

    return this.scene.add
      .text(0, 0, text, {
        fontFamily,
        fontSize: "5px",
        color: "#181425",
        // One texel per device pixel at the camera's zoom (DPR x world
        // scale), so the fallback face is as sharp as the bitmap one. At
        // the player's zoom 1 [BaseScene.baseZoom], so it stays sharp when
        // they zoom back in while it is up.
        resolution:
          (this.scene as { baseZoom?: number }).baseZoom ??
          (this.scene.cameras.main?.zoom || 4),
      })
      .setWordWrapWidth(maxWidth, true);
  }

  // Method to wrap text with a max number of characters per line
  private wordWrap(text: string, maxCharsPerLine: number): string {
    const words = text.split(" ");
    let wrappedText = "";
    let currentLine = "";

    words.forEach((word) => {
      if ((currentLine + word).length <= maxCharsPerLine) {
        currentLine += word + " ";
      } else {
        wrappedText += currentLine.trim() + "\n";
        currentLine = word + " ";
      }
    });

    wrappedText += currentLine.trim();
    return wrappedText;
  }

  public changeDirection(direction: "right" | "left") {
    this.bubble.setScale(direction === "right" ? 1 : -1, 1);
    this.direction = direction;
    this.fit(1 / this.scaleX);
  }
}
