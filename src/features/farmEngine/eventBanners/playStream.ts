import promoteIcon from "assets/icons/promote.webp";
import { translate } from "lib/i18n/translate";
import type { BannerStyle } from "./bannerStyles";
import type { EventBannerScene } from "./EventBannerScene";
import { bakeCanvas } from "./pixelSprites";

/**
 * An old television drops in, flickers on through static, and shows the
 * title with a blinking live light. It switches off to a dot and hops away.
 */

const SCREEN_HEIGHT = 30;
/** The casing around the glass. */
const CASING = 4;
/** Room for the megaphone and the live light either side of the title. */
const SIDE = 22;
const STATIC_FRAMES = 4;
/** A size up from the farm's art, so it isn't missed. */
const MAX_SCALE = 3.4;

const ON_AT = 620;
const PICTURE_AT = 1250;
const LEAVE_AT = 5800;

export function streamStyle(): BannerStyle {
  const title = translate("stream.isLive");

  return {
    theme: "stream",
    title,
    captions: [],
    emblem: promoteIcon,
    art: [],
    maxScale: MAX_SCALE,
    reach: { above: 32, below: 24 },
    play: (scene) => playStream(scene, title),
  };
}

function bakeSet(scene: EventBannerScene, glass: number): string {
  const width = glass + CASING * 2;
  const height = SCREEN_HEIGHT + CASING * 2;
  const feet = 3;
  const aerial = 11;
  return bakeCanvas(
    scene,
    `event-tv|${glass}`,
    width,
    height + aerial + feet,
    (context) => {
      const fill = (
        color: string,
        x: number,
        y: number,
        w: number,
        h: number,
      ) => {
        context.fillStyle = color;
        context.fillRect(x, y, w, h);
      };
      const middle = Math.floor(width / 2);
      // Rabbit ears.
      for (let step = 0; step < aerial - 1; step++) {
        [-1, 1].forEach((side) => {
          const x = middle + side * (step + 2);
          const y = aerial - 1 - step;
          fill("#181425", x - 1, y - 1, 3, 3);
        });
      }
      for (let step = 0; step < aerial - 1; step++) {
        [-1, 1].forEach((side) =>
          fill(
            step === aerial - 2 ? "#e43b44" : "#8b9bb4",
            middle + side * (step + 2),
            aerial - 1 - step,
            1,
            1,
          ),
        );
      }
      // Feet, then the casing with its corners knocked off.
      [10, width - 18].forEach((x) =>
        fill("#181425", x, aerial + height - 1, 8, feet + 1),
      );
      fill("#181425", 1, aerial, width - 2, height);
      fill("#181425", 0, aerial + 1, width, height - 2);
      fill("#5a6988", 1, aerial + 1, width - 2, height - 2);
      fill("#8b9bb4", 1, aerial + 1, width - 2, 1);
      fill("#3a4466", 1, aerial + height - 2, width - 2, 1);
      // The glass, with scanlines.
      const x = CASING;
      const y = aerial + CASING;
      fill("#181425", x - 1, y - 1, glass + 2, SCREEN_HEIGHT + 2);
      for (let line = 1; line < SCREEN_HEIGHT; line += 2) {
        fill("#262b44", x, y + line, glass, 1);
      }
    },
  );
}

const bakeStatic = (scene: EventBannerScene, glass: number): string[] =>
  Array.from({ length: STATIC_FRAMES }, (_, frame) =>
    bakeCanvas(
      scene,
      `event-static|${glass}|${frame}`,
      glass,
      SCREEN_HEIGHT,
      (context) => {
        const tones = ["#ffffff", "#8b9bb4", "#5a6988", "#262b44", "#181425"];
        for (let y = 0; y < SCREEN_HEIGHT; y++) {
          // Snow comes in short dashes, as on a real set.
          for (let x = 0; x < glass; x += 2) {
            context.fillStyle = tones[Math.floor(Math.random() * tones.length)];
            context.fillRect(x, y, 2, 1);
          }
        }
      },
    ),
  );

