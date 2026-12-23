import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { claimProduce } from "./claimProduce";
import { INITIAL_FARM } from "features/game/lib/constants";
import { ANIMAL_SLEEP_DURATION } from "./feedAnimal";
import type { Animal, GameState } from "features/game/types/game";
import { makeAnimalBuilding } from "features/game/lib/animals";

/**
 * INITIAL_FARM ships animal buildings EMPTY - `constructBuilding` seeds the
 * starter herd - so these tests, which assume a farm that already has animals,
 * build one explicitly.
 */
const FARM_WITH_HERDS: GameState = {
  ...INITIAL_FARM,
  henHouse: makeAnimalBuilding("Hen House"),
  barn: makeAnimalBuilding("Barn"),
};

describe("claimProduce", () => {
  const now = Date.now();
  const GAME_STATE: GameState = {
    ...FARM_WITH_HERDS,
    buildings: {
      "Hen House": [
        {
          id: "henHouse",
          readyAt: 0,
          createdAt: 0,
          coordinates: { x: 0, y: 0 },
        },
      ],
      Barn: [
        {
          id: "barn",
          readyAt: 0,
          createdAt: 0,
          coordinates: { x: 0, y: 0 },
        },
      ],
    },
  };

  it("throws an error if building does not exist", () => {
    expect(() =>
      claimProduce({
        state: {
          ...GAME_STATE,
          inventory: {
            Egg: new Decimal(1),
          },
          buildings: {},
          henHouse: {
            ...GAME_STATE.henHouse,
            animals: {
              xyz: {
                id: "xyz",
                type: "Chicken",
                createdAt: 0,
                state: "ready",
                experience: 60,
                asleepAt: 0,
                awakeAt: 0,
                lovedAt: 0,
                item: "Petting Hand",
              },
            },
          },
        },
        createdAt: now,
        action: {
          type: "produce.claimed",
          animal: "Chicken",
          id: "xyz",
        },
      }),
    ).toThrow("Building does not exist");
  });

  it("claims produce from a chicken and receives an egg", () => {
    const chickenId = "xyz";

    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Egg: new Decimal(1),
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: chickenId,
      },
    });

    expect(state.henHouse.animals[chickenId].state).toBe("idle");
    expect(state.henHouse.animals[chickenId].experience).toBe(60);
    expect(state.inventory.Egg).toStrictEqual(new Decimal(2));
  });

  it("applies Salt Lick (+5% produce) and decrements feed buff charges", () => {
    const chickenId = "xyz";

    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Egg: new Decimal(1),
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              feedBuff: { name: "Salt Lick", harvestsRemaining: 3 },
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: chickenId,
      },
    });

    expect(state.inventory.Egg).toStrictEqual(new Decimal("2.05"));
    expect(state.henHouse.animals[chickenId].feedBuff).toEqual({
      name: "Salt Lick",
      harvestsRemaining: 2,
    });
  });

  it("throws an error if animal is not in ready state", () => {
    const chickenId = "xyz";

    expect(() =>
      claimProduce({
        createdAt: now,
        state: {
          ...GAME_STATE,
          henHouse: {
            ...GAME_STATE.henHouse,
            animals: {
              [chickenId]: {
                id: chickenId,
                type: "Chicken",
                createdAt: 0,
                state: "idle",
                experience: 50,
                asleepAt: 0,
                lovedAt: 0,
                awakeAt: 0,
                item: "Petting Hand",
              },
            },
          },
        },
        action: {
          type: "produce.claimed",
          animal: "Chicken",
          id: chickenId,
        },
      }),
    ).toThrow("Animal is not ready to claim produce");
  });

  it("gives 2x eggs for chickens when Chicken Coop is placed", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Chicken Coop": new Decimal(1),
        },
        collectibles: {
          "Chicken Coop": [
            {
              id: "coop",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(2));
  });

  it("gives +0.1 eggs for chickens when a Rich Chicken is placed", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Rich Chicken": new Decimal(1),
        },
        collectibles: {
          "Rich Chicken": [
            {
              id: "rich",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              lovedAt: 0,
              awakeAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.1));
  });

  it("gives +0.1 eggs for chickens when an Undead Rooster is placed", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Undead Rooster": new Decimal(1),
        },
        collectibles: {
          "Undead Rooster": [
            {
              id: "undead",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              lovedAt: 0,
              awakeAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.1));
  });

  it("gives +0.2 eggs for chickens when an Ayam Cemani is placed", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Ayam Cemani": new Decimal(1),
        },
        collectibles: {
          "Ayam Cemani": [
            {
              id: "ayam",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.2));
  });

  it("gives +0.1 eggs for chickens when a Squid Chicken is placed", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Squid Chicken": new Decimal(1),
        },
        collectibles: {
          "Squid Chicken": [
            {
              id: "squid",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.1));
  });

  it("gives +0.25 yield for all produce for chickens when a Cattlegrim is being worn", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            hat: "Cattlegrim",
          },
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.25));
    expect(newState.inventory.Feather).toEqual(new Decimal(1.25));
  });

  it("reduces the sleep time by 5% if a Janitor Chicken is placed and ready", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Janitor Chicken": new Decimal(1),
        },
        collectibles: {
          "Janitor Chicken": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.95;

    expect(state.henHouse.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("reduces the sleep time by 2.5% if a Flamingo Chicken is placed and ready", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Flamingo Chicken": new Decimal(1),
        },
        collectibles: {
          "Flamingo Chicken": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.975;

    expect(state.henHouse.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("gives +0.1 eggs for chickens when an Ascended Chicken is placed", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Ascended Chicken": new Decimal(1),
        },
        collectibles: {
          "Ascended Chicken": [
            {
              id: "ascended",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.1));
  });

  it("does not boost eggs when an Ascended Chicken is only in the inventory", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Ascended Chicken": new Decimal(1),
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 60,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1));
  });

  it("gives +0.05 Wool for sheep when Ascended Sheep is placed", () => {
    const sheepId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Ascended Sheep": new Decimal(1),
        },
        collectibles: {
          "Ascended Sheep": [
            {
              id: "ascended-1",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [sheepId]: {
              id: sheepId,
              type: "Sheep",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: sheepId },
      createdAt: now,
    });

    expect(newState.inventory.Wool).toEqual(new Decimal(1.05));
  });

  it("reduces cow sleep time by 2.5% when an Ascended Cow is placed", () => {
    const cowId = "123";

    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Ascended Cow": new Decimal(1),
        },
        collectibles: {
          "Ascended Cow": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Cow",
        id: cowId,
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.975;

    expect(state.barn.animals[cowId].awakeAt).toEqual(boostedAwakeAt);
  });

  it("gives +0.25 yield for all produce for cows when a Cattlegrim is being worn", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            hat: "Cattlegrim",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Milk).toEqual(new Decimal(1.25));
    expect(newState.inventory.Leather).toEqual(new Decimal(1.25));
  });

  it("gives +0.1 yield for Milk for cows when a Spa Cow is placed", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Spa Cow": new Decimal(1),
        },
        collectibles: {
          "Spa Cow": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Milk).toEqual(new Decimal(1.1));
    expect(newState.inventory.Leather).toEqual(new Decimal(1));
  });

  it("gives +0.5 yield for Milk for cows when a Milk Apron is being worn", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            coat: "Milk Apron",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Milk).toEqual(new Decimal(1.5));
    expect(newState.inventory.Leather).toEqual(new Decimal(1));
  });

  it("gives +2 yield for Milk for cows when a Cowbell Necklace is being worn", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            necklace: "Cowbell Necklace",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Milk).toEqual(new Decimal(3));
    expect(newState.inventory.Leather).toEqual(new Decimal(1));
  });

  it("gives +0.25 yield for all produce for sheep when a Cattlegrim is being worn", () => {
    const sheepId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            hat: "Cattlegrim",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [sheepId]: {
              id: sheepId,
              type: "Sheep",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: sheepId },
      createdAt: now,
    });

    expect(newState.inventory.Wool).toEqual(new Decimal(1.25));
    expect(newState.inventory["Merino Wool"]).toEqual(new Decimal(1.25));
  });

  it("gives +0.1 eggs for chickens when a Bale is placed", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          Bale: new Decimal(1),
        },
        collectibles: {
          Bale: [
            {
              id: "bale",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.1));
    expect(newState.inventory.Feather).toEqual(new Decimal(1));
  });

  it("gives +1 Feather for chickens when Chicken Suit is worn", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {},
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            suit: "Chicken Suit",
          },
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Feather).toEqual(new Decimal(2));
  });

  it("gives +0.1 more produce for chickens when player has Barn Manager skill", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Barn Manager": new Decimal(1),
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(1.1));
    expect(newState.inventory.Feather).toEqual(new Decimal(1.1));
  });

  it("gives +0.1 more produce for cows when player has Barn Manager skill", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Barn Manager": new Decimal(1),
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Milk).toEqual(new Decimal(1.1));
    expect(newState.inventory.Leather).toEqual(new Decimal(1.1));
  });

  it("gives +0.1 more produce for sheep when player has Barn Manager skill", () => {
    const sheepId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Barn Manager": new Decimal(1),
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [sheepId]: {
              id: sheepId,
              type: "Sheep",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: sheepId },
      createdAt: now,
    });

    expect(newState.inventory.Wool).toEqual(new Decimal(1.1));
    expect(newState.inventory["Merino Wool"]).toEqual(new Decimal(1.1));
  });

  it("gives +0.1 Wool for sheep when Astronaut Sheep is placed", () => {
    const sheepId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Astronaut Sheep": new Decimal(1),
        },
        collectibles: {
          "Astronaut Sheep": [
            {
              id: "astro-1",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [sheepId]: {
              id: sheepId,
              type: "Sheep",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: sheepId },
      createdAt: now,
    });

    expect(newState.inventory.Wool).toEqual(new Decimal(1.1));
  });

  it("gives +0.25 Leather for cows when player has Moo-ver placed", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {},
        collectibles: {
          "Moo-ver": [
            {
              id: "rich",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Leather).toEqual(new Decimal(1.25));
  });

  it("gives +1 Leather for cows when player has Training Whistle equipped", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {},
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            necklace: "Training Whistle",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Leather).toEqual(new Decimal(2));
  });

  it("gives +2 Wool for sheeps when Black Sheep Onesie is worn", () => {
    const sheepID = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {},
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            onesie: "Black Sheep Onesie",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [sheepID]: {
              id: sheepID,
              type: "Sheep",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: sheepID },
      createdAt: now,
    });

    expect(newState.inventory["Wool"]).toEqual(new Decimal(3));
  });

  it("gives +1 Merino Wool for sheeps when Merino Jumper is worn", () => {
    const sheepID = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {},
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            shirt: "Merino Jumper",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [sheepID]: {
              id: sheepID,
              type: "Sheep",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: sheepID },
      createdAt: now,
    });

    expect(newState.inventory["Merino Wool"]).toEqual(new Decimal(2));
  });

  it("stacks the Barn Manager, Rich Chicken, Chicken Coop, and Bale yield boosts for eggs", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Barn Manager": new Decimal(1),
          "Rich Chicken": new Decimal(1),
          "Chicken Coop": new Decimal(1),
          Bale: new Decimal(1),
        },
        collectibles: {
          "Rich Chicken": [
            {
              id: "rich",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
          "Chicken Coop": [
            {
              id: "coop",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
          Bale: [
            {
              id: "bale",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 120,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.inventory.Egg).toEqual(new Decimal(2.3));
  });

  it("applies bud boosts", () => {
    const cowId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        buds: {
          1: {
            aura: "No Aura",
            colour: "Red",
            ears: "No Ears",
            stem: "Egg Head",
            type: "Retreat",
            coordinates: { x: 0, y: 0 },
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [cowId]: {
              id: cowId,
              type: "Cow",
              createdAt: 0,
              state: "ready",
              experience: 360,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: cowId },
      createdAt: now,
    });

    expect(newState.inventory.Milk).toEqual(new Decimal(1.2));
    expect(newState.inventory.Leather).toEqual(new Decimal(1.2));
  });

  it("reduces the sleep time by 10% if a Speed Chicken is placed and ready", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Speed Chicken": new Decimal(1),
          Hay: new Decimal(1),
        },
        collectibles: {
          "Speed Chicken": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.9;

    expect(state.henHouse.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("adds a time boost of -2 hours if El Pollo Veloz is placed", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "El Pollo Veloz": new Decimal(1),
          Hay: new Decimal(1),
        },
        collectibles: {
          "El Pollo Veloz": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const twoHoursInMs = 2 * 60 * 60 * 1000;
    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION - twoHoursInMs;

    expect(state.henHouse.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("doesn't stack the time boost of 10% if multiple Speed Chickens are placed and ready", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Speed Chicken": new Decimal(1),
          Hay: new Decimal(1),
        },
        collectibles: {
          "Speed Chicken": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
            {
              coordinates: { x: 1, y: 0 },
              createdAt: 0,
              id: "2",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.9;

    expect(state.henHouse.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("reduces the sleep time by 10% for a chicken if player has Wrangler skill", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Wrangler: new Decimal(1),
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.9;

    expect(state.henHouse.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("reduces the sleep time by 20% if Dream Scarf is worn and ready", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            necklace: "Dream Scarf",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              state: "ready",
              type: "Sheep",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Sheep",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.8;

    expect(state.barn.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("reduces the sleep time of Cow by 25% if Mammoth is placed and ready", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        collectibles: {
          Mammoth: [
            {
              id: "123",
              coordinates: { x: -1, y: -1 },
              createdAt: Date.now() - 100,
              readyAt: Date.now() - 100,
            },
          ],
        },
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              state: "ready",
              type: "Cow",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Cow",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.75;

    expect(state.barn.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("reduces the sleep time by 10% for a Cow if player has Wrangler skill", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Wrangler: new Decimal(1),
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              state: "ready",
              type: "Cow",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Cow",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.9;

    expect(state.barn.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("stacks the Wrangler and Speed Chicken speed boosts", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Wrangler: new Decimal(1),
          "Speed Chicken": new Decimal(1),
        },
        collectibles: {
          "Speed Chicken": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    // 0.9 * 0.9 = 0.81 (stacking multiplicatively)
    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.81;

    expect(state.henHouse.animals["0"].awakeAt).toBeCloseTo(boostedAwakeAt);
  });

  it("stacks all possible speed boosts for chickens", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Wrangler: new Decimal(1),
          "Speed Chicken": new Decimal(1),
          "El Pollo Veloz": new Decimal(1),
        },
        collectibles: {
          "Speed Chicken": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
          "El Pollo Veloz": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const twoHoursInMs = 2 * 60 * 60 * 1000;
    // First subtract 2 hours, then apply percentage reductions
    const afterFixedReduction = ANIMAL_SLEEP_DURATION - twoHoursInMs;
    const finalDuration = afterFixedReduction * 0.9 * 0.9; // Apply all 10% reductions
    const boostedAwakeAt = now + finalDuration;

    expect(state.henHouse.animals["0"].awakeAt).toBeCloseTo(boostedAwakeAt);
  });

  it("stacks all possible speed boosts for sheep", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Wrangler: new Decimal(1),
        },
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            necklace: "Dream Scarf",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              type: "Sheep",
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Sheep",
        id: "0",
      },
    });

    // 0.9 (Wrangler) * 0.8 (Dream Scarf) = 0.72
    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.72;

    expect(state.barn.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("applies the multiplier on all produce when a critical drop is hit with Buckaroo skill", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          skills: {
            Buckaroo: 1,
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              state: "ready",
              experience: 360,
              multiplier: 2,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Cow",
        id: "0",
      },
    });

    expect(state.inventory.Milk).toEqual(new Decimal(2));
    expect(state.inventory.Leather).toEqual(new Decimal(2));
  });

  it("tracks the bumpkin activity when a resource is collected", () => {
    const chickenId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        inventory: {
          "Barn Manager": new Decimal(1),
          "Rich Chicken": new Decimal(1),
          "Chicken Coop": new Decimal(1),
          Bale: new Decimal(1),
        },
        collectibles: {
          "Rich Chicken": [
            {
              id: "rich",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
          "Chicken Coop": [
            {
              id: "coop",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
          Bale: [
            {
              id: "bale",
              createdAt: now,
              coordinates: { x: 0, y: 0 },
              readyAt: now,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            [chickenId]: {
              id: chickenId,
              type: "Chicken",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
      createdAt: now,
    });

    expect(newState.farmActivity["Egg Collected"]).toEqual(1);
    expect(newState.farmActivity["Feather Collected"]).toEqual(1);
  });

  it("correctly applies El Pollo Veloz 2-hour reduction with percentage boosts", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "El Pollo Veloz": new Decimal(1),
          Wrangler: new Decimal(1),
        },
        collectibles: {
          "El Pollo Veloz": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Chicken",
        id: "0",
      },
    });

    const twoHoursInMs = 2 * 60 * 60 * 1000;
    // First subtract 2 hours, then apply 10% reduction
    const reducedDuration = (ANIMAL_SLEEP_DURATION - twoHoursInMs) * 0.9;
    const boostedAwakeAt = now + reducedDuration;

    expect(state.henHouse.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("reduces the sleep time by 25% if a Farm Dog is placed and ready", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Farm Dog": new Decimal(1),
        },
        collectibles: {
          "Farm Dog": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              state: "ready",
              type: "Sheep",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Sheep",
        id: "0",
      },
    });

    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.75;

    expect(state.barn.animals["0"].awakeAt).toEqual(boostedAwakeAt);
  });

  it("stacks Farm Dog boost with other speed boosts for sheep", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Farm Dog": new Decimal(1),
          Wrangler: new Decimal(1),
        },

        collectibles: {
          "Farm Dog": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              state: "ready",
              type: "Sheep",
              experience: 60,
            },
          },
        },
      },
      action: {
        type: "produce.claimed",
        animal: "Sheep",
        id: "0",
      },
    });

    // 0.75 (Farm Dog) * 0.9 (Wrangler) = 0.675
    const boostedAwakeAt = now + ANIMAL_SLEEP_DURATION * 0.675;

    expect(state.barn.animals["0"].awakeAt).toBeCloseTo(boostedAwakeAt);
  });

  it("gives +0.25 more produce for sheep when player has White Sheep Onesie wearable equipped", () => {
    const sheepId = "123";

    const newState = claimProduce({
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          equipped: {
            ...GAME_STATE.bumpkin?.equipped,
            onesie: "White Sheep Onesie",
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            [sheepId]: {
              id: sheepId,
              type: "Sheep",
              createdAt: 0,
              state: "ready",
              experience: 240,
              asleepAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              awakeAt: 0,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: sheepId },
      createdAt: now,
    });

    expect(newState.inventory.Wool).toEqual(new Decimal(1.25));
    expect(newState.inventory["Merino Wool"]).toEqual(new Decimal(1));
  });

  it("gives 0.1 more feathers when an Alien Chicken is placed", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Alien Chicken": new Decimal(1),
        },
        collectibles: {
          "Alien Chicken": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              experience: 240,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: "0" },
    });

    expect(state.inventory.Feather).toEqual(new Decimal(1.1));
  });

  it("gives 0.1 more merino wool when a Toxic Tuft is placed", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          "Toxic Tuft": new Decimal(1),
        },
        collectibles: {
          "Toxic Tuft": [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              type: "Sheep",
              state: "ready",
              experience: 240,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: "0" },
    });

    expect(state.inventory["Merino Wool"]).toEqual(new Decimal(1.1));
  });

  it("gives 0.1 more leather when a Mootant is placed", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        inventory: {
          Mootant: new Decimal(1),
        },
        collectibles: {
          Mootant: [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              type: "Cow",
              state: "ready",
              experience: 360,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: "0" },
    });

    expect(state.inventory.Leather).toEqual(new Decimal(1.1));
  });

  it("adds a mutant chicken if one is available on the chicken", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              reward: {
                items: [
                  {
                    name: "Alien Chicken",
                    amount: 1,
                  },
                ],
              },
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: "0" },
    });

    expect(state.inventory["Alien Chicken"]).toEqual(new Decimal(1));
  });

  it("removes a mutant chicken reward after it is claimed", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              state: "ready",
              reward: {
                items: [
                  {
                    name: "Alien Chicken",
                    amount: 1,
                  },
                ],
              },
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: "0" },
    });

    expect(state.inventory["Alien Chicken"]).toEqual(new Decimal(1));
    expect(state.henHouse.animals["0"].reward).toBeUndefined();
  });

  it("gives +0.2 Egg when Abundant Harvest is selected", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          skills: {
            "Abundant Harvest": 1,
          },
        },
        henHouse: {
          ...GAME_STATE.henHouse,
          animals: {
            "0": {
              ...GAME_STATE.henHouse.animals["0"],
              type: "Chicken",
              state: "ready",
              experience: 120,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Chicken", id: "0" },
    });

    expect(state.inventory.Egg).toEqual(new Decimal(1.2));
  });

  it("gives +0.2 Wool when Abundant Harvest is selected", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          skills: {
            "Abundant Harvest": 1,
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              type: "Sheep",
              state: "ready",
              experience: 120,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: "0" },
    });

    expect(state.inventory.Wool).toEqual(new Decimal(1.2));
  });

  it("gives +0.2 Milk when Abundant Harvest is selected", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          skills: {
            "Abundant Harvest": 1,
          },
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              type: "Cow",
              state: "ready",
              experience: 180,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: "0" },
    });

    expect(state.inventory.Milk).toEqual(new Decimal(1.2));
  });
  it("applies a Bale to Cow if the player has the Bale Economy skill", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          skills: {
            "Bale Economy": 1,
          },
        },
        collectibles: {
          Bale: [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              type: "Cow",
              state: "ready",
              experience: 180,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Cow", id: "0" },
    });

    expect(state.inventory.Milk).toEqual(new Decimal(1.1));
  });
  it("applies a Bale boost to Sheep if the player has the Bale Economy skill", () => {
    const state = claimProduce({
      createdAt: now,
      state: {
        ...GAME_STATE,
        bumpkin: {
          ...GAME_STATE.bumpkin,
          skills: {
            "Bale Economy": 1,
          },
        },
        collectibles: {
          Bale: [
            {
              coordinates: { x: 0, y: 0 },
              createdAt: 0,
              id: "1",
              readyAt: 0,
            },
          ],
        },
        barn: {
          ...GAME_STATE.barn,
          animals: {
            "0": {
              ...GAME_STATE.barn.animals["0"],
              type: "Sheep",
              state: "ready",
              experience: 180,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Sheep", id: "0" },
    });

    expect(state.inventory.Wool).toEqual(new Decimal(1.1));
  });

  // The two pet shrines are the only TEMPORARY sleep boosts, so they leave the
  // baked duration entirely and are derived from windows instead (see the
  // windowed describe below).
  describe("sleep boosts (pet shrines)", () => {
    it("speeds up Sheep sleep 1.35x if a Collie Shrine is placed and ready", () => {
      const state = claimProduce({
        state: {
          ...FARM_WITH_HERDS,
          buildings: {
            Barn: [
              {
                id: "barn",
                readyAt: now,
                createdAt: now,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
          barn: {
            level: 3,
            animals: {
              "0": {
                ...FARM_WITH_HERDS.barn.animals["0"],
                state: "ready",
                type: "Sheep",
                experience: 60,
              },
            },
          },
          collectibles: {
            "Collie Shrine": [
              {
                id: "collie",
                readyAt: now,
                createdAt: now,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
        },
        action: {
          type: "produce.claimed",
          animal: "Sheep",
          id: "0",
        },
        createdAt: now,
      });

      expect(state.barn.animals["0"].baseDurationMs).toEqual(
        ANIMAL_SLEEP_DURATION,
      );
      expect(state.barn.animals["0"].awakeAt).toEqual(
        now + ANIMAL_SLEEP_DURATION / 1.35,
      );
    });
    it("does not speed up chicken sleep if a Collie Shrine is placed and ready", () => {
      const state = claimProduce({
        state: {
          ...FARM_WITH_HERDS,
          buildings: {
            "Hen House": [
              {
                id: "henHouse",
                readyAt: now,
                createdAt: now,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
          henHouse: {
            level: 3,
            animals: {
              "0": {
                ...FARM_WITH_HERDS.henHouse.animals["0"],
                state: "ready",
                type: "Chicken",
                experience: 60,
              },
            },
          },
          collectibles: {
            "Collie Shrine": [
              {
                id: "collie",
                readyAt: now,
                createdAt: now,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
        },
        action: {
          type: "produce.claimed",
          animal: "Chicken",
          id: "0",
        },
        createdAt: now,
      });

      expect(state.henHouse.animals["0"].awakeAt).toEqual(
        now + ANIMAL_SLEEP_DURATION,
      );
    });
  });

  describe("windowed sleep", () => {
    const sleepingChicken = (game: GameState) =>
      claimProduce({
        state: {
          ...game,
          buildings: {
            "Hen House": [
              {
                id: "henHouse",
                readyAt: now,
                createdAt: now,
                coordinates: { x: 0, y: 0 },
              },
            ],
          },
          henHouse: {
            level: 3,
            animals: {
              "0": {
                ...FARM_WITH_HERDS.henHouse.animals["0"],
                state: "ready",
                type: "Chicken",
                experience: 60,
              },
            },
          },
        },
        action: { type: "produce.claimed", animal: "Chicken", id: "0" },
        createdAt: now,
      }).henHouse.animals["0"];

    it("stores the real asleepAt + a permanent-only baseDurationMs", () => {
      const animal = sleepingChicken(FARM_WITH_HERDS);

      expect(animal.asleepAt).toEqual(now);
      expect(animal.baseDurationMs).toEqual(ANIMAL_SLEEP_DURATION);
    });

    it("leaves the Bantam Shrine out of baseDurationMs and caches the projection", () => {
      const animal = sleepingChicken({
        ...FARM_WITH_HERDS,
        collectibles: {
          "Bantam Shrine": [
            {
              id: "bantam",
              readyAt: now,
              createdAt: now,
              coordinates: { x: 0, y: 0 },
            },
          ],
        },
      });

      expect(animal.baseDurationMs).toEqual(ANIMAL_SLEEP_DURATION);
      expect(animal.awakeAt).toEqual(now + ANIMAL_SLEEP_DURATION / 1.35);
    });
  });
});

describe("claimProduce: Mud", () => {
  const now = Date.now();

  const claim = (mud: Animal["mud"], feedBuff?: Animal["feedBuff"]) =>
    claimProduce({
      createdAt: now,
      state: {
        ...INITIAL_FARM,
        buildings: {
          ...INITIAL_FARM.buildings,
          Pigpen: [
            { coordinates: { x: 0, y: 0 }, createdAt: 0, id: "0", readyAt: 0 },
          ],
        },
        pigpen: {
          level: 1,
          animals: {
            "1": {
              id: "1",
              type: "Pig",
              createdAt: 0,
              state: "ready",
              experience: 200,
              asleepAt: 0,
              awakeAt: 0,
              lovedAt: 0,
              item: "Petting Hand",
              mud,
              feedBuff,
            },
          },
        },
      },
      action: { type: "produce.claimed", animal: "Pig", id: "1" },
    }).pigpen.animals["1"];

  it("spends one Mud charge per claim, like a treat", () => {
    expect(claim({ harvestsRemaining: 3 }).mud).toEqual({
      harvestsRemaining: 2,
    });
  });

  it("removes the Mud after its last charge", () => {
    expect(claim({ harvestsRemaining: 1 }).mud).toBeUndefined();
  });

  it("counts Mud and a treat down together, once each", () => {
    const pig = claim(
      { harvestsRemaining: 3 },
      { name: "Salt Lick", harvestsRemaining: 2 },
    );

    expect(pig.mud).toEqual({ harvestsRemaining: 2 });
    expect(pig.feedBuff).toEqual({ name: "Salt Lick", harvestsRemaining: 1 });
  });
});

describe("claimProduce: Truffle Seasoning (Chapter 16)", () => {
  const now = Date.now();
  const chickenId = "seasoned";

  const farm = (feedBuff?: Animal["feedBuff"]): GameState => ({
    ...FARM_WITH_HERDS,
    buildings: {
      "Hen House": [
        {
          id: "henHouse",
          readyAt: 0,
          createdAt: 0,
          coordinates: { x: 0, y: 0 },
        },
      ],
    },
    inventory: {},
    henHouse: {
      ...FARM_WITH_HERDS.henHouse,
      animals: {
        [chickenId]: {
          id: chickenId,
          type: "Chicken",
          createdAt: 0,
          state: "ready",
          experience: 60,
          asleepAt: 0,
          awakeAt: 0,
          lovedAt: 0,
          item: "Petting Hand",
          feedBuff,
        },
      },
    },
  });

  const claim = (state: GameState) =>
    claimProduce({
      createdAt: now,
      state,
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
    }).henHouse.animals[chickenId];

  it("halves the sleep the claim starts and spends its only charge on it", () => {
    const chicken = claim(
      farm({ name: "Truffle Seasoning", harvestsRemaining: 1 }),
    );

    expect(chicken.baseDurationMs).toEqual(ANIMAL_SLEEP_DURATION / 2);
    expect(chicken.awakeAt).toEqual(now + ANIMAL_SLEEP_DURATION / 2);
    expect(chicken.feedBuff).toBeUndefined();
  });

  it("keeps a Vibraphone's second charge for the sleep after", () => {
    const chicken = claim(
      farm({ name: "Truffle Seasoning", harvestsRemaining: 2 }),
    );

    expect(chicken.baseDurationMs).toEqual(ANIMAL_SLEEP_DURATION / 2);
    expect(chicken.feedBuff).toEqual({
      name: "Truffle Seasoning",
      harvestsRemaining: 1,
    });
  });

  it("sleeps the full day without a Seasoning", () => {
    expect(claim(farm()).baseDurationMs).toEqual(ANIMAL_SLEEP_DURATION);
    expect(
      claim(farm({ name: "Salt Lick", harvestsRemaining: 3 })).baseDurationMs,
    ).toEqual(ANIMAL_SLEEP_DURATION);
  });
});

/**
 * Chicken thresholds: L1 60, L2 120, L3 240, L4 360, L5 480, L6 660, L7 840,
 * L14 2400, L15 2720, then one max-level cycle every 320 XP.
 * Drops: L2 1 Egg; L3 1 Egg + 1 Feather; L4-L7 2 Eggs + 1 Feather;
 * L15 5 Eggs + 3 Feathers.
 */
describe("claimProduce: banked claims", () => {
  const now = Date.now();
  const chickenId = "banked";

  const farm = (chicken: Partial<Animal>): GameState => ({
    ...FARM_WITH_HERDS,
    buildings: {
      "Hen House": [
        {
          id: "henHouse",
          readyAt: 0,
          createdAt: 0,
          coordinates: { x: 0, y: 0 },
        },
      ],
    },
    inventory: {},
    henHouse: {
      ...FARM_WITH_HERDS.henHouse,
      animals: {
        [chickenId]: {
          id: chickenId,
          type: "Chicken",
          createdAt: 0,
          state: "ready",
          experience: 0,
          asleepAt: 0,
          awakeAt: 0,
          lovedAt: 0,
          item: "Petting Hand",
          ...chicken,
        },
      },
    },
  });

  const claim = (state: GameState, createdAt = now) =>
    claimProduce({
      createdAt,
      state,
      action: { type: "produce.claimed", animal: "Chicken", id: chickenId },
    });

  /** Claims every banked claim, waking the animal between each. */
  const claimAll = (state: GameState, from = now) => {
    let game = state;
    let createdAt = from;
    let claims = 0;

    while (game.henHouse.animals[chickenId].state === "ready") {
      game = claim(game, createdAt);
      createdAt += ANIMAL_SLEEP_DURATION;
      claims += 1;
    }

    return { game, claims };
  };

  it("pays the level after the claimed mark, not the XP level", () => {
    // Level 1 (60) fed to level 7 (860): the first claim pays level 2
    const state = claim(farm({ experience: 860, claimedExperience: 60 }));

    expect(state.inventory.Egg).toEqual(new Decimal(1));
    expect(state.inventory.Feather).toBeUndefined();
    expect(state.henHouse.animals[chickenId].claimedExperience).toEqual(120);
  });

  it("stays ready through its sleep while claims are banked", () => {
    const chicken = claim(farm({ experience: 860, claimedExperience: 60 }))
      .henHouse.animals[chickenId];

    expect(chicken.state).toEqual("ready");
    expect(chicken.asleepAt).toEqual(now);
    expect(chicken.awakeAt).toEqual(now + ANIMAL_SLEEP_DURATION);
  });

  it("pays every level from 2 to 7, one claim per wake", () => {
    const { game, claims } = claimAll(
      farm({ experience: 860, claimedExperience: 60 }),
    );

    expect(claims).toEqual(6);
    // Eggs 1 + 1 + 2 + 2 + 2 + 2, Feathers 0 + 1 + 1 + 1 + 1 + 1
    expect(game.inventory.Egg).toEqual(new Decimal(10));
    expect(game.inventory.Feather).toEqual(new Decimal(5));
    expect(game.henHouse.animals[chickenId].state).toEqual("idle");
    expect(game.henHouse.animals[chickenId].claimedExperience).toEqual(840);
  });

  it("banks max-level cycles too", () => {
    // Claimed to mark 15 (2720); 3400 XP is mark 17: two L15 claims
    const { game, claims } = claimAll(
      farm({ experience: 3400, claimedExperience: 2720 }),
    );

    expect(claims).toEqual(2);
    expect(game.inventory.Egg).toEqual(new Decimal(10));
    expect(game.inventory.Feather).toEqual(new Decimal(6));
    expect(game.henHouse.animals[chickenId].claimedExperience).toEqual(3360);
  });

  it("cannot claim while the animal sleeps", () => {
    const asleep = claim(farm({ experience: 860, claimedExperience: 60 }));

    expect(() => claim(asleep, now + ANIMAL_SLEEP_DURATION - 1)).toThrow(
      "Animal is asleep",
    );
  });

  it("claims an animal from before banking once, at its XP level", () => {
    const state = claim(farm({ experience: 130 }));

    // Level 2 pays 1 Egg
    expect(state.inventory.Egg).toEqual(new Decimal(1));
    expect(state.henHouse.animals[chickenId].state).toEqual("idle");
    expect(state.henHouse.animals[chickenId].claimedExperience).toEqual(120);
  });

  it("never moves the claimed mark past the XP", () => {
    // Inconsistent record: ready with nothing banked
    const state = claim(farm({ experience: 130, claimedExperience: 120 }));

    expect(state.henHouse.animals[chickenId].claimedExperience).toEqual(120);
    expect(state.henHouse.animals[chickenId].state).toEqual("idle");
  });

  describe("charges", () => {
    const banked = (feedBuff: Animal["feedBuff"], mud?: Animal["mud"]) =>
      farm({ experience: 860, claimedExperience: 60, feedBuff, mud });

    it("spends a Salt Lick charge and its bonus on every claim", () => {
      const state = claim(banked({ name: "Salt Lick", harvestsRemaining: 3 }));

      // Level 2: 1 Egg x 1.05
      expect(state.inventory.Egg).toEqual(new Decimal(1.05));
      expect(state.henHouse.animals[chickenId].feedBuff).toEqual({
        name: "Salt Lick",
        harvestsRemaining: 2,
      });
    });

    it("spends a Truffle Seasoning charge on every banked sleep", () => {
      const chicken = claim(
        banked({ name: "Truffle Seasoning", harvestsRemaining: 2 }),
      ).henHouse.animals[chickenId];

      expect(chicken.baseDurationMs).toEqual(ANIMAL_SLEEP_DURATION / 2);
      expect(chicken.feedBuff).toEqual({
        name: "Truffle Seasoning",
        harvestsRemaining: 1,
      });
    });

    it("keeps a Honey Treat charge until the claim that empties the bank", () => {
      const first = claim(
        banked({ name: "Honey Treat", harvestsRemaining: 2 }),
      );

      expect(first.henHouse.animals[chickenId].feedBuff).toEqual({
        name: "Honey Treat",
        harvestsRemaining: 2,
      });

      const { game } = claimAll(first, now + ANIMAL_SLEEP_DURATION);

      expect(game.henHouse.animals[chickenId].feedBuff).toEqual({
        name: "Honey Treat",
        harvestsRemaining: 1,
      });
    });

    it("spends a Honey Treat charge on a claim with nothing banked", () => {
      const state = claim(
        farm({
          experience: 130,
          feedBuff: { name: "Honey Treat", harvestsRemaining: 2 },
        }),
      );

      expect(state.henHouse.animals[chickenId].feedBuff).toEqual({
        name: "Honey Treat",
        harvestsRemaining: 1,
      });
    });
  });
});
