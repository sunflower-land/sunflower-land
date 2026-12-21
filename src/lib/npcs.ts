import type { Equipped } from "features/game/types/bumpkin";

export type NPCName =
  | "richie"
  | "streamer"
  | "cluck e cheese"
  | "felga" // Fruit dash
  | "minewhack" // Mine Whack
  | "memory" // Memory portal
  | "chaac" // Chaac's Temple portal
  | "digby"
  | "portaller"
  | "gambit"
  | "victoria"
  | "jester"
  | "gaucho"
  | "chicken"
  | "hopper"
  | "flopsy"
  | "betty"
  | "bruce"
  | "hank"
  | "jake"
  | "orlin"
  | "blacksmith"
  | "grimbly"
  | "wizard"
  | "grimtooth"
  | "grubnuk"
  | "marcus"
  | "bella"
  | "sofia"
  | "adam"
  | "buttons"
  | "timmy"
  | "misty marvel"
  | "igor"
  | "hammerin harry"
  | "frankie"
  | "stella"
  | "gabi"
  | "tywin"
  | "pumpkin' pete"
  | "gordy" // TO ADD
  | "bert"
  | "craig"
  | "raven" // TO ADD
  | "birdie"
  | "old salty"
  | "cornwell"
  | "wanderleaf"
  | "otis"
  | "dreadhorn"
  | "luna"
  | "billy"
  | "phantom face"
  | "farmer flesh"
  | "boneyard betty"
  | "eins"
  | "garth"
  | "reelin roy"
  | "finn"
  | "finley"
  | "tango"
  | "corale"
  | "goldtooth" // To remove on release
  | "daphne"
  | "miranda"
  | "damien"
  | "mayor"
  | "wobble"
  | "santa"
  | "elf"
  | "ginger"
  | "misty"
  | "murmur"
  | "poppy"
  | "stevie"
  | "Chun Long"
  | "evie"
  | "gordo"
  | "goblet"
  | "garbo"
  | "guria"
  | "grabnab"
  | "greedclaw"
  | "grommy" // faction spruiker;
  | "lady day" // faction spruiker;
  | "robert" // faction spruiker;
  | "maximus" // faction spruiker;
  | "graxle" // faction recruiter;
  | "barlow" // faction recruiter;
  | "nyx" // faction recruiter;
  | "reginald" // faction recruiter;
  | "chef tuck" // goblin chef
  | "chef ebon" // nightshade chef
  | "chef maple" // bumpkins chef
  | "chef lumen" // sunflorian chef
  | "glinteye"
  | "solara"
  | "dusk"
  | "haymitch"
  | "grizzle"
  | "buttercup"
  | "shadow"
  | "flora"
  | "eldric"
  | "jafar" // desert merchant
  | "pet" // faction pet
  | "peggy"
  | "petro"
  | "pharaoh"
  | "worried pete"
  | "gilda"
  | "chase" //cowboy
  | "gunter"
  | "gorga"
  | "rocket man"
  | "new year pete"
  | "bailey" // weatherman
  | "neville" // fish market
  | "pirate skeleton" //april fools event portal npc
  | "Slime Jim" // Colors event NPC
  | "Slime Joe" // Colors event NPC
  | "Vampire Jim" // Halloween event NPC
  | "Skelly Joe" // Halloween event NPC
  | "archie" // Archive Island (prototype)
  | "wade" // Archive Island fisher (prototype)
  | "Frosty Jim" // Holiday 2026 event NPC
  | "Nutcracker Joe" // Holiday 2026 event NPC
  | "gloomwick"; // Goblin Cave Merchant (Chapter 16)

