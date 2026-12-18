import { SEASON_DETAILS } from "features/game/types/calendar";
import type { TemperateSeasonName } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { translate } from "lib/i18n/translate";
import type { BannerStyle } from "./bannerStyles";
import type { EventBannerScene } from "./EventBannerScene";
import { makeRibbon, RIBBON_ART } from "./ribbon";
import { getSeasonArrivals } from "./seasonArrivals";

/**
 * The season's emblem drops in, a wooden ribbon unrolls from behind it, the
 * title pops up along it and the new crops and fish hang underneath. Then it
 * all tucks back behind the ribbon and rolls away.
 */

const UNROLL_AT = 420;
const LETTERS_AT = 560;
const ITEMS_AT = 1150;
const LEAVE_AT = 4700;
const ITEMS_Y = 25;

export function seasonStyle(season: TemperateSeasonName): BannerStyle {
  const arrivals = getSeasonArrivals(season);
  const items = [
    ...arrivals.crops.slice(0, 3),
    ...arrivals.fish.slice(0, 2),
  ].map((name) => ITEM_DETAILS[name].image);
  const title = translate("season.hasStarted", {
    season: translate(`season.${season}`),
  });
  const caption = translate("season.newCrops");
  // The season's leaf, sun, maple leaf or snowflake.
  const emblem = SEASON_DETAILS[season].icon;

  return {
    theme: season,
    title,
    captions: [caption],
    emblem,
    art: [RIBBON_ART, ...items],
    reach: { above: 28, below: 50 },
    play: (scene) => playSeason(scene, { title, caption, emblem, items }),
  };
}

function playSeason(
  scene: EventBannerScene,
  art: { title: string; caption: string; emblem: string; items: string[] },
) {
  const { tweens } = scene;

  // Behind the ribbon: the items, so they drop out from under it. Art that
  // failed to load is left out, not drawn as a missing texture.
  const loaded = art.items.filter((item) => scene.textures.exists(item));
  const items = loaded.map((item, index) =>
    scene
      .rimmed(item, (index - (loaded.length - 1) / 2) * 23, 0)
      .setVisible(false),
  );

  const ribbon = makeRibbon(scene, art.title);

  const icon = scene.rimmed(art.emblem, 0, -70).setAlpha(0);
  tweens.add({ targets: icon, alpha: 1, duration: 120 });
  tweens.add({ targets: icon, y: 0, duration: 400, ease: "Quad.in" });

  scene.after(UNROLL_AT, () => {
    ribbon.unroll();
    scene.puff(0, 0, 16, 34);
    // The emblem hops up to sit on the plank's top edge.
    tweens.add({ targets: icon, y: -16, duration: 380, ease: "Back.out" });
    tweens.add({
      targets: icon,
      scaleX: -icon.scaleX,
      duration: 130,
      yoyo: true,
      ease: "Sine.inOut",
    });
  });

  ribbon.popTitle(LETTERS_AT);

  items.forEach((item, index) =>
    scene.after(ITEMS_AT + index * 100, () => {
      item.setVisible(true);
      tweens.add({
        targets: item,
        y: ITEMS_Y,
        duration: 380,
        ease: "Back.out",
        onComplete: () => scene.bob(item, ITEMS_Y - 2),
      });
    }),
  );
  const caption = scene.caption(art.caption, ITEMS_Y + 17).setAlpha(0);
  scene.fit(Math.max(ribbon.width, caption.width));
  tweens.add({
    targets: caption,
    alpha: 1,
    delay: ITEMS_AT + items.length * 100 + 150,
    duration: 220,
  });

  scene.after(LEAVE_AT, () => {
    tweens.add({ targets: caption, alpha: 0, duration: 160 });
    items.forEach((item, index) => {
      tweens.killTweensOf(item);
      tweens.add({
        targets: item,
        y: 0,
        delay: index * 45,
        duration: 220,
        ease: "Back.in",
        onComplete: () => item.setVisible(false),
      });
    });
    ribbon.dropTitle(260);
    scene.after(480, () => ribbon.rollUp());
    tweens.add({
      targets: icon,
      y: 0,
      delay: 560,
      duration: 220,
      ease: "Cubic.in",
    });
    scene.after(790, () => {
      ribbon.hide();
      icon.setVisible(false);
      scene.puff(0, 0, 18, 40);
    });
    scene.after(1900, () => scene.finish());
  });
}
