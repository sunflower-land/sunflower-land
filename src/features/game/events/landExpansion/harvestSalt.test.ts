import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { INITIAL_FARM } from "features/game/lib/constants";
import {
  BASE_SALT_YIELD,
  SALT_CHARGE_GENERATION_TIME,
  getSaltYieldPerRake,
} from "features/game/types/salt";
import { CHAPTERS } from "features/game/types/chapters";
import { HARVEST_SALT_ERRORS, harvestSalt } from "./harvestSalt";

const now = Date.now();

describe("harvestSalt", () => {
  it("consumes one rake and one stored charge, then grants salt instantly", () => {
    const state = harvestSalt({
      state: {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          Salt: new Decimal(0),
          "Salt Rake": new Decimal(2),
        },
        saltFarm: {
          ...INITIAL_FARM.saltFarm,
          nodes: {
            "0": {
              createdAt: now - 1000,
              salt: {
                storedCharges: 2,
                nextChargeAt: now + 10_000,
              },
            },
          },
        },
      },
      action: { type: "salt.harvested", id: "0" },
      createdAt: now,
      farmId: 1,
    });

    expect(state.inventory["Salt Rake"]).toEqual(new Decimal(1));
    expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD));
    expect(state.saltFarm.nodes["0"].salt.storedCharges).toBe(1);
    expect(state.saltFarm.nodes["0"].salt.harvesting).toBeUndefined();
  });

  it("auto-converts ready legacy slots and clears legacy queue data", () => {
    const state = harvestSalt({
      state: {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          Salt: new Decimal(0),
          "Salt Rake": new Decimal(3),
        },
        saltFarm: {
          ...INITIAL_FARM.saltFarm,
          nodes: {
            "0": {
              createdAt: now - 1000,
              salt: {
                storedCharges: 1,
                nextChargeAt: now + 10_000,
                harvesting: {
                  slots: [
                    { startedAt: now - 5000, readyAt: now - 1000 },
                    { startedAt: now - 1000, readyAt: now + 5000 },
                  ],
                },
              },
            },
          },
        },
      },
      action: { type: "salt.harvested", id: "0" },
      createdAt: now,
      farmId: 1,
    });

    expect(state.inventory["Salt Rake"]).toEqual(new Decimal(2));
    expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD * 3));
    expect(state.saltFarm.nodes["0"].salt.harvesting).toBeUndefined();
    expect(state.saltFarm.nodes["0"].salt.storedCharges).toBe(0);
  });

  it("preserves cooldown boundary when harvesting a non-full node", () => {
    const preservedBoundary = now + 10_000;

    const state = harvestSalt({
      state: {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          Salt: new Decimal(0),
          "Salt Rake": new Decimal(2),
        },
        saltFarm: {
          ...INITIAL_FARM.saltFarm,
          nodes: {
            "0": {
              createdAt: now - 1000,
              salt: {
                storedCharges: 2,
                nextChargeAt: preservedBoundary,
              },
            },
          },
        },
      },
      action: { type: "salt.harvested", id: "0" },
      createdAt: now,
      farmId: 1,
    });

    expect(state.saltFarm.nodes["0"].salt.nextChargeAt).toEqual(
      preservedBoundary,
    );
  });

  it("resets cooldown from harvest time when harvesting a full node", () => {
    const previousBoundary = now + 10_000;

    const state = harvestSalt({
      state: {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          Salt: new Decimal(0),
          "Salt Rake": new Decimal(2),
        },
        saltFarm: {
          ...INITIAL_FARM.saltFarm,
          nodes: {
            "0": {
              createdAt: now - 1000,
              salt: {
                storedCharges: 3,
                nextChargeAt: previousBoundary,
              },
            },
          },
        },
      },
      action: { type: "salt.harvested", id: "0" },
      createdAt: now,
      farmId: 1,
    });

    expect(state.saltFarm.nodes["0"].salt.nextChargeAt).toEqual(
      now + SALT_CHARGE_GENERATION_TIME,
    );
  });

  it("throws when there are no charges to consume", () => {
    expect(() =>
      harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            "Salt Rake": new Decimal(1),
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: {
                  storedCharges: 0,
                  nextChargeAt: now + 10_000,
                },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      }),
    ).toThrow(HARVEST_SALT_ERRORS.NOT_ENOUGH_CHARGES);
  });

  it("grants +2 salt per harvest with Wide Rakes skill", () => {
    const state = harvestSalt({
      state: {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          Salt: new Decimal(0),
          "Salt Rake": new Decimal(2),
        },
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Wide Rakes": 1 },
        },
        saltFarm: {
          ...INITIAL_FARM.saltFarm,
          nodes: {
            "0": {
              createdAt: now - 1000,
              salt: {
                storedCharges: 2,
                nextChargeAt: now + 10_000,
              },
            },
          },
        },
      },
      action: { type: "salt.harvested", id: "0" },
      createdAt: now,
      farmId: 1,
    });

    expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD + 2));
    expect(state.saltFarm.nodes["0"].salt.storedCharges).toBe(1);
  });

  it("grants +5 salt per harvest with Deep Sea Salt Cave Background equipped", () => {
    const state = harvestSalt({
      state: {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          Salt: new Decimal(0),
          "Salt Rake": new Decimal(2),
        },
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            background: "Deep Sea Salt Cave Background",
          },
        },
        saltFarm: {
          ...INITIAL_FARM.saltFarm,
          nodes: {
            "0": {
              createdAt: now - 1000,
              salt: {
                storedCharges: 2,
                nextChargeAt: now + 10_000,
              },
            },
          },
        },
      },
      action: { type: "salt.harvested", id: "0" },
      createdAt: now,
      farmId: 1,
    });

    expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD + 5));
  });

  it("stacks +5 Deep Sea Salt Cave Background with +2 Wide Rakes", () => {
    const state = harvestSalt({
      state: {
        ...INITIAL_FARM,
        inventory: {
          ...INITIAL_FARM.inventory,
          Salt: new Decimal(0),
          "Salt Rake": new Decimal(2),
        },
        bumpkin: {
          ...INITIAL_FARM.bumpkin,
          skills: { "Wide Rakes": 1 },
          equipped: {
            ...INITIAL_FARM.bumpkin.equipped,
            background: "Deep Sea Salt Cave Background",
          },
        },
        saltFarm: {
          ...INITIAL_FARM.saltFarm,
          nodes: {
            "0": {
              createdAt: now - 1000,
              salt: {
                storedCharges: 2,
                nextChargeAt: now + 10_000,
              },
            },
          },
        },
      },
      action: { type: "salt.harvested", id: "0" },
      createdAt: now,
      farmId: 1,
    });

    expect(state.inventory["Salt"]).toEqual(
      new Decimal(BASE_SALT_YIELD + 2 + 5),
    );
  });

  describe("VIP Salt Awakening perk", () => {
    const saltChapterStart = CHAPTERS["Salt Awakening"].startDate.getTime();

    it("grants +2 salt for VIP during Salt Awakening", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(1),
          },
          vip: {
            expiresAt: saltChapterStart + 1000 * 60 * 60 * 24,
            bundles: [],
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: saltChapterStart - 1000,
                salt: {
                  storedCharges: 1,
                  nextChargeAt: saltChapterStart + 10_000,
                },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: saltChapterStart,
        farmId: 1,
      });

      expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD + 2));
    });

    it("does not grant the +2 perk for non-VIP during Salt Awakening", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(1),
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: saltChapterStart - 1000,
                salt: {
                  storedCharges: 1,
                  nextChargeAt: saltChapterStart + 10_000,
                },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: saltChapterStart,
        farmId: 1,
      });

      expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD));
    });

    it("does not grant the +2 perk for expired VIP during Salt Awakening", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(1),
          },
          vip: {
            expiresAt: saltChapterStart - 1000,
            bundles: [],
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: saltChapterStart - 1000,
                salt: {
                  storedCharges: 1,
                  nextChargeAt: saltChapterStart + 10_000,
                },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: saltChapterStart,
        farmId: 1,
      });

      expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD));
    });

    it("does not grant the +2 perk for active VIP outside Salt Awakening", () => {
      const crabsAndTrapsStart =
        CHAPTERS["Crabs and Traps"].startDate.getTime();

      const { saltYield } = getSaltYieldPerRake(
        {
          ...INITIAL_FARM,
          vip: {
            expiresAt: crabsAndTrapsStart + 1000 * 60 * 60 * 24,
            bundles: [],
          },
        },
        crabsAndTrapsStart,
      );

      expect(saltYield).toEqual(BASE_SALT_YIELD);
    });

    it("stacks the VIP perk with Wide Rakes and Deep Sea Salt Cave Background", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(1),
          },
          vip: {
            expiresAt: saltChapterStart + 1000 * 60 * 60 * 24,
            bundles: [],
          },
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Wide Rakes": 1 },
            equipped: {
              ...INITIAL_FARM.bumpkin.equipped,
              background: "Deep Sea Salt Cave Background",
            },
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: saltChapterStart - 1000,
                salt: {
                  storedCharges: 1,
                  nextChargeAt: saltChapterStart + 10_000,
                },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: saltChapterStart,
        farmId: 1,
      });

      expect(state.inventory["Salt"]).toEqual(
        new Decimal(BASE_SALT_YIELD + 2 + 5 + 2),
      );
    });
  });

  describe("Sea Blessed", () => {
    it("does not recharge all nodes without the skill", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(1),
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: { storedCharges: 1, nextChargeAt: now + 10_000 },
              },
              "1": {
                createdAt: now - 1000,
                salt: { storedCharges: 0, nextChargeAt: now + 10_000 },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      });

      expect(state.saltFarm.nodes["1"].salt.storedCharges).toBe(0);
    });

    it("restores 1 charge to up to 4 nodes on PRNG hit with Sea Blessed", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(1),
          },
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Sea Blessed": 1 },
          },
          farmActivity: {
            ...INITIAL_FARM.farmActivity,
            "Salt Harvested": 44,
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: { storedCharges: 1, nextChargeAt: now + 10_000 },
              },
              "1": {
                createdAt: now - 1000,
                salt: { storedCharges: 1, nextChargeAt: now + 50_000 },
              },
              "2": {
                createdAt: now - 1000,
                salt: { storedCharges: 3, nextChargeAt: now + 50_000 },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      });

      expect(state.saltFarm.nodes["0"].salt.storedCharges).toBe(1);
      expect(state.saltFarm.nodes["1"].salt.storedCharges).toBe(2);
      expect(state.saltFarm.nodes["2"].salt.storedCharges).toBe(3);
    });

    it("does not recharge on PRNG miss with Sea Blessed", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(1),
          },
          bumpkin: {
            ...INITIAL_FARM.bumpkin,
            skills: { "Sea Blessed": 1 },
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: { storedCharges: 1, nextChargeAt: now + 10_000 },
              },
              "1": {
                createdAt: now - 1000,
                salt: { storedCharges: 0, nextChargeAt: now + 50_000 },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      });

      expect(state.saltFarm.nodes["0"].salt.storedCharges).toBe(0);
      expect(state.saltFarm.nodes["1"].salt.storedCharges).toBe(0);
    });
  });

  describe("Ascended Idol", () => {
    const placedIdol = {
      "Ascended Idol": [{ id: "1", createdAt: 0, coordinates: { x: 0, y: 0 } }],
    };

    it("harvests without any Salt Rake when Ascended Idol is placed", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          collectibles: placedIdol,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(0),
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: { storedCharges: 2, nextChargeAt: now + 10_000 },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      });

      expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD));
      expect(state.saltFarm.nodes["0"].salt.storedCharges).toBe(1);
    });

    it("does not consume a Salt Rake when Ascended Idol is placed", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          collectibles: placedIdol,
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(2),
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: { storedCharges: 2, nextChargeAt: now + 10_000 },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      });

      expect(state.inventory["Salt Rake"]).toEqual(new Decimal(2));
      expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD));
    });

    it("still requires a Salt Rake when Ascended Idol is only in the inventory", () => {
      expect(() =>
        harvestSalt({
          state: {
            ...INITIAL_FARM,
            inventory: {
              ...INITIAL_FARM.inventory,
              "Ascended Idol": new Decimal(1),
              "Salt Rake": new Decimal(0),
            },
            saltFarm: {
              ...INITIAL_FARM.saltFarm,
              nodes: {
                "0": {
                  createdAt: now - 1000,
                  salt: { storedCharges: 2, nextChargeAt: now + 10_000 },
                },
              },
            },
          },
          action: { type: "salt.harvested", id: "0" },
          createdAt: now,
          farmId: 1,
        }),
      ).toThrow(HARVEST_SALT_ERRORS.NOT_ENOUGH_SALT_RAKES);
    });
  });

  describe("Salt Worker Gnome", () => {
    it("grants +2 salt per harvest when placed", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          collectibles: {
            "Salt Worker Gnome": [
              { id: "1", createdAt: 0, coordinates: { x: 0, y: 0 } },
            ],
          },
          inventory: {
            ...INITIAL_FARM.inventory,
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(2),
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: { storedCharges: 2, nextChargeAt: now + 10_000 },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      });

      expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD + 2));
    });

    it("does not boost yield when Salt Worker Gnome is only in the inventory", () => {
      const state = harvestSalt({
        state: {
          ...INITIAL_FARM,
          inventory: {
            ...INITIAL_FARM.inventory,
            "Salt Worker Gnome": new Decimal(1),
            Salt: new Decimal(0),
            "Salt Rake": new Decimal(2),
          },
          saltFarm: {
            ...INITIAL_FARM.saltFarm,
            nodes: {
              "0": {
                createdAt: now - 1000,
                salt: { storedCharges: 2, nextChargeAt: now + 10_000 },
              },
            },
          },
        },
        action: { type: "salt.harvested", id: "0" },
        createdAt: now,
        farmId: 1,
      });

      expect(state.inventory["Salt"]).toEqual(new Decimal(BASE_SALT_YIELD));
    });
  });
});
