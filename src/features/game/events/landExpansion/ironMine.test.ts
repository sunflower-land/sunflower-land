import { describe, expect, it, vi } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { placeIron } from "./placeIron";
import { TEST_BUMPKIN } from "features/game/lib/bumpkinData";
import { INITIAL_FARM, IRON_RECOVERY_TIME } from "features/game/lib/constants";
import { KNOWN_IDS } from "features/game/types";
import type { GameState, Rock } from "features/game/types/game";
import { prngChance } from "lib/prng";
import { getMineReadyAt } from "features/game/lib/resourceNodes";
import { EXPIRY_COOLDOWNS } from "features/game/lib/collectibleBuilt";
import {
  getMinedAt,
  type LandExpansionIronMineAction,
  mineIron,
} from "./ironMine";

const now = Date.now();
const farmId = 1;

const GAME_STATE: GameState = {
  ...INITIAL_FARM,
  iron: {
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

describe("mineIron", () => {
  const itemId = KNOWN_IDS["Iron Rock"];

  // Helper to find a counter that doesn't trigger Native
  function findNonCriticalCounter() {
    for (let counter = 0; counter < 100; counter++) {
      const nativeTriggers = prngChance({
        farmId,
        itemId,
        counter,
        chance: 20,
        criticalHitName: "Native",
      });
      if (!nativeTriggers) {
        return counter;
      }
    }
    return 0;
  }

  it("throws an error if no pickaxes are left", () => {
    expect(() =>
      mineIron({
        state: { ...GAME_STATE, bumpkin: TEST_BUMPKIN },
        createdAt: now,
        action: {
          type: "ironRock.mined",
          index: "0",
        },
        farmId,
      }),
    ).toThrow("No pickaxes left");
  });

  it("throws an error if iron does not exist", () => {
    expect(() =>
      mineIron({
        state: {
          ...GAME_STATE,
          bumpkin: TEST_BUMPKIN,
          inventory: {
            "Stone Pickaxe": new Decimal(2),
          },
        },
        createdAt: now,
        action: {
          type: "ironRock.mined",
          index: "3",
        },
        farmId,
      }),
    ).toThrow("No iron");
  });

  it("throws an error if iron is not placed", () => {
    expect(() =>
      mineIron({
        state: {
          ...GAME_STATE,
          bumpkin: TEST_BUMPKIN,
          iron: {
            0: {
              ...GAME_STATE.iron[0],
              createdAt: 0,
              x: undefined,
              y: undefined,
            },
          },
        },
        createdAt: now,
        action: {
          type: "ironRock.mined",
          index: "0",
        },
        farmId,
      }),
    ).toThrow("Iron rock is not placed");
  });

  it("throws an error if iron is not ready", () => {
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };
    const game = mineIron(payload);

    // Try same payload
    expect(() =>
      mineIron({
        state: game,
        action: payload.action,
        createdAt: now,
        farmId,
      }),
    ).toThrow("Iron is still recovering");
  });

  it("mines iron", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(1),
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Iron).toEqual(new Decimal(1));
  });

  it("mines multiple iron", () => {
    // Find two consecutive counters that don't trigger critical hits
    function findTwoNonCriticalCounters() {
      for (let counter = 0; counter < 100; counter++) {
        const first = !prngChance({
          farmId,
          itemId,
          counter,
          chance: 20,
          criticalHitName: "Native",
        });
        const second = !prngChance({
          farmId,
          itemId,
          counter: counter + 1,
          chance: 20,
          criticalHitName: "Native",
        });
        if (first && second) {
          return counter;
        }
      }
      return 0;
    }

    const startCounter = findTwoNonCriticalCounters();

    let game = mineIron({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(3),
        },
        farmActivity: { "Iron Rock Mined": startCounter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    });

    game = mineIron({
      state: game,
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "1",
      } as LandExpansionIronMineAction,
      farmId,
    });

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(1));
    expect(game.inventory.Iron).toEqual(new Decimal(2));
  });

  it("mines iron after waiting", () => {
    vi.useFakeTimers();

    // Find two consecutive counters that don't trigger critical hits
    function findTwoNonCriticalCounters() {
      for (let counter = 0; counter < 100; counter++) {
        const first = !prngChance({
          farmId,
          itemId,
          counter,
          chance: 20,
          criticalHitName: "Native",
        });
        const second = !prngChance({
          farmId,
          itemId,
          counter: counter + 1,
          chance: 20,
          criticalHitName: "Native",
        });
        if (first && second) {
          return counter;
        }
      }
      return 0;
    }

    const startCounter = findTwoNonCriticalCounters();

    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        farmActivity: { "Iron Rock Mined": startCounter },
      },
      createdAt: Date.now(),
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };
    let game = mineIron(payload);

    // 13 hours
    vi.advanceTimersByTime(13 * 60 * 60 * 1000);
    game = mineIron({
      ...payload,
      createdAt: Date.now(),
      state: game,
    });

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Iron?.toNumber()).toBe(2);

    vi.useRealTimers();
  });

  it("adds 25% iron when Rocky the Mole (T2) is placed and ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        collectibles: {
          "Rocky the Mole": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1.25));
  });

  it("does not apply boost when Rocky the Mole (T2) is placed but not ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        collectibles: {
          "Rocky the Mole": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now + 10 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1));
  });

  it("does not stack and only adds 25% iron when T2 and T3 are placed and ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        collectibles: {
          "Rocky the Mole": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
          Nugget: [
            {
              id: "456",
              createdAt: now,
              coordinates: { x: 2, y: 2 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1.25));
  });

  it("does not apply boost when Iron Idol is placed but not ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        collectibles: {
          "Iron Idol": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 1, y: 1 },
              readyAt: now + 10 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1));
  });

  it("adds +1 iron when Iron Idol is placed and ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        iron: {
          0: {
            createdAt: now,
            stone: {
              minedAt: 0,
            },
            x: 1,
            y: 1,
          },
        },
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        collectibles: {
          "Iron Idol": [
            {
              id: "123",
              createdAt: 0,
              coordinates: { x: 1, y: 1 },
              readyAt: 0,
            },
          ],
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(2));
  });

  it("adds +0.1 iron when Iron Beetle is placed and ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        iron: {
          0: {
            createdAt: now,
            stone: {
              minedAt: 0,
            },
            x: 1,
            y: 1,
          },
        },
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        collectibles: {
          "Iron Beetle": [
            {
              id: "123",
              createdAt: 0,
              coordinates: { x: 1, y: 1 },
              readyAt: 0,
            },
          ],
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1.1));
  });

  it("adds +0.1 iron with Iron Bumpkin Skill", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        iron: {
          0: {
            createdAt: now,
            stone: {
              minedAt: 0,
            },
            x: 1,
            y: 1,
          },
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          skills: {
            "Iron Bumpkin": 1,
          },
        },
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1.1));
  });

  it("adds +1 iron with Ferrous Favor Skill", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        iron: {
          0: {
            createdAt: now,
            stone: {
              minedAt: 0,
            },
            x: 1,
            y: 1,
          },
        },
        bumpkin: {
          ...TEST_BUMPKIN,
          skills: {
            "Ferrous Favor": 1,
          },
        },
        inventory: {
          "Stone Pickaxe": new Decimal(2),
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(2));
  });

  const ironAmountWithSkills = (skills: Record<string, number>) => {
    const counter = findNonCriticalCounter();
    const game = mineIron({
      state: {
        ...GAME_STATE,
        iron: {
          0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
        },
        bumpkin: { ...TEST_BUMPKIN, skills },
        inventory: { "Stone Pickaxe": new Decimal(2) },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    });
    return game.inventory.Iron;
  };

  it("adds +0.15 iron with Iron Bumpkin at rank 2", () => {
    expect(ironAmountWithSkills({ "Iron Bumpkin": 2 })).toEqual(
      new Decimal(1.15),
    );
  });

  it("adds +0.2 iron with Iron Bumpkin at rank 3", () => {
    expect(ironAmountWithSkills({ "Iron Bumpkin": 3 })).toEqual(
      new Decimal(1.2),
    );
  });

  it("adds +1.5 iron with Ferrous Favor at rank 2", () => {
    expect(ironAmountWithSkills({ "Ferrous Favor": 2 })).toEqual(
      new Decimal(2.5),
    );
  });

  it("adds +2 iron with Ferrous Favor at rank 3", () => {
    expect(ironAmountWithSkills({ "Ferrous Favor": 3 })).toEqual(
      new Decimal(3),
    );
  });

  it("removes 0.6 iron with Rocky Favor debuff at rank 2", () => {
    expect(ironAmountWithSkills({ "Rocky Favor": 2 })).toEqual(
      new Decimal(0.4),
    );
  });

  it("removes 0.7 iron with Rocky Favor debuff at rank 3", () => {
    expect(ironAmountWithSkills({ "Rocky Favor": 3 })).toEqual(
      new Decimal(0.3),
    );
  });

  it("adds +0.5 iron when gold is within Emerald Turtle AoE", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(1),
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
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Iron).toEqual(new Decimal(1.5));
  });

  it("sets the AOE last used time to now", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(1),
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
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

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
          "Stone Pickaxe": new Decimal(1),
        },
        iron: {
          ...GAME_STATE.iron,
          0: {
            ...GAME_STATE.iron[0],
            stone: { minedAt: now - IRON_RECOVERY_TIME * 1000 - 1 },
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
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1));
  });

  it("does apply the AOE if the AOE is ready", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(1),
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
              "0": now - IRON_RECOVERY_TIME * 1000,
            },
          },
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1.5));
  });

  it("applies after a speed-boosted recovery when the tile paid out as the rock was mined", () => {
    // A Super Totem (2×) covering the whole recovery halves it. The tile paid out
    // when the rock was last mined, so the AOE applies again however fast the
    // rock recovered: no recovery duration is involved.
    const baseDurationMs = IRON_RECOVERY_TIME * 1000;
    const windowedDuration = baseDurationMs / 2;
    const counter = findNonCriticalCounter();

    const game = mineIron({
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: { "Stone Pickaxe": new Decimal(1) },
        iron: {
          0: {
            createdAt: now,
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
          "Emerald Turtle": { "-1": { "0": now - windowedDuration - 1 } },
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    });

    expect(game.inventory.Iron).toEqual(new Decimal(1.5));
  });

  it("adds +0.1 iron when Radiant Ray is placed", () => {
    const counter = findNonCriticalCounter();
    const payload = {
      state: {
        ...GAME_STATE,
        bumpkin: TEST_BUMPKIN,
        inventory: {
          "Stone Pickaxe": new Decimal(1),
        },
        collectibles: {
          "Radiant Ray": [
            {
              id: "123",
              createdAt: now,
              coordinates: { x: 2, y: 1 },
              readyAt: now - 5 * 60 * 1000,
            },
          ],
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Iron).toEqual(new Decimal(1.1));
  });

  it("adds +0.25 iron when a Faction Shield is equipped(Right Faction)", () => {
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
        "Stone Pickaxe": new Decimal(1),
      },
      farmActivity: { "Iron Rock Mined": counter },
    };
    const payload = {
      state,
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Iron).toEqual(new Decimal(1.25));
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
        "Stone Pickaxe": new Decimal(1),
      },
      farmActivity: { "Iron Rock Mined": counter },
    };
    const payload = {
      state,
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Iron).toEqual(new Decimal(1));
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
        "Stone Pickaxe": new Decimal(1),
      },
      farmActivity: { "Iron Rock Mined": counter },
    };
    const payload = {
      state,
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory["Stone Pickaxe"]).toEqual(new Decimal(0));
    expect(game.inventory.Iron).toEqual(new Decimal(1));
  });

  it("applies a bud boost", () => {
    const counter = findNonCriticalCounter();
    const state: GameState = {
      ...GAME_STATE,
      bumpkin: TEST_BUMPKIN,
      inventory: {
        "Stone Pickaxe": new Decimal(1),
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
      farmActivity: { "Iron Rock Mined": counter },
    };

    const payload = {
      state,
      createdAt: now,
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      farmId,
    };

    const game = mineIron(payload);

    expect(game.inventory.Iron).toEqual(new Decimal(1.2));
  });

  describe("BumpkinActivity", () => {
    it("increments Iron mined activity by 1", () => {
      const counter = findNonCriticalCounter();
      const bumpkin = {
        ...TEST_BUMPKIN,
      };
      const game = mineIron({
        state: {
          ...GAME_STATE,
          bumpkin: bumpkin,
          inventory: {
            "Stone Pickaxe": new Decimal(3),
          },
          farmActivity: { "Iron Rock Mined": counter },
        },
        createdAt: now,
        action: {
          type: "ironRock.mined",
          index: "0",
        } as LandExpansionIronMineAction,
        farmId,
      });

      expect(game.farmActivity["Iron Mined"]).toBe(1);
    });

    it("increments Iron Mined activity by 2", () => {
      // Find two consecutive counters that don't trigger critical hits
      function findTwoNonCriticalCounters() {
        for (let counter = 0; counter < 100; counter++) {
          const first = !prngChance({
            farmId,
            itemId,
            counter,
            chance: 20,
            criticalHitName: "Native",
          });
          const second = !prngChance({
            farmId,
            itemId,
            counter: counter + 1,
            chance: 20,
            criticalHitName: "Native",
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
      const state1 = mineIron({
        state: {
          ...GAME_STATE,
          bumpkin: bumpkin,
          inventory: {
            "Stone Pickaxe": new Decimal(3),
          },
          farmActivity: { "Iron Rock Mined": startCounter },
        },
        createdAt: now,
        action: {
          type: "ironRock.mined",
          index: "0",
        } as LandExpansionIronMineAction,
        farmId,
      });

      const game = mineIron({
        state: state1,
        createdAt: now,
        action: {
          type: "ironRock.mined",
          index: "1",
        } as LandExpansionIronMineAction,
        farmId,
      });

      expect(game.farmActivity["Iron Mined"]).toBe(2);
    });

    it("adds bonus drop via PRNG", () => {
      // Find a counter that triggers Native
      function findNativeCounter() {
        for (let counter = 0; counter < 200; counter++) {
          const nativeTriggers = prngChance({
            farmId,
            itemId,
            counter,
            chance: 20,
            criticalHitName: "Native",
          });
          if (nativeTriggers) {
            return counter;
          }
        }
        throw new Error("Could not find Native counter");
      }

      const nativeCounter = findNativeCounter();
      const payload = {
        state: {
          ...GAME_STATE,
          bumpkin: TEST_BUMPKIN,
          inventory: {
            "Stone Pickaxe": new Decimal(2),
          },
          collectibles: {},
          iron: {
            0: {
              createdAt: now,
              stone: {
                minedAt: 0,
              },
              x: 1,
              y: 1,
            },
          },
          farmActivity: { "Iron Rock Mined": nativeCounter },
        },
        createdAt: now,
        action: {
          type: "ironRock.mined",
          index: "0",
        } as LandExpansionIronMineAction,
        farmId,
      };

      const game = mineIron(payload);

      expect(game.inventory.Iron).toEqual(new Decimal(2));
    });
  });

  it("iron replenishes faster with time warp", () => {
    const now = Date.now();
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Time Warp Totem": [
          {
            id: "123",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now - 5 * 60 * 1000,
          },
        ],
      },
    };
    const { time, baseDurationMs } = getMinedAt({ game, createdAt: now });

    // The totem is a 2× window, not folded into baseDurationMs; any recovery
    // left after the window accrues at 1×.
    const BASE_MS = IRON_RECOVERY_TIME * 1000;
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
        "Iron Rock",
        game,
      ),
    ).toBeCloseTo(now + workInWindow / 2 + (BASE_MS - workInWindow), 0);
  });

  it("iron replenishes faster with Super Totem", () => {
    const now = Date.now();
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Super Totem": [
          {
            id: "123",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now - 5 * 60 * 1000,
          },
        ],
      },
    };
    const { time, baseDurationMs } = getMinedAt({ game, createdAt: now });

    // The totem is a 2× window (7d, covers the whole recovery).
    expect(time).toEqual(now);
    expect(baseDurationMs).toEqual(IRON_RECOVERY_TIME * 1000);
    expect(
      getMineReadyAt(
        {
          stone: { minedAt: time, baseDurationMs },
          x: 1,
          y: 1,
        },
        "Iron Rock",
        game,
      ),
    ).toBeCloseTo(now + (IRON_RECOVERY_TIME * 1000) / 2, 0);
  });

  it("applies a Ore Hourglass boost of -50% recovery time for 3 hours", () => {
    const now = Date.now();
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Ore Hourglass": [
          {
            id: "123",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
      },
    };
    const { time, baseDurationMs } = getMinedAt({ game, createdAt: now });

    // A 2× window, not folded into baseDurationMs; any recovery left after the
    // window accrues at 1×.
    const BASE_MS = IRON_RECOVERY_TIME * 1000;
    const windowMs = EXPIRY_COOLDOWNS["Ore Hourglass"];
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
        "Iron Rock",
        game,
      ),
    ).toBeCloseTo(now + workInWindow / 2 + (BASE_MS - workInWindow), 0);
  });

  it("does not apply an Ore Hourglass boost if expired", () => {
    const now = Date.now();
    const fourHoursAgo = now - 4 * 60 * 60 * 1000;

    const { time } = getMinedAt({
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
      createdAt: now,
    });

    expect(time).toEqual(now);
  });

  it("applies a +0.1 boost if the player is on volcano island", () => {
    const counter = findNonCriticalCounter();
    const state = mineIron({
      state: {
        ...GAME_STATE,
        island: {
          type: "volcano",
        },
        inventory: {
          "Stone Pickaxe": new Decimal(1),
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      createdAt: now,
      farmId,
    });

    expect(state.inventory.Iron).toEqual(new Decimal(1.1));
  });

  it("applies the +0.1 volcano boost on ascension islands (e.g. spooky)", () => {
    const counter = findNonCriticalCounter();
    const state = mineIron({
      state: {
        ...GAME_STATE,
        island: {
          type: "spooky",
        },
        inventory: {
          "Stone Pickaxe": new Decimal(1),
        },
        farmActivity: { "Iron Rock Mined": counter },
      },
      action: {
        type: "ironRock.mined",
        index: "0",
      } as LandExpansionIronMineAction,
      createdAt: now,
      farmId,
    });

    expect(state.inventory.Iron).toEqual(new Decimal(1.1));
  });
});

