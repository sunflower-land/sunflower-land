import type { EggTier } from "features/game/types/expeditionItems";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";

/** The tier on its own, where the Egg's full name is too long. */
export const EGG_TIER_LABELS = {
  "Common Dragon Egg": "terrarium.tier.common",
  "Rare Dragon Egg": "terrarium.tier.rare",
  "Legendary Dragon Egg": "terrarium.tier.legendary",
} satisfies Record<EggTier, TranslationKeys>;
