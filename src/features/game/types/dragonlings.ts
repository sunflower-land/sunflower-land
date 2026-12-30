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

export type DragonlingVisual = { sprite: string; colourway: string };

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
