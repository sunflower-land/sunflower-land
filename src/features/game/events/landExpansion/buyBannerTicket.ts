import Decimal from "decimal.js-light";
import { produce } from "immer";

import { hasCodexEntry } from "features/game/lib/codexRegistration";
import {
  ARCHIVE_PLACEHOLDERS,
  getArchiveShop,
} from "features/game/types/archive";
import type { ChapterName } from "features/game/types/chapters";
import type { GameState } from "features/game/types/game";
import { hasFeatureAccess } from "lib/flags";

export type BuyBannerTicketAction = {
  type: "bannerTicket.bought";
  chapter: ChapterName;
};

type Options = {
  state: Readonly<GameState>;
  action: BuyBannerTicketAction;
  createdAt?: number;
};

/**
 * Marks an ended chapter's banner as collected in the Codex. The player never
 * holds a banner or a ticket, so there is nothing to place, use or trade.
 */
export function buyBannerTicket({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
      throw new Error("Archive Island is not available");
    }

    const banner = getArchiveShop(createdAt).find(
      ({ chapter }) => chapter === action.chapter,
    )?.banner;
    if (!banner) {
      throw new Error("Banner is not in the archive");
    }

    if (hasCodexEntry(state, banner)) {
      throw new Error("Banner is already in the Codex");
    }

    const price = ARCHIVE_PLACEHOLDERS.BANNER_TICKET_PRICE;
    const tickets = game.inventory["Archive Ticket"] ?? new Decimal(0);
    if (tickets.lt(price)) {
      throw new Error("Insufficient Archive Tickets");
    }

    game.inventory["Archive Ticket"] = tickets.sub(price);
    game.codex = {
      ...game.codex,
      registered: { ...game.codex?.registered, [banner]: createdAt },
    };
  });
}
