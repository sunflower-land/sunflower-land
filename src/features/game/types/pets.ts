import Decimal from "decimal.js-light";
import type { Decoration } from "./decorations";
import type { CraftableCollectible, PlaceableLocation } from "./collectibles";
import type { CookableName } from "./consumables";
import { getKeys, getObjectEntries } from "lib/object";
import type { GameState, InventoryItemName } from "./game";
import type { Coordinates } from "../expansion/components/MapPlacement";
import type { PetTraits } from "features/pets/data/types";
import { getPetNFTRevealConfig } from "./petRevealConfig";

export const SOCIAL_PET_XP_PER_HELP = 5;
export const SOCIAL_PET_DAILY_XP_LIMIT = 50;

// Pet House capacity limits based on level
// commonPets = max breeds allowed (1/4/7), nftPets = max NFT pets
export const PET_HOUSE_CAPACITY: Record<
  number,
  { commonPets: number; nftPets: number }
> = {
  1: { commonPets: 3, nftPets: 1 },
  2: { commonPets: 5, nftPets: 4 },
  3: { commonPets: 7, nftPets: 7 },
};

// Pet NFT dimensions for collision detection and placement
export const PET_NFT_DIMENSIONS = { width: 2, height: 2 };

export type PetName =
  // Dogs
  | "Barkley"
  | "Biscuit"
  | "Cloudy"

  // Cats
  | "Meowchi"
  | "Butters"
  | "Smokey"

  // Owls
  | "Twizzle"
  | "Flicker"
  | "Pippin"

  // Horses
  | "Burro"
  | "Pinto"
  | "Roan"
  | "Stallion"

  // Bulls
  | "Mudhorn"
  | "Bison"
  | "Oxen"

  // Hamsters
  | "Nibbles"
  | "Peanuts"

  // Penguins
  | "Waddles"
  | "Pip"
  | "Skipper"

  // Goat - Not used
  | "Ramsey";

export type CommonPetType =
  | "Dog"
  | "Cat"
  | "Owl"
  | "Horse"
  | "Bull"
  | "Hamster"
  | "Penguin";

export const PET_NFT_TYPES = [
  "Ram",
  "Dragon",
  "Phoenix",
  "Griffin",
  "Warthog",
  "Wolf",
  "Bear",
] as const;

export type PetNFTType = (typeof PET_NFT_TYPES)[number];

export type PetType = CommonPetType | PetNFTType;

export const PET_CATEGORY_NAMES = [
  "Guardian",
  "Hunter",
  "Voyager",
  "Beast",
  "Moonkin",
  "Snowkin",
  "Forager",
] as const;

export type PetCategoryName = (typeof PET_CATEGORY_NAMES)[number];

export type PetResourceName =
  | "Acorn"
  | "Ruffroot"
  | "Chewed Bone"
  | "Heart leaf"
  | "Frost Pebble"
  | "Wild Grass"
  | "Ribbon"
  | "Dewberry"
  | "Moonfur"
  | "Fossil Shell";

export type Pet = {
  name: PetName;
  requests: {
    food: CookableName[];
    foodFed?: CookableName[];
    fedAt: number;
    resets?: {
      [date: string]: number;
    };
  };
  fetches?: Partial<Record<PetResourceName, number>>; // Used to track the number of times a pet has fetched a resource
  fetchSeeds?: Partial<Record<PetResourceName, number>>; // Store the next seed
  energy: number;
  experience: number;
  pettedAt: number;
  cheeredAt?: number; // Used to determine if a pet has been cheered up
  dailySocialXP?: {
    [date: string]: number;
  };
  visitedAt?: number; // Local only field
};

export type PetNFTName = `Pet #${number}`;

export type PetNFT = Omit<Pet, "name"> & {
  id: number;
  name: PetNFTName;
  coordinates?: Coordinates;
  location?: PlaceableLocation;
  traits?: PetTraits;
  walking?: boolean;
  flipped?: boolean;
};

export type PetNFTs = Record<number, PetNFT>;

export type Pets = {
  common?: Partial<Record<PetName, Pet>>;
  nfts?: PetNFTs;
  requestsGeneratedAt?: number;
};

