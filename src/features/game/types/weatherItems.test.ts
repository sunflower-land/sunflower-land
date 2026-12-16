import Decimal from "decimal.js-light";
import { CONFIG } from "lib/config";
import { INITIAL_FARM } from "../lib/constants";
import type { GameState } from "./game";
import {
  getLureTier,
  getWeatherItemIngredients,
  getWeatherItemRecipe,
  isWeatherItemName,
  LURE_FLOWER_TIERS,
  WEATHER_ITEM_EVENTS,
  WEATHER_ITEM_RECIPES,
} from "./weatherItems";

describe("WEATHER_ITEM_RECIPES", () => {
  // Pinned by hand rather than derived, so a changed amount has to be changed
  // here on purpose. Sandbag and Balk are provisional (see the recipe table).
  it("lists the fixed ingredients of each item", () => {
    expect(WEATHER_ITEM_RECIPES.Sandbag.ingredients).toEqual({
      Sand: 10,
      Leather: 2,
    });
    expect(WEATHER_ITEM_RECIPES.Balk.ingredients).toEqual({
      Wood: 10,
      Leather: 2,
    });
    expect(WEATHER_ITEM_RECIPES["Pest Smoker"].ingredients).toEqual({
      Wood: 30,
      Feather: 30,
    });
    expect(WEATHER_ITEM_RECIPES["Thaw Stone"].ingredients).toEqual({
      "Pig Bristles": 25,
      Stone: 5,
      "Merino Wool": 10,
    });
    expect(WEATHER_ITEM_RECIPES["Merino Wool Insulation"].ingredients).toEqual({
      "Pig Bristles": 25,
      "Merino Wool": 10,
    });
    expect(WEATHER_ITEM_RECIPES["Shade Cloth"].ingredients).toEqual({
      "Pig Bristles": 25,
      "Merino Wool": 10,
    });
    expect(WEATHER_ITEM_RECIPES["Wildflower Lure"].ingredients).toEqual({
      Honey: 2,
      "Green Beetle": 2,
    });
  });

  it("lets the Pest Smoker take any one kind of beetle", () => {
    expect(WEATHER_ITEM_RECIPES["Pest Smoker"].choice).toEqual({
      "Green Beetle": 8,
      "Blue Beetle": 6,
      "Pink Beetle": 4,
      "Amber Beetle": 2,
    });
  });

  it("lets the Wildflower Lure take one of any flower", () => {
    const choice = WEATHER_ITEM_RECIPES["Wildflower Lure"].choice ?? {};

    expect(Object.keys(choice)).toEqual(Object.keys(LURE_FLOWER_TIERS));
    expect(new Set(Object.values(choice))).toEqual(new Set([1]));
    expect(choice["Green Beetle"]).toBeUndefined();
  });

  it("has no choice on the other five items", () => {
    expect(WEATHER_ITEM_RECIPES.Sandbag.choice).toBeUndefined();
    expect(WEATHER_ITEM_RECIPES.Balk.choice).toBeUndefined();
    expect(WEATHER_ITEM_RECIPES["Thaw Stone"].choice).toBeUndefined();
    expect(
      WEATHER_ITEM_RECIPES["Merino Wool Insulation"].choice,
    ).toBeUndefined();
    expect(WEATHER_ITEM_RECIPES["Shade Cloth"].choice).toBeUndefined();
  });
});

describe("LURE_FLOWER_TIERS", () => {
  // Pinned by hand, so a changed tier has to be changed here on purpose.
  it("gives every flower a tier", () => {
    expect(LURE_FLOWER_TIERS).toEqual({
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
    });
  });
});

describe("getLureTier", () => {
  const withFlower = (lureFlower?: keyof typeof LURE_FLOWER_TIERS) => ({
    weather: { forecast: [], overlays: [], lureFlower },
  });

  it("reads the tier of the flower the Lure was made with", () => {
    expect(getLureTier(withFlower("Red Pansy"))).toBe(1);
    expect(getLureTier(withFlower("White Daffodil"))).toBe(2);
    expect(getLureTier(withFlower("Celestial Frostbloom"))).toBe(3);
    expect(getLureTier(withFlower("Primula Enigma"))).toBe(4);
  });

  it("counts a Lure with no flower stored as tier 1", () => {
    expect(getLureTier(withFlower())).toBe(1);
    expect(getLureTier({})).toBe(1);
  });
});

