import { ITEM_DETAILS } from "features/game/types/images";
import { translate } from "lib/i18n/translate";
import type { BannerStyle } from "./bannerStyles";
import type { EventBannerScene } from "./EventBannerScene";
import { makeRibbon, RIBBON_ART } from "./ribbon";

/**
 * The heart balloon floats up from the bottom of the screen trailing hearts,
 * lets the ribbon down from its basket, waits, then flies off over the top.
 */

const BALLOON = "world/heart_air_balloon.webp";
/** The art without the shadow it casts on the plaza's ground. */
const BALLOON_AIRBORNE = { width: 64, height: 89 };

const ARRIVE_MS = 1700;
const LEAVE_AT = 6200;
/** The basket's floor sits just above the ribbon. */
const HOVER_Y = -13;
const CHARM_Y = 26;
/** A size up from the farm's art, so it isn't missed. */
const MAX_SCALE = 3.4;

export function loveIslandStyle(): BannerStyle {
  const title = translate("loveIsland.isOpen");
  const caption = translate("loveIsland.catchBalloon");
  const charm = ITEM_DETAILS["Love Charm"].image;

  return {
    theme: "loveIsland",
    title,
    captions: [caption],
    emblem: charm,
    art: [RIBBON_ART, BALLOON],
    // Room for the whole balloon over the ribbon.
    maxScale: MAX_SCALE,
    reach: { above: BALLOON_AIRBORNE.height + 17, below: CHARM_Y + 27 },
    anchorY: (height) => Math.min(Math.max(height * 0.53, 350), 460),
    // Over in 70% of the time.
    speed: 1 / 0.7,
    play: (scene) => playLoveIsland(scene, { title, caption, charm }),
  };
}

function playLoveIsland(
  scene: EventBannerScene,
  art: { title: string; caption: string; charm: string },
) {
  const { tweens, root } = scene;

  const charms = [-1, 1].map((side) =>
    scene.rimmed(art.charm, side * 14, 0).setVisible(false),
  );

  const texture = scene.textures.get(BALLOON);
  if (!texture.has("airborne")) {
    const { width, height } = BALLOON_AIRBORNE;
    texture.add("airborne", 0, 0, 0, width, height);
  }
  const balloon = scene.add
    .image(0, 0, BALLOON, "airborne")
    .setOrigin(0.5, 1)
    .setVisible(scene.textures.exists(BALLOON));
  root.add(balloon);

  const ribbon = makeRibbon(scene, art.title);
  const caption = scene.caption(art.caption, CHARM_Y + 17).setAlpha(0);
  scene.fit(Math.max(ribbon.width, caption.width));

  // From below the bottom edge to the top one, whatever the screen's size.
  const { height } = scene.screen;
  const below = (height - root.y) / root.scaleY + BALLOON_AIRBORNE.height + 6;
  const above = -root.y / root.scaleY - 6;

  balloon.setPosition(-34, below);
  tweens.add({
    targets: balloon,
    y: HOVER_Y,
    duration: ARRIVE_MS,
    ease: "Cubic.out",
  });
  // It swings in on the wind, leaning the way it is blown.
  tweens.add({
    targets: balloon,
    x: 0,
    duration: ARRIVE_MS,
    ease: "Back.out",
  });

  const trail = scene.time.addEvent({
    delay: 90,
    loop: true,
    // Either side of the balloon, where they aren't red on red.
    callback: () =>
      scene.drift(
        balloon.x + (Math.random() < 0.5 ? -1 : 1) * (22 + Math.random() * 38),
        balloon.y - Math.random() * 60,
      ),
  });

  scene.after(ARRIVE_MS - 450, () => {
    ribbon.unroll();
    scene.puff(0, 0, 18, 44);
    scene.bob(balloon, HOVER_Y - 3, 1100);
  });
  ribbon.popTitle(ARRIVE_MS - 310);

  charms.forEach((charm, index) =>
    scene.after(ARRIVE_MS + 260 + index * 110, () => {
      charm.setVisible(true);
      tweens.add({
        targets: charm,
        y: CHARM_Y,
        duration: 380,
        ease: "Back.out",
        onComplete: () => scene.bob(charm, CHARM_Y - 2),
      });
    }),
  );
  tweens.add({
    targets: caption,
    alpha: 1,
    delay: ARRIVE_MS + 560,
    duration: 220,
  });

  scene.after(LEAVE_AT, () => {
    tweens.add({ targets: caption, alpha: 0, duration: 160 });
    charms.forEach((charm) => {
      tweens.killTweensOf(charm);
      tweens.add({
        targets: charm,
        y: 0,
        duration: 220,
        ease: "Back.in",
        onComplete: () => charm.setVisible(false),
      });
    });
    ribbon.dropTitle(160);
    scene.after(400, () => ribbon.rollUp());
    scene.after(700, () => {
      ribbon.hide();
      scene.puff(0, 0, 20, 44);
      tweens.killTweensOf(balloon);
      // A dip, then away.
      tweens.add({ targets: balloon, y: HOVER_Y + 6, duration: 220 });
      tweens.add({
        targets: balloon,
        y: above,
        x: 40,
        delay: 220,
        duration: 1100,
        ease: "Cubic.in",
      });
    });
    scene.after(2100, () => trail.remove());
    scene.after(3000, () => scene.finish());
  });
}
