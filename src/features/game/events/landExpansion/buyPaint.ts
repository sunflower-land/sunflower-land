import Decimal from "decimal.js-light";
import { produce } from "immer";
import type { GameState } from "features/game/types/game";
import {
  isPaint,
  PAINT_PRICES,
  type PaintName,
} from "features/game/types/paint";
import { hasFeatureAccess } from "lib/flags";
import { getKeys } from "lib/object";

export type BuyPaintAction = {
  type: "paint.bought";
  name: PaintName;
};

type Options = {
  state: Readonly<GameState>;
  action: BuyPaintAction;
};

export function buyPaint({ state, action }: Options): GameState {
  return produce(state, (game) => {
    const { name } = action;

    if (!hasFeatureAccess(game, "PAINT")) {
      throw new Error("Painting is not available");
    }

    if (!isPaint(name)) {
      throw new Error("Not paint");
    }

    const { coins, ingredients } = PAINT_PRICES[name];

    if (game.coins < coins) {
      throw new Error("Insufficient coins");
    }

    getKeys(ingredients).forEach((ingredient) => {
      const required = ingredients[ingredient] ?? new Decimal(0);
      const owned = game.inventory[ingredient] ?? new Decimal(0);
      if (owned.lt(required)) {
        throw new Error(`Insufficient ingredient: ${ingredient}`);
      }
      game.inventory[ingredient] = owned.minus(required);
    });

    game.coins -= coins;
    game.inventory[name] = (game.inventory[name] ?? new Decimal(0)).add(1);
  });
}
