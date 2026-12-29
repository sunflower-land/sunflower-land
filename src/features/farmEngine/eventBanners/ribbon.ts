import ribbonArt from "assets/ui/banner.png";
import { playActionSound } from "lib/utils/actionSounds";
import type { EventBannerScene } from "./EventBannerScene";
import { bakeCanvas } from "./pixelSprites";

/** [ui/banner.png] the tails with each end of the plank, and one middle px. */
export const RIBBON = { width: 116, height: 25, cap: 24 };
/** The plank is centred higher than the art: the tails hang below it. */
export const PLANK_CENTRE = 10;

export const RIBBON_ART = ribbonArt;

/**
 * The wooden ribbon with the banner's title along it, centred on `y`. Made
 * rolled up and unseen; objects added after it draw in front.
 */
export function makeRibbon(scene: EventBannerScene, title: string, y = 0) {
  const { tweens, root } = scene;

  const slice = (part: string, x: number, width: number) => {
    const frame = scene.textures.exists(ribbonArt)
      ? scene.textures.getFrame(ribbonArt)
      : undefined;
    const source = frame?.source.image as CanvasImageSource;
    // Art that failed to load leaves Phaser's blank texture, not a blank
    // slice every later ribbon would reuse.
    const key = !frame
      ? "__DEFAULT"
      : bakeCanvas(
          scene,
          `event-ribbon|${part}`,
          width,
          RIBBON.height,
          (context) =>
            context.drawImage(
              source,
              frame.cutX + x,
              frame.cutY,
              width,
              RIBBON.height,
              0,
              0,
              width,
              RIBBON.height,
            ),
        );
    const image = scene.add
      .image(0, y, key)
      .setOrigin(0.5, PLANK_CENTRE / RIBBON.height)
      .setVisible(false);
    root.add(image);
    return image;
  };
  const middle = slice("middle", RIBBON.width / 2, 1);
  const left = slice("left", 0, RIBBON.cap);
  const right = slice("right", RIBBON.width - RIBBON.cap, RIBBON.cap);
  const parts = [middle, left, right];

  const { letters, width: titleWidth } = scene.letters(title, y);
  letters.forEach((letter) => letter.setScale(0));
  const open = Math.max(44, Math.round(titleWidth / 2) * 2 - 12);

  const roll = (width: number) => {
    const half = Math.round(width / 2);
    // A pixel under each end: at a phone's uneven scale, edges that only
    // touch leave a hairline between them.
    middle.setDisplaySize(half * 2 + 2, RIBBON.height);
    left.setX(-half - RIBBON.cap / 2);
    right.setX(half + RIBBON.cap / 2);
  };
  const rollTo = (from: number, to: number, duration: number, ease: string) =>
    tweens.addCounter({
      from,
      to,
      duration,
      ease,
      onUpdate: (tween) => roll(tween.getValue() ?? to),
    });

  return {
    /** How wide it gets, tails included. */
    width: open + RIBBON.cap * 2,

    unroll() {
      parts.forEach((part) => part.setVisible(true));
      roll(0);
      rollTo(0, open, 460, "Back.out");
      // Browsers hold sound back until the first tap: a banner that beats it
      // stays silent rather than being heard late. Older browsers can't say
      // whether there has been one, so they always play it.
      if (navigator.userActivation?.hasBeenActive !== false) {
        playActionSound("banner");
      }
    },

    /** The title pops up from its middle out, starting after `delay`. */
    popTitle(delay: number) {
      letters.forEach((letter) =>
        tweens.add({
          targets: letter,
          scale: 1,
          y: { from: y + 5, to: y },
          delay: delay + Math.abs(letter.homeX) * 5,
          duration: 300,
          ease: "Back.out",
        }),
      );
    },

    /** The title goes from its ends in, starting after `delay`. */
    dropTitle(delay: number) {
      letters.forEach((letter) =>
        tweens.add({
          targets: letter,
          scale: 0,
          delay: delay + (titleWidth / 2 - Math.abs(letter.homeX)) * 2,
          duration: 160,
          ease: "Back.in",
        }),
      );
    },

    rollUp() {
      rollTo(open, 0, 300, "Cubic.in");
    },

    hide() {
      parts.forEach((part) => part.setVisible(false));
    },
  };
}