export type PetConfig = {
  fetches: { name: PetResourceName; level: number }[];
};

export const isPet = (name: InventoryItemName): name is PetName =>
  name in PET_TYPES;

export type PetCategory = {
  primary: PetCategoryName;
  secondary?: PetCategoryName;
  tertiary?: PetCategoryName;
};

export const PET_CATEGORIES: Record<PetType, PetCategory> = {
  Dog: {
    primary: "Guardian",
    secondary: "Hunter",
  },
  Cat: {
    primary: "Hunter",
    secondary: "Moonkin",
  },
  Owl: {
    primary: "Moonkin",
    secondary: "Forager",
  },
  Horse: {
    primary: "Voyager",
    secondary: "Beast",
  },
  Bull: {
    primary: "Beast",
    secondary: "Snowkin",
  },
  Hamster: {
    primary: "Forager",
    secondary: "Guardian",
  },
  Penguin: {
    primary: "Snowkin",
    secondary: "Voyager",
  },

  // NFT Pet Types
  Dragon: {
    primary: "Snowkin",
    secondary: "Guardian",
    tertiary: "Voyager",
  },
  Ram: {
    primary: "Hunter",
    secondary: "Voyager",
    tertiary: "Moonkin",
  },
  Phoenix: {
    primary: "Moonkin",
    secondary: "Beast",
    tertiary: "Guardian",
  },
  Griffin: {
    primary: "Voyager",
    secondary: "Forager",
    tertiary: "Beast",
  },
  Warthog: {
    primary: "Beast",
    secondary: "Snowkin",
    tertiary: "Hunter",
  },
  Wolf: {
    primary: "Guardian",
    secondary: "Hunter",
    tertiary: "Forager",
  },
  Bear: {
    primary: "Forager",
    secondary: "Moonkin",
    tertiary: "Snowkin",
  },
};

export const FETCHES_BY_CATEGORY: Record<PetCategoryName, PetResourceName> = {
  Guardian: "Chewed Bone",
  Hunter: "Ribbon",
  Voyager: "Ruffroot",
  Beast: "Wild Grass",
  Moonkin: "Heart leaf",
  Snowkin: "Frost Pebble",
  Forager: "Dewberry",
};

export const PET_FETCHES: Record<PetType, PetConfig> = getObjectEntries(
  PET_CATEGORIES,
).reduce<Record<PetType, PetConfig>>(
  (acc, [petType, petCategory]) => {
    const fetches: PetConfig["fetches"] = [
      { name: "Acorn", level: 1 },
      { name: FETCHES_BY_CATEGORY[petCategory.primary], level: 3 },
      { name: "Fossil Shell", level: 20 },
    ];

    if (petCategory.secondary) {
      fetches.push({
        name: FETCHES_BY_CATEGORY[petCategory.secondary],
        level: 7,
      });
    }

    // Only NFT Pets have tertiary categories
    if (petCategory.tertiary) {
      fetches.push(
        ...([
          { name: "Moonfur", level: 12 },
          {
            name: FETCHES_BY_CATEGORY[petCategory.tertiary],
            level: 25,
          },
        ] as const),
      );
    }

    acc[petType] = { fetches };

    return acc;
  },
  {} as Record<PetType, PetConfig>,
);

export const PET_TYPES: Record<PetName, PetType> = {
  Barkley: "Dog",
  Biscuit: "Dog",
  Cloudy: "Dog",
  Meowchi: "Cat",
  Butters: "Cat",
  Smokey: "Cat",
  Twizzle: "Owl",
  Flicker: "Owl",
  Pippin: "Owl",
  Burro: "Horse",
  Pinto: "Horse",
  Roan: "Horse",
  Stallion: "Horse",
  Mudhorn: "Bull",
  Bison: "Bull",
  Oxen: "Bull",
  Nibbles: "Hamster",
  Peanuts: "Hamster",
  Waddles: "Penguin",
  Pip: "Penguin",
  Skipper: "Penguin",
  Ramsey: "Ram",
};

export function isPetNFT(petData: Pet | PetNFT): petData is PetNFT {
  return "id" in petData;
}

