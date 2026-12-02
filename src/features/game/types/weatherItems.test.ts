import {
  getWeatherItemIngredients,
  isWeatherItemName,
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
      Honey: 5,
      "Green Beetle": 5,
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

  it("prices each flower the Wildflower Lure takes", () => {
    expect(WEATHER_ITEM_RECIPES["Wildflower Lure"].choice).toEqual({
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
    });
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
      Honey: 5,
      "Green Beetle": 5,
      "Red Pansy": 5,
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
