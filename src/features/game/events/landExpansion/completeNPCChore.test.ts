import { describe, expect, it, vi } from "vite-plus/test";
import type { GameState } from "features/game/types/game";
import { completeNPCChore } from "./completeNPCChore";
import { INITIAL_BUMPKIN, TEST_FARM } from "features/game/lib/constants";
import Decimal from "decimal.js-light";
import type { NpcChore } from "features/game/types/choreBoard";

describe("completeNPCChore", () => {
  const CHORE: NpcChore = {
    name: "CHOP_1_TREE",
    reward: { items: { Wood: 1 } },
    initialProgress: 0,
    startedAt: Date.now(),
  };

  it("throws an error if no chore exists for the NPC", () => {
    const state: GameState = {
      ...TEST_FARM,
      choreBoard: {
        chores: {},
      },
    };

    expect(() =>
      completeNPCChore({
        state,
        action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      }),
    ).toThrow("No chore exists for this NPC");
  });

  it("throws an error if the chore is already completed", () => {
    const state: GameState = {
      ...TEST_FARM,
      choreBoard: {
        chores: {
          "pumpkin' pete": { ...CHORE, completedAt: Date.now() },
        },
      },
    };

    expect(() =>
      completeNPCChore({
        state,
        action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      }),
    ).toThrow("Chore is already completed");
  });

  it("throws an error if chore requirements are not met", () => {
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
      },
      choreBoard: {
        chores: {
          "pumpkin' pete": CHORE,
        },
      },
    };

    expect(() =>
      completeNPCChore({
        state,
        action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      }),
    ).toThrow("Chore requirements not met");
  });

  it("completes the chore when requirements are met", () => {
    const state: GameState = {
      ...TEST_FARM,
      farmActivity: { "Tree Chopped": 1 },
      choreBoard: {
        chores: {
          "pumpkin' pete": CHORE,
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
    });

    expect(
      newState.choreBoard.chores["pumpkin' pete"]?.completedAt,
    ).toBeDefined();
  });

  it("completes the chore when requirements are met with initial progress", () => {
    const state: GameState = {
      ...TEST_FARM,
      farmActivity: { "Tree Chopped": 2 },
      choreBoard: {
        chores: {
          "pumpkin' pete": { ...CHORE, initialProgress: 1 },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
    });

    expect(
      newState.choreBoard.chores["pumpkin' pete"]?.completedAt,
    ).toBeDefined();
  });

  it("provides rewards when completing the chore", () => {
    const state: GameState = {
      ...TEST_FARM,
      farmActivity: { "Tree Chopped": 1 },
      choreBoard: {
        chores: {
          "pumpkin' pete": CHORE,
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
    });

    expect(newState.inventory.Wood).toEqual(new Decimal(1));
  });

  it("increases NPC friendship points when completing the chore", () => {
    const state: GameState = {
      ...TEST_FARM,
      farmActivity: { "Tree Chopped": 1 },
      choreBoard: {
        chores: {
          "pumpkin' pete": CHORE,
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
    });

    expect(newState.npcs?.["pumpkin' pete"]?.friendship?.points).toBe(1);
  });

  it("provides normal ticket rewards", () => {
    const state: GameState = {
      ...TEST_FARM,
      farmActivity: { "Tree Chopped": 1 },
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Amber Fossil"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: new Date("2024-10-22").getTime(),
    });

    expect(newState.inventory["Amber Fossil"]).toEqual(new Decimal(1));
  });

  it("provides VIP ticket rewards", () => {
    const state: GameState = {
      ...TEST_FARM,
      farmActivity: { "Tree Chopped": 1 },
      inventory: {
        "Lifetime Farmer Banner": new Decimal(1),
      },
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Amber Fossil"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: new Date("2024-10-22").getTime(),
    });

    expect(newState.inventory["Amber Fossil"]).toEqual(new Decimal(3));
  });

  it("provides +1 ticket rewards for Cowboy Hat at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          hat: "Cowboy Hat",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Horseshoe"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Horseshoe"]).toEqual(new Decimal(2));
  });

  it("provides +1 ticket rewards for Fish Hook Hat at Crabs and Traps", () => {
    const state: GameState = {
      ...TEST_FARM,
      farmActivity: { "Tree Chopped": 1 },
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          hat: "Fish Hook Hat",
        },
      },
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { Floater: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: new Date("2026-02-10").getTime(),
    });

    expect(newState.inventory.Floater).toEqual(new Decimal(2));
  });

  it("provides +1 ticket rewards for Cowboy Shirt at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          shirt: "Cowboy Shirt",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Horseshoe"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Horseshoe"]).toEqual(new Decimal(2));
  });

  it("provides +1 ticket rewards for Cowboy Trouser at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          pants: "Cowboy Trouser",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Horseshoe"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Horseshoe"]).toEqual(new Decimal(2));
  });

  it("stacks Cowboy Set boost at Bull Run Season", () => {
    const mockDate = new Date(2024, 11, 11);
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          hat: "Cowboy Hat",
          shirt: "Cowboy Shirt",
          pants: "Cowboy Trouser",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Horseshoe"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Horseshoe"]).toEqual(new Decimal(4));
  });

  it("does not provide +1 tickets when Cowboy Trouser is worn outside Bull Run Season", () => {
    const mockDate = new Date("2024-10-30T15:00:00Z");
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          pants: "Cowboy Trouser",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Horseshoe"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Horseshoe"]).toEqual(new Decimal(1));
  });

  it("provides +1 ticket rewards for Acorn Hat at Winds of Change", () => {
    const mockDate = new Date(2025, 2, 5);
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          hat: "Acorn Hat",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Timeshard"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Timeshard"]).toEqual(new Decimal(2));
  });
  it("stacks timeshard boosts at Winds of Change", () => {
    const mockDate = new Date(2025, 2, 5);
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          hat: "Acorn Hat",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      collectibles: {
        Igloo: [
          {
            id: "123",
            coordinates: { x: -1, y: -1 },
            createdAt: Date.now() - 100,
            readyAt: Date.now() - 100,
          },
        ],
        Hammock: [
          {
            id: "123",
            coordinates: { x: -1, y: -1 },
            createdAt: Date.now() - 100,
            readyAt: Date.now() - 100,
          },
        ],
      },
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { ["Timeshard"]: 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Timeshard"]).toEqual(new Decimal(4));
  });

  it("stacks Duende Set boost at Cave Dwellers", () => {
    const mockDate = new Date("2026-11-10T00:00:00Z");
    vi.useFakeTimers();
    vi.setSystemTime(mockDate);
    const state: GameState = {
      ...TEST_FARM,
      bumpkin: {
        ...INITIAL_BUMPKIN,
        equipped: {
          ...INITIAL_BUMPKIN.equipped,
          shoes: "Duende Shoes",
          pants: "Duende Pants",
          shirt: "Duende Shirt",
        },
      },
      farmActivity: { "Tree Chopped": 1 },
      inventory: {},
      choreBoard: {
        chores: {
          "pumpkin' pete": {
            ...CHORE,
            reward: { items: { "Duende Cap": 1 } },
          },
        },
      },
    };

    const newState = completeNPCChore({
      state,
      action: { type: "chore.fulfilled", npcName: "pumpkin' pete" },
      createdAt: mockDate.getTime(),
    });

    expect(newState.inventory["Duende Cap"]).toEqual(new Decimal(4));
  });
});