export function getPetType(petData: Pet | PetNFT | undefined) {
  if (!petData) {
    return undefined;
  }

  if (isPetNFT(petData)) {
    return petData.traits?.type;
  }

  return PET_TYPES[petData.name];
}

export function getPetFetches(petData: Pet | PetNFT): PetConfig {
  const petType = getPetType(petData);

  if (!petType) {
    throw new Error("Pet type not found");
  }

  return PET_FETCHES[petType];
}

export function hasHitSocialPetLimit(pet: Pet | PetNFT) {
  const dailySocialXP =
    pet.dailySocialXP?.[new Date().toISOString().slice(0, 10)] ?? 0;
  return dailySocialXP >= SOCIAL_PET_DAILY_XP_LIMIT;
}

export const PET_RESOURCES: Record<PetResourceName, { energy: number }> = {
  Acorn: { energy: 100 },
  Ruffroot: { energy: 200 },
  "Chewed Bone": { energy: 200 },
  "Heart leaf": { energy: 200 },
  "Frost Pebble": { energy: 200 },
  "Wild Grass": { energy: 200 },
  Ribbon: { energy: 200 },
  Dewberry: { energy: 200 },
  "Fossil Shell": { energy: 300 },
  Moonfur: { energy: 1000 },
};

export type PetShrineName =
  | "Fox Shrine" // Crafting
  | "Hound Shrine" // Pets
  | "Boar Shrine" // Cooking
  | "Sparrow Shrine" // Crops
  | "Toucan Shrine" // Fruit
  | "Collie Shrine" // Barn Animals
  | "Badger Shrine" // Trees & Stones
  | "Stag Shrine" // Oil
  | "Mole Shrine" // Crimstone, Gold & Iron
  | "Bear Shrine" // Honey
  | "Tortoise Shrine" // Greenhouse + Crop Machine
  | "Moth Shrine" // Flower
  | "Legendary Shrine" // Bonus yields
  | "Bantam Shrine" // Chickens
  | "Trading Shrine"; // Trading

export type PetShrine = Omit<Decoration, "name"> & {
  name: PetShrineName;
  level?: number;
};

export const PET_SHRINES: Record<PetShrineName, CraftableCollectible> = {
  "Boar Shrine": {
    description: "",
    coins: 0,
    ingredients: { Acorn: new Decimal(15) },
    inventoryLimit: 1,
  },
  "Hound Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(50),
    },
    inventoryLimit: 1,
  },
  "Sparrow Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Wild Grass": new Decimal(10),
      Ruffroot: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Fox Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Chewed Bone": new Decimal(10),
      Ribbon: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Toucan Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Heart leaf": new Decimal(10),
      "Frost Pebble": new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Collie Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Frost Pebble": new Decimal(10),
      "Chewed Bone": new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Moth Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Frost Pebble": new Decimal(10),
      Ribbon: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Badger Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      Dewberry: new Decimal(10),
      "Heart leaf": new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Mole Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      Dewberry: new Decimal(10),
      Ribbon: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Tortoise Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Wild Grass": new Decimal(10),
      "Chewed Bone": new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Stag Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Heart leaf": new Decimal(10),
      "Wild Grass": new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Bear Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      "Chewed Bone": new Decimal(10),
      Ruffroot: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Bantam Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      Ruffroot: new Decimal(10),
      Dewberry: new Decimal(10),
    },
    inventoryLimit: 1,
  },
  "Legendary Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Obsidian: new Decimal(1),
      Moonfur: new Decimal(10),
      Acorn: new Decimal(15),
    },
    inventoryLimit: 1,
  },
  "Trading Shrine": {
    description: "",
    coins: 0,
    ingredients: {
      Acorn: new Decimal(15),
      Moonfur: new Decimal(5),
      Obsidian: new Decimal(3),
    },
    inventoryLimit: 1,
  },
};

export type PetRequestDifficulty = "easy" | "medium" | "hard";

/**
 * The foods pets request, by tier, and the base pet XP each one gives. Feeding
 * a requested food grants this as base XP and as base energy (`getPetRequestXP`).
 *
 * A food's value scales with its bumpkin XP, and each tier averages the old
 * flat value (easy 20, medium 100, hard 300), so pets level at the same speed
 * overall. A lower tier food never pays more than a higher tier one.
 */
