import {
  WEARABLE_REPLICA_ID_OFFSET,
  mapWearableReplicas,
  type WearableReplicaName,
  type WithReplicas,
} from "./wearableReplicas";

export type BumpkinBackground = WithReplicas<
  | "Farm Background"
  | "Seashore Background"
  | "Forest Background"
  | "Cemetery Background"
  | "Space Background"
  | "Jail Background"
  | "Christmas Background"
  | "Mountain View Background"
  | "China Town Background"
  | "SFL Office Background"
  | "Dawn Breaker Background"
  | "Mushroom Lights Background"
  | "Northern Lights Background"
  | "Valentine's Field Background"
  | "Festival of Colors Background"
  | "Desert Background"
  | "Desert Camel Background"
  | "Pumpkin Plaza Background"
  | "Goblin Retreat Background"
  | "Kingdom Background"
  | "Sky Island Background"
  | "Holiday Feast Background"
  | "Faulty Barrier Background"
  | "Deep Sea Salt Cave Background"
  | "Slime Wall Background"
  | "Scary Nights Background"
  | "Silent Night Background"
>;

export type BumpkinBody = WithReplicas<
  | "Beige Farmer Potion"
  | "Light Brown Farmer Potion"
  | "Dark Brown Farmer Potion"
  | "Goblin Potion"
  | "Pirate Potion"
  | "Light Brown Worried Farmer Potion"
  | "Sunburst Potion"
  | "Infected Potion"
  | "Infernal Bumpkin Potion"
  | "Infernal Goblin Potion"
  | "Pale Potion"
  | "Squirrel Monkey Potion"
  | "Mermaid Potion"
  | "Elf Potion"
  | "Moonseeker Potion"
>;

export type BumpkinHair = WithReplicas<
  | "Royal Braids"
  | "Basic Hair"
  | "Rancher Hair"
  | "Explorer Hair"
  | "Buzz Cut"
  | "Parlour Hair"
  | "Blondie"
  | "Sun Spots"
  | "Brown Long Hair"
  | "White Long Hair"
  | "Teal Mohawk"
  | "Red Long Hair"
  | "Blacksmith Hair"
  | "Fire Hair"
  | "Luscious Hair"
  | "Cupid Hair"
  | "Tangerine Hair"
  | "Wise Hair"
  | "Greyed Glory"
  | "Goth Hair"
  | "Ash Ponytail"
  | "Pink Ponytail"
  | "Silver Streaks"
  | "Brown Rancher Hair"
  | "Paint Splattered Hair"
  | "Brush Back Hair"
  | "Frizzy Bob Cut"
  | "Two-toned Layered"
  | "Crimstone Spikes Hair"
  | "Corn Silk Hair"
  | "Green Slime Hair"
  | "Moon Hair"
  | "Surfer Hair"
>;

export type BumpkinShirt = WithReplicas<
  | "Pixel Perfect Hoodie"
  | "Red Farmer Shirt"
  | "Yellow Farmer Shirt"
  | "Blue Farmer Shirt"
  | "Warrior Shirt"
  | "Fancy Top"
  | "Maiden Top"
  | "SFL T-Shirt"
  | "Project Dignity Hoodie"
  | "Developer Hoodie"
  | "Bumpkin Art Competition Merch"
  | "Fire Shirt"
  | "Pineapple Shirt"
  | "Fruit Picker Shirt"
  | "Striped Blue Shirt"
  | "Pirate Leather Polo"
  | "Hawaiian Shirt"
  | "Lifeguard Shirt"
  | "Sequence Shirt"
  | "Polkastarter Shirt"
  | "Mushroom Sweater"
  | "Rash Vest"
  | "Club Polo"
  | "White Turtle Neck"
  | "Summer Top"
  | "Striped Red Shirt"
  | "Striped Yellow Shirt"
  | "Trial Tee"
  | "Bidder's Brocade"
  | "Traveller's Shirt"
  | "Dawn Breaker Tee"
  | "Merch Tee"
  | "Merch Hoodie"
  | "Witches' Eve Tee"
  | "Wise Robes"
  | "Tattered Jacket"
  | "Skull Shirt"
  | "Chic Gala Blouse"
  | "Pumpkin Shirt"
  | "Grey Merch Hoodie"
  | "Fresh Catch Vest"
  | "Fish Pro Vest"
  | "Reel Fishing Vest"
  | "Clown Shirt"
  | "Seaside Tank Top"
  | "Tiki Armor"
  | "Ugly Christmas Sweater"
  | "Cozy Hoodie"
  | "Winter Jacket"
  | "Crimstone Armor"
  | "Full Bloom Shirt"
  | "Blue Blossom Shirt"
  | "Daisy Tee"
  | "Blue Monarch Shirt"
  | "Green Monarch Shirt"
  | "Orange Monarch Shirt"
  | "Gift Giver"
  | "Olive Royalty Shirt"
  | "Goblin Armor"
  | "Nightshade Armor"
  | "Bumpkin Armor"
  | "Sunflorian Armor"
  | "Explorer Shirt"
  | "Ankh Shirt"
  | "Cowboy Shirt"
  | "Merino Jumper"
  | "Fossil Armor"
  | "Rice Shirt"
  | "Sakura Shirt"
  | "Love Charm Shirt"
  | "Paint Splattered Shirt"
  | "Diamond Patterned Vest"
  | "Recycle Shirt"
  | "Chef Shirt"
  | "Pet Specialist Shirt"
  | "Comfy Xmas Sweater"
  | "Fish Hook Vest"
  | "Neon Noiz Jacket"
  | "404 Chic Top"
  | "Brasil Jersey"
  | "Blue Slime Shirt"
  | "Slime Splattered Shirt"
  | "Swamp Armor"
  | "Vampire Garments"
  | "Duende Shirt"
  | "Frosty Jacket"
  | "Nutcracker Jacket"
>;

export type BumpkinCoat = WithReplicas<
  | "Chef Apron"
  | "Fruit Picker Apron"
  | "Pirate General Coat"
  | "Royal Robe"
  | "Milk Apron"
  | "Tomato Apron"
  | "Easter Apron"
  | "Medic Apron"
  | "Alchemist Apron"
  | "Victoria's Apron"
  | "Spooky Coat"
>;

export type BumpkinTool = WithReplicas<
  | "Farmer Pitchfork"
  | "Sword"
  | "Axe"
  | "Parsnip"
  | "Golden Spatula"
  | "Hammer"
  | "Ancient War Hammer"
  | "Ancient Goblin Sword"
  | "Pirate Scimitar"
  | "Bumpkin Puppet"
  | "Goblin Puppet"
  | "Mushroom Lamp"
  | "Dawn Lamp"
  | "Water Gun"
  | "Grave Diggers Shovel"
  | "Auction Megaphone"
  | "Witch's Broom"
  | "Infernal Pitchfork"
  | "Merch Coffee Mug"
  | "Wise Staff"
  | "Kama"
  | "Harpoon"
  | "Ancient Rod"
  | "Trident"
  | "Fishing Spear"
  | "Skinning Knife"
  | "Sunflower Rod"
  | "Infernal Rod"
  | "Pickaxe Shark"
  | "Candy Cane"
  | "Beehive Staff"
  | "Bee Smoker"
  | "Crimstone Hammer"
  | "Oil Can"
  | "Pan"
  | "Royal Scepter"
  | "Goblin Axe"
  | "Nightshade Sword"
  | "Bumpkin Sword"
  | "Sunflorian Sword"
  | "Dev Wrench"
  | "Rock Hammer"
  | "Water Gourd"
  | "Ancient Shovel"
  | "Infernal Bullwhip"
  | "Shepherd Staff"
  | "Sickle"
  | "Adventurer's Torch"
  | "Flower Bouquet"
  | "Carrot Pitchfork"
  | "Handheld Bunny"
  | "Frost Sword"
  | "Paint Spray Can"
  | "Chemist Potion"
  | "Architect Ruler"
  | "Onion Leek"
  | "Halloween Deathscythe"
  | "Moonseeker Hand Puppet"
  | "Master Chef's Cleaver"
  | "Luna's Crescent"
  | "Candy Halbred"
  | "Admin Fools Tools"
  | "Pistol Shrimp"
  | "Yellow Slime Puppet"
  | "Ascension Staff"
  | "Hook and Chain"
>;

export type BumpkinShoe = WithReplicas<
  | "Black Farmer Boots"
  | "Brown Boots"
  | "Yellow Boots"
  | "Bumpkin Boots"
  | "Peg Leg"
  | "Cupid Sandals"
  | "Mushroom Shoes"
  | "Leather Shoes"
  | "Old Shoes"
  | "Flip Flops"
  | "Wellies"
  | "Elf Shoes"
  | "Crimstone Boots"
  | "Fairy Sandals"
  | "Goblin Sabatons"
  | "Nightshade Sabatons"
  | "Sunflorian Sabatons"
  | "Bumpkin Sabatons"
  | "Desert Merchant Shoes"
  | "Cowboy Boots"
  | "Speed Boots"
  | "Beast Shoes"
  | "Neon Noiz Shoes"
  | "404 Chic Boots"
  | "Spa Slippers"
  | "Blue Jelly Shoes"
  | "Sad Slime Slippers"
  | "Crystal Shoes"
  | "Vampire Footwear"
  | "Duende Shoes"
  | "Frosty Boots"
  | "Nutcracker Boots"
>;

