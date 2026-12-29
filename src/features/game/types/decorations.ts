import Decimal from "decimal.js-light";
import type { Dimensions } from "./buildings";
import { BB_TO_GEM_RATIO, type Inventory } from "./game";
import type { BoostTreasure, DecorationTreasure } from "./treasure";
import { translate } from "lib/i18n/translate";
import type { Template } from "./templates";
import type { BeanName, GiantFruit } from "./beans";
import type { DollName } from "../lib/crafting";
import { getKeys } from "lib/object";
import { RARECROW_TEMPLATES } from "./rarecrows";

export type AchievementDecorationName =
  | "Chef Bear"
  | "Construction Bear"
  | "Sunflower Bear"
  | "Farmer Bear"
  | "Bear Trap"
  | "Angel Bear"
  | "Brilliant Bear"
  | "Badass Bear"
  | "Classy Bear"
  | "Rich Bear"
  | "Rainbow Artist Bear"
  | "Devil Bear";

export type LandscapingDecorationName =
  | "Dirt Path"
  | "Bush"
  | "Shrub"
  | "Fence"
  | "Crimson Cap"
  | "Toadstool Seat"
  | "Chestnut Fungi Stool"
  | "Mahogany Cap"
  | "Pine Tree"
  | "Stone Fence"
  | "Field Maple"
  | "Red Maple"
  | "Golden Maple"
  | TileName
  | "White Tulips"
  | "Potted Sunflower"
  | "Potted Potato"
  | "Potted Pumpkin"
  | "Cactus"
  | "Bonnie's Tombstone"
  | "Grubnash's Tombstone"
  | "Town Sign"
  | "Big Table"
  | "Crate"
  | "Empty Pot"
  | "High Table"
  | "Large Podium"
  | "Long Table"
  | "Royal Podium"
  | "Square Table"
  | "Stool";

export type ShopDecorationName = LandscapingDecorationName;

export type ChapterDecorationName =
  | "Blossombeard"
  | "Desert Gnome"
  | "Clementine"
  | "Cobalt"
  | "Dawn Umbrella Seat"
  | "Eggplant Grill"
  | "Giant Dawn Mushroom"
  | "Shroom Glow"
  | "Candles"
  | "Haunted Stump"
  | "Spooky Tree"
  | "Observer"
  | "Crow Rock"
  | "Mini Corn Maze"
  | "Lifeguard Ring"
  | "Surfboard"
  | "Hideaway Herman"
  | "Shifty Sheldon"
  | "Tiki Torch"
  | "Beach Umbrella"
  | "Gaucho Rug"
  | "Battlecry Drum"
  | "Golden Gallant"
  | "Golden Guardian"
  | "Rookie Rook"
  | "Silver Sentinel"
  | "Silver Stallion"
  | "Paper Reed"
  | "Paw Prints Rug"
  | "Pet Bed"
  | "Pet Bowls"
  | "Squeaky Chicken"
  | "Moon Fox Statue"
  | "Giant Acorn"
  | "Diving Helmet"
  // Ascension Age
  | "Salt Rug"
  | "Ascended Idol"
  | "Ascended Wheel"
  | "Astrolabe"
  | "Coat Rack"
  | "Lampshade"
  | "Marble Head"
  | "Otty the Otter"
  | "Salt Worker Gnome"
  | "Shards Turtle"
  | "Vibraphone"
  | "Winged Vase"
  // Cave Dwellers
  | "Giant Truffle"
  | "Mining Drill"
  | "Piggy Bank"
  | "Straw House"
  | "Stick House"
  | "Brick House"
  | "Big Bad Wolf"
  | "Pig Plush"
  | "Pig Doll"
  // Cave Dwellers track
  | "Duende in a Bottle"
  | "Mushroom Log"
  | "Pot of Luck"
  | "TNT"
  | "Warning Sign";