export const PET_REQUEST_FOOD_XP = {
  easy: {
    "Mashed Potato": 10,
    "Rhubarb Tart": 10,
    "Pumpkin Soup": 10,
    "Reindeer Carrot": 15,
    "Bumpkin Broth": 20,
    Popcorn: 30,
    "Sunflower Crunch": 15,
    "Roast Veggies": 25,
    "Club Sandwich": 25,
    "Fruit Salad": 30,
    Cheese: 10,
    "Quick Juice": 20,
    "Carrot Juice": 30,
    "Purple Smoothie": 30,
  },
  medium: {
    "Boiled Eggs": 50,
    "Cabbers n Mash": 65,
    "Fried Tofu": 85,
    "Kale Stew": 85,
    "Cauliflower Burger": 65,
    "Bumpkin Salad": 70,
    "Goblin's Treat": 95,
    Pancakes: 135,
    "Bumpkin ganoush": 135,
    "Tofu Scramble": 130,
    "Sunflower Cake": 95,
    Cornbread: 105,
    "Pumpkin Cake": 105,
    "Potato Cake": 105,
    "Apple Pie": 110,
    "Orange Cake": 115,
    "Carrot Cake": 115,
    "Fermented Carrots": 65,
    "Blueberry Jam": 95,
    Sauerkraut: 95,
    "Fancy Fries": 130,
    "Orange Juice": 80,
    "Apple Juice": 95,
    "Power Smoothie": 115,
    "Bumpkin Detox": 130,
    "Sour Shake": 130,
  },
  hard: {
    "Kale Omelette": 175,
    "Rice Bun": 255,
    Antipasto: 275,
    "Pizza Margherita": 515,
    "Bumpkin Roast": 250,
    "Goblin Brunch": 250,
    "Steamed Red Rice": 275,
    "Caprese Salad": 385,
    "Spaghetti al Limone": 515,
    "Cabbage Cake": 150,
    "Wheat Cake": 165,
    "Cauliflower Cake": 170,
    "Radish Cake": 175,
    "Beetroot Cake": 175,
    "Parsnip Cake": 180,
    "Eggplant Cake": 185,
    "Honey Cake": 315,
    "Lemon Cheesecake": 515,
    "Blue Cheese": 385,
    "Honey Cheddar": 515,
    "Banana Blast": 175,
    "Grape Juice": 285,
    "Slow Juice": 430,
    "The Lot": 195,
    "Ember-Roasted Truffle Potatoes": 160,
    "Truffle Cake": 515,
    "Creamy Truffle Risotto": 515,
  },
} satisfies Record<PetRequestDifficulty, Partial<Record<CookableName, number>>>;

export const PET_REQUESTS: Record<PetRequestDifficulty, CookableName[]> = {
  easy: getKeys(PET_REQUEST_FOOD_XP.easy),
  medium: getKeys(PET_REQUEST_FOOD_XP.medium),
  hard: getKeys(PET_REQUEST_FOOD_XP.hard),
};

/**
 * Before PET_FOOD_REBALANCE: the request pool without the Truffle recipes, and
 * a flat XP per tier. Delete with the flag.
 */
const PET_REQUESTS_ADDED_IN_REBALANCE: CookableName[] = [
  "Ember-Roasted Truffle Potatoes",
  "Truffle Cake",
  "Creamy Truffle Risotto",
];
const LEGACY_PET_REQUESTS: Record<PetRequestDifficulty, CookableName[]> = {
  easy: PET_REQUESTS.easy,
  medium: PET_REQUESTS.medium,
  hard: PET_REQUESTS.hard.filter(
    (food) => !PET_REQUESTS_ADDED_IN_REBALANCE.includes(food),
  ),
};
const LEGACY_PET_REQUEST_XP: Record<PetRequestDifficulty, number> = {
  easy: 20,
  medium: 100,
  hard: 300,
};

export function getPetRequests(): CookableName[] {
  const requests: CookableName[] = [];
  const difficulties: PetRequestDifficulty[] = ["easy", "medium", "hard"];

  difficulties.forEach((difficulty) => {
    const randomIndex = Math.floor(
      Math.random() * PET_REQUESTS[difficulty].length,
    );
    requests.push(PET_REQUESTS[difficulty][randomIndex]);
  });

  return requests;
}

