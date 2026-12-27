import { describe, expect, it } from "vite-plus/test";
import { INITIAL_FARM } from "features/game/lib/constants";
import { buyEventShopItem } from "./buyPortalItem";
import Decimal from "decimal.js-light";
import {
  HALLOWEEN_2026_STORE,
  HOLIDAY_2026_STORE,
  type EventShopItemName,
} from "features/game/types/minigameShop";
import { HALLOWEEN_2026_EVENT_ITEMS } from "features/game/types/halloween2026EventShop";
import {
  type EventStoreTier,
  HOLIDAY_2026_EVENT_ITEMS,
} from "features/game/types/holiday2026EventShop";

describe("minigameItem.bought", () => {
  const now = Date.now();
  it("requries minigame has a shop", () => {
    expect(() =>
      buyEventShopItem({
        createdAt: now,
        action: {
          id: "board-game",
          name: "Bunny Mask",
          type: "minigameItem.bought",
        },
        state: {
          ...INITIAL_FARM,
          minigames: {
            prizes: {},
            games: {
              "board-game": {
                highscore: 0,
                history: {},
              },
            },
          },
        },
      }),
    ).toThrow("Minigame does not have a shop");
  });

  it("requries shop has item", () => {
    expect(() =>
      buyEventShopItem({
        createdAt: now,
        action: {
          id: "festival-of-colors-2025",
          name: "Bunny Mask",
          type: "minigameItem.bought",
        },
        state: {
          ...INITIAL_FARM,
          minigames: {
            prizes: {},
            games: {
              "festival-of-colors-2025": {
                highscore: 0,
                history: {},
              },
            },
          },
        },
      }),
    ).toThrow("Item not found in Shop");
  });
  it("requries player has flower", () => {
    expect(() =>
      buyEventShopItem({
        createdAt: now,
        action: {
          id: "festival-of-colors-2025",
          name: "Floating Toy",
          type: "minigameItem.bought",
        },
        state: {
          ...INITIAL_FARM,
          minigames: {
            prizes: {},
            games: {
              "festival-of-colors-2025": {
                highscore: 0,
                history: {},
              },
            },
          },
        },
      }),
    ).toThrow("Insufficient SFL");
  });
  it("requries player has ingredients", () => {
    expect(() =>
      buyEventShopItem({
        createdAt: now,
        action: {
          id: "festival-of-colors-2025",
          name: "Paint Buckets",
          type: "minigameItem.bought",
        },
        state: {
          ...INITIAL_FARM,
          minigames: {
            prizes: {},
            games: {
              "festival-of-colors-2025": {
                highscore: 0,
                history: {},
              },
            },
          },
        },
      }),
    ).toThrow("Insufficient Colors Token 2025");
  });

  it("requires player has not already bought collectible", () => {
    const state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Treasure Key",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    expect(() =>
      buyEventShopItem({
        createdAt: now,
        action: {
          id: "festival-of-colors-2025",
          name: "Treasure Key",
          type: "minigameItem.bought",
        },
        state,
      }),
    ).toThrow("Item already purchased");
  });

  it("requires player has not already bought wearable", () => {
    const state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Paint Splattered Hair",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    expect(() =>
      buyEventShopItem({
        createdAt: now,
        action: {
          id: "festival-of-colors-2025",
          name: "Paint Splattered Hair",
          type: "minigameItem.bought",
        },
        state,
      }),
    ).toThrow("Wearable already purchased");
  });

  it("buys a collectible", () => {
    const state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Floating Toy",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(100),
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    expect(state.balance).toEqual(new Decimal(80));
    expect(state.inventory["Floating Toy"]).toEqual(new Decimal(1));

    expect(state.minigames.games["festival-of-colors-2025"]!.shop).toEqual({
      items: {
        "Floating Toy": 1,
      },
      wearables: {},
    });
  });

  it("tracks FLOWER Spent farm activity", () => {
    const state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Floating Toy",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(100),
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    expect(state.farmActivity["FLOWER Spent"]).toEqual(20);
  });

  it("buys a collectible with VIP discount", () => {
    const state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Floating Toy",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        vip: {
          bundles: [],
          expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 30,
        },
        balance: new Decimal(100),
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    expect(state.balance).toEqual(new Decimal(90));
    expect(state.inventory["Floating Toy"]).toEqual(new Decimal(1));

    expect(state.minigames.games["festival-of-colors-2025"]!.shop).toEqual({
      items: {
        "Floating Toy": 1,
      },
      wearables: {},
    });
  });

  it("buys a wearable", () => {
    const state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Paint Splattered Hair",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(100),
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    expect(state.inventory["Colors Token 2025"]).toEqual(new Decimal(850));
    expect(state.wardrobe["Paint Splattered Hair"]).toEqual(1);

    expect(state.minigames.games["festival-of-colors-2025"]!.shop).toEqual({
      items: {},
      wearables: {
        "Paint Splattered Hair": 1,
      },
    });
  });
  it("buys multiple", () => {
    let state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Paint Splattered Hair",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(100),
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Floating Toy",
        type: "minigameItem.bought",
      },
      state,
    });

    state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Treasure Key",
        type: "minigameItem.bought",
      },
      state,
    });

    state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Paint Splattered Overalls",
        type: "minigameItem.bought",
      },
      state,
    });

    expect(state.wardrobe["Paint Splattered Hair"]).toEqual(1);
    expect(state.wardrobe["Paint Splattered Overalls"]).toEqual(1);
    expect(state.inventory["Treasure Key"]).toEqual(new Decimal(1));
    expect(state.inventory["Floating Toy"]).toEqual(new Decimal(1));

    expect(state.minigames.games["festival-of-colors-2025"]!.shop).toEqual({
      items: {
        "Floating Toy": 1,
        "Treasure Key": 1,
      },
      wearables: {
        "Paint Splattered Hair": 1,
        "Paint Splattered Overalls": 1,
      },
    });
  });

  it("buys multiple of same item under the max", () => {
    let state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Colors Ticket 2025",
        type: "minigameItem.bought",
      },
      state: {
        ...INITIAL_FARM,
        balance: new Decimal(100),
        inventory: { "Colors Token 2025": new Decimal(1000) },
        minigames: {
          prizes: {},
          games: {
            "festival-of-colors-2025": {
              highscore: 0,
              history: {},
            },
          },
        },
      },
    });

    state = buyEventShopItem({
      createdAt: now,
      action: {
        id: "festival-of-colors-2025",
        name: "Colors Ticket 2025",
        type: "minigameItem.bought",
      },
      state,
    });

    expect(state.inventory["Colors Ticket 2025"]).toEqual(new Decimal(2));

    expect(state.minigames.games["festival-of-colors-2025"]!.shop).toEqual({
      items: {
        "Colors Ticket 2025": 2,
      },
      wearables: {},
    });
  });

  describe("halloween-2026-game-2 tiers", () => {
    const game = (shop?: {
      items?: Record<string, number>;
      wearables?: Record<string, number>;
    }) => ({
      ...INITIAL_FARM,
      balance: new Decimal(1000),
      inventory: { "Halloween Token 2026": new Decimal(10000) },
      minigames: {
        prizes: {},
        games: {
          "halloween-2026-game-2": {
            highscore: 0,
            history: {},
            ...(shop ? { shop: { items: {}, wearables: {}, ...shop } } : {}),
          },
        },
      },
    });

    const buy = (state: ReturnType<typeof game>, name: EventShopItemName) =>
      buyEventShopItem({
        state,
        action: {
          id: "halloween-2026-game-2",
          name,
          type: "minigameItem.bought",
        },
        createdAt: now,
      });

    it("sells basic items straight away", () => {
      const state = buy(game(), "Zombie Hand Toy");

      expect(state.inventory["Zombie Hand Toy"]).toEqual(new Decimal(1));
    });

    it("locks a rare item until 6 different items are bought", () => {
      expect(() =>
        buy(
          game({
            items: {
              "Treasure Key": 1,
              "Halloween Ticket 2026": 40,
              "Destroyed Sign": 5,
              "Zombie Hand Toy": 1,
            },
            wearables: { "Butcher Knife": 1 },
          }),
          "Skeleton Crow",
        ),
      ).toThrow("rare tier is locked");
    });

    it("sells a rare item once 6 different items are bought", () => {
      const state = buy(
        game({
          items: {
            "Treasure Key": 1,
            "Halloween Ticket 2026": 40,
            "Destroyed Sign": 5,
            "Zombie Hand Toy": 1,
          },
          wearables: { "Butcher Knife": 1, "Vampire Footwear": 1 },
        }),
        "Skeleton Crow",
      );

      expect(state.inventory["Skeleton Crow"]).toEqual(new Decimal(1));
    });

    it("locks a mega wearable for a new player", () => {
      expect(() => buy(game(), "Bat Aura")).toThrow("mega tier is locked");
    });

    it("locks the extra tier until every other item is bought", () => {
      expect(() =>
        buy(game({ items: { "Super Totem": 1 } }), "Huge Jack-o'-lantern"),
      ).toThrow("extra tier is locked");
    });

    it("puts every store item in exactly one tier", () => {
      const tiered = Object.values(HALLOWEEN_2026_EVENT_ITEMS).flatMap((tier) =>
        tier.items.map((item) =>
          "wearable" in item ? item.wearable : item.collectible,
        ),
      );

      expect([...tiered].sort()).toEqual(
        Object.keys(HALLOWEEN_2026_STORE).sort(),
      );
    });
  });

  describe("christmas-2026 tiers", () => {
    const game = (shop?: {
      items?: Record<string, number>;
      wearables?: Record<string, number>;
    }) => ({
      ...INITIAL_FARM,
      balance: new Decimal(1000),
      inventory: { "Holiday Token 2026": new Decimal(10000) },
      minigames: {
        prizes: {},
        games: {
          "christmas-2026": {
            highscore: 0,
            history: {},
            ...(shop ? { shop: { items: {}, wearables: {}, ...shop } } : {}),
          },
        },
      },
    });

    const buy = (state: ReturnType<typeof game>, name: EventShopItemName) =>
      buyEventShopItem({
        state,
        action: {
          id: "christmas-2026",
          name,
          type: "minigameItem.bought",
        },
        createdAt: now,
      });

    it("sells basic items straight away", () => {
      const state = buy(game(), "Candy Cane Penguin");

      expect(state.inventory["Candy Cane Penguin"]).toEqual(new Decimal(1));
      // 10000 - 400 tokens
      expect(state.inventory["Holiday Token 2026"]).toEqual(new Decimal(9600));
    });

    it("locks a rare item until 7 different items are bought", () => {
      expect(() =>
        buy(
          game({
            items: {
              "Treasure Key": 1,
              "Holiday Ticket 2026": 40,
              "Cookie Penguin": 1,
              "Candy Cane Penguin": 1,
            },
            wearables: { "Frosty Earmuffs": 1, "Nutcracker Boots": 1 },
          }),
          "Hot Dog Penguin",
        ),
      ).toThrow("rare tier is locked");
    });

    it("sells a rare item once 7 different items are bought", () => {
      const state = buy(
        game({
          items: {
            "Treasure Key": 1,
            "Holiday Ticket 2026": 40,
            "Cookie Penguin": 1,
            "Candy Cane Penguin": 1,
            "Festive Tree": 1,
          },
          wearables: { "Frosty Earmuffs": 1, "Nutcracker Boots": 1 },
        }),
        "Hot Dog Penguin",
      );

      expect(state.inventory["Hot Dog Penguin"]).toEqual(new Decimal(1));
    });

    it("locks a mega wearable for a new player", () => {
      expect(() => buy(game(), "Festive Lights Aura")).toThrow(
        "mega tier is locked",
      );
    });

    it("locks the extra tier until every other item is bought", () => {
      expect(() =>
        buy(game({ items: { "Super Totem": 1 } }), "Cookie Man Necklace"),
      ).toThrow("extra tier is locked");
    });

    it("opens the extra tier once the other 28 items are bought", () => {
      const others = Object.values(HOLIDAY_2026_EVENT_ITEMS)
        .flatMap((tier) => tier.items)
        .filter(
          (item) =>
            !("wearable" in item) || item.wearable !== "Cookie Man Necklace",
        );
      const items: Record<string, number> = {};
      const wearables: Record<string, number> = {};
      others.forEach((item) => {
        if ("wearable" in item) wearables[item.wearable] = 1;
        else items[item.collectible] = 1;
      });

      const state = buy(game({ items, wearables }), "Cookie Man Necklace");

      expect(others).toHaveLength(28);
      expect(state.wardrobe["Cookie Man Necklace"]).toEqual(1);
    });

    it("puts every store item in exactly one tier", () => {
      const tiered = Object.values(HOLIDAY_2026_EVENT_ITEMS).flatMap((tier) =>
        tier.items.map((item) =>
          "wearable" in item ? item.wearable : item.collectible,
        ),
      );

      expect([...tiered].sort()).toEqual(
        Object.keys(HOLIDAY_2026_STORE).sort(),
      );
    });

    it("keeps the gift and the other event rewards out of the store", () => {
      expect(HOLIDAY_2026_STORE).not.toHaveProperty("Santa Figurine");
      expect(HOLIDAY_2026_STORE).not.toHaveProperty("Elf and Reindeer");
      expect(HOLIDAY_2026_STORE).not.toHaveProperty("Golden Penguin Trophy");
      expect(HOLIDAY_2026_STORE).not.toHaveProperty("Silver Penguin Trophy");
      expect(HOLIDAY_2026_STORE).not.toHaveProperty("Bronze Penguin Trophy");
    });

    it("prices the epic jackets and the Nutcracker Hat in FLOWER", () => {
      expect(HOLIDAY_2026_STORE).toHaveProperty("Frosty Jacket.cost.sfl", 40);
      expect(HOLIDAY_2026_STORE).toHaveProperty(
        "Nutcracker Jacket.cost.sfl",
        40,
      );
      expect(HOLIDAY_2026_STORE).toHaveProperty("Nutcracker Hat.cost.sfl", 30);
    });

    it("prices the mega aura and wings in FLOWER", () => {
      // VIPs pay half: 200 and 125 FLOWER
      expect(HOLIDAY_2026_STORE).toHaveProperty("Festive Lights Aura.cost", {
        sfl: 400,
        items: {},
      });
      expect(HOLIDAY_2026_STORE).toHaveProperty("Evergreen Cape.cost", {
        sfl: 200,
        items: {},
      });
    });

    it("sells the Dancing Snowman in the mega tier for 500 tokens", () => {
      const mega = HOLIDAY_2026_EVENT_ITEMS.mega.items.map((item) =>
        "wearable" in item ? item.wearable : item.collectible,
      );

      expect(mega).toContain("Dancing Snowman");
      expect(HOLIDAY_2026_STORE).toHaveProperty("Dancing Snowman.max", 1);
      expect(HOLIDAY_2026_STORE).toHaveProperty("Dancing Snowman.cost", {
        sfl: 0,
        items: { "Holiday Token 2026": 500 },
      });
    });

    it("sells the Festive Tree in the basic tier for 250 tokens", () => {
      const basic = HOLIDAY_2026_EVENT_ITEMS.basic.items.map((item) =>
        "wearable" in item ? item.wearable : item.collectible,
      );

      expect(basic).toContain("Festive Tree");
      expect(HOLIDAY_2026_STORE).toHaveProperty("Festive Tree.max", 1);
      expect(HOLIDAY_2026_STORE).toHaveProperty("Festive Tree.cost", {
        sfl: 0,
        items: { "Holiday Token 2026": 250 },
      });
    });

    it("sells a Festive Tree to a player who bought one last Christmas", () => {
      const state = buyEventShopItem({
        state: {
          ...game(),
          inventory: {
            "Holiday Token 2026": new Decimal(10000),
            "Festive Tree": new Decimal(1),
          },
          minigames: {
            prizes: {},
            games: {
              "holiday-puzzle-2025": {
                highscore: 0,
                history: {},
                shop: { items: { "Festive Tree": 1 }, wearables: {} },
              },
            },
          },
        },
        action: {
          id: "christmas-2026",
          name: "Festive Tree",
          type: "minigameItem.bought",
        },
        createdAt: now,
      });

      expect(state.inventory["Festive Tree"]).toEqual(new Decimal(2));
      // 10000 - 250 tokens
      expect(state.inventory["Holiday Token 2026"]).toEqual(new Decimal(9750));
    });

    it("refuses a second Festive Tree this Christmas", () => {
      expect(() =>
        buy(game({ items: { "Festive Tree": 1 } }), "Festive Tree"),
      ).toThrow("Item already purchased");
    });

    it("sells the Santa's Gift Machine in the epic tier", () => {
      const epic = HOLIDAY_2026_EVENT_ITEMS.epic.items.map((item) =>
        "wearable" in item ? item.wearable : item.collectible,
      );

      expect(epic).toContain("Santa's Gift Machine");
    });

    it("puts the swapped items in their tier and price", () => {
      const placement = (name: string) => {
        const [tier] = Object.entries(HOLIDAY_2026_EVENT_ITEMS).find(
          ([, { items }]) =>
            items.some((item) =>
              "wearable" in item
                ? item.wearable === name
                : item.collectible === name,
            ),
        ) ?? [undefined];
        const { cost } =
          HOLIDAY_2026_STORE[name as keyof typeof HOLIDAY_2026_STORE];

        return {
          tier,
          sfl: cost.sfl,
          tokens: cost.items["Holiday Token 2026"],
        };
      };

      expect(placement("Candy Cane Penguin")).toEqual({
        tier: "basic",
        sfl: 0,
        tokens: 400,
      });
      expect(placement("Hot Dog Penguin")).toEqual({
        tier: "rare",
        sfl: 20,
        tokens: undefined,
      });
      expect(placement("Nutcracker Boots")).toEqual({
        tier: "basic",
        sfl: 0,
        tokens: 200,
      });
      expect(placement("Frosty Boots")).toEqual({
        tier: "rare",
        sfl: 0,
        tokens: 500,
      });
      expect(placement("Nutcracker Pants")).toEqual({
        tier: "rare",
        sfl: 30,
        tokens: undefined,
      });
      expect(placement("Penguin Ornament")).toEqual({
        tier: "basic",
        sfl: 0,
        tokens: 300,
      });
      expect(placement("Pine Penguin")).toEqual({
        tier: "basic",
        sfl: 20,
        tokens: undefined,
      });
    });

    describe("epic and mega open with token items only", () => {
      const tokenItems = (tiers: EventStoreTier[]) =>
        tiers
          .flatMap((tier) => HOLIDAY_2026_EVENT_ITEMS[tier].items)
          .filter((item) => item.cost.sfl === 0);

      const bought = (items: ReturnType<typeof tokenItems>) => {
        const shop = {
          items: {} as Record<string, number>,
          wearables: {} as Record<string, number>,
        };
        items.forEach((item) => {
          if ("wearable" in item) shop.wearables[item.wearable] = 1;
          else shop.items[item.collectible] = 1;
        });
        return shop;
      };

      it("opens epic with the 12 token items of basic and rare", () => {
        const items = tokenItems(["basic", "rare"]);

        const state = buy(game(bought(items)), "Luxury Key");

        expect(items).toHaveLength(12);
        expect(state.inventory["Luxury Key"]).toEqual(new Decimal(1));
      });

      it("keeps epic locked one token item short", () => {
        const items = tokenItems(["basic", "rare"]).slice(1);

        expect(() => buy(game(bought(items)), "Luxury Key")).toThrow(
          "epic tier is locked",
        );
      });

      it("opens mega with the 15 token items of basic, rare and epic", () => {
        const items = tokenItems(["basic", "rare", "epic"]);

        const state = buy(game(bought(items)), "Super Totem");

        expect(items).toHaveLength(15);
        expect(state.inventory["Super Totem"]).toEqual(new Decimal(1));
      });

      it("keeps mega locked one token item short", () => {
        const items = tokenItems(["basic", "rare", "epic"]).slice(1);

        expect(() => buy(game(bought(items)), "Super Totem")).toThrow(
          "mega tier is locked",
        );
      });

      it("costs a free player more than a whole event of tokens", () => {
        const cheapest = (tiers: EventStoreTier[], count: number) =>
          tokenItems(tiers)
            .map((item) => item.cost.items["Holiday Token 2026"] ?? 0)
            .sort((a, b) => a - b)
            .slice(0, count)
            .reduce((sum, price) => sum + price, 0);

        // 14 event days x 200 tokens = 2800 at best without SFL
        // epic: basic 1750 + rare 2700 = 4450
        // mega: 4450 + epic 2100 = 6550
        expect(
          cheapest(
            ["basic", "rare"],
            HOLIDAY_2026_EVENT_ITEMS.epic.requirement,
          ),
        ).toEqual(4450);
        expect(
          cheapest(
            ["basic", "rare", "epic"],
            HOLIDAY_2026_EVENT_ITEMS.mega.requirement,
          ),
        ).toEqual(6550);
      });
    });

    it("limits the penguins to 5, the ticket to 10000 and the rest to 1", () => {
      const PENGUINS = [
        "Cookie Penguin",
        "Hot Dog Penguin",
        "Penguin Ornament",
        "Pine Penguin",
        "Reindeer Penguin",
        "Candy Cane Penguin",
        "Visor Penguin",
      ];

      Object.values(HOLIDAY_2026_STORE).forEach(({ name, max }) => {
        expect({ name, max }).toEqual({
          name,
          max:
            name === "Holiday Ticket 2026"
              ? 10000
              : PENGUINS.includes(name)
                ? 5
                : 1,
        });
      });
    });

    it("sells a fifth copy of a penguin", () => {
      const state = buy(
        game({ items: { "Candy Cane Penguin": 4 } }),
        "Candy Cane Penguin",
      );

      expect(state.minigames.games["christmas-2026"]?.shop?.items).toEqual({
        "Candy Cane Penguin": 5,
      });
    });

    it("refuses a sixth copy of a penguin", () => {
      expect(() =>
        buy(game({ items: { "Candy Cane Penguin": 5 } }), "Candy Cane Penguin"),
      ).toThrow("Item already purchased");
    });

    it("counts repeat penguins once toward opening a tier", () => {
      // 5 different items (12 copies): rare needs 7 different
      expect(() =>
        buy(
          game({
            items: {
              "Treasure Key": 1,
              "Holiday Ticket 2026": 40,
              "Cookie Penguin": 5,
              "Candy Cane Penguin": 5,
            },
            wearables: { "Frosty Earmuffs": 1 },
          }),
          "Hot Dog Penguin",
        ),
      ).toThrow("rare tier is locked");
    });

    it("costs 10550 tokens to buy one of every item", () => {
      const total = Object.values(HOLIDAY_2026_STORE).reduce(
        (sum, { cost }) => sum + (cost.items["Holiday Token 2026"] ?? 0),
        0,
      );

      // basic: Treasure Key 300 + ticket 100 + Candy Cane 400 + Ornament 300
      //   + Reindeer 200 + Nutcracker Boots 200 + Festive Tree 250 = 1750
      // rare: Rare Key 600 + Visor 600 + Snow Globe 700 + Frosty Shorts 300
      //   + Frosty Boots 500 = 2700
      // epic: Luxury Key 900 + Santa Gnome 600 + Santa's Gift Machine 600 = 2100
      // mega: Super Totem 2500 + Silent Night 1000 + Dancing Snowman 500 = 4000
      // 1750 + 2700 + 2100 + 4000 = 10550
      expect(total).toEqual(10550);
    });
  });
});
