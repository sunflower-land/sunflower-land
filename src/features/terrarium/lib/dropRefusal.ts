import { MAX_DRAGONLING_TRAITS } from "features/game/types/dragonlingTraits";
import type { HatchedDragonling } from "features/game/types/dragonlings";
import { EGG_TIERS, type EggTier } from "features/game/types/expeditionItems";

/** What is being dragged in the Terrarium. */
export type Dragged =
  | { type: "egg"; tier: EggTier }
  | { type: "dragonling"; dragonling: HatchedDragonling };

export type DropRefusal = "self" | "fullTraits" | "higherTier";

/** Why `receiver` cannot take what is dragged onto it, or undefined if it can. */
export function getDropRefusal({
  dragged,
  receiver,
}: {
  dragged: Dragged;
  receiver: HatchedDragonling;
}): DropRefusal | undefined {
  if (dragged.type === "dragonling" && dragged.dragonling.id === receiver.id) {
    return "self";
  }
  if (receiver.traits.length >= MAX_DRAGONLING_TRAITS) return "fullTraits";
  if (
    dragged.type === "dragonling" &&
    EGG_TIERS.indexOf(dragged.dragonling.eggTier) >
      EGG_TIERS.indexOf(receiver.eggTier)
  ) {
    return "higherTier";
  }
  return undefined;
}