const PET_REQUEST_XP_BY_FOOD: Partial<Record<CookableName, number>> = {
  ...PET_REQUEST_FOOD_XP.easy,
  ...PET_REQUEST_FOOD_XP.medium,
  ...PET_REQUEST_FOOD_XP.hard,
};

/**
 * Base pet XP (and base energy) for a requested food; 0 for any other food.
 * Without PET_FOOD_REBALANCE, the flat XP of the food's tier.
 */
export function getPetRequestXP(
  food: CookableName,
  hasPetFoodRebalance: boolean,
) {
  if (hasPetFoodRebalance) return PET_REQUEST_XP_BY_FOOD[food] ?? 0;

  const difficulty = getKeys(LEGACY_PET_REQUESTS).find((difficulty) =>
    LEGACY_PET_REQUESTS[difficulty].includes(food),
  );
  return difficulty ? LEGACY_PET_REQUEST_XP[difficulty] : 0;
}

/**
 * Calculates the pet's current level, progress, and experience required for the next level based on total experience.
 *
 * Uses the formula: XP required to reach level n = 100 * (n-1) * n / 2
 *
 * @param currentTotalExperience - The pet's accumulated experience points.
 * @returns An object with:
 *   - level: Current level (integer, minimum 1)
 *   - currentProgress: XP earned towards the next level
 *   - nextLevelXP: Total XP required to reach the next level
 *   - percentage: Progress towards the next level (0-100)
 *   - experienceBetweenLevels: XP required to go from current to next level
 *
 * Example:
 *   Level 1: 0 XP
 *   Level 2: 100 XP
 *   Level 3: 300 XP
 *   Level 4: 600 XP
 *   Level 5: 1000 XP
 *   Level 6: 1500 XP
 *   Level 7: 2100 XP
 *   Level 8: 2800 XP
 *   Level 9: 3600 XP
 *   Level 10: 4500 XP
 */
export function getPetLevel(currentTotalExperience: number) {
  if (currentTotalExperience < 0)
    return {
      level: 1,
      percentage: 0,
      currentProgress: 0,
      nextLevelXP: 100,
      experienceBetweenLevels: 100,
    };

  // Solve n for: 100 * (n-1) * n / 2 <= currentTotalExperience
  // Quadratic: n^2 - n - (2 * currentTotalExperience) / 100 <= 0
  // n = (1 + sqrt(1 + 8 * currentTotalExperience / 100)) / 2
  const n = (1 + Math.sqrt(1 + 0.08 * currentTotalExperience)) / 2;
  const currentLevel = Math.floor(n);

  const currentLevelXP = 50 * (currentLevel - 1) * currentLevel;
  const nextLevel = currentLevel + 1;
  const nextLevelXP = 50 * (nextLevel - 1) * nextLevel;
  const experienceBetweenLevels = nextLevelXP - currentLevelXP;
  const currentProgress = currentTotalExperience - currentLevelXP;
  const percentage =
    ((currentTotalExperience - currentLevelXP) / experienceBetweenLevels) * 100;

  return {
    level: currentLevel,
    currentProgress,
    nextLevelXP,
    percentage,
    experienceBetweenLevels,
  };
}

export function isPetNeglected(
  pet: Pet | PetNFT | undefined,
  createdAt: number,
) {
  if (!pet) {
    return false;
  }

  if (pet.experience <= 0) {
    return false;
  }

  const PET_NEGLECT_DAYS = isPetNFT(pet) ? 7 : 3;

  const lastFedAt = Math.max(pet.requests.fedAt, pet.cheeredAt ?? 0); // To use cheeredAt or fedAt, whichever is more recent
  const lastFedAtDate = new Date(lastFedAt).toISOString().split("T")[0];
  const todayDate = new Date(createdAt).toISOString().split("T")[0];
  const daysSinceLastFedMs =
    new Date(todayDate).getTime() - new Date(lastFedAtDate).getTime();
  const daysSinceLastFedDays = daysSinceLastFedMs / (1000 * 60 * 60 * 24);
  return daysSinceLastFedDays > PET_NEGLECT_DAYS;
}