describe("getMinedAt", () => {
  it("reduces the cooldown further with Iron Hustle at rank 2 (x0.65)", () => {
    const now = Date.now();
    const { time, baseDurationMs } = getMinedAt({
      createdAt: now,
      game: {
        ...GAME_STATE,
        bumpkin: { ...TEST_BUMPKIN, skills: { "Iron Hustle": 2 } },
      },
    });
    expect(time).toEqual(now);
    expect(baseDurationMs).toEqual(IRON_RECOVERY_TIME * 0.65 * 1000);
  });

  it("reduces the cooldown further with Iron Hustle at rank 3 (x0.6)", () => {
    const now = Date.now();
    const { time, baseDurationMs } = getMinedAt({
      createdAt: now,
      game: {
        ...GAME_STATE,
        bumpkin: { ...TEST_BUMPKIN, skills: { "Iron Hustle": 3 } },
      },
    });
    expect(time).toEqual(now);
    expect(baseDurationMs).toEqual(IRON_RECOVERY_TIME * 0.6 * 1000);
  });
});

describe("PRNG counter security", () => {
  const itemId = KNOWN_IDS["Iron Rock"];

  it("always increments the counter after each mine", () => {
    const initialCounter = 100;

    let state: GameState = {
      ...INITIAL_FARM,
      bumpkin: TEST_BUMPKIN,
      inventory: { "Stone Pickaxe": new Decimal(10) },
      iron: {
        0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
        1: { createdAt: now, stone: { minedAt: 0 }, x: 2, y: 1 },
        2: { createdAt: now, stone: { minedAt: 0 }, x: 3, y: 1 },
      },
      farmActivity: { "Iron Rock Mined": initialCounter },
    };

    // Mine iron 0
    state = mineIron({
      farmId,
      state,
      createdAt: now,
      action: { type: "ironRock.mined", index: "0" },
    });
    expect(state.farmActivity["Iron Rock Mined"]).toEqual(initialCounter + 1);

    // Mine iron 1
    state = mineIron({
      farmId,
      state,
      createdAt: now,
      action: { type: "ironRock.mined", index: "1" },
    });
    expect(state.farmActivity["Iron Rock Mined"]).toEqual(initialCounter + 2);

    // Mine iron 2
    state = mineIron({
      farmId,
      state,
      createdAt: now,
      action: { type: "ironRock.mined", index: "2" },
    });
    expect(state.farmActivity["Iron Rock Mined"]).toEqual(initialCounter + 3);
  });

  it("counter increments even when Native triggers", () => {
    // Find a counter that triggers Native
    function findNativeTriggerCounter() {
      let counter = 0;
      while (counter < 1000) {
        if (
          prngChance({
            farmId,
            itemId,
            counter,
            chance: 20,
            criticalHitName: "Native",
          })
        ) {
          return counter;
        }
        counter++;
      }
      throw new Error("Could not find trigger counter");
    }

    const triggerCounter = findNativeTriggerCounter();

    const state: GameState = {
      ...INITIAL_FARM,
      bumpkin: TEST_BUMPKIN,
      inventory: { "Stone Pickaxe": new Decimal(10) },
      iron: {
        0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
      },
      farmActivity: { "Iron Rock Mined": triggerCounter },
    };

    const result = mineIron({
      farmId,
      state,
      createdAt: now,
      action: { type: "ironRock.mined", index: "0" },
    });

    // Native should have triggered (extra iron)
    expect(result.inventory.Iron?.toNumber()).toBeGreaterThan(1);

    // Counter should STILL increment
    expect(result.farmActivity["Iron Rock Mined"]).toEqual(triggerCounter + 1);
  });

  it("PRNG outcome is deterministic for the same counter", () => {
    const testCounter = 42;

    // Same inputs should always produce the same result
    const result1 = prngChance({
      farmId,
      itemId,
      counter: testCounter,
      chance: 20,
      criticalHitName: "Native",
    });

    const result2 = prngChance({
      farmId,
      itemId,
      counter: testCounter,
      chance: 20,
      criticalHitName: "Native",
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
          chance: 20,
          criticalHitName: "Native",
        }),
      );
    }

    // With 20% chance over 100 tries, we should see both true and false
    const trueCount = results.filter((r) => r).length;
    const falseCount = results.filter((r) => !r).length;

    expect(trueCount).toBeGreaterThan(0);
    expect(falseCount).toBeGreaterThan(0);

    // Roughly 20% should be true (with some tolerance)
    expect(trueCount).toBeGreaterThan(5);
    expect(trueCount).toBeLessThan(40);
  });

  it("mining multiple iron uses sequential counters", () => {
    const initialCounter = 50;

    // Find which counters trigger Native
    const triggeringCounters: number[] = [];
    for (let c = initialCounter; c < initialCounter + 5; c++) {
      if (
        prngChance({
          farmId,
          itemId,
          counter: c,
          chance: 20,
          criticalHitName: "Native",
        })
      ) {
        triggeringCounters.push(c);
      }
    }

    let state: GameState = {
      ...INITIAL_FARM,
      bumpkin: TEST_BUMPKIN,
      inventory: { "Stone Pickaxe": new Decimal(10) },
      iron: {
        0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
        1: { createdAt: now, stone: { minedAt: 0 }, x: 2, y: 1 },
        2: { createdAt: now, stone: { minedAt: 0 }, x: 3, y: 1 },
        3: { createdAt: now, stone: { minedAt: 0 }, x: 4, y: 1 },
        4: { createdAt: now, stone: { minedAt: 0 }, x: 5, y: 1 },
      },
      farmActivity: { "Iron Rock Mined": initialCounter },
    };

    // Mine all 5 iron
    for (let i = 0; i < 5; i++) {
      state = mineIron({
        farmId,
        state,
        createdAt: now,
        action: { type: "ironRock.mined", index: String(i) },
      });
    }

    // Verify counter incremented correctly
    expect(state.farmActivity["Iron Rock Mined"]).toEqual(initialCounter + 5);
  });

  it("cannot reuse the same counter by mining same iron twice", () => {
    const initialCounter = 0;

    const state: GameState = {
      ...INITIAL_FARM,
      bumpkin: TEST_BUMPKIN,
      inventory: { "Stone Pickaxe": new Decimal(10) },
      iron: {
        0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
      },
      farmActivity: { "Iron Rock Mined": initialCounter },
    };

    // First mine
    const afterFirstMine = mineIron({
      farmId,
      state,
      createdAt: now,
      action: { type: "ironRock.mined", index: "0" },
    });

    expect(afterFirstMine.farmActivity["Iron Rock Mined"]).toEqual(1);

    // Trying to mine the same iron again should fail (iron still recovering)
    expect(() =>
      mineIron({
        farmId,
        state: afterFirstMine,
        createdAt: now,
        action: { type: "ironRock.mined", index: "0" },
      }),
    ).toThrow("Iron is still recovering");

    // Counter should still be 1 (not incremented by failed attempt)
    expect(afterFirstMine.farmActivity["Iron Rock Mined"]).toEqual(1);
  });

  it("counter persists across game state - no way to reset", () => {
    const highCounter = 9999;

    const state: GameState = {
      ...INITIAL_FARM,
      bumpkin: TEST_BUMPKIN,
      inventory: { "Stone Pickaxe": new Decimal(10) },
      iron: {
        0: { createdAt: now, stone: { minedAt: 0 }, x: 1, y: 1 },
      },
      farmActivity: { "Iron Rock Mined": highCounter },
    };

    const result = mineIron({
      farmId,
      state,
      createdAt: now,
      action: { type: "ironRock.mined", index: "0" },
    });

    // Counter should increment from the high value, not reset
    expect(result.farmActivity["Iron Rock Mined"]).toEqual(highCounter + 1);
  });
});

