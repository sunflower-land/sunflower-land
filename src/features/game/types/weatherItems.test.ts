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
      "Green Beetle": 4,
      "Blue Beetle": 3,
      "Pink Beetle": 2,
      "Amber Beetle": 1,
    });
  });

  it("prices each flower the Wildflower Lure takes", () => {
    expect(WEATHER_ITEM_RECIPES["Wildflower Lure"].choice).toEqual({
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
      "Pink Beetle": 2,
    });
  });

  it("adds the chosen flower to the Wildflower Lure", () => {
    expect(getWeatherItemIngredients("Wildflower Lure", "Red Pansy")).toEqual({
      Honey: 5,
      "Green Beetle": 5,
      "Red Pansy": 14,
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
