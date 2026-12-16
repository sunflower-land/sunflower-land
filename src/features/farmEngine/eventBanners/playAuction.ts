import type { Auction } from "features/game/lib/auctionMachine";
import { getAuctionItemImage } from "features/retreat/components/auctioneer/lib/getAuctionItemDisplay";
import { getAuctionItemType } from "features/retreat/components/auctioneer/lib/getAuctionItemType";
import { translate } from "lib/i18n/translate";
import { INK } from "./bannerTheme";
import type { BannerStyle } from "./bannerStyles";
import type { EventBannerScene } from "./EventBannerScene";
import { GAVEL, GAVEL_BLOCK, bakePixels, bakeSunburst } from "./pixelSprites";
import { makeRibbon, RIBBON_ART } from "./ribbon";

/**
 * Going once, going twice: a gavel comes down on its block three times, and
 * the third one knocks the ribbon open. Whatever is under the hammer rises
 * out from behind it into a turning sunburst.
 */

const STRIKES_AT = [480, 900, 1500];
const LEAVE_AT = 6000;
/** Where the lot is shown: above the ribbon. */
const LOT_Y = -39;
const LOT_SIZE = 42;
/** A size up from the farm's art, so it isn't missed. */
const MAX_SCALE = 3.75;
/** Degrees the gavel is held back before a strike. */
const RAISED = 42;
const WOUND_UP = 68;

export function auctionStyle(auction: Auction): BannerStyle {
  const title = translate("auction.live");
  const lot = getAuctionItemImage(auction);
  const caption = getAuctionItemType(auction);

  return {
    theme: "auction",
    title,
    captions: [caption],
    emblem: lot,
    emblemSize: LOT_SIZE,
    art: [RIBBON_ART],
    maxScale: MAX_SCALE,
    reach: { above: 64, below: 34 },
    anchorY: (height) => Math.min(Math.max(height * 0.42, 260), 400),
    play: (scene) => playAuction(scene, { title, lot, caption }),
  };
}

function playAuction(
  scene: EventBannerScene,
  { title, lot, caption: lotName }: Record<"title" | "lot" | "caption", string>,
) {
  const { tweens, root } = scene;

  // The house lights go down.
  const dusk = scene.backdrop(INK);
  tweens.add({ targets: dusk, alpha: 0.45, duration: 300 });

  const rays = [
    scene.sunburst(bakeSunburst(scene, 88, "#f77622"), 0, LOT_Y, 0.55),
    scene.sunburst(bakeSunburst(scene, 56, "#fee761"), 0, LOT_Y),
  ];
  const prize = scene.textures.exists(lot)
    ? scene.rimmed(lot, 0, 0, LOT_SIZE).setVisible(false)
    : undefined;

  const ribbon = makeRibbon(scene, title);
  const caption = scene.caption(lotName, 25).setAlpha(0);
  scene.fit(Math.max(ribbon.width, caption.width));

  const block = scene.add.image(
    0,
    4,
    bakePixels(scene, "event-gavel-block", GAVEL_BLOCK),
  );
  // Held by the end of its handle, so it swings about the hand.
  const gavelKey = bakePixels(scene, "event-gavel", GAVEL);
  const gavel = scene.add.image(23, -9, gavelKey).setOrigin(1, 0.5);
  root.add([block, gavel]);

  block.setScale(0);
  tweens.add({ targets: block, scale: 1, duration: 260, ease: "Back.out" });
  gavel.setAlpha(0).setAngle(RAISED);
  tweens.add({ targets: gavel, alpha: 1, duration: 140 });

  STRIKES_AT.forEach((at, index) => {
    const last = index === STRIKES_AT.length - 1;
    if (last) {
      tweens.add({
        targets: gavel,
        angle: WOUND_UP,
        delay: at - 330,
        duration: 210,
        ease: "Sine.out",
      });
    }
    tweens.add({
      targets: gavel,
      angle: 0,
      delay: at - 110,
      duration: 110,
      ease: "Cubic.in",
    });
    scene.after(at, () => {
      scene.shake(last ? 3 : 1.5);
      scene.puff(0, 0, last ? 22 : 8, last ? 52 : 22);
      tweens.add({
        targets: block,
        scaleY: 0.7,
        duration: 50,
        yoyo: true,
      });
      if (last) return;
      tweens.add({
        targets: gavel,
        angle: RAISED,
        delay: 60,
        duration: 170,
        ease: "Quad.out",
      });
    });
  });

  const soldAt = STRIKES_AT[STRIKES_AT.length - 1];
  scene.after(soldAt + 90, () => {
    ribbon.unroll();
    block.setVisible(false);
    // The gavel is tossed up and away.
    tweens.add({
      targets: gavel,
      x: "+=46",
      y: "-=40",
      angle: 200,
      duration: 380,
      ease: "Quad.out",
    });
    tweens.add({
      targets: gavel,
      scale: 0,
      delay: 220,
      duration: 180,
      ease: "Back.in",
    });
  });
  ribbon.popTitle(soldAt + 230);

  scene.after(soldAt + 620, () => {
    rays.forEach((ray) => ray.show());
    if (prize) {
      prize.setVisible(true);
      tweens.add({
        targets: prize,
        y: LOT_Y,
        duration: 420,
        ease: "Back.out",
        onComplete: () => {
          scene.bob(prize, LOT_Y - 2);
          scene.puff(0, LOT_Y, 12, 34);
        },
      });
    }
    tweens.add({ targets: caption, alpha: 1, delay: 260, duration: 220 });
  });
  [1700, 2600, 3500].forEach((later) =>
    scene.after(soldAt + later, () =>
      scene.puff((Math.random() - 0.5) * 50, LOT_Y, 6, 24),
    ),
  );

  scene.after(LEAVE_AT, () => {
    rays.forEach((ray) => ray.hide());
    tweens.add({ targets: dusk, alpha: 0, delay: 700, duration: 450 });
    tweens.add({ targets: caption, alpha: 0, duration: 160 });
    if (prize) {
      tweens.killTweensOf(prize);
      tweens.add({
        targets: prize,
        y: 0,
        duration: 260,
        ease: "Back.in",
        onComplete: () => prize.setVisible(false),
      });
    }
    ribbon.dropTitle(200);
    scene.after(480, () => ribbon.rollUp());
    scene.after(790, () => {
      ribbon.hide();
      scene.puff(0, 0, 18, 40);
    });
    scene.after(1900, () => scene.finish());
  });
}