export type EventDecorationName =
  | "Jelly Lamp"
  | "Paint Can"
  | "Generosity Flag"
  | "Benevolence Flag"
  | "Devotion Flag"
  | "Splendor Flag"
  | "Community Egg"
  | "Hungry Hare"
  | "Baozi"
  | "Baby Panda"
  | "Valentine Bear"
  | "Easter Bear"
  | "Easter Bush"
  | "Giant Carrot"
  | "Genie Bear"
  | "Eggplant Bear"
  | "Dawn Flower"
  | "Sapo Docuras"
  | "Sapo Travessuras"
  | "Time Warp Totem"
  | "Festive Tree"
  | "Bumpkin Nutcracker"
  | "White Festive Fox"
  | "Grinx's Hammer"
  | "Earn Alliance Banner"
  | "Halloween Scarecrow"
  | "Vampire Bear"
  | "Super Totem"
  | "Christmas Stocking"
  | "Golden Christmas Stocking"
  | "Cozy Fireplace"
  | "Christmas Rug"
  | "Christmas Candle"
  | "Santa Penguin"
  | "Penguin Pool"
  | "Snowman"
  | "Festive Toy Train"
  | "Golden Cow"
  | "Volcano Gnome"
  | "Jin"
  | "Polygon Banner"
  | "Ronin Banner"
  | "Base Banner"
  | "Floral Arch"
  | "Flower Coin"
  | "Flower Statue"
  | "Heartstruck Tree"
  | "Mermaid Fountain"
  | "Mysterious Entrance"
  | "Streamer's Statue"
  | "Cetus"
  | "Goldcrest Mosaic Rug"
  | "Sandy Mosaic Rug"
  | "Twilight Rug"
  | "Orchard Rug"
  | "Carrot Rug"
  | "Beetroot Rug"
  | "Harlequin Rug"
  | "Large Rug"
  | "Golden Fence"
  | "Golden Stone Fence"
  | "Golden Pine Tree"
  | "Golden Tree"
  | "Golden Bush"
  | "Carrot House"
  | "Orange Bunny Lantern"
  | "White Bunny Lantern"
  | "Orange Tunnel Bunny"
  | "White Tunnel Bunny"
  | "Easter Basket"
  | "Paint Buckets"
  | "Rainbow Well"
  | "Floating Toy"
  | "Rainbow Flower"
  | "Pony Toy"
  | "Red Slime Balloon"
  | "Blue Slime Balloon"
  | "Gold Cooking Trophy"
  | "Silver Cooking Trophy"
  | "Bronze Cooking Trophy"
  | "Bronze Friends Trophy"
  | "Silver Friends Trophy"
  | "Gold Friends Trophy"
  | "Design Trophy"
  | "Cerberus"
  | "Witch's Cauldron"
  | "Raveyard"
  | "Haunted House"
  | "Mimic Egg"
  | "Haunted Tomb"
  | "Guillotine"
  | "Vampire Coffin"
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
  | "Teeth Toy"
  | "Fake Treasure"
  | "Fake Mouse"
  | "Pet Tree"
  | "Definitely not a Flower"
  | "Bumpkin Rug"
  | "Goblin Rug"
  | "Pet Rug"
  | "Jester in a box"
  | "The Sunflower Man Statue"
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
  | "Fool's Gold"
  | "Golden Slime Trophy"
  | "Silver Slime Trophy"
  | "Bronze Slime Trophy"
  | "Corrupted Pumpkin"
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
  | "King Crow"
  | "Devil Crow"
  | "Pharaoh Crow"
  | "Cultist Crow"
  | "Cookie Penguin"
  | "Hot Dog Penguin"
  | "Santa Gnome"
  | "Penguin Ornament"
  | "Pine Penguin"
  | "Reindeer Penguin"
  | "Candy Cane Penguin"
  | "Visor Penguin"
  | "Santa Figurine"
  | "Santa's Gift Machine"
  | "Dancing Snowman"
  | "Elf and Reindeer"
  | "Snow Globe Lamppost"
  | "Golden Penguin Trophy"
  | "Silver Penguin Trophy"
  | "Bronze Penguin Trophy";

export type TileName =
  | "Black Tile"
  | "Blue Tile"
  | "Green Tile"
  | "Purple Tile"
  | "Red Tile"
  | "Yellow Tile";

export type PotionHouseDecorationName =
  | "Giant Potato"
  | "Giant Pumpkin"
  | "Giant Cabbage"
  | BeanName;

export type InteriorDecorationName = "Rug" | "Wardrobe";

export type AnimalDecorationName =
  | "Wagon"
  | "Mama Duck"
  | "Summer Duckling"
  | "Autumn Duckling"
  | "Winter Duckling"
  | "Wheat Whiskers";