export type BumpkinNecklace = WithReplicas<
  | "Sunflower Amulet"
  | "Carrot Amulet"
  | "Beetroot Amulet"
  | "Green Amulet"
  | "Artist Scarf"
  | "Banana Amulet"
  | "Crimstone Amulet"
  | "Amber Amulet"
  | "Sun Scarab Amulet"
  | "Bumpkin Medallion"
  | "Goblin Medallion"
  | "Nightshade Medallion"
  | "Sunflorian Medallion"
  | "Dream Scarf"
  | "Cowbell Necklace"
  | "Obsidian Necklace"
  | "Trick and Treat"
  | "Training Whistle"
  | "Cookie Man Necklace"
>;

export type BumpkinHat = WithReplicas<
  | "Painter's Cap"
  | "Queen's Crown"
  | "Knight Gambit"
  | "Cap n Bells"
  | "Farmer Hat"
  | "Chef Hat"
  | "Warrior Helmet"
  | "Skull Hat"
  | "Reindeer Antlers"
  | "Santa Hat"
  | "Elf Hat"
  | "Lion Dance Mask"
  | "Fruit Bowl"
  | "Pirate Hat"
  | "Lifeguard Hat"
  | "Sleeping Otter"
  | "Sequence Hat"
  | "St Patricks Hat"
  | "Squid Hat"
  | "Fox Hat"
  | "Mushroom Hat"
  | "Harry's Hat"
  | "Straw Hat"
  | "Luna's Hat"
  | "Infernal Horns"
  | "Cattlegrim"
  | "Merch Bucket Hat"
  | "Birthday Hat"
  | "Double Harvest Cap"
  | "Streamer Helmet"
  | "Streamer Hat"
  | "Pumpkin Hat"
  | "Victorian Hat"
  | "Boater Hat"
  | "Crumple Crown"
  | "Whale Hat"
  | "Parsnip Horns"
  | "Halo"
  | "Unicorn Horn"
  | "Unicorn Hat"
  | "Feather Hat"
  | "Valoria Wreath"
  | "Earn Alliance Sombrero"
  | "Luminous Anglerfish Topper"
  | "Abyssal Angler Hat"
  | "Fishing Hat"
  | "Coconut Mask"
  | "Koi Fish Hat"
  | "Normal Fish Hat"
  | "Tiki Mask"
  | "Seedling Hat"
  | "Golden Seedling"
  | "Deep Sea Helm"
  | "Companion Cap"
  | "Blossom Dumbo"
  | "Radiant Dumbo"
  | "Maple Dumbo"
  | "Gloomy Dumbo"
  | "2026 Tiara"
  | "New Years Tiara"
  | "New Years Crown"
  | "Beekeeper Hat"
  | "Propeller Hat"
  | "Hornet Mask"
  | "Flower Crown"
  | "Queen Bee Crown"
  | "Lucky Red Hat"
  | "Chicken Hat"
  | "Love's Topper"
  | "Non La Hat"
  | "Crown"
  | "Tofu Mask"
  | "Goblin Helmet"
  | "Nightshade Helmet"
  | "Bumpkin Helmet"
  | "Sunflorian Helmet"
  | "Pharaoh Headdress"
  | "Explorer Hat"
  | "Oil Protection Hat"
  | "Desert Merchant Turban"
  | "Fossil Head"
  | "Bumpkin Crown"
  | "Goblin Crown"
  | "Nightshade Crown"
  | "Sunflorian Crown"
  | "Gam3s Cap"
  | "Cowboy Hat"
  | "Pumpkin Head"
  | "Acorn Hat"
  | "Crab Hat"
  | "Weather Hat"
  | "Flower Mask"
  | "Luvvy Head"
  | "Grumpy Cat"
  | "Bunny Mask"
  | "Broccoli Hat"
  | "Coin Head"
  | "Slime Hat"
  | "Garbage Bin Hat"
  | "Turd Topper"
  | "Sweet Devil Horns"
  | "Pet Specialist Hat"
  | "Xmas Top Hat"
  | "Reindeer Mask"
  | "Snowman Mask"
  | "Cool Glasses"
  | "Fish Hook Hat"
  | "Aether Specs"
  | "Spa Hat"
  | "Clam Shell Hat"
  | "Sad Slime Hat"
  | "Swamp Lily Hat"
  | "Vampire Headwear"
  | "Butcher Knife"
  | "Skeleton Mask"
  | "Beetle Goggles"
  | "Duende Hat"
  | "Hercules Beetle Hat"
  | "Frosty Earmuffs"
  | "Nutcracker Hat"
>;

export type BumpkinPant = WithReplicas<
  | "Farmer Overalls"
  | "Lumberjack Overalls"
  | "Farmer Pants"
  | "Warrior Pants"
  | "Brown Suspenders"
  | "Blue Suspenders"
  | "Fancy Pants"
  | "Maiden Skirt"
  | "Peasant Skirt"
  | "Pirate Pants"
  | "Lifeguard Pants"
  | "Beach Trunks"
  | "Wavy Pants"
  | "Mushroom Pants"
  | "Auctioneer Slacks"
  | "Traveller's Pants"
  | "Wise Slacks"
  | "Stretched Jeans"
  | "Crimson Skirt"
  | "Tattered Slacks"
  | "Fishing Pants"
  | "Angler Waders"
  | "Tiki Pants"
  | "Short Shorts"
  | "Gardening Overalls"
  | "Crimstone Pants"
  | "Goblin Pants"
  | "Nightshade Pants"
  | "Bumpkin Pants"
  | "Sunflorian Pants"
  | "Explorer Shorts"
  | "Oil Overalls"
  | "Grape Pants"
  | "Cowboy Trouser"
  | "Cowgirl Skirt"
  | "Fossil Pants"
  | "Bunny Pants"
  | "Paint Splattered Overalls"
  | "Pet Specialist Pants"
  | "Comfy Xmas Pants"
  | "Fish Hook Waders"
  | "Neon Noiz Pants"
  | "404 Chic Skirt"
  | "Sad Slime Pants"
  | "Red Jelly Pants"
  | "Swamp Pants"
  | "Marble Pants"
  | "Vampire Breeches"
  | "Duende Pants"
  | "Frosty Shorts"
  | "Nutcracker Pants"
>;

export type BumpkinDress = WithReplicas<
  | "Royal Dress"
  | "Cupid Dress"
  | "Beach Sarong"
  | "Tropical Sarong"
  | "Witching Wardrobe"
  | "Gothic Twilight"
  | "Dark Enchantment Gown"
  | "Antique Dress"
  | "Rose Dress"
  | "Blue Rose Dress"
  | "Blue Monarch Dress"
  | "Green Monarch Dress"
  | "Orange Monarch Dress"
  | "Desert Merchant Suit"
  | "Adventurer's Suit"
  | "Lava Swimwear"
  | "Wooly Dress"
>;

export type BumpkinSecondaryTool = WithReplicas<
  | "Sunflower Shield"
  | "Crab Claw"
  | "Mushroom Shield"
  | "Wise Book"
  | "Bucket O' Worms"
  | "Crab Trap"
  | "Fish Trap"
  | "Saw Fish"
  | "Tackle Box"
  | "Honeycomb Shield"
  | "Olive Shield"
  | "Paw Shield"
  | "Infernal Drill"
  | "Lemon Shield"
  | "Bumpkin Shield"
  | "Goblin Shield"
  | "Nightshade Shield"
  | "Sunflorian Shield"
  | "Solflare Aegis"
  | "Blossom Ward"
  | "Autumn's Embrace"
  | "Frozen Heart"
  | "Oil Gallon"
  | "Jack O'Sweets"
  | "Cookie Shield"
>;

// Goes over clothes + head
export type BumpkinOnesie = WithReplicas<
  | "Walrus Onesie"
  | "Snowman Onesie"
  | "Shark Onesie"
  | "Bear Onesie"
  | "Tiger Onesie"
  | "Frog Onesie"
  | "Bunny Onesie"
  | "Eggplant Onesie"
  | "Corn Onesie"
  | "Stockeye Salmon Onesie"
  | "Banana Onesie"
  | "Soybean Onesie"
  | "Camel Onesie"
  | "Rocket Onesie"
  | "White Sheep Onesie"
  | "Black Sheep Onesie"
  | "Gingerbread Onesie"
  | "Squirrel Onesie"
  | "Locust Onesie"
  | "Locust King Onesie"
  | "Love Heart Onesie"
  | "Love Bear Onesie"
  | "Dino Onesie"
  | "Red Pepper Onesie"
  | "Raccoon Onesie"
  | "Frank Onesie"
  | "Cozy Reindeer Onesie"
  | "Shrimp Onesie"
  | "Salt Bottle Onesie"
  | "Pig Onesie"
>;

// Goes over clothes
export type BumpkinSuit = WithReplicas<
  | "Motley"
  | "Reindeer Suit"
  | "Imp Costume"
  | "Ox Costume"
  | "Potato Suit"
  | "Santa Suit"
  | "Elf Suit"
  | "Bee Suit"
  | "Beekeeper Suit"
  | "Lucky Red Suit"
  | "Chicken Suit"
  | "Ladybug Suit"
  | "Bloomwarden Suit"
  | "Embersteel Suit"
  | "Amberfall Suit"
  | "Glacierguard Suit"
  | "Research Uniform"
  | "Sweet Devil Dress"
  | "Spa Robe"
  | "Skeleton Costume"
  | "Traveling Merchant Suit"
>;

