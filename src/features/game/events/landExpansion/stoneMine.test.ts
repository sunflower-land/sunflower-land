import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { placeStone } from "./placeStone";
import { TEST_BUMPKIN } from "features/game/lib/bumpkinData";
import { EXPIRY_COOLDOWNS } from "features/game/lib/collectibleBuilt";
import { INITIAL_FARM, STONE_RECOVERY_TIME } from "features/game/lib/constants";
import { KNOWN_IDS } from "features/game/types";
import type { GameState, Rock } from "features/game/types/game";
import { prngChance } from "lib/prng";
import { getMineReadyAt } from "features/game/lib/resourceNodes";
import {
  mineStone,
  type LandExpansionStoneMineAction,
  getStoneDropAmount,
  getMinedAt,
} from "./stoneMine";

const now = Date.now();
const farmId = 1;

const GAME_STATE: GameState = {
  ...INITIAL_FARM,
  stones: {
    0: {
      createdAt: now,
      stone: {
        minedAt: 0,
      },
      x: 1,
      y: 1,
    },
    1: {
      createdAt: now,
      stone: {
        minedAt: 0,
      },
      x: 4,
      y: 1,
    },
  },
};

describe("mineStone", () => {
  beforeAll(() => {
    vi.useFakeTimers();
  });

  const itemId = KNOWN_IDS["Stone Rock"];

  // Helper to find a counter that doesn't trigger Native or Rock Golem
  function findNonCriticalCounter() {
    for (let counter = 0; counter < 100; counter++) {
      const nativeTriggers = prngChance({
        farmId,
        itemId,
        counter,
        chance: 20,
        criticalHitName: "Native",
      });
      const rockGolemTriggers = prngChance({
        farmId,
        itemId,
        counter,
        chance: 10,
        criticalHitName: "Rock Golem",
      });
      if (!nativeTriggers && !rockGolemTriggers) {
        return counter;
      }
    }
    return 0;
  }

  it("throws an error if no axes are left", () => {
    expect(() =>
      mineStone({
        state: { ...GAME_STATE, bumpkin: TEST_BUMPKIN },
        createdAt: now,
        action: {
          type: "stoneRock.mined",
          index: "0",
        },
        farmId,
      }),
    ).toThrow("Not enough pickaxes");
  });

  it("throws an error if stone does not exist", () => {
    expect(() =>
      mineStone({
        state: {
          ...GAME_STATE,
          bumpkin: TEST_BUMPKIN,
          inventory: {
            Pickaxe: new Decimal(2),
          },
        },
        createdAt: now,
        action: {
          type: "stoneRock.mined",
          index: "3",
        },
        farmId,
      }),
    ).toThrow("No rock");
  });

  it("throws an error if stone is not placed", () => {
    expect(() =>
      mineStone({
        state: {
          ...GAME_STATE,
          bumpkin: TEST_BUMPKIN,
          inventory: {
            Pickaxe: new Decimal(2),
          },
          stones: {
            0: {
              ...GAME_STATE.stones[0],
              x: undefined,
              y: undefined,
            },
          },
        },
        createdAt: now,
        action: {
          type: "stoneRock.mined",
          index: "0",
        },
        farmId,
      }),
    ).toThrow("Rock is not placed");
  });

  it("throws an error if stone is not ready", () => {
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(2),
        },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    };
    const game = mineStone(payload);

    // Try same payload
    expect(() =>
      mineStone({
        state: game,
        action: payload.action,
        createdAt: now,
        farmId,
      }),
    ).toThrow("Rock is still recovering");
  });

  it("mines stone", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    };

    const game = mineStone(payload);

    expect(game.inventory.Pickaxe).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(1));
  });

  it("mines multiple stone", () => {
    // Find two consecutive counters that don't trigger critical hits
    function findTwoNonCriticalCounters() {
      for (let counter = 0; counter < 100; counter++) {
        const first =
          !prngChance({
            farmId,
            itemId,
            counter,
            chance: 20,
            criticalHitName: "Native",
          }) &&
          !prngChance({
            farmId,
            itemId,
            counter,
            chance: 10,
            criticalHitName: "Rock Golem",
          });
        const second =
          !prngChance({
            farmId,
            itemId,
            counter: counter + 1,
            chance: 20,
            criticalHitName: "Native",
          }) &&
          !prngChance({
            farmId,
            itemId,
            counter: counter + 1,
            chance: 10,
            criticalHitName: "Rock Golem",
          });
        if (first && second) {
          return counter;
        }
      }
      return 0;
    }

    const startCounter = findTwoNonCriticalCounters();

    let game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(3),
        },
        farmActivity: { "Stone Rock Mined": startCounter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    game = mineStone({
      state: game,
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "1",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Pickaxe).toEqual(new Decimal(1));
    expect(game.inventory.Stone).toEqual(new Decimal(2));
  });

  it("mines stone after waiting", () => {
    // Find two consecutive counters that don't trigger critical hits
    function findTwoConsecutiveNonCriticalCounters() {
      for (let counter = 0; counter < 100; counter++) {
        const first =
          !prngChance({
            farmId,
            itemId,
            counter,
            chance: 20,
            criticalHitName: "Native",
          }) &&
          !prngChance({
            farmId,
            itemId,
            counter,
            chance: 10,
            criticalHitName: "Rock Golem",
          });
        const second =
          !prngChance({
            farmId,
            itemId,
            counter: counter + 1,
            chance: 20,
            criticalHitName: "Native",
          }) &&
          !prngChance({
            farmId,
            itemId,
            counter: counter + 1,
            chance: 10,
            criticalHitName: "Rock Golem",
          });
        if (first && second) {
          return counter;
        }
      }
      return 0;
    }

    const startCounter = findTwoConsecutiveNonCriticalCounters();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(2),
        },
        farmActivity: { "Stone Rock Mined": startCounter },
      },
      createdAt: Date.now(),
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    };
    let game = mineStone(payload);

    // 5 hours
    vi.advanceTimersByTime(5 * 60 * 60 * 1000);
    game = mineStone({
      ...payload,
      createdAt: Date.now(),
      state: game,
    });

    expect(game.inventory.Pickaxe).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(2));
  });

  it("applies rock golem critical hit when rock golem is placed and PRNG triggers", () => {
    // Find a counter that triggers Rock Golem but not Native
    function findRockGolemOnlyCounter() {
      for (let counter = 0; counter < 200; counter++) {
        const rockGolemTriggers = prngChance({
          farmId,
          itemId,
          counter,
          chance: 10,
          criticalHitName: "Rock Golem",
        });
        const nativeTriggers = prngChance({
          farmId,
          itemId,
          counter,
          chance: 20,
          criticalHitName: "Native",
        });
        if (rockGolemTriggers && !nativeTriggers) {
          return counter;
        }
      }
      throw new Error("Could not find Rock Golem only counter");
    }

    const rockGolemCounter = findRockGolemOnlyCounter();

    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Rock Golem": new Decimal(1),
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Rock Golem": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": rockGolemCounter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(3));
  });

  it("does not apply rock golem critical hit when rock golem not placed", () => {
    const counter = findNonCriticalCounter();
    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(1));
  });

  it("does not apply rock golem critical hit when PRNG doesn't trigger", () => {
    const counter = findNonCriticalCounter();
    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Rock Golem": new Decimal(1),
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Rock Golem": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(1));
  });

  it("adds 25% stone when Tunnel Mole (T1) is placed and ready", () => {
    const counter = findNonCriticalCounter();
    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Tunnel Mole": new Decimal(1),
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Tunnel Mole": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(1.25));
  });

  it("provides 325% stone with Tunnel Mole (T1) and Rock Golem critical hit when both are placed and PRNG triggers", () => {
    // Find a counter that triggers Rock Golem but not Native
    function findRockGolemOnlyCounter() {
      for (let counter = 0; counter < 200; counter++) {
        const rockGolemTriggers = prngChance({
          farmId,
          itemId,
          counter,
          chance: 10,
          criticalHitName: "Rock Golem",
        });
        const nativeTriggers = prngChance({
          farmId,
          itemId,
          counter,
          chance: 20,
          criticalHitName: "Native",
        });
        if (rockGolemTriggers && !nativeTriggers) {
          return counter;
        }
      }
      throw new Error("Could not find Rock Golem only counter");
    }

    const rockGolemCounter = findRockGolemOnlyCounter();

    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Tunnel Mole": new Decimal(1),
          "Rock Golem": new Decimal(1),
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Tunnel Mole": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
          "Rock Golem": [
            {
              id: "456",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": rockGolemCounter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(3.25));
  });

  it("adds +0.5 stone when stone rock is within Emerald Turtle AoE", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Emerald Turtle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 2, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    };

    const game = mineStone(payload);

    expect(game.inventory["Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(1.5));
  });

  it("sets the AOE last used time to now", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Emerald Turtle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 2, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    };

    const game = mineStone(payload);

    expect(game.aoe["Emerald Turtle"]).toEqual({
      "-1": {
        "0": now,
      },
    });
  });

  it("does not apply the AOE if the tile paid out after the rock was mined", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        stones: {
          ...GAME_STATE.stones,
          0: {
            ...GAME_STATE.stones[0],
            stone: { minedAt: now - STONE_RECOVERY_TIME * 1000 - 1 },
          },
        },
        collectibles: {
          "Emerald Turtle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 2, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        aoe: {
          "Emerald Turtle": {
            "-1": {
              "0": now,
            },
          },
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    };

    const game = mineStone(payload);

    expect(game.inventory.Stone).toEqual(new Decimal(1));
  });

  it("does apply the AOE if the AOE is ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Emerald Turtle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 2, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        aoe: {
          "Emerald Turtle": {
            "-1": {
              "0": now - STONE_RECOVERY_TIME * 1000,
            },
          },
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    };

    const game = mineStone(payload);

    expect(game.inventory.Stone).toEqual(new Decimal(1.5));
  });

  it("applies after a speed-boosted recovery when the tile paid out as the rock was mined", () => {
    // A Super Totem (2×) covering the whole recovery halves it. The tile paid out
    // when the rock was last mined, so the AOE applies again however fast the
    // rock recovered: no recovery duration is involved.
    const baseDurationMs = STONE_RECOVERY_TIME * 1000; // 4h of work
    const windowedDuration = baseDurationMs / 2; // 2h at 2×
    const counter = findNonCriticalCounter();

    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: { Pickaxe: new Decimal(1) },
        stones: {
          0: {
            createdAt: now,
            // 1ms past the windowed ready boundary so canMine (now > readyAt) passes.
            stone: { minedAt: now - windowedDuration - 1, baseDurationMs },
            x: 1,
            y: 1,
          },
        },
        collectibles: {
          "Super Totem": [
            {
              id: "totem",
              createdAt: now - windowedDuration - 1,
              coordinates: { x: 9, y: 9 },
              readyAt: now - windowedDuration - 1,
            },
          ],
          "Emerald Turtle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 2, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        aoe: {
          "Emerald Turtle": {
            "-1": {
              // Paid out when the rock was last mined.
              "0": now - windowedDuration - 1,
            },
          },
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(1.5));
  });

  it("does not add boost when stone rock is outside Emerald Turtle AoE", () => {
    const counter = findNonCriticalCounter();
    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Emerald Turtle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 3, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory["Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(1));
  });

  it("adds +0.1 stone when stone rock is within Tin Turtle AoE", () => {
    const counter = findNonCriticalCounter();
    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Tin Turtle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 2, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory["Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(1.1));
  });

  it("adds +0.1 stone when Stone Beetle is placed and ready", () => {
    const counter = findNonCriticalCounter();
    const game = mineStone({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          "Stone Beetle": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(1.1));
  });

  it("applies a bud boost", () => {
    const counter = findNonCriticalCounter();
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: TEST_BUMPKIN,
      inventory: {
        Pickaxe: new Decimal(1),
      },
      buds: {
        1: {
          aura: "No Aura",
          colour: "Green",
          type: "Cave",
          ears: "Ears",
          stem: "Egg Head",
          coordinates: {
            x: 0,
            y: 0,
          },
        },
      },
      farmActivity: { "Stone Rock Mined": counter },
    };

    const game = mineStone({
      state,
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory.Stone).toEqual(new Decimal(1.2));
  });

  it("adds +0.25 stone when a Faction Shield is equipped(Right Faction)", () => {
    const counter = findNonCriticalCounter();
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: {
        ...TEST_BUMPKIN,
        equipped: {
          ...TEST_BUMPKIN.equipped,
          secondaryTool: "Goblin Shield",
        },
      },
      faction: {
        name: "goblins",
        pledgedAt: 0,
        history: {},
        points: 0,
      },
      inventory: {
        Pickaxe: new Decimal(1),
      },
      farmActivity: { "Stone Rock Mined": counter },
    };

    const game = mineStone({
      state,
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory["Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(1.25));
  });

  it("Faction Shield boost is not applied if Different Faction", () => {
    const counter = findNonCriticalCounter();
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: {
        ...TEST_BUMPKIN,
        equipped: {
          ...TEST_BUMPKIN.equipped,
          secondaryTool: "Goblin Shield",
        },
      },
      faction: {
        name: "nightshades",
        pledgedAt: 0,
        history: {},
        points: 0,
      },
      inventory: {
        Pickaxe: new Decimal(1),
      },
      farmActivity: { "Stone Rock Mined": counter },
    };

    const game = mineStone({
      state,
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory["Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(1));
  });

  it("Faction Shield boost is not applied if No Faction", () => {
    const counter = findNonCriticalCounter();
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: {
        ...TEST_BUMPKIN,
        equipped: {
          ...TEST_BUMPKIN.equipped,
          secondaryTool: "Goblin Shield",
        },
      },
      inventory: {
        Pickaxe: new Decimal(1),
      },
      farmActivity: { "Stone Rock Mined": counter },
    };

    const game = mineStone({
      state,
      createdAt: now,
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      farmId,
    });

    expect(game.inventory["Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Stone).toEqual(new Decimal(1));
  });

  describe("getStoneDropAmount", () => {
    it("applies +0.1 Stone with Rock'N'Roll skill", () => {
      const counter = findNonCriticalCounter();
      const { amount } = getStoneDropAmount({
        game: {
          ...INITIAL_FARM,
          bumpkin: { ...TEST_BUMPKIN, skills: { "Rock'N'Roll": 1 } },
        },
        rock: {
          createdAt: now - 5 * 60 * 1000,
          stone: {
            minedAt: now - 5 * 60 * 1000,
          },
          x: 0,
          y: 0,
        },
        createdAt: now,
        id: "0",
        farmId,
        counter,
        itemId,
      });

      expect(amount.toNumber()).toEqual(1.1);
    });

    it("applies -0.5 Stone with Ferrous Favor skill", () => {
      const counter = findNonCriticalCounter();
      const { amount } = getStoneDropAmount({
        game: {
          ...INITIAL_FARM,
          bumpkin: { ...TEST_BUMPKIN, skills: { "Ferrous Favor": 1 } },
        },
        rock: {
          createdAt: now - 5 * 60 * 1000,
          stone: {
            minedAt: now - 5 * 60 * 1000,
          },
          x: 0,
          y: 0,
        },
        createdAt: now,
        id: "0",
        farmId,
        counter,
        itemId,
      });

      expect(amount.toNumber()).toEqual(0.5);
    });

    const stoneAmountWithSkills = (skills: Record<string, number>) => {
      const counter = findNonCriticalCounter();
      return getStoneDropAmount({
        game: {
          ...INITIAL_FARM,
          bumpkin: { ...TEST_BUMPKIN, skills },
        },
        rock: {
          createdAt: now - 5 * 60 * 1000,
          stone: { minedAt: now - 5 * 60 * 1000 },
          x: 0,
          y: 0,
        },
        createdAt: now,
        id: "0",
        farmId,
        counter,
        itemId,
      }).amount.toNumber();
    };

    it("applies +0.15 Stone with Rock'N'Roll at rank 2", () => {
      expect(stoneAmountWithSkills({ "Rock'N'Roll": 2 })).toEqual(1.15);
    });

    it("applies +0.2 Stone with Rock'N'Roll at rank 3", () => {
      expect(stoneAmountWithSkills({ "Rock'N'Roll": 3 })).toEqual(1.2);
    });

    it("applies +1.4 Stone with Rocky Favor at rank 2", () => {
      expect(stoneAmountWithSkills({ "Rocky Favor": 2 })).toEqual(2.4);
    });

    it("applies +1.8 Stone with Rocky Favor at rank 3", () => {
      expect(stoneAmountWithSkills({ "Rocky Favor": 3 })).toEqual(2.8);
    });

    it("applies -0.6 Stone with Ferrous Favor at rank 2", () => {
      expect(stoneAmountWithSkills({ "Ferrous Favor": 2 })).toEqual(0.4);
    });

    it("applies -0.7 Stone with Ferrous Favor at rank 3", () => {
      expect(stoneAmountWithSkills({ "Ferrous Favor": 3 })).toEqual(0.3);
    });

    it("applies +1 Native bonus drop via PRNG", () => {
      // Find a counter that triggers Native but not Rock Golem
      function findNativeOnlyCounter() {
        for (let counter = 0; counter < 200; counter++) {
          const nativeTriggers = prngChance({
            farmId,
            itemId,
            counter,
            chance: 20,
            criticalHitName: "Native",
          });
          const rockGolemTriggers = prngChance({
            farmId,
            itemId,
            counter,
            chance: 10,
            criticalHitName: "Rock Golem",
          });
          if (nativeTriggers && !rockGolemTriggers) {
            return counter;
          }
        }
        throw new Error("Could not find Native only counter");
      }

      const nativeCounter = findNativeOnlyCounter();
      const { amount } = getStoneDropAmount({
        game: INITIAL_FARM,
        rock: {
          createdAt: now - 5 * 60 * 1000,
          stone: {
            minedAt: now - 5 * 60 * 1000,
          },
          x: 0,
          y: 0,
        },
        createdAt: now,
        id: "0",
        farmId,
        counter: nativeCounter,
        itemId,
      });

      expect(amount.toNumber()).toEqual(2);
    });
  });

  describe("BumpkinActivity", () => {
    it("increments Stone Mined activity by 1 when 1 stone is mined", () => {
      const counter = findNonCriticalCounter();
      const bumpkin = {
        ...TEST_BUMPKIN,
      };
      const game = mineStone({
        state: {
          ...GAME_STATE,
          bumpkin: bumpkin,
          inventory: {
            Pickaxe: new Decimal(3),
          },
          farmActivity: { "Stone Rock Mined": counter },
        },
        createdAt: now,
        action: {
          type: "stoneRock.mined",
          index: "0",
        } as LandExpansionStoneMineAction,
        farmId,
      });

      expect(game.farmActivity["Stone Mined"]).toBe(1);
    });

    it("increments Stone Mined activity by 2 when 2 stones are mined", () => {
      // Find two consecutive counters that don't trigger critical hits
      function findTwoNonCriticalCounters() {
        for (let counter = 0; counter < 100; counter++) {
          const first =
            !prngChance({
              farmId,
              itemId,
              counter,
              chance: 20,
              criticalHitName: "Native",
            }) &&
            !prngChance({
              farmId,
              itemId,
              counter,
              chance: 10,
              criticalHitName: "Rock Golem",
            });
          const second =
            !prngChance({
              farmId,
              itemId,
              counter: counter + 1,
              chance: 20,
              criticalHitName: "Native",
            }) &&
            !prngChance({
              farmId,
              itemId,
              counter: counter + 1,
              chance: 10,
              criticalHitName: "Rock Golem",
            });
          if (first && second) {
            return counter;
          }
        }
        return 0;
      }

      const startCounter = findTwoNonCriticalCounters();
      const bumpkin = {
        ...TEST_BUMPKIN,
      };
      const state1 = mineStone({
        state: {
          ...GAME_STATE,
          bumpkin: bumpkin,
          inventory: {
            Pickaxe: new Decimal(3),
          },
          farmActivity: { "Stone Rock Mined": startCounter },
        },
        createdAt: now,
        action: {
          type: "stoneRock.mined",
          index: "0",
        } as LandExpansionStoneMineAction,
        farmId,
      });

      const game = mineStone({
        state: state1,
        createdAt: now,
        action: {
          type: "stoneRock.mined",
          index: "1",
        } as LandExpansionStoneMineAction,
        farmId,
      });

      expect(game.farmActivity["Stone Mined"]).toBe(2);
    });
  });

  it("stone replenishes faster with time warp", () => {
    const now = Date.now();
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Time Warp Totem": [
          {
            id: "123",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
      },
    };
    const { time, baseDurationMs } = getMinedAt({
      skills: {},
      game,
      createdAt: now,
    });

    // The totem is a 2× window, not folded into baseDurationMs.
    const BASE_MS = STONE_RECOVERY_TIME * 1000;
    const windowMs = EXPIRY_COOLDOWNS["Time Warp Totem"];
    const workInWindow = Math.min(BASE_MS, windowMs * 2);
    expect(time).toEqual(now);
    expect(baseDurationMs).toEqual(BASE_MS);
    expect(
      getMineReadyAt(
        {
          stone: { minedAt: time, baseDurationMs },
          x: 1,
          y: 1,
        },
        "Stone Rock",
        game,
      ),
    ).toBeCloseTo(now + workInWindow / 2 + (BASE_MS - workInWindow), 0);
  });

  it("stone replenishes faster with Super Totem", () => {
    const now = Date.now();
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Super Totem": [
          {
            id: "123",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
      },
    };
    const { time, baseDurationMs } = getMinedAt({
      skills: {},
      game,
      createdAt: now,
    });

    // The totem is a 2× window, not folded into baseDurationMs.
    const BASE_MS = STONE_RECOVERY_TIME * 1000;
    const windowMs = EXPIRY_COOLDOWNS["Super Totem"];
    const workInWindow = Math.min(BASE_MS, windowMs * 2);
    expect(time).toEqual(now);
    expect(baseDurationMs).toEqual(BASE_MS);
    expect(
      getMineReadyAt(
        {
          stone: { minedAt: time, baseDurationMs },
          x: 1,
          y: 1,
        },
        "Stone Rock",
        game,
      ),
    ).toBeCloseTo(now + workInWindow / 2 + (BASE_MS - workInWindow), 0);
  });

  it("reduces the cooldown further with Speed Miner at rank 2 (x0.75)", () => {
    const now = Date.now();
    const { time, baseDurationMs } = getMinedAt({
      skills: { "Speed Miner": 2 },
      createdAt: now,
      game: {
        ...GAME_STATE,
        bumpkin: { ...TEST_BUMPKIN, skills: { "Speed Miner": 2 } },
      },
    });
    expect(time).toEqual(now);
    expect(baseDurationMs).toEqual(STONE_RECOVERY_TIME * 0.75 * 1000);
  });

  it("reduces the cooldown further with Speed Miner at rank 3 (x0.7)", () => {
    const now = Date.now();
    const { time, baseDurationMs } = getMinedAt({
      skills: { "Speed Miner": 3 },
      createdAt: now,
      game: {
        ...GAME_STATE,
        bumpkin: { ...TEST_BUMPKIN, skills: { "Speed Miner": 3 } },
      },
    });
    expect(time).toEqual(now);
    expect(baseDurationMs).toEqual(STONE_RECOVERY_TIME * 0.7 * 1000);
  });

  it("does not apply an Ore Hourglass boost if expired", () => {
    const now = Date.now();
    const fourHoursAgo = now - 4 * 60 * 60 * 1000;

    const { time } = getMinedAt({
      skills: {},
      createdAt: now,
      game: {
        ...INITIAL_FARM,
        collectibles: {
          "Ore Hourglass": [
            {
              id: "123",
              createdAt: fourHoursAgo,
              coordinates: { x: 1, y: 1 },
              readyAt: fourHoursAgo,
            },
          ],
        },
      },
    });

    expect(time).toEqual(now);
  });

  it("applies a +0.1 boost if the player is on volcano island", () => {
    const counter = findNonCriticalCounter();
    const state = mineStone({
      state: {
        ...GAME_STATE,
        island: {
          type: "volcano",
        },
        inventory: {
          Pickaxe: new Decimal(1),
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      createdAt: now,
      farmId,
    });

    expect(state.inventory.Stone).toEqual(new Decimal(1.1));
  });

  it("applies the +0.1 volcano boost on ascension islands (e.g. spooky)", () => {
    const counter = findNonCriticalCounter();
    const state = mineStone({
      state: {
        ...GAME_STATE,
        island: {
          type: "spooky",
        },
        inventory: {
          Pickaxe: new Decimal(1),
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      action: {
        type: "stoneRock.mined",
        index: "0",
      } as LandExpansionStoneMineAction,
      createdAt: now,
      farmId,
    });

    expect(state.inventory.Stone).toEqual(new Decimal(1.1));
  });

  it("doesn't require pickaxes if Quarry is built", () => {
    const counter = findNonCriticalCounter();
    const state = mineStone({
      state: {
        ...GAME_STATE,
        inventory: {
          Pickaxe: new Decimal(1),
        },
        collectibles: {
          Quarry: [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now,
            },
          ],
        },
        farmActivity: { "Stone Rock Mined": counter },
      },
      action: {
        type: "stoneRock.mined",
        index: "0",
      },
      createdAt: now,
      farmId,
    });

    expect(state.inventory.Pickaxe).toEqual(new Decimal(1));
  });

  it("does not apply the Badger Shrine boost if expired", () => {
    const now = Date.now();
    const { time } = getMinedAt({
      game: {
        ...INITIAL_FARM,
        collectibles: {
          "Badger Shrine": [
            {
              id: "123",
              createdAt: now - EXPIRY_COOLDOWNS["Badger Shrine"],
              coordinates: { x: 1, y: 1 },
              readyAt: now,
            },
          ],
        },
      },
      createdAt: now,
      skills: {},
    });

    expect(time).toEqual(now);
  });
  describe("PRNG counter security", () => {
    it("always increments the counter after each mine", () => {
      const initialCounter = 100;

      let state: GameState = {
        ...INITIAL_FARM,
        bumpkin: TEST_BUMPKIN,
        inventory: { Pickaxe: new Decimal(10) },
        stones: {
          0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
          1: { createdAt: now, stone: { minedAt: 0 }, x: 2, y: 1 },
          2: { createdAt: now, stone: { minedAt: 0 }, x: 3, y: 1 },
        },
        farmActivity: { "Stone Rock Mined": initialCounter },
      };

      // Mine stone 0
      state = mineStone({
        farmId,
        state,
        createdAt: now,
        action: { type: "stoneRock.mined", index: "0" },
      });
      expect(state.farmActivity["Stone Rock Mined"]).toEqual(
        initialCounter + 1,
      );

      // Mine stone 1
      state = mineStone({
        farmId,
        state,
        createdAt: now,
        action: { type: "stoneRock.mined", index: "1" },
      });
      expect(state.farmActivity["Stone Rock Mined"]).toEqual(
        initialCounter + 2,
      );

      // Mine stone 2
      state = mineStone({
        farmId,
        state,
        createdAt: now,
        action: { type: "stoneRock.mined", index: "2" },
      });
      expect(state.farmActivity["Stone Rock Mined"]).toEqual(
        initialCounter + 3,
      );
    });

    it("counter increments even when Rock Golem triggers", () => {
      // Find a counter that triggers Rock Golem
      function findRockGolemTriggerCounter() {
        let counter = 0;
        while (counter < 1000) {
          if (
            prngChance({
              farmId,
              itemId,
              counter,
              chance: 10,
              criticalHitName: "Rock Golem",
            })
          ) {
            return counter;
          }
          counter++;
        }
        throw new Error("Could not find trigger counter");
      }

      const triggerCounter = findRockGolemTriggerCounter();

      const state: GameState = {
        ...INITIAL_FARM,
        bumpkin: TEST_BUMPKIN,
        inventory: { Pickaxe: new Decimal(10) },
        collectibles: {
          "Rock Golem": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        stones: {
          0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
        },
        farmActivity: { "Stone Rock Mined": triggerCounter },
      };

      const result = mineStone({
        farmId,
        state,
        createdAt: now,
        action: { type: "stoneRock.mined", index: "0" },
      });

      // Rock Golem should have triggered (extra stone)
      expect(result.inventory.Stone?.toNumber()).toBeGreaterThan(2);

      // Counter should STILL increment
      expect(result.farmActivity["Stone Rock Mined"]).toEqual(
        triggerCounter + 1,
      );
    });

    it("PRNG outcome is deterministic for the same counter", () => {
      const testCounter = 42;

      // Same inputs should always produce the same result
      const result1 = prngChance({
        farmId,
        itemId,
        counter: testCounter,
        chance: 10,
        criticalHitName: "Rock Golem",
      });

      const result2 = prngChance({
        farmId,
        itemId,
        counter: testCounter,
        chance: 10,
        criticalHitName: "Rock Golem",
      });

      expect(result1).toEqual(result2);
    });

    it("different counters produce different PRNG outcomes", () => {
      // Test that incrementing counter changes the outcome
      const results: boolean[] = [];

      for (let counter = 0; counter < 100; counter++) {
        results.push(
          prngChance({
            farmId,
            itemId,
            counter,
            chance: 10,
            criticalHitName: "Rock Golem",
          }),
        );
      }

      // With 10% chance over 100 tries, we should see both true and false
      const trueCount = results.filter((r) => r).length;
      const falseCount = results.filter((r) => !r).length;

      expect(trueCount).toBeGreaterThan(0);
      expect(falseCount).toBeGreaterThan(0);

      // Roughly 10% should be true (with some tolerance)
      expect(trueCount).toBeGreaterThan(2);
      expect(trueCount).toBeLessThan(25);
    });

    it("mining multiple stones uses sequential counters", () => {
      const initialCounter = 50;

      // Find which counters trigger Rock Golem
      const triggeringCounters: number[] = [];
      for (let c = initialCounter; c < initialCounter + 5; c++) {
        if (
          prngChance({
            farmId,
            itemId,
            counter: c,
            chance: 10,
            criticalHitName: "Rock Golem",
          })
        ) {
          triggeringCounters.push(c);
        }
      }

      let state: GameState = {
        ...INITIAL_FARM,
        bumpkin: TEST_BUMPKIN,
        inventory: { Pickaxe: new Decimal(10) },
        collectibles: {
          "Rock Golem": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        stones: {
          0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
          1: { createdAt: now, stone: { minedAt: 0 }, x: 2, y: 1 },
          2: { createdAt: now, stone: { minedAt: 0 }, x: 3, y: 1 },
          3: { createdAt: now, stone: { minedAt: 0 }, x: 4, y: 1 },
          4: { createdAt: now, stone: { minedAt: 0 }, x: 5, y: 1 },
        },
        farmActivity: { "Stone Rock Mined": initialCounter },
      };

      // Mine all 5 stones
      for (let i = 0; i < 5; i++) {
        state = mineStone({
          farmId,
          state,
          createdAt: now,
          action: { type: "stoneRock.mined", index: String(i) },
        });
      }

      // Verify counter incremented correctly
      expect(state.farmActivity["Stone Rock Mined"]).toEqual(
        initialCounter + 5,
      );
    });

    it("cannot reuse the same counter by mining same stone twice", () => {
      const initialCounter = 0;

      const state: GameState = {
        ...INITIAL_FARM,
        bumpkin: TEST_BUMPKIN,
        inventory: { Pickaxe: new Decimal(10) },
        stones: {
          0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
        },
        farmActivity: { "Stone Rock Mined": initialCounter },
      };

      // First mine
      const afterFirstMine = mineStone({
        farmId,
        state,
        createdAt: now,
        action: { type: "stoneRock.mined", index: "0" },
      });

      expect(afterFirstMine.farmActivity["Stone Rock Mined"]).toEqual(1);

      // Trying to mine the same stone again should fail (stone still recovering)
      expect(() =>
        mineStone({
          farmId,
          state: afterFirstMine,
          createdAt: now,
          action: { type: "stoneRock.mined", index: "0" },
        }),
      ).toThrow("Rock is still recovering");

      // Counter should still be 1 (not incremented by failed attempt)
      expect(afterFirstMine.farmActivity["Stone Rock Mined"]).toEqual(1);
    });

    it("counter persists across game state - no way to reset", () => {
      const highCounter = 9999;

      const state: GameState = {
        ...INITIAL_FARM,
        bumpkin: TEST_BUMPKIN,
        inventory: { Pickaxe: new Decimal(10) },
        stones: {
          0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
        },
        farmActivity: { "Stone Rock Mined": highCounter },
      };

      const result = mineStone({
        farmId,
        state,
        createdAt: now,
        action: { type: "stoneRock.mined", index: "0" },
      });

      // Counter should increment from the high value, not reset
      expect(result.farmActivity["Stone Rock Mined"]).toEqual(highCounter + 1);
    });
  });
});

describe("mineStone — speed windows", () => {
  const ONE_HOUR = 60 * 60 * 1000;
  const BASE_MS = STONE_RECOVERY_TIME * 1000;
  const mineFirstStone = (state: GameState) =>
    mineStone({
      state: {
        ...state,
        inventory: { ...state.inventory, Pickaxe: new Decimal(1) },
      },
      createdAt: now,
      action: { type: "stoneRock.mined", index: "0" },
      farmId,
    });

  it("stores the real mine time + base recovery (no back-dating) with no boosts", () => {
    const game = mineFirstStone({ ...GAME_STATE, bumpkin: TEST_BUMPKIN });

    expect(game.stones[0].stone.minedAt).toEqual(now);
    expect(game.stones[0].stone.baseDurationMs).toEqual(BASE_MS);
    expect(game.stones[0].stone.boostedTime).toEqual(0);
  });

  it("folds a permanent Speed Miner boost into baseDurationMs, not back-dating", () => {
    const game = mineFirstStone({
      ...GAME_STATE,
      bumpkin: { ...TEST_BUMPKIN, skills: { "Speed Miner": 1 } },
    });

    expect(game.stones[0].stone.minedAt).toEqual(now);
    expect(game.stones[0].stone.baseDurationMs).toEqual(BASE_MS * 0.8);
    expect(game.stones[0].stone.boostedTime).toEqual(0);
  });

  it("excludes a temporary Ore Hourglass from baseDurationMs (applied as a window)", () => {
    const game = mineFirstStone({
      ...GAME_STATE,
      bumpkin: TEST_BUMPKIN,
      collectibles: {
        "Ore Hourglass": [
          {
            id: "1",
            createdAt: now - 100,
            coordinates: { x: 1, y: 1 },
            readyAt: now - 100,
          },
        ],
      },
    });

    // Not reduced — the 2× is derived live over the recovery instead.
    expect(game.stones[0].stone.minedAt).toEqual(now);
    expect(game.stones[0].stone.baseDurationMs).toEqual(BASE_MS);
  });

  it("recovers 2× faster with an active Ore Hourglass (getMineReadyAt)", () => {
    const rock: Rock = {
      stone: { minedAt: now, baseDurationMs: BASE_MS },
      x: 1,
      y: 1,
    };
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Ore Hourglass": [
          {
            id: "1",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
      },
    };

    expect(getMineReadyAt(rock, "Stone Rock", game)).toBeCloseTo(
      now + BASE_MS / 2,
      0,
    );
  });

  it("recovers 1.35× faster with an active Badger Shrine (getMineReadyAt)", () => {
    const rock: Rock = {
      stone: { minedAt: now, baseDurationMs: BASE_MS },
      x: 1,
      y: 1,
    };
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Badger Shrine": [
          {
            id: "1",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
      },
    };

    expect(getMineReadyAt(rock, "Stone Rock", game)).toBeCloseTo(
      now + BASE_MS / 1.35,
      0,
    );
  });

  it("credits only the overlap for an Ore Hourglass placed mid-recovery (retroactive)", () => {
    // Mined 1h ago with no boost: 1h of work already accrued at 1×.
    const rock: Rock = {
      stone: { minedAt: now - ONE_HOUR, baseDurationMs: BASE_MS },
      x: 1,
      y: 1,
    };
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Ore Hourglass": [
          {
            id: "1",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
      },
    };

    // Remaining work (BASE_MS - 1h) now accrues at 2×.
    expect(getMineReadyAt(rock, "Stone Rock", game)).toBeCloseTo(
      now + (BASE_MS - ONE_HOUR) / 2,
      0,
    );
  });

  it("merges Super Totem & Time Warp Totem so they don't stack (2×, not 4×)", () => {
    const rock: Rock = {
      stone: { minedAt: now, baseDurationMs: BASE_MS },
      x: 1,
      y: 1,
    };
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Super Totem": [
          {
            id: "1",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
        "Time Warp Totem": [
          {
            id: "2",
            createdAt: now,
            coordinates: { x: 2, y: 2 },
            readyAt: now,
          },
        ],
      },
    };

    expect(getMineReadyAt(rock, "Stone Rock", game)).toBeCloseTo(
      now + BASE_MS / 2,
      0,
    );
  });

  it("falls back to base recovery for a legacy rock (no baseDurationMs)", () => {
    const rock: Rock = { stone: { minedAt: now }, x: 1, y: 1 };
    expect(getMineReadyAt(rock, "Stone Rock", INITIAL_FARM)).toEqual(
      now + BASE_MS,
    );
  });

  describe("Emerald Turtle: once per rock cycle", () => {
    const base = STONE_RECOVERY_TIME * 1000;
    const t0 = now - 20 * base;

    const turtleState = (aoeLastUsedAt: number) => ({
      ...GAME_STATE,
      bumpkin: TEST_BUMPKIN,
      inventory: {
        "Stone Rock": new Decimal(2),
        Pickaxe: new Decimal(1),
      },
      collectibles: {
        "Emerald Turtle": [
          {
            id: "123",
            createdAt: t0,
            coordinates: { x: 2, y: 1 },
            readyAt: t0,
          },
        ],
      },
      aoe: { "Emerald Turtle": { "-1": { "0": aoeLastUsedAt } } },
    });

    // Rock "0" sits at (1, 1), inside the Emerald Turtle's AOE at (2, 1).
    const mineRock = ({
      rock,
      aoeLastUsedAt,
      mineAt,
    }: {
      rock: Rock;
      aoeLastUsedAt: number;
      mineAt: number;
    }) =>
      mineStone({
        state: {
          ...turtleState(aoeLastUsedAt),
          stones: { ...GAME_STATE.stones, 0: { ...rock, x: 1, y: 1 } },
        },
        action: { type: "stoneRock.mined", index: "0" },
        createdAt: mineAt,
        farmId,
      });

    const turtleCell = (game: GameState) =>
      game.aoe["Emerald Turtle"]?.["-1"]?.["0"];

    it("records when the rock's next cycle started", () => {
      const mineAt = t0 + base + 1;
      const game = mineRock({
        rock: { createdAt: t0, stone: { minedAt: t0, baseDurationMs: base } },
        aoeLastUsedAt: t0 - 1,
        mineAt,
      });

      expect(game.stones[0].stone.cycleStartedAt).toBe(mineAt);
    });

    it("applies when the rock's cycle started at the tile's last bonus", () => {
      const mineAt = t0 + base + 1;
      const game = mineRock({
        rock: {
          createdAt: t0,
          stone: { minedAt: t0, cycleStartedAt: t0, baseDurationMs: base },
        },
        aoeLastUsedAt: t0,
        mineAt,
      });

      expect(turtleCell(game)).toBe(mineAt);
    });

    it("does not apply when the tile's last bonus came after the rock's cycle started, however long ago", () => {
      const game = mineRock({
        rock: {
          createdAt: t0,
          stone: { minedAt: t0, cycleStartedAt: t0, baseDurationMs: base },
        },
        aoeLastUsedAt: t0 + 1,
        mineAt: t0 + 10 * base,
      });

      expect(turtleCell(game)).toBe(t0 + 1);
    });

    it("applies to a never-mined rock created after the tile's last bonus", () => {
      const mineAt = t0 + base;
      const game = mineRock({
        rock: { createdAt: t0 + 1, stone: { minedAt: 0 } },
        aoeLastUsedAt: t0,
        mineAt,
      });

      expect(turtleCell(game)).toBe(mineAt);
    });

    it("does not apply to a never-mined rock created before the tile's last bonus", () => {
      const game = mineRock({
        rock: { createdAt: t0, stone: { minedAt: 0 } },
        aoeLastUsedAt: t0 + 1,
        mineAt: t0 + 10 * base,
      });

      expect(turtleCell(game)).toBe(t0 + 1);
    });

    // Lift rock "0" at `removedAt`, re-place it at `placedAt`, then mine it at
    // `mineAt` with the Emerald Turtle cell last used at `aoeLastUsedAt`.
    const liftPlaceAndMine = ({
      removedAt,
      placedAt,
      mineAt,
      aoeLastUsedAt,
      withCycleStart = true,
    }: {
      removedAt: number;
      placedAt: number;
      mineAt: number;
      aoeLastUsedAt: number;
      // false: a rock mined before `cycleStartedAt` existed.
      withCycleStart?: boolean;
    }) => {
      const placed = placeStone({
        state: {
          ...turtleState(aoeLastUsedAt),
          buildings: {},
          stones: {
            0: {
              createdAt: t0,
              stone: {
                minedAt: t0,
                ...(withCycleStart ? { cycleStartedAt: t0 } : {}),
                baseDurationMs: base,
              },
              removedAt,
            },
            1: GAME_STATE.stones[1],
          },
        },
        action: {
          type: "stone.placed",
          name: "Stone Rock",
          id: "0",
          coordinates: { x: 1, y: 1 },
        },
        createdAt: placedAt,
      });

      return mineStone({
        state: placed,
        action: { type: "stoneRock.mined", index: "0" },
        createdAt: mineAt,
        farmId,
      });
    };

    it("does not apply to a rock lifted mid-recovery onto a tile that paid out after it was mined", () => {
      const placedAt = t0 + 5 * base;
      const game = liftPlaceAndMine({
        removedAt: t0 + base / 2,
        placedAt,
        mineAt: placedAt + base / 2 + 1,
        aoeLastUsedAt: t0 + base,
      });

      expect(turtleCell(game)).toBe(t0 + base);
    });

    it("does not apply to a rock lifted after recovering onto a tile that paid out after it was mined", () => {
      const placedAt = t0 + 5 * base;
      const game = liftPlaceAndMine({
        removedAt: t0 + 2 * base,
        placedAt,
        mineAt: placedAt + 1,
        aoeLastUsedAt: t0 + 3 * base,
      });

      expect(turtleCell(game)).toBe(t0 + 3 * base);
    });

    it("does not apply to an older rock (no cycleStartedAt) lifted onto a tile that paid out after it was mined", () => {
      const placedAt = t0 + 5 * base;
      const game = liftPlaceAndMine({
        removedAt: t0 + base / 2,
        placedAt,
        mineAt: placedAt + base / 2 + 1,
        aoeLastUsedAt: t0 + base,
        withCycleStart: false,
      });

      expect(turtleCell(game)).toBe(t0 + base);
    });

    it("applies to a lifted rock that was mined after the tile's last bonus", () => {
      const placedAt = t0 + 5 * base;
      const mineAt = placedAt + base / 2 + 1;
      const game = liftPlaceAndMine({
        removedAt: t0 + base / 2,
        placedAt,
        mineAt,
        aoeLastUsedAt: t0 - 1,
      });

      expect(turtleCell(game)).toBe(mineAt);
    });
  });
});
