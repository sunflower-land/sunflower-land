import Phaser from "phaser";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { translate } from "lib/i18n/translate";
import { queueImage, runLoader } from "../core/assets";
import { DPR } from "../core/rendering";
import { outlinedTexture } from "../core/pixelArt";
import {
  GLYPH_ORIGIN_Y,
  bakeLettering,
  loadLetteringFonts,
  type LetteringWeight,
} from "./pixelLettering";
import type { BannerStyle } from "./bannerStyles";
import { CAPTION_TONES, THEMES } from "./bannerTheme";
import { bakeCard, bakePixels } from "./pixelSprites";
import { setOverlayTappable } from "./bannerOverlay";

/**
 * The "Spring has started", "Auction is live!" announcements: a few seconds
 * of animation over the game that plays itself out and leaves.
 *
 * It is the only scene of its own see-through game over the HUD
 * [bannerOverlay.ts], rather than objects in the farm's or the world's, so it
 * holds still on screen while the player moves underneath and the HUD never
 * covers it. It takes no input: every tap goes to the game. The exception is
 * a banner that waits to be tapped away [waitForTap].
 */

export type Letter = Phaser.GameObjects.Image & { homeX: number };

/** Space kept clear at the screen's sides, in CSS px. */
const SIDE_MARGIN = 10;

const TAP_PROMPT = () => translate("statements.tapCont");

/** And at its top and bottom. */
const EDGE_MARGIN = 6;

/** [BannerStyle.reach] of the still title under its emblem. */
const STILL_REACH = { above: 54, below: 92 };

/** Narrower than this, the HUD's side buttons reach in over the title. */
const NARROW_SCREEN = 560;

/** Captions wrap rather than drop below this many CSS px per art px. */
const CAPTION_SCALE = 2;
/** Nor run on across a wide screen, in art px. */
const CAPTION_ROOM = 300;
const CAPTION_LINE = 15;

const SUNBURST_STEP_MS = 90;

/** Art wider than this is an exported picture, not a sprite. */
const LARGEST_SPRITE = 256;

/** The backdrop runs this far past the screen, so a shake shows no edge. */
const BLEED = 60;

/**
 * How far down the screen the title sits, in CSS px: between the HUD's top
 * corners, or below them on a phone held upright.
 */
const anchorY = (width: number, height: number) =>
  Math.round(
    width < NARROW_SCREEN
      ? Math.min(275, height * 0.45)
      : Math.min(Math.max(height * 0.22, 150), 210),
  );

export class EventBannerScene extends Phaser.Scene {
  /** Everything drawn, in art px around the title's centre. */
  root!: Phaser.GameObjects.Container;
  private motes: string[] = [];
  private shade: Phaser.GameObjects.Rectangle | undefined;

  private readonly bakedKeys = new Set<string>();
  private finished = false;
  private artWidth = 1;

  constructor(
    key: string,
    private style: BannerStyle,
    private readonly options: {
      /** [Settings > Animations] off: fade a still title in and out. */
      still: boolean;
      /** The banner as of now, or undefined once its event is over. */
      refresh: () => BannerStyle | undefined;
      /** It couldn't be put on; `onDone` follows. */
      onFailed: (error: unknown) => void;
      /** The player tapped it away, however soon. */
      onDismissed: () => void;
      onDone: () => void;
    },
  ) {
    super({ key });
  }

