import type Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import chapterNewsIcon from "assets/icons/chapter_icon_2.webp";
import coinsIcon from "assets/icons/coins.webp";
import fastForwardIcon from "assets/icons/fast_forward.png";
import flipIcon from "assets/icons/flip.webp";
import flippedIcon from "assets/icons/flipped.webp";
import fullMoonIcon from "assets/icons/full_moon.png";
import greatFreezeIcon from "assets/icons/great-freeze.webp";
import helpIcon from "assets/icons/help.webp";
import levelUpIcon from "assets/icons/level_up.png";
import lightningIcon from "assets/icons/lightning.png";
import locustIcon from "assets/icons/locust.webp";
import mapIcon from "assets/icons/map.webp";
import pixelPerfectIcon from "assets/icons/pixel_perfect.webp";
import plusIcon from "assets/icons/plus.png";
import shopIcon from "assets/icons/shop.png";
import shopDiscIcon from "assets/icons/shop_disc.png";
import sunshowerIcon from "assets/icons/sunshower.webp";
import tornadoIcon from "assets/icons/tornado.webp";
import tsunamiIcon from "assets/icons/tsunami.webp";

/**
 * In-world UI that photos leave out: progress bars, timers, labels, speech
 * and request bubbles, tap hints, name tags. The world's own art stays.
 *
 * Widgets mark their root object; anything drawn with a UI icon or UI frame
 * texture, and all text, counts as UI too, so one-off prompts (the expansion
 * hammer, padlocks, the tutorial pointer) need no mark of their own.
 */
const marked = new WeakSet<Phaser.GameObjects.GameObject>();

/** Leave this object (and everything inside it) out of photos. */
export function markPhotoUi<T extends Phaser.GameObjects.GameObject>(
  object: T,
): T {
  marked.add(object);
  return object;
}

/**
 * Status icons the farm draws from `assets/icons`. Listed one by one: that
 * folder also holds farm art (pet eggs, the hive's bee), and a build changes
 * the file paths, so neither the folder nor the path says what is UI.
 */
const STATUS_ICONS = [
  chapterNewsIcon,
  coinsIcon,
  fastForwardIcon,
  flipIcon,
  flippedIcon,
  fullMoonIcon,
  greatFreezeIcon,
  helpIcon,
  levelUpIcon,
  lightningIcon,
  locustIcon,
  mapIcon,
  pixelPerfectIcon,
  plusIcon,
  shopIcon,
  shopDiscIcon,
  sunshowerIcon,
  tornadoIcon,
  tsunamiIcon,
];

const UI_TEXTURES = new Set(
  [
    ...Object.values(SUNNYSIDE.icons),
    ...Object.values(SUNNYSIDE.ui),
    ...STATUS_ICONS,
  ].filter((value): value is string => typeof value === "string"),
);

const TEXT_TYPES = new Set(["Text", "BitmapText", "DynamicBitmapText"]);

type Node = Phaser.GameObjects.GameObject & {
  visible?: boolean;
  setVisible?: (visible: boolean) => unknown;
  texture?: { key: string };
  list?: Node[];
};

const isUi = (object: Node) =>
  marked.has(object) ||
  TEXT_TYPES.has(object.type) ||
  (!!object.texture && UI_TEXTURES.has(object.texture.key));

export const isPhotoUi = (object: Phaser.GameObjects.GameObject) =>
  isUi(object as Node);

/** Hide the scene's in-world UI; returns a function that shows it again. */
export function hidePhotoUi(scene: Phaser.Scene): () => void {
  const hidden: Node[] = [];
  const visit = (objects: Node[]) =>
    objects.forEach((object) => {
      if (!object.visible || !object.setVisible) return;
      if (isUi(object)) {
        object.setVisible(false);
        hidden.push(object);
      } else if (object.list) {
        visit(object.list);
      }
    });
  visit(scene.children.list as Node[]);
  return () => hidden.forEach((object) => object.setVisible?.(true));
}
