import Decimal from "decimal.js-light";
import type { Inventory, Keys } from "./game";
import type { LevelRequirement } from "features/game/lib/level";
import { translate } from "lib/i18n/translate";
import { CHAPTERS } from "./chapters";
import type { ExoticCropName } from "./beans";

export const PLACEABLE_LOCATIONS = [
  "farm",
  "home",
  "petHouse",
  "interior",
  "level_one",
] as const;
export type PlaceableLocation = (typeof PLACEABLE_LOCATIONS)[number];

export type SeasonPassName =
  | "Dawn Breaker Banner"
  | "Solar Flare Banner"
  | "Witches' Eve Banner"
  | "Catch the Kraken Banner";

export type PurchasableItems =
  | "Dawn Breaker Banner"
  | "Solar Flare Banner"
  | "Gold Pass"
  | "Witches' Eve Banner"
  | "Catch the Kraken Banner"
  | "Spring Blossom Banner"
  | "Clash of Factions Banner"
  | "Lifetime Farmer Banner"
  | "Pharaoh's Treasure Banner"
  | "Bull Run Banner";
export type HeliosBlacksmithItem =
  | "Immortal Pear"
  | "Basic Scarecrow"
  | "Bale"
  | "Scary Mike"
  | "Laurie the Chuckle Crow"
  | "Iron Beetle"
  | "Gold Beetle"
  | "Fairy Circle"
  | "Squirrel"
  | "Macaw"
  | "Butterfly"
  | "Salt Sculpture"
  | "Community Garden";

export type TreasureCollectibleItem =
  | "Treasure Map"
  | "Adrift Ark"
  | "Castellan"
  | "Sunlit Citadel"
  | "Baobab Tree"
  | "Camel";

export type SoldOutCollectibleName =
  | "Sir Goldensnout"
  | "Beta Bear"
  | "Peeled Potato"
  | "Christmas Snow Globe"
  | "Wood Nymph Wendy"
  | "Cyborg Bear"
  | "Palm Tree"
  | "Beach Ball"
  | "Cabbage Boy"
  | "Cabbage Girl"
  | "Heart Balloons"
  | "Flamingo"
  | "Blossom Tree"
  | "Collectible Bear"
  | "Pablo The Bunny"
  | "Easter Bush"
  | "Giant Carrot"
  | "Maneki Neko"
  | "Squirrel Monkey"
  | "Black Bearry"
  | "Hoot"
  | "Lady Bug"
  | "Freya Fox"
  | "Queen Cornelia"
  | "White Crow"
  | "Walrus"
  | "Alba"
  | "Knowledge Crab"
  | "Anchor"
  | "Rubber Ducky"
  | "Kraken Head"
  | "Humming Bird"
  | "Queen Bee"
  | "Blossom Royale"
  | "Hungry Caterpillar"
  | "Turbo Sprout"
  | "Soybliss"
  | "Grape Granny"
  | "Royal Throne"
  | "Lily Egg"
  | "Goblet"
  | "Stone Beetle"
  | "Pharaoh Gnome"
  | "Lemon Tea Bath"
  | "Tomato Clown"
  | "Pyramid"
  | "Oasis"
  | "Moo-ver"
  | "Swiss Whiskers"
  | "Cluckulator"
  | "UFO"
  | "Black Sheep"
  | "Golden Sheep"
  | "Barn Blueprint"
  | "Quarry"
  | "Obsidian Turtle"
  | "Winter Guardian"
  | "Summer Guardian"
  | "Spring Guardian"
  | "Autumn Guardian"
  | "Sky Pillar"
  | "Rocket Statue"
  | "Ant Queen"
  | "Jurassic Droplet"
  | "Giant Onion"
  | "Giant Turnip"
  | "Groovy Gramophone"
  | "Poppy"
  | "Kernaldo"
  | "Grain Grinder"
  | "Skill Shrimpy"
  | "Soil Krabby"
  | "Nana"
  // Crabs and Traps
  | "Speckled Kissing Fish"
  | "Dark Eyed Kissing Fish"
  | "Fisherman's Boat"
  | "Sea Arch"
  | "Crabs and Fish Rug"
  | "Fish Flags"
  | "Fish Drying Rack"
  | "Yellow Submarine Trophy"
  | "Oaken"
  | "Meerkat"
  | "Pearl Bed"
  | "Crimstone Clam"
  | "Poseidon's Throne"
  | "Fish Kite"
  | "Pufferfish"
  | "Fat Crab"
  | "Navigation Table"
  | "Royal Crab Pot"
  | "Crab House"
  | "Speed Trap"
  // Salt Awakening
  | "Crystal Altar"
  | "Dino Egg Trophy"
  | "Salt Lamp"
  | "World Map Rug"
  | "Ripped Salt Bag";

