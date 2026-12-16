import {
  CHAPTER_ARTEFACT_NAME,
  CHAPTER_BANNER_IMAGES,
  CHAPTER_LOGOS,
  CHAPTER_MARVEL_FISH,
  CHAPTER_TICKET_NAME,
  type ChapterName,
} from "features/game/types/chapters";
import { ITEM_DETAILS } from "features/game/types/images";
import { translate } from "lib/i18n/translate";
import { INK } from "./bannerTheme";
import type { BannerStyle } from "./bannerStyles";
import type { EventBannerScene } from "./EventBannerScene";
import { bakeSunburst } from "./pixelSprites";
import { makeRibbon, RIBBON_ART } from "./ribbon";

/**
 * The biggest one: the whole world dims, the chapter's sign slams down in
 * front of a sunburst, its collectables leap out from behind it and
 * fireworks go off around the screen. It stays until the player taps.
 */

/** [assets/brand] the signs are exported at twice their pixel size. */
const LOGO_SCALE = 0.5;
/** Larger than the farm's art: this one is meant to fill the screen. */
const MAX_SCALE = 4;

const SLAM_AT = 780;
const TITLE_AT = 1050;
const ITEMS_AT = 1650;
const FIREWORKS = { from: 2200, every: 420 };
const WAVE_EVERY = 3400;
/** Everything has landed: from here a tap sends it off. */
const TAP_AT = 2900;

const TITLE_Y = -40;
const ITEMS_Y = 43;
const PROMPT_Y = 75;
/** Framed fish are several times the size of a ticket. */
const ITEM_SIZE = 30;

export function chapterStyle(chapter: ChapterName): BannerStyle {
  const title = translate("chapter.hasBegun");
  const logo = CHAPTER_LOGOS[chapter];
  const flag = CHAPTER_BANNER_IMAGES[`${chapter} Banner`];
  const items = [
    ITEM_DETAILS[CHAPTER_ARTEFACT_NAME[chapter]].image,
    ITEM_DETAILS[CHAPTER_TICKET_NAME[chapter]].image,
    flag,
    ITEM_DETAILS[CHAPTER_MARVEL_FISH[chapter]].image,
  ];

  return {
    theme: "chapter",
    title,
    captions: [chapter],
    emblem: flag,
    art: [RIBBON_ART, ...(logo ? [logo] : []), ...items],
    maxScale: MAX_SCALE,
    reach: { above: 52, below: PROMPT_Y + 10 },
    waitsForTap: true,
    anchorY: (height) => Math.round(height * 0.44),
    play: (scene) => playChapter(scene, { title, chapter, logo, items }),
  };
}

/** The chapter's sign, or its name on a ribbon until it has one. */
function makeSign(scene: EventBannerScene, name: string, logo?: string) {
  if (logo && scene.textures.exists(logo)) {
    const sign = scene.add.image(0, 0, logo).setScale(LOGO_SCALE);
    scene.root.add(sign);
    return { sign, width: sign.displayWidth, leave: undefined };
  }
  const ribbon = makeRibbon(scene, name);
  scene.after(SLAM_AT, () => ribbon.unroll());
  ribbon.popTitle(SLAM_AT + 100);
  const leave = () => {
    ribbon.dropTitle(300);
    scene.after(600, () => ribbon.rollUp());
    scene.after(900, () => ribbon.hide());
  };
  return { sign: undefined, width: ribbon.width, leave };
}

