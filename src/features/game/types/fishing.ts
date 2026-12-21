import type { Worm } from "./composters";
import type {
  BoostName,
  GameState,
  InventoryItemName,
  TemperateSeasonName,
} from "./game";
import { isWearableActive } from "../lib/wearables";
import { translate } from "lib/i18n/translate";
import type { PurchaseOptions } from "./buyOptionPurchaseItem";
import { Decimal } from "decimal.js-light";
import { isCollectibleBuilt } from "../lib/collectibleBuilt";
import type { ChapterName } from "./chapters";
import { getCurrentChapter } from "./chapters";
import { hasVipAccess } from "../lib/vipAccess";
import type { CrustaceanChum } from "./crustaceans";
import { getSkillLevel, SKILL_RANKS } from "./bumpkinSkills";

export type PurchaseableBait = "Fishing Lure";
export type GuaranteedBait =
  | "Fish Flake"
  | "Fish Stick"
  | "Fish Oil"
  | "Crab Stick";
export type FermentationBait =
  | "Capsule Bait"
  | "Umbrella Bait"
  | "Crimson Baitfish";
export type FishingBait =
  | Worm
  | PurchaseableBait
  | GuaranteedBait
  | FermentationBait;
export type FishType =
  | "basic"
  | "advanced"
  | "expert"
  | "marine marvel"
  | "chapter";

export type FishName =
  | "Anchovy"
  | "Butterflyfish"
  | "Blowfish"
  | "Clownfish"
  | "Sea Bass"
  | "Sea Horse"
  | "Horse Mackerel"
  | "Halibut"
  | "Squid"
  | "Red Snapper"
  | "Moray Eel"
  | "Olive Flounder"
  | "Napoleanfish"
  | "Surgeonfish"
  | "Zebra Turkeyfish"
  | "Angelfish"
  | "Ray"
  | "Hammerhead shark"
  | "Barred Knifejaw" // Coming Soon
  | "Tuna"
  | "Mahi Mahi"
  | "Blue Marlin"
  | "Oarfish"
  | "Football fish"
  | "Sunfish"
  | "Coelacanth"
  | "Parrotfish"
  | "Whale Shark"
  | "Saw Shark"
  | "White Shark"
  | "Porgy"
  | "Muskellunge"
  | "Trout"
  | "Walleye"
  | "Weakfish"
  | "Rock Blackfish"
  | "Cobia"
  | "Tilapia";

export type AgedFishName = `Aged ${FishName}`;
export type PrimeAgedFishName = `Prime Aged ${FishName}`;

export type MarineMarvelName =
  | "Twilight Anglerfish"
  | "Starlight Tuna"
  | "Radiant Ray"
  | "Phantom Barracuda"
  | "Gilded Swordfish"
  | "Crimson Carp"
  | "Battle Fish"
  | "Lemon Shark"
  | "Longhorn Cowfish"
  | "Jellyfish"
  | "Pink Dolphin"
  | "Poseidon"
  | "Super Star"
  | "Giant Isopod"
  | "Nautilus"
  | "Dollocaris"
  | "Deep Sea Pig"
  | "Deep Sea Slug"
  | "Crystal Shrimp"
  | "Crocodile"
  | "Dumbo Octopus"
  | "Seahorse Dad"
  | "Manatee"
  | "Betta"
  | "Macropinna";

export type OldFishName = "Kraken Tentacle";

export const PURCHASEABLE_BAIT: Record<PurchaseableBait, PurchaseOptions> = {
  "Fishing Lure": {
    purchaseOptions: {
      Gem: { ingredients: { Gem: new Decimal(10) } },
      Feather: { ingredients: { Feather: new Decimal(100) } },
    },
    description: translate("purchaseableBait.fishingLure.description"),
    name: "Fishing Lure",
  },
};

