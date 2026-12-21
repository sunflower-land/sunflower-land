import Decimal from "decimal.js-light";
import { produce } from "immer";

import {
  getArchiveWearablePrice,
  getArchivePurchaseLimit,
  trackArchivePurchase,
} from "features/game/types/archive";
import type { GameState } from "features/game/types/game";
import type { WearableReplicaName } from "features/game/types/wearableReplicas";
import { hasFeatureAccess } from "lib/flags";

export type BuyArchiveWearableAction = {
  type: "archiveWearable.bought";
  name: WearableReplicaName;
};

type Options = {
  state: Readonly<GameState>;
  action: BuyArchiveWearableAction;
  createdAt?: number;
};

export function buyArchiveWearable({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    const { name } = action;

    if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
      throw new Error("Archive Island is not available");
    }

    const price = getArchiveWearablePrice({ name, game, now: createdAt });
    if (price === undefined) {
      throw new Error("Wearable is not sold in the Archive Shop");
    }

    const limit = getArchivePurchaseLimit({ name, game });
    if (limit) {
      throw new Error(limit);
    }

    const tickets = game.inventory["Archive Ticket"] ?? new Decimal(0);
    if (tickets.lt(price)) {
      throw new Error("Insufficient Archive Tickets");
    }

    game.inventory["Archive Ticket"] = tickets.sub(price);
    game.wardrobe[name] = (game.wardrobe[name] ?? 0) + 1;
    trackArchivePurchase({ name, game, now: createdAt });
  });
}
