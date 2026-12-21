import Decimal from "decimal.js-light";
import { produce } from "immer";

import type { GameState, InventoryItemName } from "features/game/types/game";
import {
  getArchivePrice,
  getArchivePurchaseLimit,
  trackArchivePurchase,
} from "features/game/types/archive";
import { hasFeatureAccess } from "lib/flags";

export type BuyArchiveItemAction = {
  type: "archiveItem.bought";
  name: InventoryItemName;
};

type Options = {
  state: Readonly<GameState>;
  action: BuyArchiveItemAction;
  createdAt?: number;
};

export function buyArchiveItem({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
      throw new Error("Archive Island is not available");
    }

    const price = getArchivePrice({ name: action.name, game, now: createdAt });
    if (price === undefined) {
      throw new Error("Item is not sold in the Archive Shop");
    }

    const limit = getArchivePurchaseLimit({ name: action.name, game });
    if (limit) {
      throw new Error(limit);
    }

    const tickets = game.inventory["Archive Ticket"] ?? new Decimal(0);
    if (tickets.lt(price)) {
      throw new Error("Insufficient Archive Tickets");
    }

    game.inventory["Archive Ticket"] = tickets.sub(price);
    game.inventory[action.name] = (
      game.inventory[action.name] ?? new Decimal(0)
    ).add(1);
    trackArchivePurchase({ name: action.name, game, now: createdAt });
  });
}
