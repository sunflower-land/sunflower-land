import { getWearableImage } from "features/game/lib/getWearableImage";
import { translate } from "lib/i18n/translate";
import type { BannerStyle } from "./bannerStyles";
import { INK } from "./bannerTheme";
import type { EventBannerScene } from "./EventBannerScene";
import { bakeCanvas, bakePixels } from "./pixelSprites";
import { makeRibbon, RIBBON_ART } from "./ribbon";

/**
 * Night falls over the game and rockets climb from the bottom of the screen,
 * bursting into sparks. The title unrolls on its ribbon under the first of
 * them, and a last volley sees it off.
 */

const UNROLL_AT = 1500;
const FINALE_AT = 5600;
const LEAVE_AT = 6900;
const ROCKET_EVERY = 330;
const RISE_MS = 760;
/** The tiara alone, off the bust its art is shown on. */
const TIARA_CROP = { x: 11, y: 0, width: 74, height: 25 };
/** Worn by the ribbon: it sits on the plank's top edge. */
const TIARA_Y = -22;
const CAPTION_Y = 25;

/** Narrower than this many art px (a phone), the shells are smaller. */
const NARROW_SKY = 220;

const between = (from: number, to: number) =>
  from + Math.random() * (to - from);

export function newYearStyle(): BannerStyle {
  const title = translate("newYear.banner.title");
  const caption = translate("newYear.banner.caption");
  const tiara = getWearableImage("2027 Tiara");

  return {
    theme: "newYear",
    title,
    captions: [caption],
    emblem: tiara,
    emblemSize: 44,
    art: [RIBBON_ART],
    maxScale: 3.4,
    reach: { above: 50, below: CAPTION_Y + 20 },
    anchorY: (height) => Math.min(Math.max(height * 0.42, 230), 400),
    play: (scene) => playNewYear(scene, { title, caption, tiara }),
  };
}

function playNewYear(
  scene: EventBannerScene,
  art: { title: string; caption: string; tiara: string },
) {
  const { tweens } = scene;

  const night = scene.backdrop(INK);
  tweens.add({ targets: night, alpha: 0.65, duration: 600 });

  const tiara = scene.textures.exists(art.tiara)
    ? scene.rimmed(cropTiara(scene, art.tiara), 0, 0).setVisible(false)
    : undefined;
  const ribbon = makeRibbon(scene, art.title);
  const caption = scene.caption(art.caption, CAPTION_Y).setAlpha(0);
  scene.fit(Math.max(ribbon.width, caption.width));

  const launch = makeFireworks(scene);
  launch(0.22);
  scene.after(260, () => launch(0.78));
  scene.after(560, () => launch(0.5));
  let shot = 0;
  let rockets: Phaser.Time.TimerEvent | undefined;
  scene.after(900, () => {
    rockets = scene.time.addEvent({
      delay: ROCKET_EVERY,
      loop: true,
      // From either side in turn, so the title keeps its own patch of sky.
      callback: () =>
        launch(++shot % 2 ? between(0.06, 0.4) : between(0.6, 0.94)),
    });
  });

  scene.after(UNROLL_AT, () => {
    ribbon.unroll();
    scene.puff(0, 0, 20, 50);
    if (!tiara) return;
    tiara.setVisible(true);
    tweens.add({
      targets: tiara,
      y: TIARA_Y,
      delay: 120,
      duration: 400,
      ease: "Back.out",
      onComplete: () => scene.bob(tiara, TIARA_Y - 2),
    });
  });
  ribbon.popTitle(UNROLL_AT + 140);
  tweens.add({
    targets: caption,
    alpha: 1,
    delay: UNROLL_AT + 640,
    duration: 220,
  });

  scene.after(FINALE_AT, () => {
    rockets?.remove();
    [0.12, 0.88, 0.3, 0.7, 0.5].forEach((across, index) =>
      scene.after(index * 70, () => launch(across)),
    );
  });

  scene.after(LEAVE_AT, () => {
    tweens.add({ targets: caption, alpha: 0, duration: 160 });
    if (tiara) {
      tweens.killTweensOf(tiara);
      tweens.add({
        targets: tiara,
        y: 0,
        duration: 220,
        ease: "Back.in",
        onComplete: () => tiara.setVisible(false),
      });
    }
    ribbon.dropTitle(160);
    scene.after(420, () => ribbon.rollUp());
    scene.after(730, () => {
      ribbon.hide();
      scene.puff(0, 0, 20, 46);
    });
    tweens.add({ targets: night, alpha: 0, delay: 600, duration: 700 });
    scene.after(1700, () => scene.finish());
  });
}

function cropTiara(scene: EventBannerScene, art: string) {
  const { x, y, width, height } = TIARA_CROP;
  const source = scene.textures.getFrame(art).source.image as CanvasImageSource;
  return bakeCanvas(
    scene,
    "event-new-year-tiara",
    width,
    height,
    (context) =>
      context.drawImage(source, x, y, width, height, 0, 0, width, height),
    [source],
  );
}

/** One kind of burst: its colours from the core out, and how it falls. */
type Shell = { colors: [string, string, string]; droop: number };

