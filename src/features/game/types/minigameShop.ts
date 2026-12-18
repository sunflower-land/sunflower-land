import type { BumpkinItem } from "./bumpkin";
import type { InventoryItemName } from "./game";
import type { MinigameName } from "./minigames";

export type EventShopItemName =
  | EasterShopCollectibleName
  | EasterShopWearableName
  | FestivalOfColorsShopItemName
  | FestivalOfColorsShopWearableName
  | HalloweenShopItemName
  | HalloweenShopWearableName
  | HolidayShopCollectibleName
  | HolidayShopWearableName
  | AprilFoolsShopCollectibleName
  | AprilFoolsShopWearableName
  | Colors2026ShopCollectibleName
  | Colors2026ShopWearableName
  | Halloween2026ShopCollectibleName
  | Halloween2026ShopWearableName
  | Holiday2026ShopCollectibleName
  | Holiday2026ShopWearableName;

export type EasterShopCollectibleName = Extract<
  InventoryItemName,
  | "Super Totem"
  | "Treasure Key"
  | "Rare Key"
  | "Luxury Key"
  | "Easter Ticket 2025"
  | "White Tunnel Bunny"
  | "White Bunny Lantern"
  | "Orange Tunnel Bunny"
  | "Orange Bunny Lantern"
  | "Carrot House"
>;

export type FestivalOfColorsShopCollectibleName = Extract<
  InventoryItemName,
  | "Floating Toy"
  | "Paint Buckets"
  | "Rainbow Well"
  | "Rainbow Flower"
  | "Pony Toy"
  | "Red Slime Balloon"
  | "Blue Slime Balloon"
  | "Colors Ticket 2025"
  | "Super Totem"
  | "Treasure Key"
  | "Rare Key"
  | "Luxury Key"
>;

export type HalloweenShopCollectibleName = Extract<
  InventoryItemName,
  | "Super Totem"
  | "Treasure Key"
  | "Rare Key"
  | "Luxury Key"
  | "Halloween Ticket 2025"
  | "Cerberus"
  | "Witch's Cauldron"
  | "Raveyard"
  | "Haunted House"
  | "Mimic Egg"
  | "Haunted Tomb"
  | "Guillotine"
  | "Vampire Coffin"
>;

export type HolidayShopCollectibleName = Extract<
  InventoryItemName,
  | "Super Totem"
  | "Festive Tree"
  | "Treasure Key"
  | "Rare Key"
  | "Luxury Key"
  | "Holiday Ticket 2025"
  | "Holiday Decorative Totem"
  | "Red Holiday Ornament"
  | "Green Holiday Ornament"
  | "Gift Turtle"
  | "Red Nose Reindeer"
  | "Tuxedo Claus"
  | "Winter Alpaca"
  | "Penguin Surprise"
  | "Frozen Meat"
  | "Ho Ho oh oh…"
>;

export type AprilFoolsShopCollectibleName = Extract<
  InventoryItemName,
  | "Super Totem"
  | "Treasure Key"
  | "Rare Key"
  | "Luxury Key"
  | "April Fools Ticket 2026"
  | "Teeth Toy"
  | "Fake Treasure"
  | "Fake Mouse"
  | "Pet Tree"
  | "Definitely not a Flower"
>;

export type Colors2026ShopCollectibleName = Extract<
  InventoryItemName,
  | "Super Totem"
  | "Treasure Key"
  | "Rare Key"
  | "Luxury Key"
  | "Colors Ticket 2026"
  | "Blue Paint Bucket"
  | "Green Paint Bucket"
  | "Purple Paint Bucket"
  | "Yellow Paint Bucket"
  | "Color Wheel"
  | "Dhol Drum"
  | "Mimic Slime Ball"
  | "Mimic Winged Slime Ball"
  | "Pork Jelly"
  | "Rainbow Pork Jelly"
  | "Slime Totem"
  | "Giant Donut"
>;

export type Halloween2026ShopCollectibleName = Extract<
  InventoryItemName,
  | "Super Totem"
  | "Treasure Key"
  | "Rare Key"
  | "Luxury Key"
  | "Huge Jack-o'-lantern"
  | "Haunted TV"
  | "Zombie Hand Toy"
  | "Cool Zombie Tombstone"
  | "Destroyed Sign"
  | "Skull Candles"
  | "Plague Crow"
  | "Skeleton Crow"
  | "Witch Crow"
  | "Fisherbird Crow"
  | "Chained Crow"
  | "Count Vlad Crow"
  | "Lual Crow"
  | "Halloween Ticket 2026"
>;

export type EasterShopWearableName = Extract<
  BumpkinItem,
  | "Bunny Pants"
  | "Handheld Bunny"
  | "Carrot Pitchfork"
  | "Bunny Mask"
  | "Easter Apron"
>;

export type FestivalOfColorsShopWearableName = Extract<
  BumpkinItem,
  | "Paint Splattered Hair"
  | "Paint Splattered Shirt"
  | "Paint Splattered Overalls"
  | "Paint Spray Can"
  | "Slime Hat"
  | "Slime Wings"
  | "Slime Aura"