export type MegaStoreCollectibleName =
  | "Flower Cart"
  | "Sunrise Bloom Rug"
  | "Flower Fox"
  | "Enchanted Rose"
  | "Capybara"
  | "Rainbow"
  | "Flower Rug"
  | "Tea Rug"
  | "Green Field Rug"
  | "Vinny"
  | "Clock"
  | "Fancy Rug"
  //June
  | "Regular Pawn"
  | "Novice Knight"
  | "Golden Garrison"
  | "Trainee Target"
  | "Chess Rug"
  // July
  | "Rice Panda"
  | "Silver Squire"
  | "Cluckapult"
  | "Bullseye Board"
  | "Twister Rug"
  // Pharaoh's Treasure
  | "Hapy Jar"
  | "Imsety Jar"
  | "Cannonball"
  | "Sarcophagus"
  | "Duamutef Jar"
  | "Qebehsenuef Jar"
  | "Clay Tablet"
  | "Snake in Jar"
  | "Reveling Lemon"
  | "Anubis Jackal"
  | "Sundial"
  | "Sand Golem"
  | "Cactus King"
  | "Lemon Frog"
  | "Scarab Beetle"
  | "Tomato Bombard";

export type GoblinBlacksmithItemName =
  | "Purple Trail"
  | "Obie"
  | "Mushroom House"
  | "Maximus";

export type GoblinPirateItemName =
  | "Iron Idol"
  | "Heart of Davy Jones"
  | "Karkinos"
  | "Emerald Turtle"
  | "Tin Turtle"
  | "Parasaur Skull"
  | "Golden Bear Head";

export type PotionHouseItemName =
  | "Lab Grown Carrot"
  | "Lab Grown Radish"
  | "Lab Grown Pumpkin";

export type CraftableCollectible = {
  ingredients: Inventory;
  description: string;
  boost?: string;
  coins?: number;
  from?: Date;
  to?: Date;
  level?: LevelRequirement;
  limit?: number;
  inventoryLimit?: number;
  disabled?: boolean;
};

export const HELIOS_BLACKSMITH_ITEMS: Record<
  HeliosBlacksmithItem,
  CraftableCollectible & { inventoryLimit: 1 }
