import type { InventoryItemName } from "./game";
import type { BeetleName } from "./beetles";
import type { FlowerName } from "./flowers";
import type { WeatherEventName } from "./weather";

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

// Each amount takes about as long to dig up as two Amber Beetles.
const PEST_SMOKER_BEETLES: Record<BeetleName, number> = {
  "Green Beetle": 8,
  "Blue Beetle": 6,
  "Pink Beetle": 4,
  "Amber Beetle": 2,
};

// 5 divided by the days to grow one flower, rounded, and at least 1. The days
// count the flower's seed and any flowers it is crossbred from, but not crops
// or fruit. Kept in FLOWERS order, which the shop's picker falls back on.
const LURE_FLOWERS: Record<FlowerName, number> = {
  "Red Pansy": 5,
  "Yellow Pansy": 5,
  "Purple Pansy": 2,
  "White Pansy": 2,
  "Blue Pansy": 3,
  "Red Cosmos": 1,
  "Yellow Cosmos": 3,
  "Purple Cosmos": 5,
  "White Cosmos": 1,
  "Blue Cosmos": 5,
  "Prism Petal": 1,
  "Red Balloon Flower": 3,
  "Yellow Balloon Flower": 1,
  "Purple Balloon Flower": 1,
  "White Balloon Flower": 1,
  "Blue Balloon Flower": 3,
  "Red Daffodil": 2,
  "Yellow Daffodil": 1,
  "Purple Daffodil": 3,
  "White Daffodil": 1,
  "Blue Daffodil": 1,
  "Celestial Frostbloom": 1,
  "Red Carnation": 1,
  "Yellow Carnation": 1,
  "Purple Carnation": 1,
  "White Carnation": 1,
  "Blue Carnation": 1,
  "Red Lotus": 1,
  "Yellow Lotus": 1,
  "Purple Lotus": 1,
  "White Lotus": 1,
  "Blue Lotus": 1,
  "Primula Enigma": 1,
  "Red Edelweiss": 2,
  "Yellow Edelweiss": 2,
  "Purple Edelweiss": 2,
  "White Edelweiss": 1,
  "Blue Edelweiss": 1,
  "Red Gladiolus": 1,
  "Yellow Gladiolus": 2,
  "Purple Gladiolus": 2,
  "White Gladiolus": 1,
  "Blue Gladiolus": 2,
  "Red Lavender": 2,
  "Yellow Lavender": 1,
  "Purple Lavender": 1,
  "White Lavender": 2,
  "Blue Lavender": 1,
  "Red Clover": 1,
  "Yellow Clover": 2,
  "Purple Clover": 1,
  "White Clover": 1,
  "Blue Clover": 2,
};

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
      ingredients: { Honey: 5, "Green Beetle": 5 },
      choice: LURE_FLOWERS,
    },
  };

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
 * or given for a recipe without a choice.
 */
export function getWeatherItemIngredients(
  item: WeatherItemName,
  ingredient?: InventoryItemName,
): Ingredients | undefined {
  const { ingredients, choice } = WEATHER_ITEM_RECIPES[item];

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