  create() {
    this.input.enabled = false;
    // Objects are laid out in CSS px, drawn at the canvas's resolution.
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    // Stopped by someone else: let the controller go, or it would wait on
    // this banner for good.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.finish());
    // Removing a running scene destroys it without a SHUTDOWN.
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.bakedKeys.forEach((baked) => this.textures.remove(baked));
    });
    this.begin().catch((error) => {
      this.options.onFailed(error);
      this.finish();
    });
  }

  private async begin() {
    const { title, captions, emblem, art, theme } = this.style;
    [emblem, ...art].forEach((url) => queueImage(this, url));
    await Promise.all([
      runLoader(this),
      loadLetteringFonts([title, ...captions, TAP_PROMPT()].join("")),
    ]);
    if (this.finished || !this.sys.isActive()) return;
    // Its event may have ended, or the farm changed, while the art loaded.
    const style = this.options.refresh();
    if (!style) {
      this.finish();
      return;
    }
    this.style = style;

    this.motes = THEMES[theme].motes.map((rows, index) =>
      bakePixels(this, `event-mote|${theme}|${index}`, rows),
    );
    this.root = this.add.container(0, 0);
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);

    if (this.options.still) this.playStill();
    else {
      // Tweens and timers run every part of the show, so this speeds up all
      // of it together.
      const speed = style.speed ?? 1;
      this.tweens.timeScale = speed;
      this.time.timeScale = speed;
      style.play(this);
    }
  }

  /** Its art has loaded and it is playing. */
  get showing() {
    return !!this.root && !this.finished;
  }

  /** The screen in CSS px. */
  get screen() {
    return { width: this.scale.width / DPR, height: this.scale.height / DPR };
  }

  private layout() {
    const { width, height } = this.screen;
    const { still } = this.options;
    const anchor = still ? undefined : this.style.anchorY;
    const maxScale = (still ? undefined : this.style.maxScale) ?? PIXEL_SCALE;
    const { above, below } = still ? STILL_REACH : this.style.reach;
    const scale = Math.min(
      maxScale,
      (width - SIDE_MARGIN * 2) / this.artWidth,
      (height - EDGE_MARGIN * 2) / (above + below),
    );
    // A short screen (a phone on its side) pulls it in from either edge.
    const y = Phaser.Math.Clamp(
      anchor ? anchor(height) : anchorY(width, height),
      EDGE_MARGIN + above * scale,
      height - EDGE_MARGIN - below * scale,
    );
    this.root.setPosition(Math.round(width / 2), Math.round(y));
    this.root.setScale(scale);
    this.shade?.setSize(width + BLEED * 2, height + BLEED * 2);
  }

  /**
   * Say how wide the banner is, in art px, so it shrinks to fit a screen it
   * would overflow (long translations on a phone).
   */
  fit(artWidth: number) {
    this.artWidth = artWidth;
    this.layout();
  }

  /** A sheet of colour over the whole game, behind the banner. Starts clear. */
  backdrop(color: number): Phaser.GameObjects.Rectangle {
    this.shade = this.add
      .rectangle(-BLEED, -BLEED, 1, 1, color)
      .setOrigin(0, 0)
      .setAlpha(0);
    this.layout();
    this.children.sendToBack(this.shade);
    return this.shade;
  }

  /**
   * The sky between the backdrop and the banner, for art that fills the
   * screen: laid out from the screen's top left in the farm's art px, whatever
   * size the banner is. `width` and `height` are the screen's, in those px.
   */
  sky() {
    const layer = this.add.container(0, 0).setScale(PIXEL_SCALE);
    this.children.moveBelow(layer, this.root);
    return { layer, ...this.skySize() };
  }

  /** The [sky]'s size now: it changes when a phone is turned. */
  skySize() {
    const { width, height } = this.screen;
    return {
      width: Math.ceil(width / PIXEL_SCALE),
      height: Math.ceil(height / PIXEL_SCALE),
    };
  }

  /** A line of lettering centred on `y`, one image per letter. */
  letters(
    text: string,
    y: number,
    weight: LetteringWeight = "display",
  ): { letters: Letter[]; width: number } {
    const { glyphs, width } = bakeLettering(
      this,
      text,
      weight,
      weight === "display" ? THEMES[this.style.theme].title : CAPTION_TONES,
      this.bakedKeys,
    );
    const letters = glyphs.map(({ key, x }) => {
      const letter = this.add
        .image(x, y, key)
        .setOrigin(0.5, GLYPH_ORIGIN_Y) as Letter;
      letter.homeX = x;
      this.root.add(letter);
      return letter;
    });
    return { letters, width };
  }

  /**
   * A caption in its own container, so it moves and fades as one. Wrapped
   * where a phone would have to shrink the whole banner to fit it on a line;
   * it can still be wider than the title, so count its `width` in [fit]. Its
   * `height` is how far down the next line goes.
   */
  caption(text: string, y: number): Phaser.GameObjects.Container {
    const room = Math.min(
      (this.screen.width - SIDE_MARGIN * 2) / CAPTION_SCALE,
      CAPTION_ROOM,
    );
    const lines = this.wrap(text, room).map((line, index) =>
      this.letters(line, index * CAPTION_LINE, "caption"),
    );
    const container = this.add
      .container(
        0,
        y,
        lines.flatMap(({ letters }) => letters),
      )
      .setSize(
        Math.max(0, ...lines.map(({ width }) => width)),
        lines.length * CAPTION_LINE,
      );
    this.root.add(container);
    return container;
  }

  /** Break `text` between words into lines up to `room` art px wide. */
  private wrap(text: string, room: number): string[] {
    const widthOf = (line: string) =>
      bakeLettering(this, line, "caption", CAPTION_TONES, this.bakedKeys).width;
    return text.split(" ").reduce<string[]>((lines, word) => {
      const last = lines[lines.length - 1];
      const longer = last ? `${last} ${word}` : word;
      return last && widthOf(longer) > room
        ? [...lines, word]
        : [...lines.slice(0, -1), longer];
    }, []);
  }

  /**
   * Art with a white rim, so it reads over whatever ground is below. Drawn
   * at its own pixel size, or shrunk until neither side is over `maxSize`.
   */
  rimmed(
    art: string,
    x: number,
    y: number,
    maxSize = Infinity,
  ): Phaser.GameObjects.Image {
    const isPicture =
      maxSize !== Infinity &&
      this.textures.exists(art) &&
      this.textures.getFrame(art).width > LARGEST_SPRITE;
    const rimmed = isPicture
      ? bakeCard(this, art, maxSize)
      : outlinedTexture(this, art, 1);
    const image = this.add.image(x, y, rimmed?.key ?? art);
    image.setScale(rimmed?.scale ?? 1);
    const size = Math.max(image.displayWidth, image.displayHeight);
    if (size > maxSize) image.setScale((image.scale * maxSize) / size);
    this.root.add(image);
    return image;
  }

  /** Turning rays [pixelSprites.ts bakeSunburst], hidden until shown. */
  sunburst(
    frames: string[],
    x: number,
    y: number,
    alpha = 0.7,
    parent = this.root,
  ) {
    const rays = this.add.image(x, y, frames[0]).setScale(0).setAlpha(alpha);
    parent.add(rays);
    let frame = 0;
    this.time.addEvent({
      delay: SUNBURST_STEP_MS,
      loop: true,
      callback: () => rays.setTexture(frames[++frame % frames.length]),
    });
    const scaleTo = (scale: number, duration: number, ease: string) =>
      this.tweens.add({ targets: rays, scale, duration, ease });
    return {
      show: () => scaleTo(1, 420, "Back.out"),
      hide: () => scaleTo(0, 280, "Back.in"),
    };
  }

  /** A puff of the theme's motes out of a point. */
  puff(x: number, y: number, count: number, reach = 26) {
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2 + Math.random() * 0.4;
      const distance = reach * (0.6 + Math.random() * 0.4);
      const mote = this.mote(x, y);
      this.tweens.add({
        targets: mote,
        x: x + Math.cos(angle) * distance,
        y: { value: y + Math.sin(angle) * distance * 0.7, ease: "Quad.out" },
        duration: 420 + Math.random() * 260,
        ease: "Cubic.out",
        onComplete: () =>
          this.tweens.add({
            targets: mote,
            y: "+=8",
            alpha: 0,
            duration: 380,
            ease: "Sine.in",
            onComplete: () => mote.destroy(),
          }),
      });
    }
  }

  /** One mote let go into the air: it wanders up and fades. */
  drift(x: number, y: number) {
    const mote = this.mote(x, y).setScale(0);
    const duration = 1100 + Math.random() * 500;
    this.tweens.add({ targets: mote, scale: 1, duration: 160 });
    this.tweens.add({
      targets: mote,
      x: x + (Math.random() - 0.5) * 24,
      duration,
      ease: "Sine.inOut",
    });
    this.tweens.add({
      targets: mote,
      y: y - 26 - Math.random() * 18,
      alpha: { value: 0, ease: "Expo.in" },
      duration,
      ease: "Sine.out",
      onComplete: () => mote.destroy(),
    });
  }

  /** One of the theme's motes, at random. */
  moteKey() {
    return this.motes[Math.floor(Math.random() * this.motes.length)];
  }

  private mote(x: number, y: number) {
    const mote = this.add.image(x, y, this.moteKey());
    this.root.add(mote);
    return mote;
  }

  /** Rock gently between here and `y` until its tweens are killed. */
  bob(target: Phaser.GameObjects.Image, y: number, duration = 700) {
    this.tweens.add({
      targets: target,
      y,
      duration,
      yoyo: true,
      repeat: -1,
      ease: "Sine.inOut",
    });
  }

  /** Jolt the banner (never the game under it) by up to `pixels` art px. */
  shake(pixels: number, duration = 180) {
    const { width, height } = this.screen;
    const reach = pixels * this.root.scaleX;
    // The camera keeps its own clock, which the style's speed doesn't reach.
    this.cameras.main.shake(
      duration / this.tweens.timeScale,
      new Phaser.Math.Vector2(reach / width, reach / height),
    );
  }

  /**
   * Run `then` after `ms` on the tweens' clock. The scene's timers count
   * capped frame deltas while tweens follow the wall clock, so mixing the two
   * pulls the choreography apart whenever frames drop.
   */
  after(ms: number, then: () => void) {
    this.tweens.addCounter({ delay: ms, duration: 1, onComplete: then });
  }

  /**
   * Hold here, asking for a tap at `y`, then run `then`. From the moment it
   * asks, a tap belongs to the banner and not to the game under it.
   */
  waitForTap(y: number, then: () => void) {
    // Mid-drag, the game still needs to hear the finger lift.
    if (this.input.manager.pointers.some((pointer) => pointer.isDown)) {
      this.after(100, () => this.waitForTap(y, then));
      return;
    }
    const prompt = this.caption(TAP_PROMPT(), y).setAlpha(0);
    this.tweens.add({ targets: prompt, alpha: 1, duration: 300 });

    this.input.enabled = true;
    setOverlayTappable(this, true);
    // Bigger than any screen, so a resize or a turned phone stays covered.
    const cover = this.add.zone(0, 0, 10000, 10000).setOrigin(0, 0);
    cover.setInteractive();
    cover.once("pointerdown", () =>
      cover.once("pointerup", () => {
        cover.destroy();
        this.input.enabled = false;
        setOverlayTappable(this, false);
        this.options.onDismissed();
        this.tweens.add({ targets: prompt, alpha: 0, duration: 160 });
        then();
      }),
    );
  }

  private playStill() {
    const { title, captions, emblem, emblemSize, waitsForTap } = this.style;
    const { width } = this.letters(title, 0);
    let nextY = 24;
    const widths = captions.map((text) => {
      const caption = this.caption(text, nextY);
      nextY += caption.height + 4;
      return caption.width;
    });
    this.fit(Math.max(width + 8, ...widths));
    if (this.textures.exists(emblem)) {
      const image = this.rimmed(emblem, 0, 0, emblemSize);
      image.setY(-10 - image.displayHeight / 2);
    }
    this.root.setAlpha(0);
    const fade = (alpha: number, onComplete: () => void) =>
      void this.tweens.add({
        targets: this.root,
        alpha,
        duration: 300,
        onComplete,
      });
    const leave = () => fade(0, () => this.finish());
    fade(1, () => {
      if (waitsForTap) this.waitForTap(nextY, leave);
      else this.after(3000, leave);
    });
  }

  /** The banner has left the screen (or is being cut short). */
  finish() {
    if (this.finished) return;
    this.finished = true;
    this.options.onDone();
  }
}