>;

export type HalloweenShopWearableName = Extract<
  BumpkinItem,
  | "Moonseeker Potion"
  | "Frizzy Bob Cut"
  | "Two-toned Layered"
  | "Halloween Deathscythe"
  | "Moonseeker Hand Puppet"
  | "Sweet Devil Horns"
  | "Trick and Treat"
  | "Jack O'Sweets"
  | "Frank Onesie"
  | "Research Uniform"
  | "Sweet Devil Dress"
  | "Underworld Stimpack"
  | "Sweet Devil Wings"
  | "Wisp Aura"
>;

export type HolidayShopWearableName = Extract<
  BumpkinItem,
  | "Comfy Xmas Sweater"
  | "Comfy Xmas Pants"
  | "Candy Halbred"
  | "Xmas Top Hat"
  | "Reindeer Mask"
  | "Snowman Mask"
  | "Cool Glasses"
  | "Cookie Shield"
  | "Holiday Feast Background"
  | "Cozy Reindeer Onesie"
  | "Diamond Snow Aura"
>;

export type AprilFoolsShopWearableName = Extract<
  BumpkinItem,
  | "Neon Noiz Jacket"
  | "404 Chic Top"
  | "Neon Noiz Pants"
  | "404 Chic Skirt"
  | "Admin Fools Tools"
  | "Neon Noiz Shoes"
  | "404 Chic Boots"
  | "Aether Specs"
  | "Faulty Barrier Background"
  | "Cardboard Wings"
  | "Glitch Aura"
>;

export type Colors2026ShopWearableName = Extract<
  BumpkinItem,
  | "Rainbow Wings"
  | "Butterfly Aura"
  | "Slime Wall Background"
  | "Green Slime Hair"
  | "Blue Slime Shirt"
  | "Slime Splattered Shirt"
  | "Yellow Slime Puppet"
  | "Blue Jelly Shoes"
  | "Sad Slime Slippers"
  | "Sad Slime Hat"
  | "Sad Slime Pants"
  | "Red Jelly Pants"
>;

export type Halloween2026ShopWearableName = Extract<
  BumpkinItem,
  | "Vampire Headwear"
  | "Butcher Knife"
  | "Skeleton Mask"
  | "Vampire Breeches"
  | "Scary Nights Background"
  | "Vampire Garments"
  | "Hook and Chain"
  | "Vampire Footwear"
  | "Skeleton Costume"
  | "Sky Tearer Wings"
  | "Bat Aura"
>;

export type EasterShopItemName =
  | EasterShopCollectibleName
  | EasterShopWearableName;

export type FestivalOfColorsShopItemName =
  | FestivalOfColorsShopCollectibleName
  | FestivalOfColorsShopWearableName;

export type HalloweenShopItemName =
  | HalloweenShopCollectibleName
  | HalloweenShopWearableName;

export type HolidayShopItemName =
  | HolidayShopCollectibleName
  | HolidayShopWearableName;

export type AprilFoolsShopItemName =
  | AprilFoolsShopCollectibleName
  | AprilFoolsShopWearableName;

export type Colors2026ShopItemName =
  | Colors2026ShopCollectibleName
  | Colors2026ShopWearableName;

export type Halloween2026ShopItemName =
  | Halloween2026ShopCollectibleName
  | Halloween2026ShopWearableName;

export type Holiday2026ShopCollectibleName = Extract<
  InventoryItemName,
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
  | "Festive Tree"
>;

export type Holiday2026ShopWearableName = Extract<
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

export type Holiday2026ShopItemName =
  | Holiday2026ShopCollectibleName
  | Holiday2026ShopWearableName;

type EventShopBase = {
  cost: { sfl: number; items: Partial<Record<InventoryItemName, number>> };
  max: number;
};

export type EventShopWearable = EventShopBase & {
  name: BumpkinItem;
  type: "wearable";
};
export type EventShopCollectible = EventShopBase & {
  name: InventoryItemName;
  type: "collectible";
};

export type EventShopItem = EventShopWearable | EventShopCollectible;

export const isEventShopCollectible = (
  item: EventShopItem,
): item is EventShopCollectible => item.type === "collectible";

type MinigameShop<T extends EventShopItemName> = Record<T, EventShopItem>;

type AnyMinigameShop = Partial<Record<EventShopItemName, EventShopItem>>;

