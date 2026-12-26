import { SUNNYSIDE } from "assets/sunnyside";
import { translate } from "lib/i18n/translate";
import type { DragonEggName, EggTier } from "./expeditionItems";
import { getTranslatedItemName, ITEM_DETAILS } from "./images";

type EggTierDetails = {
  image: string;
  translatedName: string;
  description: string;
};

const itemDetails = (name: DragonEggName): EggTierDetails => ({
  image: ITEM_DETAILS[name].image,
  translatedName: getTranslatedItemName(name),
  description: ITEM_DETAILS[name].description,
});

/** Use this instead of `ITEM_DETAILS`, which has only the Eggs that are items. */
export const EGG_TIER_DETAILS: Record<EggTier, EggTierDetails> = {
  "Common Dragon Egg": itemDetails("Common Dragon Egg"),
  "Rare Dragon Egg": itemDetails("Rare Dragon Egg"),
  "Legendary Dragon Egg": {
    image: SUNNYSIDE.icons.expression_confused, // TODO: final art
    translatedName: translate("resource.legendaryDragonEgg"),
    description: translate("description.legendaryDragonEgg"),
  },
};