function playChapter(
  scene: EventBannerScene,
  art: { title: string; chapter: string; logo?: string; items: string[] },
) {
  const { tweens, root } = scene;

  const dusk = scene.backdrop(INK);
  tweens.add({ targets: dusk, alpha: 0.6, duration: 450 });

  const wide = scene.sunburst(bakeSunburst(scene, 150, "#f77622"), 0, 0, 0.55);
  const bright = scene.sunburst(bakeSunburst(scene, 96, "#fee761"), 0, 0, 0.6);

  const loaded = art.items.filter((item) => scene.textures.exists(item));
  const items = loaded.map((item) =>
    scene.rimmed(item, 0, 0, ITEM_SIZE).setVisible(false),
  );

  const {
    sign,
    width,
    leave: rollUpName,
  } = makeSign(scene, art.chapter, art.logo);
  const { letters, width: titleWidth } = scene.letters(art.title, TITLE_Y);
  letters.forEach((letter) => letter.setScale(0));
  scene.fit(Math.max(width, titleWidth) + 4);

  // In art px, how far up is off the screen.
  const above = -root.y / root.scaleY - 50;

  if (sign) {
    sign.setY(above);
    tweens.add({
      targets: sign,
      y: 0,
      delay: SLAM_AT - 300,
      duration: 300,
      ease: "Quad.in",
    });
  }
  scene.after(SLAM_AT, () => {
    scene.shake(4, 300);
    wide.show();
    bright.show();
    // It lands hard: dust along its whole bottom edge.
    [-0.4, -0.2, 0, 0.2, 0.4].forEach((along) =>
      scene.puff(width * along, 16, 9, 46),
    );
    if (!sign) return;
    tweens.add({
      targets: sign,
      scaleY: LOGO_SCALE * 0.82,
      scaleX: LOGO_SCALE * 1.05,
      duration: 70,
      yoyo: true,
      ease: "Quad.out",
    });
  });

  letters.forEach((letter) =>
    tweens.add({
      targets: letter,
      scale: 1,
      y: { from: TITLE_Y + 14, to: TITLE_Y },
      delay: TITLE_AT + (letter.homeX + titleWidth / 2) * 4,
      duration: 340,
      ease: "Back.out",
    }),
  );
  // Now and then the title waves.
  const waves = scene.time.addEvent({
    delay: WAVE_EVERY,
    loop: true,
    callback: () =>
      letters.forEach((letter) =>
        tweens.add({
          targets: letter,
          y: TITLE_Y - 4,
          delay: (letter.homeX + titleWidth / 2) * 4,
          duration: 130,
          yoyo: true,
          ease: "Sine.out",
        }),
      ),
  });

  // The collectables leap out from behind the sign and land in a row.
  items.forEach((item, index) => {
    const x = (index - (items.length - 1) / 2) * 38;
    scene.after(ITEMS_AT + index * 130, () => {
      item.setVisible(true);
      tweens.add({ targets: item, x, duration: 460, ease: "Sine.out" });
      tweens.add({
        targets: item,
        y: ITEMS_Y,
        duration: 460,
        ease: "Back.out",
        onComplete: () => {
          scene.puff(x, ITEMS_Y, 7, 16);
          scene.bob(item, ITEMS_Y - 3);
        },
      });
    });
  });

  let shot = 0;
  const fireworks = scene.time.addEvent({
    delay: FIREWORKS.every,
    startAt: FIREWORKS.every - FIREWORKS.from,
    loop: true,
    callback: () => {
      // Either side in turn, over or under the sign.
      const side = ++shot % 2 ? 1 : -1;
      const { width: across, height: down } = scene.screen;
      const reachX = across / 2 / root.scaleX;
      const reachY = down / 2 / root.scaleY;
      const x = side * reachX * (0.3 + Math.random() * 0.55);
      const y = (shot % 3 ? -1 : 1) * Math.min(reachY * 0.75, 90);
      scene.puff(x, y * (0.7 + Math.random() * 0.3), 18, 40);
    },
  });

  const leave = () => {
    waves.remove();
    fireworks.remove();
    rollUpName?.();
    items.forEach((item, index) => {
      tweens.killTweensOf(item);
      tweens.add({
        targets: item,
        x: 0,
        y: 0,
        delay: index * 50,
        duration: 260,
        ease: "Back.in",
        onComplete: () => item.setVisible(false),
      });
    });
    letters.forEach((letter) =>
      tweens.add({
        targets: letter,
        scale: 0,
        delay: 160 + (titleWidth / 2 - Math.abs(letter.homeX)) * 2,
        duration: 180,
        ease: "Back.in",
      }),
    );
    scene.after(450, () => {
      wide.hide();
      bright.hide();
    });
    if (sign) {
      tweens.add({
        targets: sign,
        y: above,
        delay: 620,
        duration: 520,
        ease: "Back.in",
      });
    }
    tweens.add({ targets: dusk, alpha: 0, delay: 800, duration: 600 });
    scene.after(1900, () => scene.finish());
  };
  scene.after(TAP_AT, () => scene.waitForTap(PROMPT_Y, leave));
}
