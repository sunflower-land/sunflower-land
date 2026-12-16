import Decimal from "decimal.js-light";
import { produce } from "immer";
import { getObjectEntries } from "lib/object";
import type { GameState, InventoryItemName } from "features/game/types/game";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import { trackFarmActivity } from "features/game/types/farmActivity";
import { getChestItemCount } from "features/island/hud/components/inventory/utils/inventory";
import {
  getWeatherItemIngredients,
  isWeatherItemName,
  setLureFlower,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import type { FlowerName } from "features/game/types/flowers";

export type CraftWeatherItemAction = {
  type: "weatherItem.crafted";
  item: WeatherItemName;
  /** The player's pick for a recipe with a choice (a beetle, a flower). */
  ingredient?: InventoryItemName;
};

type Options = {
  state: Readonly<GameState>;
  action: CraftWeatherItemAction;
  createdAt?: number;
};

export function craftWeatherItem({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    if (
      !hasTimeBasedFeatureAccess({
        featureName: "WEATHER",
        game,
        now: createdAt,
      })
    ) {
      throw new Error("Weather items are not available");
    }

    if (!hasRequiredIslandExpansion(game.island.type, "desert")) {
      throw new Error("Weather items unlock at Desert");
    }

    if (!isWeatherItemName(action.item)) {
      throw new Error("Not a weather item");
    }

    // Inventory counts placed collectibles too.
    if ((game.inventory[action.item] ?? new Decimal(0)).gte(1)) {
      throw new Error("You already have this weather item");
    }

    const ingredients = getWeatherItemIngredients(
      action.item,
      action.ingredient,
      game,
    );

    if (!ingredients) {
      throw new Error("Invalid ingredient");
    }

    // Check everything before taking anything. Only unplaced items count:
    // flowers, for one, can be placed on the farm.
    getObjectEntries(ingredients).forEach(([name, amount]) => {
      if (getChestItemCount(game, name).lt(amount ?? 0)) {
        throw new Error(`Insufficient ingredient: ${name}`);
      }
    });

    getObjectEntries(ingredients).forEach(([name, amount]) => {
      game.inventory[name] = (game.inventory[name] ?? new Decimal(0)).sub(
        amount ?? 0,
      );
    });

    game.inventory[action.item] = new Decimal(1);

    // The recipe only offers flowers for the Lure.
    if (action.item === "Wildflower Lure") {
      setLureFlower(game, action.ingredient as FlowerName);
    }

    game.farmActivity = trackFarmActivity(
      `${action.item} Crafted`,
      game.farmActivity,
    );
  });
}
