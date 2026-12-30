import Decimal from "decimal.js-light";
import type { PlaceableLocation } from "features/game/types/collectibles";
import type {
  Collectibles,
  GameState,
  PlacedItem,
} from "features/game/types/game";
import { PET_SHRINES, type PetShrineName } from "features/game/types/pets";
import { getChestItemCount } from "features/island/hud/components/inventory/utils/inventory";
import { getKeys } from "lib/object";
import {
  getCollectibleExpiry,
  getGoldenShrinePlacedPeriods,
  isGoldenShrineBuff,
} from "./collectibleBuilt";
import {
  exceedsShrineExtensionCap,
  getExtensionCost,
  type ExtensionCost,
} from "./collectibleExtension";

export type ShrineName = PetShrineName | "Obsidian Shrine";

export const SHRINE_NAMES: ShrineName[] = [
  ...getKeys(PET_SHRINES),
  "Obsidian Shrine",
];

/** Ids are only unique among shrines of the same type, so the name is needed. */
export const getShrineKey = ({ name, id }: { name: string; id: string }) =>
  `${name}#${id}`;

export type PlacedShrine = {
  /** See `getShrineKey`. */
  key: string;
  name: ShrineName;
  id: string;
  location: PlaceableLocation;
  expiresAt: number;
};

/** Every shrine on the map, on any surface, with where it stands. */
export const getPlacedShrines = (game: GameState): PlacedShrine[] => {
  const surfaces: [PlaceableLocation, Collectibles | undefined][] = [
    ["farm", game.collectibles],
    ["home", game.home.collectibles],
    ["interior", game.interior.ground.collectibles],
    ["level_one", game.interior.level_one?.collectibles],
  ];

  return SHRINE_NAMES.flatMap((name) =>
    surfaces.flatMap(([location, collectibles]) =>
      (collectibles?.[name] ?? [])
        .filter((placed: PlacedItem) => !!placed.coordinates)
        .map((collectible: PlacedItem) => ({
          key: getShrineKey({ name, id: collectible.id }),
          name,
          id: collectible.id,
          location,
          expiresAt: getCollectibleExpiry({ name, collectible }),
        })),
    ),
  );
};

/** An active shrine that one more top up would take past the 30 day limit. */
export const isShrineMaxed = (
  { name, expiresAt }: PlacedShrine,
  now: number,
): boolean =>
  expiresAt > now &&
  exceedsShrineExtensionCap({
    name,
    payWith: name,
    remainingMs: expiresAt - now,
  });

/** Whether there are several shrines to top up, so doing it in bulk helps. */
export const hasShrinesToBulkRenew = (game: GameState, now: number): boolean =>
  getPlacedShrines(game).filter((shrine) => !isShrineMaxed(shrine, now))
    .length > 1;

/** Renewing and extending cost the same, so one total covers a mix of both. */
export const getBulkShrineCost = (names: ShrineName[]): ExtensionCost =>
  names.reduce<ExtensionCost>(
    (total, name) => {
      const { coins, ingredients } = getExtensionCost(name);

      return {
        coins: total.coins + coins,
        ingredients: getKeys(ingredients).reduce(
          (acc, item) => ({
            ...acc,
            [item]: (acc[item] ?? new Decimal(0)).add(ingredients[item] ?? 0),
          }),
          total.ingredients,
        ),
      };
    },
    { coins: 0, ingredients: {} },
  );

export const canAffordShrines = (
  game: GameState,
  names: ShrineName[],
): boolean => {
  const { coins, ingredients } = getBulkShrineCost(names);

  return (
    game.coins >= coins &&
    getKeys(ingredients).every((item) =>
      getChestItemCount(game, item).gte(ingredients[item] ?? 0),
    )
  );
};

/**
 * The keys of the shrines to start ticked: the one the player tapped, then every expired
 * shrine, for as long as the player can pay for them. Other active shrines are
 * left for the player to choose. So are shrines that a placed Golden Shrine
 * already stands in for, as topping those up changes nothing.
 */
export const getDefaultShrineSelection = ({
  game,
  shrines,
  opened,
  now,
}: {
  game: GameState;
  shrines: PlacedShrine[];
  /** The key of the shrine the player tapped. */
  opened?: string;
  now: number;
}): string[] => {
  const hasGoldenShrine = getGoldenShrinePlacedPeriods(game).some(
    ({ from, to }) => from <= now && now < to,
  );

  const candidates = [
    ...shrines.filter(({ key }) => key === opened),
    ...shrines.filter(
      ({ key, expiresAt }) => key !== opened && expiresAt <= now,
    ),
  ].filter(
    (shrine) =>
      !isShrineMaxed(shrine, now) &&
      !(hasGoldenShrine && isGoldenShrineBuff(shrine.name)),
  );

  return candidates
    .reduce<PlacedShrine[]>((picked, shrine) => {
      const next = [...picked, shrine];
      return canAffordShrines(
        game,
        next.map(({ name }) => name),
      )
        ? next
        : picked;
    }, [])
    .map(({ key }) => key);
};
