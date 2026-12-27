import { describe, expect, it } from "vite-plus/test";
import { INITIAL_FARM } from "features/game/lib/constants";
import { skillUse, getSkillCooldown } from "./skillUsed";
import { CROPS } from "features/game/types/crops";
import { COOKABLES } from "features/game/types/consumables";
import { FLOWER_SEEDS, FLOWERS } from "features/game/types/flowers";
import { getFlowerReadyAt } from "features/game/lib/flowerBedReadiness";
import { harvest } from "./harvest";
import { BUILDING_DAILY_OIL_CAPACITY } from "./supplyCookingOil";
import { getKeys } from "lib/object";
import Decimal from "decimal.js-light";
import type {
  BuildingProduct,
  GameState,
  PlacedItem,
} from "features/game/types/game";

describe("skillUse", () => {
  const dateNow = Date.now();

  it("requires Bumpkin to have a skill", () => {
    expect(() => {
      skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: {},
          },
        },
        action: { type: "skill.used", skill: "Green Thumb" },
        createdAt: dateNow,
      });
    }).toThrow("You do not have this skill");
  });

  it("requires the skill to be a power", () => {
    expect(() => {
      skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Green Thumb": 1 },
          },
        },
        action: { type: "skill.used", skill: "Green Thumb" },
        createdAt: dateNow,
      });
    }).toThrow("This skill does not have a power");
  });

  it("requires the skill to be off cooldown", () => {
    expect(() => {
      skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
            previousPowerUseAt: {
              "Instant Growth": dateNow - 1000 * 60 * 60 * 24 * 2,
            },
          },
        },
        action: { type: "skill.used", skill: "Instant Growth" },
        createdAt: dateNow,
      });
    }).toThrow("Power Skill on Cooldown");
  });

  it("requires the skill to be off cooldown if Luna's Crescent is equipped", () => {
    expect(() => {
      skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
            equipped: {
              ...INITIAL_FARM.bumpkin.equipped,
              tool: "Luna's Crescent",
            },
            previousPowerUseAt: {
              "Instant Growth": dateNow - 1000 * 60 * 60 * 24 * 1.5,
            },
          },
        },
        action: { type: "skill.used", skill: "Instant Growth" },
        createdAt: dateNow,
      });
    }).not.toThrow("Power Skill on Cooldown");
  });

  it("adds the power.useAt to the bumpkin", () => {
    const result = skillUse({
      state: {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Instant Growth": 1 },
        },
        crops: {
          1: {
            crop: {
              id: "123",
              name: "Wheat",
              plantedAt: dateNow,
            },
            createdAt: dateNow,
            x: 1,
            y: 1,
          },
        },
      },
      action: { type: "skill.used", skill: "Instant Growth" },
      createdAt: dateNow,
    });

    expect(result.bumpkin?.previousPowerUseAt).toEqual({
      "Instant Growth": dateNow,
    });
  });

  describe("useInstantGrowth", () => {
    it("throws error if no plots are available", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Growth": 1 },
            },
          },
          action: { type: "skill.used", skill: "Instant Growth" },
          createdAt: dateNow,
        }),
      ).toThrow("You don't have any plots to grow crops on");
    });

    it("requires all plots are growing to use Instant Growth", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Growth": 1 },
            },
            crops: {
              "0": {
                createdAt: dateNow,
                x: 0,
                y: 0,
              },
              "1": {
                createdAt: dateNow,
                x: 1,
                y: 1,
                crop: {
                  id: "123",
                  name: "Wheat",
                  plantedAt: dateNow - CROPS["Wheat"].harvestSeconds * 1000,
                },
              },
            },
          },
          action: { type: "skill.used", skill: "Instant Growth" },
          createdAt: dateNow,
        }),
      ).toThrow("No crops are growing");
    });

    it("activates Instant Growth", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
          },
          crops: {
            "123": {
              crop: {
                id: "456",
                name: "Kale",
                plantedAt: dateNow,
              },
              createdAt: dateNow,
              x: 1,
              y: 1,
            },
            "789": {
              crop: {
                id: "147",
                name: "Kale",
                plantedAt: dateNow,
              },
              createdAt: dateNow,
              x: 1,
              y: 1,
            },
          },
        },
        action: {
          type: "skill.used",
          skill: "Instant Growth",
        },
        createdAt: dateNow,
      });

      expect(state.crops["123"].crop).toMatchObject({
        plantedAt: dateNow,
        baseDurationMs: 0,
      });
      expect(state.crops["789"].crop).toMatchObject({
        plantedAt: dateNow,
        baseDurationMs: 0,
      });
    });

    it("doesn't activate Instant Growth if they have a different skill", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Gratification": 1 },
            },
            crops: {
              "123": {
                crop: {
                  id: "456",
                  name: "Kale",
                  plantedAt: dateNow,
                },
                createdAt: dateNow,
                x: 1,
                y: 1,
              },
              "789": {
                crop: {
                  id: "147",
                  name: "Kale",
                  plantedAt: dateNow,
                },
                createdAt: dateNow,
                x: 1,
                y: 1,
              },
            },
          },
          action: {
            type: "skill.used",
            skill: "Instant Growth",
          },
          createdAt: dateNow,
        }),
      ).toThrow("You do not have this skill");
    });

    it("sets the aoe readyAt to the currentTime for basic scarecrow", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
          },
          crops: {
            "123": {
              crop: {
                id: "456",
                name: "Kale",
                plantedAt: dateNow,
              },
              createdAt: dateNow,
              x: 1,
              y: 1,
            },
            "789": {
              crop: {
                id: "147",
                name: "Kale",
                plantedAt: dateNow,
              },
              createdAt: dateNow,
              x: 1,
              y: 1,
            },
          },
          aoe: {
            "Basic Scarecrow": {
              1: { 1: 0 },
            },
          },
        },
        action: {
          type: "skill.used",
          skill: "Instant Growth",
        },
        createdAt: dateNow,
      });

      expect(state.aoe["Basic Scarecrow"]?.[1]?.[1]).toEqual(dateNow);
    });

    it("frees the yield AOE for a legacy crop", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
          },
          inventory: {
            Kale: new Decimal(0),
          },
          crops: {
            "123": {
              crop: {
                id: "456",
                name: "Kale",
                plantedAt: dateNow,
              },
              createdAt: dateNow,
              x: 1,
              y: 0,
            },
          },
          collectibles: {
            "Sir Goldensnout": [
              {
                id: "123",
                createdAt: dateNow,
                readyAt: dateNow,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
          aoe: { "Sir Goldensnout": { 1: { 0: dateNow } } },
        },
        action: {
          type: "skill.used",
          skill: "Instant Growth",
        },
        createdAt: dateNow,
      });

      const stateAfterHarvest = harvest({
        farmId: 1,
        state,
        action: { type: "crop.harvested", index: "123" },
        createdAt: dateNow,
      });

      expect(stateAfterHarvest.inventory.Kale).toEqual(new Decimal(1.5));
    });

    it("frees the yield AOE for a windowed (speed-rate) crop", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
          },
          inventory: {
            Kale: new Decimal(0),
          },
          crops: {
            "123": {
              crop: {
                id: "456",
                name: "Kale",
                plantedAt: dateNow,
                baseDurationMs: CROPS["Kale"].harvestSeconds * 1000,
              },
              createdAt: dateNow,
              x: 1,
              y: 0,
            },
          },
          collectibles: {
            "Sir Goldensnout": [
              {
                id: "123",
                createdAt: dateNow,
                readyAt: dateNow,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
          aoe: { "Sir Goldensnout": { 1: { 0: dateNow } } },
        },
        action: {
          type: "skill.used",
          skill: "Instant Growth",
        },
        createdAt: dateNow,
      });

      const stateAfterHarvest = harvest({
        farmId: 1,
        state,
        action: { type: "crop.harvested", index: "123" },
        createdAt: dateNow,
      });

      expect(stateAfterHarvest.inventory.Kale).toEqual(new Decimal(1.5));
    });

    it("frees the yield AOE for a windowed crop that was lifted mid-grow", () => {
      const base = CROPS["Kale"].harvestSeconds * 1000;
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
          },
          inventory: {
            Kale: new Decimal(0),
          },
          crops: {
            "123": {
              crop: {
                id: "456",
                name: "Kale",
                plantedAt: dateNow,
                // Half the grow was banked by a landscaping lift.
                baseDurationMs: base / 2,
                boostedTime: base / 2,
              },
              createdAt: dateNow,
              x: 1,
              y: 0,
            },
          },
          collectibles: {
            "Sir Goldensnout": [
              {
                id: "123",
                createdAt: dateNow,
                readyAt: dateNow,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
          aoe: { "Sir Goldensnout": { 1: { 0: dateNow } } },
        },
        action: {
          type: "skill.used",
          skill: "Instant Growth",
        },
        createdAt: dateNow,
      });

      const stateAfterHarvest = harvest({
        farmId: 1,
        state,
        action: { type: "crop.harvested", index: "123" },
        createdAt: dateNow,
      });

      expect(stateAfterHarvest.inventory.Kale).toEqual(new Decimal(1.5));
    });

    it("keeps an older crop's cycle start (no cycleStartedAt) through Instant Growth", () => {
      // Planted before the tile's last bonus, so it must not pay out again just
      // because Instant Growth re-anchors plantedAt.
      const plantedAt = dateNow - 1000;
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
          },
          inventory: {
            Kale: new Decimal(0),
          },
          crops: {
            "123": {
              crop: {
                id: "456",
                name: "Kale",
                plantedAt,
                baseDurationMs: CROPS["Kale"].harvestSeconds * 1000,
              },
              createdAt: dateNow,
              x: 1,
              y: 0,
            },
          },
          collectibles: {
            "Sir Goldensnout": [
              {
                id: "123",
                createdAt: dateNow,
                readyAt: dateNow,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
          aoe: { "Sir Goldensnout": { 1: { 0: plantedAt + 1 } } },
        },
        action: {
          type: "skill.used",
          skill: "Instant Growth",
        },
        createdAt: dateNow,
      });

      expect(state.crops["123"].crop?.cycleStartedAt).toBe(plantedAt);

      const stateAfterHarvest = harvest({
        farmId: 1,
        state,
        action: { type: "crop.harvested", index: "123" },
        createdAt: dateNow,
      });

      expect(stateAfterHarvest.inventory.Kale).toEqual(new Decimal(1));
    });

    it("leaves the yield AOE of a plot it did not grow untouched", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Growth": 1 },
          },
          crops: {
            // Still growing - this is what the skill acts on.
            "123": {
              crop: {
                id: "456",
                name: "Kale",
                plantedAt: dateNow,
              },
              createdAt: dateNow,
              x: 1,
              y: 0,
            },
            // Already ready and NOT harvested yet, so its AOE cell must keep
            // its cooldown rather than being refreshed along with the others.
            "789": {
              crop: {
                id: "147",
                name: "Eggplant",
                plantedAt: dateNow - CROPS["Eggplant"].harvestSeconds * 1000,
              },
              createdAt: dateNow,
              x: 2,
              y: 0,
            },
          },
          aoe: {
            "Sir Goldensnout": {
              2: { 0: dateNow },
            },
          },
        },
        action: {
          type: "skill.used",
          skill: "Instant Growth",
        },
        createdAt: dateNow,
      });

      expect(state.aoe["Sir Goldensnout"]?.[2]?.[0]).toEqual(dateNow);
    });
  });

  describe("useTreeBlitz", () => {
    it("requires all trees to be recovering to use Tree Blitz", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Tree Blitz": 1 },
            },
            trees: {
              "123": {
                wood: {
                  choppedAt: 0,
                },
                x: 1,
                y: 1,
                createdAt: 0,
              },
            },
          },
          action: { type: "skill.used", skill: "Tree Blitz" },
          createdAt: dateNow,
        }),
      ).toThrow("No trees are recovering");
    });

    it("activates Tree Blitz", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Tree Blitz": 1 },
          },
          trees: {
            "123": {
              wood: {
                choppedAt: dateNow,
              },
              x: 1,
              y: 1,
              createdAt: dateNow,
            },
            "456": {
              wood: {
                choppedAt: dateNow,
              },
              x: 3,
              y: 1,
              createdAt: dateNow,
            },
          },
        },
        action: { type: "skill.used", skill: "Tree Blitz" },
        createdAt: dateNow,
      });

      expect(state.trees["123"].wood.choppedAt).toEqual(1);
      expect(state.trees["456"].wood.choppedAt).toEqual(1);
    });
    it("does not activate Tree Blitz when they have a different skill", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Growth": 1 },
            },
            trees: {
              "123": {
                wood: {
                  choppedAt: dateNow,
                },
                x: 1,
                y: 1,
                createdAt: dateNow,
              },
              "456": {
                wood: {
                  choppedAt: dateNow,
                },
                x: 3,
                y: 1,
                createdAt: dateNow,
              },
            },
          },
          action: { type: "skill.used", skill: "Tree Blitz" },
          createdAt: dateNow,
        }),
      ).toThrow("You do not have this skill");
    });
  });

  describe("useGreenhouseGuru", () => {
    it("throws an error if pots are empty", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Greenhouse Guru": 1 },
            },
          },
          action: { type: "skill.used", skill: "Greenhouse Guru" },
          createdAt: dateNow,
        }),
      ).toThrow("No greenhouse produce is growing");
    });

    it("activates Greenhouse Guru", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Greenhouse Guru": 1 },
          },
          greenhouse: {
            oil: 76,
            pots: {
              "1": {
                plant: {
                  name: "Olive",
                  plantedAt: 1733803854974,
                },
              },
              "2": {
                plant: {
                  name: "Olive",
                  plantedAt: 1733803856819,
                },
              },
              "3": {
                plant: {
                  name: "Olive",
                  plantedAt: 1733803855784,
                },
              },
              "4": {
                plant: {
                  name: "Olive",
                  plantedAt: 1733803857337,
                },
              },
            },
          },
        },
        action: { type: "skill.used", skill: "Greenhouse Guru" },
        createdAt: dateNow,
      });

      expect(state.greenhouse.pots[1].plant?.baseDurationMs).toEqual(0);
    });

    it("zeroes the remaining work for windowed plants (speed-rate model)", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Greenhouse Guru": 1 },
          },
          greenhouse: {
            oil: 76,
            pots: {
              "1": {
                plant: {
                  name: "Olive",
                  plantedAt: 1733803854974,
                  baseDurationMs: 158400000,
                },
              },
            },
          },
        },
        action: { type: "skill.used", skill: "Greenhouse Guru" },
        createdAt: dateNow,
      });

      // Windowed plants zero the remaining work instead of back-dating
      // plantedAt (which would re-price the grow against past boost windows).
      expect(state.greenhouse.pots[1].plant?.baseDurationMs).toEqual(0);
      expect(state.greenhouse.pots[1].plant?.plantedAt).toEqual(1733803854974);
    });
  });

  describe("usePetalBlessed", () => {
    it("scales the Petal Blessed cooldown by rank", () => {
      const HOUR = 1000 * 60 * 60;
      const useAt = (rank: number, previous: number) =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Petal Blessed": rank },
              previousPowerUseAt: { "Petal Blessed": previous },
            },
            flowers: {
              discovered: {},
              flowerBeds: {
                "123": {
                  x: 1,
                  y: -10,
                  createdAt: 1715650356584,
                  flower: {
                    plantedAt: dateNow,
                    name: "Yellow Carnation",
                  },
                },
              },
            },
          },
          action: { type: "skill.used", skill: "Petal Blessed" },
          createdAt: dateNow,
        });

      // rank 1 -> 96h
      expect(() => useAt(1, dateNow - 95 * HOUR)).toThrow(
        "Power Skill on Cooldown",
      );
      expect(() => useAt(1, dateNow - 97 * HOUR)).not.toThrow();
      // rank 2 -> 84h
      expect(() => useAt(2, dateNow - 83 * HOUR)).toThrow(
        "Power Skill on Cooldown",
      );
      expect(() => useAt(2, dateNow - 85 * HOUR)).not.toThrow();
      // rank 3 -> 72h
      expect(() => useAt(3, dateNow - 71 * HOUR)).toThrow(
        "Power Skill on Cooldown",
      );
      expect(() => useAt(3, dateNow - 73 * HOUR)).not.toThrow();
    });

    it("throws an error when flower beds are empty", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Petal Blessed": 1 },
            },
            flowers: {
              discovered: {},
              flowerBeds: {},
            },
          },
          action: { type: "skill.used", skill: "Petal Blessed" },
          createdAt: dateNow,
        }),
      ).toThrow("No flowers are growing in flower beds");
    });

    it("activates Petal Blessed", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Petal Blessed": 1 },
          },
          flowers: {
            flowerBeds: {
              "123": {
                x: 1,
                createdAt: 1715650356584,
                y: -10,
                flower: {
                  plantedAt: 1733412398960,
                  name: "Yellow Carnation",
                },
              },
              "456": {
                x: 1,
                createdAt: 1715650403667,
                y: -9,
                flower: {
                  plantedAt: 1733412401734,
                  name: "Yellow Carnation",
                },
              },
              "789": {
                x: 1,
                createdAt: 1715649513672,
                y: -11,
                flower: {
                  plantedAt: 1733412395200,
                  name: "Yellow Carnation",
                },
              },
            },
            discovered: {},
          },
        },
        action: { type: "skill.used", skill: "Petal Blessed" },
        createdAt: dateNow,
      });

      // Instantly grown: re-anchored to now with no work left.
      const expectedTime = dateNow;

      expect(state.flowers.flowerBeds["123"].flower?.plantedAt).toEqual(
        expectedTime,
      );
      expect(state.flowers.flowerBeds["456"].flower?.plantedAt).toEqual(
        expectedTime,
      );
      expect(state.flowers.flowerBeds["789"].flower?.plantedAt).toEqual(
        expectedTime,
      );
    });

    it("makes windowed flowers ready at the use instant, even with a grow-time debuff", () => {
      // Yellow Carnation (Sunpetal Seed) base = 24h. Flowery Abode's +50%
      // growth-time debuff is baked into `baseDurationMs` at plant, so a
      // windowed flower's duration can EXCEED the base grow time — back-dating
      // `plantedAt` by the base time (the legacy fix-up) leaves the debuff
      // excess still on the clock.
      const growTimeMs =
        FLOWER_SEEDS[FLOWERS["Yellow Carnation"].seed].plantSeconds * 1000;

      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Petal Blessed": 1 },
          },
          flowers: {
            flowerBeds: {
              debuffed: {
                x: 1,
                y: -10,
                createdAt: 0,
                flower: {
                  name: "Yellow Carnation",
                  plantedAt: dateNow - 60 * 60 * 1000,
                  baseDurationMs: growTimeMs * 1.5,
                },
              },
              plain: {
                x: 1,
                y: -9,
                createdAt: 0,
                flower: {
                  name: "Yellow Carnation",
                  plantedAt: dateNow - 60 * 60 * 1000,
                  baseDurationMs: growTimeMs,
                },
              },
            },
            discovered: {},
          },
        },
        action: { type: "skill.used", skill: "Petal Blessed" },
        createdAt: dateNow,
      });

      // Ready exactly at the use instant (mirrors the legacy branch's
      // `plantedAt + growTime === createdAt`, so beehives credit honey up to now).
      const debuffed = state.flowers.flowerBeds["debuffed"].flower;
      const plain = state.flowers.flowerBeds["plain"].flower;
      expect(getFlowerReadyAt(debuffed!, state)).toEqual(dateNow);
      expect(getFlowerReadyAt(plain!, state)).toEqual(dateNow);
    });

    it("updates the beehives after a flower is instagrown", () => {
      const now = Date.now();
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Petal Blessed": 1 },
          },
          flowers: {
            flowerBeds: {
              "123": {
                x: 1,
                createdAt: 1715650356584,
                y: -10,
                flower: {
                  plantedAt: 1733412398960,
                  name: "Yellow Carnation",
                },
              },
              "456": {
                x: 1,
                createdAt: 1715650403667,
                y: -9,
                flower: {
                  plantedAt: 1733412401734,
                  name: "Yellow Carnation",
                },
              },
              "789": {
                x: 1,
                createdAt: 1715649513672,
                y: -11,
                flower: {
                  plantedAt: 1733412395200,
                  name: "Yellow Carnation",
                },
              },
            },
            discovered: {},
          },
          beehives: {
            "123": {
              swarm: false,
              honey: {
                updatedAt: 0,
                produced: 0,
              },
              flowers: [
                {
                  id: "123",
                  attachedAt: now,
                  attachedUntil: now + 1000 * 60 * 60 * 24,
                },
              ],
              x: 0,
              y: 0,
            },
            456: {
              swarm: false,
              honey: {
                updatedAt: 0,
                produced: 0,
              },
              flowers: [
                {
                  id: "456",
                  attachedAt: now,
                  attachedUntil: now + 1000 * 60 * 60 * 24,
                },
              ],
              x: 0,
              y: 0,
            },
            789: {
              swarm: false,
              honey: {
                updatedAt: 0,
                produced: 0,
              },
              flowers: [
                {
                  id: "789",
                  attachedAt: now,
                  attachedUntil: now + 1000 * 60 * 60 * 24,
                },
              ],
              x: 0,
              y: 0,
            },
          },
        },
        action: { type: "skill.used", skill: "Petal Blessed" },
        createdAt: dateNow,
      });

      // Instantly grown: re-anchored to now with no work left.
      const expectedTime = dateNow;

      expect(state.flowers.flowerBeds["123"].flower?.plantedAt).toEqual(
        expectedTime,
      );
      expect(state.flowers.flowerBeds["456"].flower?.plantedAt).toEqual(
        expectedTime,
      );
      expect(state.flowers.flowerBeds["789"].flower?.plantedAt).toEqual(
        expectedTime,
      );

      expect(state.beehives["123"].flowers).toEqual([]);
      expect(state.beehives["456"].flowers).toEqual([]);
      expect(state.beehives["789"].flowers).toEqual([]);
    });

    it("does not update the beehives if the flower beds are not active", () => {
      const now = Date.now();
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Petal Blessed": 1 },
          },
          flowers: {
            flowerBeds: {
              "123": {
                x: 1,
                createdAt: now,
                y: -10,
                flower: {
                  plantedAt: now,
                  name: "Yellow Carnation",
                },
              },
              "456": {
                x: 1,
                createdAt: now,
                y: -9,
                flower: {
                  plantedAt: now,
                  name: "Yellow Carnation",
                },
              },
              "789": {
                createdAt: now,
                flower: {
                  plantedAt: now,
                  name: "Yellow Carnation",
                },
              },
            },
            discovered: {},
          },
          beehives: {
            "123": {
              swarm: false,
              honey: {
                updatedAt: 0,
                produced: 0,
              },
              flowers: [
                {
                  id: "123",
                  attachedAt: now,
                  attachedUntil: now + 1000 * 60 * 60 * 24,
                },
              ],
              x: 0,
              y: 0,
            },
            456: {
              swarm: false,
              honey: {
                updatedAt: 0,
                produced: 0,
              },
              flowers: [
                {
                  id: "456",
                  attachedAt: now,
                  attachedUntil: now + 1000 * 60 * 60 * 24,
                },
              ],
              x: 0,
              y: 0,
            },
            789: {
              swarm: false,
              honey: {
                updatedAt: 0,
                produced: 0,
              },
              flowers: [
                {
                  id: "789",
                  attachedAt: now,
                  attachedUntil: now + 1000 * 60 * 60 * 24,
                },
              ],
              x: 0,
              y: 0,
            },
          },
        },
        action: { type: "skill.used", skill: "Petal Blessed" },
        createdAt: dateNow,
      });

      // Instantly grown: re-anchored to now with no work left.
      const expectedTime = dateNow;

      expect(state.flowers.flowerBeds["123"].flower?.plantedAt).toEqual(
        expectedTime,
      );
      expect(state.flowers.flowerBeds["456"].flower?.plantedAt).toEqual(
        expectedTime,
      );
      expect(state.flowers.flowerBeds["789"].flower?.plantedAt).toEqual(now);
    });
  });

  describe("useGreaseLightning", () => {
    it("activates Grease Lightning", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Grease Lightning": 1 },
          },
          oilReserves: {
            "123": {
              createdAt: 1718896710652,
              oil: {
                drilledAt: dateNow - 1000 * 60,
              },
              x: 10,
              y: -1,
              drilled: 147,
            },
            "456": {
              createdAt: 1715647670891,
              oil: {
                drilledAt: 1733773070329,
              },
              x: 8,
              y: -1,
              drilled: 189,
            },
            "789": {
              createdAt: 1716767207652,
              oil: {
                drilledAt: dateNow - 1000 * 60,
              },
              x: 6,
              y: -1,
              drilled: 174,
            },
          },
        },
        action: { type: "skill.used", skill: "Grease Lightning" },
        createdAt: dateNow,
      });

      expect(state.oilReserves["123"].oil.drilledAt).toEqual(1);
      expect(state.oilReserves["456"].oil.drilledAt).toEqual(1);
      expect(state.oilReserves["789"].oil.drilledAt).toEqual(1);
    });

    it("zeroes baseDurationMs for a windowed reserve (instant recovery)", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Grease Lightning": 1 },
          },
          oilReserves: {
            "123": {
              createdAt: dateNow,
              oil: {
                drilledAt: dateNow - 1000 * 60,
                baseDurationMs: 20 * 60 * 60 * 1000,
              },
              x: 10,
              y: -1,
              drilled: 5,
            },
          },
        },
        action: { type: "skill.used", skill: "Grease Lightning" },
        createdAt: dateNow,
      });

      expect(state.oilReserves["123"].oil.drilledAt).toEqual(1);
      expect(state.oilReserves["123"].oil.baseDurationMs).toEqual(0);
    });
  });

  describe("useInstantGratification", () => {
    it("throws an error if all cooking buildings are not cooking", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Gratification": 1 },
            },
            buildings: {
              "Fire Pit": [
                {
                  id: "123",
                  createdAt: dateNow,
                  coordinates: {
                    x: -4,
                    y: -8,
                  },
                  readyAt: 0,
                  oil: 0,
                },
              ],
              "Smoothie Shack": [
                {
                  id: "456",
                  createdAt: dateNow,
                  coordinates: {
                    x: -7,
                    y: -8,
                  },
                  readyAt: 0,
                  oil: 0,
                },
              ],
            },
          },
          action: { type: "skill.used", skill: "Instant Gratification" },
          createdAt: dateNow,
        }),
      ).toThrow("No buildings are cooking");
    });

    it("completes all recipes that are currently cooking", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Gratification": 1 },
          },
          buildings: {
            "Fire Pit": [
              {
                coordinates: {
                  x: -4,
                  y: -8,
                },
                readyAt: 1718582635573,
                createdAt: 0,
                id: "2c7826e2",
                oil: 1.36458333333333,
                crafting: [
                  {
                    name: "Antipasto",
                    boost: {
                      Oil: 0.125,
                    },
                    readyAt: dateNow + 5000,
                  },
                ],
              },
            ],
            "Smoothie Shack": [
              {
                id: "cf3cf862",
                createdAt: 1725322118500,
                coordinates: {
                  x: -7,
                  y: -8,
                },
                readyAt: 1725322118500,
                oil: 13.25,
                crafting: [
                  {
                    name: "Grape Juice",
                    boost: {
                      Oil: 1,
                    },
                    readyAt: dateNow + 6000,
                  },
                ],
              },
            ],
          },
        },
        action: { type: "skill.used", skill: "Instant Gratification" },
        createdAt: dateNow,
      });

      const firePitRecipe = state.buildings?.["Fire Pit"]?.[0]?.crafting?.[0];
      const smoothieShackRecipe =
        state.buildings?.["Smoothie Shack"]?.[0].crafting?.[0];

      expect(firePitRecipe?.readyAt).toEqual(dateNow);
      expect(smoothieShackRecipe?.readyAt).toEqual(dateNow);
    });

    it.each(getKeys(BUILDING_DAILY_OIL_CAPACITY))(
      "only completes the current windowed recipe in %s",
      (buildingName) => {
        const HOUR = 60 * 60 * 1000;
        const now = dateNow;
        const name = getKeys(COOKABLES).find(
          (name) => COOKABLES[name].building === buildingName,
        )!;
        const game = {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Gratification": 1 },
          },
          buildings: {
            [buildingName]: [
              {
                id: "1",
                coordinates: { x: 0, y: 0 },
                createdAt: 0,
                readyAt: 0,
                crafting: [
                  {
                    id: "head",
                    name,
                    startedAt: now - 10 * HOUR,
                    baseDurationMs: 12 * HOUR,
                    readyAt: now + 2 * HOUR,
                  },
                  {
                    id: "tail1",
                    name,
                    baseDurationMs: 2 * HOUR,
                    readyAt: now + 4 * HOUR,
                  },
                  {
                    id: "tail2",
                    name,
                    baseDurationMs: 2 * HOUR,
                    readyAt: now + 6 * HOUR,
                  },
                ],
              },
            ],
          },
        };
        const state = skillUse({
          state: game,
          action: { type: "skill.used", skill: "Instant Gratification" },
          createdAt: now,
        });
        const queue = state.buildings[buildingName]![0].crafting!;
        expect(queue.map((recipe) => recipe.readyAt)).toEqual([
          now,
          now + 2 * HOUR,
          now + 4 * HOUR,
        ]);
        expect(queue[0].startedAt).toBe(now);
        expect(queue[0].baseDurationMs).toBe(0);
      },
    );

    // The recipe cooking is CHAINED here (no `startedAt` of its own) behind a finished,
    // uncollected recipe. Zeroing its work without anchoring it would derive it as ready
    // at its predecessor's ready time, hours ago, and hand over the recipe behind it.
    it("completes a chained recipe without freeing the recipes queued behind it", () => {
      const HOUR = 60 * 60 * 1000;
      const now = dateNow;
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Gratification": 1 },
          },
          buildings: {
            "Fire Pit": [
              {
                id: "1",
                coordinates: { x: 0, y: 0 },
                createdAt: 0,
                readyAt: 0,
                crafting: [
                  {
                    id: "done",
                    name: "Boiled Eggs",
                    startedAt: now - 7 * HOUR,
                    baseDurationMs: 4 * HOUR,
                    readyAt: now - 3 * HOUR,
                  },
                  {
                    id: "cooking",
                    name: "Boiled Eggs",
                    baseDurationMs: 5 * HOUR,
                    readyAt: now + 2 * HOUR,
                  },
                  {
                    id: "queued",
                    name: "Boiled Eggs",
                    baseDurationMs: 2 * HOUR,
                    readyAt: now + 4 * HOUR,
                  },
                ],
              },
            ],
          },
        },
        action: { type: "skill.used", skill: "Instant Gratification" },
        createdAt: now,
      });

      const queue = state.buildings["Fire Pit"]![0].crafting!;
      expect(queue.map((recipe) => recipe.readyAt)).toEqual([
        now - 3 * HOUR,
        now,
        now + 2 * HOUR,
      ]);
      expect(queue[1].startedAt).toBe(now);
    });

    it("keeps the boosted duration of queued recipes under an active Gourmet Hourglass", () => {
      const HOUR = 60 * 60 * 1000;
      const now = dateNow;
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Gratification": 1 },
          },
          collectibles: {
            ...INITIAL_FARM.collectibles,
            "Gourmet Hourglass": [
              {
                id: "1",
                coordinates: { x: 1, y: 1 },
                createdAt: now - 1 * HOUR,
                readyAt: now - 1 * HOUR,
              },
            ],
          },
          buildings: {
            "Fire Pit": [
              {
                id: "1",
                coordinates: { x: 0, y: 0 },
                createdAt: 0,
                readyAt: 0,
                crafting: [
                  {
                    id: "head",
                    name: "Boiled Eggs",
                    startedAt: now - 10 * HOUR,
                    baseDurationMs: 12 * HOUR,
                    readyAt: now + 2 * HOUR,
                  },
                  {
                    id: "tail1",
                    name: "Boiled Eggs",
                    baseDurationMs: 2 * HOUR,
                    readyAt: now + 4 * HOUR,
                  },
                  {
                    id: "tail2",
                    name: "Boiled Eggs",
                    baseDurationMs: 2 * HOUR,
                    readyAt: now + 6 * HOUR,
                  },
                ],
              },
            ],
          },
        },
        action: { type: "skill.used", skill: "Instant Gratification" },
        createdAt: now,
      });

      const queue = state.buildings["Fire Pit"]![0].crafting!;
      // 2x hourglass: each 2h recipe takes 1h of wall-clock time.
      expect(queue.map((recipe) => recipe.readyAt)).toEqual([
        now,
        now + 1 * HOUR,
        now + 2 * HOUR,
      ]);
    });

    // Same stale-cache trap as the gem speed-up: a recipe that has actually finished
    // but whose cached `readyAt` still points into the future was treated as
    // upcoming, restarted as the new head - and the recipe the player just spent the
    // skill on ended up chained behind it instead of being ready.
    it("does not restart a finished recipe whose cached readyAt is stale", () => {
      const now = dateNow;
      const HOUR = 60 * 60 * 1000;

      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Gratification": 1 },
          },
          collectibles: {
            ...INITIAL_FARM.collectibles,
            "Gourmet Hourglass": [
              {
                id: "1",
                coordinates: { x: 1, y: 1 },
                createdAt: now - 2 * HOUR,
                readyAt: now - 2 * HOUR,
              },
            ],
          },
          buildings: {
            "Fire Pit": [
              {
                id: "1",
                coordinates: { x: 0, y: 0 },
                createdAt: 0,
                readyAt: 0,
                crafting: [
                  // 4h of work at 2x: finished exactly now, but the cache was
                  // written before the hourglass went down.
                  {
                    id: "head",
                    name: "Boiled Eggs",
                    startedAt: now - 2 * HOUR,
                    baseDurationMs: 4 * HOUR,
                    readyAt: now + 2 * HOUR,
                  },
                  // The one still cooking - this is what the skill completes.
                  {
                    id: "tail",
                    name: "Mashed Potato",
                    baseDurationMs: 2 * HOUR,
                    readyAt: now + 4 * HOUR,
                  },
                ],
              },
            ],
          },
        },
        action: { type: "skill.used", skill: "Instant Gratification" },
        createdAt: now,
      });

      const queue = state.buildings["Fire Pit"]?.[0].crafting ?? [];

      expect(queue).toHaveLength(2);
      expect(queue[0].startedAt).toEqual(now - 2 * HOUR);
      expect(queue[0].readyAt).toEqual(now);
      // The recipe the skill was spent on is ready, not queued behind a restart.
      expect(queue[1].readyAt).toEqual(now);
    });

    it("updates all the recipes readyAt times correctly", () => {
      const now = Date.now();
      const POTATO_TIME = COOKABLES["Mashed Potato"].cookingSeconds * 1000;
      const RHUBARB_TIME = COOKABLES["Rhubarb Tart"].cookingSeconds * 1000;

      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Gratification": 1 },
          },
          buildings: {
            "Fire Pit": [
              {
                id: "123",
                coordinates: { x: 0, y: 0 },
                createdAt: 0,
                readyAt: 0,
                crafting: [
                  {
                    name: "Mashed Potato",
                    readyAt: now,
                  },
                  {
                    name: "Rhubarb Tart",
                    readyAt: now + RHUBARB_TIME,
                  },
                  {
                    name: "Rhubarb Tart",
                    readyAt: now + RHUBARB_TIME * 2,
                  },
                  {
                    name: "Mashed Potato",
                    readyAt: now + RHUBARB_TIME * 2 + POTATO_TIME,
                  },
                ],
              },
            ],
          },
        },
        createdAt: now,
        action: {
          type: "skill.used",
          skill: "Instant Gratification",
        },
      });

      const building = state.buildings["Fire Pit"]?.[0];
      const queue = building?.crafting;

      // Finished recipe
      expect(queue?.[0].readyAt).toBe(now);
      // Instant Gratification
      expect(queue?.[1].readyAt).toBe(now);
      // Upcoming recipes
      expect(queue?.[2].readyAt).toBeCloseTo(now + RHUBARB_TIME);
      expect(queue?.[3].readyAt).toBeCloseTo(now + RHUBARB_TIME + POTATO_TIME);
    });
  });

  describe("useBarnyardRouse", () => {
    it("doesn't activate Barnyard Rouse if the animals are not asleep", () => {
      expect(() =>
        skillUse({
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Barnyard Rouse": 1 },
            },
            henHouse: {
              level: 1,
              animals: {
                "123": {
                  id: "123",
                  type: "Chicken",
                  state: "idle",
                  createdAt: dateNow,
                  awakeAt: dateNow - 1000 * 60 * 60 * 24,
                  experience: 120,
                  asleepAt: 0,
                  lovedAt: 0,
                  item: "Petting Hand",
                },
                "456": {
                  id: "456",
                  type: "Chicken",
                  state: "idle",
                  createdAt: dateNow,
                  awakeAt: dateNow - 1000 * 60 * 60 * 24,
                  experience: 120,
                  asleepAt: 0,
                  lovedAt: 0,
                  item: "Petting Hand",
                },
              },
            },
          },
          action: { type: "skill.used", skill: "Barnyard Rouse" },
          createdAt: dateNow,
        }),
      ).toThrow("All your animals are not asleep");
    });

    it("activates Barnyard Rouse", () => {
      const state = skillUse({
        state: {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Barnyard Rouse": 1 },
          },
          henHouse: {
            level: 1,
            animals: {
              "123": {
                id: "123",
                type: "Chicken",
                state: "idle",
                createdAt: dateNow,
                awakeAt: dateNow + 1000 * 60 * 60 * 24,
                experience: 120,
                asleepAt: dateNow,
                lovedAt: 0,
                item: "Petting Hand",
              },
            },
          },
        },
        action: { type: "skill.used", skill: "Barnyard Rouse" },
        createdAt: dateNow,
      });
      expect(state.henHouse.animals["123"].awakeAt).toEqual(dateNow);
      // Stays on the speed-rate model: it fell asleep just now, so no work.
      expect(state.henHouse.animals["123"].baseDurationMs).toEqual(0);
    });
  });

  describe("getSkillCooldown", () => {
    const HOUR = 1000 * 60 * 60;

    it("returns the passed cooldown unchanged when no skillName is provided", () => {
      expect(
        getSkillCooldown({
          cooldown: HOUR * 24,
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: {},
            },
          },
        }),
      ).toEqual(HOUR * 24);
    });

    it("returns the rank 1 cooldown (72h) for Instant Growth at rank 1", () => {
      expect(
        getSkillCooldown({
          cooldown: 0,
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Growth": 1 },
            },
          },
          skillName: "Instant Growth",
        }),
      ).toEqual(HOUR * 72);
    });

    it("returns the rank 2 cooldown (60h) for Instant Growth at rank 2", () => {
      expect(
        getSkillCooldown({
          cooldown: 0,
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Growth": 2 },
            },
          },
          skillName: "Instant Growth",
        }),
      ).toEqual(HOUR * 60);
    });

    it("returns the rank 3 cooldown (48h) for Instant Growth at rank 3", () => {
      expect(
        getSkillCooldown({
          cooldown: 0,
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Growth": 3 },
            },
          },
          skillName: "Instant Growth",
        }),
      ).toEqual(HOUR * 48);
    });

    it("returns the rank 1 cooldown (24h) for Tree Blitz at rank 1", () => {
      expect(
        getSkillCooldown({
          cooldown: 0,
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Tree Blitz": 1 },
            },
          },
          skillName: "Tree Blitz",
        }),
      ).toEqual(HOUR * 24);
    });

    it("returns the rank 2 cooldown (18h) for Tree Blitz at rank 2", () => {
      expect(
        getSkillCooldown({
          cooldown: 0,
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Tree Blitz": 2 },
            },
          },
          skillName: "Tree Blitz",
        }),
      ).toEqual(HOUR * 18);
    });

    it("returns the rank 3 cooldown (12h) for Tree Blitz at rank 3", () => {
      expect(
        getSkillCooldown({
          cooldown: 0,
          state: {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Tree Blitz": 3 },
            },
          },
          skillName: "Tree Blitz",
        }),
      ).toEqual(HOUR * 12);
    });

    it("scales Instant Gratification cooldown per rank (96h/84h/72h)", () => {
      const state = (rank: number) => ({
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Instant Gratification": rank },
        },
      });

      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(1),
          skillName: "Instant Gratification",
        }),
      ).toEqual(HOUR * 96);
      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(2),
          skillName: "Instant Gratification",
        }),
      ).toEqual(HOUR * 84);
      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(3),
          skillName: "Instant Gratification",
        }),
      ).toEqual(HOUR * 72);
    });

    it("scales Greenhouse Guru cooldown per rank (96h/84h/72h)", () => {
      const state = (rank: number) => ({
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Greenhouse Guru": rank },
        },
      });

      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(1),
          skillName: "Greenhouse Guru",
        }),
      ).toEqual(HOUR * 96);
      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(2),
          skillName: "Greenhouse Guru",
        }),
      ).toEqual(HOUR * 84);
      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(3),
          skillName: "Greenhouse Guru",
        }),
      ).toEqual(HOUR * 72);
    });

    it("scales Grease Lightning cooldown per rank (96h/84h/72h)", () => {
      const state = (rank: number) => ({
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Grease Lightning": rank },
        },
      });

      // Rank 1 reproduces the pre-upgrade 96h cooldown.
      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(1),
          skillName: "Grease Lightning",
        }),
      ).toEqual(HOUR * 96);
      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(2),
          skillName: "Grease Lightning",
        }),
      ).toEqual(HOUR * 84);
      expect(
        getSkillCooldown({
          cooldown: HOUR * 96,
          state: state(3),
          skillName: "Grease Lightning",
        }),
      ).toEqual(HOUR * 72);
    });
  });
});

