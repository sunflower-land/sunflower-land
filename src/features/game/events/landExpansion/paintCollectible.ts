import Decimal from "decimal.js-light";
import { produce } from "immer";
import type { CollectibleName } from "features/game/types/craftables";
import type { GameState } from "features/game/types/game";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { isPaint, PAINTS, type PaintName } from "features/game/types/paint";
import { hasFeatureAccess } from "lib/flags";
import { isPetCollectible } from "./placeCollectible";

export interface PaintCollectibleAction {
  type: "collectible.painted";
  name: CollectibleName;
  id: string;
  location: PlaceableLocation;
  paint: PaintName;
}

type Options = {
  state: Readonly<GameState>;
  action: PaintCollectibleAction;
};

export function paintCollectible({ state, action }: Options): GameState {
  return produce(state, (game) => {
    const { name, id, location, paint } = action;

    if (!hasFeatureAccess(game, "PAINT")) {
      throw new Error("Painting is not available");
    }

    if (!isPaint(paint)) {
      throw new Error("Not paint");
    }

    if (isPetCollectible(name)) {
      throw new Error("Pets can't be painted");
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

    const colour = PAINTS[paint];
    if (collectible.paint === colour) {
      throw new Error("Already painted this colour");
    }

    const amount = game.inventory[paint] ?? new Decimal(0);
    if (amount.lt(1)) {
      throw new Error("Missing paint");
    }

    game.inventory[paint] = amount.minus(1);

    // Painting over a colour gives that paint back.
    if (collectible.paint) {
      const previous: PaintName = `${collectible.paint} Paint`;
      game.inventory[previous] = (
        game.inventory[previous] ?? new Decimal(0)
      ).add(1);
    }

    collectible.paint = colour;
  });
}
