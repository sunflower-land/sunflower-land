import Decimal from "decimal.js-light";
import { produce } from "immer";

import type { GameState } from "features/game/types/game";
import type { FishingBait } from "features/game/types/fishing";
import {
  ARCHIVE_PLACEHOLDERS,
  addArchiveMapPieces,
  makeArchive,
  getRemainingArchiveCasts,
} from "features/game/types/archive";
import { trackFarmActivity } from "features/game/types/farmActivity";
import { hasFeatureAccess } from "lib/flags";
import { getKeys, getObjectEntries } from "lib/object";

/**
 * The Marvel Archive's wharf. Reached from the normal fishing events through
 * their `location`, so the farm's wharf and daily casts are never touched.
 */
export const ARCHIVE_LOCATION = "archive";

export const isArchiveLocation = (action: { location?: string }) =>
  action.location === ARCHIVE_LOCATION;

function requireAccess(game: GameState) {
  if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
    throw new Error("Archive Island is not available");
  }
}

export function castArchiveRod({
  state,
  bait,
  createdAt,
}: {
  state: Readonly<GameState>;
  bait: FishingBait;
  createdAt: number;
}): GameState {
  return produce(state, (game) => {
    requireAccess(game);

    if (bait !== "Fishing Lure") {
      throw new Error("Only a Fishing Lure can be used at the Marvel Archive");
    }

    game.archive ??= makeArchive();
    const { fishing } = game.archive;

    if (fishing.wharf.castedAt) {
      throw new Error("Rod is already cast at the Marvel Archive");
    }

    if (getRemainingArchiveCasts(game, createdAt) <= 0) {
      throw new Error("Daily archive casts exhausted");
    }

    const rods = game.inventory.Rod ?? new Decimal(0);
    if (rods.lt(1)) {
      throw new Error("Missing Rod");
    }

    const lures = game.inventory["Fishing Lure"] ?? new Decimal(0);
    if (lures.lt(1)) {
      throw new Error("Missing Fishing Lure");
    }

    game.inventory.Rod = rods.sub(1);
    game.inventory["Fishing Lure"] = lures.sub(1);

    const today = new Date(createdAt).toISOString().split("T")[0];
    fishing.dailyAttempts = {
      [today]: (fishing.dailyAttempts?.[today] ?? 0) + 1,
    };
    fishing.wharf = { castedAt: createdAt };
  });
}

export function reelArchiveRod({
  state,
  createdAt,
}: {
  state: Readonly<GameState>;
  createdAt: number;
}): GameState {
  return produce(state, (game) => {
    requireAccess(game);

    const wharf = game.archive?.fishing.wharf;
    if (!game.archive || !wharf?.castedAt || !wharf.caught) {
      throw new Error("Nothing to reel in at the Marvel Archive");
    }

    getObjectEntries(wharf.caught).forEach(([name, amount]) => {
      game.inventory[name] = (game.inventory[name] ?? new Decimal(0)).add(
        amount ?? 0,
      );

      // Fills the fish's Codex entry and counts towards its milestones
      game.farmActivity = trackFarmActivity(
        `${name} Caught`,
        game.farmActivity,
        new Decimal(amount ?? 0),
      );
    });

    // Shared with live fishing: pieces found during a chapter still count.
    const maps = wharf.maps ?? {};
    getKeys(maps).forEach((marvel) => {
      addArchiveMapPieces({
        marvel,
        amount: maps[marvel] ?? 0,
        game,
        now: createdAt,
      });
    });

    game.inventory["Archive Ticket"] = (
      game.inventory["Archive Ticket"] ?? new Decimal(0)
    ).add(ARCHIVE_PLACEHOLDERS.TICKETS_PER_CATCH);

    const { fishing } = game.archive;
    const today = new Date(createdAt).toISOString().split("T")[0];
    fishing.dailyCaught = {
      [today]: [
        ...new Set([
          ...(fishing.dailyCaught?.[today] ?? []),
          ...getKeys(wharf.caught),
        ]),
      ],
    };
    fishing.wharf = {};
  });
}

export function missArchiveMap({
  state,
}: {
  state: Readonly<GameState>;
}): GameState {
  return produce(state, (game) => {
    requireAccess(game);

    const wharf = game.archive?.fishing.wharf;
    if (!wharf?.castedAt || !wharf.maps) {
      throw new Error("No maps have been found");
    }

    delete wharf.maps;
  });
}