describe("Ascension Staff", () => {
  const dateNow = Date.now();
  const HOUR = 1000 * 60 * 60;

  const withStaff = (skills = {}) => ({
    ...INITIAL_FARM,
    bumpkin: {
      ...INITIAL_FARM.bumpkin,
      skills,
      equipped: {
        ...INITIAL_FARM.bumpkin.equipped,
        tool: "Ascension Staff" as const,
      },
    },
  });

  it("cuts a Power Skill cooldown by 10%", () => {
    expect(
      getSkillCooldown({ cooldown: 24 * HOUR, state: withStaff() }),
    ).toEqual(21.6 * HOUR);
  });

  it("cuts a rank-scaled cooldown by 10%", () => {
    // Instant Growth rank 1: 72h -> 64.8h.
    expect(
      getSkillCooldown({
        cooldown: 72 * HOUR,
        state: withStaff({ "Instant Growth": 1 }),
        skillName: "Instant Growth",
      }),
    ).toEqual(64.8 * HOUR);
  });

  it("lets a Power Skill be used once the shorter cooldown is over", () => {
    const state = withStaff({ "Instant Growth": 1 });

    expect(() =>
      skillUse({
        state: {
          ...state,
          bumpkin: {
            ...state.bumpkin,
            previousPowerUseAt: { "Instant Growth": dateNow - 66 * HOUR },
          },
          crops: {
            1: {
              crop: { id: "123", name: "Wheat", plantedAt: dateNow },
              createdAt: dateNow,
              x: 1,
              y: 1,
            },
          },
        },
        action: { type: "skill.used", skill: "Instant Growth" },
        createdAt: dateNow,
      }),
    ).not.toThrow();
  });

  const useInstantGrowth = (
    state: typeof INITIAL_FARM,
    hoursSinceLastUse: number,
  ) =>
    skillUse({
      state: {
        ...state,
        bumpkin: {
          ...state.bumpkin,
          previousPowerUseAt: {
            "Instant Growth": dateNow - hoursSinceLastUse * HOUR,
          },
        },
        crops: {
          1: {
            crop: { id: "123", name: "Wheat", plantedAt: dateNow },
            createdAt: dateNow,
            x: 1,
            y: 1,
          },
        },
      },
      action: { type: "skill.used", skill: "Instant Growth" },
      createdAt: dateNow,
    });

  it("records the Ascension Staff when it shortened the cooldown", () => {
    const state = useInstantGrowth(withStaff({ "Instant Growth": 1 }), 66);

    expect(state.boostsUsedAt?.["Ascension Staff"]).toEqual(dateNow);
  });

  it("does not record the Ascension Staff when the cooldown was already over", () => {
    const state = useInstantGrowth(withStaff({ "Instant Growth": 1 }), 80);

    expect(state.boostsUsedAt?.["Ascension Staff"]).toBeUndefined();
  });

  it("records Luna's Crescent when it shortened the cooldown", () => {
    const state = useInstantGrowth(
      {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Instant Growth": 1 },
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            tool: "Luna's Crescent" as const,
          },
        },
      },
      40,
    );

    expect(state.boostsUsedAt?.["Luna's Crescent"]).toEqual(dateNow);
  });

  it("stacks with Luna's Crescent worn by a farmhand", () => {
    // 72h x 0.5 (Luna's Crescent) x 0.9 (Ascension Staff) = 32.4h.
    const state = {
      ...withStaff({ "Instant Growth": 1 }),
      farmHands: {
        bumpkins: {
          "1": {
            equipped: {
              ...INITIAL_FARM.bumpkin.equipped,
              tool: "Luna's Crescent" as const,
            },
          },
        },
      },
    };

    expect(
      getSkillCooldown({
        cooldown: 72 * HOUR,
        state,
        skillName: "Instant Growth",
      }),
    ).toEqual(32.4 * HOUR);
  });
});

