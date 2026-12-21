/**
 * Wearables the Archive brings back as replicas: they can be worn and look the
 * same, but have no boost, can't be traded, and fill the original's Codex
 * entry. Every wearable with a Codex entry belongs here, untradable ones too.
 *
 * To add one, add the original's name. Its slot, art and metadata all follow
 * from the original.
 */
export const REPLICATED_WEARABLES = [
  // Pharaoh's Treasure
  "Crab Trap",
  "Amber Amulet",
  "Explorer Shirt",
  "Explorer Hat",
  "Explorer Shorts",
  "Rock Hammer",
  "Desert Camel Background",
  "Water Gourd",
  "Ankh Shirt",
  "Ancient Shovel",
  "Desert Background",
  "Fossil Head",
  "Lemon Shield",
  "Dev Wrench",
  "Oil Overalls",
  "Infernal Drill",
  "Pharaoh Headdress",
  "Camel Onesie",
  "Grape Pants",
  "Scarab Wings",
  // Bull Run
  "Cowboy Hat",
  "Cowgirl Skirt",
  "Cowboy Shirt",
  "Dream Scarf",
  "Cowboy Trouser",
  "Milk Apron",
  "Shepherd Staff",
  "Infernal Bullwhip",
  "Black Sheep Onesie",
  "Chicken Suit",
  "Merino Jumper",
  "Cowbell Necklace",
  "White Sheep Onesie",
  // Winds of Change
  "Acorn Hat",
  "Ladybug Suit",
  "Crab Hat",
  "Sickle",
  "Sol & Luna",
  "Solflare Aegis",
  "Blossom Ward",
  "Autumn's Embrace",
  "Frozen Heart",
  "Locust King Onesie",
  "Glacial Plume",
  "Locust Onesie",
  // Great Bloom
  "Amberfall Suit",
  "Embersteel Suit",
  "Flower Mask",
  "Glacierguard Suit",
  "Bloomwarden Suit",
  "Love Charm Shirt",
  "Frost Sword",
  "Oracle Syringe",
  "Broccoli Hat",
  "Sky Island Background",
  "Medic Apron",
  "Obsidian Necklace",
  "Red Pepper Onesie",
  // Better Together
  "Garbage Bin Hat",
  "Architect Ruler",
  "Raccoon Onesie",
  "Recycle Shirt",
  "Pickaxe Shark",
  "Oil Gallon",
  "Lava Swimwear",
  "Turd Topper",
  // Paw Prints
  "Pet Specialist Hat",
  "Pet Specialist Pants",
  "Saw Fish",
  "Pet Specialist Shirt",
  "Luna's Crescent",
  "Master Chef's Cleaver",
  "Training Whistle",
  "Squirrel Onesie",
  // Crabs and Traps
  "Fish Hook Waders",
  "Fish Hook Vest",
  "Corn Silk Hair",
  "Fish Hook Hat",
  "Walrus Onesie",
  "Crimstone Spikes Hair",
  "Paw Aura",
  "Victoria's Apron",
  "Beast Shoes",
  // Salt Awakening
  "Spa Hat",
  "Spa Robe",
  "Spa Slippers",
  "Bubble Aura",
  "Deep Sea Salt Cave Background",
  "Clam Shell Hat",
  "Shrimp Onesie",
  "Pistol Shrimp",
  // Ascension Age
  "Swamp Lily Hat",
  "Swamp Armor",
  "Swamp Pants",
  "Moon Hair",
  "Salt Bottle Onesie",
  "Blue Rose Dress",
  "Fairy Sandals",
  "Surfer Hair",
  "Rice Shirt",
  "Alchemist Apron",
  // Cave Dwellers
  "Duende Shoes",
  "Duende Pants",
  "Duende Shirt",
  "Duende Hat",
  "Pig Onesie",
  "Traveling Merchant Suit",
  "Beetle Goggles",
  "Traveling Merchant Bag",
  "Ascension Staff",
  "Hercules Beetle Hat",
  "Firefly Aura",
  "Antique Dress",
  "Harpoon",
  "Fish Trap",
  // Halloween 2026
  "Butcher Knife",
  "Vampire Footwear",
  "Hook and Chain",
  "Skeleton Mask",
  "Vampire Headwear",
  "Vampire Breeches",
  "Vampire Garments",
  "Skeleton Costume",
  "Sky Tearer Wings",
  "Bat Aura",
  "Scary Nights Background",
  // Colors 2026
  "Green Slime Hair",
  "Blue Slime Shirt",
  "Slime Splattered Shirt",
  "Sad Slime Pants",
  "Red Jelly Pants",
  "Yellow Slime Puppet",
  "Blue Jelly Shoes",
  "Sad Slime Slippers",
  "Sad Slime Hat",
  "Slime Wall Background",
  "Rainbow Wings",
  "Butterfly Aura",
  // April Fools 2026
  "Neon Noiz Jacket",
  "404 Chic Top",
  "Neon Noiz Pants",
  "404 Chic Skirt",
  "Admin Fools Tools",
  "Neon Noiz Shoes",
  "404 Chic Boots",
  "Aether Specs",
  "Faulty Barrier Background",
  "Cardboard Wings",
  "Glitch Aura",
  // Holiday 2025
  "Diamond Snow Aura",
  "Comfy Xmas Sweater",
  "Comfy Xmas Pants",
  "Candy Halbred",
  "Xmas Top Hat",
  "Reindeer Mask",
  "Snowman Mask",
  "Cool Glasses",
  "Cookie Shield",
  "Holiday Feast Background",
  "Cozy Reindeer Onesie",
  // Halloween 2025
  "Moonseeker Potion",
  "Frizzy Bob Cut",
  "Two-toned Layered",
  "Halloween Deathscythe",
  "Moonseeker Hand Puppet",
  "Sweet Devil Horns",
  "Trick and Treat",
  "Jack O'Sweets",
  "Frank Onesie",
  "Research Uniform",
  "Sweet Devil Dress",
  "Underworld Stimpack",
  "Sweet Devil Wings",
  "Wisp Aura",
  // Festival of Colors 2025
  "Slime Hat",
  "Slime Wings",
  "Slime Aura",
  "Paint Splattered Hair",
  "Paint Splattered Shirt",
  "Paint Splattered Overalls",
  "Paint Spray Can",
  // Easter 2025
  "Bunny Pants",
  "Handheld Bunny",
  "Carrot Pitchfork",
  "Bunny Mask",
  "Easter Apron",
] as const;

