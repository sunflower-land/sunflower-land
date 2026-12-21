import type { GameState } from "features/game/types/game";
import type { FishName, MarineMarvelName } from "features/game/types/fishing";
import {
  MAP_PIECES_REQUIRED,
  getArchiveFish,
  getArchiveMapTriggers,
} from "features/game/types/archive";
import { getKeys } from "lib/object";

/**
 * Prototype only. A real cast is resolved by the API; art mode has none, so
 * the browser picks the catch. Delete with the prototype tools.
 */
let nextCastFindsMap = false;

export const findMapOnNextCast = () => {
  nextCastFindsMap = true;
};

const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];

export function resolveOfflineCast(state: GameState, now: number): GameState {
  const archive = state.archive;
  if (!archive?.fishing.wharf.castedAt || archive.fishing.wharf.caught) {
    return state;
  }

  const triggers = getArchiveMapTriggers({ game: state, now });
  const needsMap = (marvel: MarineMarvelName) =>
    !state.farmActivity[`${marvel} Caught`] &&
    (state.farmActivity[`${marvel} Map Piece Found`] ?? 0) <
      MAP_PIECES_REQUIRED;

  const pool = getArchiveFish(state.season.season);
  const mapFish = getKeys(triggers).filter((fish) =>
    triggers[fish]?.some(({ marvel }) => needsMap(marvel)),
  );

  const forced = nextCastFindsMap && mapFish.length > 0;
  nextCastFindsMap = false;

  const fish: FishName = pick(forced ? mapFish : pool);
  const maps = (triggers[fish] ?? []).filter(
    ({ marvel, odds }) => needsMap(marvel) && (forced || Math.random() < odds),
  );
  const found = maps.length > 0 ? pick(maps) : undefined;

  return {
    ...state,
    archive: {
      ...archive,
      fishing: {
        ...archive.fishing,
        wharf: {
          ...archive.fishing.wharf,
          caught: { [fish]: 1 },
          ...(found && { maps: { [found.marvel]: 1 } }),
        },
      },
    },
  };
}
