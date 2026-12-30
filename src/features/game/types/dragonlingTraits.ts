// Both repos keep this file byte-identical.

/** A Dragonling holds at most one trait in each place. */
export const DRAGONLING_TRAIT_PLACES = [
  "scaleColour",
  "mouth",
  "wings",
  "horns",
  "tail",
  "mark",
] as const;

export type DragonlingTraitPlace = (typeof DRAGONLING_TRAIT_PLACES)[number];

export const MAX_DRAGONLING_TRAITS = DRAGONLING_TRAIT_PLACES.length;

/** From most common to rarest. Not the same thing as an Egg's tier. */
export const DRAGONLING_TRAIT_RARITIES = [
  "Common",
  "Rare",
  "Legendary",
] as const;

export type DragonlingTraitRarity = (typeof DRAGONLING_TRAIT_RARITIES)[number];

/** Shown as I to IV. */
export const DRAGONLING_TRAIT_RANKS = [1, 2, 3, 4] as const;

export type DragonlingTraitRank = (typeof DRAGONLING_TRAIT_RANKS)[number];

export type DragonlingTraitEffect = {
  /** What it changes. Becomes a list of names once a trait has an effect. */
  calculation: string;
  operation: "multiply" | "add";
  values: Record<DragonlingTraitRank, number>;
};

export type DragonlingTraitDefinition = {
  /** The trait's part of a Dragonling's name. */
  name: string;
  place: DragonlingTraitPlace;
  rarity: DragonlingTraitRarity;
  /** Left out when the trait does nothing. */
  effect?: DragonlingTraitEffect;
};

// Stand-ins until the final list: names, places and rarities can all change.
const TRAITS = {
  sandscale: { name: "Sandscale", place: "scaleColour", rarity: "Common" },
  frostscale: { name: "Frostscale", place: "scaleColour", rarity: "Common" },
  mossscale: { name: "Mossscale", place: "scaleColour", rarity: "Common" },
  goldscale: { name: "Goldscale", place: "scaleColour", rarity: "Rare" },
  silverscale: { name: "Silverscale", place: "scaleColour", rarity: "Rare" },
  nightscale: { name: "Nightscale", place: "scaleColour", rarity: "Legendary" },

  fanged: { name: "Fanged", place: "mouth", rarity: "Common" },
  curious: { name: "Curious", place: "mouth", rarity: "Common" },
  vociferous: { name: "Vociferous", place: "mouth", rarity: "Rare" },
  wise: { name: "Wise", place: "mouth", rarity: "Rare" },

  leafy: { name: "Leafy", place: "wings", rarity: "Common" },
  clumsy: { name: "Clumsy", place: "wings", rarity: "Common" },
  feathered: { name: "Feathered", place: "wings", rarity: "Rare" },
  imperial: { name: "Imperial", place: "wings", rarity: "Legendary" },

  horned: { name: "Horned", place: "horns", rarity: "Common" },
  proud: { name: "Proud", place: "horns", rarity: "Common" },
  stubborn: { name: "Stubborn", place: "horns", rarity: "Rare" },
  mystic: { name: "Mystic", place: "horns", rarity: "Rare" },
  crowned: { name: "Crowned", place: "horns", rarity: "Legendary" },

  spiny: { name: "Spiny", place: "tail", rarity: "Common" },
  curly: { name: "Curly", place: "tail", rarity: "Common" },
  verdant: { name: "Verdant", place: "tail", rarity: "Common" },
  sturdy: { name: "Sturdy", place: "tail", rarity: "Rare" },
  cometborn: { name: "Cometborn", place: "tail", rarity: "Legendary" },

  speckled: { name: "Speckled", place: "mark", rarity: "Common" },
  striped: { name: "Striped", place: "mark", rarity: "Common" },
  starlit: { name: "Starlit", place: "mark", rarity: "Rare" },
  smoldering: { name: "Smoldering", place: "mark", rarity: "Legendary" },
} satisfies Record<string, DragonlingTraitDefinition>;

/** Saved on a Dragonling, so an id in use must never be renamed or removed. */
export type DragonlingTraitId = keyof typeof TRAITS;

export const DRAGONLING_TRAITS: Record<
  DragonlingTraitId,
  DragonlingTraitDefinition
> = TRAITS;
