/**
 * Placeholder names until the final set is agreed. Eggs are listed commonest
 * first. None of these can be traded or withdrawn.
 */
export const DRAGON_EGGS = [
  "Common Dragon Egg",
  "Rare Dragon Egg",
  "Legendary Dragon Egg",
] as const;

export type DragonEggName = (typeof DRAGON_EGGS)[number];

export const EXPEDITION_RESOURCES = ["Expedition Relic"] as const;

export type ExpeditionResourceName = (typeof EXPEDITION_RESOURCES)[number];

export const EXPEDITION_ITEMS = [
  ...DRAGON_EGGS,
  ...EXPEDITION_RESOURCES,
] as const;

export type ExpeditionItemName = (typeof EXPEDITION_ITEMS)[number];
