import { describe, expect, it } from "vite-plus/test";
import { TEST_FARM } from "features/game/lib/constants";
import { claimGift } from "./claimBumpkinGift";
import Decimal from "decimal.js-light";
import { BUMPKIN_GIFTS } from "features/game/types/gifts";

describe("claimBumpkinGift", () => {
  it("requires a bumpkin exists", () => {
    expect(() =>
      claimGift({
        action: {
          bumpkin: "craig",
          type: "gift.claimed",
        },
        state: TEST_FARM,
      }),
    ).toThrow("Bumpkin does not exist");
  });

  it("requires a bumpkin has its first gift ready", () => {
    expect(() =>
      claimGift({
        action: {
          bumpkin: "pumpkin' pete",
          type: "gift.claimed",
        },
        state: {
          ...TEST_FARM,
          npcs: {
            "pumpkin' pete": {
              deliveryCount: 0,
              friendship: {
                points: 3,
                updatedAt: 100002000,
              },
            },
          },
        },
      }),
    ).toThrow("Friendship is not strong enough");
  });

  it("requires a bumpkin has not already claimed the gift", () => {
    const state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        npcs: {
          "pumpkin' pete": {
            deliveryCount: 0,
            friendship: {
              points: 11,
              updatedAt: 100002000,
            },
          },
        },
      },
    });

    expect(
      state.npcs?.["pumpkin' pete"]?.friendship?.giftClaimedAtPoints,
    ).toEqual(5);

    expect(() =>
      claimGift({
        action: {
          bumpkin: "pumpkin' pete",
          type: "gift.claimed",
        },
        state,
      }),
    ).toThrow("Friendship is not strong enough");
  });

  it("claims a gift of items", () => {
    const state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        npcs: {
          "pumpkin' pete": {
            deliveryCount: 0,
            friendship: {
              points: 12,
              updatedAt: 100002000,
              giftClaimedAtPoints: 0,
            },
          },
        },
      },
    });

    expect(
      state.npcs?.["pumpkin' pete"]?.friendship?.giftClaimedAtPoints,
    ).toEqual(5);
    expect(state.coins).toEqual(160);
  });

  it("claims a gift of wearables", () => {
    const state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        npcs: {
          "pumpkin' pete": {
            deliveryCount: 0,
            friendship: {
              points: 52,
              updatedAt: 100002000,
              giftClaimedAtPoints: 12,
            },
          },
        },
      },
    });

    expect(
      state.npcs?.["pumpkin' pete"]?.friendship?.giftClaimedAtPoints,
    ).toEqual(50);
    expect(state.wardrobe["Pumpkin Hat"]).toEqual(1);
  });

  it("claims a gift of coins", () => {
    const coins = 0;
    const state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        coins,
        npcs: {
          "pumpkin' pete": {
            deliveryCount: 0,
            friendship: {
              points: 101,
              updatedAt: 100002000,
              giftClaimedAtPoints: 50,
            },
          },
        },
      },
    });

    expect(
      state.npcs?.["pumpkin' pete"]?.friendship?.giftClaimedAtPoints,
    ).toEqual(100);
    expect(state.coins).toEqual(640);
  });

  it("claims multiple gifts", () => {
    const coins = 0;
    // Items
    let state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        coins,
        npcs: {
          "pumpkin' pete": {
            deliveryCount: 0,
            friendship: {
              points: 1000, // Multiple stacked up
              updatedAt: 100002000,
              giftClaimedAtPoints: 0,
            },
          },
        },
      },
    });

    // Hat
    state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state,
    });

    // SFL
    state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state,
    });

    // Bonus
    state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state,
    });

    // Bonus
    state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state,
    });

    expect(
      state.npcs?.["pumpkin' pete"]?.friendship?.giftClaimedAtPoints,
    ).toEqual(200);

    expect(state.wardrobe["Pumpkin Hat"]).toEqual(1);
    expect(state.coins).toEqual(1440);
  });

  it("requires player has points for bonus gift", () => {
    expect(() =>
      claimGift({
        action: {
          bumpkin: "pumpkin' pete",
          type: "gift.claimed",
        },
        state: {
          ...TEST_FARM,
          npcs: {
            "pumpkin' pete": {
              deliveryCount: 0,
              friendship: {
                points: 30,
                updatedAt: 100002000,
                giftClaimedAtPoints: 25,
              },
            },
          },
        },
      }),
    ).toThrow("Friendship is not strong enough");
  });

  it("claims a bonus gift once all have been claimed", () => {
    const state = claimGift({
      action: {
        bumpkin: "pumpkin' pete",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        npcs: {
          "pumpkin' pete": {
            deliveryCount: 0,
            friendship: {
              points: 200,
              updatedAt: 100002000,
              giftClaimedAtPoints: 100,
            },
          },
        },
      },
    });

    expect(
      state.npcs?.["pumpkin' pete"]?.friendship?.giftClaimedAtPoints,
    ).toEqual(200);

    expect(state.inventory["Treasure Key"]).toEqual(new Decimal(1));
  });

  it("claims a gift of a recipe", () => {
    expect(TEST_FARM.craftingBox.recipes["Basic Bed"]).toBeUndefined();

    const state = claimGift({
      action: {
        bumpkin: "betty",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        npcs: {
          betty: {
            deliveryCount: 0,
            friendship: {
              points: 32,
              updatedAt: 100002000,
              giftClaimedAtPoints: 12,
            },
          },
        },
      },
    });

    expect(state.craftingBox.recipes["Basic Bed"]).toBeDefined();
  });

  it("claims any recipes that are missing", () => {
    const state = claimGift({
      action: {
        bumpkin: "betty",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        npcs: {
          betty: {
            deliveryCount: 0,
            friendship: {
              points: 10000,
              updatedAt: 100002000,
              giftClaimedAtPoints: 100,
            },
          },
        },
      },
    });

    expect(state.craftingBox.recipes["Basic Bed"]).toBeDefined();
    expect(state.craftingBox.recipes["Doll"]).toBeDefined();
    expect(state.craftingBox.recipes["Buzz Doll"]).toBeDefined();
  });

  it("does not advertise a recipe on repeating gifts", () => {
    // Recipes are only handed out from planned gifts, so a repeating gift
    // must not promise one it can never deliver
    Object.values(BUMPKIN_GIFTS).forEach((gifts) => {
      expect(gifts?.repeats.recipe).toBeUndefined();
    });
  });

  it("grants the Crude Doll recipe with the Blacksmith's final planned gift", () => {
    const state = claimGift({
      action: {
        bumpkin: "blacksmith",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {},
        npcs: {
          blacksmith: {
            deliveryCount: 0,
            friendship: {
              points: 470,
              updatedAt: 100002000,
              giftClaimedAtPoints: 320,
            },
          },
        },
      },
    });

    expect(state.coins).toEqual(960);
    expect(state.inventory["Treasure Key"]).toEqual(new Decimal(1));
    expect(state.npcs?.blacksmith?.friendship?.giftClaimedAtPoints).toEqual(
      470,
    );
    expect(state.craftingBox.recipes["Crude Doll"]).toBeDefined();
  });

  it("claims the Blacksmith's repeating gift after the planned gifts", () => {
    const state = claimGift({
      action: {
        bumpkin: "blacksmith",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        coins: 0,
        inventory: {},
        npcs: {
          blacksmith: {
            deliveryCount: 0,
            friendship: {
              points: 620,
              updatedAt: 100002000,
              giftClaimedAtPoints: 470,
            },
          },
        },
      },
    });

    expect(state.coins).toEqual(960);
    expect(state.inventory["Treasure Key"]).toEqual(new Decimal(1));
    expect(state.npcs?.blacksmith?.friendship?.giftClaimedAtPoints).toEqual(
      620,
    );
  });

  it("grants the Crude Doll recipe to players already past the milestone", () => {
    const state = claimGift({
      action: {
        bumpkin: "blacksmith",
        type: "gift.claimed",
      },
      state: {
        ...TEST_FARM,
        npcs: {
          blacksmith: {
            deliveryCount: 0,
            friendship: {
              points: 1000,
              updatedAt: 100002000,
              giftClaimedAtPoints: 770,
            },
          },
        },
      },
    });

    expect(state.craftingBox.recipes["Crude Doll"]).toBeDefined();
  });
});