describe("mineIron — speed windows", () => {
  const ONE_HOUR = 60 * 60 * 1000;
  const BASE_MS = IRON_RECOVERY_TIME * 1000;
  const mineFirstIron = (state: GameState) =>
    mineIron({
      state: {
        ...state,
        inventory: { ...state.inventory, "Stone Pickaxe": new Decimal(1) },
      },
      createdAt: now,
      action: { type: "ironRock.mined", index: "0" },
      farmId,
    });

  it("stores the real mine time + base recovery (no back-dating) with no boosts", () => {
    const game = mineFirstIron({ ...GAME_STATE, bumpkin: TEST_BUMPKIN });

    expect(game.iron[0].stone.minedAt).toEqual(now);
    expect(game.iron[0].stone.baseDurationMs).toEqual(BASE_MS);
    expect(game.iron[0].stone.boostedTime).toEqual(0);
  });

  it("folds a permanent Iron Hustle boost into baseDurationMs, not back-dating", () => {
    const game = mineFirstIron({
      ...GAME_STATE,
      bumpkin: { ...TEST_BUMPKIN, skills: { "Iron Hustle": 1 } },
    });

    expect(game.iron[0].stone.minedAt).toEqual(now);
    expect(game.iron[0].stone.baseDurationMs).toEqual(BASE_MS * 0.7);
    expect(game.iron[0].stone.boostedTime).toEqual(0);
  });

  it("excludes a temporary Ore Hourglass from baseDurationMs (applied as a window)", () => {
    const game = mineFirstIron({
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
    expect(game.iron[0].stone.minedAt).toEqual(now);
    expect(game.iron[0].stone.baseDurationMs).toEqual(BASE_MS);
  });

  it("recovers 2× faster while an active Ore Hourglass window covers the recovery", () => {
    // Base recovery outlasts the Ore Hourglass window (3×), so the 2× only applies
    // for the window's duration, then the tail accrues at 1×.
    const oreWindow = EXPIRY_COOLDOWNS["Ore Hourglass"];
    const baseMs = oreWindow * 3;
    const rock: Rock = {
      stone: { minedAt: now, baseDurationMs: baseMs },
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

    // Window does 2× work for `oreWindow` ms (= 2*oreWindow of work), tail at 1×.
    const expected = now + oreWindow + (baseMs - oreWindow * 2);

    expect(getMineReadyAt(rock, "Iron Rock", game)).toBeCloseTo(expected, 0);
  });

  it("recovers 1.35× faster with an active Mole Shrine (getMineReadyAt)", () => {
    const rock: Rock = {
      stone: { minedAt: now, baseDurationMs: BASE_MS },
      x: 1,
      y: 1,
    };
    const game: GameState = {
      ...INITIAL_FARM,
      collectibles: {
        "Mole Shrine": [
          {
            id: "1",
            createdAt: now,
            coordinates: { x: 1, y: 1 },
            readyAt: now,
          },
        ],
      },
    };

    expect(getMineReadyAt(rock, "Iron Rock", game)).toBeCloseTo(
      now + BASE_MS / 1.35,
      0,
    );
  });

  it("does NOT speed up iron with a Badger Shrine (stone-only boost)", () => {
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

    expect(getMineReadyAt(rock, "Iron Rock", game)).toEqual(now + BASE_MS);
  });

  it("credits only the overlap for an Ore Hourglass placed mid-recovery (retroactive)", () => {
    // Mined 1h ago with no boost: 1h of work already accrued at 1×.
    const oreWindow = EXPIRY_COOLDOWNS["Ore Hourglass"];
    const baseMs = oreWindow * 3;
    const rock: Rock = {
      stone: { minedAt: now - ONE_HOUR, baseDurationMs: baseMs },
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

    // Remaining work at `now` is baseMs - 1h. The window (oreWindow ms from now)
    // does 2× → 2*oreWindow of that work, the tail accrues at 1×.
    const remaining = baseMs - ONE_HOUR;
    const expected = now + oreWindow + (remaining - oreWindow * 2);

    expect(getMineReadyAt(rock, "Iron Rock", game)).toBeCloseTo(expected, 0);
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

    expect(getMineReadyAt(rock, "Iron Rock", game)).toBeCloseTo(
      now + BASE_MS / 2,
      0,
    );
  });

  it("falls back to base recovery for a legacy rock (no baseDurationMs)", () => {
    const rock: Rock = { stone: { minedAt: now }, x: 1, y: 1 };
    expect(getMineReadyAt(rock, "Iron Rock", INITIAL_FARM)).toEqual(
      now + BASE_MS,
    );
  });

  describe("Emerald Turtle: once per rock cycle", () => {
    const base = IRON_RECOVERY_TIME * 1000;
    const t0 = now - 20 * base;

    const turtleState = (aoeLastUsedAt: number) => ({
      ...GAME_STATE,
      bumpkin: TEST_BUMPKIN,
      inventory: {
        "Iron Rock": new Decimal(2),
        "Stone Pickaxe": new Decimal(1),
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
      mineIron({
        state: {
          ...turtleState(aoeLastUsedAt),
          iron: { ...GAME_STATE.iron, 0: { ...rock, x: 1, y: 1 } },
        },
        action: { type: "ironRock.mined", index: "0" },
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

      expect(game.iron[0].stone.cycleStartedAt).toBe(mineAt);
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
      const placed = placeIron({
        state: {
          ...turtleState(aoeLastUsedAt),
          buildings: {},
          iron: {
            0: {
              createdAt: t0,
              stone: {
                minedAt: t0,
                ...(withCycleStart ? { cycleStartedAt: t0 } : {}),
                baseDurationMs: base,
              },
              removedAt,
            },
            1: GAME_STATE.iron[1],
          },
        },
        action: {
          type: "iron.placed",
          name: "Iron Rock",
          id: "0",
          coordinates: { x: 1, y: 1 },
        },
        createdAt: placedAt,
      });

      return mineIron({
        state: placed,
        action: { type: "ironRock.mined", index: "0" },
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