export type BumpkinWings = WithReplicas<
  | "Angel Wings"
  | "Devil Wings"
  | "Love Quiver"
  | "Traveller's Backpack"
  | "Crow Wings"
  | "Bat Wings"
  | "Butterfly Wings"
  | "Bee Wings"
  | "Scarab Wings"
  | "Bionic Drill"
  | "Bumpkin Quiver"
  | "Goblin Quiver"
  | "Nightshade Quiver"
  | "Sunflorian Quiver"
  | "Sol & Luna"
  | "Glacial Plume"
  | "Golden Wings"
  | "Oracle Syringe"
  | "Slime Wings"
  | "Underworld Stimpack"
  | "Sweet Devil Wings"
  | "Cardboard Wings"
  | "Rainbow Wings"
  | "Ascension Wings"
  | "Sky Tearer Wings"
  | "Traveling Merchant Bag"
  | "Evergreen Cape"
>;

export type BumpkinBeard = WithReplicas<
  "Wise Beard" | "Hoary Chin" | "Santa Beard" | "Moustache"
>;

export type BumpkinAura = WithReplicas<
  | "Coin Aura"
  | "Love Puff Aura"
  | "Slime Aura"
  | "Wisp Aura"
  | "Diamond Snow Aura"
  | "Paw Aura"
  | "Glitch Aura"
  | "Bubble Aura"
  | "Butterfly Aura"
  | "Bat Aura"
  | "Firefly Aura"
  | "Festive Lights Aura"
>;

export type BumpkinEyes = WithReplicas<
  | "Bumpkin Eyes"
  | "Big Wink Eyes"
  | "Fun Eyes"
  | "Giggle Eyes"
  | "Grumpy Eyes"
  | "Relaxed Eyes"
  | "Scared Eyes"
  | "Surprised Eyes"
  | "Wink Eyes"
>;

export type BumpkinMouth = WithReplicas<
  | "Bumpkin Smile"
  | "Angry Mouth"
  | "Baby Teeth"
  | "Big Smile"
  | "Fanged Smile"
  | "Gold Teeth"
  | "Infernal Smile"
  | "Neutral Mouth"
>;

export type BumpkinItem =
  | BumpkinBody
  | BumpkinHair
  | BumpkinShirt
  | BumpkinPant
  | BumpkinDress
  | BumpkinTool
  | BumpkinShoe
  | BumpkinHat
  | BumpkinNecklace
  | BumpkinSecondaryTool
  | BumpkinBackground
  | BumpkinCoat
  | BumpkinOnesie
  | BumpkinSuit
  | BumpkinWings
  | BumpkinBeard
  | BumpkinAura
  | BumpkinEyes
  | BumpkinMouth;

/** Default face when not equipped (matches API bumpkin image pipeline). */
export const DEFAULT_BUMPKIN_EYES: BumpkinEyes = "Bumpkin Eyes";
export const DEFAULT_BUMPKIN_MOUTH: BumpkinMouth = "Bumpkin Smile";

export type OriginalWearable = Exclude<BumpkinItem, WearableReplicaName>;

