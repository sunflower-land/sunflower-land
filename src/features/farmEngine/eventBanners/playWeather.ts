import { WEATHER_EVENT_ICONS } from "features/game/expansion/components/temperateSeason/WeatherForecast";
import type { WeatherEventName } from "features/game/types/weather";
import { translate } from "lib/i18n/translate";
import type { BannerStyle } from "./bannerStyles";
import type { EventBannerScene } from "./EventBannerScene";
import { makeRibbon, RIBBON_ART } from "./ribbon";
import { SKY_LEAVE_MS, WEATHER_SKIES } from "./weatherSkies";

/**
 * The weather arrives over the whole screen [weatherSkies.ts], then its name
 * unrolls on a ribbon with what it does to this farm underneath.
 */

/** The weather has the screen to itself first. */
const UNROLL_AT = 950;
const LEAVE_AT = 5200;
/** A size up from the farm's art, so it stands out from the weather. */
const MAX_SCALE = 3.4;
/** Its icon, sat on the plank's top edge. */
const ICON_Y = -17;

export function weatherStyle(
  weather: WeatherEventName,
  effect: string | undefined,
): BannerStyle {
  const title = translate(`weather.events.${weather}`);
  const emblem = WEATHER_EVENT_ICONS[weather];

  return {
    theme: weather,
    title,
    captions: effect ? [effect] : [],
    emblem,
    art: [RIBBON_ART, ...(WEATHER_SKIES[weather].art ?? [])],
    maxScale: MAX_SCALE,
    // The moon stands much taller than an icon.
    reach: { above: weather === "fullMoon" ? 64 : 30, below: effect ? 48 : 18 },
    anchorY: (height) => Math.min(Math.max(height * 0.36, 230), 340),
    play: (scene) => playWeather(scene, { weather, title, effect, emblem }),
  };
}

function playWeather(
  scene: EventBannerScene,
  {
    weather,
    title,
    effect,
    emblem,
  }: {
    weather: WeatherEventName;
    title: string;
    effect?: string;
    emblem: string;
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
  scene.fit(Math.max(ribbon.width, caption?.width ?? 0));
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

  scene.after(LEAVE_AT, () => {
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
