import { describe, expect, it } from "vite-plus/test";
import {
  EXPIRY_COOLDOWNS,
  isTemporaryCollectibleActive,
} from "features/game/lib/collectibleBuilt";
import { INITIAL_FARM } from "features/game/lib/constants";
import type { GameState } from "features/game/types/game";
import { PET_SHRINES } from "features/game/types/pets";
import { renewPetShrine } from "./renewPetShrine";

const HOUR = 60 * 60 * 1000;
const honeyFarm = (now: number) => ({
  flowers: {
    discovered: {},
    flowerBeds: {
      f1: {
        createdAt: 0,
        x: 0,
        y: 0,
        flower: { name: "Red Pansy" as const, plantedAt: now - HOUR },
      },
    },
  },
  beehives: {
    h1: {
      swarm: false,
      x: 3,
      y: 3,
      honey: { updatedAt: now - HOUR, produced: 0 },
      flowers: [
        {
          id: "f1",
          attachedAt: now - HOUR,
          attachedUntil: now + 11 * HOUR,
          rate: 1,
        },
      ],
    },
  },
});

describe("renewPetShrine", () => {
  const now = Date.now();
  it("requires that the pet shrine is placed", () => {
    expect(() =>
      renewPetShrine({
        state: {
          ...INITIAL_FARM,
          collectibles: {},
        },
        action: {
          type: "petShrine.renewed",
          name: "Fox Shrine",
          location: "farm",
          id: "1",
        },
        createdAt: now,
      }),
    ).toThrow("Invalid collectible");
  });

  it("requires that the pet shrine id matches the one in the state", () => {
    expect(() =>
      renewPetShrine({
        state: {
          ...INITIAL_FARM,
          collectibles: {
            "Fox Shrine": [
              {
                id: "2",
                createdAt: now,
                coordinates: { x: 1, y: 1 },
                readyAt: now,
              },
            ],
          },
        },
        action: {
          type: "petShrine.renewed",
          name: "Fox Shrine",
          location: "farm",
          id: "1",
        },
        createdAt: now,
      }),
    ).toThrow("Collectible does not exist");
  });

  it("requires the pet shrine is not already active", () => {
    expect(() =>
      renewPetShrine({
        state: {
          ...INITIAL_FARM,
          collectibles: {
            "Fox Shrine": [
              {
                id: "1",
                createdAt: now,
                coordinates: { x: 1, y: 1 },
                readyAt: now,
              },
            ],
          },
        },
        action: {
          type: "petShrine.renewed",
          name: "Fox Shrine",
          location: "farm",
          id: "1",
        },
        createdAt: now,
      }),
    ).toThrow("Collectible is still active");
  });

  const foxShrineCreatedAt = now - EXPIRY_COOLDOWNS["Fox Shrine"];

  it("requires that the player has enough ingredients", () => {
    expect(() =>
      renewPetShrine({
        state: {
          ...INITIAL_FARM,
          collectibles: {
            "Fox Shrine": [
              {
                id: "1",
                createdAt: foxShrineCreatedAt,
                coordinates: { x: 1, y: 1 },
                readyAt: foxShrineCreatedAt,
              },
            ],
          },
        },
        action: {
          type: "petShrine.renewed",
          name: "Fox Shrine",
          location: "farm",
          id: "1",
        },
        createdAt: now,
      }),
    ).toThrow("Insufficient ingredient: Acorn");
  });

  it("ensures that the cooldown is renewed", () => {
    const state: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Fox Shrine": [
          {
            id: "1",
            createdAt: foxShrineCreatedAt,
            coordinates: { x: 1, y: 1 },
            readyAt: foxShrineCreatedAt,
          },
        ],
      },
      inventory: {
        ...PET_SHRINES["Fox Shrine"].ingredients,
      },
    };

    expect(
      isTemporaryCollectibleActive({
        name: "Fox Shrine",
        game: state,
        now: Date.now(),
      }),
    ).toBe(false);

    const newState = renewPetShrine({
      state,
      action: {
        type: "petShrine.renewed",
        name: "Fox Shrine",
        location: "farm",
        id: "1",
      },
      createdAt: now,
    });
    const foxShrine = newState.collectibles["Fox Shrine"]?.find(
      (collectible) => collectible.id === "1",
    );
    expect(foxShrine?.createdAt).toBe(now);

    expect(
      isTemporaryCollectibleActive({
        name: "Fox Shrine",
        game: newState,
        now: Date.now(),
      }),
    ).toBe(true);
  });

  it("records the previous window in boostHistory when renewing a windowed pet shrine", () => {
    const cooldown = EXPIRY_COOLDOWNS["Sparrow Shrine"];
    const expiredCreatedAt = now - cooldown;
    const state: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Sparrow Shrine": [
          {
            id: "1",
            createdAt: expiredCreatedAt,
            coordinates: { x: 1, y: 1 },
            readyAt: expiredCreatedAt,
          },
        ],
      },
      inventory: { ...PET_SHRINES["Sparrow Shrine"].ingredients },
    };

    const newState = renewPetShrine({
      state,
      action: {
        type: "petShrine.renewed",
        name: "Sparrow Shrine",
        location: "farm",
        id: "1",
      },
      createdAt: now,
    });

    const shrine = newState.collectibles["Sparrow Shrine"]?.find(
      (collectible) => collectible.id === "1",
    );
    // createdAt reset to now…
    expect(shrine?.createdAt).toBe(now);
    // …and the OLD window preserved so in-progress crops keep their credit.
    expect(newState.boostHistory?.["Sparrow Shrine"]).toEqual([
      { from: expiredCreatedAt, to: expiredCreatedAt + cooldown },
    ]);
  });

  it("applies the Bear Shrine honey rate from the moment it is renewed", () => {
    const now = Date.now();
    const expiredAt = now - EXPIRY_COOLDOWNS["Bear Shrine"]! - 1;
    const state = renewPetShrine({
      state: {
        ...INITIAL_FARM,
        ...honeyFarm(now),
        collectibles: {
          "Bear Shrine": [
            {
              id: "1",
              createdAt: expiredAt,
              coordinates: { x: 10, y: 10 },
              readyAt: expiredAt,
            },
          ],
        },
        inventory: { ...PET_SHRINES["Bear Shrine"].ingredients },
      },
      action: {
        type: "petShrine.renewed",
        name: "Bear Shrine",
        location: "farm",
        id: "1",
      },
      createdAt: now,
    });

    expect(state.beehives.h1.honey.produced).toEqual(HOUR);
    expect(state.beehives.h1.flowers[0]).toEqual(
      expect.objectContaining({ attachedAt: now, rate: 1.5 }),
    );
  });
});
