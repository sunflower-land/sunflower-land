import type { PlaceableLocation } from "features/game/types/collectibles";
import type { GameState } from "features/game/types/game";
import type { PetShrineName } from "features/game/types/pets";
import {
  getCollectibleExpiry,
  getCollectiblesAcrossLocations,
  isTemporaryCollectible,
} from "features/game/lib/collectibleBuilt";
import { isShrine } from "features/game/lib/collectibleExtension";
import { extendCollectible } from "./extendCollectible";
import { renewPetShrine } from "./renewPetShrine";

export type BulkRenewShrinesAction = {
  type: "shrines.bulkRenewed";
  shrines: {
    name: PetShrineName | "Obsidian Shrine";
    id: string;
    location: PlaceableLocation;
  }[];
};

type Options = {
  state: Readonly<GameState>;
  action: BulkRenewShrinesAction;
  createdAt?: number;
};

/**
 * Tops up several shrines in one action: an expired shrine is renewed and one
 * that is still active is extended, exactly as doing them one by one would.
 * Which of the two applies is decided here, not by the client, so a shrine that
 * runs out while the player is choosing still goes through (both cost the same).
 *
 * All or nothing: if any shrine is rejected, none of them change.
 */
export function bulkRenewShrines({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  const { shrines } = action;

  if (shrines.length === 0) {
    throw new Error("No shrines selected");
  }

  // The second copy would extend the shrine the first one just renewed.
  if (
    new Set(shrines.map(({ name, id }) => `${name}#${id}`)).size !==
    shrines.length
  ) {
    throw new Error("Duplicate shrine");
  }

  return shrines.reduce<GameState>((game, { name, id, location }) => {
    if (!isTemporaryCollectible(name) || !isShrine(name)) {
      throw new Error("Not a shrine");
    }

    const collectible = getCollectiblesAcrossLocations(game, name).find(
      (placed) => placed.id === id,
    );

    if (!collectible) {
      throw new Error("Collectible does not exist");
    }

    if (getCollectibleExpiry({ name, collectible }) <= createdAt) {
      return renewPetShrine({
        state: game,
        action: { type: "petShrine.renewed", name, id, location },
        createdAt,
      });
    }

    return extendCollectible({
      state: game,
      action: { type: "collectible.extended", name, id, location },
      createdAt,
    });
  }, state);
}