export type Chum = Extract<
  InventoryItemName,
  | "Gold"
  | "Iron"
  | "Stone"
  | "Egg"
  | "Sunflower"
  | "Potato"
  | "Pumpkin"
  | "Carrot"
  | "Cabbage"
  | "Beetroot"
  | "Cauliflower"
  | "Parsnip"
  | "Eggplant"
  | "Radish"
  | "Corn"
  | "Wheat"
  | "Kale"
  | "Barley"
  | "Blueberry"
  | "Orange"
  | "Apple"
  | "Banana"
  | "Seaweed"
  | "Crab"
  | "Anchovy"
  | "Red Snapper"
  | "Tuna"
  | "Squid"
  | "Wood"
  | "Red Pansy"
  | "Rich Chicken"
  | "Fat Chicken"
  | "Speed Chicken"
  | "Horse Mackerel"
  | "Sunfish"
  | "Zebra Turkeyfish"
  | "Wild Mushroom"
  | "Honey"
  | "Rhubarb"
  | "Broccoli"
  | "Pepper"
  | "Artichoke"
  | "Yam"
  | "Onion"
  | "Turnip"
  | "Zucchini"
  | "Weed"
  | "Acorn"
>;

export const CHUM_AMOUNTS: Record<Chum, number> = {
  Gold: 1,
  "Wild Mushroom": 1,
  Honey: 1,
  Iron: 5,
  Stone: 5,
  Egg: 5,
  Sunflower: 50,
  Potato: 20,
  Yam: 20,
  Rhubarb: 20,
  Pumpkin: 20,
  Carrot: 10,
  Cabbage: 10,
  Broccoli: 10,
  Pepper: 10,
  Beetroot: 10,
  Onion: 5,
  Cauliflower: 5,
  Parsnip: 5,
  Eggplant: 5,
  Corn: 5,
  Radish: 5,
  Turnip: 5,
  Wheat: 5,
  Kale: 5,
  Barley: 3,
  Artichoke: 3,
  Blueberry: 3,
  Orange: 3,
  Apple: 3,
  Banana: 3,
  Seaweed: 1,
  Crab: 2,
  Anchovy: 1,
  "Red Snapper": 1,
  Tuna: 1,
  Squid: 1,
  Wood: 5,
  "Red Pansy": 1,
  "Fat Chicken": 3,
  "Rich Chicken": 3,
  "Speed Chicken": 3,
  "Horse Mackerel": 1,
  Sunfish: 1,
  "Zebra Turkeyfish": 1,
  Zucchini: 20,
  Weed: 3,
  Acorn: 3,
};

