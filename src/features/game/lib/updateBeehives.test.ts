import { describe, expect, it } from "vite-plus/test";
import { FLOWER_SEEDS } from "../types/flowers";
import type {
  Beehive,
  Beehives,
  FlowerBed,
  FlowerBeds,
  GameState,
} from "../types/game";
import { INITIAL_BUMPKIN, TEST_FARM } from "features/game/lib/constants";
import {
  DEFAULT_HONEY_PRODUCTION_TIME,
  refreshBeehivesOnRateChange,
  updateBeehives,
} from "./updateBeehives";
import { getFlowerReadyAt } from "./flowerBedReadiness";

describe("updateBeehives", () => {
  const now = Date.now();

  const FLOWER_GROW_TIME = FLOWER_SEEDS["Sunpetal Seed"].plantSeconds * 1000;

  const DEFAULT_FLOWER_BED: FlowerBed = {
    createdAt: now,
    x: 0,
    y: 0,

    flower: {
      name: "Red Pansy",
      plantedAt: now,
    },
  };

  const DEFAULT_BEEHIVE: Beehive = {
    x: 3,
    y: 3,

    swarm: false,
    honey: { updatedAt: now, produced: 0 },
    flowers: [],
  };

  it("does not update beehives if none are placed", () => {
    const beehives = {};
    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives },
      createdAt: now,
    });
    expect(updatedBeehives).toEqual({});
  });

  it("does not update beehives if there are no flowers growing", () => {
    const beehives: Beehives = {
      "1": {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [],
      },
    };
    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives },
      createdAt: now,
    });

    expect(updatedBeehives).toEqual(beehives);
  });

  it("attaches a flower to an unattached beehive", () => {
    const beehives: Beehives = {
      "1": {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = { "1": DEFAULT_FLOWER_BED };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives).toMatchObject({
      "1": {
        flowers: [
          {
            id: "1",
          },
        ],
      },
    });
  });

  it("attaches two flowers to two beehives", () => {
    const beehives: Beehives = {
      "1": {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [],
      },
      "2": {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = {
      "1": DEFAULT_FLOWER_BED,
      "2": DEFAULT_FLOWER_BED,
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(Object.values(updatedBeehives)[0].flowers.length).toEqual(1);
    expect(Object.values(updatedBeehives)[1].flowers.length).toEqual(1);
  });

  it("doesn't attach a flower that finished growing while the hive was busy", () => {
    const flowerId1 = "123";
    const flowerId2 = "456";
    const beehiveId = "abc";
    const fiveMinutes = 5 * 60 * 1000;
    const twoMinutes = 2 * 60 * 1000;

    const flower1PlantedAt = now - FLOWER_GROW_TIME + fiveMinutes;
    const flower2PlantedAt = now - FLOWER_GROW_TIME + twoMinutes;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: flower1PlantedAt,
        },
      },
      [flowerId2]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: flower2PlantedAt,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    // Flower 123 has 5m left and takes the hive until now + 5m. Flower 456 is
    // ready at now + 2m, before the hive frees up, so it isn't attached.
    // (Before, it was still attached from now + 5m to now + 7m, after it was
    // ready, holding the hive for nothing.)
    expect(updatedBeehives[beehiveId].flowers).toEqual([
      {
        id: flowerId1,
        attachedAt: now,
        attachedUntil: now + fiveMinutes,
        rate: 1,
      },
    ]);
  });

  it("attaches a flower that waited for the hive only for the time it has left", () => {
    const fiveMinutes = 5 * 60 * 1000;
    const eightMinutes = 8 * 60 * 1000;

    const beehives: Beehives = { abc: { ...DEFAULT_BEEHIVE } };
    const flowerBeds: FlowerBeds = {
      "123": {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",
          plantedAt: now - FLOWER_GROW_TIME + fiveMinutes,
        },
      },
      "456": {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",
          plantedAt: now - FLOWER_GROW_TIME + eightMinutes,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    // Flower 123 has the hive from now to now + 5m. Flower 456 is ready at
    // now + 8m, so once the hive frees up it has 3m left: now + 5m → now + 8m
    // (not the 8m it had at the start, which would run to now + 13m).
    expect(updatedBeehives.abc.flowers).toEqual([
      { id: "123", attachedAt: now, attachedUntil: now + fiveMinutes, rate: 1 },
      {
        id: "456",
        attachedAt: now + fiveMinutes,
        attachedUntil: now + eightMinutes,
        rate: 1,
      },
    ]);
  });

  it("attaches one flower to two beehives", () => {
    const flowerId = "123";
    const beehiveId1 = "abc";
    const beehiveId2 = "def";

    const halfTime = DEFAULT_HONEY_PRODUCTION_TIME / 2;

    const beehives: Beehives = {
      [beehiveId1]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: halfTime },
        flowers: [],
      },
      [beehiveId2]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: halfTime },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId1].flowers.length).toEqual(1);
    expect(updatedBeehives[beehiveId2].flowers.length).toEqual(1);
  });

  it("updates the honey produced on a beehive from one flower", () => {
    const flowerId = "123";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;
    const tenMinutesAgo = now - tenMinutes;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: tenMinutesAgo, produced: 0 },
        flowers: [
          {
            id: flowerId,
            attachedAt: tenMinutesAgo,
            attachedUntil: tenMinutesAgo + FLOWER_GROW_TIME,
          },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: { name: "Red Pansy", plantedAt: tenMinutesAgo },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId].honey.produced).toEqual(tenMinutes);
  });

  it("updates the honey produced on a beehive from two flowers", () => {
    const flowerId1 = "123";
    const flowerId2 = "456";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;
    const eightMinutes = 8 * 60 * 1000;
    const fiveMinutes = 5 * 60 * 1000;
    const twoMinutes = 2 * 60 * 1000;

    const hivePlacedAt = now - tenMinutes;
    const flower1PlantedAt = now - FLOWER_GROW_TIME - fiveMinutes;
    const flower1FinishedAt = flower1PlantedAt + FLOWER_GROW_TIME;
    const flower2PlantedAt = now - FLOWER_GROW_TIME - twoMinutes;
    const flower2FinishedAt = flower2PlantedAt + FLOWER_GROW_TIME;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: hivePlacedAt, produced: 0 },
        flowers: [
          {
            id: flowerId1,
            attachedAt: hivePlacedAt,
            attachedUntil: flower1FinishedAt,
          },
          {
            id: flowerId2,
            attachedAt: flower1FinishedAt,
            attachedUntil: flower2FinishedAt,
          },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: flower1PlantedAt,
        },
      },
      [flowerId2]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: flower2PlantedAt,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId].honey.produced).toEqual(eightMinutes);
  });

  it("does not attach a flower to an already full beehive", () => {
    const beehives: Beehives = {
      "2": {
        ...DEFAULT_BEEHIVE,
        honey: { produced: DEFAULT_HONEY_PRODUCTION_TIME, updatedAt: 0 },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = { "1": DEFAULT_FLOWER_BED };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    const attachedFlowerIds = Object.values(updatedBeehives)
      .flatMap((hive) => hive.flowers)
      .map((flower) => flower.id)
      .filter(Number);

    expect(attachedFlowerIds.length).toEqual(0);
  });

  it("does not update the honey past the time the flower is ready", () => {
    const flowerId = "123";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: {
          updatedAt: now - DEFAULT_HONEY_PRODUCTION_TIME,
          produced: 0,
        },
        flowers: [
          {
            id: flowerId,
            attachedAt: now - DEFAULT_HONEY_PRODUCTION_TIME,
            attachedUntil: now - tenMinutes,
          },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - FLOWER_GROW_TIME - tenMinutes,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId].honey.produced).toEqual(
      DEFAULT_HONEY_PRODUCTION_TIME - tenMinutes,
    );
  });

  it("does not update the honey past the time the beehive is full", () => {
    const flowerId = "123";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: {
          updatedAt: now - DEFAULT_HONEY_PRODUCTION_TIME,
          produced: tenMinutes,
        },
        flowers: [
          {
            id: flowerId,
            attachedAt: now - DEFAULT_HONEY_PRODUCTION_TIME,
            attachedUntil: now - tenMinutes,
          },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - FLOWER_GROW_TIME,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId].honey.produced).toEqual(
      DEFAULT_HONEY_PRODUCTION_TIME,
    );
  });

  it("set the attachedAt into the future", () => {
    const flowerId1 = "123";
    const flowerId2 = "456";
    const beehiveId1 = "abc";

    const halfTime = DEFAULT_HONEY_PRODUCTION_TIME / 2;

    const beehives: Beehives = {
      [beehiveId1]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [
          { attachedAt: now, attachedUntil: now + halfTime, id: flowerId1 },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - halfTime,
        },
      },
      [flowerId2]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId1].flowers.length).toEqual(2);
    expect(updatedBeehives[beehiveId1].flowers[1].attachedAt).toEqual(
      now + halfTime,
    );
  });

  it("set the attachedUntil when the beehive is full", () => {
    const flowerId1 = "123";
    const beehiveId1 = "abc";

    const halfTime = DEFAULT_HONEY_PRODUCTION_TIME / 2;

    const beehives: Beehives = {
      [beehiveId1]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: halfTime },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId1].flowers[0].attachedUntil).toEqual(
      now + halfTime,
    );
  });

  it("set the attachedUntil when the flower is full", () => {
    const flowerId1 = "123";
    const beehiveId1 = "abc";

    const quarterTime = FLOWER_GROW_TIME / 4;
    const threeQuarterTime = quarterTime * 3;

    const beehives: Beehives = {
      [beehiveId1]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - quarterTime,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId1].flowers[0].attachedUntil).toEqual(
      now + threeQuarterTime,
    );
  });

  it("detaches a flower if hive is full", () => {
    const flowerId = "123";
    const beehiveId = "abc";

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: {
          updatedAt: now - FLOWER_GROW_TIME,
          produced: 0,
        },
        flowers: [
          {
            id: flowerId,
            attachedAt: now - FLOWER_GROW_TIME,
            attachedUntil: now,
          },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - FLOWER_GROW_TIME,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId].flowers.length).toBe(0);
  });

  it("detaches a flower and reallocates it to a new hive", () => {
    const flowerId1 = "123";
    const flowerId2 = "456";
    const beehiveId1 = "abc";
    const beehiveId2 = "def";

    const quarterTime = DEFAULT_HONEY_PRODUCTION_TIME / 4;
    const threeQuarterTime = quarterTime * 3;

    const beehives: Beehives = {
      [beehiveId1]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [
          {
            id: flowerId1,
            attachedAt: now,
            attachedUntil: now + threeQuarterTime,
          },
          {
            id: flowerId2,
            attachedAt: now + threeQuarterTime,
            attachedUntil: now + DEFAULT_HONEY_PRODUCTION_TIME,
          },
        ],
      },
      [beehiveId2]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - quarterTime,
        },
      },
      [flowerId2]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId2].flowers.length).toEqual(1);
    expect(updatedBeehives[beehiveId2].flowers[0].attachedAt).toEqual(now);
    expect(updatedBeehives[beehiveId2].flowers[0].attachedUntil).toEqual(
      now + DEFAULT_HONEY_PRODUCTION_TIME,
    );
  });

  it("detaches a flower that is fully grown", () => {
    const flowerId1 = "123";
    const beehiveId1 = "abc";

    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId1]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [
          {
            id: flowerId1,
            attachedAt: now - FLOWER_GROW_TIME - tenMinutes,
            attachedUntil: now - tenMinutes,
          },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - FLOWER_GROW_TIME - tenMinutes,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId1].flowers.length).toEqual(0);
  });

  it("detaches a flower that is fully grown and attaches an available flower", () => {
    const flowerId1 = "123";
    const flowerId2 = "456";
    const beehiveId1 = "abc";

    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId1]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [
          {
            id: flowerId1,
            attachedAt: now - FLOWER_GROW_TIME - tenMinutes,
            attachedUntil: now - tenMinutes,
          },
        ],
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId1]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now - FLOWER_GROW_TIME - tenMinutes,
        },
      },
      [flowerId2]: {
        ...DEFAULT_FLOWER_BED,
        flower: {
          name: "Red Pansy",

          plantedAt: now,
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: { ...TEST_FARM, beehives, flowers: { flowerBeds, discovered: {} } },
      createdAt: now,
    });

    expect(updatedBeehives[beehiveId1].flowers.length).toEqual(1);
    expect(updatedBeehives[beehiveId1].flowers[0].id).toEqual(flowerId2);
  });

  it("adds a non boosted flower and a boosted flower to a beehive when a queen bee is placed", () => {
    const gameState: GameState = {
      ...TEST_FARM,
      beehives: { abc: { ...DEFAULT_BEEHIVE } },
      flowers: {
        discovered: {},
        flowerBeds: {
          "123": {
            createdAt: now - DEFAULT_HONEY_PRODUCTION_TIME / 2,

            x: 0,
            y: 0,
            flower: {
              name: "Red Pansy",

              plantedAt: now - DEFAULT_HONEY_PRODUCTION_TIME / 2,
            },
          },
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: gameState,
      createdAt: now,
    });

    const finalBeehives = updateBeehives({
      game: {
        ...gameState,
        beehives: updatedBeehives,
        collectibles: {
          "Queen Bee": [
            {
              createdAt: now,
              id: "123",
              readyAt: now,
              coordinates: { x: 0, y: 0 },
            },
          ],
        },
        flowers: {
          ...gameState.flowers,
          flowerBeds: {
            ...gameState.flowers.flowerBeds,
            "456": {
              createdAt: now,

              x: 0,
              y: 0,
              flower: {
                name: "Red Pansy",

                plantedAt: now,
              },
            },
          },
        },
      },
      createdAt: now,
    });

    expect(finalBeehives["abc"].flowers.length).toEqual(2);
    expect(finalBeehives["abc"].flowers[0].attachedUntil).toEqual(
      now + DEFAULT_HONEY_PRODUCTION_TIME / 2,
    );
    expect(finalBeehives["abc"].flowers[1].attachedUntil).toEqual(
      now + (3 * DEFAULT_HONEY_PRODUCTION_TIME) / 4,
    );
  });

  it("adds a boosted flower and a non boosted flower to a beehive when a queen bee is placed", () => {
    const gameState: GameState = {
      ...TEST_FARM,
      collectibles: {
        "Queen Bee": [
          {
            createdAt: now,
            id: "123",
            readyAt: now,
            coordinates: { x: 0, y: 0 },
          },
        ],
      },
      beehives: { abc: { ...DEFAULT_BEEHIVE } },
      flowers: {
        discovered: {},
        flowerBeds: {
          "123": {
            createdAt: now - (3 * DEFAULT_HONEY_PRODUCTION_TIME) / 4,

            x: 0,
            y: 0,
            flower: {
              name: "Red Pansy",

              plantedAt: now - (3 * DEFAULT_HONEY_PRODUCTION_TIME) / 4,
            },
          },
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: gameState,
      createdAt: now,
    });

    const finalBeehives = updateBeehives({
      game: {
        ...gameState,
        beehives: updatedBeehives,
        collectibles: {},
        flowers: {
          ...gameState.flowers,
          flowerBeds: {
            ...gameState.flowers.flowerBeds,
            "456": {
              createdAt: now,

              x: 0,
              y: 0,
              flower: {
                name: "Red Pansy",

                plantedAt: now,
              },
            },
          },
        },
      },
      createdAt: now,
    });

    expect(finalBeehives["abc"].flowers.length).toEqual(2);
    expect(finalBeehives["abc"].flowers[0].attachedUntil).toEqual(
      now + DEFAULT_HONEY_PRODUCTION_TIME / 4,
    );
    expect(finalBeehives["abc"].flowers[1].attachedUntil).toEqual(
      now +
        DEFAULT_HONEY_PRODUCTION_TIME / 4 +
        DEFAULT_HONEY_PRODUCTION_TIME / 2,
    );
  });

  it("correctly forecasts a hive when the hive already has an attachment", () => {
    const flower1 = {
      attachedAt: now - DEFAULT_HONEY_PRODUCTION_TIME / 2,
      attachedUntil: now + DEFAULT_HONEY_PRODUCTION_TIME / 2,
      rate: 1,
      id: "123",
    };
    const flower2 = {
      attachedAt: now + DEFAULT_HONEY_PRODUCTION_TIME / 2,
      attachedUntil: now + DEFAULT_HONEY_PRODUCTION_TIME,
      rate: 1,
      id: "456",
    };

    const gameState: GameState = {
      ...TEST_FARM,
      collectibles: {},
      beehives: {
        abc: {
          x: 0,
          y: 0,
          honey: { updatedAt: now, produced: 0 },
          swarm: false,
          flowers: [flower1],
        },
      },
      flowers: {
        discovered: {},
        flowerBeds: {
          "123": {
            createdAt: 0,

            x: 0,
            y: 0,
            flower: {
              name: "Red Pansy",

              plantedAt: now - DEFAULT_HONEY_PRODUCTION_TIME / 2,
            },
          },
          "456": {
            createdAt: 0,

            x: 0,
            y: 0,
            flower: {
              name: "Red Pansy",

              plantedAt: now,
            },
          },
        },
      },
    };

    const updatedBeehives = updateBeehives({
      game: gameState,
      createdAt: now,
    });

    expect(updatedBeehives["abc"].flowers.length).toEqual(2);
    expect(updatedBeehives["abc"].flowers[0]).toEqual(flower1);
    expect(updatedBeehives["abc"].flowers[1]).toEqual(flower2);
  });

  it("boosts 20% Honey speed when Beekeeper Hat is active", () => {
    const flowerId = "123";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: { name: "Red Pansy", plantedAt: now },
      },
    };

    const gameState: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: { ...INITIAL_BUMPKIN.equipped, hat: "Beekeeper Hat" },
      },
    };
    const game = {
      ...gameState,
      beehives,
      flowers: { flowerBeds, discovered: {} },
    };

    const updatedBeehives = updateBeehives({
      game,
      createdAt: now,
    });

    const futureUpdate = updateBeehives({
      game: { ...game, beehives: updatedBeehives },
      createdAt: now + tenMinutes,
    });

    expect(futureUpdate[beehiveId].honey.produced).toEqual(tenMinutes * 1.2);
  });

  it("boosts 2.2x Honey speed when Queen Bee is placed and Beekeeper Hat is active", () => {
    const flowerId = "123";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: { name: "Red Pansy", plantedAt: now },
      },
    };

    const gameState: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: { ...INITIAL_BUMPKIN.equipped, hat: "Beekeeper Hat" },
      },
      collectibles: {
        "Queen Bee": [
          {
            coordinates: { x: 0, y: 0 },
            createdAt: 1000,
            id: "12",
            readyAt: 1000,
          },
        ],
      },
    };
    const game = {
      ...gameState,
      beehives,
      flowers: { flowerBeds, discovered: {} },
    };

    const updatedBeehives = updateBeehives({
      game,
      createdAt: now,
    });

    const futureUpdate = updateBeehives({
      game: { ...game, beehives: updatedBeehives },
      createdAt: now + tenMinutes,
    });

    expect(futureUpdate[beehiveId].honey.produced).toEqual(tenMinutes * 2.2);
  });

  it("adds +0.1 Honey speed with Hyper Bees skill", () => {
    const flowerId = "123";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: { name: "Red Pansy", plantedAt: now },
      },
    };

    const gameState: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        skills: {
          "Hyper Bees": 1,
        },
      },
    };
    const game = {
      ...gameState,
      beehives,
      flowers: { flowerBeds, discovered: {} },
    };

    const updatedBeehives = updateBeehives({
      game,
      createdAt: now,
    });

    const futureUpdate = updateBeehives({
      game: { ...game, beehives: updatedBeehives },
      createdAt: now + tenMinutes,
    });

    expect(futureUpdate[beehiveId].honey.produced).toEqual(tenMinutes * 1.1);
  });

  it("adds +0.5 Honey speed with Flowery Abode skill", () => {
    const flowerId = "123";
    const beehiveId = "abc";
    const tenMinutes = 10 * 60 * 1000;

    const beehives: Beehives = {
      [beehiveId]: {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
      },
    };
    const flowerBeds: FlowerBeds = {
      [flowerId]: {
        ...DEFAULT_FLOWER_BED,
        flower: { name: "Red Pansy", plantedAt: now },
      },
    };

    const gameState: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        skills: {
          "Flowery Abode": 1,
        },
      },
    };
    const game = {
      ...gameState,
      beehives,
      flowers: { flowerBeds, discovered: {} },
    };

    const updatedBeehives = updateBeehives({
      game,
      createdAt: now,
    });

    const futureUpdate = updateBeehives({
      game: { ...game, beehives: updatedBeehives },
      createdAt: now + tenMinutes,
    });

    expect(futureUpdate[beehiveId].honey.produced).toEqual(tenMinutes * 1.5);
  });

  describe("upgradeable Bees & Flowers skill ranks", () => {
    const produceWithSkills = (skills: Record<string, number>) => {
      const flowerId = "123";
      const beehiveId = "abc";
      const tenMinutes = 10 * 60 * 1000;

      const beehives: Beehives = {
        [beehiveId]: {
          ...DEFAULT_BEEHIVE,
          honey: { updatedAt: now, produced: 0 },
        },
      };
      const flowerBeds: FlowerBeds = {
        [flowerId]: {
          ...DEFAULT_FLOWER_BED,
          flower: { name: "Red Pansy", plantedAt: now },
        },
      };

      const game = {
        ...TEST_FARM,
        bumpkin: { ...INITIAL_BUMPKIN, skills },
        beehives,
        flowers: { flowerBeds, discovered: {} },
      };

      const updatedBeehives = updateBeehives({ game, createdAt: now });

      const futureUpdate = updateBeehives({
        game: { ...game, beehives: updatedBeehives },
        createdAt: now + tenMinutes,
      });

      return { produced: futureUpdate[beehiveId].honey.produced, tenMinutes };
    };

    it("adds +0.15 Honey speed with Hyper Bees at rank 2", () => {
      const { produced, tenMinutes } = produceWithSkills({ "Hyper Bees": 2 });
      expect(produced).toEqual(tenMinutes * 1.15);
    });

    it("adds +0.2 Honey speed with Hyper Bees at rank 3", () => {
      const { produced, tenMinutes } = produceWithSkills({ "Hyper Bees": 3 });
      expect(produced).toEqual(tenMinutes * 1.2);
    });

    it("adds +0.75 Honey speed with Flowery Abode at rank 2", () => {
      const { produced, tenMinutes } = produceWithSkills({
        "Flowery Abode": 2,
      });
      expect(produced).toEqual(tenMinutes * 1.75);
    });

    it("adds +1 Honey speed with Flowery Abode at rank 3", () => {
      const { produced, tenMinutes } = produceWithSkills({
        "Flowery Abode": 3,
      });
      expect(produced).toEqual(tenMinutes * 2);
    });
  });

  it("sums the honey rate without floating-point error", () => {
    // 1 + 0.2 (Beekeeper Hat) + 0.15 (Hyper Bees rank 2) is
    // 1.3499999999999999 when added as plain numbers.
    const game = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        skills: { "Hyper Bees": 2 },
        equipped: { ...INITIAL_BUMPKIN.equipped, hat: "Beekeeper Hat" },
      },
      beehives: {
        abc: { ...DEFAULT_BEEHIVE, honey: { updatedAt: now, produced: 0 } },
      },
      flowers: {
        flowerBeds: {
          "123": {
            ...DEFAULT_FLOWER_BED,
            flower: { name: "Red Pansy", plantedAt: now },
          },
        },
        discovered: {},
      },
    } as GameState;

    const updatedBeehives = updateBeehives({ game, createdAt: now });

    expect(updatedBeehives.abc.flowers[0].rate).toBe(1.35);
  });

  // A windowed flower becomes ready earlier while a boost window is
  // active, so pollination must be bounded by the windowed readyAt (not the base
  // grow time) — otherwise the hive over-credits pollination time.
  it("bounds pollination by the windowed (earlier) readyAt for a boosted flower", () => {
    const beehives: Beehives = {
      "1": {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [],
      },
    };
    const flowerBeds: FlowerBeds = {
      "1": {
        createdAt: now,
        x: 0,
        y: 0,
        flower: {
          name: "Red Pansy",
          plantedAt: now,
          baseDurationMs: FLOWER_GROW_TIME,
        },
      },
    };
    const game: GameState = {
      ...TEST_FARM,
      beehives,
      flowers: { flowerBeds, discovered: {} },
      collectibles: {
        ...TEST_FARM.collectibles,
        "Blossom Hourglass": [
          {
            id: "1",
            coordinates: { x: 5, y: 5 },
            createdAt: now,
            readyAt: now,
          },
        ],
      },
    };

    const windowedReadyAt = getFlowerReadyAt(
      game.flowers.flowerBeds["1"].flower!,
      game,
    );
    // Sanity: the active Blossom Hourglass readies the flower before its base time.
    expect(windowedReadyAt).toBeLessThan(now + FLOWER_GROW_TIME);

    const updatedBeehives = updateBeehives({ game, createdAt: now });
    const attached = updatedBeehives["1"].flowers[0];

    expect(attached.id).toEqual("1");
    // Pollination ends at the windowed readyAt, not now + base grow time.
    expect(attached.attachedUntil).toEqual(windowedReadyAt);
  });

  // A boost placed AFTER a flower is attached moves its readiness earlier; honey
  // production must not be credited past the recomputed (windowed) ready time even
  // though the stored attachedUntil still reflects the pre-boost ready time.
  it("does not credit honey past a flower's windowed readyAt when a boost is added after attachment", () => {
    const attachedUntil = now + FLOWER_GROW_TIME; // pre-boost (no-boost) ready time
    const beehives: Beehives = {
      "1": {
        ...DEFAULT_BEEHIVE,
        honey: { updatedAt: now, produced: 0 },
        flowers: [{ id: "1", attachedAt: now, attachedUntil, rate: 1 }],
      },
    };
    const flowerBeds: FlowerBeds = {
      "1": {
        createdAt: now,
        x: 0,
        y: 0,
        flower: {
          name: "Red Pansy",
          plantedAt: now,
          baseDurationMs: FLOWER_GROW_TIME,
        },
      },
    };
    const game: GameState = {
      ...TEST_FARM,
      beehives,
      flowers: { flowerBeds, discovered: {} },
      collectibles: {
        ...TEST_FARM.collectibles,
        "Blossom Hourglass": [
          {
            id: "1",
            coordinates: { x: 5, y: 5 },
            createdAt: now,
            readyAt: now,
          },
        ],
      },
    };

    const windowedReadyAt = getFlowerReadyAt(
      game.flowers.flowerBeds["1"].flower!,
      game,
    );
    expect(windowedReadyAt).toBeLessThan(attachedUntil);

    const updatedBeehives = updateBeehives({ game, createdAt: attachedUntil });

    // Honey credited only for [now, windowedReadyAt], not up to the stale attachedUntil.
    expect(updatedBeehives["1"].honey.produced).toEqual(windowedReadyAt - now);
  });
  describe("refreshBeehivesOnRateChange", () => {
    const hour = 60 * 60 * 1000;
    const QUEEN_BEE = {
      "Queen Bee": [
        {
          coordinates: { x: 0, y: 0 },
          createdAt: 1000,
          id: "12",
          readyAt: 1000,
        },
      ],
    };

    const baseGame = (): GameState => ({
      ...TEST_FARM,
      collectibles: {},
      flowers: {
        flowerBeds: {
          "123": {
            createdAt: 0,
            x: 0,
            y: 0,
            flower: { name: "Red Pansy", plantedAt: now },
          },
        },
        discovered: {},
      },
      beehives: {
        abc: {
          swarm: false,
          x: 3,
          y: 3,
          honey: { updatedAt: now, produced: 0 },
          flowers: [],
        },
      },
    });

    it("applies a boost placed mid-attachment from that moment", () => {
      const game = baseGame();
      const attached = updateBeehives({ game, createdAt: now });

      const boosted = refreshBeehivesOnRateChange({
        gameBefore: { ...game, beehives: attached, collectibles: {} },
        gameAfter: { ...game, beehives: attached, collectibles: QUEEN_BEE },
        createdAt: now + hour,
      }).beehives;

      // Honey before the boost is unchanged
      expect(boosted.abc.honey.produced).toEqual(hour);

      const later = updateBeehives({
        game: { ...game, beehives: boosted, collectibles: QUEEN_BEE },
        createdAt: now + 2 * hour,
      });

      expect(later.abc.honey.produced).toEqual(hour + 2 * hour);
    });

    it("lowers the rate from the moment a boost is removed", () => {
      const game = { ...baseGame(), collectibles: QUEEN_BEE };
      const attached = updateBeehives({ game, createdAt: now });

      const removed = refreshBeehivesOnRateChange({
        gameBefore: { ...game, beehives: attached, collectibles: QUEEN_BEE },
        gameAfter: { ...game, beehives: attached, collectibles: {} },
        createdAt: now + hour,
      }).beehives;
      expect(removed.abc.honey.produced).toEqual(2 * hour);

      const later = updateBeehives({
        game: { ...game, beehives: removed, collectibles: {} },
        createdAt: now + 2 * hour,
      });
      expect(later.abc.honey.produced).toEqual(3 * hour);
    });

    it("keeps the hive capacity and flower time when rescheduling", () => {
      const game = baseGame();
      const attached = updateBeehives({ game, createdAt: now });
      const boosted = refreshBeehivesOnRateChange({
        gameBefore: { ...game, beehives: attached, collectibles: {} },
        gameAfter: { ...game, beehives: attached, collectibles: QUEEN_BEE },
        createdAt: now + hour,
      }).beehives;

      const flowerReadyAt = getFlowerReadyAt(
        game.flowers.flowerBeds["123"].flower!,
        game,
      );
      // 23h of capacity left at 2x = 11.5h, bounded by the flower's ready time
      const expectedUntil = Math.min(
        now + hour + (DEFAULT_HONEY_PRODUCTION_TIME - hour) / 2,
        flowerReadyAt,
      );

      expect(boosted.abc.flowers).toEqual([
        expect.objectContaining({
          id: "123",
          attachedAt: now + hour,
          attachedUntil: expectedUntil,
          rate: 2,
        }),
      ]);
    });
    it("leaves the hives alone when the rate does not change", () => {
      const game = baseGame();
      const attached = updateBeehives({ game, createdAt: now });
      const before = { ...game, beehives: attached };

      const result = refreshBeehivesOnRateChange({
        gameBefore: before,
        gameAfter: before,
        createdAt: now + hour,
      });

      expect(result.beehives).toBe(attached);
    });
  });
});
