import type { DragonEggName } from "./expeditionItems";

type DragonlingBase = {
  /** A UUID. Never shown to the player. */
  id: string;
  /** The owner. */
  farmId: number;
  eggTier: DragonEggName;
  startedAt: number;
  readyAt: number;
};

export type DragonlingTrait = { id: string; rank: number };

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

export type Dragonling = IncubatingDragonling | HatchedDragonling;

export type DragonlingStatus = Dragonling["status"];