export type ReplicatedWearable = (typeof REPLICATED_WEARABLES)[number];
export type WearableReplicaName = `${ReplicatedWearable} Replica`;

/** Adds the replicas of a slot's items to that slot. */
export type WithReplicas<Item extends string> =
  | Item
  | `${Extract<Item, ReplicatedWearable>} Replica`;

/** Builds a value for every wearable replica from its original. */
export const mapWearableReplicas = <T>(
  create: (original: ReplicatedWearable) => T,
) =>
  Object.fromEntries(
    REPLICATED_WEARABLES.map((original) => [
      `${original} Replica`,
      create(original),
    ]),
  ) as Record<WearableReplicaName, T>;

/** Each replica fills the Codex entry of its original. */
export const WEARABLE_REPLICAS = mapWearableReplicas((original) => original);

export const isWearableReplica = (name: string): name is WearableReplicaName =>
  name in WEARABLE_REPLICAS;

/** The originals of the replicas in an outfit. */
export const getWornReplicas = (
  outfit: Partial<Record<string, string>>,
): ReplicatedWearable[] =>
  Object.values(outfit).flatMap((name) =>
    name && isWearableReplica(name) ? [WEARABLE_REPLICAS[name]] : [],
  );

/** PLACEHOLDER ids: a replica's id is this plus its original's. */
export const WEARABLE_REPLICA_ID_OFFSET = 9000;

/**
 * The id whose art a wearable is drawn with: a replica borrows its original's.
 * Use it for images and Bumpkin looks, never to identify the item.
 */
export const getWearableArtId = (id: number) =>
  id > WEARABLE_REPLICA_ID_OFFSET ? id - WEARABLE_REPLICA_ID_OFFSET : id;
