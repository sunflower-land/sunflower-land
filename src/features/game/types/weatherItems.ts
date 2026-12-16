import { getKeys } from "lib/object";
import type { GameState, InventoryItemName } from "./game";
import type { BeetleName } from "./beetles";
import { FLOWERS, type FlowerName } from "./flowers";
import type { WeatherEventName } from "./weather";
import { hasFeatureAccess } from "lib/flags";

export type WeatherItemName =
  | "Sandbag"
  | "Balk"
  | "Pest Smoker"
  | "Thaw Stone"
  | "Merino Wool Insulation"
  | "Shade Cloth"
  | "Wildflower Lure";

type Ingredients = Partial<Record<InventoryItemName, number>>;

export type WeatherItemRecipe = {
  ingredients: Ingredients;
  /** The player pays exactly one of these on top of `ingredients`. */
  choice?: Ingredients;
};

const PEST_SMOKER_BEETLES: Partial<Record<BeetleName, number>> = {
  "Green Beetle": 8,
  "Blue Beetle": 6,
  "Pink Beetle": 4,
  "Amber Beetle": 2,
};

const LURE_FLOWERS = getKeys(FLOWERS).reduce(
  (choice, flower) => ({ ...choice, [flower]: 1 }),
  {} as Partial<Record<FlowerName, number>>,
);

export type LureTier = 1 | 2 | 3 | 4;

/** The tier each flower gives a Wildflower Lure made with it. */
export const LURE_FLOWER_TIERS: Record<FlowerName, LureTier> = {
  "Red Pansy": 1,
  "Yellow Pansy": 1,
  "Purple Pansy": 2,
  "White Pansy": 2,
  "Blue Pansy": 1,
  "Red Cosmos": 4,
  "Yellow Cosmos": 1,
  "Purple Cosmos": 1,
  "White Cosmos": 4,
  "Blue Cosmos": 1,
  "Prism Petal": 4,
  "Red Balloon Flower": 1,
  "Yellow Balloon Flower": 4,
  "Purple Balloon Flower": 4,
  "White Balloon Flower": 3,
  "Blue Balloon Flower": 1,
  "Red Daffodil": 2,
  "Yellow Daffodil": 4,
  "Purple Daffodil": 1,
  "White Daffodil": 2,
  "Blue Daffodil": 4,
  "Celestial Frostbloom": 3,
  "Red Carnation": 4,
  "Yellow Carnation": 3,
  "Purple Carnation": 3,
  "White Carnation": 3,
  "Blue Carnation": 4,
  "Red Lotus": 3,
  "Yellow Lotus": 3,
  "Purple Lotus": 4,
  "White Lotus": 3,
  "Blue Lotus": 4,
  "Primula Enigma": 4,
  "Red Edelweiss": 2,
  "Yellow Edelweiss": 2,
  "Purple Edelweiss": 2,
  "White Edelweiss": 3,
  "Blue Edelweiss": 3,
  "Red Gladiolus": 3,
  "Yellow Gladiolus": 2,
  "Purple Gladiolus": 2,
  "White Gladiolus": 3,
  "Blue Gladiolus": 2,
  "Red Lavender": 2,
  "Yellow Lavender": 3,
  "Purple Lavender": 3,
  "White Lavender": 2,
  "Blue Lavender": 3,
  "Red Clover": 3,
  "Yellow Clover": 2,
  "Purple Clover": 3,
  "White Clover": 3,
  "Blue Clover": 2,
};

/**
 * The tier of the farm's Wildflower Lure, from the flower it was made with.
 * A Lure with no flower stored (made before flowers were stored) is tier 1.
 */
export const getLureTier = (game: {
  readonly weather?: { readonly lureFlower?: FlowerName };
}): LureTier => {
  const flower = game.weather?.lureFlower;

  return flower ? LURE_FLOWER_TIERS[flower] : 1;
};

