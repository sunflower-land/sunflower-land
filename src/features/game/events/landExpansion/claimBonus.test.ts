import { describe, expect, it } from "vite-plus/test";
import Decimal from "decimal.js-light";
import { claimBonus } from "./claimBonus";
import { TEST_FARM } from "features/game/lib/constants";
import type { BonusName } from "features/game/types/bonuses";

describe("claimBonus", () => {
  const dateNow = Date.now();

  it("throws if no bonus is available", () => {
    expect(() =>
      claimBonus({
        state: {
          ...TEST_FARM,
          airdrops: [],
        },
        action: {
          type: "bonus.claimed",
          name: "no-existent" as BonusName,
        },
        createdAt: dateNow,
      }),
    ).toThrow("No bonus exist");
  });

  it("throws if the bonus has expired", () => {
    const createdAt = new Date("2026-01-20T00:00:00Z").getTime();
    expect(() =>
      claimBonus({
        state: {
          ...TEST_FARM,
        },
        action: {
          type: "bonus.claimed",
          name: "2026-tiara-wave",
        },
        createdAt,
      }),
    ).toThrow("Bonus has expired");
  });

  it("does not claim a bonus that is already claimed", () => {
    expect(() =>
      claimBonus({
        state: {
          ...TEST_FARM,
          inventory: {},
          wardrobe: {
            "Companion Cap": 1,
          },
        },
        action: {
          type: "bonus.claimed",
          name: "discord-signup",
        },
        createdAt: dateNow,
      }),
    ).toThrow("Bonus already claimed");
  });

  it("claims the bonus", () => {
    const state = claimBonus({
      state: {
        ...TEST_FARM,
        inventory: {},
      },
      action: {
        type: "bonus.claimed",
        name: "discord-signup",
      },
      createdAt: dateNow,
    });

    expect(state.inventory).toEqual({
      Axe: new Decimal(5),
    });

    expect(state.wardrobe["Companion Cap"]).toEqual(1);
  });

  it("gives the Holiday 2026 gift once", () => {
    const state = claimBonus({
      state: { ...TEST_FARM, inventory: {} },
      action: { type: "bonus.claimed", name: "holiday-2026-gift" },
      createdAt: dateNow,
    });

    expect(state.inventory["Santa Figurine"]).toEqual(new Decimal(1));

    expect(() =>
      claimBonus({
        state,
        action: { type: "bonus.claimed", name: "holiday-2026-gift" },
        createdAt: dateNow,
      }),
    ).toThrow("Bonus already claimed");
  });

  it("stops giving the Holiday 2026 gift when the event ends", () => {
    expect(() =>
      claimBonus({
        state: { ...TEST_FARM, inventory: {} },
        action: { type: "bonus.claimed", name: "holiday-2026-gift" },
        createdAt: new Date("2027-01-04T00:00:01Z").getTime(),
      }),
    ).toThrow("Bonus has expired");
  });
});