> = {
  "Basic Scarecrow": {
    description: translate("description.basic.scarecrow"),
    boost: translate("description.basic.scarecrow.boost"),
    coins: 0,
    ingredients: {
      Wood: new Decimal(2),
    },
    inventoryLimit: 1,
  },
  "Scary Mike": {
    description: translate("description.scary.mike"),
    boost: translate("description.scary.mike.boost"),
    coins: 4800,
    ingredients: {
      Wood: new Decimal(30),
      Carrot: new Decimal(50),
      Wheat: new Decimal(10),
      Parsnip: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Laurie the Chuckle Crow": {
    description: translate("description.laurie.chuckle.crow"),
    boost: translate("description.laurie.chuckle.crow.boost"),
    coins: 14400,
    ingredients: {
      Wood: new Decimal(100),
      Radish: new Decimal(60),
      Kale: new Decimal(40),
      Wheat: new Decimal(20),
    },
    inventoryLimit: 1,
  },
  Bale: {
    description: translate("description.bale"),
    boost: translate("description.bale.eggBoost"),
    coins: 1600,
    ingredients: {
      Egg: new Decimal(200),
      Wheat: new Decimal(200),
      Wood: new Decimal(100),
      Stone: new Decimal(30),
    },
    inventoryLimit: 1,
  },
  "Immortal Pear": {
    description: translate("description.immortal.pear"),
    boost: translate("description.immortal.pear.boost"),
    ingredients: {
      Gold: new Decimal(5),
      Apple: new Decimal(10),
      Blueberry: new Decimal(10),
      Orange: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  Squirrel: {
    description: translate("description.squirrel"),
    boost: translate("description.squirrel.boost"),
    coins: 1000,
    ingredients: {
      Wood: new Decimal(100),
    },
    inventoryLimit: 1,
  },
  "Iron Beetle": {
    description: translate("description.iron.beetle"),
    boost: translate("description.iron.beetle.boost"),
    coins: 2000,
    ingredients: {
      Iron: new Decimal(20),
    },
    inventoryLimit: 1,
  },
  "Gold Beetle": {
    description: translate("description.gold.beetle"),
    boost: translate("description.gold.beetle.boost"),
    coins: 10000,
    ingredients: {
      Gold: new Decimal(20),
    },
    inventoryLimit: 1,
  },
  "Fairy Circle": {
    description: translate("description.fairy.circle"),
    boost: translate("description.fairy.circle.boost"),
    coins: 25000,
    ingredients: {
      "Wild Mushroom": new Decimal(20),
    },
    inventoryLimit: 1,
  },
  Macaw: {
    description: translate("description.macaw"),
    boost: translate("description.macaw.boost"),
    coins: 10000,
    ingredients: {
      Apple: new Decimal(10),
      Blueberry: new Decimal(10),
      Orange: new Decimal(10),
      Banana: new Decimal(10),
      Tomato: new Decimal(10),
      Lemon: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  Butterfly: {
    description: translate("description.butterfly"),
    boost: translate("description.butterfly.boost"),
    coins: 15000,
    ingredients: {},
    inventoryLimit: 1,
  },
  "Salt Sculpture": {
    description: translate("description.saltSculpture"),
    boost: translate("description.saltSculpture.boost"),
    coins: 2000,
    ingredients: {
      "Refined Salt": new Decimal(30),
    },
    inventoryLimit: 1,
  },
  "Community Garden": {
    description: translate("description.communityGarden"),
    coins: 100,
    ingredients: {},
    inventoryLimit: 1,
  },
};

export const ARTEFACT_SHOP_KEYS: Record<Keys, CraftableCollectible> = {
  "Treasure Key": {
    ingredients: {
      Sand: new Decimal(10),
      Hieroglyph: new Decimal(3),
    },
    description: translate("description.treasure.key"),
  },
  "Rare Key": {
    ingredients: {
      Sand: new Decimal(30),
      Hieroglyph: new Decimal(10),
    },
    description: translate("description.rare.key"),
  },
  "Luxury Key": {
    ingredients: {
      Sand: new Decimal(100),
      Hieroglyph: new Decimal(30),
    },
    description: translate("description.luxury.key"),
  },
};

export const TREASURE_COLLECTIBLE_ITEM: Record<
  TreasureCollectibleItem | Keys,
  CraftableCollectible
> = {
  "Treasure Map": {
    description: translate("description.treasure.map"),
    boost: translate("description.treasure.map.boost"),
    ingredients: {
      Sand: new Decimal(50),
      Hieroglyph: new Decimal(20),
    },
    inventoryLimit: 1,
  },
  "Adrift Ark": {
    ingredients: {
      Sand: new Decimal(125),
    },
    description: translate("description.adrift.ark"),
  },
  Castellan: {
    ingredients: {
      Sand: new Decimal(750),
    },
    description: translate("description.castellan"),
  },
  "Sunlit Citadel": {
    ingredients: {
      Sand: new Decimal(1500),
      Scarab: new Decimal(40),
    },
    description: translate("description.sunlit.citadel"),
    from: CHAPTERS["Pharaoh's Treasure"].startDate,
    to: CHAPTERS["Pharaoh's Treasure"].endDate,
  },
  "Baobab Tree": {
    ingredients: {
      Scarab: new Decimal(35),
    },
    description: translate("description.baobab.tree"),
    from: CHAPTERS["Pharaoh's Treasure"].startDate,
    to: CHAPTERS["Pharaoh's Treasure"].endDate,
  },
  Camel: {
    ingredients: {
      Scarab: new Decimal(200),
    },
    description: translate("description.camel"),
    from: CHAPTERS["Pharaoh's Treasure"].startDate,
    to: CHAPTERS["Pharaoh's Treasure"].endDate,
  },
  ...ARTEFACT_SHOP_KEYS,
};

export type PotionHouseItem = CraftableCollectible & {
  name: PotionHouseItemName | ExoticCropName;
};

export const POTION_HOUSE_ITEMS: Record<
  PotionHouseItemName,
  PotionHouseItem & { inventoryLimit: 1 }
> = {
  "Lab Grown Carrot": {
    name: "Lab Grown Carrot",
    description: translate("description.lab.grown.carrot"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(6000),
    },
    inventoryLimit: 1,
  },
  "Lab Grown Radish": {
    name: "Lab Grown Radish",
    description: translate("description.lab.grown.radish"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(8000),
    },
    inventoryLimit: 1,
  },
  "Lab Grown Pumpkin": {
    name: "Lab Grown Pumpkin",
    description: translate("description.lab.grow.pumpkin"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(7000),
    },
    inventoryLimit: 1,
  },
};

export const POTION_HOUSE_EXOTIC_CROPS: Record<
  Exclude<ExoticCropName, "Giant Orange" | "Giant Apple" | "Giant Banana">,
  PotionHouseItem
> = {
  "Black Magic": {
    name: "Black Magic",
    description: translate("description.black.magic"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(8000),
    },
  },
  "Golden Helios": {
    name: "Golden Helios",
    description: translate("description.golden.helios"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(4000),
    },
  },
  Chiogga: {
    name: "Chiogga",
    description: translate("description.chiogga"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(2000),
    },
  },
  "Purple Cauliflower": {
    name: "Purple Cauliflower",
    description: translate("description.purple.cauliflower"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(800),
    },
  },
  "Adirondack Potato": {
    name: "Adirondack Potato",
    description: translate("description.adirondack.potato"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(600),
    },
  },
  "Warty Goblin Pumpkin": {
    name: "Warty Goblin Pumpkin",
    description: translate("description.warty.goblin.pumpkin"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(400),
    },
  },
  "White Carrot": {
    name: "White Carrot",
    description: translate("description.white.carrot"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(200),
    },
  },
};

export type Purchasable = CraftableCollectible & {
  usd: number;
};
