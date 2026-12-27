import { WEATHER_EVENT_ICONS } from "features/game/expansion/components/temperateSeason/WeatherForecast";
import { SUNNYSIDE } from "assets/sunnyside";
import { ITEM_DETAILS } from "features/game/types/images";
import type { WeatherEventName } from "features/game/types/weather";
import type { WeatherImpact } from "./announcements";
import { translate } from "lib/i18n/translate";
import type { BannerStyle } from "./bannerStyles";
import type { EventBannerScene } from "./EventBannerScene";
import { makeRibbon, RIBBON_ART } from "./ribbon";
import { SKY_LEAVE_MS, WEATHER_SKIES } from "./weatherSkies";

/**
 * The weather arrives over the whole screen [weatherSkies.ts], then its name
 * unrolls on a ribbon with what it does to this farm underneath. Weather that
 * does harm also says whether the farm was protected: the item, ticked or
 * crossed out.
 */

/** The weather has the screen to itself first. */
const UNROLL_AT = 950;
const LEAVE_AT = 5200;
/** There is more to read when it says whether the farm was protected. */
const LEAVE_PROTECTION_AT = 7400;
const PROTECTION_AT = 1900;
/** Shown at twice its size, as the point of the whole banner. Guardians are
 * that big already. */
const SMALL_ITEM = 26;
/** A size up from the farm's art, so it stands out from the weather. */
const MAX_SCALE = 3.4;
/** Its icon, sat on the plank's top edge. */
const ICON_Y = -17;

export function weatherStyle(
  weather: WeatherEventName,
  { effect, protection }: WeatherImpact,
): BannerStyle {
  const title = translate(`weather.events.${weather}`);
  const emblem = WEATHER_EVENT_ICONS[weather];
  const verdict = protection && {
    item: ITEM_DETAILS[protection.name].image,
    mark: protection.isProtected
      ? SUNNYSIDE.icons.confirm
      : SUNNYSIDE.icons.cancel,
    isProtected: protection.isProtected,
    text: translate(
      protection.isProtected
        ? "weather.banner.protected"
        : "weather.banner.unprotected",
      { item: protection.name },
    ),
  };

  return {
    theme: weather,
    title,
    captions: [effect, verdict?.text].filter((text) => text !== undefined),
    emblem,
    art: [
      RIBBON_ART,
      ...(WEATHER_SKIES[weather].art ?? []),
      ...(verdict ? [verdict.item, verdict.mark] : []),
    ],
    maxScale: MAX_SCALE,
    // The moon stands much taller than an icon.
    reach: {
      above: weather === "fullMoon" ? 64 : 30,
      below: 18 + (effect ? 30 : 0) + (verdict ? 84 : 0),
    },
    anchorY: (height) => Math.min(Math.max(height * 0.36, 230), 340),
    // Over in 70% of the time.
    speed: 1 / 0.7,
    play: (scene) =>
      playWeather(scene, { weather, title, effect, emblem, verdict }),
  };
}

type Verdict = {
  item: string;
  mark: string;
  isProtected: boolean;
  text: string;
};

/**
 * The item that protects the farm, then a tick or a cross stamped on it.
 * `y` is where the next line of text would go.
 */
function makeVerdict(scene: EventBannerScene, verdict: Verdict, y: number) {
  const { tweens } = scene;
  const { item: itemArt, mark: markArt, isProtected, text } = verdict;
  const itemY = y + 20;
  const draw = (art: string, x: number, at: number) => {
    if (!scene.textures.exists(art)) return undefined;
    const image = scene.rimmed(art, x, at).setVisible(false);
    if (image.displayHeight <= SMALL_ITEM) image.setScale(image.scale * 2);
    return image;
  };
  const item = draw(itemArt, 0, itemY);
  // On its corner, so the item can still be made out.
  const mark = draw(markArt, 20, itemY + 12);
  const caption = scene.caption(text, itemY + 36).setAlpha(0);

  const pop = (image: Phaser.GameObjects.Image, from: number, ms: number) => {
    const { scale } = image;
    image.setVisible(true).setScale(scale * from);
    tweens.add({ targets: image, scale, duration: ms, ease: "Back.out" });
  };
  scene.after(PROTECTION_AT, () => item && pop(item, 0, 300));
  scene.after(PROTECTION_AT + 420, () => {
    // The cross comes down hard.
    if (mark) pop(mark, isProtected ? 0 : 2.5, isProtected ? 300 : 160);
    if (isProtected) scene.puff(0, itemY, 16, 44);
    else scene.after(120, () => scene.shake(2.5));
  });
  tweens.add({
    targets: caption,
    alpha: 1,
    delay: PROTECTION_AT + 560,
    duration: 220,
  });

  return {
    width: caption.width,
    leave: () =>
      void tweens.add({
        targets: [item, mark, caption].filter((part) => !!part),
        alpha: 0,
        duration: 160,
      }),
  };
}

function playWeather(
  scene: EventBannerScene,
  {
    weather,
    title,
    effect,
    emblem,
    verdict,
  }: {
    weather: WeatherEventName;
    title: string;
    effect?: string;
    emblem: string;
    verdict?: Verdict;
  },
) {
  const { tweens } = scene;

  // The full moon itself rises where its icon would sit.
  const icon =
    weather !== "fullMoon" && scene.textures.exists(emblem)
      ? scene.rimmed(emblem, 0, 0).setVisible(false)
      : undefined;
  const ribbon = makeRibbon(scene, title);
  const caption = effect ? scene.caption(effect, 25).setAlpha(0) : undefined;
  const protection =
    verdict && makeVerdict(scene, verdict, 25 + (caption?.height ?? 0));
  scene.fit(
    Math.max(ribbon.width, caption?.width ?? 0, protection?.width ?? 0),
  );
  // Once the banner has its place: the moon rises to just above it.
  const clearSky = WEATHER_SKIES[weather].play(scene);

  scene.after(UNROLL_AT, () => {
    ribbon.unroll();
    scene.puff(0, 0, 18, 46);
    if (!icon) return;
    icon.setVisible(true);
    tweens.add({
      targets: icon,
      y: ICON_Y,
      delay: 120,
      duration: 380,
      ease: "Back.out",
      onComplete: () => scene.bob(icon, ICON_Y - 2),
    });
  });
  ribbon.popTitle(UNROLL_AT + 140);
  if (caption) {
    tweens.add({
      targets: caption,
      alpha: 1,
      delay: UNROLL_AT + 600,
      duration: 220,
    });
  }

  scene.after(verdict ? LEAVE_PROTECTION_AT : LEAVE_AT, () => {
    protection?.leave();
    if (caption) tweens.add({ targets: caption, alpha: 0, duration: 160 });
    if (icon) {
      tweens.killTweensOf(icon);
      tweens.add({
        targets: icon,
        y: 0,
        duration: 220,
        ease: "Back.in",
        onComplete: () => icon.setVisible(false),
      });
    }
    ribbon.dropTitle(120);
    scene.after(380, () => ribbon.rollUp());
    scene.after(690, () => {
      ribbon.hide();
      scene.puff(0, 0, 18, 46);
      clearSky();
    });
    scene.after(690 + SKY_LEAVE_MS + 300, () => scene.finish());
  });
}
