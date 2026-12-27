import beeIcon from "assets/icons/bee.webp";
import coinsIcon from "assets/icons/coins.webp";
import locustIcon from "assets/icons/locust.webp";
import { ITEM_DETAILS } from "features/game/types/images";
import type { InventoryItemName } from "features/game/types/game";
import type { WeatherEventName } from "features/game/types/weather";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { INK } from "./bannerTheme";
import type { EventBannerScene } from "./EventBannerScene";
import { bakePixels, bakeSunburst } from "./pixelSprites";
import {
  WAVE_LENGTH,
  bakeBolt,
  bakeFrost,
  bakeFunnel,
  bakeMoon,
  bakeWave,
} from "./weatherSprites";

/**
 * What each weather does to the whole screen while its banner is up. A sky
 * builds itself at once and returns how to clear it away again, which must
 * take no longer than SKY_LEAVE_MS.
 */
type Sky = {
  art?: string[];
  play: (scene: EventBannerScene) => () => void;
};

export const SKY_LEAVE_MS = 1100;

const images = (names: InventoryItemName[]) =>
  names.map((name) => ITEM_DETAILS[name].image);

const CROPS = images([
  "Sunflower",
  "Carrot",
  "Pumpkin",
  "Corn",
  "Eggplant",
  "Cabbage",
  "Apple",
  "Orange",
  "Blueberry",
]);
const FISH = images([
  "Anchovy",
  "Clownfish",
  "Red Snapper",
  "Tuna",
  "Blue Marlin",
  "Angelfish",
]);

const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const between = (from: number, to: number) =>
  from + Math.random() * (to - from);

/** Call `then` every `ms` until the returned function is. */
function every(scene: EventBannerScene, ms: number, then: () => void) {
  const timer = scene.time.addEvent({ delay: ms, loop: true, callback: then });
  return () => timer.remove();
}

/** Darken or tint the world; returns how to lift it. */
function shade(scene: EventBannerScene, color: number, alpha: number) {
  const sheet = scene.backdrop(color);
  scene.tweens.add({ targets: sheet, alpha, duration: 500 });
  return {
    sheet,
    lift: () =>
      void scene.tweens.add({
        targets: sheet,
        alpha: 0,
        delay: 250,
        duration: 600,
      }),
  };
}

/** Drops falling on a slant, each ending in a splash where it lands. */
function rain(
  scene: EventBannerScene,
  { layer, width, height }: ReturnType<EventBannerScene["sky"]>,
  { drop, perBeat, slant }: { drop: string; perBeat: number; slant: number },
) {
  const splash = bakePixels(scene, "event-splash", ["w...w", ".b.b."]);
  return every(scene, 40, () => {
    for (let index = 0; index < perBeat; index++) {
      const x = between(0, width + slant);
      const ground = between(height * 0.15, height);
      const fall = scene.add.image(x, ground - height, drop);
      layer.add(fall);
      scene.tweens.add({
        targets: fall,
        x: x - slant,
        y: ground,
        duration: 420,
        onComplete: () => {
          fall.setTexture(splash);
          scene.tweens.add({
            targets: fall,
            alpha: 0,
            y: ground - 2,
            duration: 160,
            onComplete: () => fall.destroy(),
          });
        },
      });
    }
  });
}

