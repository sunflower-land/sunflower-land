import type {
  DragonlingTraitId,
  DragonlingTraitRank,
} from "./dragonlingTraits";
import type { EggTier } from "./expeditionItems";

type DragonlingOwner = {
  /** A UUID. Never shown to the player. */
  id: string;
  /** The owner. */
  farmId: number;
};

/** The other tiers are inventory items until they incubate. */
export type LegendaryEgg = DragonlingOwner & {
  status: "egg";
  eggTier: Extract<EggTier, "Legendary Dragon Egg">;
  awardedAt: number;
};

type DragonlingBase = DragonlingOwner & {
  eggTier: EggTier;
  startedAt: number;
  readyAt: number;
};

export type DragonlingTrait = {
  id: DragonlingTraitId;
  rank: DragonlingTraitRank;
};

/** Each is coloured as one. Claws go with the spikes, in a darker shade. */
export const DRAGONLING_COLOUR_GROUPS = [
  /** With the paws, tail and snout. */
  "body",
  "head",
  "wings",
  "horns",
  /** The tail spikes and the claws. */
  "spikes",
] as const;

export type DragonlingColourGroup = (typeof DRAGONLING_COLOUR_GROUPS)[number];

/**
 * The part of a Dragonling's look that its traits do not give. Each colour is
 * six lowercase hex digits, with no "#". A scale colour trait colours the
 * body and a mark trait the spikes: that colour shows in place of the one
 * here, which is left out when the Dragonling hatched with the trait. Shapes
 * are not saved, as each follows the trait in its place.
 */
export type DragonlingVisual = {
  colours: Record<Exclude<DragonlingColourGroup, "body" | "spikes">, string> &
    Partial<Record<DragonlingColourGroup, string>>;
};

export type IncubatingDragonling = DragonlingBase & { status: "incubating" };

export type HatchedDragonling = DragonlingBase & {
  status: "hatched";
  hatchedAt: number;
  name: string;
  traits: DragonlingTrait[];
  visual: DragonlingVisual;
  experience: number;
  level: number;
};

export type Dragonling =
  | LegendaryEgg
  | IncubatingDragonling
  | HatchedDragonling;

export type DragonlingStatus = Dragonling["status"];
