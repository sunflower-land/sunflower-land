/**
 * The looks a Dragonling can have. Its `visual` holds one sprite id and one
 * colourway id, and only the pairs in DRAGONLING_VISUALS exist.
 *
 * Working ids for placeholder art: they are stored on Dragonlings, so renaming
 * one later means updating the stored rows too.
 *
 * No imports, so this file can be copied unchanged to the API.
 */

export const DRAGONLING_SPRITES = [
  "crest",
  "sail",
  "spine",
  "fang",
  "crouch",
  "perch",
  "stand",
  "glide",
] as const;

export type DragonlingSprite = (typeof DRAGONLING_SPRITES)[number];

export const DRAGONLING_COLOURWAYS = [
  "moss",
  "tide",
  "frost",
  "ember",
  "bramble",
  "spark",
  "storm",
] as const;

export type DragonlingColourway = (typeof DRAGONLING_COLOURWAYS)[number];

export type KnownDragonlingVisual = {
  sprite: DragonlingSprite;
  colourway: DragonlingColourway;
};

export const DRAGONLING_VISUALS = [
  { sprite: "crest", colourway: "bramble" },
  { sprite: "sail", colourway: "bramble" },
  { sprite: "spine", colourway: "bramble" },
  { sprite: "fang", colourway: "bramble" },
  { sprite: "crouch", colourway: "moss" },
  { sprite: "crouch", colourway: "tide" },
  { sprite: "crouch", colourway: "frost" },
  { sprite: "crouch", colourway: "ember" },
  { sprite: "perch", colourway: "moss" },
  { sprite: "perch", colourway: "tide" },
  { sprite: "perch", colourway: "frost" },
  { sprite: "perch", colourway: "ember" },
  { sprite: "stand", colourway: "moss" },
  { sprite: "stand", colourway: "tide" },
  { sprite: "stand", colourway: "frost" },
  { sprite: "stand", colourway: "ember" },
  { sprite: "stand", colourway: "spark" },
  { sprite: "glide", colourway: "bramble" },
  { sprite: "glide", colourway: "storm" },
  { sprite: "glide", colourway: "ember" },
] as const satisfies readonly KnownDragonlingVisual[];
