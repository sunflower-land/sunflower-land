import Decimal from "decimal.js-light";
import { produce } from "immer";

import type { GameState } from "features/game/types/game";
import { makeArchive, getArchiveOrders } from "features/game/types/archive";
import { hasFeatureAccess } from "lib/flags";
import { getKeys } from "lib/object";

export type DeliverArchiveOrderAction = {
  type: "archiveOrder.delivered";
  id: string;
};

type Options = {
  state: Readonly<GameState>;
  action: DeliverArchiveOrderAction;
  createdAt?: number;
};

export function deliverArchiveOrder({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
      throw new Error("Archive Island is not available");
    }

    const order = getArchiveOrders(createdAt).find(
      ({ id }) => id === action.id,
    );
    if (!order) {
      throw new Error("Archive order does not exist");
    }

    if (game.archive?.deliveredAt?.[order.id]) {
      throw new Error("Archive order is already completed");
    }

    getKeys(order.items).forEach((name) => {
      const count = game.inventory[name] ?? new Decimal(0);
      const amount = order.items[name] ?? 0;
      if (count.lt(amount)) {
        throw new Error(`Insufficient ingredient: ${name}`);
      }
      game.inventory[name] = count.sub(amount);
    });

    game.inventory["Archive Ticket"] = (
      game.inventory["Archive Ticket"] ?? new Decimal(0)
    ).add(order.tickets);

    game.archive ??= makeArchive();
    game.archive.deliveredAt = { [order.id]: createdAt };
  });
}