const SHELLS: Shell[] = [
  { colors: ["#ffffff", "#fee761", "#f77622"], droop: 0.1 },
  { colors: ["#ffffff", "#f6757a", "#e43b44"], droop: 0.12 },
  { colors: ["#ffffff", "#2ce8f5", "#0099db"], droop: 0.1 },
  { colors: ["#fee761", "#63c74d", "#3e8948"], droop: 0.12 },
  { colors: ["#ffffff", "#f6757a", "#b55088"], droop: 0.1 },
  // A willow: gold that hangs and weeps.
  { colors: ["#ffffff", "#feae34", "#be4a2f"], droop: 0.42 },
];

const BURST_FRAMES = 22;
const BURST_FRAME_MS = 62;
/** Rays in each ring, and how far out it reaches. */
const RINGS = [
  { rays: 22, reach: 0.96 },
  { rays: 16, reach: 0.64 },
  { rays: 9, reach: 0.32 },
];
/** Sparks along each ray's tail, and how far back in time each one lags. */
const TAIL = 7;
const TAIL_LAG = 0.045;

/**
 * A shell going off, baked frame by frame: every ray draws its own tail, then
 * the sparks fall and wink out. Returns the frames' keys.
 */
function bakeBurst(
  scene: EventBannerScene,
  radius: number,
  index: number,
): string[] {
  const { colors, droop } = SHELLS[index];
  const size = radius * 2;
  return Array.from({ length: BURST_FRAMES }, (_, frame) =>
    bakeCanvas(
      scene,
      `event-firework|${radius}|${index}|${frame}`,
      size,
      Math.ceil(size * (1 + droop / 2)),
      (context) => {
        const now = (frame + 1) / BURST_FRAMES;
        RINGS.forEach(({ rays, reach }, ring) => {
          for (let ray = 0; ray < rays; ray++) {
            const angle = ((ray + ring / 2) / rays) * Math.PI * 2;
            // No two rays fly quite as far, the same way each time.
            const throwOf = reach * (0.88 + ((ray * 7 + ring * 3) % 5) * 0.03);
            // From the tail's end to its head, so the head is on top.
            for (let lag = TAIL - 1; lag >= 0; lag--) {
              const at = now - lag * TAIL_LAG;
              if (at <= 0) continue;
              // Winking out, the tail's end first.
              const fade = (now - 0.5) * 2 + (lag / TAIL) * 0.45;
              if (((ray * 5 + lag * 3 + frame * 7) % 11) / 11 < fade) continue;
              const flown = (1 - (1 - at) ** 3) * throwOf;
              const x = Math.round(radius + Math.cos(angle) * flown * radius);
              const y = Math.round(
                radius +
                  Math.sin(angle) * flown * radius +
                  droop * at * at * radius,
              );
              const heat = lag + (now > 0.45 ? 2 : 0);
              context.fillStyle = colors[heat < 1 ? 0 : heat < 4 ? 1 : 2];
              const pixel = lag === 0 && now < 0.7 ? 2 : 1;
              context.fillRect(x, y, pixel, pixel);
            }
          }
        });
      },
    ),
  );
}

/** Returns how to send a rocket up `across` (0 to 1) the screen. */
function makeFireworks(scene: EventBannerScene) {
  const { tweens } = scene;
  const { layer, width, height } = scene.sky();
  const isNarrow = width < NARROW_SKY;

  const head = bakePixels(scene, "event-rocket", ["ww", "yy"]);
  const ember = bakePixels(scene, "event-ember", ["o"]);
  const flash = bakePixels(scene, "event-flash", FLASH);

  const burst = (x: number, y: number, radius: number, shell: number) => {
    const frames = bakeBurst(scene, radius, shell);
    const sparks = scene.add
      .image(x - radius, y - radius, frames[0])
      .setOrigin(0, 0);
    const glare = scene.add.image(x, y, flash);
    layer.add([sparks, glare]);
    scene.after(90, () => glare.destroy());
    tweens.addCounter({
      from: 0,
      to: BURST_FRAMES,
      duration: BURST_FRAMES * BURST_FRAME_MS,
      onUpdate: (tween) => {
        const frame = Math.floor(tween.getValue() ?? 0);
        sparks.setTexture(frames[Math.min(frame, BURST_FRAMES - 1)]);
      },
      onComplete: () => sparks.destroy(),
    });
  };

  let fired = 0;
  return (across: number) => {
    const shell = fired++ % SHELLS.length;
    const x = Math.round(width * across);
    const burstY = Math.round(height * between(0.12, isNarrow ? 0.62 : 0.5));
    const sizes = isNarrow ? [26, 34] : [40, 54];
    const radius = sizes[fired % 2];

    const rocket = scene.add.image(x, height + 4, head);
    layer.add(rocket);
    let trailAt = height;
    tweens.add({
      targets: rocket,
      y: burstY,
      duration: RISE_MS,
      ease: "Quad.out",
      onUpdate: () => {
        if (trailAt - rocket.y < 4) return;
        trailAt = rocket.y;
        const trail = scene.add.image(x, Math.round(rocket.y) + 3, ember);
        layer.add(trail);
        tweens.add({
          targets: trail,
          y: trail.y + 6,
          alpha: 0,
          duration: 360,
          onComplete: () => trail.destroy(),
        });
      },
      onComplete: () => {
        rocket.destroy();
        burst(x, burstY, radius, shell);
      },
    });
  };
}

const FLASH = [
  "....w....",
  "....w....",
  "..w.w.w..",
  "...www...",
  "wwwwwwwww",
  "...www...",
  "..w.w.w..",
  "....w....",
  "....w....",
];
