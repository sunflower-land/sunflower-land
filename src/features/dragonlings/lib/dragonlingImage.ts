import crestBramble from "assets/dragonlings/crest_bramble.png";
import sailBramble from "assets/dragonlings/sail_bramble.png";
import spineBramble from "assets/dragonlings/spine_bramble.png";
import fangBramble from "assets/dragonlings/fang_bramble.png";
import crouchMoss from "assets/dragonlings/crouch_moss.png";
import crouchTide from "assets/dragonlings/crouch_tide.png";
import crouchFrost from "assets/dragonlings/crouch_frost.png";
import crouchEmber from "assets/dragonlings/crouch_ember.png";
import perchMoss from "assets/dragonlings/perch_moss.png";
import perchTide from "assets/dragonlings/perch_tide.png";
import perchFrost from "assets/dragonlings/perch_frost.png";
import perchEmber from "assets/dragonlings/perch_ember.png";
import standMoss from "assets/dragonlings/stand_moss.png";
import standTide from "assets/dragonlings/stand_tide.png";
import standFrost from "assets/dragonlings/stand_frost.png";
import standEmber from "assets/dragonlings/stand_ember.png";
import standSpark from "assets/dragonlings/stand_spark.png";
import glideBramble from "assets/dragonlings/glide_bramble.png";
import glideStorm from "assets/dragonlings/glide_storm.png";
import glideEmber from "assets/dragonlings/glide_ember.png";
import unknownDragonling from "assets/dragonlings/unknown.png";
import type { DragonlingVisual } from "features/game/types/dragonlings";
import type { DRAGONLING_VISUALS } from "features/game/types/dragonlingVisuals";

/** Every Dragonling image is this size in art px, feet on the bottom row. */
export const DRAGONLING_IMAGE_SIZE = { width: 16, height: 11 };

type ImageKey<Visual> = Visual extends {
  sprite: infer Sprite extends string;
  colourway: infer Colourway extends string;
}
  ? `${Sprite}_${Colourway}`
  : never;

/** `sprite_colourway`, the same as the file name. */
export type DragonlingImageKey = ImageKey<(typeof DRAGONLING_VISUALS)[number]>;

/** One image per known pair: the type requires every pair and no others. */
export const DRAGONLING_IMAGES: Record<DragonlingImageKey, string> = {
  crest_bramble: crestBramble,
  sail_bramble: sailBramble,
  spine_bramble: spineBramble,
  fang_bramble: fangBramble,
  crouch_moss: crouchMoss,
  crouch_tide: crouchTide,
  crouch_frost: crouchFrost,
  crouch_ember: crouchEmber,
  perch_moss: perchMoss,
  perch_tide: perchTide,
  perch_frost: perchFrost,
  perch_ember: perchEmber,
  stand_moss: standMoss,
  stand_tide: standTide,
  stand_frost: standFrost,
  stand_ember: standEmber,
  stand_spark: standSpark,
  glide_bramble: glideBramble,
  glide_storm: glideStorm,
  glide_ember: glideEmber,
};

/**
 * Drawn for a sprite and colourway pair this client does not know. It is the
 * existing `SUNNYSIDE.icons.expression_confused` icon, unchanged, on the
 * Dragonling canvas, so every caller can size and place it like any other
 * Dragonling image.
 */
export const DRAGONLING_FALLBACK_IMAGE = unknownDragonling;

/**
 * The image URL for a Dragonling's look. Use it as an `<img>` src or load it
 * as a Phaser texture. An unknown pair gives the fallback image.
 */
export const getDragonlingImage = ({
  sprite,
  colourway,
}: DragonlingVisual): string => {
  const key = `${sprite}_${colourway}`;

  return Object.prototype.hasOwnProperty.call(DRAGONLING_IMAGES, key)
    ? DRAGONLING_IMAGES[key as DragonlingImageKey]
    : DRAGONLING_FALLBACK_IMAGE;
};