export const CHUM_DETAILS: Record<Chum | CrustaceanChum, string> = {
  Gold: translate("chumDetails.gold"),
  Iron: translate("chumDetails.iron"),
  Stone: translate("chumDetails.stone"),
  Egg: translate("chumDetails.egg"),
  Sunflower: translate("chumDetails.sunflower"),
  Potato: translate("chumDetails.potato"),
  Pumpkin: translate("chumDetails.pumpkin"),
  Carrot: translate("chumDetails.carrot"),
  Cabbage: translate("chumDetails.cabbage"),
  Beetroot: translate("chumDetails.beetroot"),
  Cauliflower: translate("chumDetails.cauliflower"),
  Parsnip: translate("chumDetails.parsnip"),
  Eggplant: translate("chumDetails.eggplant"),
  Corn: translate("chumDetails.corn"),
  Radish: translate("chumDetails.radish"),
  Wheat: translate("chumDetails.wheat"),
  Kale: translate("chumDetails.kale"),
  Barley: "",
  Blueberry: translate("chumDetails.blueberry"),
  Orange: translate("chumDetails.orange"),
  Apple: translate("chumDetails.apple"),
  Banana: translate("chumDetails.banana"),
  Seaweed: translate("chumDetails.seaweed"),
  Crab: translate("chumDetails.crab"),
  Anchovy: translate("chumDetails.anchovy"),
  "Red Snapper": translate("chumDetails.redSnapper"),
  Tuna: translate("chumDetails.tuna"),
  Squid: translate("chumDetails.squid"),
  Wood: translate("chumDetails.wood"),
  "Red Pansy": translate("chumDetails.redPansy"),
  "Fat Chicken": translate("chumDetails.fatChicken"),
  "Rich Chicken": translate("chumDetails.richChicken"),
  "Speed Chicken": translate("chumDetails.speedChicken"),
  "Horse Mackerel": translate("chumDetails.horseMackerel"),
  Sunfish: translate("chumDetails.sunfish"),
  "Zebra Turkeyfish": translate("chumDetails.zebraFish"),
  "Wild Mushroom": translate("chumDetails.wildMushroom"),
  Honey: translate("chumDetails.honey"),
  Rhubarb: translate("chumDetails.rhubarb"),
  Yam: translate("chumDetails.yam"),
  Broccoli: translate("chumDetails.broccoli"),
  Pepper: translate("chumDetails.pepper"),
  Artichoke: translate("chumDetails.artichoke"),
  Onion: translate("chumDetails.onion"),
  Turnip: translate("chumDetails.turnip"),
  Zucchini: translate("chumDetails.zucchini"),
  Weed: translate("chumDetails.weed"),
  Acorn: translate("chumDetails.acorn"),
  "Heart leaf": translate("chumDetails.heartLeaf"),
  Ribbon: translate("chumDetails.ribbon"),
  "Wild Grass": translate("chumDetails.wildGrass"),
  "Frost Pebble": translate("chumDetails.frostPebble"),
  Grape: translate("chumDetails.grape"),
  Rice: translate("chumDetails.rice"),
  Crimstone: translate("chumDetails.crimstone"),
  Moonfur: translate("chumDetails.moonfur"),
  "Fish Stick": translate("chumDetails.fishStick"),
  "Fish Oil": translate("chumDetails.fishOil"),
  "Crab Stick": translate("chumDetails.crabStick"),
  "Chewed Bone": translate("chumDetails.chewedBone"),
  Ruffroot: translate("chumDetails.ruffroot"),
  Dewberry: translate("chumDetails.dewberry"),
  Duskberry: translate("chumDetails.duskberry"),
  Lunara: translate("chumDetails.lunara"),
};

type Fish = {
  baits: FishingBait[];
  type: FishType;
  likes: Chum[];
  seasons: TemperateSeasonName[];
};

export type ChapterFish = Extract<
  MarineMarvelName,
  | "Crimson Carp"
  | "Lemon Shark"
  | "Battle Fish"
  | "Longhorn Cowfish"
  | "Jellyfish"
  | "Pink Dolphin"
  | "Poseidon"
  | "Super Star"
  | "Giant Isopod"
  | "Nautilus"
  | "Dollocaris"
  | "Deep Sea Pig"
  | "Deep Sea Slug"
  | "Crystal Shrimp"
  | "Crocodile"
  | "Dumbo Octopus"
  | "Seahorse Dad"
  | "Manatee"
  | "Betta"
  | "Macropinna"
>;