export const EASTER_SHOP_ITEMS: MinigameShop<EasterShopItemName> = {
  "Easter Ticket 2025": {
    name: "Easter Ticket 2025",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 250 },
    },
    type: "collectible",
    max: 10000000,
  },
  "Treasure Key": {
    name: "Treasure Key",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 250 },
    },
    type: "collectible",
    max: 1,
  },
  "Rare Key": {
    name: "Rare Key",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 1000 },
    },
    type: "collectible",
    max: 1,
  },
  "Luxury Key": {
    name: "Luxury Key",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 2000 },
    },
    type: "collectible",
    max: 1,
  },
  "Super Totem": {
    name: "Super Totem",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 5000 },
    },
    type: "collectible",
    max: 1,
  },
  "Bunny Pants": {
    name: "Bunny Pants",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 150 },
    },
    type: "wearable",
    max: 1,
  },
  "Handheld Bunny": {
    name: "Handheld Bunny",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 250 },
    },
    type: "wearable",
    max: 1,
  },
  "Carrot Pitchfork": {
    name: "Carrot Pitchfork",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 500 },
    },
    type: "wearable",
    max: 1,
  },
  "Bunny Mask": {
    name: "Bunny Mask",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 250 },
    },
    type: "wearable",
    max: 1,
  },
  "Easter Apron": {
    name: "Easter Apron",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 2000 },
    },
    type: "wearable",
    max: 1,
  },
  "Carrot House": {
    name: "Carrot House",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 500 },
    },
    type: "collectible",
    max: 1,
  },
  "Orange Bunny Lantern": {
    name: "Orange Bunny Lantern",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 100 },
    },
    type: "collectible",
    max: 1,
  },
  "White Bunny Lantern": {
    name: "White Bunny Lantern",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 1000 },
    },
    type: "collectible",
    max: 1,
  },
  "Orange Tunnel Bunny": {
    name: "Orange Tunnel Bunny",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 200 },
    },
    type: "collectible",
    max: 1,
  },
  "White Tunnel Bunny": {
    name: "White Tunnel Bunny",
    cost: {
      sfl: 0,
      items: { "Easter Token 2025": 1000 },
    },
    type: "collectible",
    max: 1,
  },
};

export const FESTIVAL_OF_COLORS_STORE: MinigameShop<FestivalOfColorsShopItemName> =
  {
    "Floating Toy": {
      cost: { sfl: 20, items: {} },
      type: "collectible",
      max: 1,
      name: "Floating Toy",
    },
    "Paint Buckets": {
      cost: { sfl: 0, items: { "Colors Token 2025": 250 } },
      type: "collectible",
      max: 1,
      name: "Paint Buckets",
    },
    "Rainbow Well": {
      cost: { sfl: 0, items: { "Colors Token 2025": 500 } },
      type: "collectible",
      max: 1,
      name: "Rainbow Well",
    },
    "Rainbow Flower": {
      cost: { sfl: 0, items: { "Colors Token 2025": 1000 } },
      type: "collectible",
      max: 1,
      name: "Rainbow Flower",
    },
    "Pony Toy": {
      cost: { sfl: 40, items: {} },
      type: "collectible",
      max: 1,
      name: "Pony Toy",
    },
    "Slime Hat": {
      cost: { sfl: 50, items: {} },
      type: "wearable",
      max: 1,
      name: "Slime Hat",
    },
    "Slime Wings": {
      cost: { sfl: 300, items: {} },
      type: "wearable",
      max: 1,
      name: "Slime Wings",
    },
    "Slime Aura": {
      cost: { sfl: 500, items: {} },
      type: "wearable",
      max: 1,
      name: "Slime Aura",
    },
    "Treasure Key": {
      cost: { sfl: 0, items: { "Colors Token 2025": 300 } },
      max: 1,
      name: "Treasure Key",
      type: "collectible",
    },
    "Colors Ticket 2025": {
      cost: { sfl: 0, items: { "Colors Token 2025": 150 } },
      max: 100000,
      type: "collectible",
      name: "Colors Ticket 2025",
    },
    "Rare Key": {
      cost: { sfl: 0, items: { "Colors Token 2025": 500 } },
      max: 1,
      type: "collectible",
      name: "Rare Key",
    },
    "Luxury Key": {
      cost: { sfl: 0, items: { "Colors Token 2025": 1000 } },
      max: 1,
      type: "collectible",
      name: "Luxury Key",
    },
    "Super Totem": {
      cost: { sfl: 0, items: { "Colors Token 2025": 2500 } },
      max: 1,
      type: "collectible",
      name: "Super Totem",
    },
    "Paint Splattered Hair": {
      cost: { sfl: 0, items: { "Colors Token 2025": 150 } },
      max: 1,
      type: "wearable",
      name: "Paint Splattered Hair",
    },
    "Paint Splattered Shirt": {
      cost: { sfl: 0, items: { "Colors Token 2025": 250 } },
      max: 1,
      type: "wearable",
      name: "Paint Splattered Shirt",
    },
    "Paint Splattered Overalls": {
      cost: { sfl: 0, items: { "Colors Token 2025": 350 } },
      type: "wearable",
      max: 1,
      name: "Paint Splattered Overalls",
    },
    "Paint Spray Can": {
      cost: { sfl: 0, items: { "Colors Token 2025": 450 } },
      type: "wearable",
      max: 1,
      name: "Paint Spray Can",
    },
    "Red Slime Balloon": {
      cost: { sfl: 60, items: {} },
      type: "collectible",
      max: 1,
      name: "Red Slime Balloon",
    },
    "Blue Slime Balloon": {
      cost: { sfl: 0, items: { "Colors Token 2025": 750 } },
      type: "collectible",
      max: 1,
      name: "Blue Slime Balloon",
    },
  };