const ORIGINAL_IDS: Record<OriginalWearable, number> = {
  "Beige Farmer Potion": 1,
  "Dark Brown Farmer Potion": 2,
  "Light Brown Farmer Potion": 3,
  "Goblin Potion": 4,
  "Basic Hair": 5,
  "Rancher Hair": 6,
  "Explorer Hair": 7,
  "Red Farmer Shirt": 13,
  "Yellow Farmer Shirt": 14,
  "Blue Farmer Shirt": 15,
  "Chef Apron": 16,
  "Warrior Shirt": 17,
  "Farmer Overalls": 18,
  "Lumberjack Overalls": 19,
  "Farmer Pants": 20,
  "Warrior Pants": 21,
  "Black Farmer Boots": 22,
  "Farmer Pitchfork": 23,
  "Farmer Hat": 24,
  "Chef Hat": 25,
  "Warrior Helmet": 26,
  "Sunflower Amulet": 27,
  "Carrot Amulet": 28,
  "Beetroot Amulet": 29,
  "Green Amulet": 30,
  "Sunflower Shield": 31,
  "Farm Background": 32,
  "Fancy Top": 33,
  "Brown Boots": 34,
  "Brown Suspenders": 35,
  "Fancy Pants": 36,
  "Maiden Skirt": 37,
  "Maiden Top": 38,
  "Peasant Skirt": 39,
  "SFL T-Shirt": 40,
  "Yellow Boots": 41,
  "Buzz Cut": 42,
  "Parlour Hair": 43,
  Axe: 44,
  Sword: 45,
  "Blue Suspenders": 46,
  "Forest Background": 47,
  "Seashore Background": 48,
  Blondie: 49,
  "Brown Long Hair": 50,
  "Sun Spots": 51,
  "White Long Hair": 52,
  "Cemetery Background": 53,
  "Teal Mohawk": 54,
  "Space Background": 55,
  Parsnip: 56,
  "Jail Background": 57,
  "Golden Spatula": 58,
  "Artist Scarf": 59,
  "Bumpkin Art Competition Merch": 60,
  "Project Dignity Hoodie": 61,
  "Developer Hoodie": 62,
  "Blacksmith Hair": 63,
  Hammer: 64,
  "Bumpkin Boots": 65,
  "Fire Shirt": 66,
  "Red Long Hair": 67,
  "Snowman Onesie": 68,
  "Reindeer Suit": 69,
  "Shark Onesie": 70,
  "Christmas Background": 71,
  "Devil Wings": 72,
  "Angel Wings": 73,
  "Fire Hair": 74,
  "Luscious Hair": 75,
  "Ancient War Hammer": 76,
  "Ancient Goblin Sword": 77,
  "Mountain View Background": 78,
  "Skull Hat": 79,
  "Reindeer Antlers": 80,
  "Santa Hat": 81,
  "Pineapple Shirt": 82,
  "China Town Background": 83,
  "Lion Dance Mask": 84,
  "Fruit Picker Shirt": 85,
  "Fruit Picker Apron": 86,
  "Fruit Bowl": 87,
  "Striped Blue Shirt": 88,
  "Peg Leg": 89,
  "Pirate Potion": 90,
  "Pirate Hat": 91,
  "Pirate General Coat": 92,
  "Pirate Pants": 93,
  "Pirate Leather Polo": 94,
  "Crab Claw": 95,
  "Pirate Scimitar": 96,
  "Cupid Hair": 97,
  "Cupid Dress": 98,
  "Cupid Sandals": 99,
  "Love Quiver": 100,
  "SFL Office Background": 101,
  "Bumpkin Puppet": 102,
  "Goblin Puppet": 103,
  "Hawaiian Shirt": 104,
  "Bear Onesie": 105,
  "Frog Onesie": 106,
  "Tiger Onesie": 107,
  "Beach Sarong": 108,
  "Lifeguard Hat": 109,
  "Lifeguard Pants": 110,
  "Lifeguard Shirt": 111,
  "Sleeping Otter": 112,
  "Tropical Sarong": 113,
  "Sequence Hat": 114,
  "Sequence Shirt": 115,
  "St Patricks Hat": 116,
  "Bunny Onesie": 117,
  "Light Brown Worried Farmer Potion": 118,
  "Polkastarter Shirt": 119,
  "Beach Trunks": 120,
  "Club Polo": 121,
  "Dawn Breaker Background": 122,
  "Dawn Lamp": 123,
  "Eggplant Onesie": 124,
  "Fox Hat": 125,
  "Grave Diggers Shovel": 126,
  "Infected Potion": 127,
  "Mushroom Hat": 128,
  "Mushroom Lamp": 129,
  "Mushroom Lights Background": 130,
  "Mushroom Pants": 131,
  "Mushroom Shield": 132,
  "Mushroom Shoes": 133,
  "Mushroom Sweater": 134,
  "Rash Vest": 135,
  "Squid Hat": 136,
  "Striped Red Shirt": 137,
  "Striped Yellow Shirt": 138,
  "Summer Top": 139,
  "Sunburst Potion": 140,
  "Water Gun": 141,
  "Wavy Pants": 142,
  "White Turtle Neck": 143,
  "Trial Tee": 144,
  "Auction Megaphone": 145,
  "Auctioneer Slacks": 146,
  "Bidder's Brocade": 147,
  "Harry's Hat": 148,
  "Leather Shoes": 149,
  "Tangerine Hair": 150,
  "Straw Hat": 151,
  "Traveller's Backpack": 152,
  "Traveller's Pants": 153,
  "Traveller's Shirt": 154,
  "Witching Wardrobe": 155,
  "Witch's Broom": 156,
  "Infernal Bumpkin Potion": 157,
  "Infernal Goblin Potion": 158,
  "Imp Costume": 159,
  "Ox Costume": 160,
  "Luna's Hat": 161,
  "Infernal Pitchfork": 162,
  "Infernal Horns": 163,
  Cattlegrim: 164,
  "Crumple Crown": 165,
  "Merch Bucket Hat": 166,
  "Merch Coffee Mug": 167,
  "Dawn Breaker Tee": 168,
  "Merch Tee": 169,
  "Merch Hoodie": 170,
  "Birthday Hat": 171,
  "Double Harvest Cap": 172,
  "Streamer Helmet": 173,
  "Corn Onesie": 174,
  "Crow Wings": 175,
  "Witches' Eve Tee": 176,
  "Wise Beard": 177,
  "Pumpkin Hat": 178,
  "Wise Book": 179,
  "Wise Hair": 180,
  "Wise Robes": 181,
  "Wise Slacks": 182,
  "Wise Staff": 183,
  "Greyed Glory": 184,
  "Tattered Jacket": 185,
  "Hoary Chin": 186,
  "Tattered Slacks": 187,
  "Old Shoes": 188,
  "Bat Wings": 189,
  "Gothic Twilight": 190,
  "Dark Enchantment Gown": 191,
  "Goth Hair": 192,
  "Pale Potion": 193,
  "Stretched Jeans": 194,
  "Skull Shirt": 195,
  "Victorian Hat": 196,
  "Boater Hat": 197,
  "Antique Dress": 198,
  "Crimson Skirt": 199,
  "Chic Gala Blouse": 200,
  "Ash Ponytail": 201,
  "Pink Ponytail": 202,
  "Silver Streaks": 203,
  "Brown Rancher Hair": 204,
  "Parsnip Horns": 205,
  "Potato Suit": 206,
  "Whale Hat": 207,
  "Pumpkin Shirt": 208,
  Halo: 209,
  Kama: 210,
  "Grey Merch Hoodie": 211,
  "Unicorn Horn": 212,
  "Unicorn Hat": 213,
  "Feather Hat": 214,
  "Valoria Wreath": 215,
  "Earn Alliance Sombrero": 216,
  "Fresh Catch Vest": 217,
  "Fish Pro Vest": 218,
  "Reel Fishing Vest": 219,
  "Clown Shirt": 220,
  "Luminous Anglerfish Topper": 221,
  "Abyssal Angler Hat": 222,
  Harpoon: 223,
  "Ancient Rod": 224,
  "Fishing Hat": 225,
  Trident: 226,
  "Infernal Rod": 227,
  "Bucket O' Worms": 228,
  "Coconut Mask": 229,
  "Crab Trap": 230,
  "Seaside Tank Top": 231,
  "Fish Trap": 232,
  "Fishing Pants": 233,
  "Angler Waders": 234,
  "Fishing Spear": 235,
  "Flip Flops": 236,
  Wellies: 237,
  "Saw Fish": 238,
  "Skinning Knife": 239,
  "Sunflower Rod": 240,
  "Tackle Box": 241,
  "Mermaid Potion": 242,
  "Squirrel Monkey Potion": 243,
  "Koi Fish Hat": 244,
  "Normal Fish Hat": 245,
  "Stockeye Salmon Onesie": 246,
  "Tiki Armor": 247,
  "Tiki Mask": 248,
  "Tiki Pants": 249,
  "Banana Amulet": 250,
  "Banana Onesie": 251,
  "Blossom Dumbo": 252,
  "Companion Cap": 253,
  "Radiant Dumbo": 254,
  "Deep Sea Helm": 255,
  "Maple Dumbo": 256,
  "Pickaxe Shark": 257,
  "Seedling Hat": 258,
  "Gloomy Dumbo": 259,
  "Ugly Christmas Sweater": 260,
  "Candy Cane": 261,
  "Elf Hat": 262,
  "Elf Potion": 263,
  "Elf Shoes": 264,
  "Elf Suit": 265,
  "Santa Beard": 266,
  "Santa Suit": 267,
  "Butterfly Wings": 268,
  "Cozy Hoodie": 269,
  "New Years Tiara": 270,
  "Northern Lights Background": 271,
  "Short Shorts": 272,
  "Winter Jacket": 273,
  "Beehive Staff": 274,
  "Bee Smoker": 275,
  "Bee Suit": 276,
  "Bee Wings": 277,
  "Beekeeper Hat": 278,
  "Beekeeper Suit": 279,
  "Crimstone Boots": 280,
  "Crimstone Pants": 281,
  "Crimstone Armor": 282,
  "Gardening Overalls": 283,
  "Crimstone Hammer": 284,
  "Crimstone Amulet": 285,
  "Full Bloom Shirt": 286,
  "Blue Blossom Shirt": 287,
  "Fairy Sandals": 288,
  "Daisy Tee": 289,
  "Propeller Hat": 290,
  "Honeycomb Shield": 291,
  "Hornet Mask": 292,
  "Flower Crown": 293,
  "Blue Monarch Dress": 294,
  "Green Monarch Dress": 295,
  "Orange Monarch Dress": 296,
  "Blue Monarch Shirt": 297,
  "Green Monarch Shirt": 298,
  "Orange Monarch Shirt": 299,
  "Queen Bee Crown": 300,
  "Rose Dress": 301,
  "Blue Rose Dress": 302,
  "Chicken Hat": 303,
  "Lucky Red Hat": 304,
  "Lucky Red Suit": 305,
  "Valentine's Field Background": 306,
  "Love's Topper": 307,
  "Oil Can": 308,
  "Non La Hat": 309,
  "Olive Shield": 310,
  "Paw Shield": 311,
  "Royal Robe": 312,
  Crown: 313,
  Pan: 314,
  "Soybean Onesie": 315,
  "Gift Giver": 316,
  "Olive Royalty Shirt": 317,
  "Royal Scepter": 318,
  "Tofu Mask": 319,
  "Goblin Armor": 320,
  "Goblin Helmet": 321,
  "Goblin Pants": 322,
  "Goblin Sabatons": 323,
  "Goblin Axe": 324,
  "Nightshade Armor": 325,
  "Nightshade Helmet": 326,
  "Nightshade Pants": 327,
  "Nightshade Sabatons": 328,
  "Nightshade Sword": 329,
  "Bumpkin Armor": 330,
  "Bumpkin Helmet": 331,
  "Bumpkin Sword": 332,
  "Bumpkin Pants": 333,
  "Bumpkin Sabatons": 334,
  "Sunflorian Armor": 335,
  "Sunflorian Sword": 336,
  "Sunflorian Helmet": 337,
  "Sunflorian Pants": 338,
  "Sunflorian Sabatons": 339,
  "Cap n Bells": 340,
  "Knight Gambit": 341,
  "Pixel Perfect Hoodie": 342,
  "Queen's Crown": 343,
  "Royal Dress": 344,
  Motley: 345,
  "Royal Braids": 346,
  "Painter's Cap": 347,
  "Festival of Colors Background": 348,

  // Pharaoh's Treasure Season
  "Pharaoh Headdress": 349,
  "Camel Onesie": 350,
  "Amber Amulet": 351,
  "Desert Background": 352,
  "Explorer Shirt": 353,
  "Dev Wrench": 354,
  "Rock Hammer": 355,
  "Sun Scarab Amulet": 356,
  "Explorer Hat": 357,
  "Oil Protection Hat": 358,
  "Explorer Shorts": 359,
  "Oil Overalls": 360,
  "Desert Merchant Turban": 361,
  "Desert Merchant Shoes": 362,
  "Desert Merchant Suit": 363,
  "Desert Camel Background": 364,
  "Water Gourd": 365,
  "Rocket Onesie": 366,
  "Coin Aura": 367,
  "Ankh Shirt": 368,
  "Ancient Shovel": 369,
  "Infernal Drill": 370,
  "Lemon Shield": 371,
  "Scarab Wings": 372,
  "Grape Pants": 373,
  "Bionic Drill": 374,
  "Fossil Head": 375,

  // Kingdom Shop Items
  "Bumpkin Crown": 376,
  "Goblin Crown": 377,
  "Nightshade Crown": 378,
  "Sunflorian Crown": 379,
  "Bumpkin Shield": 380,
  "Goblin Shield": 381,
  "Nightshade Shield": 382,
  "Sunflorian Shield": 383,
  "Bumpkin Quiver": 384,
  "Goblin Quiver": 385,
  "Nightshade Quiver": 386,
  "Sunflorian Quiver": 387,
  "Bumpkin Medallion": 388,
  "Goblin Medallion": 389,
  "Nightshade Medallion": 390,
  "Sunflorian Medallion": 391,

  // Map Background
  "Pumpkin Plaza Background": 392,
  "Goblin Retreat Background": 393,
  "Kingdom Background": 394,

  //GAM3S Wearable
  "Gam3s Cap": 395,

  //Bull Run Season Wearables
  "Cowboy Hat": 396,
  "Cowboy Shirt": 397,
  "Cowboy Trouser": 398,
  "Cowboy Boots": 399,
  "Infernal Bullwhip": 400,
  "White Sheep Onesie": 401,
  "Black Sheep Onesie": 402,
  "Chicken Suit": 403,
  "Cowgirl Skirt": 404,
  "Merino Jumper": 405,
  "Dream Scarf": 406,
  "Cowbell Necklace": 407,
  "Milk Apron": 408,
  "Shepherd Staff": 409,
  "Sol & Luna": 410,
  "Fossil Armor": 411,
  "Fossil Pants": 412,
  "Rice Shirt": 413,
  Sickle: 414,
  "Speed Boots": 415,
  "Tomato Apron": 416,
  "Adventurer's Suit": 417,
  "Adventurer's Torch": 418,
  "Pumpkin Head": 419,
  "Gingerbread Onesie": 420,
  "New Years Crown": 421,

  //Wind of Change Wearables
  "Ladybug Suit": 422,
  "Acorn Hat": 423,
  "Crab Hat": 424,
  "Weather Hat": 425,
  "Sakura Shirt": 426,
  "Squirrel Onesie": 427,
  "Locust Onesie": 428,
  "Locust King Onesie": 429,
  "Glacial Plume": 430,
  "Solflare Aegis": 431,
  "Blossom Ward": 432,
  "Autumn's Embrace": 433,
  "Frozen Heart": 434,

  "Love Heart Onesie": 435,
  "Love Bear Onesie": 436,
  "Flower Bouquet": 437,
  "Streamer Hat": 438,

  //Love Charm Wearables
  "Dino Onesie": 439,
  "Golden Wings": 440,
  "Flower Mask": 441,
  "Luvvy Head": 442,
  "Grumpy Cat": 443,
  "Love Puff Aura": 444,

  //Easter 2025 Event Wearables
  "Carrot Pitchfork": 445,
  "Handheld Bunny": 446,
  "Bunny Pants": 447,
  "Bunny Mask": 448,
  "Easter Apron": 449,

  //Love Chapter Wearables
  "Bloomwarden Suit": 450,
  "Embersteel Suit": 451,
  "Amberfall Suit": 452,
  "Glacierguard Suit": 453,
  "Broccoli Hat": 454,
  "Frost Sword": 455,
  "Medic Apron": 456,
  "Obsidian Necklace": 457,
  "Red Pepper Onesie": 458,
  "Love Charm Shirt": 459,
  "Sky Island Background": 460,
  "Oracle Syringe": 461,
  "Coin Head": 462,

  //Festival of Colors Event Wearables
  "Paint Splattered Hair": 463,
  "Paint Splattered Shirt": 464,
  "Paint Splattered Overalls": 465,
  "Paint Spray Can": 466,
  "Slime Hat": 467,
  "Slime Wings": 468,
  "Slime Aura": 469,

  //Better Together Wearables
  "Brush Back Hair": 470,
  Moustache: 471,
  "Chemist Potion": 472,
  "Diamond Patterned Vest": 473,
  "Recycle Shirt": 474,
  "Garbage Bin Hat": 475,
  "Turd Topper": 476,
  "Architect Ruler": 477,
  "Onion Leek": 478,
  "Oil Gallon": 479,
  "Alchemist Apron": 480,
  "Lava Swimwear": 481,
  "Wooly Dress": 482,
  "Raccoon Onesie": 483,
  "Golden Seedling": 484,

  // Halloween 2025 Event Wearables
  "Moonseeker Potion": 485,
  "Frizzy Bob Cut": 486,
  "Two-toned Layered": 487,
  "Halloween Deathscythe": 488,
  "Moonseeker Hand Puppet": 489,
  "Sweet Devil Horns": 490,
  "Trick and Treat": 491,
  "Jack O'Sweets": 492,
  "Frank Onesie": 493,
  "Research Uniform": 494,
  "Sweet Devil Dress": 495,
  "Underworld Stimpack": 496,
  "Sweet Devil Wings": 497,
  "Wisp Aura": 498,

  // Paw Prints Wearables
  "Luna's Crescent": 499,
  "Master Chef's Cleaver": 500,
  "Training Whistle": 501,
  "Chef Shirt": 502,
  "Pet Specialist Shirt": 503,
  "Pet Specialist Pants": 504,
  "Pet Specialist Hat": 505,

  // Holiday 2025 Event Wearables
  "Xmas Top Hat": 506,
  "Reindeer Mask": 507,
  "Snowman Mask": 508,
  "Cool Glasses": 509,
  "Comfy Xmas Pants": 510,
  "Holiday Feast Background": 511,
  "Comfy Xmas Sweater": 512,
  "Candy Halbred": 513,
  "Cookie Shield": 514,
  "Cozy Reindeer Onesie": 515,
  "Diamond Snow Aura": 516,
  // New Year 2026
  "2026 Tiara": 517,
  "Walrus Onesie": 518,
  "Crimstone Spikes Hair": 519,
  "Paw Aura": 520,
  "Victoria's Apron": 521,
  "Beast Shoes": 522,
  "Fish Hook Hat": 523,
  "Fish Hook Vest": 524,
  "Fish Hook Waders": 525,
  "Corn Silk Hair": 526,

  // April Fools 2026 Event Wearables
  "Neon Noiz Jacket": 527,
  "404 Chic Top": 528,
  "Neon Noiz Pants": 529,
  "404 Chic Skirt": 530,
  "Admin Fools Tools": 531,
  "Neon Noiz Shoes": 532,
  "404 Chic Boots": 533,
  "Aether Specs": 534,
  "Faulty Barrier Background": 535,
  "Cardboard Wings": 536,
  "Glitch Aura": 537,
  "Bumpkin Eyes": 538,
  "Big Wink Eyes": 539,
  "Fun Eyes": 540,
  "Giggle Eyes": 541,
  "Grumpy Eyes": 542,
  "Relaxed Eyes": 543,
  "Scared Eyes": 544,
  "Surprised Eyes": 545,
  "Wink Eyes": 546,
  "Bumpkin Smile": 547,
  "Angry Mouth": 548,
  "Baby Teeth": 549,
  "Big Smile": 550,
  "Fanged Smile": 551,
  "Gold Teeth": 552,
  "Infernal Smile": 553,
  "Neutral Mouth": 554,
  "Pistol Shrimp": 555,

  // Salt Awakening Wearables
  "Spa Hat": 556,
  "Spa Robe": 557,
  "Spa Slippers": 558,
  "Bubble Aura": 559,
  "Deep Sea Salt Cave Background": 560,
  "Clam Shell Hat": 561,
  "Shrimp Onesie": 562,
  "Brasil Jersey": 563,

  //Festival of Colors 2026
  "Rainbow Wings": 564,
  "Butterfly Aura": 565,
  "Slime Wall Background": 566,
  "Green Slime Hair": 567,
  "Blue Slime Shirt": 568,
  "Slime Splattered Shirt": 569,
  "Yellow Slime Puppet": 570,
  "Blue Jelly Shoes": 571,
  "Sad Slime Slippers": 572,
  "Sad Slime Hat": 573,
  "Sad Slime Pants": 574,
  "Red Jelly Pants": 575,
  "Ascension Staff": 576,
  "Ascension Wings": 577,
  "Salt Bottle Onesie": 578,
  "Swamp Armor": 579,
  "Swamp Lily Hat": 580,
  "Swamp Pants": 581,
  "Moon Hair": 582,
  "Crystal Shoes": 583,
  "Marble Pants": 584,
  "Spooky Coat": 585,
  "Surfer Hair": 586,

  "Traveling Merchant Suit": 587,
  "Traveling Merchant Bag": 588,

  "Beetle Goggles": 589,
  "Duende Hat": 590,
  "Duende Shirt": 591,
  "Duende Pants": 592,
  "Duende Shoes": 593,
  "Hercules Beetle Hat": 594,
  "Pig Onesie": 595,

  //Halloween 2026
  "Sky Tearer Wings": 596,
  "Bat Aura": 597,
  "Vampire Headwear": 598,
  "Butcher Knife": 599,
  "Skeleton Mask": 600,
  "Vampire Breeches": 601,
  "Scary Nights Background": 602,
  "Vampire Garments": 603,
  "Hook and Chain": 604,
  "Vampire Footwear": 605,
  "Skeleton Costume": 606,

  // Cave Dwellers
  "Firefly Aura": 607,

  // Holiday 2026
  "Frosty Earmuffs": 608,
  "Frosty Jacket": 609,
  "Frosty Shorts": 610,
  "Frosty Boots": 611,
  "Nutcracker Hat": 612,
  "Nutcracker Jacket": 613,
  "Nutcracker Pants": 614,
  "Nutcracker Boots": 615,
  "Silent Night Background": 616,
  "Festive Lights Aura": 617,
  "Evergreen Cape": 618,
  "Cookie Man Necklace": 619,
};