/** Two swells running against each other, up to `level` of the screen. */
function sea(
  scene: EventBannerScene,
  { layer, width, height }: ReturnType<EventBannerScene["sky"]>,
  level: number,
) {
  const depth = Math.ceil(height * level) + 14;
  const swells = [
    { foam: "#8fd3ff", body: "#124e89", lift: 8, drift: -1, ms: 2600 },
    { foam: "#ffffff", body: "#0099db", lift: 0, drift: 1, ms: 1900 },
  ].map(({ foam, body, lift, drift, ms }) => {
    const key = bakeWave(scene, depth, { foam, body });
    const swell = scene.add.container(0, height + 4).setAlpha(0.75);
    for (let x = -WAVE_LENGTH; x < width + WAVE_LENGTH; x += WAVE_LENGTH) {
      swell.add(scene.add.image(x, 0, key).setOrigin(0, 0));
    }
    layer.add(swell);
    scene.tweens.add({
      targets: swell,
      x: { from: 0, to: WAVE_LENGTH * drift },
      duration: ms,
      repeat: -1,
    });
    scene.tweens.add({
      targets: swell,
      y: height - depth + 14 - lift,
      duration: 1300,
      ease: "Back.out",
    });
    return swell;
  });
  return () =>
    void scene.tweens.add({
      targets: swells,
      y: height + 10,
      duration: SKY_LEAVE_MS - 150,
      ease: "Cubic.in",
    });
}

/** Insects streaming across, each on its own wobble. */
function swarm(
  scene: EventBannerScene,
  { layer, width, height }: ReturnType<EventBannerScene["sky"]>,
  { art, ms, towards }: { art: string; ms: number; towards: 1 | -1 },
) {
  if (!scene.textures.exists(art)) return () => undefined;
  return every(scene, ms, () => {
    const from = towards > 0 ? -12 : width + 12;
    const y = between(height * 0.08, height * 0.85);
    const bug = scene.rimmed(art, from, y);
    layer.add(bug);
    // The insect art faces left, so mirror it when it flies right.
    if (towards > 0) bug.setFlipX(true);
    const duration = between(1500, 2400);
    scene.tweens.add({
      targets: bug,
      x: width - from,
      duration,
      onComplete: () => bug.destroy(),
    });
    scene.tweens.add({
      targets: bug,
      y: y + between(-16, 16),
      duration: between(220, 380),
      yoyo: true,
      repeat: -1,
      ease: "Sine.inOut",
    });
    // Wings.
    scene.tweens.add({
      targets: bug,
      scaleY: bug.scaleY * 0.8,
      duration: 60,
      yoyo: true,
      repeat: -1,
    });
  });
}

/** Things tumbling out of the sky that bounce once and are gone. */
function bounty(
  scene: EventBannerScene,
  { layer, width, height }: ReturnType<EventBannerScene["sky"]>,
  art: string[],
) {
  const loaded = art.filter((item) => scene.textures.exists(item));
  if (!loaded.length) return () => undefined;
  return every(scene, 95, () => {
    const x = between(6, width - 6);
    const ground = between(height * 0.55, height * 0.96);
    const item = scene.rimmed(pick(loaded), x, -16, 24);
    layer.add(item);
    const roll = between(-30, 30);
    scene.tweens.add({
      targets: item,
      y: ground,
      x: x + roll,
      angle: roll * 2,
      duration: between(850, 1150),
      ease: "Bounce.out",
      onComplete: () =>
        scene.tweens.add({
          targets: item,
          scale: 0,
          delay: 260,
          duration: 180,
          ease: "Back.in",
          onComplete: () => item.destroy(),
        }),
    });
  });
}