export const CHAPTER_FISH: Record<ChapterFish, Fish> = {
  "Crimson Carp": {
    baits: ["Grub", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Battle Fish": {
    baits: ["Earthworm", "Grub", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Lemon Shark": {
    baits: ["Grub", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Longhorn Cowfish": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Jellyfish: {
    baits: ["Grub", "Red Wiggler", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Pink Dolphin": {
    baits: ["Grub", "Red Wiggler", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Poseidon: {
    baits: ["Grub", "Red Wiggler", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Super Star": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Giant Isopod": {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Nautilus: {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Dollocaris: {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Deep Sea Pig": {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Deep Sea Slug": {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Crystal Shrimp": {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Crocodile: {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Dumbo Octopus": {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  "Seahorse Dad": {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Manatee: {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Betta: {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
  Macropinna: {
    baits: [],
    type: "chapter",
    likes: [],
    seasons: [],
  },
};

// TODO
export const FISH: Record<FishName | MarineMarvelName, Fish> = {
  // Basic
  Anchovy: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Carrot", "Egg"],
    seasons: ["spring", "summer", "autumn", "winter"],
  },
  Butterflyfish: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Sunflower"],
    seasons: ["summer", "autumn"],
  },

  Blowfish: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Yam"],
    seasons: ["winter"],
  },
  Clownfish: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Cabbage"],
    seasons: ["summer", "winter"],
  },
  "Sea Bass": {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Anchovy"],
    seasons: ["spring", "autumn"],
  },
  "Sea Horse": {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Seaweed"],
    seasons: ["spring", "summer"],
  },
  "Horse Mackerel": {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Blueberry"],
    seasons: ["summer", "winter"],
  },
  Halibut: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Anchovy"],
    seasons: ["spring", "autumn"],
  },
  Squid: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Eggplant", "Onion"],
    seasons: ["spring", "winter"],
  },
  Porgy: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Yam"],
    seasons: ["spring"],
  },
  Muskellunge: {
    baits: ["Earthworm"],
    type: "basic",
    likes: ["Turnip"],
    seasons: ["autumn"],
  },

  // Advanced
  "Red Snapper": {
    baits: ["Grub", "Red Wiggler", "Fishing Lure"],
    type: "advanced",
    likes: ["Apple", "Honey"],
    seasons: ["spring", "summer", "autumn", "winter"],
  },
  "Moray Eel": {
    baits: ["Earthworm", "Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Gold"],
    seasons: ["summer", "autumn"],
  },
  "Olive Flounder": {
    baits: ["Earthworm", "Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Rhubarb"],
    seasons: ["spring", "autumn"],
  },
  Napoleanfish: {
    baits: ["Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Carrot"],
    seasons: ["summer", "autumn"],
  },
  Surgeonfish: {
    baits: ["Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Orange"],
    seasons: ["summer", "autumn"],
  },
  Angelfish: {
    baits: ["Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Banana"],
    seasons: ["summer", "winter"],
  },
  "Zebra Turkeyfish": {
    baits: ["Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Beetroot", "Rhubarb"],
    seasons: ["spring", "summer"],
  },
  Ray: {
    baits: ["Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Squid"],
    seasons: ["spring", "summer"],
  },
  "Hammerhead shark": {
    baits: ["Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Iron"],
    seasons: ["summer", "autumn"],
  },
  "Barred Knifejaw": {
    baits: ["Grub", "Fishing Lure"],
    type: "advanced",
    likes: ["Anchovy"],
    seasons: ["spring", "summer"],
  },
  Walleye: {
    baits: ["Grub"],
    type: "advanced",
    likes: ["Broccoli"],
    seasons: ["winter"],
  },
  "Rock Blackfish": {
    baits: ["Grub"],
    type: "advanced",
    likes: ["Onion"],
    seasons: ["autumn"],
  },
  Tilapia: {
    baits: ["Grub"],
    type: "advanced",
    likes: ["Zucchini"],
    seasons: ["summer"],
  },

  // Expert
  Tuna: {
    baits: ["Grub", "Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Orange", "Wild Mushroom"],
    seasons: ["spring", "summer", "autumn", "winter"],
  },
  "Mahi Mahi": {
    baits: ["Grub", "Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Corn"],
    seasons: ["summer", "autumn"],
  },
  "Blue Marlin": {
    baits: ["Grub", "Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Wheat"],
    seasons: ["summer", "winter"],
  },
  Oarfish: {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Kale"],
    seasons: ["spring", "winter"],
  },
  "Football fish": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Sunflower"],
    seasons: ["winter"],
  },
  Sunfish: {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Anchovy"],
    seasons: ["summer", "autumn"],
  },
  Coelacanth: {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Cabbage"],
    seasons: ["spring", "winter"],
  },
  Parrotfish: {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Seaweed"],
    seasons: ["spring", "summer"],
  },
  "Whale Shark": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Crab", "Fat Chicken"],
    seasons: ["summer", "winter"],
  },
  "Saw Shark": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Red Snapper", "Speed Chicken"],
    seasons: ["spring", "summer"],
  },
  "White Shark": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "expert",
    likes: ["Tuna", "Rich Chicken"],
    seasons: ["summer", "winter"],
  },
  Cobia: {
    baits: ["Red Wiggler"],
    type: "expert",
    likes: ["Broccoli"],
    seasons: ["summer"],
  },
  Trout: {
    baits: ["Red Wiggler"],
    type: "expert",
    likes: ["Pepper"],
    seasons: ["winter"],
  },
  Weakfish: {
    baits: ["Red Wiggler"],
    type: "expert",
    likes: ["Artichoke"],
    seasons: ["spring"],
  },

  // Marine Marvel
  "Twilight Anglerfish": {
    baits: ["Red Wiggler", "Grub", "Fishing Lure"],
    type: "marine marvel",
    likes: ["Sunfish"],
    seasons: ["winter", "spring", "summer", "autumn"],
  },
  "Starlight Tuna": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "marine marvel",
    likes: ["Horse Mackerel", "Zebra Turkeyfish"],
    seasons: ["winter", "spring", "summer", "autumn"],
  },
  "Radiant Ray": {
    baits: ["Red Wiggler", "Fishing Lure"],
    type: "marine marvel",
    likes: ["Iron"],
    seasons: ["winter", "spring", "summer", "autumn"],
  },
  "Phantom Barracuda": {
    baits: ["Grub", "Fishing Lure"],
    type: "marine marvel",
    likes: ["Squid"],
    seasons: ["winter", "spring", "summer", "autumn"],
  },
  "Gilded Swordfish": {
    baits: ["Earthworm", "Red Wiggler", "Fishing Lure"],
    type: "marine marvel",
    likes: ["Gold"],
    seasons: ["winter", "spring", "summer", "autumn"],
  },

  ...CHAPTER_FISH,
};

export function getFishNamesByTier(
  tier: Extract<FishType, "basic" | "advanced" | "expert">,
): FishName[] {
  return (Object.keys(FISH) as (FishName | MarineMarvelName)[]).filter(
    (name) => FISH[name].type === tier,
  ) as FishName[];
}

/** Fermentation baits count as the matching worm for fish `baits` lists. */
export function baitMatchesFishRequirement(
  selected: FishingBait,
  allowed: FishingBait,
): boolean {
  if (selected === allowed) return true;
  if (allowed === "Earthworm" && selected === "Capsule Bait") return true;
  if (allowed === "Grub" && selected === "Umbrella Bait") return true;
  if (allowed === "Red Wiggler" && selected === "Crimson Baitfish") return true;
  return false;
}

/** Map fermentation bait to worm for attraction / chum logic keyed by worm. */
export function normalizeBaitForWormMechanics(bait: FishingBait): FishingBait {
  if (bait === "Capsule Bait") return "Earthworm";
  if (bait === "Umbrella Bait") return "Grub";
  if (bait === "Crimson Baitfish") return "Red Wiggler";
  return bait;
}

/** Fermentation baits to list in the fishing guide when a fish accepts the matching worm. */
export function getFermentationBaitsForFishBaits(
  fishBaits: readonly FishingBait[],
): FishingBait[] {
  const extra: FishingBait[] = [];
  if (fishBaits.includes("Earthworm")) extra.push("Capsule Bait");
  if (fishBaits.includes("Grub")) extra.push("Umbrella Bait");
  if (fishBaits.includes("Red Wiggler")) extra.push("Crimson Baitfish");
  return extra;
}

/**
 * Difficulty 1-5 how hard the challenge will be
 */
export const FISH_DIFFICULTY: Partial<
  Record<FishName | MarineMarvelName, number>
> = {
  "Horse Mackerel": 1,
  Squid: 1,
  "Zebra Turkeyfish": 1,
  Ray: 1,
  "Hammerhead shark": 2,
  Sunfish: 2,
  Coelacanth: 2,
  "Barred Knifejaw": 3,
  "Whale Shark": 3,
  "Gilded Swordfish": 3,
  "Saw Shark": 4,
  "White Shark": 4,
  "Radiant Ray": 4,
  "Phantom Barracuda": 4,
  "Starlight Tuna": 5,
  "Twilight Anglerfish": 5,
  "Pink Dolphin": 5,
};

// How difficulty the puzzle is to solve for the map
export const MAP_PUZZLE_DIFFICULTY: Record<MarineMarvelName, number> = {
  "Starlight Tuna": 2,
  "Twilight Anglerfish": 3,
  "Radiant Ray": 3,
  "Phantom Barracuda": 4,
  "Gilded Swordfish": 4,
  "Crimson Carp": 3,
  "Battle Fish": 3,
  "Lemon Shark": 3,
  "Longhorn Cowfish": 3,
  Jellyfish: 3,
  "Pink Dolphin": 3,
  Poseidon: 3,
  "Super Star": 4,
  "Giant Isopod": 2,
  Nautilus: 4,
  Dollocaris: 5,
  "Deep Sea Pig": 3,
  "Deep Sea Slug": 4,
  "Crystal Shrimp": 3,
  Crocodile: 3,
  "Dumbo Octopus": 3,
  "Seahorse Dad": 4,
  // TODO(Cave Dwellers): set with the keepsake / boost / tradable roles
  Manatee: 4,
  Betta: 3,
  Macropinna: 3,
};

export function getDailyFishingCount(state: GameState): number {
  const today = new Date().toISOString().split("T")[0];
  return state.fishing.dailyAttempts?.[today] ?? 0;
}

export const BASE_DAILY_FISHING_LIMIT = 20;

export function getDailyFishingLimit(
  game: GameState,
  createdAt: number,
): {
  limit: number;
  boostsUsed: { name: BoostName; value: string }[];
} {
  let limit = BASE_DAILY_FISHING_LIMIT;
  const boostsUsed: { name: BoostName; value: string }[] = [];

  // +10 daily limit if player has Angler Waders
  if (isWearableActive({ name: "Angler Waders", game })) {
    limit += 10;
    boostsUsed.push({ name: "Angler Waders", value: "+10" });
  }

  // +5 Daily Limit if the player has Reelmaster's Chair
  if (isCollectibleBuilt({ name: "Reelmaster's Chair", game })) {
    limit += 5;
    boostsUsed.push({ name: "Reelmaster's Chair", value: "+5" });
  }

  // +5 daily limit if player has Nautilus
  if (isCollectibleBuilt({ name: "Nautilus", game })) {
    limit += 5;
    boostsUsed.push({ name: "Nautilus", value: "+5" });
  }

  // +5 daily limit if player has Deep Sea Slug
  if (isCollectibleBuilt({ name: "Deep Sea Slug", game })) {
    limit += 5;
    boostsUsed.push({ name: "Deep Sea Slug", value: "+5" });
  }

  // +5 daily limit if player has Otty the Otter
  if (isCollectibleBuilt({ name: "Otty the Otter", game })) {
    limit += 5;
    boostsUsed.push({ name: "Otty the Otter", value: "+5" });
  }

  const skills = game.bumpkin?.skills ?? {};

  // +5/+7/+10 daily limit per rank if player has Fisherman's 5 Fold skill
  const fishermansFiveFoldLevel = getSkillLevel(skills, "Fisherman's 5 Fold");
  if (fishermansFiveFoldLevel) {
    const bonus =
      SKILL_RANKS["Fisherman's 5 Fold"].ranks[fishermansFiveFoldLevel - 1];
    limit += bonus;
    boostsUsed.push({ name: "Fisherman's 5 Fold", value: `+${bonus}` });
  }

  // +10/+18/+25 daily limit per rank if player has Fisherman's 10 Fold skill
  const fishermansTenFoldLevel = getSkillLevel(skills, "Fisherman's 10 Fold");
  if (fishermansTenFoldLevel) {
    const bonus =
      SKILL_RANKS["Fisherman's 10 Fold"].ranks[fishermansTenFoldLevel - 1];
    limit += bonus;
    boostsUsed.push({ name: "Fisherman's 10 Fold", value: `+${bonus}` });
  }

  // +10/+30/+50 daily limit per rank if player has the More With Less skill
  const moreWithLessLevel = getSkillLevel(skills, "More With Less");
  if (moreWithLessLevel) {
    const bonus = SKILL_RANKS["More With Less"].ranks[moreWithLessLevel - 1];
    limit += bonus;
    boostsUsed.push({ name: "More With Less", value: `+${bonus}` });
  }

  // +5 daily limit if player has Saw Fish
  if (isWearableActive({ name: "Saw Fish", game })) {
    limit += 5;
    boostsUsed.push({ name: "Saw Fish", value: "+5" });
  }

  if (
    hasVipAccess({ game, now: createdAt }) &&
    getCurrentChapter(createdAt) === "Crabs and Traps"
  ) {
    limit += 5;
    boostsUsed.push({ name: "VIP Access", value: "+5" });
  }

  return { limit, boostsUsed };
}

export const GUARANTEED_BAIT: GuaranteedBait[] = [
  "Fish Flake",
  "Fish Stick",
  "Fish Oil",
  "Crab Stick",
];

export const GUARANTEED_CATCH_BY_BAIT: Record<GuaranteedBait, FishName[]> = {
  "Fish Flake": [
    "Anchovy",
    "Butterflyfish",
    "Halibut",
    "Blowfish",
    "Porgy",
    "Clownfish",
    "Sea Bass",
    "Sea Horse",
    "Muskellunge",
    "Horse Mackerel",
    "Squid",
    "Moray Eel",
    "Olive Flounder",
    "Tilapia",
    "Napoleanfish",
    "Surgeonfish",
    "Zebra Turkeyfish",
    "Walleye",
    "Angelfish",
    "Ray",
  ],
  "Fish Stick": [
    "Rock Blackfish",
    "Hammerhead shark",
    "Tuna",
    "Mahi Mahi",
    "Blue Marlin",
    "Weakfish",
    "Oarfish",
    "Football fish",
    "Sunfish",
    "Cobia",
  ],
  "Fish Oil": ["Barred Knifejaw", "Trout", "Coelacanth", "Saw Shark"],
  "Crab Stick": ["Barred Knifejaw", "Whale Shark", "White Shark", "Parrotfish"],
};

export const isGuaranteedBait = (
  bait: FishingBait | undefined,
): bait is GuaranteedBait => {
  if (!bait) return false;
  return GUARANTEED_BAIT.includes(bait as GuaranteedBait);
};

export const getSeasonalGuaranteedCatch = (bait: FishingBait) => {
  if (!isGuaranteedBait(bait)) return [];

  return GUARANTEED_CATCH_BY_BAIT[bait];
};

export const BAIT: Record<FishingBait, true> = {
  Earthworm: true,
  Grub: true,
  "Red Wiggler": true,
  "Fishing Lure": true,
  "Fish Flake": true,
  "Fish Stick": true,
  "Fish Oil": true,
  "Crab Stick": true,
  "Capsule Bait": true,
  "Umbrella Bait": true,
  "Crimson Baitfish": true,
};

export type MapPieceFishTrigger = {
  marvel: MarineMarvelName;
  odds: number;
};

const BASE_MAP_PIECE_TRIGGERS = {
  Halibut: { marvel: "Starlight Tuna", odds: 0.025 },
  "Horse Mackerel": { marvel: "Starlight Tuna", odds: 0.36 },
  Clownfish: { marvel: "Twilight Anglerfish", odds: 0.025 },
  Parrotfish: { marvel: "Twilight Anglerfish", odds: 0.21 },
  "Rock Blackfish": { marvel: "Gilded Swordfish", odds: 0.05 },
  "White Shark": { marvel: "Gilded Swordfish", odds: 0.3 },
  Trout: { marvel: "Radiant Ray", odds: 0.02 },
  "Hammerhead shark": { marvel: "Radiant Ray", odds: 0.05 },
  "Mahi Mahi": { marvel: "Phantom Barracuda", odds: 0.0018 },
  Squid: { marvel: "Phantom Barracuda", odds: 0.05 },
} satisfies Partial<Record<FishName, MapPieceFishTrigger>>;

type BaseMapPieceFishName = keyof typeof BASE_MAP_PIECE_TRIGGERS;

type MapPieceTriggers = Partial<
  Record<Exclude<FishName, BaseMapPieceFishName>, MapPieceFishTrigger>
>;

export const CHAPTER_MAP_PIECE_TRIGGERS: Partial<
  Record<ChapterName, MapPieceTriggers>
> = {
  "Paw Prints": {
    "Red Snapper": { marvel: "Super Star", odds: 0.01 },
    "Whale Shark": { marvel: "Super Star", odds: 0.1 },
  },
  "Crabs and Traps": {
    Anchovy: { marvel: "Giant Isopod", odds: 0.008 },
    Oarfish: { marvel: "Giant Isopod", odds: 0.03 },
    "Sea Horse": { marvel: "Nautilus", odds: 0.01 },
    Tuna: { marvel: "Nautilus", odds: 0.002 },
    Sunfish: { marvel: "Dollocaris", odds: 0.005 },
    "Football fish": { marvel: "Dollocaris", odds: 0.005 },
  },
  "Salt Awakening": {
    Tuna: { marvel: "Crystal Shrimp", odds: 0.008 },
    "Sea Bass": { marvel: "Crystal Shrimp", odds: 0.03 },
    Surgeonfish: { marvel: "Deep Sea Slug", odds: 0.001 },
    "Barred Knifejaw": { marvel: "Deep Sea Slug", odds: 0.01 },
    Sunfish: { marvel: "Deep Sea Pig", odds: 0.005 },
    Coelacanth: { marvel: "Deep Sea Pig", odds: 0.005 },
  },
  "Ascension Age": {
    "Red Snapper": { marvel: "Crocodile", odds: 0.005 },
    "Moray Eel": { marvel: "Crocodile", odds: 0.015 },
    "Olive Flounder": { marvel: "Dumbo Octopus", odds: 0.005 },
    Napoleanfish: { marvel: "Dumbo Octopus", odds: 0.005 },
    Angelfish: { marvel: "Seahorse Dad", odds: 0.001 },
    Porgy: { marvel: "Seahorse Dad", odds: 0.01 },
  },
  "Cave Dwellers": {
    "Moray Eel": { marvel: "Macropinna", odds: 0.015 },
    Coelacanth: { marvel: "Macropinna", odds: 0.01 },
    "Zebra Turkeyfish": { marvel: "Betta", odds: 0.01 },
    Muskellunge: { marvel: "Betta", odds: 0.02 },
    Blowfish: { marvel: "Betta", odds: 0.01 },
    "Whale Shark": { marvel: "Manatee", odds: 0.01 },
    "Sea Bass": { marvel: "Manatee", odds: 0.002 },
  },
};

export function getMapPieceFishTriggers(
  now: number,
): Partial<Record<FishName, MapPieceFishTrigger>> {
  const currentChapter = getCurrentChapter(now);
  const triggers: Partial<Record<FishName, MapPieceFishTrigger>> = {
    ...BASE_MAP_PIECE_TRIGGERS,
    ...CHAPTER_MAP_PIECE_TRIGGERS[currentChapter],
  };

  return triggers;
}

export const MAP_PIECE_CHAPTERS: Partial<
  Record<MarineMarvelName, ChapterName>
> = {
  "Super Star": "Paw Prints",
  "Giant Isopod": "Crabs and Traps",
  Nautilus: "Crabs and Traps",
  Dollocaris: "Crabs and Traps",
  "Deep Sea Pig": "Salt Awakening",
  "Deep Sea Slug": "Salt Awakening",
  "Crystal Shrimp": "Salt Awakening",
  Crocodile: "Ascension Age",
  "Dumbo Octopus": "Ascension Age",
  "Seahorse Dad": "Ascension Age",
  Manatee: "Cave Dwellers",
  Betta: "Cave Dwellers",
  Macropinna: "Cave Dwellers",
};

export const MAP_PIECE_MARVELS: MarineMarvelName[] = [
  ...new Set(
    [
      ...Object.values(BASE_MAP_PIECE_TRIGGERS),
      ...Object.values(CHAPTER_MAP_PIECE_TRIGGERS).flatMap((t) =>
        Object.values(t ?? {}),
      ),
    ].map((t) => t.marvel),
  ),
];