export const ITEM_IDS: Record<BumpkinItem, number> = {
  ...ORIGINAL_IDS,
  ...mapWearableReplicas(
    (original) => WEARABLE_REPLICA_ID_OFFSET + ORIGINAL_IDS[original],
  ),
};

// The reverse of above
export const ITEM_NAMES: Record<string, BumpkinItem> = Object.assign(
  {},
  ...Object.entries(ITEM_IDS).map(([a, b]) => ({ [b]: a })),
);

/** The wearables that exist onchain. Replicas don't. */
export const IDS = Object.values(ORIGINAL_IDS);
export const NAMES = Object.keys(ITEM_IDS) as BumpkinItem[];

export type Wallet = {
  background: BumpkinBackground[];
  hair: BumpkinHair[];
  body: BumpkinBody[];
  shirt: BumpkinShirt[];
  pants: BumpkinPant[];
  shoes: BumpkinShoe[];
  tool: BumpkinTool[];
  necklace: BumpkinNecklace[];
  coat: BumpkinCoat[];
  hat: BumpkinHat[];
  secondaryTool: BumpkinSecondaryTool[];
  onesie: BumpkinOnesie[];
  suit: BumpkinSuit[];
  wings: BumpkinWings[];
  dress?: BumpkinDress[];
  beard?: BumpkinBeard[];
  aura?: BumpkinAura[];
  eyes: BumpkinEyes[];
  mouth: BumpkinMouth[];
};

export type Equipped = {
  background?: BumpkinBackground;
  hair?: BumpkinHair;
  body?: BumpkinBody;
  shirt?: BumpkinShirt;
  pants?: BumpkinPant;
  shoes?: BumpkinShoe;
  tool?: BumpkinTool;
  necklace?: BumpkinNecklace;
  coat?: BumpkinCoat;
  hat?: BumpkinHat;
  secondaryTool?: BumpkinSecondaryTool;
  onesie?: BumpkinOnesie;
  suit?: BumpkinSuit;
  wings?: BumpkinWings;
  dress?: BumpkinDress;
  beard?: BumpkinBeard;
  aura?: BumpkinAura;
  eyes?: BumpkinEyes;
  mouth?: BumpkinMouth;
};

export type BumpkinPart = keyof Equipped;

export type WalletItems = Record<BumpkinItem, number>;