const PET_NAP_HOURS = 2;

export function isPetNapping(pet: Pet | PetNFT | undefined, createdAt: number) {
  if (!pet) return false;
  const pettedAt = pet.pettedAt;
  const hoursSincePetted = (createdAt - pettedAt) / (1000 * 60 * 60);
  return hoursSincePetted >= PET_NAP_HOURS;
}

export function isPetOfTypeFed({
  nftPets,
  petType,
  id,
  now,
}: {
  nftPets: PetNFTs;
  petType: PetNFTType;
  id: number; // This is the id of the pet to exclude from the check
  now: number;
}) {
  const petsOfType = Object.values(nftPets).filter(
    (pet) => pet.traits?.type === petType,
  );

  const isPetOfTypeFed = petsOfType.some((pet) => {
    if (pet.id === id) return false;
    if (pet.experience <= 0) return false;
    const lastFedAt = pet.requests.fedAt;
    const todayDate = new Date(now).toISOString().split("T")[0];
    const lastFedAtDate = new Date(lastFedAt).toISOString().split("T")[0];
    return lastFedAtDate === todayDate;
  });

  return isPetOfTypeFed;
}

export function isPetNFTRevealed(petId: number, createdAt: number) {
  return getPetNFTRevealConfig().some(
    (config) =>
      petId >= config.startId &&
      petId <= config.endId &&
      createdAt >= config.revealAt.getTime(),
  );
}

export function getPetNFTReleaseDate(petId: number, createdAt: number) {
  const revealAt = getPetNFTRevealConfig().find(
    (config) => petId >= config.startId && petId <= config.endId,
  )?.revealAt;

  if (!revealAt || revealAt.getTime() < createdAt) {
    return undefined;
  }

  return revealAt;
}

// Breeds (types) of common pets currently placed in the pet house
// excludeId: when moving an already-placed pet, exclude it from the list
export const getPlacedCommonPetTypesInPetHouse = (
  petHouse: GameState["petHouse"],
  excludeId?: string,
): PetType[] => {
  const pets = petHouse?.pets ?? {};
  const types = new Set<PetType>();
  for (const [petName, items] of Object.entries(pets)) {
    const hasPlaced = items.some(
      (item) =>
        item.coordinates && (excludeId == null || item.id !== excludeId),
    );
    if (hasPlaced) {
      const petType = PET_TYPES[petName as PetName];
      if (petType) types.add(petType);
    }
  }
  return [...types];
};

// Count common pets with coordinates in petHouse.pets
// excludeId: when moving an already-placed pet, exclude it from the count
export const getPlacedCommonPetsCount = (
  petHouse: GameState["petHouse"],
  excludeId?: string,
): number => {
  const pets = petHouse?.pets ?? {};
  return Object.values(pets)
    .flat()
    .filter(
      (pet) => pet.coordinates && (excludeId == null || pet.id !== excludeId),
    ).length;
};

// Count NFT pets with coordinates and location === "petHouse"
// excludeNftId: when moving an already-placed NFT pet, exclude it from the count
export const getPlacedNFTPetsCount = (
  pets: GameState["pets"],
  excludeNftId?: number,
): number => {
  const nfts = pets?.nfts ?? {};
  return Object.values(nfts).filter(
    (nft) =>
      nft.coordinates &&
      nft.location === "petHouse" &&
      (excludeNftId == null || nft.id !== excludeNftId),
  ).length;
};

// Types of NFT pets currently placed in the pet house (for one-per-type rule)
// excludeNftId: when moving an already-placed NFT pet, exclude its type from the list
export const getPlacedNFTPetTypesInPetHouse = (
  pets: GameState["pets"],
  excludeNftId?: number,
): PetType[] => {
  const nfts = pets?.nfts ?? {};
  return Object.values(nfts)
    .filter(
      (nft) =>
        nft.coordinates &&
        nft.location === "petHouse" &&
        (excludeNftId == null || nft.id !== excludeNftId),
    )
    .map((nft) => getPetType(nft))
    .filter((type): type is PetType => type != null);
};