export const HALLOWEEN_STORE: MinigameShop<HalloweenShopItemName> = {
  "Treasure Key": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 300 } },
    max: 1,
    name: "Treasure Key",
    type: "collectible",
  },
  "Halloween Ticket 2025": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 100 } },
    max: 100000,
    type: "collectible",
    name: "Halloween Ticket 2025",
  },
  "Rare Key": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 500 } },
    max: 1,
    type: "collectible",
    name: "Rare Key",
  },
  "Luxury Key": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 800 } },
    max: 1,
    type: "collectible",
    name: "Luxury Key",
  },
  "Super Totem": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 2000 } },
    max: 1,
    type: "collectible",
    name: "Super Totem",
  },
  Cerberus: {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "collectible",
    name: "Cerberus",
  },
  "Witch's Cauldron": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 300 } },
    max: 1,
    type: "collectible",
    name: "Witch's Cauldron",
  },
  Raveyard: {
    cost: { sfl: 40, items: {} },
    max: 1,
    type: "collectible",
    name: "Raveyard",
  },
  "Haunted House": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 750 } },
    max: 1,
    type: "collectible",
    name: "Haunted House",
  },
  "Mimic Egg": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 250 } },
    max: 1,
    type: "collectible",
    name: "Mimic Egg",
  },
  "Haunted Tomb": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 200 } },
    max: 1,
    type: "collectible",
    name: "Haunted Tomb",
  },
  Guillotine: {
    cost: { sfl: 0, items: { "Halloween Token 2025": 250 } },
    max: 1,
    type: "collectible",
    name: "Guillotine",
  },
  "Vampire Coffin": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "collectible",
    name: "Vampire Coffin",
  },
  "Moonseeker Potion": {
    cost: { sfl: 70, items: {} },
    max: 1,
    type: "wearable",
    name: "Moonseeker Potion",
  },
  "Frizzy Bob Cut": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 100 } },
    max: 1,
    type: "wearable",
    name: "Frizzy Bob Cut",
  },
  "Two-toned Layered": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 200 } },
    max: 1,
    type: "wearable",
    name: "Two-toned Layered",
  },
  "Halloween Deathscythe": {
    cost: { sfl: 80, items: {} },
    max: 1,
    type: "wearable",
    name: "Halloween Deathscythe",
  },
  "Moonseeker Hand Puppet": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 150 } },
    max: 1,
    type: "wearable",
    name: "Moonseeker Hand Puppet",
  },
  "Sweet Devil Horns": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 250 } },
    max: 1,
    type: "wearable",
    name: "Sweet Devil Horns",
  },
  "Trick and Treat": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "wearable",
    name: "Trick and Treat",
  },
  "Jack O'Sweets": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 200 } },
    max: 1,
    type: "wearable",
    name: "Jack O'Sweets",
  },
  "Frank Onesie": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 500 } },
    max: 1,
    type: "wearable",
    name: "Frank Onesie",
  },
  "Research Uniform": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 500 } },
    max: 1,
    type: "wearable",
    name: "Research Uniform",
  },
  "Sweet Devil Dress": {
    cost: { sfl: 150, items: {} },
    max: 1,
    type: "wearable",
    name: "Sweet Devil Dress",
  },
  "Underworld Stimpack": {
    cost: { sfl: 0, items: { "Halloween Token 2025": 750 } },
    max: 1,
    type: "wearable",
    name: "Underworld Stimpack",
  },
  "Sweet Devil Wings": {
    cost: { sfl: 200, items: {} },
    max: 1,
    type: "wearable",
    name: "Sweet Devil Wings",
  },
  "Wisp Aura": {
    cost: { sfl: 600, items: {} },
    max: 1,
    type: "wearable",
    name: "Wisp Aura",
  },
};