export const UNLIMITED_SUPPLY = 1000000;

// The reverse of above
export const BUMPKIN_ITEMS: Record<string, number> = Object.assign(
  {},
  ...Object.entries(ITEM_IDS).map(([a, b]) => ({ [b]: a })),
);

export const BUMPKIN_ITEMS_IDS = Object.values(ITEM_IDS);

const ORIGINAL_PARTS: Record<OriginalWearable, keyof Wallet> = {
  "Spa Hat": "hat",
  "Spa Robe": "suit",
  "Spa Slippers": "shoes",
  "Bubble Aura": "aura",
  "Deep Sea Salt Cave Background": "background",
  "Walrus Onesie": "onesie",
  "Crimstone Spikes Hair": "hair",
  "Corn Silk Hair": "hair",
  "Paw Aura": "aura",
  "Victoria's Apron": "coat",
  "Beast Shoes": "shoes",
  "Fish Hook Hat": "hat",
  "Fish Hook Vest": "shirt",
  "Fish Hook Waders": "pants",
  "Festival of Colors Background": "background",
  "Golden Seedling": "hat",
  "Painter's Cap": "hat",
  "Royal Braids": "hair",
  "Soybean Onesie": "onesie",
  "Beige Farmer Potion": "body",
  "Dark Brown Farmer Potion": "body",
  "Light Brown Farmer Potion": "body",
  "Goblin Potion": "body",
  "Basic Hair": "hair",
  "Rancher Hair": "hair",
  "Explorer Hair": "hair",
  "Red Farmer Shirt": "shirt",
  "Yellow Farmer Shirt": "shirt",
  "Blue Farmer Shirt": "shirt",
  "Chef Apron": "coat",
  "Warrior Shirt": "shirt",
  "Farmer Overalls": "pants",
  "Lumberjack Overalls": "pants",
  "Farmer Pants": "pants",
  "Warrior Pants": "pants",
  "Black Farmer Boots": "shoes",
  "Farmer Pitchfork": "tool",
  "Farmer Hat": "hat",
  "Chef Hat": "hat",
  "Warrior Helmet": "hat",
  "Sunflower Amulet": "necklace",
  "Carrot Amulet": "necklace",
  "Beetroot Amulet": "necklace",
  "Green Amulet": "necklace",
  "Sunflower Shield": "secondaryTool",
  "Farm Background": "background",
  "Fancy Top": "shirt",
  "Brown Boots": "shoes",
  "Brown Suspenders": "pants",
  "Fancy Pants": "pants",
  "Maiden Skirt": "pants",
  "Maiden Top": "shirt",
  "Peasant Skirt": "pants",
  "SFL T-Shirt": "shirt",
  "Yellow Boots": "shoes",
  "Buzz Cut": "hair",
  "Parlour Hair": "hair",
  Axe: "tool",
  Sword: "tool",
  "Blue Suspenders": "pants",
  "Forest Background": "background",
  "Seashore Background": "background",
  Blondie: "hair",
  "Brown Long Hair": "hair",
  "Sun Spots": "hair",
  "White Long Hair": "hair",
  "Cemetery Background": "background",
  "Teal Mohawk": "hair",
  "Space Background": "background",
  Parsnip: "tool",
  "Jail Background": "background",
  "Golden Spatula": "tool",
  "Artist Scarf": "necklace",
  "Bumpkin Art Competition Merch": "shirt",
  "Project Dignity Hoodie": "shirt",
  "Developer Hoodie": "shirt",
  "Blacksmith Hair": "hair",
  Hammer: "tool",
  "Bumpkin Boots": "shoes",
  "Fire Shirt": "shirt",
  "Red Long Hair": "hair",
  "Snowman Onesie": "onesie",
  "Reindeer Suit": "suit",
  "Shark Onesie": "onesie",
  "Christmas Background": "background",
  "Devil Wings": "wings",
  "Angel Wings": "wings",
  "Fire Hair": "hair",
  "Luscious Hair": "hair",
  "Ancient War Hammer": "tool",
  "Ancient Goblin Sword": "tool",
  "Mountain View Background": "background",
  "Skull Hat": "hat",
  "Reindeer Antlers": "hat",
  "Santa Hat": "hat",
  "Pineapple Shirt": "shirt",
  "China Town Background": "background",
  "Lion Dance Mask": "hat",
  "Fruit Picker Shirt": "shirt",
  "Fruit Picker Apron": "coat",
  "Fruit Bowl": "hat",
  "Striped Blue Shirt": "shirt",
  "Peg Leg": "shoes",
  "Pirate Potion": "body",
  "Pirate Hat": "hat",
  "Pirate General Coat": "coat",
  "Pirate Pants": "pants",
  "Pirate Leather Polo": "shirt",
  "Crab Claw": "secondaryTool",
  "Pirate Scimitar": "tool",
  "Cupid Hair": "hair",
  "Cupid Dress": "dress",
  "Cupid Sandals": "shoes",
  "Love Quiver": "wings",
  "SFL Office Background": "background",
  "Bumpkin Puppet": "tool",
  "Goblin Puppet": "tool",
  "Hawaiian Shirt": "shirt",
  "Bear Onesie": "onesie",
  "Frog Onesie": "onesie",
  "Tiger Onesie": "onesie",
  "Beach Sarong": "dress",
  "Lifeguard Hat": "hat",
  "Lifeguard Pants": "pants",
  "Lifeguard Shirt": "shirt",
  "Sleeping Otter": "hat",
  "Tropical Sarong": "pants",
  "Sequence Hat": "hat",
  "Sequence Shirt": "shirt",
  "St Patricks Hat": "hat",
  "Bunny Onesie": "onesie",
  "Light Brown Worried Farmer Potion": "body",
  "Polkastarter Shirt": "shirt",
  "Beach Trunks": "pants",
  "Club Polo": "shirt",
  "Dawn Breaker Background": "background",
  "Dawn Lamp": "tool",
  "Eggplant Onesie": "onesie",
  "Fox Hat": "hat",
  "Grave Diggers Shovel": "tool",
  "Infected Potion": "body",
  "Mushroom Hat": "hat",
  "Mushroom Lamp": "tool",
  "Mushroom Lights Background": "background",
  "Mushroom Pants": "pants",
  "Mushroom Shield": "secondaryTool",
  "Mushroom Shoes": "shoes",
  "Mushroom Sweater": "shirt",
  "Rash Vest": "shirt",
  "Squid Hat": "hat",
  "Striped Red Shirt": "shirt",
  "Striped Yellow Shirt": "shirt",
  "Summer Top": "shirt",
  "Sunburst Potion": "body",
  "Water Gun": "tool",
  "Wavy Pants": "pants",
  "White Turtle Neck": "shirt",
  "Trial Tee": "shirt",
  "Auction Megaphone": "tool",
  "Auctioneer Slacks": "pants",
  "Bidder's Brocade": "shirt",
  "Harry's Hat": "hat",
  "Leather Shoes": "shoes",
  "Tangerine Hair": "hair",
  "Straw Hat": "hat",
  "Traveller's Backpack": "wings",
  "Traveller's Pants": "pants",
  "Traveller's Shirt": "shirt",
  "Witching Wardrobe": "dress",
  "Witch's Broom": "tool",
  "Infernal Bumpkin Potion": "body",
  "Infernal Goblin Potion": "body",
  "Imp Costume": "suit",
  "Ox Costume": "suit",
  "Luna's Hat": "hat",
  "Infernal Pitchfork": "tool",
  "Infernal Horns": "hat",
  Cattlegrim: "hat",
  "Crumple Crown": "hat",
  "Merch Bucket Hat": "hat",
  "Merch Coffee Mug": "tool",
  "Dawn Breaker Tee": "shirt",
  "Merch Tee": "shirt",
  "Merch Hoodie": "shirt",
  "Birthday Hat": "hat",
  "Double Harvest Cap": "hat",
  "Streamer Helmet": "hat",
  "Streamer Hat": "hat",
  "Corn Onesie": "onesie",
  "Crow Wings": "wings",
  "Witches' Eve Tee": "shirt",
  "Wise Beard": "beard",
  "Pumpkin Hat": "hat",
  "Wise Book": "secondaryTool",
  "Wise Hair": "hair",
  "Wise Robes": "shirt",
  "Wise Slacks": "pants",
  "Wise Staff": "tool",
  "Greyed Glory": "hair",
  "Tattered Jacket": "shirt",
  "Hoary Chin": "beard",
  "Tattered Slacks": "pants",
  "Old Shoes": "shoes",
  "Bat Wings": "wings",
  "Gothic Twilight": "dress",
  "Dark Enchantment Gown": "dress",
  "Goth Hair": "hair",
  "Pale Potion": "body",
  "Stretched Jeans": "pants",
  "Skull Shirt": "shirt",
  "Victorian Hat": "hat",
  "Boater Hat": "hat",
  "Antique Dress": "dress",
  "Crimson Skirt": "pants",
  "Chic Gala Blouse": "shirt",
  "Ash Ponytail": "hair",
  "Pink Ponytail": "hair",
  "Silver Streaks": "hair",
  "Brown Rancher Hair": "hair",
  "Parsnip Horns": "hat",
  "Potato Suit": "suit",
  "Whale Hat": "hat",
  "Pumpkin Shirt": "shirt",
  Halo: "hat",
  Kama: "tool",
  "Grey Merch Hoodie": "shirt",
  "Unicorn Horn": "hat",
  "Unicorn Hat": "hat",
  "Feather Hat": "hat",
  "Valoria Wreath": "hat",
  "Earn Alliance Sombrero": "hat",
  "Fresh Catch Vest": "shirt",
  "Fish Pro Vest": "shirt",
  "Reel Fishing Vest": "shirt",
  "Clown Shirt": "shirt",
  "Luminous Anglerfish Topper": "hat",
  "Abyssal Angler Hat": "hat",
  Harpoon: "tool",
  "Ancient Rod": "tool",
  "Fishing Hat": "hat",
  Trident: "tool",
  "Bucket O' Worms": "secondaryTool",
  "Coconut Mask": "hat",
  "Crab Trap": "secondaryTool",
  "Seaside Tank Top": "shirt",
  "Fish Trap": "secondaryTool",
  "Fishing Pants": "pants",
  "Angler Waders": "pants",
  "Fishing Spear": "tool",
  "Flip Flops": "shoes",
  Wellies: "shoes",
  "Saw Fish": "secondaryTool",
  "Skinning Knife": "tool",
  "Sunflower Rod": "tool",
  "Tackle Box": "tool",
  "Infernal Rod": "tool",
  "Mermaid Potion": "body",
  "Squirrel Monkey Potion": "body",
  "Koi Fish Hat": "hat",
  "Normal Fish Hat": "hat",
  "Stockeye Salmon Onesie": "onesie",
  "Tiki Armor": "shirt",
  "Tiki Mask": "hat",
  "Tiki Pants": "pants",
  "Banana Amulet": "necklace",
  "Banana Onesie": "onesie",
  "Blossom Dumbo": "hat",
  "Companion Cap": "hat",
  "Radiant Dumbo": "hat",
  "Deep Sea Helm": "hat",
  "Maple Dumbo": "hat",
  "Pickaxe Shark": "tool",
  "Seedling Hat": "hat",
  "Gloomy Dumbo": "hat",
  "Ugly Christmas Sweater": "shirt",
  "Candy Cane": "tool",
  "Elf Hat": "hat",
  "Elf Potion": "body",
  "Elf Shoes": "shoes",
  "Elf Suit": "suit",
  "Santa Beard": "beard",
  "Santa Suit": "suit",
  "Butterfly Wings": "wings",
  "Cozy Hoodie": "shirt",
  "2026 Tiara": "hat",
  "New Years Tiara": "hat",
  "Northern Lights Background": "background",
  "Short Shorts": "pants",
  "Winter Jacket": "shirt",
  "Beehive Staff": "tool",
  "Bee Smoker": "tool",
  "Bee Suit": "suit",
  "Bee Wings": "wings",
  "Beekeeper Hat": "hat",
  "Beekeeper Suit": "suit",
  "Crimstone Boots": "shoes",
  "Crimstone Pants": "pants",
  "Crimstone Armor": "shirt",
  "Gardening Overalls": "pants",
  "Crimstone Hammer": "tool",
  "Crimstone Amulet": "necklace",
  "Full Bloom Shirt": "shirt",
  "Blue Blossom Shirt": "shirt",
  "Fairy Sandals": "shoes",
  "Daisy Tee": "shirt",
  "Propeller Hat": "hat",
  "Honeycomb Shield": "secondaryTool",
  "Hornet Mask": "hat",
  "Flower Crown": "hat",
  "Blue Monarch Dress": "dress",
  "Green Monarch Dress": "dress",
  "Orange Monarch Dress": "dress",
  "Blue Monarch Shirt": "shirt",
  "Green Monarch Shirt": "shirt",
  "Orange Monarch Shirt": "shirt",
  "Queen Bee Crown": "hat",
  "Rose Dress": "dress",
  "Blue Rose Dress": "dress",
  "Chicken Hat": "hat",
  "Lucky Red Hat": "hat",
  "Lucky Red Suit": "suit",
  "Love's Topper": "hat",
  "Valentine's Field Background": "background",
  "Non La Hat": "hat",
  "Oil Can": "tool",
  "Olive Shield": "secondaryTool",
  "Paw Shield": "secondaryTool",
  "Royal Robe": "coat",
  Crown: "hat",
  Pan: "tool",
  "Gift Giver": "shirt",
  "Olive Royalty Shirt": "shirt",
  "Royal Scepter": "tool",
  "Tofu Mask": "hat",
  "Bumpkin Armor": "shirt",
  "Bumpkin Helmet": "hat",
  "Bumpkin Sword": "tool",
  "Bumpkin Pants": "pants",
  "Bumpkin Sabatons": "shoes",
  "Sunflorian Armor": "shirt",
  "Sunflorian Sword": "tool",
  "Sunflorian Helmet": "hat",
  "Sunflorian Pants": "pants",
  "Sunflorian Sabatons": "shoes",
  "Goblin Armor": "shirt",
  "Goblin Helmet": "hat",
  "Goblin Pants": "pants",
  "Goblin Sabatons": "shoes",
  "Goblin Axe": "tool",
  "Nightshade Armor": "shirt",
  "Nightshade Helmet": "hat",
  "Nightshade Pants": "pants",
  "Nightshade Sabatons": "shoes",
  "Nightshade Sword": "tool",
  "Cap n Bells": "hat",
  "Knight Gambit": "hat",
  "Pixel Perfect Hoodie": "shirt",
  "Queen's Crown": "hat",
  "Royal Dress": "dress",
  Motley: "suit",
  "Pharaoh Headdress": "hat",
  "Camel Onesie": "onesie",
  "Amber Amulet": "necklace",
  "Desert Background": "background",
  "Explorer Shirt": "shirt",
  "Dev Wrench": "tool",
  "Rock Hammer": "tool",
  "Sun Scarab Amulet": "necklace",
  "Explorer Hat": "hat",
  "Oil Protection Hat": "hat",
  "Explorer Shorts": "pants",
  "Oil Overalls": "pants",
  "Desert Merchant Turban": "hat",
  "Desert Merchant Shoes": "shoes",
  "Desert Merchant Suit": "dress",
  "Desert Camel Background": "background",
  "Water Gourd": "tool",
  "Rocket Onesie": "onesie",
  "Coin Aura": "aura",
  "Ankh Shirt": "shirt",
  "Ancient Shovel": "tool",
  "Infernal Drill": "secondaryTool",
  "Lemon Shield": "secondaryTool",
  "Scarab Wings": "wings",
  "Grape Pants": "pants",
  "Bionic Drill": "wings",
  "Fossil Head": "hat",
  "Bumpkin Crown": "hat",
  "Goblin Crown": "hat",
  "Nightshade Crown": "hat",
  "Sunflorian Crown": "hat",
  "Bumpkin Shield": "secondaryTool",
  "Goblin Shield": "secondaryTool",
  "Nightshade Shield": "secondaryTool",
  "Sunflorian Shield": "secondaryTool",
  "Bumpkin Quiver": "wings",
  "Goblin Quiver": "wings",
  "Nightshade Quiver": "wings",
  "Sunflorian Quiver": "wings",
  "Bumpkin Medallion": "necklace",
  "Goblin Medallion": "necklace",
  "Nightshade Medallion": "necklace",
  "Sunflorian Medallion": "necklace",
  "Pumpkin Plaza Background": "background",
  "Goblin Retreat Background": "background",
  "Kingdom Background": "background",
  "Gam3s Cap": "hat",
  "Cowboy Hat": "hat",
  "Cowboy Shirt": "shirt",
  "Cowboy Trouser": "pants",
  "Cowboy Boots": "shoes",
  "Infernal Bullwhip": "tool",
  "White Sheep Onesie": "onesie",
  "Black Sheep Onesie": "onesie",
  "Chicken Suit": "suit",
  "Cowgirl Skirt": "pants",
  "Merino Jumper": "shirt",
  "Dream Scarf": "necklace",
  "Cowbell Necklace": "necklace",
  "Milk Apron": "coat",
  "Shepherd Staff": "tool",
  "Sol & Luna": "wings",
  "Fossil Armor": "shirt",
  "Fossil Pants": "pants",
  "Rice Shirt": "shirt",
  Sickle: "tool",
  "Speed Boots": "shoes",
  "Tomato Apron": "coat",
  "Adventurer's Suit": "dress",
  "Adventurer's Torch": "tool",
  "Pumpkin Head": "hat",
  "Gingerbread Onesie": "onesie",
  "New Years Crown": "hat",
  "Ladybug Suit": "suit",
  "Acorn Hat": "hat",
  "Crab Hat": "hat",
  "Weather Hat": "hat",
  "Sakura Shirt": "shirt",
  "Squirrel Onesie": "onesie",
  "Locust Onesie": "onesie",
  "Locust King Onesie": "onesie",
  "Glacial Plume": "wings",
  "Solflare Aegis": "secondaryTool",
  "Blossom Ward": "secondaryTool",
  "Autumn's Embrace": "secondaryTool",
  "Frozen Heart": "secondaryTool",
  "Love Heart Onesie": "onesie",
  "Love Bear Onesie": "onesie",
  "Flower Bouquet": "tool",
  "Dino Onesie": "onesie",
  "Golden Wings": "wings",
  "Flower Mask": "hat",
  "Luvvy Head": "hat",
  "Grumpy Cat": "hat",
  "Love Puff Aura": "aura",
  "Bunny Mask": "hat",
  "Bunny Pants": "pants",
  "Easter Apron": "coat",
  "Carrot Pitchfork": "tool",
  "Handheld Bunny": "tool",
  "Bloomwarden Suit": "suit",
  "Embersteel Suit": "suit",
  "Amberfall Suit": "suit",
  "Glacierguard Suit": "suit",
  "Broccoli Hat": "hat",
  "Frost Sword": "tool",
  "Medic Apron": "coat",
  "Obsidian Necklace": "necklace",
  "Red Pepper Onesie": "onesie",
  "Love Charm Shirt": "shirt",
  "Sky Island Background": "background",
  "Oracle Syringe": "wings",
  "Coin Head": "hat",
  "Paint Splattered Hair": "hair",
  "Paint Splattered Shirt": "shirt",
  "Paint Splattered Overalls": "pants",
  "Paint Spray Can": "tool",
  "Slime Hat": "hat",
  "Slime Wings": "wings",
  "Slime Aura": "aura",
  "Brush Back Hair": "hair",
  Moustache: "beard",
  "Chemist Potion": "tool",
  "Diamond Patterned Vest": "shirt",
  "Recycle Shirt": "shirt",
  "Garbage Bin Hat": "hat",
  "Turd Topper": "hat",
  "Architect Ruler": "tool",
  "Onion Leek": "tool",
  "Oil Gallon": "secondaryTool",
  "Alchemist Apron": "coat",
  "Lava Swimwear": "dress",
  "Wooly Dress": "dress",
  "Raccoon Onesie": "onesie",
  "Moonseeker Potion": "body",
  "Frizzy Bob Cut": "hair",
  "Two-toned Layered": "hair",
  "Halloween Deathscythe": "tool",
  "Moonseeker Hand Puppet": "tool",
  "Sweet Devil Horns": "hat",
  "Trick and Treat": "necklace",
  "Jack O'Sweets": "secondaryTool",
  "Frank Onesie": "onesie",
  "Research Uniform": "suit",
  "Sweet Devil Dress": "suit",
  "Underworld Stimpack": "wings",
  "Sweet Devil Wings": "wings",
  "Wisp Aura": "aura",
  "Luna's Crescent": "tool",
  "Master Chef's Cleaver": "tool",
  "Training Whistle": "necklace",
  "Chef Shirt": "shirt",
  "Pet Specialist Shirt": "shirt",
  "Pet Specialist Pants": "pants",
  "Pet Specialist Hat": "hat",
  "Comfy Xmas Sweater": "shirt",
  "Comfy Xmas Pants": "pants",
  "Candy Halbred": "tool",
  "Xmas Top Hat": "hat",
  "Reindeer Mask": "hat",
  "Snowman Mask": "hat",
  "Cool Glasses": "hat",
  "Cookie Shield": "secondaryTool",
  "Holiday Feast Background": "background",
  "Cozy Reindeer Onesie": "onesie",
  "Diamond Snow Aura": "aura",
  "Neon Noiz Jacket": "shirt",
  "404 Chic Top": "shirt",
  "Neon Noiz Pants": "pants",
  "404 Chic Skirt": "pants",
  "Admin Fools Tools": "tool",
  "Neon Noiz Shoes": "shoes",
  "404 Chic Boots": "shoes",
  "Aether Specs": "hat",
  "Faulty Barrier Background": "background",
  "Cardboard Wings": "wings",
  "Glitch Aura": "aura",
  "Bumpkin Eyes": "eyes",
  "Big Wink Eyes": "eyes",
  "Fun Eyes": "eyes",
  "Giggle Eyes": "eyes",
  "Grumpy Eyes": "eyes",
  "Relaxed Eyes": "eyes",
  "Scared Eyes": "eyes",
  "Surprised Eyes": "eyes",
  "Wink Eyes": "eyes",
  "Bumpkin Smile": "mouth",
  "Angry Mouth": "mouth",
  "Baby Teeth": "mouth",
  "Big Smile": "mouth",
  "Fanged Smile": "mouth",
  "Gold Teeth": "mouth",
  "Infernal Smile": "mouth",
  "Neutral Mouth": "mouth",
  "Pistol Shrimp": "tool",
  "Clam Shell Hat": "hat",
  "Shrimp Onesie": "onesie",
  "Brasil Jersey": "shirt",
  "Rainbow Wings": "wings",
  "Butterfly Aura": "aura",
  "Slime Wall Background": "background",
  "Green Slime Hair": "hair",
  "Blue Slime Shirt": "shirt",
  "Slime Splattered Shirt": "shirt",
  "Yellow Slime Puppet": "tool",
  "Blue Jelly Shoes": "shoes",
  "Sad Slime Slippers": "shoes",
  "Sad Slime Hat": "hat",
  "Sad Slime Pants": "pants",
  "Red Jelly Pants": "pants",
  "Ascension Staff": "tool",
  "Ascension Wings": "wings",
  "Salt Bottle Onesie": "onesie",
  "Swamp Armor": "shirt",
  "Swamp Lily Hat": "hat",
  "Swamp Pants": "pants",
  "Moon Hair": "hair",
  "Crystal Shoes": "shoes",
  "Marble Pants": "pants",
  "Spooky Coat": "coat",
  "Surfer Hair": "hair",

  "Vampire Headwear": "hat",
  "Butcher Knife": "hat",
  "Skeleton Mask": "hat",
  "Vampire Breeches": "pants",
  "Scary Nights Background": "background",
  "Vampire Garments": "shirt",
  "Hook and Chain": "tool",
  "Vampire Footwear": "shoes",
  "Skeleton Costume": "suit",
  "Sky Tearer Wings": "wings",
  "Bat Aura": "aura",

  "Traveling Merchant Suit": "suit",
  "Traveling Merchant Bag": "wings",
  "Beetle Goggles": "hat",
  "Duende Hat": "hat",
  "Duende Shirt": "shirt",
  "Duende Pants": "pants",
  "Duende Shoes": "shoes",
  "Hercules Beetle Hat": "hat",
  "Pig Onesie": "onesie",
  "Firefly Aura": "aura",

  "Frosty Earmuffs": "hat",
  "Frosty Jacket": "shirt",
  "Frosty Shorts": "pants",
  "Frosty Boots": "shoes",
  "Nutcracker Hat": "hat",
  "Nutcracker Jacket": "shirt",
  "Nutcracker Pants": "pants",
  "Nutcracker Boots": "shoes",
  "Silent Night Background": "background",
  "Festive Lights Aura": "aura",
  "Evergreen Cape": "wings",
  "Cookie Man Necklace": "necklace",
};

