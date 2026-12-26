import { describe, expect, it } from "vite-plus/test";
import { INITIAL_FARM } from "features/game/lib/constants";
import {
  getAnimalXP,
  getNextLoveAvailableAt,
  isAnimalNeedingLove,
  isAnimalReadyForLove,
  loveAnimal,
} from "./loveAnimal";
import Decimal from "decimal.js-light";
import { ANIMAL_SLEEP_DURATION } from "./feedAnimal";
import { getAnimalReadyAt, getPendingClaims } from "features/game/lib/animals";
import type { Animal, GameState } from "features/game/types/game";
import { ANIMAL_LEVELS } from "features/game/types/animals";

describe("loveAnimal", () => {
  const now = Date.now();

  it("throws if the animal is not sleeping", () => {
    expect(() =>
      loveAnimal({
        state: {
          ...INITIAL_FARM,
          barn: {
            level: 1,
            animals: {
              "1": {
                id: "1",
                type: "Cow",
                asleepAt: 0,
                awakeAt: 0,
                lovedAt: 0,
                createdAt: 0,
                experience: 0,
                state: "idle",
                item: "Petting Hand",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Cow",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      }),
    ).toThrow("The animal is not sleeping");
  });

  it("throws if the animal has not been sleeping for more than 8 hours", () => {
    expect(() =>
      loveAnimal({
        state: {
          ...INITIAL_FARM,
          barn: {
            level: 1,
            animals: {
              "1": {
                id: "1",
                type: "Cow",
                asleepAt: now - 1,
                awakeAt: now - 1 + ANIMAL_SLEEP_DURATION,
                lovedAt: now - 1,
                createdAt: 0,
                experience: 0,
                state: "idle",
                item: "Petting Hand",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Cow",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      }),
    ).toThrow("The animal cannot be loved yet");
  });

  it("throws if the animal was loved less than 8 hours ago", () => {
    expect(() =>
      loveAnimal({
        state: {
          ...INITIAL_FARM,
          barn: {
            level: 1,
            animals: {
              "1": {
                id: "1",
                type: "Cow",
                asleepAt: now - 17 * 60 * 60 * 1000,
                awakeAt: now - 17 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
                lovedAt: now - 7 * 60 * 60 * 1000,
                createdAt: 0,
                experience: 0,
                state: "idle",
                item: "Petting Hand",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Cow",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      }),
    ).toThrow("The animal cannot be loved yet");
  });

  it("requires the correct item", () => {
    expect(() =>
      loveAnimal({
        state: {
          ...INITIAL_FARM,
          inventory: {
            "Petting Hand": new Decimal(1),
          },
          barn: {
            level: 1,
            animals: {
              "1": {
                id: "1",
                type: "Cow",
                asleepAt: now - 17 * 60 * 60 * 1000,
                awakeAt: now - 17 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
                lovedAt: now - 17 * 60 * 60 * 1000,
                createdAt: 0,
                experience: 0,
                state: "idle",
                item: "Brush",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Cow",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      }),
    ).toThrow("Petting Hand is the wrong item");
  });

  it("throws if the player does not have the item", () => {
    expect(() =>
      loveAnimal({
        state: {
          ...INITIAL_FARM,
          inventory: {},
          barn: {
            level: 1,
            animals: {
              "1": {
                id: "1",
                type: "Cow",
                asleepAt: now - 17 * 60 * 60 * 1000,
                awakeAt: now - 17 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
                lovedAt: now - 17 * 60 * 60 * 1000,
                createdAt: 0,
                experience: 0,
                state: "idle",
                item: "Petting Hand",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Cow",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      }),
    ).toThrow("Missing item, Petting Hand");
  });

  it("pets the animal", () => {
    const state = loveAnimal({
      state: {
        ...INITIAL_FARM,
        inventory: {
          "Petting Hand": new Decimal(1),
        },
        barn: {
          level: 1,
          animals: {
            "1": {
              id: "1",
              type: "Cow",
              asleepAt: now - 9 * 60 * 60 * 1000,
              awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
              lovedAt: now - 17 * 60 * 60 * 1000,
              createdAt: 0,
              experience: 0,
              state: "idle",
              item: "Petting Hand",
            },
          },
        },
      },
      action: {
        type: "animal.loved",
        animal: "Cow",
        id: "1",
        item: "Petting Hand",
      },
      createdAt: now,
    });

    expect(state.barn.animals["1"].experience).toBe(25);
  });

  it("sets the lovedAt timestamp", () => {
    const state = loveAnimal({
      state: {
        ...INITIAL_FARM,
        inventory: {
          "Petting Hand": new Decimal(1),
        },
        barn: {
          level: 1,
          animals: {
            "1": {
              id: "1",
              type: "Cow",
              asleepAt: now - 9 * 60 * 60 * 1000,
              awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
              lovedAt: now - 17 * 60 * 60 * 1000,
              createdAt: 0,
              experience: 0,
              state: "idle",
              item: "Petting Hand",
            },
          },
        },
      },
      action: {
        type: "animal.loved",
        animal: "Cow",
        id: "1",
        item: "Petting Hand",
      },
      createdAt: now,
    });

    expect(state.barn.animals["1"].lovedAt).toBe(now);
  });

  it("selects a new item for affection", () => {
    const state = loveAnimal({
      state: {
        ...INITIAL_FARM,
        inventory: {
          "Petting Hand": new Decimal(1),
          Brush: new Decimal(1),
          "Music Box": new Decimal(1),
        },
        barn: {
          level: 1,
          animals: {
            "1": {
              id: "1",
              type: "Cow",
              asleepAt: now - 9 * 60 * 60 * 1000,
              awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
              lovedAt: 0,
              createdAt: 0,
              experience: 200,
              state: "idle",
              item: "Music Box",
            },
          },
        },
      },
      action: {
        type: "animal.loved",
        animal: "Cow",
        id: "1",
        item: "Music Box",
      },
      createdAt: now,
    });

    expect(state.barn.animals["1"].item).toBe("Petting Hand");
  });

  describe("at max level", () => {
    const sleeping = {
      asleepAt: now - 9 * 60 * 60 * 1000,
      awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
      lovedAt: 0,
      createdAt: 0,
      item: "Petting Hand" as const,
    };

    const chickenMaxXp = ANIMAL_LEVELS.Chicken[15];
    const chickenCycleXp = chickenMaxXp - ANIMAL_LEVELS.Chicken[14];
    const cowMaxXp = ANIMAL_LEVELS.Cow[15];
    const cowCycleXp = cowMaxXp - ANIMAL_LEVELS.Cow[14];

    it("sets a level 15 chicken to ready when a pet completes its XP cycle", () => {
      const state = loveAnimal({
        state: {
          ...INITIAL_FARM,
          inventory: { "Petting Hand": new Decimal(1) },
          henHouse: {
            level: 1,
            animals: {
              "1": {
                ...sleeping,
                id: "1",
                type: "Chicken",
                // 10 XP short of the cycle; a Petting Hand gives 25
                experience: chickenMaxXp + chickenCycleXp - 10,
                state: "happy",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Chicken",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      });

      expect(state.henHouse.animals["1"].state).toBe("ready");
      expect(state.henHouse.animals["1"].experience).toBe(
        chickenMaxXp + chickenCycleXp + 15,
      );
    });

    it("sets a level 15 cow to ready when a pet completes its XP cycle", () => {
      const state = loveAnimal({
        state: {
          ...INITIAL_FARM,
          inventory: { "Petting Hand": new Decimal(1) },
          barn: {
            level: 1,
            animals: {
              "1": {
                ...sleeping,
                id: "1",
                type: "Cow",
                // Already two cycles in; 5 XP short of the third
                experience: cowMaxXp + cowCycleXp * 3 - 5,
                state: "happy",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Cow",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      });

      expect(state.barn.animals["1"].state).toBe("ready");
    });

    it("leaves a level 15 animal as it was when a pet does not complete the cycle", () => {
      const state = loveAnimal({
        state: {
          ...INITIAL_FARM,
          inventory: { "Petting Hand": new Decimal(1) },
          henHouse: {
            level: 1,
            animals: {
              "1": {
                ...sleeping,
                id: "1",
                type: "Chicken",
                experience: chickenMaxXp + chickenCycleXp - 30,
                state: "happy",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Chicken",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      });

      expect(state.henHouse.animals["1"].state).toBe("happy");
    });

    it("sets a below-max animal to ready when a pet levels it up", () => {
      const state = loveAnimal({
        state: {
          ...INITIAL_FARM,
          inventory: { "Petting Hand": new Decimal(1) },
          henHouse: {
            level: 1,
            animals: {
              "1": {
                ...sleeping,
                id: "1",
                type: "Chicken",
                experience: ANIMAL_LEVELS.Chicken[14] - 10,
                state: "happy",
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Chicken",
          id: "1",
          item: "Petting Hand",
        },
        createdAt: now,
      });

      expect(state.henHouse.animals["1"].state).toBe("ready");
    });
  });

  it("give +10 XP to Cow if the Baby Cow is placed", () => {
    const state = loveAnimal({
      state: {
        ...INITIAL_FARM,
        inventory: {
          "Petting Hand": new Decimal(1),
          Brush: new Decimal(1),
          "Baby Cow": new Decimal(1),
        },
        collectibles: {
          "Baby Cow": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          level: 1,
          animals: {
            "1": {
              id: "1",
              type: "Cow",
              asleepAt: now - 9 * 60 * 60 * 1000,
              lovedAt: 0,
              awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
              createdAt: 0,
              experience: 200,
              state: "idle",
              item: "Brush",
            },
          },
        },
      },
      action: {
        type: "animal.loved",
        animal: "Cow",
        id: "1",
        item: "Brush",
      },
      createdAt: now,
    });

    expect(state.barn.animals["1"].experience).toBe(250);
  });

  it.each([
    ["Petting Hand", 30],
    ["Brush", 45],
    ["Music Box", 55],
  ] as const)(
    "gives +5 XP to Sheep when the Spa Sheep is placed (loved with %s)",
    (item, expectedGain) => {
      const state = loveAnimal({
        state: {
          ...INITIAL_FARM,
          inventory: {
            "Petting Hand": new Decimal(1),
            Brush: new Decimal(1),
            "Music Box": new Decimal(1),
            "Spa Sheep": new Decimal(1),
          },
          collectibles: {
            "Spa Sheep": [
              {
                coordinates: { x: 0, y: 0 },
                createdAt: 0,
                id: "1",
                readyAt: 0,
              },
            ],
          },
          barn: {
            level: 1,
            animals: {
              "1": {
                id: "1",
                type: "Sheep",
                asleepAt: now - 9 * 60 * 60 * 1000,
                lovedAt: 0,
                awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
                createdAt: 0,
                experience: 200,
                state: "idle",
                item,
              },
            },
          },
        },
        action: {
          type: "animal.loved",
          animal: "Sheep",
          id: "1",
          item,
        },
        createdAt: now,
      });

      expect(state.barn.animals["1"].experience).toBe(200 + expectedGain);
    },
  );

  it("does not give the Spa Sheep bonus to non-Sheep animals", () => {
    const state = loveAnimal({
      state: {
        ...INITIAL_FARM,
        inventory: {
          Brush: new Decimal(1),
          "Spa Sheep": new Decimal(1),
        },
        collectibles: {
          "Spa Sheep": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          level: 1,
          animals: {
            "1": {
              id: "1",
              type: "Cow",
              asleepAt: now - 9 * 60 * 60 * 1000,
              lovedAt: 0,
              awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
              createdAt: 0,
              experience: 200,
              state: "idle",
              item: "Brush",
            },
          },
        },
      },
      action: {
        type: "animal.loved",
        animal: "Cow",
        id: "1",
        item: "Brush",
      },
      createdAt: now,
    });

    expect(state.barn.animals["1"].experience).toBe(240);
  });
});

describe("getNextLoveAvailableAt", () => {
  const asleepAt = 1_000_000;
  const napMs = 3_600_000;
  const awakeAt = asleepAt + napMs;
  const third = napMs / 3;

  const baseAnimal = {
    id: "c1",
    type: "Chicken" as const,
    state: "idle" as const,
    createdAt: 0,
    experience: 0,
    asleepAt,
    awakeAt,
    item: "Petting Hand" as const,
  };

  it("opens at asleepAt + period when the animal has never been loved", () => {
    expect(getNextLoveAvailableAt({ ...baseAnimal, lovedAt: 0 }, awakeAt)).toBe(
      asleepAt + third,
    );
  });

  it("opens at lovedAt + period after a love inside the current cycle", () => {
    const lovedAt = asleepAt + third + 1_000;
    expect(getNextLoveAvailableAt({ ...baseAnimal, lovedAt }, awakeAt)).toBe(
      lovedAt + third,
    );
  });

  it("agrees with isAnimalNeedingLove at the gate boundary", () => {
    const animal = { ...baseAnimal, lovedAt: 0 };
    const openAt = getNextLoveAvailableAt(animal, awakeAt);
    // Gate opens at the boundary — false strictly before, true at and after.
    expect(isAnimalNeedingLove(animal, openAt - 1, awakeAt)).toBe(false);
    expect(isAnimalNeedingLove(animal, openAt, awakeAt)).toBe(true);
  });

  it("only marks love ready while the animal is still asleep", () => {
    const animal = { ...baseAnimal, lovedAt: 0 };
    const openAt = getNextLoveAvailableAt(animal, awakeAt);

    expect(isAnimalReadyForLove(animal, openAt, awakeAt)).toBe(true);
    expect(isAnimalReadyForLove(animal, awakeAt, awakeAt)).toBe(false);
    expect(isAnimalReadyForLove(animal, awakeAt + 1, awakeAt)).toBe(false);
  });

  it("returns a value >= awakeAt when no slot remains this cycle", () => {
    const lovedAt = asleepAt + 2 * third + 1_000;
    expect(
      getNextLoveAvailableAt({ ...baseAnimal, lovedAt }, awakeAt),
    ).toBeGreaterThanOrEqual(awakeAt);
  });
});
describe("love cadence under a windowed sleep", () => {
  const SLEEP = 24 * 60 * 60 * 1000;
  const now = Date.now();

  const withShrine: GameState = {
    ...INITIAL_FARM,
    collectibles: {
      "Bantam Shrine": [
        {
          id: "bantam",
          createdAt: now,
          readyAt: now,
          coordinates: { x: 0, y: 0 },
        },
      ],
    },
  };

  const animal: Animal = {
    id: "c1",
    type: "Chicken",
    state: "idle",
    createdAt: 0,
    experience: 0,
    asleepAt: now,
    awakeAt: now + SLEEP / 1.35,
    baseDurationMs: SLEEP,
    lovedAt: 0,
    item: "Petting Hand",
  };

  it("splits the PROJECTED sleep into thirds, not the un-boosted one", () => {
    const readyAt = getAnimalReadyAt(animal, withShrine);
    const third = (readyAt - animal.asleepAt) / 3;

    expect(readyAt).toEqual(now + SLEEP / 1.35);
    expect(getNextLoveAvailableAt(animal, readyAt)).toEqual(now + third);
    // A shrine shortens the wall clock, so the love slots arrive sooner too.
    expect(getNextLoveAvailableAt(animal, readyAt)).toBeLessThan(
      now + SLEEP / 3,
    );
  });

  it("still leaves both love slots reachable before the animal wakes", () => {
    const readyAt = getAnimalReadyAt(animal, withShrine);
    const third = (readyAt - animal.asleepAt) / 3;

    const afterFirst = { ...animal, lovedAt: now + third };
    const secondAt = getNextLoveAvailableAt(afterFirst, readyAt);

    expect(secondAt).toBeLessThan(readyAt);
    expect(isAnimalReadyForLove(afterFirst, secondAt, readyAt)).toBe(true);
  });
});

describe("two loves per sleep", () => {
  const HOUR = 60 * 60 * 1000;
  const SLEEP = 24 * HOUR;
  const now = Date.now();
  const asleepAt = now - 20 * HOUR;

  const chicken: Animal = {
    id: "c1",
    type: "Chicken",
    state: "idle",
    createdAt: 0,
    experience: 1000,
    asleepAt,
    awakeAt: asleepAt + SLEEP,
    lovedAt: 0,
    item: "Petting Hand",
  };

  const gameWith = (animal: Animal): GameState => ({
    ...INITIAL_FARM,
    inventory: {
      ...INITIAL_FARM.inventory,
      "Petting Hand": new Decimal(10),
      Brush: new Decimal(10),
      "Music Box": new Decimal(10),
    },
    henHouse: { ...INITIAL_FARM.henHouse, animals: { c1: animal } },
  });

  const love = (game: GameState, createdAt: number) =>
    loveAnimal({
      state: game,
      action: {
        type: "animal.loved",
        animal: "Chicken",
        id: "c1",
        item: game.henHouse.animals.c1.item,
      },
      createdAt,
    });

  it("counts each love in the sleep", () => {
    const once = love(gameWith(chicken), asleepAt + 8 * HOUR);
    const twice = love(once, asleepAt + 16 * HOUR);

    expect(once.henHouse.animals.c1.lovesThisSleep).toBe(1);
    expect(twice.henHouse.animals.c1.lovesThisSleep).toBe(2);
  });

  it("starts the count over in a new sleep", () => {
    const game = gameWith({
      ...chicken,
      lovedAt: asleepAt - HOUR,
      lovesThisSleep: 2,
    });

    expect(
      love(game, asleepAt + 8 * HOUR).henHouse.animals.c1.lovesThisSleep,
    ).toBe(1);
  });

  it("opens no slot once both are spent, even if the wake time moves later", () => {
    // Both loves spent at 8h and 16h, then the sleep stretched to 30h (e.g. a
    // shrine's coverage lost to a building lift): a third of it is now 10h.
    const animal: Animal = {
      ...chicken,
      awakeAt: asleepAt + 30 * HOUR,
      lovedAt: asleepAt + 16 * HOUR,
      lovesThisSleep: 2,
    };
    const readyAt = getAnimalReadyAt(animal, gameWith(animal));

    expect(getNextLoveAvailableAt(animal, readyAt)).toBeGreaterThanOrEqual(
      readyAt,
    );
    expect(() => love(gameWith(animal), asleepAt + 26 * HOUR)).toThrow(
      "The animal cannot be loved yet",
    );
  });

  it("starts the count over when the new sleep begins on the last love's timestamp", () => {
    // A love that completes the cycle can be claimed in the same millisecond.
    const game = gameWith({ ...chicken, lovedAt: asleepAt, lovesThisSleep: 2 });

    expect(
      love(game, asleepAt + 8 * HOUR).henHouse.animals.c1.lovesThisSleep,
    ).toBe(1);
  });

  it("rejects a third love at exactly the wake time", () => {
    const animal: Animal = {
      ...chicken,
      lovedAt: asleepAt + 16 * HOUR,
      lovesThisSleep: 2,
    };

    expect(() => love(gameWith(animal), asleepAt + SLEEP)).toThrow(
      "The animal cannot be loved yet",
    );
  });

  it("treats a love from before the count existed as one love", () => {
    const game = gameWith({ ...chicken, lovedAt: asleepAt + 8 * HOUR });

    expect(
      love(game, asleepAt + 16 * HOUR).henHouse.animals.c1.lovesThisSleep,
    ).toBe(2);
  });
});

describe("getAnimalXP — flat bonuses are not scaled by Heartwarming Instruments", () => {
  const withPlaced = (
    name: "Baby Cow" | "Spa Sheep",
    rank: number,
  ): GameState => ({
    ...INITIAL_FARM,
    bumpkin: {
      ...INITIAL_FARM.bumpkin,
      skills: { "Heartwarming Instruments": rank },
    },
    inventory: { ...INITIAL_FARM.inventory, [name]: new Decimal(1) },
    collectibles: {
      [name]: [
        { id: "1", coordinates: { x: 0, y: 0 }, createdAt: 0, readyAt: 0 },
      ],
    },
  });

  it("adds Baby Cow +10 after the Heartwarming multiplier", () => {
    // Music Box 50 × 1.7 (rank 3) + 10 = 95, not (50 + 10) × 1.7 = 102.
    expect(
      getAnimalXP({
        name: "Music Box",
        animal: "Cow",
        state: withPlaced("Baby Cow", 3),
      }).animalXP,
    ).toEqual(95);
  });

  it("adds Spa Sheep +5 after the Heartwarming multiplier", () => {
    // Brush 40 × 1.5 (rank 1) + 5 = 65, not (40 + 5) × 1.5 = 67.5.
    expect(
      getAnimalXP({
        name: "Brush",
        animal: "Sheep",
        state: withPlaced("Spa Sheep", 1),
      }).animalXP,
    ).toEqual(65);
  });

  it("passes the reordered XP to the level-up check in loveAnimal", () => {
    // Cow level 14 starts at 7200 XP. From 7100, Music Box + Baby Cow +
    // Heartwarming rank 3 gives 95 (7195, no level-up); the old order gave
    // 102 (7202), which would have levelled the Cow up and woken it ready.
    const now = Date.now();
    const state = loveAnimal({
      state: {
        ...withPlaced("Baby Cow", 3),
        inventory: {
          ...withPlaced("Baby Cow", 3).inventory,
          "Music Box": new Decimal(1),
        },
        barn: {
          level: 1,
          animals: {
            "1": {
              id: "1",
              type: "Cow",
              asleepAt: now - 9 * 60 * 60 * 1000,
              lovedAt: 0,
              awakeAt: now - 9 * 60 * 60 * 1000 + ANIMAL_SLEEP_DURATION,
              createdAt: 0,
              experience: 7100,
              state: "happy",
              item: "Music Box",
            },
          },
        },
      },
      action: {
        type: "animal.loved",
        animal: "Cow",
        id: "1",
        item: "Music Box",
      },
      createdAt: now,
    });

    expect(state.barn.animals["1"].experience).toEqual(7195);
    expect(state.barn.animals["1"].state).toBe("happy");
  });
});

/**
 * Chicken thresholds: L6 660, L7 840, L8 1020. A Petting Hand is 25 XP.
 */
describe("loveAnimal: banked claims", () => {
  const HOUR = 60 * 60 * 1000;
  const now = Date.now();
  const asleepAt = now - 20 * HOUR;

  const love = (chicken: Partial<Animal>) =>
    loveAnimal({
      state: {
        ...INITIAL_FARM,
        inventory: { "Petting Hand": new Decimal(1) },
        henHouse: {
          ...INITIAL_FARM.henHouse,
          animals: {
            c1: {
              id: "c1",
              type: "Chicken",
              state: "idle",
              createdAt: 0,
              experience: 1000,
              asleepAt,
              awakeAt: asleepAt + 24 * HOUR,
              lovedAt: 0,
              item: "Petting Hand",
              ...chicken,
            },
          },
        },
      },
      action: {
        type: "animal.loved",
        animal: "Chicken",
        id: "c1",
        item: "Petting Hand",
      },
      createdAt: now,
    }).henHouse.animals.c1;

  it("banks another claim when a banked animal's pet crosses a level", () => {
    // Claimed to L6 (660) with 1010 XP (L7): one owed. +25 = 1035 (L8): two
    const chicken = love({
      experience: 1010,
      claimedExperience: 660,
      state: "ready",
    });

    expect(chicken.state).toEqual("ready");
    expect(chicken.claimedExperience).toEqual(660);
    expect(getPendingClaims(chicken)).toEqual(2);
  });

  it("pins the claimed mark when a pet levels up an animal", () => {
    // 1000 XP (L7) + 25 = 1025 (L8)
    const chicken = love({});

    expect(chicken.state).toEqual("ready");
    expect(chicken.claimedExperience).toEqual(840);
    expect(getPendingClaims(chicken)).toEqual(1);
  });

  it("leaves a sick banked animal sick: only a cure makes it ready", () => {
    // Claimed to L6 (660) with 1010 XP (L7), sick. +25 = 1035 (L8): two owed
    const chicken = love({
      experience: 1010,
      claimedExperience: 660,
      state: "sick",
    });

    expect(chicken.state).toEqual("sick");
    expect(getPendingClaims(chicken)).toEqual(2);
  });

  it("keeps the one claim a ready animal from before banking owes", () => {
    // Ready at 1030 XP (L8): owes L8. +25 = 1055, still L8
    const chicken = love({ experience: 1030, state: "ready" });

    expect(chicken.state).toEqual("ready");
    expect(chicken.claimedExperience).toEqual(840);
    expect(getPendingClaims(chicken)).toEqual(1);
  });
});