export const WEATHER_SKIES: Record<WeatherEventName, Sky> = {
  // The water comes up over the farm, then drains away.
  flood: {
    play: (scene) => sea(scene, scene.sky(), 0.42),
  },

  // Dark, with a downpour and two strikes of lightning.
  heavyRains: {
    play: (scene) => {
      const sky = scene.sky();
      const { sheet, lift } = shade(scene, INK, 0.5);
      const drop = bakePixels(scene, "event-drop", [
        "...w",
        "..bb",
        "..b.",
        ".bb.",
        ".b..",
        "b...",
      ]);
      const stop = rain(scene, sky, { drop, perBeat: 8, slant: 46 });
      [1500, 3700].forEach((at, index) =>
        scene.after(at, () => {
          const bolt = scene.add
            .image(
              sky.width * (index ? 0.82 : 0.16),
              0,
              bakeBolt(scene, index, Math.round(sky.height * 0.6)),
            )
            .setOrigin(0.5, 0);
          sky.layer.add(bolt);
          sheet.setAlpha(0.2);
          scene.shake(2);
          scene.tweens.add({
            targets: bolt,
            alpha: 0,
            delay: 130,
            duration: 220,
            onComplete: () => bolt.destroy(),
          });
          scene.tweens.add({ targets: sheet, alpha: 0.5, duration: 420 });
        }),
      );
      return () => {
        stop();
        lift();
      };
    },
  },

  // Sun and golden rain at once.
  sunshower: {
    play: (scene) => {
      const sky = scene.sky();
      const rays = scene.sunburst(
        bakeSunburst(scene, 150, "#fee761"),
        sky.width / 2,
        0,
        0.6,
        sky.layer,
      );
      rays.show();
      // A warm cast, so gold shows up on sand and grass alike.
      const { lift } = shade(scene, 0xbe4a2f, 0.28);
      const drop = bakePixels(scene, "event-gold-drop", [
        "..w",
        "..y",
        ".y.",
        ".o.",
        "o..",
      ]);
      const stop = rain(scene, sky, { drop, perBeat: 4, slant: 26 });
      return () => {
        stop();
        rays.hide();
        lift();
      };
    },
  },

  // The funnel crosses the farm, dragging the wind behind it.
  tornado: {
    play: (scene) => {
      const sky = scene.sky();
      const { lift } = shade(scene, INK, 0.35);
      const { width, height } = sky;
      const frames = bakeFunnel(scene);
      const funnel = scene.add
        .image(-50, height * 0.86, frames[0])
        .setOrigin(0.5, 1);
      sky.layer.add(funnel);
      let frame = 0;
      const stopTurning = every(scene, 55, () =>
        funnel.setTexture(frames[++frame % frames.length]),
      );
      // In, a wander about the middle, and out the far side.
      [
        { x: width * 0.56, at: 0, ms: 1500, ease: "Sine.out" },
        { x: width * 0.3, at: 1500, ms: 1500, ease: "Sine.inOut" },
        { x: width * 0.72, at: 3000, ms: 1700, ease: "Sine.inOut" },
      ].forEach(({ x, at, ms, ease }) =>
        scene.tweens.add({ targets: funnel, x, delay: at, duration: ms, ease }),
      );
      const stopWind = every(scene, 45, () => {
        const y = between(0, height);
        const mote = scene.add.image(-8, y, scene.moteKey());
        sky.layer.add(mote);
        scene.tweens.add({
          targets: mote,
          x: width + 10,
          y: y + between(-30, 30),
          angle: between(180, 720),
          duration: between(500, 1000),
          onComplete: () => mote.destroy(),
        });
      });
      return () => {
        scene.tweens.add({
          targets: funnel,
          x: width + 60,
          duration: SKY_LEAVE_MS - 200,
          ease: "Cubic.in",
          onComplete: stopTurning,
        });
        scene.after(400, stopWind);
        lift();
      };
    },
  },

  insectPlague: {
    art: [locustIcon],
    play: (scene) => {
      const { lift } = shade(scene, INK, 0.35);
      const stop = swarm(scene, scene.sky(), {
        art: locustIcon,
        ms: 45,
        towards: 1,
      });
      return () => {
        stop();
        lift();
      };
    },
  },

  // Frost closes in from the edges under falling snow.
  greatFreeze: {
    play: (scene) => {
      const sky = scene.sky();
      const { lift } = shade(scene, 0x124e89, 0.4);
      const stages = bakeFrost(scene, sky.width, sky.height);
      const frost = scene.add.image(0, 0, stages[0]).setOrigin(0, 0);
      frost.setAlpha(0.9);
      sky.layer.add(frost);
      stages.forEach((stage, index) =>
        scene.after(index * 190, () => frost.setTexture(stage)),
      );
      const stop = every(scene, 60, () => {
        const x = between(0, sky.width);
        const flake = scene.add.image(x, -4, scene.moteKey());
        sky.layer.add(flake);
        const duration = between(1600, 2600);
        scene.tweens.add({
          targets: flake,
          y: sky.height * between(0.5, 1),
          duration,
          onComplete: () => flake.destroy(),
        });
        scene.tweens.add({
          targets: flake,
          x: x + between(-18, 18),
          duration: duration / 2,
          yoyo: true,
          ease: "Sine.inOut",
        });
      });
      return () => {
        stop();
        lift();
        // It melts back the way it came.
        [...stages]
          .reverse()
          .forEach((stage, index) =>
            scene.after(index * 110, () => frost.setTexture(stage)),
          );
        scene.after(stages.length * 110, () => frost.setVisible(false));
      };
    },
  },

  beeMigration: {
    art: [beeIcon],
    play: (scene) =>
      swarm(scene, scene.sky(), { art: beeIcon, ms: 40, towards: 1 }),
  },

  bountifulHarvest: {
    art: CROPS,
    play: (scene) => bounty(scene, scene.sky(), CROPS),
  },

  // A choppy strip of sea, with fish leaping out of it.
  fishFrenzy: {
    art: FISH,
    play: (scene) => {
      const sky = scene.sky();
      const { layer, width, height } = sky;
      const fish = FISH.filter((item) => scene.textures.exists(item));
      const shoal = scene.add.container(0, 0);
      layer.add(shoal);
      const drain = sea(scene, sky, 0.13);
      const surface = height * 0.89;
      const stop = every(scene, 150, () => {
        if (!fish.length) return;
        const x = between(width * 0.04, width * 0.96);
        const leap = scene.rimmed(pick(fish), x, surface + 16, 26);
        shoal.add(leap);
        const side = Math.random() < 0.5 ? -1 : 1;
        const duration = between(420, 560);
        leap.setAngle(side * -50);
        scene.tweens.add({
          targets: leap,
          y: surface - height * between(0.22, 0.5),
          duration,
          yoyo: true,
          ease: "Quad.out",
        });
        scene.tweens.add({
          targets: leap,
          x: x + side * between(16, 44),
          angle: side * 50,
          duration: duration * 2,
          onComplete: () => leap.destroy(),
        });
      });
      return () => {
        stop();
        drain();
      };
    },
  },

  doubleDelivery: {
    art: [coinsIcon],
    play: (scene) => bounty(scene, scene.sky(), [coinsIcon]),
  },

  // Night falls, the stars come out and the moon comes up behind the ribbon.
  fullMoon: {
    play: (scene) => {
      const sky = scene.sky();
      const { lift } = shade(scene, INK, 0.65);
      const { layer, width, height } = sky;
      const x = width / 2;
      // Clear of the ribbon, dipping just behind its top edge.
      const risen = scene.root.y / PIXEL_SCALE - 36;
      const rays = scene.sunburst(
        bakeSunburst(scene, 96, "#8b9bb4"),
        x,
        risen,
        0.45,
        layer,
      );
      scene.after(700, rays.show);
      const moon = scene.add.image(x, height + 30, bakeMoon(scene));
      layer.add(moon);
      const tweenMoon = (y: number, duration: number, ease: string) =>
        scene.tweens.add({ targets: moon, y, duration, ease });
      tweenMoon(risen, 1200, "Cubic.out");
      const stop = every(scene, 70, () => {
        const star = scene.add
          .image(between(0, width), between(0, height * 0.75), scene.moteKey())
          .setAlpha(0);
        layer.addAt(star, 0);
        scene.tweens.add({
          targets: star,
          alpha: 1,
          duration: 500,
          yoyo: true,
          hold: 300,
          onComplete: () => star.destroy(),
        });
      });
      return () => {
        stop();
        rays.hide();
        tweenMoon(-40, SKY_LEAVE_MS - 200, "Cubic.in");
        lift();
      };
    },
  },
};