export const HOLIDAY_STORE: MinigameShop<HolidayShopItemName> = {
  "Treasure Key": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 300 } },
    max: 1,
    name: "Treasure Key",
    type: "collectible",
  },
  "Holiday Ticket 2025": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 100 } },
    max: 100000,
    type: "collectible",
    name: "Holiday Ticket 2025",
  },
  "Rare Key": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 500 } },
    max: 1,
    type: "collectible",
    name: "Rare Key",
  },
  "Luxury Key": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 700 } },
    max: 1,
    type: "collectible",
    name: "Luxury Key",
  },
  "Super Totem": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 2000 } },
    max: 1,
    type: "collectible",
    name: "Super Totem",
  },
  "Festive Tree": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 250 } },
    max: 1,
    type: "collectible",
    name: "Festive Tree",
  },
  "Diamond Snow Aura": {
    cost: { sfl: 700, items: {} },
    max: 1,
    type: "wearable",
    name: "Diamond Snow Aura",
  },
  "Holiday Decorative Totem": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 350 } },
    max: 1,
    type: "collectible",
    name: "Holiday Decorative Totem",
  },
  "Red Holiday Ornament": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 300 } },
    max: 1,
    type: "collectible",
    name: "Red Holiday Ornament",
  },
  "Green Holiday Ornament": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 150 } },
    max: 1,
    type: "collectible",
    name: "Green Holiday Ornament",
  },
  "Gift Turtle": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 300 } },
    max: 1,
    type: "collectible",
    name: "Gift Turtle",
  },
  "Red Nose Reindeer": {
    cost: { sfl: 70, items: {} },
    max: 1,
    type: "collectible",
    name: "Red Nose Reindeer",
  },
  "Tuxedo Claus": {
    cost: { sfl: 100, items: {} },
    max: 1,
    type: "collectible",
    name: "Tuxedo Claus",
  },
  "Winter Alpaca": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "collectible",
    name: "Winter Alpaca",
  },
  "Penguin Surprise": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 500 } },
    max: 1,
    type: "collectible",
    name: "Penguin Surprise",
  },
  "Frozen Meat": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 100 } },
    max: 1,
    type: "collectible",
    name: "Frozen Meat",
  },
  "Ho Ho oh oh…": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 500 } },
    max: 1,
    type: "collectible",
    name: "Ho Ho oh oh…",
  },
  "Comfy Xmas Sweater": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 400 } },
    max: 1,
    type: "wearable",
    name: "Comfy Xmas Sweater",
  },
  "Comfy Xmas Pants": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 350 } },
    max: 1,
    type: "wearable",
    name: "Comfy Xmas Pants",
  },
  "Candy Halbred": {
    cost: { sfl: 100, items: {} },
    max: 1,
    type: "wearable",
    name: "Candy Halbred",
  },
  "Xmas Top Hat": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Xmas Top Hat",
  },
  "Reindeer Mask": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 750 } },
    max: 1,
    type: "wearable",
    name: "Reindeer Mask",
  },
  "Snowman Mask": {
    cost: { sfl: 200, items: {} },
    max: 1,
    type: "wearable",
    name: "Snowman Mask",
  },
  "Cool Glasses": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 150 } },
    max: 1,
    type: "wearable",
    name: "Cool Glasses",
  },
  "Cookie Shield": {
    cost: { sfl: 0, items: { "Holiday Token 2025": 500 } },
    max: 1,
    type: "wearable",
    name: "Cookie Shield",
  },
  "Holiday Feast Background": {
    cost: { sfl: 100, items: {} },
    max: 1,
    type: "wearable",
    name: "Holiday Feast Background",
  },
  "Cozy Reindeer Onesie": {
    cost: { sfl: 120, items: {} },
    max: 1,
    type: "wearable",
    name: "Cozy Reindeer Onesie",
  },
};

export const APRIL_FOOLS_STORE: MinigameShop<AprilFoolsShopItemName> = {
  "April Fools Ticket 2026": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 100 } },
    max: 100000,
    type: "collectible",
    name: "April Fools Ticket 2026",
  },
  "Treasure Key": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 300 } },
    max: 1,
    type: "collectible",
    name: "Treasure Key",
  },
  "Rare Key": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 500 } },
    max: 1,
    type: "collectible",
    name: "Rare Key",
  },
  "Luxury Key": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 700 } },
    max: 1,
    type: "collectible",
    name: "Luxury Key",
  },
  "Super Totem": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 2000 } },
    max: 1,
    type: "collectible",
    name: "Super Totem",
  },
  "Teeth Toy": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "collectible",
    name: "Teeth Toy",
  },
  "Fake Treasure": {
    cost: { sfl: 100, items: {} },
    max: 1,
    type: "collectible",
    name: "Fake Treasure",
  },
  "Fake Mouse": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 300 } },
    max: 1,
    type: "collectible",
    name: "Fake Mouse",
  },
  "Pet Tree": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 500 } },
    max: 1,
    type: "collectible",
    name: "Pet Tree",
  },
  "Definitely not a Flower": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 200 } },
    max: 1,
    type: "collectible",
    name: "Definitely not a Flower",
  },
  "Neon Noiz Jacket": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "wearable",
    name: "Neon Noiz Jacket",
  },
  "404 Chic Top": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "wearable",
    name: "404 Chic Top",
  },
  "Neon Noiz Pants": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 500 } },
    max: 1,
    type: "wearable",
    name: "Neon Noiz Pants",
  },
  "404 Chic Skirt": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 500 } },
    max: 1,
    type: "wearable",
    name: "404 Chic Skirt",
  },
  "Admin Fools Tools": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 750 } },
    max: 1,
    type: "wearable",
    name: "Admin Fools Tools",
  },
  "Neon Noiz Shoes": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 300 } },
    max: 3,
    type: "wearable",
    name: "Neon Noiz Shoes",
  },
  "404 Chic Boots": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 300 } },
    max: 1,
    type: "wearable",
    name: "404 Chic Boots",
  },
  "Aether Specs": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 500 } },
    max: 1,
    type: "wearable",
    name: "Aether Specs",
  },
  "Faulty Barrier Background": {
    cost: { sfl: 0, items: { "April Fools Token 2026": 1000 } },
    max: 1,
    type: "wearable",
    name: "Faulty Barrier Background",
  },
  "Cardboard Wings": {
    cost: { sfl: 300, items: {} },
    max: 1,
    type: "wearable",
    name: "Cardboard Wings",
  },
  "Glitch Aura": {
    cost: { sfl: 500, items: {} },
    max: 1,
    type: "wearable",
    name: "Glitch Aura",
  },
};