export const BUMPKIN_ITEM_PART: Record<BumpkinItem, keyof Wallet> = {
  ...ORIGINAL_PARTS,
  ...mapWearableReplicas((original) => ORIGINAL_PARTS[original]),
};

/**Copied from BE just for hoarding checks */
// Blonde and orange hair does not match all Bumpkin styles
const DARK_SKIN_COMPATIBLE_BUMPKIN_HAIR: BumpkinHair[] = [
  "Basic Hair",
  "Explorer Hair",
  "Buzz Cut",
  "Parlour Hair",
  "Sun Spots",
  "Brown Long Hair",
  "White Long Hair",
];

const ALLOWED_BUMPKIN_HAIR: BumpkinHair[] = [
  "Rancher Hair",
  "Blondie",
  ...DARK_SKIN_COMPATIBLE_BUMPKIN_HAIR,
];

const ALLOWED_BUMPKIN_SHIRTS: BumpkinShirt[] = [
  "Red Farmer Shirt",
  "Blue Farmer Shirt",
  "Yellow Farmer Shirt",
];

export const ALLOWED_BUMPKIN_BODIES: BumpkinBody[] = [
  "Beige Farmer Potion",
  "Light Brown Farmer Potion",
  "Dark Brown Farmer Potion",
];

const ALLOWED_BUMPKIN_PANTS: BumpkinPant[] = [
  "Farmer Pants",
  "Farmer Overalls",
  "Lumberjack Overalls",
  "Brown Suspenders",
  "Blue Suspenders",
];