function playStream(scene: EventBannerScene, title: string) {
  const { tweens, root } = scene;

  const set = scene.add.container(0, -260);
  root.add(set);

  const { letters, width: titleWidth } = scene.letters(title, 0);
  const glass = Math.ceil(titleWidth / 2) * 2 + SIDE * 2;
  scene.fit(glass + CASING * 2 + 4);

  const casing = scene.add.image(0, 0, bakeSet(scene, glass));
  // The glass, not the whole set with its aerial, is centred on the title.
  casing.setOrigin(0.5, (11 + CASING + SCREEN_HEIGHT / 2) / casing.height);
  const snow = bakeStatic(scene, glass);
  const picture = scene.add.image(0, 0, snow[0]).setVisible(false);
  const beam = scene.add
    .rectangle(0, 0, glass, 2, 0xffffff)
    .setScale(0, 1)
    .setVisible(false);
  const light = scene.add
    .rectangle(glass / 2 - 10, 0, 6, 6, 0xe43b44)
    .setVisible(false);
  const megaphone = scene
    .rimmed(promoteIcon, -glass / 2 + 12, 0)
    .setVisible(false);
  letters.forEach((letter) => letter.setVisible(false));
  // All on the set, so they move with it.
  set.add([casing, picture, ...letters, megaphone, light, beam]);

  let frame = 0;
  const flicker = scene.time.addEvent({
    delay: 55,
    loop: true,
    callback: () => picture.setTexture(snow[++frame % snow.length]),
  });
  const blink = scene.time.addEvent({
    delay: 480,
    loop: true,
    paused: true,
    callback: () => light.setAlpha(light.alpha === 1 ? 0.25 : 1),
  });

  const showProgramme = (shown: boolean) => {
    [...letters, megaphone, light].forEach((part) => part.setVisible(shown));
    blink.paused = !shown;
  };
  /** Static for a moment, with the programme under it. */
  const interfere = (ms: number) => {
    picture.setVisible(true);
    scene.after(ms, () => picture.setVisible(false));
  };

  tweens.add({ targets: set, y: 0, duration: 560, ease: "Bounce.out" });
  scene.after(210, () => scene.puff(0, 22, 10, 40));

  scene.after(ON_AT, () => {
    // A line shoots across the glass, then opens to fill it.
    beam.setVisible(true);
    tweens.add({ targets: beam, scaleX: 1, duration: 130, ease: "Cubic.out" });
    tweens.add({
      targets: beam,
      scaleY: SCREEN_HEIGHT / 2,
      delay: 130,
      duration: 130,
      ease: "Cubic.in",
      onComplete: () => {
        beam.setVisible(false);
        picture.setVisible(true);
      },
    });
  });

  scene.after(PICTURE_AT, () => {
    picture.setVisible(false);
    showProgramme(true);
    scene.shake(1);
    scene.puff(0, 0, 18, glass / 2);
    letters.forEach((letter) =>
      tweens.add({
        targets: letter,
        y: { from: -4, to: 0 },
        delay: Math.abs(letter.homeX) * 3,
        duration: 260,
        ease: "Back.out",
      }),
    );
    // The megaphone shouts, and the title jumps along with it.
    tweens.add({
      targets: megaphone,
      angle: { from: -12, to: 10 },
      duration: 110,
      yoyo: true,
      repeat: 2,
      repeatDelay: 60,
      loop: 2,
      loopDelay: 700,
      ease: "Sine.inOut",
    });
  });
  scene.after(PICTURE_AT + 260, () => interfere(70));
  [1700, 3000].forEach((later) => {
    scene.after(PICTURE_AT + later, () => {
      scene.puff(-glass / 2, -8, 6, 26);
      scene.puff(glass / 2, -8, 6, 26);
      letters.forEach((letter) =>
        tweens.add({
          targets: letter,
          y: -3,
          delay: (letter.homeX + titleWidth / 2) * 3,
          duration: 110,
          yoyo: true,
          ease: "Sine.out",
        }),
      );
    });
  });

  scene.after(LEAVE_AT, () => {
    interfere(240);
    scene.after(230, () => {
      showProgramme(false);
      picture.setVisible(false);
      beam.setVisible(true).setScale(1, SCREEN_HEIGHT / 2);
      tweens.add({ targets: beam, scaleY: 1, duration: 120 });
      tweens.add({
        targets: beam,
        scaleX: 2 / glass,
        delay: 120,
        duration: 170,
        ease: "Cubic.in",
      });
      tweens.add({
        targets: beam,
        alpha: 0,
        delay: 380,
        duration: 80,
      });
    });
    tweens.add({
      targets: set,
      y: -260,
      delay: 800,
      duration: 420,
      ease: "Back.in",
    });
    scene.after(1400, () => {
      flicker.remove();
      blink.remove();
      scene.finish();
    });
  });
}