export const COLORS_2026_STORE: MinigameShop<Colors2026ShopItemName> = {
  "Colors Ticket 2026": {
    cost: { sfl: 0, items: { "Colors Token 2026": 100 } },
    max: 10000,
    type: "collectible",
    name: "Colors Ticket 2026",
  },
  "Treasure Key": {
    cost: { sfl: 0, items: { "Colors Token 2026": 200 } },
    max: 1,
    type: "collectible",
    name: "Treasure Key",
  },
  "Rare Key": {
    cost: { sfl: 0, items: { "Colors Token 2026": 400 } },
    max: 1,
    type: "collectible",
    name: "Rare Key",
  },
  "Luxury Key": {
    cost: { sfl: 0, items: { "Colors Token 2026": 700 } },
    max: 1,
    type: "collectible",
    name: "Luxury Key",
  },
  "Super Totem": {
    cost: { sfl: 0, items: { "Colors Token 2026": 2000 } },
    max: 1,
    type: "collectible",
    name: "Super Totem",
  },
  "Blue Paint Bucket": {
    cost: { sfl: 10, items: {} },
    max: 10,
    type: "collectible",
    name: "Blue Paint Bucket",
  },
  "Green Paint Bucket": {
    cost: { sfl: 0, items: { "Colors Token 2026": 100 } },
    max: 10,
    type: "collectible",
    name: "Green Paint Bucket",
  },
  "Purple Paint Bucket": {
    cost: { sfl: 10, items: {} },
    max: 10,
    type: "collectible",
    name: "Purple Paint Bucket",
  },
  "Yellow Paint Bucket": {
    cost: { sfl: 0, items: { "Colors Token 2026": 100 } },
    max: 10,
    type: "collectible",
    name: "Yellow Paint Bucket",
  },
  "Color Wheel": {
    cost: { sfl: 0, items: { "Colors Token 2026": 500 } },
    max: 1,
    type: "collectible",
    name: "Color Wheel",
  },
  "Dhol Drum": {
    cost: { sfl: 0, items: { "Colors Token 2026": 300 } },
    max: 1,
    type: "collectible",
    name: "Dhol Drum",
  },
  "Mimic Slime Ball": {
    cost: { sfl: 30, items: {} },
    max: 5,
    type: "collectible",
    name: "Mimic Slime Ball",
  },
  "Mimic Winged Slime Ball": {
    cost: {
      sfl: 0,
      items: { "Mimic Slime Ball": 1, "Colors Token 2026": 300 },
    },
    max: 2,
    type: "collectible",
    name: "Mimic Winged Slime Ball",
  },
  "Pork Jelly": {
    cost: { sfl: 0, items: { "Colors Token 2026": 300 } },
    max: 5,
    type: "collectible",
    name: "Pork Jelly",
  },
  "Rainbow Pork Jelly": {
    cost: { sfl: 0, items: { "Pork Jelly": 1, "Colors Token 2026": 400 } },
    max: 2,
    type: "collectible",
    name: "Rainbow Pork Jelly",
  },
  "Slime Totem": {
    cost: { sfl: 1, items: {} },
    max: 1,
    type: "collectible",
    name: "Slime Totem",
  },
  "Giant Donut": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "collectible",
    name: "Giant Donut",
  },
  "Green Slime Hair": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Green Slime Hair",
  },
  "Blue Slime Shirt": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "wearable",
    name: "Blue Slime Shirt",
  },
  "Slime Splattered Shirt": {
    cost: { sfl: 0, items: { "Colors Token 2026": 200 } },
    max: 1,
    type: "wearable",
    name: "Slime Splattered Shirt",
  },
  "Sad Slime Pants": {
    cost: { sfl: 0, items: { "Colors Token 2026": 300 } },
    max: 1,
    type: "wearable",
    name: "Sad Slime Pants",
  },
  "Red Jelly Pants": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Red Jelly Pants",
  },
  "Yellow Slime Puppet": {
    cost: { sfl: 0, items: { "Colors Token 2026": 400 } },
    max: 1,
    type: "wearable",
    name: "Yellow Slime Puppet",
  },
  "Blue Jelly Shoes": {
    cost: { sfl: 20, items: {} },
    max: 1,
    type: "wearable",
    name: "Blue Jelly Shoes",
  },
  "Sad Slime Slippers": {
    cost: { sfl: 0, items: { "Colors Token 2026": 300 } },
    max: 1,
    type: "wearable",
    name: "Sad Slime Slippers",
  },
  "Sad Slime Hat": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "wearable",
    name: "Sad Slime Hat",
  },
  "Slime Wall Background": {
    cost: { sfl: 0, items: { "Colors Token 2026": 1000 } },
    max: 1,
    type: "wearable",
    name: "Slime Wall Background",
  },
  "Rainbow Wings": {
    cost: { sfl: 300, items: {} },
    max: 1,
    type: "wearable",
    name: "Rainbow Wings",
  },
  "Butterfly Aura": {
    cost: { sfl: 600, items: {} },
    max: 1,
    type: "wearable",
    name: "Butterfly Aura",
  },
};

