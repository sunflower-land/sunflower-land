/**
 * The Eggs held as inventory items. Placeholder names until the final set is
 * agreed. None of these can be traded or withdrawn.
 */
export const DRAGON_EGGS = ["Common Dragon Egg", "Rare Dragon Egg"] as const;

export type DragonEggName = (typeof DRAGON_EGGS)[number];

/** Every Egg tier, commonest first. A Legendary Egg is not an item. */
export const EGG_TIERS = [...DRAGON_EGGS, "Legendary Dragon Egg"] as const;

export type EggTier = (typeof EGG_TIERS)[number];

export const EXPEDITION_RESOURCES = ["Expedition Relic"] as const;

export type ExpeditionResourceName = (typeof EXPEDITION_RESOURCES)[number];

export const EXPEDITION_ITEMS = [
  ...DRAGON_EGGS,
  ...EXPEDITION_RESOURCES,
] as const;

export type ExpeditionItemName = (typeof EXPEDITION_ITEMS)[number];