export const NPC_WEARABLES: Record<NPCName, Equipped> = {
  streamer: {
    body: "Beige Farmer Potion",
    background: "Farm Background",
    hair: "Basic Hair",
    shirt: "Hawaiian Shirt",
    pants: "Farmer Pants",
    onesie: "Rocket Onesie",
    shoes: "Black Farmer Boots",
    tool: "Auction Megaphone",
    aura: "Coin Aura",
  },
  "rocket man": {
    body: "Beige Farmer Potion",
    background: "Farm Background",
    hair: "Basic Hair",
    shirt: "Hawaiian Shirt",
    pants: "Farmer Pants",
    onesie: "Rocket Onesie",
    shoes: "Black Farmer Boots",
    tool: "Auction Megaphone",
    aura: "Coin Aura",
  },
  bailey: {
    body: "Beige Farmer Potion",
    background: "Farm Background",
    hair: "Basic Hair",
    shirt: "Hawaiian Shirt",
    pants: "Farmer Pants",
    shoes: "Black Farmer Boots",
    tool: "Wise Staff",
    hat: "Weather Hat",
    secondaryTool: "Autumn's Embrace",
  },
  richie: {
    body: "Beige Farmer Potion",
    background: "Dawn Breaker Background",
    hair: "Basic Hair",
    shirt: "Bidder's Brocade",
    pants: "Auctioneer Slacks",
    shoes: "Leather Shoes",
    tool: "Farmer Pitchfork",
    hat: "Harry's Hat",
  },
  "cluck e cheese": {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    shoes: "Black Farmer Boots",
    tool: "Merch Coffee Mug",
    secondaryTool: "Wise Book",
    pants: "Farmer Overalls",
    shirt: "Chic Gala Blouse",
    hat: "Chicken Hat",
    suit: "Chicken Suit",
  },
  felga: {
    hair: "Basic Hair",
    shirt: "Skull Shirt",
    pants: "Farmer Pants",
    background: "Seashore Background",
    hat: "Feather Hat",
    body: "Beige Farmer Potion",
    shoes: "Yellow Boots",
    tool: "Farmer Pitchfork",
  },
  minewhack: {
    hair: "Blacksmith Hair",
    pants: "Blue Suspenders",
    background: "Seashore Background",
    hat: "Grumpy Cat",
    body: "Beige Farmer Potion",
    shoes: "Yellow Boots",
    tool: "Grave Diggers Shovel",
  },
  memory: {
    background: "Farm Background",
    hair: "Greyed Glory",
    body: "Beige Farmer Potion",
    shirt: "Blue Blossom Shirt",
    beard: "Wise Beard",
    pants: "Blue Suspenders",
    shoes: "Bumpkin Boots",
    tool: "Kama",
    hat: "Straw Hat",
  },
  chaac: {
    background: "Farm Background",
    hair: "Silver Streaks",
    body: "Pirate Potion",
    shirt: "Goblin Armor",
    pants: "Crimstone Pants",
    shoes: "Black Farmer Boots",
    hat: "Nightshade Crown",
    tool: "Infernal Pitchfork",
    secondaryTool: "Solflare Aegis",
    eyes: "Grumpy Eyes",
    mouth: "Neutral Mouth",
  },
  // Placeholder look
  archie: {
    body: "Beige Farmer Potion",
    hair: "Explorer Hair",
    hat: "Explorer Hat",
    shirt: "Explorer Shirt",
    pants: "Explorer Shorts",
    shoes: "Black Farmer Boots",
    background: "Farm Background",
  },
  // Placeholder name and look
  wade: {
    body: "Light Brown Farmer Potion",
    hair: "Buzz Cut",
    hat: "Fishing Hat",
    shirt: "Reel Fishing Vest",
    pants: "Angler Waders",
    shoes: "Black Farmer Boots",
    tool: "Ancient Rod",
    background: "Seashore Background",
  },
  pharaoh: {
    body: "Light Brown Farmer Potion",
    hair: "Sun Spots",
    hat: "Pharaoh Headdress",
    dress: "Desert Merchant Suit",
    shoes: "Desert Merchant Shoes",
    tool: "Royal Scepter",
    background: "Desert Background",
  },
  petro: {
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    hat: "Oil Protection Hat",
    shirt: "SFL T-Shirt",
    pants: "Oil Overalls",
    tool: "Dev Wrench",
    background: "Desert Background",
    shoes: "Black Farmer Boots",
  },
  digby: {
    body: "Light Brown Farmer Potion",
    hair: "Wise Hair",
    hat: "Explorer Hat",
    shirt: "Explorer Shirt",
    pants: "Explorer Shorts",
    tool: "Rock Hammer",
    background: "Desert Background",
    shoes: "Black Farmer Boots",
  },
  peggy: {
    body: "Beige Farmer Potion",
    shirt: "Red Farmer Shirt",
    pants: "Farmer Pants",
    coat: "Chef Apron",
    hair: "Royal Braids",

    background: "Pumpkin Plaza Background",
    shoes: "Black Farmer Boots",
    tool: "Parsnip",
  },
  "chef tuck": {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Wise Hair",
    hat: "Chef Hat",
    shirt: "Goblin Armor",
    pants: "Goblin Pants",
    tool: "Skinning Knife",
    background: "Kingdom Background",
    shoes: "Black Farmer Boots",
    coat: "Chef Apron",
  },
  "chef maple": {
    body: "Light Brown Farmer Potion",
    hair: "Brown Long Hair",
    hat: "Chef Hat",
    shirt: "Bumpkin Armor",
    pants: "Bumpkin Pants",
    tool: "Pan",
    background: "Kingdom Background",
    shoes: "Black Farmer Boots",
    coat: "Chef Apron",
  },
  "chef ebon": {
    body: "Dark Brown Farmer Potion",
    hair: "Sun Spots",
    hat: "Chef Hat",
    shirt: "Nightshade Armor",
    pants: "Nightshade Pants",
    tool: "Golden Spatula",
    background: "Kingdom Background",
    shoes: "Black Farmer Boots",
    coat: "Chef Apron",
  },
  "chef lumen": {
    body: "Beige Farmer Potion",
    hair: "Parlour Hair",
    hat: "Chef Hat",
    shirt: "Sunflorian Armor",
    pants: "Sunflorian Pants",
    tool: "Parsnip",
    background: "Kingdom Background",
    shoes: "Black Farmer Boots",
    coat: "Chef Apron",
  },
  gambit: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Sun Spots",
    hat: "Knight Gambit",
    pants: "Farmer Pants",
    shirt: "Fire Shirt",
    tool: "Goblin Puppet",
    background: "Kingdom Background",
    shoes: "Brown Boots",
    eyes: "Big Wink Eyes",
  },
  portaller: {
    body: "Beige Farmer Potion",
    hair: "Sun Spots",
    hat: "Knight Gambit",
    pants: "Farmer Pants",
    shirt: "Fire Shirt",
    suit: "Motley",
    tool: "Goblin Puppet",
    background: "Kingdom Background",
    shoes: "Brown Boots",
  },
  jester: {
    body: "Beige Farmer Potion",
    hair: "Fire Hair",
    suit: "Motley",
    pants: "Farmer Overalls",
    shirt: "Red Farmer Shirt",
    tool: "Auction Megaphone",
    background: "Kingdom Background",
    shoes: "Brown Boots",
    hat: "Cap n Bells",
    eyes: "Giggle Eyes",
  },
  victoria: {
    body: "Beige Farmer Potion",
    hair: "Royal Braids",
    dress: "Royal Dress",
    tool: "Royal Scepter",
    background: "Kingdom Background",
    shoes: "Brown Boots",
    hat: "Queen's Crown",
    mouth: "Neutral Mouth",
  },
  gaucho: {
    body: "Beige Farmer Potion",
    hair: "Wise Hair",
    beard: "Wise Beard",
    pants: "Farmer Overalls",
    shirt: "Red Farmer Shirt",
    tool: "Auction Megaphone",
    background: "Farm Background",
    shoes: "Brown Boots",
    hat: "Boater Hat",
  },
  chicken: {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
    pants: "Farmer Overalls",
    shirt: "Blue Farmer Shirt",
    hat: "Chicken Hat",
  },
  flopsy: {
    body: "Dark Brown Farmer Potion",
    hair: "Wise Hair",
    beard: "Wise Beard",
    pants: "Wise Slacks",
    shirt: "Wise Robes",
    tool: "Wise Staff",
    secondaryTool: "Wise Book",
    background: "Farm Background",
    shoes: "Brown Boots",
    onesie: "Bunny Onesie",
  },
  hopper: {
    body: "Beige Farmer Potion",
    hair: "Wise Hair",
    beard: "Wise Beard",
    pants: "Wise Slacks",
    shirt: "Wise Robes",
    tool: "Wise Staff",
    secondaryTool: "Wise Book",
    background: "Farm Background",
    shoes: "Brown Boots",
    onesie: "Bunny Onesie",
  },
  greedclaw: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Wise Hair",
    beard: "Wise Beard",
    pants: "Wise Slacks",
    shirt: "Wise Robes",
    tool: "Wise Staff",
    secondaryTool: "Wise Book",
    background: "Goblin Retreat Background",
    shoes: "Brown Boots",
  },
  grabnab: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    background: "Goblin Retreat Background",
    hair: "Sun Spots",
    shirt: "Bidder's Brocade",
    pants: "Auctioneer Slacks",
    shoes: "Leather Shoes",
    tool: "Auction Megaphone",
    hat: "Harry's Hat",
  },
  garbo: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    shirt: "Yellow Farmer Shirt",
    pants: "Farmer Overalls",
    hair: "Buzz Cut",
    background: "Goblin Retreat Background",
    shoes: "Black Farmer Boots",
    tool: "Ancient Goblin Sword",
  },
  gordo: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    shirt: "Hawaiian Shirt",
    pants: "Farmer Pants",
    hair: "Sun Spots",
    background: "Goblin Retreat Background",
    shoes: "Black Farmer Boots",
    tool: "Parsnip",
  },

  goblet: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    shirt: "Blue Farmer Shirt",
    pants: "Farmer Pants",
    hair: "White Long Hair",
    hat: "Luna's Hat",
    background: "Goblin Retreat Background",
    shoes: "Black Farmer Boots",
    tool: "Dawn Lamp",
  },

  guria: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    shirt: "Red Farmer Shirt",
    pants: "Lumberjack Overalls",
    hair: "Rancher Hair",
    background: "Goblin Retreat Background",
    shoes: "Black Farmer Boots",
    tool: "Pirate Scimitar",
  },

  evie: {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Pink Ponytail",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
    pants: "Farmer Overalls",
    shirt: "Blue Farmer Shirt",
  },
  wizard: {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Wise Hair",
    shoes: "Black Farmer Boots",
    hat: "Feather Hat",
    tool: "Sunflower Rod",
    pants: "Traveller's Pants",
    shirt: "Traveller's Shirt",
  },
  "reelin roy": {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    shoes: "Black Farmer Boots",
    tool: "Sunflower Rod",
    pants: "Farmer Overalls",
    shirt: "Red Farmer Shirt",
  },
  wanderleaf: {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Sun Spots",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
    pants: "Traveller's Pants",
    shirt: "Traveller's Shirt",
    wings: "Traveller's Backpack",
  },
  dreadhorn: {
    background: "Farm Background",
    body: "Beige Farmer Potion",
    hair: "Sun Spots",
    hat: "Cattlegrim",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
    pants: "Traveller's Pants",
    shirt: "Traveller's Shirt",
    suit: "Ox Costume",
  },
  jake: {
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    pants: "Farmer Overalls",
    shirt: "Red Farmer Shirt",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  betty: {
    body: "Beige Farmer Potion",
    hair: "Rancher Hair",
    pants: "Farmer Overalls",
    shirt: "Red Farmer Shirt",
    tool: "Parsnip",
    background: "Pumpkin Plaza Background",
    shoes: "Black Farmer Boots",
    eyes: "Fun Eyes",
    mouth: "Big Smile",
  },
  blacksmith: {
    body: "Light Brown Farmer Potion",
    hair: "Blacksmith Hair",
    pants: "Lumberjack Overalls",
    shirt: "SFL T-Shirt",
    tool: "Hammer",
    background: "Pumpkin Plaza Background",
    shoes: "Brown Boots",
  },
  bruce: {
    body: "Beige Farmer Potion",
    hair: "Buzz Cut",
    pants: "Farmer Pants",
    shirt: "Yellow Farmer Shirt",
    coat: "Chef Apron",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  otis: {
    body: "Beige Farmer Potion",
    shirt: "Red Farmer Shirt",
    pants: "Brown Suspenders",
    hair: "Sun Spots",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  hank: {
    body: "Light Brown Farmer Potion",
    shirt: "Red Farmer Shirt",
    pants: "Brown Suspenders",
    hair: "Sun Spots",
    tool: "Farmer Pitchfork",
    background: "Pumpkin Plaza Background",
    shoes: "Old Shoes",
  },
  grimbly: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    pants: "Brown Suspenders",
    tool: "Hammer",
    hair: "Blacksmith Hair",
    background: "Pumpkin Plaza Background",
    shoes: "Black Farmer Boots",
    shirt: "Yellow Farmer Shirt",
  },
  grimtooth: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    shirt: "Red Farmer Shirt",
    pants: "Lumberjack Overalls",
    hair: "Blacksmith Hair",
    tool: "Hammer",
    background: "Pumpkin Plaza Background",
    shoes: "Black Farmer Boots",
    hat: "Crab Hat",
  },
  grubnuk: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    shirt: "SFL T-Shirt",
    pants: "Farmer Pants",
    hair: "Buzz Cut",
    background: "Goblin Retreat Background",
    shoes: "Black Farmer Boots",
    tool: "Pirate Scimitar",
  },
  marcus: {
    hair: "Blacksmith Hair",
    shirt: "Striped Blue Shirt",
    pants: "Lumberjack Overalls",
    body: "Light Brown Farmer Potion",
    background: "Farm Background",
    tool: "Farmer Pitchfork",
    shoes: "Black Farmer Boots",
  },
  bella: {
    hair: "Parlour Hair",
    hat: "Straw Hat",
    shirt: "Maiden Top",
    pants: "Peasant Skirt",
    tool: "Farmer Pitchfork",
    body: "Light Brown Farmer Potion",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  sofia: {
    hair: "Red Long Hair",
    shirt: "Fire Shirt",
    necklace: "Artist Scarf",
    pants: "Farmer Pants",
    body: "Light Brown Farmer Potion",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
    onesie: "Eggplant Onesie",
  },
  // Welcomes to plaza - friendly + wholesome
  adam: {
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    shirt: "Red Farmer Shirt",
    pants: "Blue Suspenders",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
  },
  orlin: {
    body: "Beige Farmer Potion",
    background: "Cemetery Background",
    hair: "Buzz Cut",
    hat: "Mushroom Hat",
    shirt: "Mushroom Sweater",
    pants: "Mushroom Pants",
    shoes: "Yellow Boots",
    tool: "Farmer Pitchfork",
  },
  // Young curious boy resident - scared of goblins
  timmy: {
    body: "Beige Farmer Potion",
    onesie: "Bear Onesie",
    background: "Pumpkin Plaza Background",
    hair: "Buzz Cut",
    shirt: "Striped Red Shirt",
    pants: "Farmer Overalls",
    shoes: "Yellow Boots",
    tool: "Goblin Puppet",
    eyes: "Giggle Eyes",
    mouth: "Baby Teeth",
  },
  // Auctioneer who collects rare items and sells them off
  "hammerin harry": {
    body: "Beige Farmer Potion",
    background: "Dawn Breaker Background",
    hair: "Tangerine Hair",
    shirt: "Bidder's Brocade",
    pants: "Auctioneer Slacks",
    shoes: "Leather Shoes",
    tool: "Auction Megaphone",
    hat: "Harry's Hat",
    eyes: "Fun Eyes",
  },
  // Grave Digger
  craig: {
    body: "Infected Potion",
    background: "Cemetery Background",
    hair: "Sun Spots",
    shirt: "Blue Farmer Shirt",
    pants: "Farmer Pants",
    shoes: "Black Farmer Boots",
    tool: "Grave Diggers Shovel",
  },
  gabi: {
    body: "Beige Farmer Potion",
    background: "Pumpkin Plaza Background",
    hair: "Parlour Hair",
    shirt: "Bumpkin Art Competition Merch",
    pants: "Farmer Pants",
    shoes: "Black Farmer Boots",
    tool: "Hammer",
  },
  // Mysterious NPC that occasionally appears and sells rare items
  "misty marvel": {
    body: "Beige Farmer Potion",
    background: "Cemetery Background",
    hair: "Red Long Hair",
    shirt: "Fire Shirt",
    pants: "Maiden Skirt",
    shoes: "Black Farmer Boots",
    tool: "Dawn Lamp",
  },
  // Local farmer in Plaza
  "pumpkin' pete": {
    body: "Light Brown Farmer Potion",
    background: "Pumpkin Plaza Background",
    hair: "Buzz Cut",
    hat: "Pumpkin Hat",
    shirt: "Yellow Farmer Shirt",
    pants: "Lumberjack Overalls",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
    eyes: "Fun Eyes",
    mouth: "Big Smile",
  },
  // Crazy buggy eyed bert
  bert: {
    body: "Beige Farmer Potion",
    background: "Pumpkin Plaza Background",
    hair: "Greyed Glory",
    shirt: "Tattered Jacket",
    pants: "Tattered Slacks",
    shoes: "Old Shoes",
    tool: "Farmer Pitchfork",
    hat: "Crab Hat",
    eyes: "Surprised Eyes",
  },
  // Announces news
  birdie: {
    body: "Beige Farmer Potion",
    background: "Pumpkin Plaza Background",
    hair: "Brown Long Hair",
    shirt: "Merino Jumper",
    pants: "Cowgirl Skirt",
    tool: "Shepherd Staff",
    necklace: "Dream Scarf",
    coat: "Milk Apron",
    shoes: "Black Farmer Boots",
    wings: "Sol & Luna",
  },
  // Old loving grandma of the game
  buttons: {
    body: "Beige Farmer Potion",
    background: "Farm Background",
    hair: "Brown Long Hair",
    shirt: "Fruit Picker Shirt",
    coat: "Chef Apron",
    pants: "Farmer Pants",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
  },
  // Decorations shop
  frankie: {
    body: "Dark Brown Farmer Potion",
    background: "Pumpkin Plaza Background",
    hair: "Ash Ponytail",
    shirt: "Club Polo",
    pants: "Brown Suspenders",
    shoes: "Black Farmer Boots",
    tool: "Hammer",
  },
  // Chunky Bumpin
  gordy: {
    body: "Dark Brown Farmer Potion",
    background: "Farm Background",
    hair: "Explorer Hair",
    shirt: "SFL T-Shirt",
    pants: "Farmer Overalls",
    shoes: "Black Farmer Boots",
    tool: "Parsnip",
  },
  // Blacksmith
  igor: {
    body: "Light Brown Farmer Potion",
    hair: "Blacksmith Hair",
    pants: "Lumberjack Overalls",
    shirt: "Blue Farmer Shirt",
    tool: "Hammer",
    background: "Pumpkin Plaza Background",
    shoes: "Brown Boots",
    eyes: "Grumpy Eyes",
  },
  raven: {
    body: "Pale Potion",
    hair: "Goth Hair",
    dress: "Gothic Twilight",
    tool: "Dawn Lamp",
    background: "Pumpkin Plaza Background",
    shoes: "Brown Boots",
    wings: "Bat Wings",
    hat: "Victorian Hat",
    mouth: "Neutral Mouth",
  },
  // Clothes shop stylist
  stella: {
    body: "Beige Farmer Potion",
    hair: "White Long Hair",
    hat: "Weather Hat",

    pants: "Farmer Overalls",
    shirt: "Daisy Tee",
    background: "Pumpkin Plaza Background",
    shoes: "Brown Boots",
    tool: "Farmer Pitchfork",
    mouth: "Big Smile",
    eyes: "Giggle Eyes",
  },
  // Sunflorian Prince
  tywin: {
    body: "Beige Farmer Potion",
    hair: "Buzz Cut",
    pants: "Fancy Pants",
    shirt: "Fancy Top",
    tool: "Sword",
    background: "Pumpkin Plaza Background",
    shoes: "Brown Boots",
    eyes: "Grumpy Eyes",
    mouth: "Angry Mouth",
  },
  "old salty": {
    body: "Pirate Potion",
    hair: "Buzz Cut",
    pants: "Pirate Pants",
    hat: "Pirate Hat",
    shirt: "Striped Blue Shirt",
    coat: "Pirate General Coat",
    tool: "Pirate Scimitar",
    background: "Desert Background",
    shoes: "Peg Leg",
    mouth: "Gold Teeth",
  },
  miranda: {
    body: "Beige Farmer Potion",
    hair: "Ash Ponytail",
    shirt: "Fruit Picker Shirt",
    coat: "Fruit Picker Apron",
    tool: "Farmer Pitchfork",
    background: "Seashore Background",
    shoes: "Brown Boots",
    hat: "Fruit Bowl",
    eyes: "Fun Eyes",
  },
  cornwell: {
    body: "Beige Farmer Potion",
    hair: "Wise Hair",
    beard: "Wise Beard",
    pants: "Wise Slacks",
    shirt: "Wise Robes",
    tool: "Wise Staff",
    secondaryTool: "Wise Book",
    background: "Pumpkin Plaza Background",
    shoes: "Brown Boots",
  },
  luna: {
    body: "Light Brown Farmer Potion",
    hair: "White Long Hair",
    hat: "Luna's Hat",
    dress: "Witching Wardrobe",
    tool: "Witch's Broom",
    background: "Cemetery Background",
    shoes: "Brown Boots",
  },
  billy: {
    body: "Beige Farmer Potion",
    hair: "Basic Hair",
    shirt: "Red Farmer Shirt",
    pants: "Farmer Overalls",
    tool: "Farmer Pitchfork",
    background: "Cemetery Background",
    shoes: "Brown Boots",
    hat: "Chicken Hat",
  },
  "phantom face": {
    body: "Dark Brown Farmer Potion",
    hair: "Buzz Cut",
    hat: "Crumple Crown",
    pants: "Farmer Overalls",
    shirt: "Red Farmer Shirt",
    suit: "Imp Costume",
    tool: "Farmer Pitchfork",
    shoes: "Black Farmer Boots",
    background: "Cemetery Background",
  },
  "farmer flesh": {
    body: "Infected Potion",
    hair: "Sun Spots",
    hat: "Pumpkin Hat",
    pants: "Farmer Overalls",
    shirt: "Pumpkin Shirt",
    tool: "Farmer Pitchfork",
    shoes: "Black Farmer Boots",
    background: "Cemetery Background",
  },
  "boneyard betty": {
    body: "Infected Potion",
    hair: "Rancher Hair",
    pants: "Farmer Overalls",
    shirt: "Skull Shirt",
    tool: "Parsnip",
    shoes: "Black Farmer Boots",
    background: "Pumpkin Plaza Background",
  },
  eins: {
    body: "Beige Farmer Potion",
    hair: "Brush Back Hair",
    beard: "Moustache",
    pants: "Wise Slacks",
    shirt: "Diamond Patterned Vest",
    tool: "Chemist Potion",
    background: "Farm Background",
    shoes: "Leather Shoes",
  },
  garth: {
    body: "Infernal Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Silver Streaks",
    pants: "Brown Suspenders",
    shirt: "Trial Tee",
    tool: "Hammer",
    background: "Forest Background",
    shoes: "Black Farmer Boots",
  },
  gunter: {
    body: "Infernal Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Silver Streaks",
    pants: "Brown Suspenders",
    shirt: "Fossil Armor",
    tool: "Infernal Pitchfork",
    background: "Forest Background",
    shoes: "Black Farmer Boots",
  },
  gorga: {
    body: "Infernal Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Goth Hair",
    pants: "Brown Suspenders",
    shirt: "Fossil Armor",
    tool: "Infernal Pitchfork",
    hat: "Infernal Horns",
    secondaryTool: "Infernal Drill",
    background: "Forest Background",
    shoes: "Black Farmer Boots",
  },
  // Placeholder fisherman
  finn: {
    body: "Light Brown Farmer Potion",
    shirt: "Fish Pro Vest",
    hair: "Buzz Cut",
    background: "Seashore Background",
    pants: "Angler Waders",
    shoes: "Wellies",
    tool: "Sunflower Rod",
    hat: "Fishing Hat",
  },
  gilda: {
    body: "Infernal Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Rancher Hair",
    pants: "Brown Suspenders",
    shirt: "Fossil Armor",
    tool: "Infernal Pitchfork",
    background: "Forest Background",
    shoes: "Black Farmer Boots",
    hat: "Infernal Horns",
  },
  finley: {
    body: "Light Brown Farmer Potion",
    shirt: "Reel Fishing Vest",
    hair: "White Long Hair",
    background: "Seashore Background",
    pants: "Angler Waders",
    shoes: "Wellies",
    tool: "Sunflower Rod",
    hat: "Squid Hat",
    eyes: "Wink Eyes",
  },
  tango: {
    body: "Squirrel Monkey Potion",
    hair: "Buzz Cut",
    background: "Seashore Background",
    shoes: "Black Farmer Boots",
    tool: "Pirate Scimitar",
  },
  corale: {
    body: "Mermaid Potion",
    hair: "Red Long Hair",
    background: "Seashore Background",
    shoes: "Black Farmer Boots",
    tool: "Trident",
  },
  // To remove on digging release
  goldtooth: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Sun Spots",
    hat: "Pirate Hat",
    shirt: "Pirate Leather Polo",
    coat: "Pirate General Coat",
    pants: "Pirate Pants",
    shoes: "Peg Leg",
    background: "Seashore Background",
    tool: "Pirate Scimitar",
  },
  daphne: {
    body: "Light Brown Farmer Potion",
    shirt: "Pirate Leather Polo",
    hair: "Ash Ponytail",
    tool: "Mushroom Lamp",
    pants: "Pirate Pants",
    background: "Seashore Background",
    shoes: "Brown Boots",
  },
  damien: {
    body: "Light Brown Farmer Potion",
    shirt: "Pumpkin Shirt",
    hat: "Skull Hat",
    hair: "Sun Spots",
    tool: "Mushroom Lamp",
    pants: "Pirate Pants",
    background: "Seashore Background",
    shoes: "Brown Boots",
  },
  mayor: {
    body: "Light Brown Farmer Potion",
    shirt: "Pirate Leather Polo",
    hair: "Sun Spots",
    hat: "Feather Hat",
    tool: "Merch Coffee Mug",
    pants: "Farmer Pants",
    background: "Seashore Background",
    shoes: "Brown Boots",
  },
  wobble: {
    body: "Light Brown Farmer Potion",
    shirt: "Red Farmer Shirt",
    hat: "Companion Cap",
    hair: "Buzz Cut",
    tool: "Auction Megaphone",
    pants: "Farmer Overalls",
    background: "Seashore Background",
    shoes: "Brown Boots",
  },
  santa: {
    body: "Beige Farmer Potion",
    hair: "Greyed Glory",
    hat: "Santa Hat",
    beard: "Santa Beard",
    suit: "Santa Suit",
    background: "Christmas Background",
    shoes: "Black Farmer Boots",
    tool: "Candy Cane",
  },
  elf: {
    body: "Light Brown Farmer Potion",
    hair: "Sun Spots",
    hat: "Elf Hat",
    suit: "Elf Suit",
    background: "Christmas Background",
    shoes: "Black Farmer Boots",
    tool: "Candy Cane",
  },
  ginger: {
    onesie: "Gingerbread Onesie",
    body: "Beige Farmer Potion",
    hair: "Sun Spots",
    hat: "Elf Hat",
    suit: "Elf Suit",
    background: "Christmas Background",
    shoes: "Black Farmer Boots",
    tool: "Candy Cane",
  },
  misty: {
    body: "Beige Farmer Potion",
    hair: "Brown Rancher Hair",
    background: "Seashore Background",
    shoes: "Black Farmer Boots",
    tool: "Sunflower Rod",
    pants: "Fishing Pants",
    shirt: "Reel Fishing Vest",
  },
  /** Kingdom corner NPC — jester cap + Motley + eclectic gear (secret Economy Hub gate). */
  murmur: {
    body: "Beige Farmer Potion",
    hair: "Fire Hair",
    hat: "Cap n Bells",
    suit: "Motley",
    pants: "Fancy Pants",
    shirt: "Fire Shirt",
    shoes: "Brown Boots",
    tool: "Infernal Rod",
    background: "Kingdom Background",
    eyes: "Giggle Eyes",
    mouth: "Neutral Mouth",
  },
  // Flower expert
  poppy: {
    body: "Beige Farmer Potion",
    dress: "Blue Monarch Dress",
    wings: "Butterfly Wings",
    background: "Mountain View Background",
    hair: "Brown Long Hair",
    tool: "Farmer Pitchfork",
    shoes: "Brown Boots",
    hat: "Flower Crown",
  },
  // Beekeeper
  stevie: {
    body: "Light Brown Farmer Potion",
    hair: "Parlour Hair",
    shirt: "Red Farmer Shirt",
    pants: "Farmer Overalls",
    tool: "Bee Smoker",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
    suit: "Beekeeper Suit",
    hat: "Beekeeper Hat",
  },
  "Chun Long": {
    body: "Light Brown Farmer Potion",
    hair: "Explorer Hair",
    hat: "Lucky Red Hat",
    shirt: "Red Farmer Shirt",
    suit: "Lucky Red Suit",
    background: "China Town Background",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
  },
  // Faction Spruikers
  "lady day": {
    body: "Beige Farmer Potion",
    hair: "Brown Long Hair",
    shirt: "Maiden Top",
    pants: "Farmer Pants",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
    hat: "Flower Crown",
    dress: "Orange Monarch Dress",
  },
  robert: {
    body: "Light Brown Farmer Potion",
    hair: "Explorer Hair",
    shirt: "Striped Red Shirt",
    pants: "Blue Suspenders",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  grommy: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Sun Spots",
    shirt: "Crimstone Armor",
    pants: "Crimstone Pants",
    tool: "Hammer",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  maximus: {
    // Placeholder values. Using the gif of maximus
    body: "Beige Farmer Potion",
    hair: "Explorer Hair",
    shirt: "Red Farmer Shirt",
    pants: "Farmer Overalls",
    tool: "Farmer Pitchfork",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  barlow: {
    body: "Beige Farmer Potion",
    hair: "Explorer Hair",
    hat: "Bumpkin Crown",
    shirt: "Bumpkin Armor",
    pants: "Bumpkin Pants",
    tool: "Bumpkin Sword",
    background: "Kingdom Background",
    shoes: "Bumpkin Sabatons",
    necklace: "Bumpkin Medallion",
    secondaryTool: "Bumpkin Shield",
    wings: "Bumpkin Quiver",
  },
  graxle: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Fire Hair",
    hat: "Goblin Crown",
    shirt: "Goblin Armor",
    pants: "Goblin Pants",
    tool: "Goblin Axe",
    background: "Kingdom Background",
    shoes: "Goblin Sabatons",
    necklace: "Goblin Medallion",
    secondaryTool: "Goblin Shield",
    wings: "Goblin Quiver",
  },
  nyx: {
    body: "Pale Potion",
    hair: "Goth Hair",
    hat: "Nightshade Crown",
    shirt: "Nightshade Armor",
    pants: "Nightshade Pants",
    tool: "Nightshade Sword",
    background: "Kingdom Background",
    shoes: "Nightshade Sabatons",
    necklace: "Nightshade Medallion",
    secondaryTool: "Nightshade Shield",
    wings: "Nightshade Quiver",
  },
  reginald: {
    body: "Sunburst Potion",
    hair: "Blondie",
    hat: "Sunflorian Crown",
    shirt: "Sunflorian Armor",
    pants: "Sunflorian Pants",
    tool: "Sunflorian Sword",
    background: "Kingdom Background",
    shoes: "Sunflorian Sabatons",
    necklace: "Sunflorian Medallion",
    secondaryTool: "Sunflorian Shield",
    wings: "Sunflorian Quiver",
  },
  glinteye: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hair: "Greyed Glory",
    shirt: "Fancy Top",
    pants: "Fancy Pants",
    beard: "Wise Beard",
    tool: "Auction Megaphone",
    shoes: "Black Farmer Boots",
    background: "Farm Background",
  },
  solara: {
    body: "Sunburst Potion",
    hair: "Blondie",
    shirt: "Fancy Top",
    pants: "Sunflorian Pants",
    tool: "Sunflorian Sword",
    background: "Farm Background",
    shoes: "Sunflorian Sabatons",
  },
  dusk: {
    body: "Pale Potion",
    hair: "Red Long Hair",
    shirt: "Olive Royalty Shirt",
    pants: "Nightshade Pants",
    tool: "Nightshade Sword",
    background: "Farm Background",
    shoes: "Nightshade Sabatons",
  },
  haymitch: {
    body: "Beige Farmer Potion",
    hair: "Explorer Hair",
    shirt: "Orange Monarch Shirt",
    pants: "Bumpkin Pants",
    tool: "Bumpkin Sword",
    background: "Farm Background",
    shoes: "Bumpkin Sabatons",
  },
  grizzle: {
    body: "Goblin Potion",
    mouth: "Fanged Smile",
    hat: "Warrior Helmet",
    hair: "Brown Long Hair",
    shirt: "Fancy Top",
    pants: "Fancy Pants",
    beard: "Santa Beard",
    tool: "Auction Megaphone",
    shoes: "Black Farmer Boots",
    background: "Farm Background",
  },
  buttercup: {
    body: "Beige Farmer Potion",
    hair: "Brown Long Hair",
    shirt: "Daisy Tee",
    pants: "Bumpkin Pants",
    tool: "Dawn Lamp",
    background: "Farm Background",
    shoes: "Bumpkin Sabatons",
  },
  shadow: {
    body: "Pale Potion",
    hair: "White Long Hair",
    shirt: "Mushroom Sweater",
    pants: "Nightshade Pants",
    tool: "Beehive Staff",
    background: "Farm Background",
    shoes: "Nightshade Sabatons",
  },
  flora: {
    body: "Sunburst Potion",
    hair: "Luscious Hair",
    shirt: "Wise Robes",
    pants: "Sunflorian Pants",
    tool: "Mushroom Lamp",
    background: "Farm Background",
    shoes: "Sunflorian Sabatons",
  },
  eldric: {
    background: "Kingdom Background",
    body: "Dark Brown Farmer Potion",
    beard: "Wise Beard",
    hair: "Buzz Cut",
    shirt: "Nightshade Armor",
    hat: "Knight Gambit",
    pants: "Bumpkin Pants",
    shoes: "Sunflorian Sabatons",
    tool: "Goblin Axe",
    coat: "Royal Robe",
  },
  jafar: {
    background: "Desert Camel Background",
    body: "Light Brown Farmer Potion",
    hair: "Buzz Cut",
    dress: "Desert Merchant Suit",
    hat: "Desert Merchant Turban",
    shoes: "Desert Merchant Shoes",
    tool: "Water Gourd",
  },
  // Placeholder values. Pets are an image.
  pet: {
    body: "Sunburst Potion",
    hair: "Blondie",
    shirt: "Fancy Top",
    pants: "Sunflorian Pants",
    tool: "Sunflorian Sword",
    background: "Farm Background",
    shoes: "Sunflorian Sabatons",
  },
  "worried pete": {
    body: "Light Brown Worried Farmer Potion",
    background: "Farm Background",
    hair: "Buzz Cut",
    hat: "Pumpkin Hat",
    shirt: "Yellow Farmer Shirt",
    pants: "Lumberjack Overalls",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
  },
  chase: {
    body: "Light Brown Farmer Potion",
    hat: "Cowboy Hat",
    hair: "Silver Streaks",
    beard: "Wise Beard",
    pants: "Cowboy Trouser",
    shirt: "Cowboy Shirt",
    tool: "Infernal Bullwhip",
    background: "Pumpkin Plaza Background",
    shoes: "Cowboy Boots",
  },
  "new year pete": {
    body: "Light Brown Farmer Potion",
    background: "Pumpkin Plaza Background",
    hair: "Buzz Cut",
    hat: "2026 Tiara",
    shirt: "Yellow Farmer Shirt",
    pants: "Lumberjack Overalls",
    shoes: "Black Farmer Boots",
    tool: "Farmer Pitchfork",
  },
  neville: {
    body: "Dark Brown Farmer Potion",
    hat: "Boater Hat",
    coat: "Chef Apron",
    hair: "Greyed Glory",
    beard: "Hoary Chin",
    pants: "Fishing Pants",
    shirt: "Fresh Catch Vest",
    tool: "Skinning Knife",
    background: "Pumpkin Plaza Background",
    shoes: "Cowboy Boots",
  },
  "pirate skeleton": {
    body: "Moonseeker Potion",
    hair: "Buzz Cut",
    pants: "Pirate Pants",
    hat: "Pirate Hat",
    shirt: "Striped Blue Shirt",
    coat: "Pirate General Coat",
    tool: "Pirate Scimitar",
    background: "Farm Background",
    shoes: "Black Farmer Boots",
  },
  "Slime Jim": {
    hair: "Basic Hair",
    hat: "Sad Slime Hat",
    body: "Beige Farmer Potion",
    shirt: "Slime Splattered Shirt",
    pants: "Sad Slime Pants",
    shoes: "Sad Slime Slippers",
    eyes: "Grumpy Eyes",
    mouth: "Neutral Mouth",
    tool: "Yellow Slime Puppet",
  },
  "Slime Joe": {
    background: "Slime Wall Background",
    hair: "Green Slime Hair",
    body: "Light Brown Farmer Potion",
    shirt: "Blue Slime Shirt",
    pants: "Red Jelly Pants",
    shoes: "Blue Jelly Shoes",
    tool: "Yellow Slime Puppet",
    wings: "Rainbow Wings",
    aura: "Butterfly Aura",
    eyes: "Fun Eyes",
    mouth: "Big Smile",
  },
  "Vampire Jim": {
    hair: "Basic Hair",
    hat: "Vampire Headwear",
    body: "Light Brown Farmer Potion",
    shirt: "Vampire Garments",
    pants: "Vampire Breeches",
    shoes: "Vampire Footwear",
    eyes: "Fun Eyes",
    mouth: "Big Smile",
  },
  "Skelly Joe": {
    background: "Scary Nights Background",
    hair: "Basic Hair",
    hat: "Skeleton Mask",
    body: "Beige Farmer Potion",
    suit: "Skeleton Costume",
    tool: "Hook and Chain",
    wings: "Sky Tearer Wings",
    aura: "Bat Aura",
  },
  "Frosty Jim": {
    hair: "Basic Hair",
    hat: "Frosty Earmuffs",
    body: "Beige Farmer Potion",
    shirt: "Frosty Jacket",
    pants: "Frosty Shorts",
    shoes: "Frosty Boots",
    eyes: "Fun Eyes",
    mouth: "Big Smile",
    aura: "Festive Lights Aura",
  },
  "Nutcracker Joe": {
    background: "Silent Night Background",
    hair: "Basic Hair",
    hat: "Nutcracker Hat",
    body: "Light Brown Farmer Potion",
    shirt: "Nutcracker Jacket",
    pants: "Nutcracker Pants",
    shoes: "Nutcracker Boots",
    wings: "Evergreen Cape",
    aura: "Festive Lights Aura",
  },
  gloomwick: {
    body: "Goblin Potion",
    hair: "Buzz Cut",
    suit: "Traveling Merchant Suit",
    wings: "Traveling Merchant Bag",
    hat: "Beetle Goggles",
    shoes: "Black Farmer Boots",
    background: "Goblin Retreat Background",
  },
};

if (Date.now() < new Date("2025-02-15T00:00:00.000Z").getTime()) {
  // For each NPC who doesn't have Goblin Potion, set their oensie to Love Heart Onesie
  for (const npc of Object.values(NPC_WEARABLES)) {
    if (npc.body !== "Goblin Potion") {
      npc.onesie = "Love Heart Onesie";
    }
  }
}

type AcknowledgedNPCs = Partial<Record<NPCName, number>>;
export function acknowledgedNPCs(): AcknowledgedNPCs {
  const item = localStorage.getItem("acknowledgedNPCs");

  if (!item) {
    return {};
  }

  return JSON.parse(item as any) as AcknowledgedNPCs;
}

export function acknowledgeNPC(npcName: NPCName) {
  const previous = acknowledgedNPCs();

  localStorage.setItem(
    "acknowledgedNPCs",
    JSON.stringify({
      ...previous,
      [npcName]: Date.now().toString(),
    }),
  );
}

export function isNPCAcknowledged(npcName: NPCName) {
  const acknowledged = acknowledgedNPCs();

  return acknowledged[npcName] != null;
}