const ALLOWED_BUMPKIN_BOOTS: BumpkinShoe[] = [
  "Black Farmer Boots",
  "Brown Boots",
  "Yellow Boots",
];

const ALLOWED_BUMPKIN_TOOLS: BumpkinTool[] = [
  "Farmer Pitchfork",
  "Axe",
  "Sword",
];

const ALLOWED_BACKGROUNDS: BumpkinBackground[] = [
  "Farm Background",
  "Forest Background",
  "Seashore Background",
];

const ALLOWED_BUMPKIN_EYES: BumpkinEyes[] = [
  "Bumpkin Eyes",
  "Big Wink Eyes",
  "Fun Eyes",
  "Giggle Eyes",
  "Grumpy Eyes",
  "Relaxed Eyes",
  "Scared Eyes",
  "Surprised Eyes",
  "Wink Eyes",
];

const ALLOWED_BUMPKIN_MOUTHS: BumpkinMouth[] = [
  "Bumpkin Smile",
  "Angry Mouth",
  "Baby Teeth",
  "Big Smile",
  "Fanged Smile",
  "Gold Teeth",
  "Infernal Smile",
  "Neutral Mouth",
];

export const ALLOWED_BUMPKIN_ITEMS: BumpkinItem[] = [
  ...ALLOWED_BUMPKIN_HAIR,
  ...ALLOWED_BUMPKIN_SHIRTS,
  ...ALLOWED_BUMPKIN_BODIES,
  ...ALLOWED_BUMPKIN_PANTS,
  ...ALLOWED_BUMPKIN_BOOTS,
  ...ALLOWED_BUMPKIN_TOOLS,
  ...ALLOWED_BACKGROUNDS,
  ...ALLOWED_BUMPKIN_EYES,
  ...ALLOWED_BUMPKIN_MOUTHS,
];
