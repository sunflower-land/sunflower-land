import { translate } from "lib/i18n/translate";
import type { SeasonBannerScene } from "./SeasonBannerScene";

/**
 * The season's emblem drops in, a wooden ribbon unrolls from behind it, the
 * title pops up along it and the new crops and fish hang underneath. Then it
 * all tucks back behind the ribbon and rolls away.
 */

/** [ui/banner.png] the tails with each end of the plank, and one middle px. */
const RIBBON = { width: 116, height: 25, cap: 24 };
/** The plank is centred higher than the art: the tails hang below it. */
const PLANK_CENTRE = 10;

const UNROLL_AT = 420;
const LETTERS_AT = 560;
const ITEMS_AT = 1150;
const LEAVE_AT = 4700;
const ITEMS_Y = 25;

export function playRibbon(scene: SeasonBannerScene) {
  const { tweens, root } = scene;

  // Behind the ribbon: the items, so they drop out from under it.
  const names = [
    ...scene.arrivals.crops.slice(0, 3),
    ...scene.arrivals.fish.slice(0, 2),
  ];
  const items = names.map((name, index) =>
    scene
      .item(name, (index - (names.length - 1) / 2) * 23, 0)
      .setVisible(false),
  );

  const frame = scene.textures.getFrame(scene.ribbonArt);
  const slice = (key: string, x: number, width: number) => {
    if (!scene.textures.exists(key) && frame) {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = RIBBON.height;
      canvas
        .getContext("2d")
        ?.drawImage(
          frame.source.image as CanvasImageSource,
          frame.cutX + x,
          frame.cutY,
          width,
          RIBBON.height,
          0,
          0,
          width,
          RIBBON.height,
        );
      scene.textures.addCanvas(key, canvas)?.setFilter(1 /* NEAREST */);
    }
    const image = scene.add
      .image(0, 0, key)
      .setOrigin(0.5, PLANK_CENTRE / RIBBON.height)
      .setVisible(false);
    root.add(image);
    return image;
  };
  const middle = slice("season-ribbon|middle", RIBBON.width / 2, 1);
  const left = slice("season-ribbon|left", 0, RIBBON.cap);
  const right = slice(
    "season-ribbon|right",
    RIBBON.width - RIBBON.cap,
    RIBBON.cap,
  );

  const { letters, width: titleWidth } = scene.letters(scene.title, 0);
  const open = Math.max(44, Math.round(titleWidth / 2) * 2 - 12);
  scene.fit(open + RIBBON.cap * 2);

  const roll = (width: number) => {
    const half = Math.round(width / 2);
    middle.setDisplaySize(Math.max(1, half * 2), RIBBON.height);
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

  const icon = scene.emblem(0, -70).setAlpha(0);
  tweens.add({ targets: icon, alpha: 1, duration: 120 });
  tweens.add({ targets: icon, y: 0, duration: 400, ease: "Quad.in" });

  scene.after(UNROLL_AT, () => {
    [middle, left, right].forEach((part) => part.setVisible(true));
    roll(0);
    rollTo(0, open, 460, "Back.out");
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

  letters.forEach((letter) => {
    letter.setScale(0);
    tweens.add({
      targets: letter,
      scale: 1,
      y: { from: 5, to: 0 },
      delay: LETTERS_AT + Math.abs(letter.homeX) * 5,
      duration: 300,
      ease: "Back.out",
    });
  });

  items.forEach((item, index) => {
    const delay = ITEMS_AT + index * 100;
    tweens.add({
      targets: item,
      y: ITEMS_Y,
      delay,
      duration: 380,
      ease: "Back.out",
      onStart: () => item.setVisible(true),
      onComplete: () =>
        tweens.add({
          targets: item,
          y: ITEMS_Y - 2,
          duration: 700,
          yoyo: true,
          repeat: 2,
          ease: "Sine.inOut",
        }),
    });
  });
  const caption = scene
    .caption(translate("season.newCrops"), ITEMS_Y + 17)
    .setAlpha(0);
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
    letters.forEach((letter) =>
      tweens.add({
        targets: letter,
        scale: 0,
        delay: 260 + (titleWidth / 2 - Math.abs(letter.homeX)) * 2,
        duration: 160,
        ease: "Back.in",
      }),
    );
    scene.after(480, () => rollTo(open, 0, 300, "Cubic.in"));
    tweens.add({
      targets: icon,
      y: 0,
      delay: 560,
      duration: 220,
      ease: "Cubic.in",
    });
    scene.after(790, () => {
      [middle, left, right, icon].forEach((part) => part.setVisible(false));
      scene.puff(0, 0, 18, 40);
    });
    scene.after(1900, () => scene.finish());
  });
}
