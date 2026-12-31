import { describe, expect, it } from "vite-plus/test";
import { TEST_FARM } from "./constants";
import { makeGame } from "./transforms";
import type { Terrarium } from "../types/terrarium";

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
    const terrarium: Terrarium = {
      level: 3,
      dragonlings: {
        c: {
          id: "c",
          farmId: 1,
          eggTier: "Legendary Dragon Egg",
          status: "egg",
          awardedAt: 500,
        },
        a: {
          id: "a",
          farmId: 1,
          eggTier: "Common Dragon Egg",
          status: "incubating",
          startedAt: 1000,
          readyAt: 2000,
        },
        b: {
          id: "b",
          farmId: 1,
          eggTier: "Common Dragon Egg",
          status: "hatched",
          startedAt: 1000,
          readyAt: 2000,
          hatchedAt: 3000,
          name: "Ember",
          traits: [{ id: "feathered", rank: 2 }],
          visual: {
            colours: {
              head: "124e89",
              wings: "3e8948",
              horns: "c0cbdc",
              spikes: "68386c",
            },
          },
          experience: 40,
          level: 3,
        },
      },
    };
    // As the API sends it, so the expected value is a separate copy.
    const response = JSON.parse(JSON.stringify(terrarium));

    const game = makeGame({ ...TEST_FARM, terrarium: response });

    expect(game.terrarium).toEqual(terrarium);
  });

  it("leaves a farm with no terrarium without one", () => {
    const farm: Record<string, unknown> = { ...TEST_FARM };
    delete farm.terrarium;

    const game = makeGame(farm);

    expect(game.terrarium).toBeUndefined();
  });
});
