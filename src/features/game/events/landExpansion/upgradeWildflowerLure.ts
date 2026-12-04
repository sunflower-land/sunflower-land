import Decimal from "decimal.js-light";
import { produce } from "immer";
import type { GameState } from "features/game/types/game";
import type { PlaceableLocation } from "features/game/types/collectibles";
import type { FlowerName } from "features/game/types/flowers";
import {
  getLureTier,
  LURE_FLOWER_TIERS,
  setLureFlower,
} from "features/game/types/weatherItems";
import { hasTimeBasedFeatureAccess } from "lib/flags";
import { getChestItemCount } from "features/island/hud/components/inventory/utils/inventory";
import {
  getWeatherEvents,
  isWeatherItemGreyed,
} from "features/game/lib/weatherItemCover";
import { refreshBeehivesOnRateChange } from "features/game/lib/updateBeehives";

export type UpgradeWildflowerLureAction = {
  type: "wildflowerLure.upgraded";
  id: string;
  location: PlaceableLocation;
  flower: FlowerName;
};

type Options = {
  state: Readonly<GameState>;
  action: UpgradeWildflowerLureAction;
  createdAt?: number;
};

/**
 * Swap a placed, unused Wildflower Lure's flower for one of a higher tier,
 * paying just that flower. A used Lure is renewed instead.
 */
export function upgradeWildflowerLure({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  const gameAfter = produce(state, (game) => {
    if (
      !hasTimeBasedFeatureAccess({
        featureName: "WEATHER",
        game,
        now: createdAt,
      })
    ) {
      throw new Error("Weather items are not available");
    }

    const placements =
      action.location === "home"
        ? game.home.collectibles["Wildflower Lure"]
        : action.location === "interior"
          ? game.interior.ground.collectibles["Wildflower Lure"]
          : action.location === "level_one"
            ? game.interior.level_one?.collectibles["Wildflower Lure"]
            : game.collectibles["Wildflower Lure"];
    const placement = placements?.find(({ id }) => id === action.id);

    if (!placement?.coordinates) {
      throw new Error("Wildflower Lure is not placed");
    }

    if (
      isWeatherItemGreyed({
        game,
        item: "Wildflower Lure",
        placement,
        events: getWeatherEvents(game),
        now: createdAt,
      })
    ) {
      throw new Error("Wildflower Lure is used");
    }

    if (
      !Object.prototype.hasOwnProperty.call(LURE_FLOWER_TIERS, action.flower)
    ) {
      throw new Error("Not a flower");
    }

    if (LURE_FLOWER_TIERS[action.flower] <= getLureTier(game)) {
      throw new Error("The Lure can only be upgraded to a higher tier");
    }

    // Placed flowers don't count.
    if (getChestItemCount(game, action.flower).lt(1)) {
      throw new Error(`Insufficient ingredient: ${action.flower}`);
    }

    game.inventory[action.flower] = (
      game.inventory[action.flower] ?? new Decimal(0)
    ).sub(1);

    setLureFlower(game, action.flower);
  });

  // The new bonus applies from now: honey made so far keeps its rate.
  return refreshBeehivesOnRateChange({
    gameBefore: state as GameState,
    gameAfter,
    createdAt,
  });
}