describe("isWeatherItemName", () => {
  it("accepts the seven items only", () => {
    expect(isWeatherItemName("Sandbag")).toBe(true);
    expect(isWeatherItemName("Wildflower Lure")).toBe(true);
    expect(isWeatherItemName("Tornado Pinwheel")).toBe(false);
    expect(isWeatherItemName("toString")).toBe(false);
  });
});

describe("getWeatherItemIngredients", () => {
  it("returns the fixed recipe when there is no choice", () => {
    expect(getWeatherItemIngredients("Sandbag")).toEqual({
      Sand: 10,
      Leather: 2,
    });
  });

  it("rejects an ingredient on a recipe without a choice", () => {
    expect(getWeatherItemIngredients("Sandbag", "Sand")).toBeUndefined();
  });

  it("adds the chosen beetle to the Pest Smoker", () => {
    expect(getWeatherItemIngredients("Pest Smoker", "Pink Beetle")).toEqual({
      Wood: 30,
      Feather: 30,
      "Pink Beetle": 4,
    });
  });

  it("adds the chosen flower to the Wildflower Lure", () => {
    expect(getWeatherItemIngredients("Wildflower Lure", "Red Pansy")).toEqual({
      Honey: 2,
      "Green Beetle": 2,
      "Red Pansy": 1,
    });
  });

  it("rejects a missing or unlisted choice", () => {
    expect(getWeatherItemIngredients("Pest Smoker")).toBeUndefined();
    expect(getWeatherItemIngredients("Pest Smoker", "Wood")).toBeUndefined();
    expect(
      getWeatherItemIngredients("Wildflower Lure", "Sunflower"),
    ).toBeUndefined();
  });
});

describe("WEATHER_ITEM_EVENTS", () => {
  it("pairs each item with the event it covers", () => {
    expect(WEATHER_ITEM_EVENTS).toEqual({
      Sandbag: "flood",
      Balk: "tornado",
      "Pest Smoker": "insectPlague",
      "Thaw Stone": "greatFreeze",
      "Merino Wool Insulation": "heavyRains",
      "Shade Cloth": "sunshower",
      "Wildflower Lure": "beeMigration",
    });
  });
});

describe("getWeatherItemRecipe", () => {
  // Jest runs on testnet, where every farm is a beta tester.
  const farm: GameState = { ...INITIAL_FARM };

  it("gives beta testers 8 Pig Bristles instead of 25", () => {
    expect(getWeatherItemRecipe("Thaw Stone", farm).ingredients).toEqual({
      "Pig Bristles": 8,
      Stone: 5,
      "Merino Wool": 10,
    });
    expect(
      getWeatherItemRecipe("Merino Wool Insulation", farm).ingredients,
    ).toEqual({ "Pig Bristles": 8, "Merino Wool": 10 });
    expect(getWeatherItemRecipe("Shade Cloth", farm).ingredients).toEqual({
      "Pig Bristles": 8,
      "Merino Wool": 10,
    });
  });

  it("leaves the other items as they are", () => {
    expect(getWeatherItemRecipe("Sandbag", farm)).toEqual(
      WEATHER_ITEM_RECIPES.Sandbag,
    );
    expect(getWeatherItemRecipe("Wildflower Lure", farm)).toEqual(
      WEATHER_ITEM_RECIPES["Wildflower Lure"],
    );
  });

  it("charges beta testers the cheaper recipe", () => {
    expect(getWeatherItemIngredients("Shade Cloth", undefined, farm)).toEqual({
      "Pig Bristles": 8,
      "Merino Wool": 10,
    });
  });

  describe("without the beta flag", () => {
    const network = CONFIG.NETWORK;
    beforeAll(() => {
      CONFIG.NETWORK = "mainnet";
    });
    afterAll(() => {
      CONFIG.NETWORK = network;
    });

    it("keeps 25 Pig Bristles", () => {
      expect(getWeatherItemRecipe("Shade Cloth", farm).ingredients).toEqual({
        "Pig Bristles": 25,
        "Merino Wool": 10,
      });
      expect(getWeatherItemIngredients("Shade Cloth", undefined, farm)).toEqual(
        { "Pig Bristles": 25, "Merino Wool": 10 },
      );
    });

    it("gives a Beta Pass holder 8", () => {
      const beta: GameState = {
        ...farm,
        inventory: { ...farm.inventory, "Beta Pass": new Decimal(1) },
      };

      expect(getWeatherItemRecipe("Shade Cloth", beta).ingredients).toEqual({
        "Pig Bristles": 8,
        "Merino Wool": 10,
      });
    });
  });
});
