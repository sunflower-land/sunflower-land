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

// Each amount takes about as long to dig up as one Amber Beetle.
const PEST_SMOKER_BEETLES: Record<BeetleName, number> = {
  "Green Beetle": 4,
  "Blue Beetle": 3,
  "Pink Beetle": 2,
  "Amber Beetle": 1,
};

// Each amount takes about as long to grow as one Primula Enigma: 14 divided by
// the days to grow one flower, rounded. The days count the flower's seed and
// any flowers it is crossbred from, but not crops or fruit. Kept in FLOWERS
// order, which the shop's picker falls back on.
const LURE_FLOWERS: Record<FlowerName, number> = {
  "Red Pansy": 14,
  "Yellow Pansy": 14,
  "Purple Pansy": 5,
  "White Pansy": 5,
  "Blue Pansy": 7,
  "Red Cosmos": 2,
  "Yellow Cosmos": 7,
  "Purple Cosmos": 14,
  "White Cosmos": 2,
  "Blue Cosmos": 14,
  "Prism Petal": 2,
  "Red Balloon Flower": 7,
  "Yellow Balloon Flower": 2,
  "Purple Balloon Flower": 2,
  "White Balloon Flower": 2,
  "Blue Balloon Flower": 7,
  "Red Daffodil": 5,
  "Yellow Daffodil": 2,
  "Purple Daffodil": 7,
  "White Daffodil": 4,
  "Blue Daffodil": 2,
  "Celestial Frostbloom": 3,
  "Red Carnation": 2,
  "Yellow Carnation": 3,
  "Purple Carnation": 3,
  "White Carnation": 2,
  "Blue Carnation": 2,
  "Red Lotus": 3,
  "Yellow Lotus": 2,
  "Purple Lotus": 1,
  "White Lotus": 3,
  "Blue Lotus": 2,
  "Primula Enigma": 1,
  "Red Edelweiss": 5,
  "Yellow Edelweiss": 5,
  "Purple Edelweiss": 5,
  "White Edelweiss": 2,
  "Blue Edelweiss": 2,
  "Red Gladiolus": 2,
  "Yellow Gladiolus": 5,
  "Purple Gladiolus": 5,
  "White Gladiolus": 2,
  "Blue Gladiolus": 5,
  "Red Lavender": 5,
  "Yellow Lavender": 2,
  "Purple Lavender": 2,
  "White Lavender": 5,
  "Blue Lavender": 2,
  "Red Clover": 2,
  "Yellow Clover": 5,
  "Purple Clover": 2,
  "White Clover": 2,
  "Blue Clover": 5,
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