/** Stores the flower a Wildflower Lure was just made or renewed with. */
export function setLureFlower(game: GameState, flower: FlowerName) {
  game.weather = {
    forecast: [],
    overlays: [],
    ...game.weather,
    lureFlower: flower,
  };
}

// Crafted in the Weather Shop, with no coin cost and the same price on every
// island.
export const WEATHER_ITEM_RECIPES: Record<WeatherItemName, WeatherItemRecipe> =
  {
    // Sandbag and Balk amounts are provisional, pending a rebalance.
    Sandbag: { ingredients: { Sand: 10, Leather: 2 } },
    Balk: { ingredients: { Wood: 10, Leather: 2 } },
    "Pest Smoker": {
      ingredients: { Wood: 30, Feather: 30 },
      choice: PEST_SMOKER_BEETLES,
    },
    "Thaw Stone": {
      ingredients: { "Pig Bristles": 25, Stone: 5, "Merino Wool": 10 },
    },
    "Merino Wool Insulation": {
      ingredients: { "Pig Bristles": 25, "Merino Wool": 10 },
    },
    "Shade Cloth": {
      ingredients: { "Pig Bristles": 25, "Merino Wool": 10 },
    },
    "Wildflower Lure": {
      ingredients: { Honey: 2, "Green Beetle": 2 },
      choice: LURE_FLOWERS,
    },
  };

/**
 * Beta testers' ingredients (ONE_DAY_WEATHER_EARLY_ACCESS): fewer Pig Bristles,
 * as each item covers a one-day event.
 */
const BETA_WEATHER_ITEM_INGREDIENTS: Partial<
  Record<WeatherItemName, Ingredients>
> = {
  "Thaw Stone": { "Pig Bristles": 8, Stone: 5, "Merino Wool": 10 },
  "Merino Wool Insulation": { "Pig Bristles": 8, "Merino Wool": 10 },
  "Shade Cloth": { "Pig Bristles": 8, "Merino Wool": 10 },
};

/** `item`'s recipe for `game`: beta testers get the cheaper ingredients. */
export function getWeatherItemRecipe(
  item: WeatherItemName,
  game: GameState,
): WeatherItemRecipe {
  const recipe = WEATHER_ITEM_RECIPES[item];
  const beta = BETA_WEATHER_ITEM_INGREDIENTS[item];

  return beta && hasFeatureAccess(game, "ONE_DAY_WEATHER_EARLY_ACCESS")
    ? { ...recipe, ingredients: beta }
    : recipe;
}

/** The event each item covers while it is placed. */
export const WEATHER_ITEM_EVENTS: Record<WeatherItemName, WeatherEventName> = {
  Sandbag: "flood",
  Balk: "tornado",
  "Pest Smoker": "insectPlague",
  "Thaw Stone": "greatFreeze",
  "Merino Wool Insulation": "heavyRains",
  "Shade Cloth": "sunshower",
  "Wildflower Lure": "beeMigration",
};

export const isWeatherItemName = (name: string): name is WeatherItemName =>
  Object.prototype.hasOwnProperty.call(WEATHER_ITEM_RECIPES, name);

/**
 * Everything one craft of `item` costs. `ingredient` is the player's pick for
 * a recipe with a choice; returns undefined when it's missing, not on offer,
 * or given for a recipe without a choice. With `game`, beta testers get their
 * cheaper recipe (getWeatherItemRecipe).
 */
export function getWeatherItemIngredients(
  item: WeatherItemName,
  ingredient?: InventoryItemName,
  game?: GameState,
): Ingredients | undefined {
  const { ingredients, choice } = game
    ? getWeatherItemRecipe(item, game)
    : WEATHER_ITEM_RECIPES[item];

  if (!choice) return ingredient === undefined ? ingredients : undefined;

  if (
    ingredient === undefined ||
    !Object.prototype.hasOwnProperty.call(choice, ingredient)
  ) {
    return undefined;
  }

  return {
    ...ingredients,
    [ingredient]: (ingredients[ingredient] ?? 0) + (choice[ingredient] ?? 0),
  };
}