export const DECORATION_TEMPLATES = {
  "Gold Cooking Trophy": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Silver Cooking Trophy": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Bronze Cooking Trophy": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Bronze Friends Trophy": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Silver Friends Trophy": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Gold Friends Trophy": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Design Trophy": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Polygon Banner": {
    dimensions: {
      width: 1,
      height: 2,
    },
    isWithdrawable: () => false,
  },
  "Ronin Banner": {
    dimensions: {
      width: 1,
      height: 2,
    },
    isWithdrawable: () => false,
  },
  "Base Banner": {
    dimensions: {
      width: 1,
      height: 2,
    },
    isWithdrawable: () => false,
  },
  "Thermal Stone": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Protective Pesticide": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Tornado Pinwheel": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  Mangrove: {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  Sandbag: {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  Balk: {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Pest Smoker": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Thaw Stone": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Merino Wool Insulation": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Shade Cloth": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Wildflower Lure": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "King of Bears": {
    dimensions: {
      width: 3,
      height: 2,
    },
    isWithdrawable: () => true,
  },
  "Goblin Gold Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Goblin Silver Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Goblin Bronze Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Bumpkin Gold Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Bumpkin Silver Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Bumpkin Bronze Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Sunflorian Gold Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Sunflorian Silver Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Sunflorian Bronze Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Nightshade Gold Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Nightshade Silver Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Nightshade Bronze Champion": {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  Miffy: {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => Date.now() > new Date("2024-11-01").getTime(),
  },
  Morty: {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => Date.now() > new Date("2024-11-01").getTime(),
  },
  Marty: {
    dimensions: {
      width: 2,
      height: 1,
    },
    isWithdrawable: () => Date.now() > new Date("2024-11-01").getTime(),
  },
  Mog: {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => Date.now() > new Date("2024-11-01").getTime(),
  },
  Doll: {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Buzz Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Lunar Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Juicy Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Crude Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Cluck Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Wooly Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Moo Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Bloom Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Shadow Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Ember Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Gilded Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Lumber Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Harvest Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Sizzle Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Angler Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Dune Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Mouse Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Grubby Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Nefari Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Frosty Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Cosmo Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Bigfin Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Solar Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Basic Bear": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  // Salt Awakening
  "Salt Doll": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Jacuzzi Bear": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  // Letter tiles
  "Letter A Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter B Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter C Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter D Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter E Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter F Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter G Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter H Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter I Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter J Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter K Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter L Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter M Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter N Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter O Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter P Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter Q Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter R Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter S Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter T Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter U Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter V Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter W Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter X Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter Y Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Letter Z Tile": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  // White Dice (Love Island shop)
  "White Dice 1": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "White Dice 2": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "White Dice 3": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "White Dice 4": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "White Dice 5": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "White Dice 6": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  // Rarecrows sunset rewards
  "Champion Rarecrow": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "OG Rarecrow": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  "Loyal Rarecrow": {
    dimensions: {
      width: 1,
      height: 1,
    },
    isWithdrawable: () => false,
  },
  // Chapter Crop Week #2 (Crystal Cookie) top cooks leaderboard reward
  "Crystal Cookie Champion": {
    dimensions: {
      width: 2,
      height: 2,
    },
    isWithdrawable: () => false,
  },
  // Rarecrows game migration
  ...RARECROW_TEMPLATES,
} satisfies Record<string, Template>;

export type TemplateDecorationName = keyof typeof DECORATION_TEMPLATES;

export type LetterTileName =
  | "Letter A Tile"
  | "Letter B Tile"
  | "Letter C Tile"
  | "Letter D Tile"
  | "Letter E Tile"
  | "Letter F Tile"
  | "Letter G Tile"
  | "Letter H Tile"
  | "Letter I Tile"
  | "Letter J Tile"
  | "Letter K Tile"
  | "Letter L Tile"
  | "Letter M Tile"
  | "Letter N Tile"
  | "Letter O Tile"
  | "Letter P Tile"
  | "Letter Q Tile"
  | "Letter R Tile"
  | "Letter S Tile"
  | "Letter T Tile"
  | "Letter U Tile"
  | "Letter V Tile"
  | "Letter W Tile"
  | "Letter X Tile"
  | "Letter Y Tile"
  | "Letter Z Tile";

export const LETTER_TILES: Record<LetterTileName, object> = {
  "Letter A Tile": {},
  "Letter B Tile": {},
  "Letter C Tile": {},
  "Letter D Tile": {},
  "Letter E Tile": {},
  "Letter F Tile": {},
  "Letter G Tile": {},
  "Letter H Tile": {},
  "Letter I Tile": {},
  "Letter J Tile": {},
  "Letter K Tile": {},
  "Letter L Tile": {},
  "Letter M Tile": {},
  "Letter N Tile": {},
  "Letter O Tile": {},
  "Letter P Tile": {},
  "Letter Q Tile": {},
  "Letter R Tile": {},
  "Letter S Tile": {},
  "Letter T Tile": {},
  "Letter U Tile": {},
  "Letter V Tile": {},
  "Letter W Tile": {},
  "Letter X Tile": {},
  "Letter Y Tile": {},
  "Letter Z Tile": {},
};

export type DecorationName =
  | DollName
  | AchievementDecorationName
  | ShopDecorationName
  | EventDecorationName
  | DecorationTreasure
  | BoostTreasure
  | ChapterDecorationName
  | PotionHouseDecorationName
  | InteriorDecorationName
  | TemplateDecorationName
  | AnimalDecorationName
  | TileName
  | GiantFruit;

export const DECORATION_DIMENSIONS: Record<DecorationName, Dimensions> = {
  // Ascension Age
  "Salt Rug": { width: 3, height: 2 },
  "Ascended Idol": { width: 3, height: 2 },
  "Ascended Wheel": { width: 2, height: 2 },
  Astrolabe: { width: 2, height: 2 },
  "Coat Rack": { width: 1, height: 2 },
  Lampshade: { width: 1, height: 1 },
  "Marble Head": { width: 1, height: 2 },
  "Otty the Otter": { width: 1, height: 1 },
  "Salt Worker Gnome": { width: 1, height: 1 },
  "Shards Turtle": { width: 1, height: 2 },
  Vibraphone: { width: 2, height: 1 },
  "Winged Vase": { width: 1, height: 1 },
  // Cave Dwellers
  "Giant Truffle": { width: 2, height: 2 },
  "Mining Drill": { width: 2, height: 2 },
  "Piggy Bank": { width: 2, height: 2 },
  "Straw House": { width: 2, height: 2 },
  "Stick House": { width: 2, height: 2 },
  "Brick House": { width: 2, height: 2 },
  "Big Bad Wolf": { width: 1, height: 2 },
  "Pig Plush": { width: 1, height: 1 },
  "Pig Doll": { width: 1, height: 2 },
  // Cave Dwellers track
  "Duende in a Bottle": { width: 2, height: 2 },
  "Mushroom Log": { width: 2, height: 1 },
  "Pot of Luck": { width: 2, height: 2 },
  TNT: { width: 1, height: 1 },
  "Warning Sign": { width: 1, height: 1 },

  "Diving Helmet": {
    width: 1,
    height: 2,
  },
  "Jelly Lamp": {
    width: 2,
    height: 2,
  },
  "Magic Bean": {
    width: 2,
    height: 2,
  },
  ...(getKeys(DECORATION_TEMPLATES) as TemplateDecorationName[]).reduce(
    (acc, name) => ({
      ...acc,
      [name]: DECORATION_TEMPLATES[name].dimensions,
    }),
    {} as Record<TemplateDecorationName, Dimensions>,
  ),
  "Paint Can": {
    width: 2,
    height: 1,
  },
  "Benevolence Flag": {
    width: 1,
    height: 1,
  },
  "Devotion Flag": {
    width: 1,
    height: 1,
  },
  "Generosity Flag": {
    width: 1,
    height: 1,
  },
  "Splendor Flag": {
    width: 1,
    height: 1,
  },
  "Gaucho Rug": {
    width: 3,
    height: 2,
  },
  "Battlecry Drum": {
    width: 2,
    height: 2,
  },
  "Golden Gallant": {
    width: 1,
    height: 1,
  },
  "Golden Guardian": {
    width: 1,
    height: 1,
  },
  "Rookie Rook": {
    width: 1,
    height: 1,
  },
  "Silver Sentinel": {
    width: 1,
    height: 1,
  },

  "Silver Stallion": {
    width: 1,
    height: 1,
  },
  "Hungry Hare": {
    width: 2,
    height: 2,
  },
  "Community Egg": {
    width: 1,
    height: 1,
  },

  Baozi: {
    width: 1,
    height: 1,
  },
  "Baby Panda": {
    width: 1,
    height: 1,
  },
  "Earn Alliance Banner": {
    width: 1,
    height: 2,
  },
  Blossombeard: {
    width: 1,
    height: 1,
  },
  "Desert Gnome": {
    width: 1,
    height: 1,
  },
  "Volcano Gnome": {
    width: 1,
    height: 1,
  },
  Wardrobe: {
    height: 1,
    width: 1,
  },
  "White Festive Fox": {
    height: 2,
    width: 2,
  },
  Rug: {
    height: 3,
    width: 3,
  },
  "Grinx's Hammer": {
    height: 1,
    width: 1,
  },
  "Sapo Docuras": {
    height: 1,
    width: 1,
  },
  "Sapo Travessuras": {
    height: 1,
    width: 1,
  },
  "Dawn Flower": {
    height: 1,
    width: 1,
  },
  "White Tulips": {
    height: 1,
    width: 1,
  },
  "Potted Sunflower": {
    height: 1,
    width: 1,
  },
  "Potted Potato": {
    height: 1,
    width: 1,
  },
  "Potted Pumpkin": {
    height: 1,
    width: 1,
  },
  Cactus: {
    height: 1,
    width: 1,
  },
  "Chef Bear": {
    height: 1,
    width: 1,
  },
  "Construction Bear": {
    height: 1,
    width: 1,
  },
  "Angel Bear": {
    height: 1,
    width: 2,
  },
  "Badass Bear": {
    height: 1,
    width: 1,
  },
  "Bear Trap": {
    height: 1,
    width: 1,
  },
  "Brilliant Bear": {
    height: 1,
    width: 1,
  },
  "Classy Bear": {
    height: 1,
    width: 1,
  },
  "Farmer Bear": {
    height: 1,
    width: 1,
  },
  "Sunflower Bear": {
    height: 1,
    width: 1,
  },
  "Rich Bear": {
    height: 1,
    width: 1,
  },
  "Rainbow Artist Bear": {
    width: 1,
    height: 1,
  },
  "Devil Bear": {
    height: 1,
    width: 1,
  },
  "Abandoned Bear": {
    height: 1,
    width: 1,
  },
  "Turtle Bear": {
    height: 1,
    width: 1,
  },
  "T-Rex Skull": {
    height: 1,
    width: 2,
  },
  "Sunflower Coin": {
    height: 1,
    width: 2,
  },
  Foliant: {
    height: 1,
    width: 2,
  },
  "Skeleton King Staff": {
    height: 1,
    width: 2,
  },
  "Lifeguard Bear": {
    height: 1,
    width: 1,
  },
  "Snorkel Bear": {
    height: 1,
    width: 1,
  },
  "Whale Bear": {
    height: 1,
    width: 1,
  },
  "Pirate Bear": {
    height: 1,
    width: 1,
  },
  "Goblin Bear": {
    height: 1,
    width: 1,
  },
  Galleon: {
    height: 1,
    width: 2,
  },
  "Dinosaur Bone": {
    height: 1,
    width: 2,
  },
  "Human Bear": {
    height: 1,
    width: 1,
  },
  "Tiki Totem": {
    height: 1,
    width: 1,
  },
  "Lunar Calendar": {
    height: 1,
    width: 1,
  },
  "Valentine Bear": {
    height: 1,
    width: 1,
  },
  "Easter Bear": {
    height: 1,
    width: 1,
  },
  "Easter Bush": {
    height: 1,
    width: 2,
  },
  "Giant Carrot": {
    height: 3,
    width: 2,
  },
  "Dirt Path": {
    width: 1,
    height: 1,
  },
  Bush: {
    width: 2,
    height: 1,
  },
  "Eggplant Bear": {
    width: 1,
    height: 1,
  },
  "Field Maple": {
    width: 2,
    height: 2,
  },
  "Red Maple": {
    width: 2,
    height: 2,
  },
  "Golden Maple": {
    width: 2,
    height: 2,
  },
  Fence: {
    width: 1,
    height: 1,
  },
  "Stone Fence": {
    width: 1,
    height: 1,
  },
  Shrub: {
    width: 1,
    height: 1,
  },
  "Pine Tree": {
    width: 1,
    height: 2,
  },
  "Bonnie's Tombstone": {
    width: 1,
    height: 1,
  },
  "Chestnut Fungi Stool": {
    width: 1,
    height: 1,
  },
  "Crimson Cap": {
    width: 2,
    height: 2,
  },
  "Dawn Umbrella Seat": {
    width: 1,
    height: 1,
  },
  "Eggplant Grill": {
    width: 1,
    height: 1,
  },
  "Giant Dawn Mushroom": {
    width: 2,
    height: 2,
  },
  "Grubnash's Tombstone": {
    width: 1,
    height: 1,
  },
  "Mahogany Cap": {
    width: 2,
    height: 2,
  },
  "Toadstool Seat": {
    width: 1,
    height: 1,
  },
  Clementine: {
    width: 1,
    height: 1,
  },
  Cobalt: {
    width: 1,
    height: 1,
  },
  "Shroom Glow": {
    width: 2,
    height: 2,
  },
  "Genie Lamp": {
    width: 2,
    height: 1,
  },
  "Genie Bear": {
    width: 1,
    height: 1,
  },
  Candles: {
    width: 1,
    height: 1,
  },
  "Haunted Stump": {
    width: 1,
    height: 1,
  },
  "Spooky Tree": {
    width: 1,
    height: 2,
  },
  "Mini Corn Maze": {
    width: 1,
    height: 1,
  },
  Observer: {
    width: 1,
    height: 1,
  },
  "Crow Rock": {
    width: 2,
    height: 2,
  },
  "Giant Cabbage": {
    width: 2,
    height: 2,
  },
  "Giant Potato": {
    width: 1,
    height: 2,
  },
  "Giant Pumpkin": {
    width: 2,
    height: 2,
  },
  "Town Sign": {
    width: 2,
    height: 1,
  },
  "Lifeguard Ring": {
    width: 1,
    height: 1,
  },
  Surfboard: {
    width: 1,
    height: 2,
  },
  "Hideaway Herman": {
    width: 1,
    height: 1,
  },
  "Shifty Sheldon": {
    width: 1,
    height: 1,
  },
  "Tiki Torch": {
    width: 1,
    height: 1,
  },
  "Beach Umbrella": {
    width: 2,
    height: 2,
  },
  "Time Warp Totem": {
    height: 1,
    width: 1,
  },
  "Bumpkin Nutcracker": {
    height: 1,
    width: 1,
  },
  "Festive Tree": {
    height: 2,
    width: 2,
  },
  "Paper Reed": {
    height: 2,
    width: 1,
  },
  Wagon: {
    height: 1,
    width: 1,
  },
  "Halloween Scarecrow": {
    width: 1,
    height: 1,
  },
  "Vampire Bear": {
    width: 1,
    height: 1,
  },
  "Super Totem": {
    width: 1,
    height: 1,
  },
  "Christmas Stocking": {
    width: 1,
    height: 1,
  },
  "Golden Christmas Stocking": {
    width: 1,
    height: 1,
  },
  "Cozy Fireplace": {
    width: 2,
    height: 1,
  },
  "Christmas Rug": {
    width: 3,
    height: 2,
  },
  "Christmas Candle": {
    width: 1,
    height: 1,
  },
  "Santa Penguin": {
    width: 1,
    height: 1,
  },
  "Penguin Pool": {
    width: 2,
    height: 2,
  },
  Snowman: {
    width: 1,
    height: 1,
  },
  "Festive Toy Train": {
    width: 2,
    height: 2,
  },
  "Golden Cow": {
    width: 2,
    height: 2,
  },
  "Mama Duck": {
    width: 1,
    height: 1,
  },
  "Summer Duckling": {
    width: 1,
    height: 1,
  },
  "Autumn Duckling": {
    width: 1,
    height: 1,
  },
  "Winter Duckling": {
    width: 1,
    height: 1,
  },
  Jin: {
    width: 2,
    height: 2,
  },
  "Floral Arch": {
    width: 3,
    height: 1,
  },
  "Flower Coin": {
    width: 2,
    height: 2,
  },
  "Flower Statue": {
    width: 2,
    height: 3,
  },
  "Heartstruck Tree": {
    width: 2,
    height: 2,
  },
  "Mermaid Fountain": {
    width: 2,
    height: 2,
  },
  "Mysterious Entrance": {
    width: 3,
    height: 3,
  },
  "Streamer's Statue": {
    width: 1,
    height: 1,
  },
  "Moon Fox Statue": {
    width: 2,
    height: 3,
  },
  Cetus: {
    width: 3,
    height: 2,
  },
  "Goldcrest Mosaic Rug": {
    width: 4,
    height: 4,
  },
  "Sandy Mosaic Rug": {
    width: 4,
    height: 4,
  },
  "Twilight Rug": {
    width: 4,
    height: 4,
  },
  "Orchard Rug": {
    width: 4,
    height: 4,
  },
  "Carrot Rug": {
    width: 4,
    height: 4,
  },
  "Beetroot Rug": {
    width: 4,
    height: 4,
  },
  "Harlequin Rug": {
    width: 4,
    height: 4,
  },
  "Large Rug": {
    width: 4,
    height: 4,
  },
  "Paw Prints Rug": {
    width: 3,
    height: 3,
  },
  "Golden Fence": {
    width: 1,
    height: 1,
  },
  "Golden Stone Fence": {
    width: 1,
    height: 1,
  },
  "Golden Pine Tree": {
    width: 1,
    height: 2,
  },
  "Golden Tree": {
    width: 2,
    height: 2,
  },
  "Golden Bush": {
    width: 2,
    height: 1,
  },
  "Black Tile": {
    width: 1,
    height: 1,
  },
  "Blue Tile": {
    width: 1,
    height: 1,
  },
  "Green Tile": {
    width: 1,
    height: 1,
  },
  "Purple Tile": {
    width: 1,
    height: 1,
  },
  "Red Tile": {
    width: 1,
    height: 1,
  },
  "Yellow Tile": {
    width: 1,
    height: 1,
  },
  "Carrot House": {
    width: 2,
    height: 4,
  },
  "Orange Bunny Lantern": {
    width: 1,
    height: 2,
  },
  "White Bunny Lantern": {
    width: 1,
    height: 2,
  },
  "Orange Tunnel Bunny": {
    width: 1,
    height: 1,
  },
  "White Tunnel Bunny": {
    width: 1,
    height: 1,
  },
  "Easter Basket": {
    width: 2,
    height: 2,
  },
  "Paint Buckets": {
    width: 1,
    height: 2,
  },
  "Rainbow Well": {
    width: 2,
    height: 2,
  },
  "Floating Toy": {
    width: 1,
    height: 2,
  },
  "Rainbow Flower": {
    width: 2,
    height: 2,
  },
  "Pony Toy": {
    width: 1,
    height: 1,
  },
  "Giant Acorn": {
    width: 2,
    height: 1,
  },
  "Pet Bowls": {
    width: 2,
    height: 1,
  },
  "Squeaky Chicken": {
    width: 1,
    height: 1,
  },
  "Pet Bed": {
    width: 2,
    height: 1,
  },
  "Red Slime Balloon": {
    width: 1,
    height: 2,
  },
  "Blue Slime Balloon": {
    width: 1,
    height: 2,
  },
  "Wheat Whiskers": {
    width: 1,
    height: 1,
  },
  "Giant Orange": { width: 2, height: 1 },
  "Giant Apple": { width: 2, height: 1 },
  "Giant Banana": { width: 2, height: 1 },
  Cerberus: {
    width: 2,
    height: 2,
  },
  "Witch's Cauldron": {
    width: 2,
    height: 2,
  },
  Raveyard: {
    width: 1,
    height: 2,
  },
  "Haunted House": {
    width: 6,
    height: 5,
  },
  "Mimic Egg": {
    width: 1,
    height: 2,
  },
  "Haunted Tomb": {
    width: 1,
    height: 2,
  },
  Guillotine: {
    width: 2,
    height: 2,
  },
  "Vampire Coffin": {
    width: 2,
    height: 2,
  },
  "Holiday Decorative Totem": {
    width: 1,
    height: 2,
  },
  "Red Holiday Ornament": {
    width: 2,
    height: 2,
  },
  "Green Holiday Ornament": {
    width: 2,
    height: 2,
  },
  "Gift Turtle": {
    width: 2,
    height: 2,
  },
  "Red Nose Reindeer": {
    width: 2,
    height: 2,
  },
  "Tuxedo Claus": {
    width: 2,
    height: 3,
  },
  "Winter Alpaca": {
    width: 2,
    height: 2,
  },
  "Penguin Surprise": {
    width: 3,
    height: 2,
  },
  "Frozen Meat": {
    width: 1,
    height: 1,
  },
  "Ho Ho oh oh…": {
    width: 2,
    height: 2,
  },
  "Teeth Toy": {
    width: 2,
    height: 1,
  },
  "Fake Treasure": {
    width: 2,
    height: 2,
  },
  "Fake Mouse": {
    width: 1,
    height: 1,
  },
  "Pet Tree": {
    width: 1,
    height: 2,
  },
  "Definitely not a Flower": {
    width: 1,
    height: 2,
  },
  "Bumpkin Rug": {
    width: 2,
    height: 2,
  },
  "Goblin Rug": {
    width: 2,
    height: 2,
  },
  "Pet Rug": {
    width: 2,
    height: 2,
  },
  "Jester in a box": {
    width: 2,
    height: 2,
  },
  "The Sunflower Man Statue": {
    width: 2,
    height: 2,
  },
  "Big Table": {
    width: 3,
    height: 3,
  },
  Crate: {
    width: 1,
    height: 1,
  },
  "Empty Pot": {
    width: 2,
    height: 1,
  },
  "High Table": {
    width: 1,
    height: 2,
  },
  "Large Podium": {
    width: 3,
    height: 3,
  },
  "Long Table": {
    width: 2,
    height: 1,
  },
  "Royal Podium": {
    width: 2,
    height: 2,
  },
  "Square Table": {
    width: 2,
    height: 2,
  },
  Stool: {
    width: 1,
    height: 1,
  },
  "Blue Paint Bucket": {
    width: 1,
    height: 2,
  },
  "Green Paint Bucket": {
    width: 1,
    height: 2,
  },
  "Purple Paint Bucket": {
    width: 1,
    height: 2,
  },
  "Yellow Paint Bucket": {
    width: 1,
    height: 2,
  },
  "Color Wheel": {
    width: 2,
    height: 2,
  },
  "Dhol Drum": {
    width: 2,
    height: 2,
  },
  "Mimic Slime Ball": {
    width: 1,
    height: 1,
  },
  "Mimic Winged Slime Ball": {
    width: 1,
    height: 1,
  },
  "Pork Jelly": {
    width: 1,
    height: 1,
  },
  "Rainbow Pork Jelly": {
    width: 1,
    height: 1,
  },
  "Slime Totem": {
    width: 2,
    height: 2,
  },
  "Giant Donut": {
    width: 2,
    height: 2,
  },
  "Fool's Gold": {
    width: 2,
    height: 2,
  },
  "Golden Slime Trophy": {
    width: 1,
    height: 2,
  },
  "Silver Slime Trophy": {
    width: 1,
    height: 2,
  },
  "Bronze Slime Trophy": {
    width: 1,
    height: 2,
  },
  "Corrupted Pumpkin": {
    width: 2,
    height: 2,
  },
  "Huge Jack-o'-lantern": {
    width: 2,
    height: 2,
  },
  "Haunted TV": {
    width: 1,
    height: 1,
  },
  "Zombie Hand Toy": {
    width: 1,
    height: 1,
  },
  "Cool Zombie Tombstone": {
    width: 1,
    height: 2,
  },
  "Destroyed Sign": {
    width: 1,
    height: 1,
  },
  "Skull Candles": {
    width: 2,
    height: 2,
  },
  "Plague Crow": {
    width: 1,
    height: 1,
  },
  "Skeleton Crow": {
    width: 1,
    height: 1,
  },
  "Witch Crow": {
    width: 1,
    height: 2,
  },
  "Fisherbird Crow": {
    width: 2,
    height: 1,
  },
  "Chained Crow": {
    width: 2,
    height: 1,
  },
  "Count Vlad Crow": {
    width: 2,
    height: 1,
  },
  "Lual Crow": {
    width: 1,
    height: 1,
  },
  "King Crow": {
    width: 1,
    height: 1,
  },
  "Devil Crow": {
    width: 1,
    height: 1,
  },
  "Pharaoh Crow": {
    width: 1,
    height: 1,
  },
  "Cultist Crow": {
    width: 1,
    height: 1,
  },
  "Cookie Penguin": {
    width: 1,
    height: 1,
  },
  "Hot Dog Penguin": {
    width: 1,
    height: 1,
  },
  "Santa Gnome": {
    width: 1,
    height: 1,
  },
  "Penguin Ornament": {
    width: 1,
    height: 1,
  },
  "Pine Penguin": {
    width: 1,
    height: 1,
  },
  "Reindeer Penguin": {
    width: 1,
    height: 1,
  },
  "Candy Cane Penguin": {
    width: 1,
    height: 1,
  },
  "Visor Penguin": {
    width: 1,
    height: 1,
  },
  "Santa Figurine": {
    width: 1,
    height: 1,
  },
  "Santa's Gift Machine": {
    width: 2,
    height: 2,
  },
  "Dancing Snowman": {
    width: 2,
    height: 2,
  },
  "Elf and Reindeer": {
    width: 2,
    height: 2,
  },
  "Snow Globe Lamppost": {
    width: 1,
    height: 2,
  },
  "Golden Penguin Trophy": {
    width: 1,
    height: 1,
  },
  "Silver Penguin Trophy": {
    width: 1,
    height: 1,
  },
  "Bronze Penguin Trophy": {
    width: 1,
    height: 1,
  },
};

export const HOME_LANDSCAPING_DECORATIONS: LandscapingDecorationName[] = [
  "Big Table",
  "Crate",
  "Empty Pot",
  "High Table",
  "Large Podium",
  "Long Table",
  "Royal Podium",
  "Square Table",
  "Stool",
];

export type Decoration = {
  name: DecorationName;
  ingredients: Inventory;
  description: string;
  coins?: number;
};

export const LANDSCAPING_DECORATIONS: Record<
  LandscapingDecorationName,
  Decoration
> = {
  "Dirt Path": {
    name: "Dirt Path",
    description: translate("description.dirt.path"),
    coins: 200,
    ingredients: {},
  },
  Bush: {
    name: "Bush",
    description: translate("description.bush"),
    coins: 400,
    ingredients: {
      Wood: new Decimal(5),
    },
  },
  Fence: {
    name: "Fence",
    description: translate("description.fence"),
    coins: 40,
    ingredients: {
      Wood: new Decimal(5),
    },
  },
  "Stone Fence": {
    name: "Stone Fence",
    description: translate("description.stone.fence"),
    coins: 80,
    ingredients: {
      Stone: new Decimal(5),
    },
  },
  "Pine Tree": {
    name: "Pine Tree",
    description: translate("description.pine.tree"),
    coins: 200,
    ingredients: {
      Wood: new Decimal(7),
    },
  },
  Shrub: {
    name: "Shrub",
    description: translate("description.shrub"),
    coins: 200,
    ingredients: {
      Wood: new Decimal(3),
    },
  },
  "Field Maple": {
    name: "Field Maple",
    description: translate("description.field.maple"),
    coins: 200,
    ingredients: {
      Wood: new Decimal(20),
    },
  },
  "Red Maple": {
    name: "Red Maple",
    description: translate("description.red.maple"),
    coins: 200,
    ingredients: {
      Wood: new Decimal(3),
      Gem: new Decimal(1 * BB_TO_GEM_RATIO),
    },
  },
  "Golden Maple": {
    name: "Golden Maple",
    description: translate("description.golden.maple"),
    coins: 200,
    ingredients: {
      Wood: new Decimal(3),
      Gem: new Decimal(1 * BB_TO_GEM_RATIO),
    },
  },
  "Crimson Cap": {
    name: "Crimson Cap",
    description: translate("description.crimson.cap"),
    coins: 16000,
    ingredients: {
      "Wild Mushroom": new Decimal(20),
    },
  },
  "Toadstool Seat": {
    name: "Toadstool Seat",
    description: translate("description.toadstool.seat"),
    coins: 0,
    ingredients: {
      "Wild Mushroom": new Decimal(5),
    },
  },
  "Chestnut Fungi Stool": {
    name: "Chestnut Fungi Stool",
    description: translate("description.chestnut.fungi.stool"),
    coins: 1600,
    ingredients: {
      "Toadstool Seat": new Decimal(1),
      Wood: new Decimal(10),
    },
  },
  "Mahogany Cap": {
    name: "Mahogany Cap",
    description: translate("description.mahogany.cap"),
    coins: 1600,
    ingredients: {
      "Crimson Cap": new Decimal(1),
      Wood: new Decimal(100),
    },
  },
  "Black Tile": {
    name: "Black Tile",
    ingredients: {
      Sand: new Decimal(1),
      "Sea Cucumber": new Decimal(1),
      Eggplant: new Decimal(1),
    },
    description: "",
  },
  "Blue Tile": {
    name: "Blue Tile",
    ingredients: {
      Sand: new Decimal(1),
      "Cockle Shell": new Decimal(1),
      Blueberry: new Decimal(1),
    },
    description: "",
  },
  "Green Tile": {
    name: "Green Tile",
    ingredients: {
      Sand: new Decimal(1),
      Seaweed: new Decimal(1),
      Kale: new Decimal(1),
    },
    description: "",
  },
  "Purple Tile": {
    name: "Purple Tile",
    ingredients: {
      Sand: new Decimal(1),
      "Clam Shell": new Decimal(1),
      Beetroot: new Decimal(1),
    },
    description: "",
  },
  "Red Tile": {
    name: "Red Tile",
    ingredients: {
      Sand: new Decimal(1),
      "Wooden Compass": new Decimal(1),
      Apple: new Decimal(1),
    },
    description: "",
  },
  "Yellow Tile": {
    name: "Yellow Tile",
    ingredients: {
      Sand: new Decimal(1),
      Starfish: new Decimal(1),
      Sunflower: new Decimal(5),
    },
    description: "",
  },
  "White Tulips": {
    name: "White Tulips",
    coins: 80,
    ingredients: {},
    description: translate("description.white.tulips"),
  },
  "Potted Sunflower": {
    name: "Potted Sunflower",
    description: translate("description.potted.sunflower"),
    coins: 80,
    ingredients: {
      Sunflower: new Decimal(100),
    },
  },
  "Potted Potato": {
    name: "Potted Potato",
    description: translate("description.potted.potato"),
    coins: 200,
    ingredients: {
      Potato: new Decimal(200),
    },
  },
  "Potted Pumpkin": {
    name: "Potted Pumpkin",
    description: translate("description.potted.pumpkin"),
    coins: 800,
    ingredients: {
      Pumpkin: new Decimal(200),
    },
  },
  Cactus: {
    name: "Cactus",
    description: translate("description.cactus"),
    coins: 80,
    ingredients: {},
  },
  "Bonnie's Tombstone": {
    name: "Bonnie's Tombstone",
    description: translate("description.bonnies.tombstone"),
    coins: 0,
    ingredients: {
      Stone: new Decimal(10),
    },
  },

  "Grubnash's Tombstone": {
    name: "Grubnash's Tombstone",
    description: translate("description.grubnashs.tombstone"),
    coins: 0,
    ingredients: {
      Stone: new Decimal(20),
      Iron: new Decimal(10),
    },
  },
  "Town Sign": {
    name: "Town Sign",
    description: translate("description.town.sign"),
    coins: 10000,
    ingredients: {
      Wood: new Decimal(100),
    },
  },
  "Big Table": {
    name: "Big Table",
    description: translate("description.big.table"),
    coins: 2000,
    ingredients: {},
  },
  Crate: {
    name: "Crate",
    description: translate("description.crate"),
    coins: 500,
    ingredients: {},
  },
  "Empty Pot": {
    name: "Empty Pot",
    description: translate("description.empty.pot"),
    coins: 500,
    ingredients: {},
  },
  "High Table": {
    name: "High Table",
    description: translate("description.high.table"),
    coins: 1000,
    ingredients: {},
  },
  "Large Podium": {
    name: "Large Podium",
    description: translate("description.large.podium"),
    coins: 2000,
    ingredients: {},
  },
  "Long Table": {
    name: "Long Table",
    description: translate("description.long.table"),
    coins: 1000,
    ingredients: {},
  },
  "Royal Podium": {
    name: "Royal Podium",
    description: translate("description.royal.podium"),
    coins: 2500,
    ingredients: {},
  },
  "Square Table": {
    name: "Square Table",
    description: translate("description.square.table"),
    coins: 1000,
    ingredients: {},
  },
  Stool: {
    name: "Stool",
    description: translate("description.stool"),
    coins: 500,
    ingredients: {},
  },
};

export const POTION_HOUSE_DECORATIONS: Record<
  PotionHouseDecorationName,
  Decoration
> = {
  "Magic Bean": {
    name: "Magic Bean",
    description: translate("description.magic.bean"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(2000),
    },
  },
  "Giant Potato": {
    name: "Giant Potato",
    description: translate("description.giant.potato"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(500),
    },
  },
  "Giant Pumpkin": {
    name: "Giant Pumpkin",
    description: translate("description.giant.pumpkin"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(750),
    },
  },
  "Giant Cabbage": {
    name: "Giant Cabbage",
    description: translate("description.giant.cabbage"),
    coins: 0,
    ingredients: {
      "Potion Ticket": new Decimal(1000),
    },
  },
};

export const DECORATIONS: Record<
  ShopDecorationName | PotionHouseDecorationName,
  Decoration
> = {
  ...LANDSCAPING_DECORATIONS,
  ...POTION_HOUSE_DECORATIONS,
};