export const HALLOWEEN_2026_STORE: MinigameShop<Halloween2026ShopItemName> = {
  // basic
  "Treasure Key": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 200 } },
    max: 1,
    type: "collectible",
    name: "Treasure Key",
  },
  "Halloween Ticket 2026": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 100 } },
    max: 10000,
    type: "collectible",
    name: "Halloween Ticket 2026",
  },
  "Destroyed Sign": {
    cost: { sfl: 10, items: {} },
    max: 5,
    type: "collectible",
    name: "Destroyed Sign",
  },
  "Zombie Hand Toy": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 300 } },
    max: 1,
    type: "collectible",
    name: "Zombie Hand Toy",
  },
  "Skull Candles": {
    cost: { sfl: 20, items: {} },
    max: 10,
    type: "collectible",
    name: "Skull Candles",
  },
  "Count Vlad Crow": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 200 } },
    max: 1,
    type: "collectible",
    name: "Count Vlad Crow",
  },
  "Lual Crow": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 100 } },
    max: 1,
    type: "collectible",
    name: "Lual Crow",
  },
  "Butcher Knife": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Butcher Knife",
  },
  "Vampire Footwear": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 100 } },
    max: 1,
    type: "wearable",
    name: "Vampire Footwear",
  },
  // rare
  "Rare Key": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 400 } },
    max: 1,
    type: "collectible",
    name: "Rare Key",
  },
  "Skeleton Crow": {
    cost: { sfl: 20, items: {} },
    max: 1,
    type: "collectible",
    name: "Skeleton Crow",
  },
  "Fisherbird Crow": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 400 } },
    max: 1,
    type: "collectible",
    name: "Fisherbird Crow",
  },
  "Chained Crow": {
    cost: {
      sfl: 0,
      items: { "Halloween Token 2026": 300 },
    },
    max: 1,
    type: "collectible",
    name: "Chained Crow",
  },
  "Cool Zombie Tombstone": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 500 } },
    max: 1,
    type: "collectible",
    name: "Cool Zombie Tombstone",
  },
  "Hook and Chain": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Hook and Chain",
  },
  "Skeleton Mask": {
    cost: { sfl: 40, items: {} },
    max: 1,
    type: "wearable",
    name: "Skeleton Mask",
  },
  "Vampire Headwear": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 300 } },
    max: 1,
    type: "wearable",
    name: "Vampire Headwear",
  },
  "Vampire Breeches": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 200 } },
    max: 1,
    type: "wearable",
    name: "Vampire Breeches",
  },
  // epic
  "Luxury Key": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 700 } },
    max: 1,
    type: "collectible",
    name: "Luxury Key",
  },
  "Haunted TV": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 400 } },
    max: 1,
    type: "collectible",
    name: "Haunted TV",
  },
  "Witch Crow": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 400 } },
    max: 1,
    type: "collectible",
    name: "Witch Crow",
  },
  "Plague Crow": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 400 } },
    max: 1,
    type: "collectible",
    name: "Plague Crow",
  },
  "Vampire Garments": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "wearable",
    name: "Vampire Garments",
  },
  "Skeleton Costume": {
    cost: { sfl: 50, items: {} },
    max: 1,
    type: "wearable",
    name: "Skeleton Costume",
  },
  // mega
  "Super Totem": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 2000 } },
    max: 1,
    type: "collectible",
    name: "Super Totem",
  },
  "Sky Tearer Wings": {
    cost: { sfl: 300, items: {} },
    max: 1,
    type: "wearable",
    name: "Sky Tearer Wings",
  },
  "Bat Aura": {
    cost: { sfl: 600, items: {} },
    max: 1,
    type: "wearable",
    name: "Bat Aura",
  },
  "Scary Nights Background": {
    cost: { sfl: 0, items: { "Halloween Token 2026": 1000 } },
    max: 1,
    type: "wearable",
    name: "Scary Nights Background",
  },
  // extra
  "Huge Jack-o'-lantern": {
    cost: { sfl: 1, items: {} },
    max: 1,
    type: "collectible",
    name: "Huge Jack-o'-lantern",
  },
};

