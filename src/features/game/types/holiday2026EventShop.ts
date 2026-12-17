import type { FlowerBox } from "../events/landExpansion/buyChapterItem";
import type { BumpkinItem } from "./bumpkin";
import type { InventoryItemName } from "./game";
import { HOLIDAY_2026_STORE } from "./minigameShop";

export type EventTierItemName =
  | EventCollectibleName
  | EventWearableName
  | MegastoreKeys;

export type EventCollectibleName =
  | "Treasure Key"
  | "Holiday Ticket 2026"
  | "Cookie Penguin"
  | "Hot Dog Penguin"
  | "Penguin Ornament"
  | "Pine Penguin"
  | "Reindeer Penguin"
  | "Rare Key"
  | "Candy Cane Penguin"
  | "Visor Penguin"
  | "Snow Globe Lamppost"
  | "Luxury Key"
  | "Santa Gnome"
  | "Super Totem"
  | "Santa's Gift Machine"
  | "Dancing Snowman"
  | "Festive Tree";

export type EventWearableName = Extract<
  BumpkinItem,
  | "Frosty Earmuffs"
  | "Frosty Boots"
  | "Nutcracker Boots"
  | "Nutcracker Hat"
  | "Frosty Shorts"
  | "Nutcracker Pants"
  | "Frosty Jacket"
  | "Nutcracker Jacket"
  | "Cookie Man Necklace"
  | "Evergreen Cape"
  | "Festive Lights Aura"
  | "Silent Night Background"
>;

export type MegastoreKeys = "Treasure Key" | "Rare Key" | "Luxury Key";

type EventStoreBase = {
  cost: {
    items: Partial<Record<InventoryItemName, number>>;
    sfl: number;
  };
  cooldownMs?: number;
};

export type EventStoreWearable = EventStoreBase & {
  wearable: EventWearableName;
};
export type EventStoreCollectible = EventStoreBase & {
  collectible: EventCollectibleName | MegastoreKeys | FlowerBox;
};

export type EventStoreItem = EventStoreWearable | EventStoreCollectible;

export type EventStore = {
  basic: {
    items: EventStoreItem[];
  };
  rare: {
    items: EventStoreItem[];
    requirement: number;
  };
  epic: {
    items: EventStoreItem[];
    requirement: number;
  };
  mega: {
    items: EventStoreItem[];
    requirement: number;
  };
  extra: {
    items: EventStoreItem[];
    requirement: number;
  };
};

export type EventStoreTier = keyof EventStore;

/**
 * Holiday 2026 (christmas-2026) store tiers. A tier opens once the player has
 * bought `requirement` different items from the store. Epic and mega need
 * exactly the token-priced items below them (12 and 15), so they can be
 * reached without SFL, but not on free-run tokens alone. The extra tier needs
 * every other item (28).
 */
export const HOLIDAY_2026_EVENT_ITEMS: EventStore = {
  basic: {
    items: [
      {
        collectible: "Treasure Key",
        cost: HOLIDAY_2026_STORE["Treasure Key"].cost,
      },
      {
        collectible: "Holiday Ticket 2026",
        cost: HOLIDAY_2026_STORE["Holiday Ticket 2026"].cost,
      },
      {
        collectible: "Cookie Penguin",
        cost: HOLIDAY_2026_STORE["Cookie Penguin"].cost,
      },
      {
        collectible: "Candy Cane Penguin",
        cost: HOLIDAY_2026_STORE["Candy Cane Penguin"].cost,
      },
      {
        collectible: "Pine Penguin",
        cost: HOLIDAY_2026_STORE["Pine Penguin"].cost,
      },
      {
        collectible: "Penguin Ornament",
        cost: HOLIDAY_2026_STORE["Penguin Ornament"].cost,
      },
      {
        collectible: "Reindeer Penguin",
        cost: HOLIDAY_2026_STORE["Reindeer Penguin"].cost,
      },
      {
        wearable: "Frosty Earmuffs",
        cost: HOLIDAY_2026_STORE["Frosty Earmuffs"].cost,
      },
      {
        wearable: "Nutcracker Boots",
        cost: HOLIDAY_2026_STORE["Nutcracker Boots"].cost,
      },
      {
        collectible: "Festive Tree",
        cost: HOLIDAY_2026_STORE["Festive Tree"].cost,
      },
    ],
  },
  rare: {
    items: [
      {
        collectible: "Rare Key",
        cost: HOLIDAY_2026_STORE["Rare Key"].cost,
      },
      {
        collectible: "Hot Dog Penguin",
        cost: HOLIDAY_2026_STORE["Hot Dog Penguin"].cost,
      },
      {
        collectible: "Visor Penguin",
        cost: HOLIDAY_2026_STORE["Visor Penguin"].cost,
      },
      {
        collectible: "Snow Globe Lamppost",
        cost: HOLIDAY_2026_STORE["Snow Globe Lamppost"].cost,
      },
      {
        wearable: "Nutcracker Pants",
        cost: HOLIDAY_2026_STORE["Nutcracker Pants"].cost,
      },
      {
        wearable: "Nutcracker Hat",
        cost: HOLIDAY_2026_STORE["Nutcracker Hat"].cost,
      },
      {
        wearable: "Frosty Shorts",
        cost: HOLIDAY_2026_STORE["Frosty Shorts"].cost,
      },
      {
        wearable: "Frosty Boots",
        cost: HOLIDAY_2026_STORE["Frosty Boots"].cost,
      },
    ],
    requirement: 7,
  },
  epic: {
    items: [
      {
        collectible: "Luxury Key",
        cost: HOLIDAY_2026_STORE["Luxury Key"].cost,
      },
      {
        collectible: "Santa Gnome",
        cost: HOLIDAY_2026_STORE["Santa Gnome"].cost,
      },
      {
        wearable: "Frosty Jacket",
        cost: HOLIDAY_2026_STORE["Frosty Jacket"].cost,
      },
      {
        wearable: "Nutcracker Jacket",
        cost: HOLIDAY_2026_STORE["Nutcracker Jacket"].cost,
      },
      {
        collectible: "Santa's Gift Machine",
        cost: HOLIDAY_2026_STORE["Santa's Gift Machine"].cost,
      },
    ],
    requirement: 12,
  },
  mega: {
    items: [
      {
        collectible: "Super Totem",
        cost: HOLIDAY_2026_STORE["Super Totem"].cost,
      },
      {
        collectible: "Dancing Snowman",
        cost: HOLIDAY_2026_STORE["Dancing Snowman"].cost,
      },
      {
        wearable: "Evergreen Cape",
        cost: HOLIDAY_2026_STORE["Evergreen Cape"].cost,
      },
      {
        wearable: "Festive Lights Aura",
        cost: HOLIDAY_2026_STORE["Festive Lights Aura"].cost,
      },
      {
        wearable: "Silent Night Background",
        cost: HOLIDAY_2026_STORE["Silent Night Background"].cost,
      },
    ],
    requirement: 15,
  },
  extra: {
    items: [
      {
        wearable: "Cookie Man Necklace",
        cost: HOLIDAY_2026_STORE["Cookie Man Necklace"].cost,
      },
    ],
    requirement: 28,
  },
};
