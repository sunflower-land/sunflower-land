import Decimal from "decimal.js-light";
import { produce } from "immer";
import type { CollectibleName } from "features/game/types/craftables";
import type { GameState } from "features/game/types/game";
import type { PlaceableLocation } from "features/game/types/collectibles";
import type { PaintName } from "features/game/types/paint";
import { hasFeatureAccess } from "lib/flags";

export interface RemoveCollectiblePaintAction {
  type: "collectible.paintRemoved";
  name: CollectibleName;
  id: string;
  location: PlaceableLocation;
}

type Options = {
  state: Readonly<GameState>;
  action: RemoveCollectiblePaintAction;
};

/** Returns a painted collectible to its original art. The paint goes back to the inventory. */
export function removeCollectiblePaint({ state, action }: Options): GameState {
  return produce(state, (game) => {
    const { name, id, location } = action;

    if (!hasFeatureAccess(game, "PAINT")) {
      throw new Error("Painting is not available");
    }

    const placed =
      location === "home"
        ? game.home.collectibles[name]
        : location === "interior"
          ? game.interior.ground.collectibles[name]
          : location === "level_one"
            ? game.interior.level_one?.collectibles[name]
            : location === "farm"
              ? game.collectibles[name]
              : undefined;

    const collectible = placed?.find((item) => item.id === id);
    if (!collectible?.coordinates) {
      throw new Error("Collectible not found");
    }

    if (!collectible.paint) {
      throw new Error("Collectible is not painted");
    }

    const paint: PaintName = `${collectible.paint} Paint`;
    game.inventory[paint] = (game.inventory[paint] ?? new Decimal(0)).add(1);

    delete collectible.paint;
  });
}