export const HOLIDAY_2026_STORE: MinigameShop<Holiday2026ShopItemName> = {
  // basic
  "Treasure Key": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 300 } },
    max: 1,
    type: "collectible",
    name: "Treasure Key",
  },
  "Holiday Ticket 2026": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 100 } },
    max: 10000,
    type: "collectible",
    name: "Holiday Ticket 2026",
  },
  "Cookie Penguin": {
    cost: { sfl: 10, items: {} },
    max: 5,
    type: "collectible",
    name: "Cookie Penguin",
  },
  "Candy Cane Penguin": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 400 } },
    max: 5,
    type: "collectible",
    name: "Candy Cane Penguin",
  },
  "Pine Penguin": {
    cost: { sfl: 20, items: {} },
    max: 5,
    type: "collectible",
    name: "Pine Penguin",
  },
  "Penguin Ornament": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 300 } },
    max: 5,
    type: "collectible",
    name: "Penguin Ornament",
  },
  "Reindeer Penguin": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 200 } },
    max: 5,
    type: "collectible",
    name: "Reindeer Penguin",
  },
  "Frosty Earmuffs": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Frosty Earmuffs",
  },
  "Nutcracker Boots": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 200 } },
    max: 1,
    type: "wearable",
    name: "Nutcracker Boots",
  },
  "Festive Tree": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 250 } },
    max: 1,
    type: "collectible",
    name: "Festive Tree",
  },
  // rare
  "Rare Key": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 600 } },
    max: 1,
    type: "collectible",
    name: "Rare Key",
  },
  "Hot Dog Penguin": {
    cost: { sfl: 20, items: {} },
    max: 5,
    type: "collectible",
    name: "Hot Dog Penguin",
  },
  "Visor Penguin": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 600 } },
    max: 5,
    type: "collectible",
    name: "Visor Penguin",
  },
  "Snow Globe Lamppost": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 700 } },
    max: 1,
    type: "collectible",
    name: "Snow Globe Lamppost",
  },
  "Nutcracker Pants": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Nutcracker Pants",
  },
  "Nutcracker Hat": {
    cost: { sfl: 30, items: {} },
    max: 1,
    type: "wearable",
    name: "Nutcracker Hat",
  },
  "Frosty Shorts": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 300 } },
    max: 1,
    type: "wearable",
    name: "Frosty Shorts",
  },
  "Frosty Boots": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 500 } },
    max: 1,
    type: "wearable",
    name: "Frosty Boots",
  },
  // epic
  "Luxury Key": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 900 } },
    max: 1,
    type: "collectible",
    name: "Luxury Key",
  },
  "Santa Gnome": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 600 } },
    max: 1,
    type: "collectible",
    name: "Santa Gnome",
  },
  "Frosty Jacket": {
    cost: { sfl: 40, items: {} },
    max: 1,
    type: "wearable",
    name: "Frosty Jacket",
  },
  "Nutcracker Jacket": {
    cost: { sfl: 40, items: {} },
    max: 1,
    type: "wearable",
    name: "Nutcracker Jacket",
  },
  "Santa's Gift Machine": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 600 } },
    max: 1,
    type: "collectible",
    name: "Santa's Gift Machine",
  },
  // mega
  "Super Totem": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 2000 } },
    max: 1,
    type: "collectible",
    name: "Super Totem",
  },
  "Dancing Snowman": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 500 } },
    max: 1,
    type: "collectible",
    name: "Dancing Snowman",
  },
  "Evergreen Cape": {
    cost: { sfl: 200, items: {} },
    max: 1,
    type: "wearable",
    name: "Evergreen Cape",
  },
  "Festive Lights Aura": {
    cost: { sfl: 400, items: {} },
    max: 1,
    type: "wearable",
    name: "Festive Lights Aura",
  },
  "Silent Night Background": {
    cost: { sfl: 0, items: { "Holiday Token 2026": 1000 } },
    max: 1,
    type: "wearable",
    name: "Silent Night Background",
  },
  // extra
  "Cookie Man Necklace": {
    cost: { sfl: 1, items: {} },
    max: 1,
    type: "wearable",
    name: "Cookie Man Necklace",
  },
};

export const MINIGAME_SHOP_ITEMS: Partial<
  Record<MinigameName, AnyMinigameShop>
> = {
  "easter-eggstravaganza": EASTER_SHOP_ITEMS,
  "festival-of-colors-2025": FESTIVAL_OF_COLORS_STORE,
  halloween: HALLOWEEN_STORE,
  "holiday-puzzle-2025": HOLIDAY_STORE,
  "april-fools": APRIL_FOOLS_STORE,
  "colors-2026": COLORS_2026_STORE,
  "halloween-2026-game-2": HALLOWEEN_2026_STORE,
  "christmas-2026": HOLIDAY_2026_STORE,
};
