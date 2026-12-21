import { TEST_FARM } from "./constants";
import { makeGame } from "./transforms";

describe("makeGame", () => {
  // makeGame is an explicit field list, so a field it doesn't name is dropped
  // from every API response.
  it("keeps weather from the API", () => {
    const weather = {
      forecast: [
        { name: "beeMigration", startAt: 1794787200000, endAt: 1795046400000 },
      ],
    };

    const game = makeGame({ ...TEST_FARM, weather });

    expect(game.weather).toEqual({
      forecast: [
        { name: "beeMigration", startAt: 1794787200000, endAt: 1795046400000 },
      ],
    });
  });

  it("leaves a farm with no weather without one", () => {
    const game = makeGame({ ...TEST_FARM });

    expect(game.weather).toBeUndefined();
  });

  it("keeps terrarium from the API", () => {
    const terrarium = {
      level: 3,
      dragonlings: {
        "7": { name: "Ember", traits: [{ id: "trait-a", rank: 2 }] },
      },
    };

    const game = makeGame({ ...TEST_FARM, terrarium });

    expect(game.terrarium).toEqual({
      level: 3,
      dragonlings: {
        "7": { name: "Ember", traits: [{ id: "trait-a", rank: 2 }] },
      },
    });
  });

  it("gives a farm with no terrarium the starting one", () => {
    const farm: Record<string, unknown> = { ...TEST_FARM };
    delete farm.terrarium;

    const game = makeGame(farm);

    expect(game.terrarium).toEqual({ level: 1, dragonlings: {} });
  });
});