describe("Instant Gratification (oil by the clock)", () => {
  const HOUR = 60 * 60 * 1000;
  const T0 = Date.now();

  const lazy = (fields: Partial<BuildingProduct>): BuildingProduct => ({
    name: "Fermented Fish",
    oilBoost: 0.4,
    readyAt: 0,
    ...fields,
  });

  const deliFarm = (base: GameState, deli: Partial<PlacedItem>): GameState => ({
    ...base,
    buildings: {
      Deli: [
        {
          id: "1",
          coordinates: { x: 0, y: 0 },
          createdAt: 0,
          readyAt: 0,
          oil: 20,
          oilSettledAt: T0,
          ...deli,
        },
      ],
    },
  });

  it("burns the oil the rest of the recipe would have used", () => {
    const state = skillUse({
      state: deliFarm(
        {
          ...INITIAL_FARM,
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Instant Gratification": 1 },
          },
        },
        {
          crafting: [
            lazy({ startedAt: T0, baseDurationMs: 10 * HOUR }),
            lazy({ baseDurationMs: 10 * HOUR }),
          ],
        },
      ),
      action: { type: "skill.used", skill: "Instant Gratification" },
      createdAt: T0 + HOUR,
    });

    const deli = state.buildings.Deli?.[0];
    // The head takes 6h on oil (5 oil): 1h cooked, 5h skipped, all of it paid.
    expect(deli?.oil).toBeCloseTo(15);
    expect(deli?.crafting?.[0].readyAt).toEqual(T0 + HOUR);
    expect(deli?.crafting?.[1].readyAt).toEqual(T0 + 7 * HOUR);
  });

  it("cannot be used when the only cooking building is lifted", () => {
    expect(() =>
      skillUse({
        state: deliFarm(
          {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Gratification": 1 },
            },
          },
          {
            coordinates: undefined,
            removedAt: T0,
            crafting: [lazy({ startedAt: T0, baseDurationMs: 10 * HOUR })],
          },
        ),
        action: { type: "skill.used", skill: "Instant Gratification" },
        createdAt: T0 + HOUR,
      }),
    ).toThrow(/No buildings are cooking/);
  });

  it("cannot be used when the queue is empty", () => {
    expect(() =>
      skillUse({
        state: deliFarm(
          {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Gratification": 1 },
            },
          },
          { crafting: [] },
        ),
        action: { type: "skill.used", skill: "Instant Gratification" },
        createdAt: T0 + HOUR,
      }),
    ).toThrow(/No buildings are cooking/);
  });

  it("cannot be used when every queued recipe has finished", () => {
    expect(() =>
      skillUse({
        state: deliFarm(
          {
            ...INITIAL_FARM,
            bumpkin: {
              ...INITIAL_FARM.bumpkin,
              skills: { "Instant Gratification": 1 },
            },
          },
          // Finished an hour in; the cached `readyAt` is stale on purpose, so
          // only the derived readiness says it is done.
          {
            crafting: [
              lazy({
                startedAt: T0,
                baseDurationMs: HOUR,
                readyAt: T0 + 10 * HOUR,
              }),
            ],
          },
        ),
        action: { type: "skill.used", skill: "Instant Gratification" },
        createdAt: T0 + 2 * HOUR,
      }),
    ).toThrow(/No buildings are cooking/);
  });

  it("leaves a lifted building alone", () => {
    const lifted = deliFarm(
      {
        ...INITIAL_FARM,
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Instant Gratification": 1 },
        },
      },
      {
        coordinates: undefined,
        removedAt: T0,
        crafting: [lazy({ startedAt: T0, baseDurationMs: 10 * HOUR })],
      },
    );
    const state = skillUse({
      state: {
        ...lifted,
        buildings: {
          ...lifted.buildings,
          "Fire Pit": [
            {
              id: "fp",
              coordinates: { x: 4, y: 4 },
              createdAt: 0,
              readyAt: 0,
              crafting: [{ name: "Boiled Eggs", readyAt: T0 + 10 * HOUR }],
            },
          ],
        },
      },
      action: { type: "skill.used", skill: "Instant Gratification" },
      createdAt: T0 + HOUR,
    });

    expect(state.buildings.Deli?.[0]).toEqual(lifted.buildings.Deli?.[0]);
  });
});
