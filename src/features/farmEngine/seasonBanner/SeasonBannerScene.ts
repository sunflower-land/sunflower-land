import Phaser from "phaser";
import ribbon from "assets/ui/banner.png";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { SEASON_DETAILS } from "features/game/types/calendar";
import type { TemperateSeasonName } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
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
import { CAPTION_TONES, TITLE_TONES, bakeMotes } from "./seasonTheme";
import {
  getSeasonArrivals,
  type ArrivalName,
  type SeasonArrivals,
} from "./seasonArrivals";
import { playRibbon } from "./playRibbon";

/**
 * The "Spring has started" announcement: a few seconds of animation over the
 * farm that plays itself out and leaves.
 *
 * It is its own scene on the farm's game rather than objects in FarmScene,
 * so it holds still on screen while the player pans and zooms underneath,
 * and it takes no input: every tap goes to the farm.
 */

export type Letter = Phaser.GameObjects.Image & { homeX: number };

/** Space kept clear at the screen's sides, in CSS px. */
const SIDE_MARGIN = 10;

/** Narrower than this, the HUD's side buttons reach in over the title. */
const NARROW_SCREEN = 560;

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

export class SeasonBannerScene extends Phaser.Scene {
  /** Everything drawn, in art px around the title's centre. */
  root!: Phaser.GameObjects.Container;
  arrivals: SeasonArrivals;
  title = "";
  motes: string[] = [];
  readonly icon: string;
  readonly ribbonArt = ribbon;

  private readonly bakedKeys = new Set<string>();
  private finished = false;
  private artWidth = 1;

  constructor(
    key: string,
    readonly season: TemperateSeasonName,
    /** [Settings > Animations] off: fade a still title in and out. */
    private readonly still: boolean,
    private readonly onDone: () => void,
  ) {
    super({ key });
    this.arrivals = getSeasonArrivals(season);
    this.icon = SEASON_DETAILS[season].icon;
  }

  create() {
    this.input.enabled = false;
    // Objects are laid out in CSS px, drawn at the canvas's resolution.
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    // Removing a running scene destroys it without a SHUTDOWN.
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      this.bakedKeys.forEach((baked) => this.textures.remove(baked));
    });
    void this.play();
  }

  private async play() {
    this.title = translate("season.hasStarted", {
      season: translate(`season.${this.season}`),
    });
    const crops = this.arrivals.crops.map((name) => ITEM_DETAILS[name].image);
    const fish = this.arrivals.fish.map((name) => ITEM_DETAILS[name].image);
    [this.icon, this.ribbonArt, ...crops, ...fish].forEach((url) =>
      queueImage(this, url),
    );
    await Promise.all([
      runLoader(this),
      loadLetteringFonts(`${this.title}${translate("season.newCrops")}`),
    ]);
    if (this.finished || !this.sys.isActive()) return;

    // Art that failed to load is left out, not drawn as a missing texture.
    const loaded = (name: ArrivalName) =>
      this.textures.exists(ITEM_DETAILS[name].image);
    this.arrivals = {
      crops: this.arrivals.crops.filter(loaded),
      fish: this.arrivals.fish.filter(loaded),
    };
    this.motes = bakeMotes(this, this.season);

    this.root = this.add.container(0, 0);
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);

    if (this.still) this.playStill();
    else playRibbon(this);
  }

  /** The screen in CSS px. */
  get screen() {
    return { width: this.scale.width / DPR, height: this.scale.height / DPR };
  }

  private layout() {
    const { width, height } = this.screen;
    this.root.setPosition(Math.round(width / 2), anchorY(width, height));
    this.root.setScale(
      Math.min(PIXEL_SCALE, (width - SIDE_MARGIN * 2) / this.artWidth),
    );
  }

  /**
   * Say how wide the banner is, in art px, so it shrinks to fit a screen it
   * would overflow (long translations on a phone).
   */
  fit(artWidth: number) {
    this.artWidth = artWidth;
    this.layout();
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
      weight === "display" ? TITLE_TONES[this.season] : CAPTION_TONES,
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

  /** A caption in its own container, so it moves and fades as one. */
  caption(text: string, y: number): Phaser.GameObjects.Container {
    const { letters } = this.letters(text, 0, "caption");
    const container = this.add.container(0, y, letters);
    this.root.add(container);
    return container;
  }

  item(name: ArrivalName, x: number, y: number): Phaser.GameObjects.Image {
    return this.rimmed(ITEM_DETAILS[name].image, x, y);
  }

  /** The season's leaf, sun, maple leaf or snowflake. */
  emblem(x: number, y: number): Phaser.GameObjects.Image {
    return this.rimmed(this.icon, x, y);
  }

  /** Art with a white rim, so it reads over whatever ground is below. */
  private rimmed(art: string, x: number, y: number): Phaser.GameObjects.Image {
    const rimmed = outlinedTexture(this, art, 1);
    const image = this.add.image(x, y, rimmed?.key ?? art);
    image.setScale(rimmed?.scale ?? 1);
    this.root.add(image);
    return image;
  }

  /** A puff of the season's motes out of a point. */
  puff(x: number, y: number, count: number, reach = 26) {
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2 + Math.random() * 0.4;
      const distance = reach * (0.6 + Math.random() * 0.4);
      const mote = this.add.image(x, y, this.motes[index % this.motes.length]);
      this.root.add(mote);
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

  /**
   * Run `then` after `ms` on the tweens' clock. The scene's timers count
   * capped frame deltas while tweens follow the wall clock, so mixing the two
   * pulls the choreography apart whenever frames drop.
   */
  after(ms: number, then: () => void) {
    this.tweens.addCounter({ delay: ms, duration: 1, onComplete: then });
  }

  private playStill() {
    const { width } = this.letters(this.title, 0);
    this.fit(width + 8);
    this.emblem(0, -18);
    this.root.setAlpha(0);
    this.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 300,
      hold: 3000,
      yoyo: true,
      onComplete: () => this.finish(),
    });
  }

  /** The banner has left the screen (or is being cut short). */
  finish() {
    if (this.finished) return;
    this.finished = true;
    this.onDone();
  }
}
