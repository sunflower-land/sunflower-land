import type {
  InventoryItemName,
  TemperateSeasonName,
} from "features/game/types/game";
import { CROP_SEEDS, type CropName } from "features/game/types/crops";
import { FISH, type FishName } from "features/game/types/fishing";
import { SEASONAL_SEEDS, isCropSeed } from "features/game/types/seeds";
import { SEASON_ROTATION } from "features/game/lib/season";
import { getObjectEntries } from "lib/object";

export type SeasonArrivals = { crops: CropName[]; fish: FishName[] };

/** How many seasons of the year an arrival shows up in: rarest leads. */
const byRarity =
  <T>(seasonsOf: (name: T) => number) =>
  (a: T, b: T) =>
    seasonsOf(a) - seasonsOf(b);

/**
 * What `season` brings that last week's season did not have, the most
 * season-exclusive first.
 */
export function getSeasonArrivals(season: TemperateSeasonName): SeasonArrivals {
  const index = SEASON_ROTATION.indexOf(season);
  const previous =
    SEASON_ROTATION[
      (index + SEASON_ROTATION.length - 1) % SEASON_ROTATION.length
    ];

  const crops = SEASONAL_SEEDS[season]
    .filter(isCropSeed)
    .filter((seed) => !SEASONAL_SEEDS[previous].includes(seed))
    .sort(
      byRarity(
        (seed) =>
          SEASON_ROTATION.filter((name) => SEASONAL_SEEDS[name].includes(seed))
            .length,
      ),
    )
    .map((seed) => CROP_SEEDS[seed].yield as CropName);

  const fish = getObjectEntries(FISH)
    .filter(
      ([, { type, seasons }]) =>
        type !== "marine marvel" &&
        type !== "chapter" &&
        seasons.includes(season) &&
        !seasons.includes(previous),
    )
    .sort(([, a], [, b]) => a.seasons.length - b.seasons.length)
    .map(([name]) => name as FishName);

  return { crops, fish };
}

export type ArrivalName = Extract<InventoryItemName, CropName | FishName>;
