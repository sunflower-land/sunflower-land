import { assertBuildingNotDisabled } from "features/game/lib/weatherTornado";
import type { GameState } from "features/game/types/game";
import {
  makeUpgradableBuildingKey,
  type UpgradableBuildingType,
} from "./upgradeBuilding";
import { produce } from "immer";
import {
  chargeCoinsForSpeedUp,
  getInstantGems,
  makeGemHistory,
  type SpeedUpPaymentMethod,
} from "features/game/lib/getInstantGems";
import Decimal from "decimal.js-light";

export type SpeedUpUpgradeAction = {
  type: "upgrade.spedUp";
  name: UpgradableBuildingType;
  paymentMethod?: SpeedUpPaymentMethod;
};

type Options = {
  state: Readonly<GameState>;
  action: SpeedUpUpgradeAction;
  createdAt?: number;
};

export function speedUpUpgrade({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    const buildingKey = makeUpgradableBuildingKey(action.name);
    assertBuildingNotDisabled({ game, name: action.name, now: createdAt });

    const building = game[buildingKey];

    if (!building?.upgradeReadyAt) {
      throw new Error("Building is not upgrading");
    }

    const { upgradeReadyAt } = building;

    if (upgradeReadyAt < createdAt) {
      throw new Error("Building is already upgraded");
    }

    const gems = getInstantGems({
      readyAt: upgradeReadyAt,
      now: createdAt,
      game,
    });

    if (action.paymentMethod === "coins") {
      game = chargeCoinsForSpeedUp({ game, gems, createdAt });
    } else {
      if (!game.inventory["Gem"]?.gte(gems)) {
        throw new Error("Insufficient Gems");
      }
      game.inventory["Gem"] = (game.inventory["Gem"] ?? new Decimal(0)).sub(
        gems,
      );

      game = makeGemHistory({ game, amount: gems, createdAt });
    }

    building.upgradeReadyAt = createdAt;

    return game;
  });
}
