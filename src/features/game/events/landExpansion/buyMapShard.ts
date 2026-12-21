import Decimal from "decimal.js-light";
import { produce } from "immer";

import type { GameState } from "features/game/types/game";
import type { MarineMarvelName } from "features/game/types/fishing";
import {
  ARCHIVE_PLACEHOLDERS,
  MAP_PIECES_REQUIRED,
  addArchiveMapPieces,
  isArchivedMarvel,
} from "features/game/types/archive";
import { hasFeatureAccess } from "lib/flags";

export type BuyMapShardAction = {
  type: "mapShard.bought";
  marvel: MarineMarvelName;
};

type Options = {
  state: Readonly<GameState>;
  action: BuyMapShardAction;
  createdAt?: number;
};

export function buyMapShard({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    const { marvel } = action;

    if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
      throw new Error("Archive Island is not available");
    }

    if (!isArchivedMarvel(marvel, createdAt)) {
      throw new Error("Marvel is not in the archive");
    }

    if (game.farmActivity[`${marvel} Caught`]) {
      throw new Error("Player has already caught the Marvel");
    }

    const pieces = game.farmActivity[`${marvel} Map Piece Found`] ?? 0;
    if (pieces >= MAP_PIECES_REQUIRED) {
      throw new Error("Player already has every map piece");
    }

    const tickets = game.inventory["Archive Ticket"] ?? new Decimal(0);
    if (tickets.lt(ARCHIVE_PLACEHOLDERS.MAP_SHARD_PRICE)) {
      throw new Error("Insufficient Archive Tickets");
    }

    game.inventory["Archive Ticket"] = tickets.sub(
      ARCHIVE_PLACEHOLDERS.MAP_SHARD_PRICE,
    );
    addArchiveMapPieces({ marvel, amount: 1, game, now: createdAt });
  });
}
