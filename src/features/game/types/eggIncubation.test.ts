import Decimal from "decimal.js-light";
import { describe, expect, it } from "vite-plus/test";
import { EGG_INCUBATION_COSTS, EGG_INCUBATION_TIMES } from "./eggIncubation";

const DAY = 24 * 60 * 60 * 1000;

describe("eggIncubation", () => {
  it("has a cost for each tier", () => {
    expect(EGG_INCUBATION_COSTS).toEqual({
      "Common Dragon Egg": { coins: 0, items: { Wood: new Decimal(10) } },
      "Rare Dragon Egg": {
        coins: 100,
        items: { Wood: new Decimal(20), Stone: new Decimal(5) },
      },
      "Legendary Dragon Egg": {
        coins: 500,
        items: { Wood: new Decimal(40), Stone: new Decimal(10) },
      },
    });
  });

  it("takes 1, 3 and 7 days", () => {
    expect(EGG_INCUBATION_TIMES).toEqual({
      "Common Dragon Egg": 1 * DAY,
      "Rare Dragon Egg": 3 * DAY,
      "Legendary Dragon Egg": 7 * DAY,
    });
  });
});
