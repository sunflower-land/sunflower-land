/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Decimal } from "decimal.js-light";

import type {
  CropName,
  CropSeedName,
  GreenHouseCropName,
  GreenHouseCropSeedName,
} from "./crops";

import type { CollectibleName, CraftableName, Food } from "./craftables";
import type { ExperimentName } from "./experiments";
import type {
  UpgradedResourceName,
  CommodityName,
  MushroomName,
  ResourceName,
  ResourceTier,
  TreeName,
} from "./resources";
import type { LegacyBadgeName } from "./skills";
import type { PlayerBadge } from "./playerBadges";
import type { BuildingName } from "./buildings";
import type { GameEvent } from "../events";
import type { BumpkinItem, Equipped as BumpkinParts } from "./bumpkin";
import type { ConsumableName, CookableName } from "./consumables";
import type { ProcessedResource } from "./processedFood";
import type { BumpkinSkillName, BumpkinRevampSkillName } from "./bumpkinSkills";
import type { AchievementName } from "./achievements";
import type { DecorationName } from "./decorations";
import type {
  BeanName,
  ExoticCropName,
  GiantFruit,
  MutantCropName,
} from "./beans";
import type {
  FullMoonFruit,
  GreenHouseFruitName,
  GreenHouseFruitSeedName,
  PatchFruitName,
  PatchFruitSeedName,
} from "./fruits";
import type { BeachBountyTreasure, TreasureName } from "./treasure";
import type {
  GoblinBlacksmithItemName,
  GoblinPirateItemName,
  HeliosBlacksmithItem,
  MegaStoreCollectibleName,
  PlaceableLocation,
  PotionHouseItemName,
  PurchasableItems,
  SoldOutCollectibleName,
  TreasureCollectibleItem,
} from "./collectibles";
import type { TreasureToolName, WorkbenchToolName } from "./tools";
import type { ConversationName } from "./announcements";
import type { NPCName } from "lib/npcs";
import type {
  ChapterBanner,
  ChapterTicket,
  ChapterName,
  ChapterRaffleTicket,
} from "./chapters";
import type { Bud } from "./buds";
import type {
  CompostName,
  CropCompostName,
  FruitCompostName,
  GreenhouseCompostName,
  Worm,
} from "./composters";
import type { FarmActivityName } from "./farmActivity";
import type { MilestoneName } from "./milestones";
import type {
  AgedFishName,
  PrimeAgedFishName,
  FishName,
  FishingBait,
  MarineMarvelName,
  OldFishName,
} from "./fishing";
import type { MinigameName } from "./minigames";
import type {
  FlowerCrossBreedName,
  FlowerName,
  FlowerSeedName,
  MutantFlowerName,
} from "./flowers";
import type { FermentationProductName } from "./fermentationProducts";
import type { SpiceRackProductName } from "./spiceRackProducts";
import type { BeetleName } from "./beetles";
import type { ExpeditionItemName } from "./expeditionItems";
import type { CaveTile } from "./cavePatch";
import type { PickledCropName } from "./pickled";
import type { PaintColour, PaintName } from "./paint";
import { translate } from "lib/i18n/translate";
import { capitalize } from "lib/utils/capitalize";
import type { SpecialEvents } from "./specialEvents";
import type { TradeableName } from "../actions/sellMarketResource";
import type { MinigameCurrency } from "../events/minigames/purchaseMinigameItem";
import type {
  FactionShopCollectibleName,
  FactionShopFoodName,
} from "./factionShop";
import type { DiggingFormationName } from "./desert";
import type {
  BudNFTName,
  CollectionName,
  MarketplaceTradeableName,
} from "./marketplace";
import type { GameTransaction } from "./transactions";
import type { LevelRequirement } from "features/game/lib/level";
import type { CompetitionName, CompetitionProgress } from "./competitions";
import type { AnimalType } from "./animals";
import type { ChoreBoard } from "./choreBoard";
import type { DollName, RecipeCollectibleName, Recipes } from "../lib/crafting";

import type { ChapterCollectibleName, ChapterTierItemName } from "./megastore";
import type { TradeFood } from "../events/landExpansion/redeemTradeReward";
import type {
  CalendarEvent,
  CalendarEventName,
  SeasonalEventName,
} from "./calendar";
import type { Weather } from "./weather";
import type { ArchiveState, CodexRegistry } from "./archive";
import type { ReplicaName } from "./replicas";
import type { VipBundle } from "../lib/vipAccess";
import type { InGameTaskName } from "../events/landExpansion/completeSocialTask";
import type { TwitterPost, TwitterPostName } from "./social";
import type { NetworkName } from "../events/landExpansion/updateNetwork";
import type { RewardBoxes, RewardBoxName } from "./rewardBoxes";
import type {
  FloatingIslandGameName,
  FloatingIslandShop,
  FloatingShopItemName,
} from "./floatingIsland";
import type { LandBiomeName } from "features/island/biomes/biomes";
import type { MonumentName } from "./monuments";
import type { AOEItemName } from "../expansion/placeable/lib/collisionDetection";
import type { Coordinates } from "../expansion/components/MapPlacement";
import type { ClutterName } from "./clutter";
import type { PetName, PetResourceName, Pets } from "./pets";
import type { RockName } from "./resources";
import type { PetShopItemName } from "./petShop";
import type { Buff, BuffName } from "./buffs";
import type {
  CrustaceanChum,
  CrustaceanName,
  WaterTrapName,
} from "./crustaceans";
import type { SaltFarm } from "./salt";
import type { AgingShed } from "../lib/agingShed";
import type { SculptureName } from "./saltSculpture";

export type CraftingQueueItem = {
  id: string;
  readyAt: number;
  /**
   * Absolute anchor: this craft began at this instant because the Crafting Box was
   * free when it was queued. ABSENT means CHAINED — its start IS the derived time
   * the box next frees up, which is what lets a boost placed mid-queue pull every
   * queued craft forward (see `resolveCraftingQueueTimings`). Legacy items, queued
   * before the speed-rate model, always carry one.
   */
  startedAt?: number;
  /**
   * The craft's un-boosted duration with PERMANENT boosts (Sol & Luna, Architect
   * Ruler) already folded in. Present only on crafts queued under the speed-rate
   * model; its absence selects the legacy baked timing, so the read path keys off
   * this marker — matching every other activity.
   *
   * Zero means a Fox Shrine instant proc: no work to do, so it is ready at its own
   * anchor and never occupies the box.
   */
  baseDurationMs?: number;
} & (
  | {
      type: "collectible";
      name: RecipeCollectibleName;
    }
  | {
      type: "wearable";
      name: BumpkinItem;
    }
);

export type Reward = {
  coins?: number;
  sfl?: Decimal;
  items?: {
    name: InventoryItemName;
    amount: number;
  }[];
};

export type FertiliserName = "Rapid Growth";

export const FERTILISERS: Record<FertiliserName, { description: string }> = {
  "Rapid Growth": {
    description: translate("description.rapid.growth"),
  },
};

export type CropFertiliser = {
  name: CropCompostName;
  fertilisedAt: number;
};

export type FruitFertiliser = {
  name: FruitCompostName;
  fertilisedAt: number;
};

export type GreenhouseFertiliser = {
  name: GreenhouseCompostName;
  fertilisedAt: number;
};

export type FieldItem = {
  name: CropName;
  // Epoch time in milliseconds
  plantedAt: number;
  multiplier?: number;
  reward?: Omit<Reward, "sfl">;
  fertiliser?: CropFertiliser;
};

export type EasterEgg =
  | "Red Egg"
  | "Orange Egg"
  | "Green Egg"
  | "Blue Egg"
  | "Pink Egg"
  | "Purple Egg"
  | "Yellow Egg";

export const EASTER_EGG: Record<EasterEgg, { description: string }> = {
  "Red Egg": {
    description: translate("description.red.egg"),
  },
  "Orange Egg": {
    description: translate("description.orange.egg"),
  },
  "Green Egg": {
    description: translate("description.green.egg"),
  },
  "Blue Egg": {
    description: translate("description.blue.egg"),
  },
  "Pink Egg": {
    description: translate("description.pink.egg"),
  },
  "Purple Egg": {
    description: translate("description.purple.egg"),
  },
  "Yellow Egg": {
    description: translate("description.yellow.egg"),
  },
};

export const EASTER_EGGS: EasterEgg[] = [
  "Blue Egg",
  "Green Egg",
  "Orange Egg",
  "Pink Egg",
  "Purple Egg",
  "Red Egg",
  "Yellow Egg",
];

export type EasterEventItemName = "Easter Bunny" | "Pablo The Bunny";

export type MOMEventItem = "Engine Core";

export type FactionEmblem =
  | "Goblin Emblem"
  | "Bumpkin Emblem"
  | "Sunflorian Emblem"
  | "Nightshade Emblem";

export type MutantChicken =
  | "Speed Chicken"
  | "Rich Chicken"
  | "Fat Chicken"
  | "Ayam Cemani"
  | "El Pollo Veloz"
  | "Banana Chicken"
  | "Crim Peckster"
  | "Knight Chicken"
  | "Pharaoh Chicken"
  | "Alien Chicken"
  | "Summer Chicken"
  | "Love Chicken"
  | "Janitor Chicken"
  | "Sleepy Chicken"
  | "Squid Chicken"
  | "Flamingo Chicken"
  | "Ascended Chicken"
  | "Mushroom Chicken";

export type MutantCow =
  | "Mootant"
  | "Frozen Cow"
  | "Dr Cow"
  | "Baby Cow"
  | "Astronaut Cow"
  | "Mermaid Cow"
  | "Spa Cow"
  | "Ascended Cow"
  | "Ladybug Cow";

export type MutantSheep =
  | "Toxic Tuft"
  | "Frozen Sheep"
  | "Nurse Sheep"
  | "Baby Sheep"
  | "Astronaut Sheep"
  | "Mermaid Sheep"
  | "Spa Sheep"
  | "Ascended Sheep"
  | "Beetle Sheep";

export type MutantAnimal = MutantChicken | MutantCow | MutantSheep;

export const BB_TO_GEM_RATIO = 20;

export type Coupons =
  | "Gold Pass"
  | "Trading Ticket"
  | "War Bond"
  | "Jack-o-lantern"
  | "Golden Crop"
  | "Beta Pass"
  | "Red Envelope"
  | "Love Letter"
  | "Block Buck"
  | "Gem"
  | "Sunflower Supporter"
  | "Potion Ticket"
  | "Bud Ticket"
  | "Skill Reset Ticket"
  | "Bud Seedling"
  | "Community Coin"
  | "Arcade Token"
  | "Farmhand Coupon"
  | "Farmhand"
  | "Prize Ticket"
  | "Mark"
  | "Trade Point"
  | "Love Charm"
  | "Archive Ticket"
  | "Easter Token 2025"
  | "Easter Ticket 2025"
  | "Colors Token 2025"
  | "Colors Ticket 2025"
  | "Halloween Token 2025"
  | "Halloween Ticket 2025"
  | "Holiday Token 2025"
  | "Holiday Ticket 2025"
  | "April Fools Token 2026"
  | "April Fools Ticket 2026"
  | "Colors Token 2026"
  | "Colors Ticket 2026"
  | "Halloween Token 2026"
  | "Halloween Ticket 2026"
  | "Holiday Token 2026"
  | "Holiday Ticket 2026"
  | "Cheer"
  | "CluckCoin"
  | Keys
  | ChapterTicket
  | ChapterRaffleTicket
  | FactionEmblem;

export type Keys = "Treasure Key" | "Rare Key" | "Luxury Key";

export const COUPONS: Record<Coupons, { description: string }> = {
  Gem: {
    description: translate("description.gem"),
  },
  "Gold Pass": {
    description: translate("description.gold.pass"),
  },
  "Trading Ticket": {
    description: translate("description.trading.ticket"),
  },
  "War Bond": {
    description: translate("description.war.bond"),
  },
  "Jack-o-lantern": {
    description: translate("description.jack.o.lantern"),
  },
  "Golden Crop": {
    description: translate("description.golden.crop"),
  },
  "Beta Pass": {
    description: translate("description.beta.pass"),
  },
  "Red Envelope": {
    description: translate("description.red.envelope"),
  },
  "Love Letter": {
    description: translate("description.love.letter"),
  },
  "Block Buck": {
    description: translate("description.block.buck"),
  },
  "Solar Flare Ticket": {
    description: translate("description.solar.flare.ticket"),
  },
  "Dawn Breaker Ticket": {
    description: translate("description.dawn.breaker.ticket"),
  },
  "Crow Feather": {
    description: translate("description.crow.feather"),
  },
  "Sunflower Supporter": {
    description: translate("description.sunflower.supporter"),
  },
  "Potion Ticket": {
    description: translate("description.potion.ticket"),
  },
  "Bud Ticket": {
    description: translate("description.bud.ticket"),
  },
  "Skill Reset Ticket": {
    description: translate("description.skillResetTicket"),
  },
  "Bud Seedling": {
    description: translate("description.bud.seedling"),
  },
  "Mermaid Scale": {
    description: translate("description.mermaid.scale"),
  },
  "Community Coin": {
    description: translate("description.community.coin"),
  },
  "Arcade Token": {
    description: translate("description.arcade.coin"),
  },
  "Farmhand Coupon": {
    description: translate("description.farmhand.coupon"),
  },
  Farmhand: {
    description: translate("description.farmhand"),
  },
  "Tulip Bulb": {
    description: translate("description.tulip.bulb"),
  },
  "Treasure Key": {
    description: translate("description.treasure.key"),
  },
  "Luxury Key": {
    description: translate("description.luxury.key"),
  },
  "Rare Key": {
    description: translate("description.rare.key"),
  },
  "Prize Ticket": {
    description: translate("description.prizeTicket"),
  },
  Scroll: {
    description: translate("description.scroll"),
  },
  "Amber Fossil": {
    description: translate("description.amberFossil"),
  },
  "Goblin Emblem": {
    description: translate("description.goblin.emblem"),
  },
  "Bumpkin Emblem": {
    description: translate("description.bumpkin.emblem"),
  },
  "Sunflorian Emblem": {
    description: translate("description.sunflorian.emblem"),
  },
  "Nightshade Emblem": {
    description: translate("description.nightshade.emblem"),
  },
  Mark: {
    description: translate("description.faction.mark"),
  },
  Horseshoe: {
    description: translate("description.horseshoe"),
  },
  "Trade Point": {
    description: translate("description.trade.points"),
  },
  Timeshard: {
    description: "",
  },
  "Archive Ticket": {
    description: translate("description.archiveTicket"),
  },
  "Love Charm": {
    description: translate("description.love.charm"),
  },
  "Easter Token 2025": {
    description: "",
  },
  "Easter Ticket 2025": {
    description: "",
  },
  Geniseed: {
    description: translate("description.geniseed"),
  },
  "Colors Token 2025": {
    description: translate("description.colorToken2025"),
  },
  "Colors Ticket 2025": {
    description: translate("description.colorTicket2025"),
  },
  Bracelet: { description: "" },
  Cheer: { description: translate("description.cheer") },
  CluckCoin: { description: translate("description.cluck.coin") },
  "Pet Cookie": { description: translate("description.petCookie") },
  Floater: { description: "Collected during the Crabs and Traps." },
  "Paw Prints Raffle Ticket": {
    description: translate("description.pawPrintsRaffleTicket"),
  },
  "Crabs and Traps Raffle Ticket": {
    description: translate("description.crabsAndTrapsRaffleTicket"),
  },
  "Halloween Token 2025": {
    description: translate("description.halloweenToken2025"),
  },
  "Halloween Ticket 2025": {
    description: translate("description.halloweenTicket2025"),
  },
  "Holiday Token 2025": {
    description: translate("description.holidayToken2025"),
  },
  "Holiday Ticket 2025": {
    description: translate("description.holidayTicket2025"),
  },
  "April Fools Token 2026": {
    description: translate("description.aprilFoolsToken2026"),
  },
  "April Fools Ticket 2026": {
    description: translate("description.aprilFoolsTicket2026"),
  },
  "Salt Rock": { description: "Collected during the Salt Awakening." },
  "Salt Awakening Raffle Ticket": {
    description: "A raffle ticket for the Salt Awakening chapter.",
  },
  "Shiny Feather": { description: translate("description.shinyFeather") },
  "Ascension Age Raffle Ticket": {
    description: translate("description.ascensionAgeRaffleTicket"),
  },
  "Duende Cap": { description: translate("description.duendeCap") },
  "Cave Dwellers Raffle Ticket": {
    description: translate("description.caveDwellersRaffleTicket"),
  },
  "Colors Token 2026": {
    description: translate("description.colorsToken2026"),
  },
  "Colors Ticket 2026": {
    description: translate("description.colorsTicket2026"),
  },
  "Halloween Token 2026": {
    description: translate("description.halloweenToken2025"),
  },
  "Halloween Ticket 2026": {
    description: translate("description.halloweenTicket2025"),
  },
  "Holiday Token 2026": {
    description: translate("description.holidayToken2026"),
  },
  "Holiday Ticket 2026": {
    description: translate("description.holidayTicket2026"),
  },
};

export type Purchase = {
  id: string;
  usd: number;
  purchasedAt: number;
  method: "MATIC" | "XSOLLA";
};

export type Points = "Human War Point" | "Goblin War Point";

export type WarBanner = "Human War Banner" | "Goblin War Banner";

export type FactionBanner =
  | "Sunflorian Faction Banner"
  | "Bumpkin Faction Banner"
  | "Goblin Faction Banner"
  | "Nightshade Faction Banner";

export type GoldenCropEventItem = "Golden Crop";

export type Skills = Partial<
  Record<BumpkinSkillName, number> & Record<BumpkinRevampSkillName, number>
>;

export type Bumpkin = {
  id: number;
  equipped: BumpkinParts;
  tokenUri: string;
  experience: number;
  skills: Skills;
  achievements?: Partial<Record<AchievementName, number>>;
  activity?: Partial<Record<FarmActivityName, number>>;
  previousFreeSkillResetAt?: number;
  previousPowerUseAt?: Partial<Record<BumpkinRevampSkillName, number>>;
  paidSkillResets?: number;
  coordinates?: Coordinates;
  location?: Exclude<PlaceableLocation, "petHouse">;
  flipped?: boolean;
};

export type SpecialEvent = "Chef Apron" | "Chef Hat";
export type WarItems =
  | "Sunflower Amulet"
  | "Carrot Amulet"
  | "Beetroot Amulet"
  | "Green Amulet"
  | "Warrior Helmet"
  | "Warrior Pants";

export type LoveAnimalItem = "Petting Hand" | "Brush" | "Music Box";

type Bounty = {
  id: string;
  name: InventoryItemName;
  coins?: number;
  items?: Partial<Record<InventoryItemName, number>>;
};

type AnimalCoinBounty = Bounty & {
  name: AnimalType;
  level: number;
  coins: number;
};

type AnimalTicketBounty = Bounty & {
  name: AnimalType;
  level: number;
  items: Partial<Record<ChapterTicket, number>>;
};

type AnimalGemBounty = Bounty & {
  name: AnimalType;
  level: number;
  items: { Gem: number };
};

export type AnimalBounty =
  | AnimalCoinBounty
  | AnimalTicketBounty
  | AnimalGemBounty;

export type FlowerBounty = Bounty & {
  name: FlowerName;
};

export type ObsidianBounty = Bounty & {
  name: "Obsidian";
  sfl?: number;
};

export type FishBounty = Bounty & {
  name: FishName;
};

export type CrustaceanBounty = Bounty & {
  name: CrustaceanName;
};

export type DollBounty = Bounty & {
  name: DollName;
};

export type GiantFruitBounty = Bounty & {
  name: GiantFruit;
};

export type ExoticBounty = Bounty & {
  name:
    | ExoticCropName
    | BeachBountyTreasure
    | FullMoonFruit
    | RecipeCraftableName;
};

export type MarkBounty = Bounty & {
  name: "Mark";
  quantity: number;
};

export type BountyRequest =
  | AnimalBounty
  | FlowerBounty
  | ObsidianBounty
  | FishBounty
  | ExoticBounty
  | MarkBounty
  | DollBounty
  | GiantFruitBounty
  | CrustaceanBounty;

export type Bounties = {
  requests: BountyRequest[];
  completed: { id: string; soldAt: number }[];
  bonusClaimedAt?: number;
};

export type InventoryItemName =
  | AnimalResource
  | CropName
  | CropSeedName
  | BeanName
  | MutantCropName
  | PatchFruitName
  | PatchFruitSeedName
  | FlowerSeedName
  | GreenHouseFruitSeedName
  | GreenHouseFruitName
  | GreenHouseCropName
  | GreenHouseCropSeedName
  | CraftableName
  | CommodityName
  | ResourceName
  | UpgradedResourceName
  | LegacyBadgeName
  | EasterEgg
  | EasterEventItemName
  | Food
  | MOMEventItem
  | MutantAnimal
  | Coupons
  | Points
  | WarItems
  | SpecialEvent
  | BuildingName
  | FertiliserName
  | WarBanner
  | ConsumableName
  | ProcessedResource
  | DecorationName
  | GoldenCropEventItem
  | TreasureName
  | HeliosBlacksmithItem
  | SoldOutCollectibleName
  | GoblinBlacksmithItemName
  | GoblinPirateItemName
  | PurchasableItems
  | TreasureToolName
  | TreasureCollectibleItem
  | LanternName
  | ExoticCropName
  | PotionHouseItemName
  | "Basic Land"
  | FishingBait
  | CompostName
  | FishName
  | AgedFishName
  | PrimeAgedFishName
  | MarineMarvelName
  | OldFishName
  | FlowerName
  | MegaStoreCollectibleName
  | FactionBanner
  | WorkbenchToolName
  | FactionShopCollectibleName
  | FactionShopFoodName
  | MutantFlowerName
  | AnimalFoodName
  | AnimalMedicineName
  | LoveAnimalItem
  | BedName
  | RecipeCraftableName
  | ChapterCollectibleName
  | TradeFood
  | ChapterBanner
  | "Creator Banner"
  | RewardBoxName
  | LandBiomeName
  | MonumentName
  | DollName
  | ClutterName
  | PetName
  | PetResourceName
  | PetShopItemName
  | CrustaceanName
  | ChapterRaffleTicket
  | PickledCropName
  | FermentationProductName
  | SpiceRackProductName
  | BeetleName
  | PaintName
  | ExpeditionItemName
  | ReplicaName;

export type Inventory = Partial<Record<InventoryItemName, Decimal>>;

export type Wardrobe = Partial<Record<BumpkinItem, number>>;

export type Fields = Record<number, FieldItem>;

export type Chicken = {
  fedAt?: number;
  multiplier: number;
  reward?: Reward;
  coordinates?: { x: number; y: number };
};

export type StockExpiry = Partial<Record<InventoryItemName, string>>;

type PastAction = GameEvent & {
  createdAt: Date;
};

export type WarCollectionOffer = {
  warBonds: number;
  startAt: string;
  endAt: string;
  ingredients: {
    name: InventoryItemName;
    amount: number;
  }[];
};

export type Wood = {
  choppedAt: number;
  seed?: number;
  reward?: Omit<Reward, "sfl">;
  criticalHit?: CriticalHit;
  amount?: number;
  /**
   * The work (ms) from the start timestamp to ready, with permanent boosts
   * folded in; temporary boosts apply live as speed windows (`computeReadyAt`).
   * A record with no marker reads as the raw base duration.
   */
  baseDurationMs?: number;
};

export type CriticalHitName =
  | InventoryItemName
  | BumpkinRevampSkillName
  | BumpkinItem
  | "Native"
  | "VIP Access";

export type CriticalHit = Partial<Record<CriticalHitName, number>>;

export type PlantedCrop = {
  id?: string;
  name: CropName;
  plantedAt: number;
  criticalHit?: CriticalHit;
  reward?: Omit<Reward, "sfl">;
  amount?: number;
  boostedTime?: number;
  /**
   * The work (ms) from the start timestamp to ready, with permanent boosts
   * folded in; temporary boosts apply live as speed windows (`computeReadyAt`).
   * A record with no marker reads as the raw base duration.
   */
  baseDurationMs?: number;
  /**
   * When this crop or rock's current cycle began (planted / mined). Unlike the
   * start timestamp, nothing re-anchors it (landscaping lifts, Instant Growth),
   * so the yield AOEs can tell whether a tile already paid out during this
   * cycle. Missing on records from before it existed; see `aoe.ts`.
   */
  cycleStartedAt?: number;
};

export type PlantedFruit = {
  name: PatchFruitName;
  plantedAt: number;
  harvestsLeft: number;
  harvestedAt: number;
  criticalHit?: CriticalHit;
  amount?: number;
  /**
   * Display-only (readiness ignores it): WORK (ms) banked when the patch was
   * lifted mid-grow/replenish (windowed fruit freeze accrued WORK, not
   * wall-clock progress, while the patch sits in inventory). Already subtracted
   * from `baseDurationMs`, so the bar folds it back into its total.
   * Replaced when a new phase begins (harvest → replenish); absent when the
   * phase was never lifted.
   */
  boostedTime?: number;
  /**
   * The work (ms) from the start timestamp to ready, with permanent boosts
   * folded in; temporary boosts apply live as speed windows (`computeReadyAt`).
   * A record with no marker reads as the raw base duration.
   */
  baseDurationMs?: number;
};

type OptionalCoordinates = {
  x?: number;
  y?: number;
  /**
   * Sub-tile pixel offset for rendering only, expressed as integer source
   * pixels (range -8..8). One unit = one source pixel = PIXEL_SCALE screen
   * pixels. Set by the pixel-perfect placement feature. Collision/AOE/
   * adjacency logic ignores these and reads the integer x/y above.
   */
  oX?: number;
  oY?: number;
};

export type Tree = {
  wood: Wood;
  createdAt?: number;
  removedAt?: number;
  tier?: ResourceTier;
  name?: TreeName;
  multiplier?: number;
} & OptionalCoordinates;

export type Stone = {
  minedAt: number;
  criticalHit?: CriticalHit;
  amount?: number;
  boostedTime?: number;
  /**
   * The work (ms) from the start timestamp to ready, with permanent boosts
   * folded in; temporary boosts apply live as speed windows (`computeReadyAt`).
   * A record with no marker reads as the raw base duration.
   */
  baseDurationMs?: number;
  /**
   * When this crop or rock's current cycle began (planted / mined). Unlike the
   * start timestamp, nothing re-anchors it (landscaping lifts, Instant Growth),
   * so the yield AOEs can tell whether a tile already paid out during this
   * cycle. Missing on records from before it existed; see `aoe.ts`.
   */
  cycleStartedAt?: number;
};

export type FiniteResource = {
  minesLeft: number;
} & Rock;

export type Rock = {
  stone: Stone;
  createdAt?: number;
  removedAt?: number;
  tier?: ResourceTier;
  name?: RockName;
  multiplier?: number;
} & OptionalCoordinates;

export type Oil = {
  drilledAt: number;
  /**
   * The work (ms) from the start timestamp to ready, with permanent boosts
   * folded in; temporary boosts apply live as speed windows (`computeReadyAt`).
   * A record with no marker reads as the raw base duration.
   */
  baseDurationMs?: number;
};

export type OilReserve = {
  oil: Oil;
  drilled: number;
  createdAt: number;
  removedAt?: number;
} & OptionalCoordinates;

export type CropPlot = {
  crop?: PlantedCrop;
  fertiliser?: CropFertiliser;
  amount?: number;
  createdAt: number;
  beeSwarm?: {
    count: number;
    swarmActivatedAt: number;
  };
  removedAt?: number;
} & OptionalCoordinates;

export type GreenhousePlant = {
  name: GreenHouseCropName | GreenHouseFruitName;
  plantedAt: number;
  criticalHit?: CriticalHit;
  amount?: number;
  /**
   * Display-only (readiness ignores it): WORK (ms) banked when the Greenhouse
   * building was moved mid-grow (windowed plants freeze accrued WORK, not
   * wall-clock progress, while the building sits in inventory). Already
   * subtracted from `baseDurationMs`, so the bar folds it back into its total.
   */
  boostedTime?: number;
  /**
   * The work (ms) from the start timestamp to ready, with permanent boosts
   * folded in; temporary boosts apply live as speed windows (`computeReadyAt`).
   * A record with no marker reads as the raw base duration.
   */
  baseDurationMs?: number;
};

export type GreenhousePot = {
  plant?: GreenhousePlant;
  fertiliser?: GreenhouseFertiliser;
};

export type FruitPatch = {
  fruit?: PlantedFruit;
  createdAt: number;
  fertiliser?: FruitFertiliser;
  removedAt?: number;
} & OptionalCoordinates;

export type BuildingProduct = {
  name: CookableName | ProcessedResource;
  /**
   * Stable identity for the queue entry. Recipes used to be addressed by their
   * `readyAt`, which stops working once that value is derived live from the boost
   * windows (see `cookingReadiness`). Absent on recipes queued before this existed —
   * callers fall back to matching on `readyAt` for those.
   */
  id?: string;
  readyAt: number;
  /**
   * @deprecated Use per-item quantity fields instead.
   */
  amount?: number;
  boost?: Partial<Record<InventoryItemName, number>>;
  // The rank of a skill applied when the recipe was cooked, so per-rank effects
  // (e.g. Double Nom's +food) collect at the rank paid for. Legacy recipes store
  // `true` (treated as rank 1); new recipes store the numeric rank.
  skills?: Partial<Record<BumpkinRevampSkillName, boolean | number>>;
  timeRemaining?: number;
  startedAt?: number;
  /**
   * The recipe's un-boosted cook time with PERMANENT boosts (wearables, Desert
   * Gnome, Fast Feasts/Frosted Cakes, building oil) already folded in. Present only
   * on recipes queued under the speed-rate model; its absence selects the legacy
   * baked timing, so the read path keys off this marker — matching every other
   * activity.
   */
  baseDurationMs?: number;
  /**
   * The building-oil boost (e.g. 0.4 = 40%) snapshotted when the recipe was queued
   * on a clock-drain building. Presence = the recipe draws oil LAZILY from the tank
   * while it cooks, at a speed of `1 / (1 - oilBoost)`. Absent on recipes whose oil
   * was deducted up front and baked into their duration.
   */
  oilBoost?: number;
  /**
   * Oil the recipe burns per day of cooking work, snapshotted with `oilBoost`: the
   * building's daily rate scaled up by any permanent cut to its duration, so the
   * dish costs the same oil as a recipe whose oil is deducted up front.
   */
  oilRate?: number;
  requirements?: Inventory;
};

export type BuildingProduce = {
  items: Partial<Record<InventoryItemName, number>>;
  startedAt: number;
  readyAt: number;
};

export type Cancelled = Partial<{
  [key in InventoryItemName]: {
    cancelledAt: number;
  };
}>;

export type PlacedItem = {
  id: string;
  /**
   * Tile coordinates of the placed item. x/y are integer tiles.
   * oX/oY are optional integer source-pixel offsets (range -8..8) used for
   * rendering only — pixel-perfect placement. Collision/AOE/adjacency ignore
   * them and read the integer x/y.
   */
  coordinates?: { x: number; y: number; oX?: number; oY?: number };
  readyAt?: number;
  createdAt?: number;
  removedAt?: number;
  cancelled?: Cancelled;
  crafting?: BuildingProduct[];
  processing?: BuildingProduct[];
  /**
   * Oil in the building's tank. On a clock-drain cooking building (`oilSettledAt`
   * set) this is the level at `oilSettledAt` — a ledger, not the live level, which
   * is derived (see `getCookingOilAt`).
   */
  oil?: number;
  /**
   * The instant `oil` was last settled. Presence = the building burns oil by the
   * clock while it cooks (cooking oil as a speed boost) rather than deducting it
   * per recipe when queued.
   */
  oilSettledAt?: number;
  flipped?: boolean;
  /**
   * Weather-protection collectible (e.g. Tornado Pinwheel) consumed by its
   * calendar event. Stays placed/owned but grants no protection until renewed.
   */
  used?: boolean;
  /**
   * Extra active time (ms) bought on top of a temporary collectible's base
   * cooldown via `collectible.extended`. Banked on the placement rather than
   * shifting `createdAt`, so the boost window simply runs longer instead of
   * losing the time already served. Cleared when the placement is renewed.
   */
  extendedMs?: number;
  /**
   * When a season Guardian or a weather item was last placed, so its effect
   * only covers the time it was actually out — see `syncGuardianPlacements`.
   * Absent on one placed before this was tracked (counts as placed since 0).
   */
  placedAt?: number;
  /**
   * Weather item: the end of the event this copy was used on. It covers that
   * event and greys out once it ends, until renewed — see `weatherItemCover`.
   * Absent while unused; the client derives it until the server stores it.
   */
  usedUntil?: number;
  /** Collectible painted with this colour (see `collectible.painted`). */
  paint?: PaintColour;
  /**
   * Weather item: matching events that ended by this time are settled — the
   * copy wasn't used on them (a Guardian covered them). Stored on load, so the
   * decision survives the Guardian's history being pruned.
   */
  weatherCheckedUntil?: number;
};

export type ShakeItem = PlacedItem & { shakenAt?: number };
export type PlacedLamp = PlacedItem & { rubbedCount?: number };

// Support custom types for collectibles
type CustomCollectibles = {
  "Maneki Neko": ShakeItem[];
  "Festive Tree": ShakeItem[];
  "Genie Lamp": PlacedLamp[];
};

// Mapping to determine which type should be used for a placed collectible
type PlacedTypes<Name extends CollectibleName> = {
  [key in Name]: key extends keyof CustomCollectibles
    ? CustomCollectibles[key]
    : PlacedItem[];
};

export type Collectibles = Partial<PlacedTypes<CollectibleName>>;

export type CompostBuilding = PlacedItem & {
  producing?: BuildingProduce;
  requires?: Partial<Record<InventoryItemName, number>>;
  boost?: Partial<Record<InventoryItemName, number>>;
};

export type CropMachineQueueItem = {
  crop: CropName;
  seeds: number;
  growTimeRemaining: number;
  totalGrowTime: number;
  startTime?: number;
  growsUntil?: number;
  readyAt?: number;
  criticalHit?: CriticalHit;
  amount?: number;
  pausedTimeRemaining?: number;
  /**
   * Remaining WORK (permanent-boosted ms, temporary boosts excluded) as of the
   * machine's `oilSettledAt`. Presence = this pack is windowed (speed-rate model):
   * its timing derives from `resolveCropMachine` and the stored
   * `startTime`/`growsUntil`/`readyAt`/`growTimeRemaining` become refreshed
   * caches. Deleted when the pack completes, at which point `readyAt` becomes
   * immutable history. Permanent per-pack marker — read paths key off it, so a
   * legacy-shaped pack (unset) still uses the old timing.
   */
  baseDurationMs?: number;
};

export type CropMachineBuilding = PlacedItem & {
  queue?: CropMachineQueueItem[];
  unallocatedOilTime?: number;
  /**
   * Presence = this MACHINE is windowed (speed-rate model). The tank is
   * machine-wide, so the fuel ledger's discriminator is too: when set,
   * `unallocatedOilTime` means the WHOLE tank — wall-clock ms of unburned fuel,
   * with no per-pack earmarks — as of this instant, and every windowed pack's
   * `baseDurationMs` is its remaining work as of this instant. Advanced by
   * `settleCropMachine` on every crop-machine event. On a legacy machine
   * (unset), `unallocatedOilTime` keeps its original meaning: oil-work not yet
   * earmarked to a pack by `updateCropMachine`.
   */
  oilSettledAt?: number;
};

type CustomBuildings = {
  "Compost Bin": CompostBuilding[];
  "Turbo Composter": CompostBuilding[];
  "Premium Composter": CompostBuilding[];
  "Crop Machine": CropMachineBuilding[];
};

type PlacedBuildings<Name extends BuildingName> = {
  [key in Name]: key extends keyof CustomBuildings
    ? CustomBuildings[key]
    : PlacedItem[];
};

export type Buildings = Partial<PlacedBuildings<BuildingName>>;

/**
 * A single restorable position within a {@link SavedLayout}. Mirrors the
 * coordinate shape used by placed items (integer tile x/y + optional render
 * offsets oX/oY).
 */
export type LayoutCoordinates = {
  x: number;
  y: number;
  oX?: number;
  oY?: number;
};

/**
 * A placed collectible/building reduced to what a layout restores: which item
 * (`id`), where (`coordinates`) and its orientation (`flipped`). Derived from
 * {@link PlacedItem} so it stays in step with the source shape, without the
 * per-item state (crafting, readyAt, oil, …) a layout doesn't need.
 */
export type LayoutPlacement = Pick<PlacedItem, "id" | "flipped"> & {
  coordinates: LayoutCoordinates;
};

/**
 * A restorable position for a placeable that is keyed by id rather than by
 * name and can also be flipped (the player's Bumpkin, FarmHands, Buds and Pet
 * NFTs).
 */
export type LayoutFlippablePlacement = LayoutCoordinates & {
  flipped?: boolean;
};

/**
 * A named snapshot of the player's farm arrangement (`location: "farm"`).
 * Items are keyed by `id` so applying a layout repositions the player's
 * existing items. Collectibles/buildings mirror the live `name -> PlacedItem[]`
 * buckets (capturing `flipped`); resources mirror the live `Record<id, {...}>`
 * buckets whose coordinates live as top-level x/y. Stored server-side in the
 * `layouts` collection; created/applied via the layout effects
 * (actions/layoutEffects.ts).
 */
export type SavedLayout = {
  /**
   * Stable server-assigned id (uuid). Layouts are addressed by id on the
   * wire — array indices would race across async effect round-trips.
   */
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  collectibles: Partial<Record<CollectibleName, LayoutPlacement[]>>;
  buildings: Partial<Record<BuildingName, LayoutPlacement[]>>;
  resources: {
    trees: Record<string, LayoutCoordinates>;
    stones: Record<string, LayoutCoordinates>;
    gold: Record<string, LayoutCoordinates>;
    iron: Record<string, LayoutCoordinates>;
    crimstones: Record<string, LayoutCoordinates>;
    sunstones: Record<string, LayoutCoordinates>;
    ascensionCrystals: Record<string, LayoutCoordinates>;
    oilReserves: Record<string, LayoutCoordinates>;
    crops: Record<string, LayoutCoordinates>;
    fruitPatches: Record<string, LayoutCoordinates>;
    beehives: Record<string, LayoutCoordinates>;
    flowerBeds: Record<string, LayoutCoordinates>;
    lavaPits: Record<string, LayoutCoordinates>;
  };
  /** Placed Buds, keyed by bud id. Farm-placed only. */
  buds?: Record<string, LayoutFlippablePlacement>;
  /** Placed Pet NFTs, keyed by pet nft id. Farm-placed only. */
  petNFTs?: Record<string, LayoutFlippablePlacement>;
  /** Placed FarmHands (extra bumpkins), keyed by id. Farm-placed only. */
  farmHands?: Record<string, LayoutFlippablePlacement>;
  /** The player's own Bumpkin (single). Present only when placed on the farm. */
  bumpkin?: LayoutFlippablePlacement;
  /**
   * Land extent at save time, so a preview can size itself to the land and draw
   * the right biome art even after the farm later expands or ascends.
   */
  land?: {
    /** Land expansion count (`inventory["Basic Land"]`) — picks the image level. */
    expansions: number;
    /** Island/biome — resolves the land sprite via `getCurrentBiome`. */
    island: GameState["island"];
  };
};

/**
 * Maximum number of saved layouts a player can keep. The live farm is the
 * working arrangement, not a saved layout — these slots are separate from it.
 */
export const MAX_SAVED_LAYOUTS = 3;
/** Maximum character length of a saved layout name. */
export const MAX_LAYOUT_NAME_LENGTH = 30;

export type ExpansionConstruction = {
  createdAt: number;
  readyAt: number;
};

export interface ExpansionRequirements {
  resources: Partial<Record<InventoryItemName, number>>;
  coins?: number;
  seconds: number;
  bumpkinLevel: LevelRequirement;
}

export type Airdrop = {
  id: string;
  createdAt: number;
  items: Partial<Record<InventoryItemName, number>>;
  wearables: Partial<Record<BumpkinItem, number>>;
  sfl: number;
  coins: number;
  xp?: number;
  buff?: BuffName;
  message?: string;
  coordinates?: Coordinates;
  factionPoints?: number;
  vipDays?: number;
  recipes?: RecipeCollectibleName[];
};

// Mystery Prize reveals
export type Reveal = {
  revealedAt: number;
  id: string;
};

export type TreasureHole = {
  dugAt: number;
  discovered: InventoryItemName | null;
};

export type AuctionNFT = "Pet";

export type Bid = {
  auctionId: string;
  sfl: number;
  ingredients: Partial<Record<InventoryItemName, number>>;
  biddedAt: number;
  tickets: number;
  // Set when placing the bid incremented "FLOWER Spent" - bids placed
  // before that tracking existed must not decrement it on cancel/refund
  flowerSpentTracked?: boolean;
} & (
  | {
      type: "collectible";
      collectible: InventoryItemName;
    }
  | {
      type: "wearable";
      wearable: BumpkinItem;
    }
  | {
      type: "nft";
      nft: AuctionNFT;
    }
);
export type Minted = Partial<
  Record<
    ChapterName,
    Record<InventoryItemName | BumpkinItem | AuctionNFT, number>
  >
>;

export type MazeAttempts = Partial<Record<SeasonWeek, MazeMetadata>>;

export type WitchesEve = {
  weeklyLostCrowCount: number;
  maze: MazeAttempts;
};

export type FlowerShop = {
  week: number;
  weeklyFlower: FlowerName;
  tradedFlowerShop?: boolean;
};

export type FarmHand = {
  equipped: BumpkinParts;
  coordinates?: Coordinates;
  location?: "farm" | "home" | "interior" | "level_one";
  flipped?: boolean;
};

export type Mushroom = {
  name: MushroomName;
  x: number;
  y: number;
};

export type DugHole = {
  x: number;
  y: number;
  dugAt: number;
  items: Partial<Record<InventoryItemName, number>>;
  tool: "Sand Shovel" | "Sand Drill";
};

export type StreakReward = {
  count: number;
  collectedAt: number;
  totalClaimed: number;
};

export type Desert = {
  digging: {
    extraDigs?: number;
    patterns: DiggingFormationName[];
    completedPatterns?: DiggingFormationName[];
    grid: (DugHole | DugHole[])[];
    streak?: StreakReward;
  };
};

export type Mushrooms = {
  spawnedAt: number;
  mushrooms: Record<string, Mushroom>;
};

export type NPCDialogue = {
  id: string;
  from: "aunt" | "bumpkin" | "betty" | "bruce";
};

export type LanternName =
  | "Luminous Lantern"
  | "Radiance Lantern"
  | "Aurora Lantern"
  | "Ocean Lantern"
  | "Solar Lantern"
  | "Goblin Lantern"
  | "Betty Lantern"
  | "Bumpkin Lantern";

/** The four tier feeds only Pigs eat (types/pigFeeds.ts). */
export type PigFeedName =
  | "Basic Slop"
  | "Hearty Slop"
  | "Rich Slop"
  | "Gourmet Slop";

export type AnimalFoodName =
  | "Hay"
  | "Kernel Blend"
  | "NutriBarley"
  | "Mixed Grain"
  | "Omnifeed"
  | PigFeedName;

export type AnimalMedicineName = "Barn Delight";

export type BedName =
  | "Basic Bed"
  | "Fisher Bed"
  | "Floral Bed"
  | "Sturdy Bed"
  | "Desert Bed"
  | "Cow Bed"
  | "Pirate Bed"
  | "Royal Bed"
  | "Pearl Bed"
  | "Double Bed"
  | "Messy Bed"
  | "Salt Crystal Bed"
  | "Cloud Bed"
  | "Spooky Bed";

export type RecipeCraftableName =
  | "Cushion"
  | "Timber"
  | "Bee Box"
  | "Crimsteel"
  | "Merino Cushion"
  | "Kelp Fibre"
  | "Hardened Leather"
  | "Synthetic Fabric"
  | "Ocean's Treasure"
  | "Royal Bedding"
  | "Royal Ornament";

export type Party = {
  fulfilledAt?: number;
  fulfilledCount?: number;
  requirements?: Partial<Record<InventoryItemName, number>>;
};

export type Order = {
  id: string;
  from: NPCName;
  items: Partial<
    Record<InventoryItemName | BumpkinItem | "coins" | "sfl", number>
  >;
  reward: {
    sfl?: number;
    coins?: number;
    items?: Partial<Record<InventoryItemName, number>>;
  };
  createdAt: number;
  readyAt: number;
  completedAt?: number;
};

type QuestNPCName =
  | "pumpkin' pete"
  | "bert"
  | "raven"
  | "timmy"
  | "tywin"
  | "cornwell";

export type Quest = Order & {
  from: QuestNPCName;
};

export type Delivery = {
  orders: (Order | Quest)[];
  fulfilledCount: number;
  skippedCount?: number;
  skippedAt?: number;

  milestone: {
    goal: number;
    total: number;
    claimedAt?: number;
  };
};

export type DailyRewards = {
  streaks?: number;
  chest?: {
    collectedAt: number;
    code: number;
  };
};

export type PotionName =
  | "Bloom Boost"
  | "Happy Hooch"
  | "Earth Essence"
  | "Flower Power"
  | "Organic Oasis"
  | "Dream Drip"
  | "Silver Syrup";

export type PotionStatus =
  | "pending"
  | "incorrect"
  | "correct"
  | "almost"
  | "bomb";

export type PotionSlot = { potion: PotionName; status: PotionStatus };

export type Attempt = [PotionSlot, PotionSlot, PotionSlot, PotionSlot];

export type PotionHouse = {
  game: {
    status: "in_progress" | "finished";
    attempts: Attempt[];
    reward?: number;
    multiplier?: number;
  };
  history: {
    [score: number]: number;
  };
};

export type NPCS = Partial<Record<NPCName, NPCData>>;

export type NPCData = {
  deliveryCount: number;
  deliveryCompletedAt?: number;
  skippedCount?: number;
  questCompletedAt?: number;
  friendship?: {
    updatedAt: number;
    points: number;
    giftClaimedAtPoints?: number;
    giftedAt?: number;
  };
  streaks?: {
    streak: number;
    lastClaimedAt: number;
  };
};

export type ChoreV2 = {
  activity: FarmActivityName;
  description: string;
  createdAt: number;
  completedAt?: number;
  requirement: number;
  bumpkinId: number;
  startCount: number;
};

export type KingdomChores = {
  chores: KingdomChore[];
  choresCompleted: number;
  choresSkipped: number;
  skipAvailableAt?: number;
  resetsAt?: number;
};

export type KingdomChore = {
  activity: FarmActivityName;
  description: string;
  image: InventoryItemName;
  requirement: number;
  marks: number;
  completedAt?: number;
  skippedAt?: number;
} & (
  | { startedAt: number; startCount: number }
  | { startedAt?: never; startCount?: never }
);

export type SeasonWeek = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export type MazeAttempt = {
  startedAt: number;
  completedAt?: number;
  crowsFound: number;
  health: number;
  time: number;
  crowIds?: string[];
};

export type MazeMetadata = {
  sflFee: number;
  paidEntryFee: boolean;
  highestScore: number;
  claimedFeathers: number;
  attempts: MazeAttempt[];
};

export enum ChoreV2Name {
  EASY_1 = 1,
  EASY_2,
  MEDIUM_1,
  MEDIUM_2,
  HARD_1,
}

export type ChoresV2 = {
  chores: Record<ChoreV2Name, ChoreV2>;
  choresCompleted: number;
  choresSkipped: number;
};

export type CommunityIsland = {
  metadata: string;
  updatedAt: number;
  mints?: {
    items: Partial<Record<InventoryItemName, number>>;
    wearables: Wardrobe;
  };
  burns?: {
    sfl: number;
    items: Partial<Record<InventoryItemName, number>>;
  };
};

export type MinigamePrizeTier = {
  score: number;
  items: Partial<Record<InventoryItemName, number>>;
};

export type MinigamePrize = {
  startAt: number;
  endAt: number;
  score: number;
  coins: number;
  items: Partial<Record<InventoryItemName, number>>;
  wearables: Wardrobe;
  /**
   * Ascending by score. When set, a claim pays the highest tier the latest
   * run (`MinigameHistory.lastScore`) reached instead of `items`; `score` and
   * `items` mirror the lowest tier.
   */
  tiers?: MinigamePrizeTier[];
};

export type MinigameHistory = {
  highscore: number;
  attempts: number;
  prizeClaimedAt?: number;
  /** The latest run's score - only recorded while today's prize has tiers */
  lastScore?: number;
};

export type Minigame = {
  highscore: number;
  // SFL attempts purchased
  purchases?: {
    sfl: number;
    items?: Partial<Record<MinigameCurrency, number>>;
    purchasedAt: number;
  }[];

  // Minigame shop
  shop?: {
    wearables?: Wardrobe;
    items?: Partial<Record<InventoryItemName, number>>;
  };

  history: Record<string, MinigameHistory>;
};

export type TradeListing = {
  items: Partial<Record<MarketplaceTradeableName, number>>;
  sfl: number;
  tax?: number; // Defaults to 10% of the sfl
  createdAt: number;
  collection: CollectionName;
  economy?: string;
  boughtAt?: number;
  buyerId?: number;
  signature?: string;
  fulfilledAt?: number;
  fulfilledById?: number;
  initiatedAt?: number;
  tradeType: "instant" | "onchain";

  clearedAt?: number;
};

export type TradeOffer = {
  items: Partial<Record<MarketplaceTradeableName, number>>;
  sfl: number;
  tax?: number; // Defaults to 10% of the sfl
  collection: CollectionName;
  economy?: string;
  createdAt: number;
  fulfilledAt?: number;
  fulfilledById?: number;
  signature?: string;
  initiatedAt?: number;
  tradeType: "instant" | "onchain";

  clearedAt?: number;
};

type FishingSpot = {
  castedAt?: number;
  bait?: FishingBait;
  chum?: InventoryItemName;
  caught?: Partial<Record<InventoryItemName, number>>;
  /**
   * Per-fish breakdown of bonus units the Shrimp Onesie added during this
   * cast. Already included in `caught`; surfaced separately so the catch
   * UI can attribute the extra fish to the wearable.
   */
  shrimpOnesieBonus?: Partial<Record<InventoryItemName, number>>;
  /**
   * Per-fish breakdown of bonus units Otty the Otter added during this cast.
   * Already included in `caught`; surfaced separately so the catch UI can
   * attribute the extra fish to the collectible.
   */
  ottyBonus?: Partial<Record<InventoryItemName, number>>;
  guaranteedCatch?: FishName;
  maps?: Partial<Record<MarineMarvelName, number>>;
  /**
   * Number of reels used for this cast. When omitted, defaults to 1.
   */
  multiplier?: number;
};

type WaterTrapSpot = {
  waterTrap?: WaterTrap;
} & Coordinates;

export type WaterTrap = {
  type: WaterTrapName;
  placedAt: number;
  chum?: CrustaceanChum;
  readyAt: number;
  caught: Partial<Record<CrustaceanName, number>>;
};

export type CrabTrap = {
  trapSpots?: Record<string, WaterTrapSpot>;
};

export type Fishing = {
  wharf: FishingSpot;
  dailyAttempts?: {
    [date: string]: number;
  };
  extraReels?: ExtraReels;

  // TODO remove after 1st June
  beach?: FishingSpot;
  weather?: string;
};

export type ExtraReels = {
  timesBought?: {
    [date: string]: number;
  };
  count: number;
};

export type Christmas = {
  day: Record<
    number,
    {
      candy: number;
      collectedAt: number;
    }
  >;
};

export type Currency =
  | "SFL"
  | "Coins"
  | "Gem"
  | "Crimstone"
  | "Sunstone"
  | "Seasonal Ticket"
  | "Mark"
  | "Love Charm"
  | "Easter Token 2025"
  | "Colors Token 2025"
  | "Halloween Token 2025"
  | "Holiday Token 2025"
  | "April Fools Token 2026"
  | "Colors Token 2026";

export type ShopItemBase = {
  shortDescription: string;
  currency: Currency;
  price: Decimal;
  limit: number | null;
  type: "wearable" | "collectible" | "food" | "keys";
};

type AvailableAllSeason = {
  availableAllSeason: boolean;
};

export type WearablesItem = {
  name: BumpkinItem;
} & ShopItemBase &
  AvailableAllSeason;

export type CollectiblesItem = {
  name: InventoryItemName;
} & ShopItemBase &
  AvailableAllSeason;

export type MegaStoreItemName = BumpkinItem | InventoryItemName;

export type MegaStoreItem = WearablesItem | CollectiblesItem;

export type MegaStore = {
  available: {
    from: number;
    to: number;
  };
  wearables: WearablesItem[];
  collectibles: CollectiblesItem[];
};

export const ISLAND_TYPES = ["basic", "spring", "desert", "volcano"] as const;
export type BasicIslandType = (typeof ISLAND_TYPES)[number];

export const ASCENSION_ISLANDS = [
  "swamp",
  "spooky",
  "crystal",
  "galaxy",
  "marble",
] as const;
export type AscensionIslandType = (typeof ASCENSION_ISLANDS)[number];

export const ISLAND_EXPANSIONS = [
  ...ISLAND_TYPES,
  ...ASCENSION_ISLANDS,
] as const;

export type IslandType = (typeof ISLAND_EXPANSIONS)[number];

/**
 * Islands that are displayed under a custom name rather than `"{Type} Island"`.
 * Use {@link getIslandName} for any player-facing island label so these stay
 * consistent across the UI.
 */
export const ISLAND_DISPLAY_NAMES: Partial<Record<IslandType, string>> = {
  spring: "Petal Paradise",
  marble: "Marble Age",
};

/**
 * The player-facing display name for an island: its custom name if it has one,
 * otherwise the title-cased generic `"{Type} Island"`.
 */
export const getIslandName = (island: IslandType): string =>
  ISLAND_DISPLAY_NAMES[island] ?? `${capitalize(island)} Island`;

export type Home = {
  collectibles: Collectibles;
};

/**
 * Interior is an entirely separate placement surface from Home.
 * See `src/features/interior/` and `src/features/game/expansion/placeable/lib/interiorLayouts.ts`.
 *
 * Unlike Home, the interior uses a per-island tile mask (rooms have non-rectangular shapes)
 * and a bottom-left-anchored coordinate system starting at (0,0).
 *
 * Each interior is split into one or more LEVELS — for now there's just `ground`,
 * but future expansions (upstairs, basement, etc.) plug in alongside it without
 * changing the existing data.
 */
export type InteriorLevel = {
  collectibles: Collectibles;
};

/**
 * Post-volcano home expansion tiers. Players unlock these sequentially via
 * the `interior.upgrade` event. The list is intentionally one continuous
 * progression and is *not* level-specific in the type — when level_two
 * artwork ships we simply add its tier values here and the same `expansion`
 * field on `Interior` continues to track progress.
 *
 * Names mirror the asset filenames in `src/assets/buildings/level-one-*.webp`.
 */
export type HomeExpansionTier =
  | "level-one-start"
  | "level-one-2"
  | "level-one-3"
  | "level-one-4"
  | "level-one-5"
  | "level-one-6"
  | "level-one-full";

export type LevelOne = {
  collectibles: Collectibles;
};

export type InteriorLevelName = "ground" | "level_one";

export type Interior = {
  ground: InteriorLevel;
  /**
   * Present once the player has bought their first post-volcano upgrade.
   * Lives at the /level_one route. Independent placements from `ground`.
   */
  level_one?: LevelOne;
  /**
   * Tracks which home-expansion tier the player has unlocked. Lives on the
   * top-level Interior (not on a specific floor) so it can be shared across
   * future levels. Undefined = no expansion bought yet.
   */
  expansion?: HomeExpansionTier;
};

/** The three Myco Bin recipes; see `CAVE_RECIPES` for their composition. */
export type CaveRecipeName = "Mushroom" | "Beetle" | "Mud";

/**
 * A running (or finished) Myco Bin batch. The 25-tile board is derived
 * from `seed`, and every tile count is fixed by the recipe (see `CAVE_RECIPES`).
 * `readyAt = startedAt + 12h`.
 */
export type CaveBatch = {
  recipe: CaveRecipeName;
  startedAt: number;
  readyAt: number;
  /**
   * Server-rolled 128-bit layout seed (32 hex chars); the board is
   * `generateCavePatch(recipe, seed)`. Owner-only: stripped from visitor and
   * community payloads. Absent on the client until the save that follows
   * `cave.batchStarted` returns.
   */
  seed?: string;
  /** Dug tiles keyed "x,y", with what each held (see `CaveDugTile`). */
  dug?: Record<string, CaveDugTile>;
  /** The board-shaping Cave skills this batch started with. */
  skills?: CaveBatchSkills;
};

/**
 * Cave skills that shape a batch's board, snapshotted when the batch starts so
 * a board never changes once it is seeded (a later rank-up cannot move tiles
 * that were already dug). Absent when none applied.
 */
export type CaveBatchSkills = {
  /** Mushroom Bloom: Mushroom tiles added in place of Mud. */
  extraMushroomTiles?: number;
  /** Beetle Nest: Beetle tiles added in place of Mud. */
  extraBeetleTiles?: number;
  /** Rare Breeds: Beetle rarity weights (percent) replacing the base table. */
  beetleRarity?: Record<BeetleName, number>;
};

/**
 * A dug tile. `tile` and `clue` are what the dig revealed, recorded because
 * the undug part of the board is re-sampled on every dig (`revealCavePatch`).
 * Tiles dug before boards were sampled have neither: they are read from the
 * seed's board (`generateCavePatch`).
 */
export type CaveDugTile = { dugAt: number; tile?: CaveTile; clue?: number };

/**
 * A Myco Bin machine inside the Cave. One is created with each tier; it
 * sits directly above its own 5x5 digging patch. `batch` is present while a
 * batch is growing, ready or being dug, until the next batch replaces it.
 */
export type CaveMachine = {
  batch?: CaveBatch;
};

/** The next tier being built. Its machine appears once it is completed. */
export type CaveConstruction = {
  tier: number;
  startedAt: number;
  readyAt: number;
};

/**
 * What the player has bought from the Goblin Cave Merchant: claims per offer
 * slot, keyed by the visit index (`cave.merchantVisit.index`). Only the current
 * visit is kept.
 */
export type CaveMerchant = {
  purchases: Record<string, Partial<Record<number, number>>>;
};

/** One trade the Goblin Cave Merchant offers this visit. */
export type CaveMerchantOffer = {
  /** 1-based; Cave tier N unlocks slots 1..N. */
  slot: number;
  cost: { item: InventoryItemName; amount: number };
  reward: { item: InventoryItemName; amount: number };
  /** Claims per player per visit. */
  limit: number;
};

/**
 * The Merchant's visit open (or last opened) when the farm was loaded, and
 * its stock. Built by the API on every load and never saved, like Love
 * Island's shop: how the stock is priced and rolled stays on the server.
 */
export type CaveMerchantVisitState = {
  /** Visit 0 opens at launch. */
  index: number;
  opensAt: number;
  closesAt: number;
  nextOpensAt: number;
  /** A long enough wait that this visit's deals are badged generous. */
  generous: boolean;
  /** All eight slots while he is in town, none while he is away. */
  offers: CaveMerchantOffer[];
};

/**
 * The Cave: a React interior room entered from the world-map node. Absent
 * until the player builds it, so the `toDomain` fallback can never create one.
 * `tier` unlocks additional machine + patch slots; `machines` are explicit
 * records keyed by slot id ("1"–"8").
 */
export type Cave = {
  builtAt: number;
  tier: number;
  machines: Record<string, CaveMachine>;
  construction?: CaveConstruction;
  merchant?: CaveMerchant;
  /** Computed by the API on load, never saved (see `CaveMerchantVisitState`). */
  merchantVisit?: CaveMerchantVisitState;
};

export type PlantedFlower = {
  name: FlowerName;
  plantedAt: number;
  crossbreed?: FlowerCrossBreedName;
  dirty?: boolean;
  reward?: Reward;
  criticalHit?: CriticalHit;
  amount?: number;
  /**
   * Display-only (readiness ignores it): WORK (ms) banked when the bed was
   * lifted mid-grow (windowed flowers freeze accrued WORK, not wall-clock
   * progress, while the bed sits in inventory). Already subtracted from
   * `baseDurationMs`, so the bar folds it back into its total.
   * Flowers are one-shot, so it never needs resetting; absent when never lifted.
   */
  boostedTime?: number;
  /**
   * The work (ms) from the start timestamp to ready, with permanent boosts
   * folded in; temporary boosts apply live as speed windows (`computeReadyAt`).
   * A record with no marker reads as the raw base duration.
   */
  baseDurationMs?: number;
};

export type FlowerBed = {
  flower?: PlantedFlower;
  createdAt: number;
  removedAt?: number;
} & OptionalCoordinates;

export type FlowerBeds = Record<string, FlowerBed>;

export type AttachedFlower = {
  id: string;
  attachedAt: number;
  attachedUntil: number;
  rate?: number;
};

export type Beehive = {
  swarm: boolean;
  honey: {
    updatedAt: number;
    produced: number;
  };
  flowers: AttachedFlower[];
  removedAt?: number;
} & OptionalCoordinates;

export type Beehives = Record<string, Beehive>;

export type FactionName =
  | "sunflorians"
  | "bumpkins"
  | "goblins"
  | "nightshades";

export type ResourceRequest = {
  item: InventoryItemName;
  amount: number;
  dailyFulfilled: {
    [day: number]: number;
  };
};

export type FactionPetRequest = {
  food: InventoryItemName;
  quantity: number;
  dailyFulfilled: {
    [day: number]: number;
  };
};

export type FactionPet = {
  week: string;
  qualifiesForBoost?: boolean;
  requests: FactionPetRequest[];
};

type FactionKitchen = {
  week: string;
  requests: ResourceRequest[];
};

export type FactionPrize = {
  coins: number;
  sfl: number;
  items: Partial<Record<InventoryItemName, number>>;
};

export type CollectivePet = {
  totalXP: number;
  goalXP: number;
  goalReached: boolean;
  streak: number;
  sleeping: boolean;
};

export type FactionHistory = {
  score: number;
  petXP: number;
  results?: {
    rank: number;
    reward?: FactionPrize;
    claimedAt?: number;
  };

  collectivePet?: CollectivePet;
};

export type Faction = {
  name: FactionName;
  pledgedAt: number;
  emblemsClaimedAt?: number;
  points?: number;
  kitchen?: FactionKitchen;
  pet?: FactionPet;
  history: Record<string, FactionHistory>;
  boostCooldownUntil?: number;
};

export type DonationItemName =
  | CropName
  | FishName
  | PatchFruitName
  | CommodityName
  | Worm;

type KeysBoughtAt = Partial<Record<Keys, { boughtAt: number }>>;
type Stores = "factionShop" | "treasureShop" | "megastore";
export type KeysBought = Record<Stores, KeysBoughtAt>;

export type AnimalBuildingKey = "henHouse" | "barn" | "pigpen";
export type UpgradableBuildingKey =
  | AnimalBuildingKey
  | "waterWell"
  | "petHouse";

export type AnimalResource =
  | "Egg"
  | "Leather"
  | "Wool"
  | "Merino Wool"
  | "Feather"
  | "Milk"
  | "Pig Bristles"
  | "Truffle";
export type AnimalState = "idle" | "happy" | "sad" | "ready" | "sick";

export type AnimalFeedBuffName =
  | "Salt Lick"
  | "Honey Treat"
  | "Truffle Seasoning";

export type AnimalFeedBuff = {
  name: AnimalFeedBuffName;
  harvestsRemaining: number;
};

/**
 * A Pig's Mud: bonus feed XP and no sickness until its charges run out. Charges
 * work exactly like a spice-rack treat's - one is spent per produce claim - but
 * in a separate slot from `feedBuff`, so a treat can run on top of it.
 */
export type AnimalMud = {
  harvestsRemaining: number;
};

export type Animal = {
  id: string;
  type: AnimalType;
  state: AnimalState;
  createdAt: number;
  experience: number;
  asleepAt: number;
  /**
   * The animal's wake time. Under the speed-rate model (`baseDurationMs` set)
   * this is a non-authoritative CACHE of the wake time projected at sleep — the
   * live value is derived by `getAnimalReadyAt`, since a shrine placed or burned
   * mid-sleep moves it. Legacy (unmarked) animals, and any animal woken
   * instantly, carry the authoritative value here.
   */
  awakeAt: number;
  lovedAt: number;
  /**
   * How many times the animal has been loved in its current sleep — two at
   * most. Not reset on falling asleep: it only counts while `lovedAt` is at or
   * after `asleepAt` (read it through `getLovesThisSleep`). Absent on animals
   * last loved before the count existed.
   */
  lovesThisSleep?: number;
  item: LoveAnimalItem;
  /**
   * The sleep's work (ms) from `asleepAt`, with permanent boosts folded in; the
   * shrine windows apply live. An animal with no marker reads as its stored
   * sleep (`awakeAt - asleepAt`). No `boostedTime` counterpart — animal sleep
   * has no progress bar.
   */
  baseDurationMs?: number;
  /**
   * The produce mark (a level threshold, or a max-level cycle) the animal's
   * produce has been claimed up to. Every mark between this and `experience`
   * is a banked claim, paid one per wake. Absent on animals that have not
   * been fed, loved or claimed since banking existed - read it through
   * `getClaimedExperience`.
   */
  claimedExperience?: number;
  multiplier?: number;
  reward?: Reward;
  feedBuff?: AnimalFeedBuff;
  mud?: AnimalMud;
};

export type AnimalBuilding = UpgradableBuilding & {
  animals: Record<string, Animal>;
};

export type UpgradableBuilding = {
  level: number;
  upgradeReadyAt?: number;
  upgradedAt?: number;
};

export type PetHouseBuilding = UpgradableBuilding & {
  pets: Partial<PlacedTypes<PetName>>;
};

export type Bank = {
  taxFreeSFL: number;
  withdrawnAmount: number;
  /**
   * How much of the player's FLOWER balance came from a deposit and has not
   * been spent yet.
   *
   * Deposited FLOWER is never locked in the game - a player can always withdraw
   * up to this amount without meeting the reputation requirement. Increases on
   * deposit, decreases whenever FLOWER leaves the balance (spends, trades and
   * withdrawals).
   */
  unlockedFlower?: number;
};

export type TemperateSeasonName = "spring" | "summer" | "autumn" | "winter";

export type Season = {
  startedAt: number;
  season: TemperateSeasonName;
};

type BaseCalendarEventDetails = {
  date: string;
  weather?: boolean;
};

type CalendarScheduledEvent = BaseCalendarEventDetails & {
  name: "calendar";
  title: string;
  description: string;
};

type OtherCalendarEvent = BaseCalendarEventDetails & {
  name: Exclude<CalendarEventName, "calendar">;
};

export type CalendarEventDetails = CalendarScheduledEvent | OtherCalendarEvent;

export type Calendar = Partial<Record<SeasonalEventName, CalendarEvent>> & {
  dates: CalendarEventDetails[];
};

export type LavaPit = {
  createdAt: number;
  startedAt?: number;
  readyAt?: number;
  collectedAt?: number;
  removedAt?: number;
} & OptionalCoordinates;

export type VIP = {
  bundles: { name: VipBundle; boughtAt: number }[];
  expiresAt: number;
  trialStartedAt?: number;
};

export type Chain = "ronin";

export type NFT = {
  name: string;
  tokenId: number;
  expiresAt: number;
  acknowledgedAt?: number;
};

export type BoostName =
  | InventoryItemName
  | BumpkinItem
  | BumpkinRevampSkillName
  | BudNFTName
  | SpecialBoostName;

export type SpecialBoostName =
  | `${SeasonalEventName}`
  | "Buckaroo"
  | "Power hour"
  | "VIP Access"
  | "Faction Pet"
  | "Native"
  | "Volcano Bonus"
  | "Tier 2 Bonus"
  | "Tier 3 Bonus"
  | "Streak Bonus"
  | "Bee Swarm Bonus"
  | "Building Oil"
  | "Double Delivery"
  | "Codex Legend";

export type BoostUsedAt = Partial<Record<BoostName, number>>;

/**
 * A finalised [from, to] interval during which a boost was active. Stored in
 * `GameState.boostHistory` so the boost's contribution to in-progress timers
 * survives its source going away — a temporary collectible being burned
 * (deleted) or renewed (createdAt reset), a season Guardian being lifted, the
 * sunshower calendar entry being deleted after its day, or a Power Hour buff
 * being replaced by the next one. Activity-agnostic — the per-activity speed is
 * applied when the window is read.
 */
export type BoostHistoryWindow = { from: number; to: number };

/** The boosts `GameState.boostHistory` records windows for. */
export type BoostHistoryName = CollectibleName | "Sunshower" | "Power hour";

type ClutterCoordinates = {
  type: ClutterName;
} & Coordinates;

type VillageProject = {
  cheers: number;
  winnerId?: number;
  helpedAt?: number; // Local only field
};

export type SocialFarming = {
  points: number;
  weeklyPoints: {
    points: number;
    week: string;
  };
  villageProjects: Partial<Record<MonumentName, VillageProject>>;
  completedProjects?: MonumentName[];
  cheersGiven: {
    date: string;
    projects: Partial<Record<MonumentName, number[]>>;
    farms: number[];
  };
  cheers: { freeCheersClaimedAt: number };
  waves?: {
    date: string;
    farms: number[];
  };
  helpIncrease?: { boughtAt: number[] };
  clutter?: {
    spawnedAt: number;
    locations: { [clutterId: string]: ClutterCoordinates };
  };
  // NOTE: Remove after Chapter competition
  helpedForCompetition?: number;
};

export type Auctioneer = {
  bid?: Bid;
  minted?: Minted;
};

type RoninV2PackName =
  | "Bronze Pack"
  | "Silver Pack"
  | "Gold Pack"
  | "Platinum Pack"
  | "Legendary Pack"
  | "Whale Pack";

export type FarmHands = {
  bumpkins: Record<string, FarmHand>;
};

/**
 * One withdrawal support prepared for a locked farm, mirrored from the API's
 * `domain/events/withdraw/lockWithdrawn.ts`. The player fires it with
 * `lock.withdrawn`; the API signs exactly this and deletes it.
 */
export type LockedWithdrawal = {
  grantedAt: number;
  expiresAt: number;
} & (
  | { type: "items"; items: Partial<Record<InventoryItemName, number>> }
  | { type: "wearables"; wearables: Partial<Record<BumpkinItem, number>> }
  | { type: "flower"; flower: number }
);

export interface GameState {
  home: Home;
  interior: Interior;
  cave?: Cave;
  bank: Bank;

  buffs?: Partial<Record<BuffName, Buff>>;

  choreBoard: ChoreBoard;

  competitions: {
    progress: Partial<Record<CompetitionName, CompetitionProgress>>;
  };

  calendar: Calendar;
  weather?: Weather;
  vip?: VIP;
  shipments: {
    restockedAt?: number;
  };

  verified?: boolean;

  /**
   * When the player last accepted the Terms & Conditions (epoch ms).
   *
   * Undefined for players who have never accepted them. Re-acceptance is
   * forced once the acceptance is older than
   * {@link TCS_ACKNOWLEDGEMENT_DURATION} - see the `termsAndConditions` state
   * in `gameMachine`.
   */
  tcsAcknowledged?: number;

  /**
   * Anti-botting captcha progress. The API raises and lowers `required`.
   * Per-game success/fail counts live in `farmActivity`.
   */
  captcha?: {
    /** Whether the player must solve a captcha before continuing */
    required?: boolean;
    /** When the player last solved a captcha */
    solvedAt?: number;
    /** When the player last failed an attempt - drives the lockout */
    failedAt?: number;
  };

  gems: {
    history?: Record<string, { spent: number; coinsSpent?: number }>;
  };

  flower: {
    history?: Record<string, { loveCharmsSpent: number }>;
  };

  // There are more fields but unused
  transaction?: GameTransaction;

  island: {
    type: IslandType;
    upgradedAt?: number;
    previousExpansions?: number;
    sunstones?: number;
    biome?: LandBiomeName;
    ascensionLevel?: number;
  };

  username?: string;
  settings: {
    username?: {
      setAt?: number;
    };
    network?: NetworkName;
    economiesEnabled?: boolean;
    interiorsEnabled?: boolean;
    /** Opt-in experiments; unset falls back to EXPERIMENT_DEFAULTS. */
    experiments?: Partial<Record<ExperimentName, boolean>>;
    /** The badge shown beside the player's name in the world [playerBadges.ts]. */
    badge?: PlayerBadge;
    toolShop?: {
      buyAllEnabled?: boolean;
      buyAll?: Partial<
        Record<
          WorkbenchToolName,
          {
            blocked?: boolean;
          }
        >
      >;
    };
  };
  coins: number;
  balance: Decimal;
  previousBalance: Decimal;
  airdrops?: Airdrop[];

  createdAt: number;

  tradedAt?: string;
  warCollectionOffer?: WarCollectionOffer;

  minigames: {
    prizes: Partial<Record<MinigameName, MinigamePrize>>;
    games: Partial<Record<MinigameName, Minigame>>;
  };

  farmHands: FarmHands;
  inventory: Inventory;
  previousInventory: Inventory;
  wardrobe: Wardrobe;
  previousWardrobe: Wardrobe;
  stock: Inventory;
  stockExpiry: StockExpiry;
  boostsUsedAt?: BoostUsedAt;
  boostHistory?: Partial<Record<BoostHistoryName, BoostHistoryWindow[]>>;

  // When an item is burnt, what the prize was
  mysteryPrizes: Partial<Record<InventoryItemName, Reveal[]>>;

  trees: Record<string, Tree>;
  stones: Record<string, Rock>;
  gold: Record<string, Rock>;
  iron: Record<string, Rock>;
  crimstones: Record<string, FiniteResource>;
  sunstones: Record<string, FiniteResource>;
  ascensionCrystals: Record<string, FiniteResource>;
  oilReserves: Record<string, OilReserve>;

  crops: Record<string, CropPlot>;
  greenhouse: {
    oil: number;
    pots: Record<string, GreenhousePot>;
  };
  fruitPatches: Record<string, FruitPatch>;
  beehives: Beehives;
  flowers: {
    discovered: Partial<Record<FlowerName, FlowerCrossBreedName[]>>;
    flowerBeds: FlowerBeds;
  };
  fishing: Fishing;
  crabTraps: CrabTrap;
  farmActivity: Partial<Record<FarmActivityName, number>>;
  milestones: Partial<Record<MilestoneName, number>>;

  expansionConstruction?: ExpansionConstruction;
  expandedAt?: number;

  bumpkin: Bumpkin;

  buildings: Buildings;
  collectibles: Collectibles;
  delivery: Delivery;
  npcs?: NPCS;

  // TODO remove when old events are deleted
  migrated?: boolean;
  metadata?: any[];
  pumpkinPlaza: {
    rewardCollectedAt?: number;
    kickedAt?: number;
    kickedById?: number;
    raffle?: { entries: Record<string, number> };
    budBox?: { openedAt: number };
    vipChest?: { openedAt: number };
    blockchainBox?: {
      openedAt: number;
      items: Partial<Record<InventoryItemName, number>>;
      vipDays: number;
      tier: "bronze" | "silver" | "gold" | "platinum" | "diamond";
    };
    giftGiver?: { openedAt: number };
    streamerHat?: { openedAt: number; dailyCount?: number };
    pirateChest?: { openedAt: number };
    keysBought?: KeysBought;
  };

  roninRewards?: {
    onchain?: {
      openedAt: number;
      pack: RoninV2PackName;
    };
    twitter?: {
      openedAt: number;
      pack: RoninV2PackName;
    };
  };

  conversations: ConversationName[];
  mailbox: {
    read: {
      id: string;
      createdAt: number;
    }[];
  };
  raffle?: {
    active: Record<
      string,
      {
        entries: number;
        endAt: number;
        items: Partial<Record<InventoryItemName, number>>;
      }
    >;
  };
  dailyRewards?: DailyRewards;
  auctioneer: Auctioneer;
  chores?: ChoresV2;
  kingdomChores: KingdomChores;
  mushrooms?: Mushrooms;
  potionHouse?: PotionHouse;

  bounties: Bounties;

  trades: {
    listings?: Record<string, TradeListing>;
    offers?: Record<string, TradeOffer>;
    tradePoints?: number;
    dailyListings?: { date: number; count: number };
    dailyPurchases?: { date: number; count: number };
    weeklySales?: {
      [date: string]: Partial<Record<MarketplaceTradeableName, number>>;
    };

    weeklyPurchases?: {
      [date: string]: Partial<Record<MarketplaceTradeableName, number>>;
    };
  };

  buds?: Record<number, Bud>;

  flowerShop?: FlowerShop;
  specialEvents: SpecialEvents;
  goblinMarket: {
    resources: Partial<
      Record<
        TradeableName,
        {
          bundlesSold: number;
          date: number;
        }
      >
    >;
  };
  faction?: Faction;
  previousFaction?: {
    name: FactionName;
    leftAt: number;
  };
  dailyFactionDonationRequest?: {
    resource: DonationItemName;
    amount: Decimal;
  };
  desert: Desert;

  ban: {
    /**
     * `lock` is a support hold and `investigating` a soft ban. Neither stops
     * play; both stop value leaving the account (withdrawals, trades,
     * transfers). Verifying socials and a face lifts a soft ban; only support
     * lifts a lock.
     */
    status: "investigating" | "permanent" | "ok" | "lock";
    isSocialVerified?: boolean;
    /** A withdrawal support prepared for a locked farm. Read-only. */
    withdrawalGrant?: LockedWithdrawal;
  };

  henHouse: AnimalBuilding;
  barn: AnimalBuilding;
  pigpen: AnimalBuilding;
  waterWell: UpgradableBuilding;
  agingShed: AgingShed;
  petHouse: PetHouseBuilding;

  craftingBox: {
    status: "pending" | "idle" | "crafting";
    queue?: CraftingQueueItem[];
    /** @deprecated Derive from queue[0] via getCraftingBoxCurrent */
    item?:
      | {
          collectible: RecipeCollectibleName;
          wearable?: never;
        }
      | {
          collectible?: never;
          wearable: BumpkinItem;
        };
    /** @deprecated Derive from queue[0] */
    startedAt?: number;
    /** @deprecated Derive from queue[0] */
    readyAt?: number;
    recipes: Partial<Recipes>;
  };
  season: Season;
  lavaPits: Record<string, LavaPit>;
  nfts?: Partial<Record<Chain, NFT>>;

  faceRecognition?: {
    session?: {
      id: string;
      createdAt: number;
      token: string;
    };
    history: FaceRecognitionEvent[];
  };
  telegram?: {
    linkedAt: number;
    startedAt?: number;
    joinedAt?: number;
  };
  twitter?: {
    username: string;
    linkedAt: number;
    followedAt?: number;
    isAuthorised?: boolean;
    verifiedPostsAt?: number;
    tweets?: Partial<Record<TwitterPostName, TwitterPost>>;
    /** Our X posts this farm has reposted for a reward, newest last. */
    boostedTweetIds?: string[];
  };
  discord?: {
    connected: boolean;
    verified: boolean;
  };
  referrals?: {
    totalReferrals: number;
    totalVIPReferrals?: number;
    totalUnclaimedReferrals?: number;
    rewards?: {
      items?: Partial<Record<InventoryItemName, number>>;
      wearables?: Partial<Record<BumpkinItem, number>>;
      coins?: number;
      sfl?: number;
    };
    /**
     * VIP referral milestone thresholds (1, 5, 10, 20 … 90) that have been
     * claimed, mapped to the timestamp (ms) they were claimed at. Used to make
     * each milestone prize claimable exactly once.
     */
    vipMilestonesClaimed?: Partial<Record<number, number>>;
  };
  socialTasks?: {
    completed: Partial<Record<InGameTaskName, { completedAt: number }>>;
  };

  rewardBoxes?: RewardBoxes;

  floatingIsland: {
    schedule: {
      startAt: number;
      endAt: number;
    }[];
    shop: FloatingIslandShop;
    boughtAt?: Partial<Record<FloatingShopItemName, number>>;
    petalPuzzleSolvedAt?: number;
    /**
     * Love Charm prizes claimed from the daily island puzzles. Only the
     * current UTC day's claims are kept - used to enforce the daily Love
     * Charm cap and the maximum number of claims per day.
     */
    prizeClaims?: {
      claimedAt: number;
      amount: number;
      /** Which puzzle paid out - lets the client enforce per-game rules. */
      game?: FloatingIslandGameName;
      /** The puzzle's round - each `{ game, roundId }` is claimable once. */
      roundId?: number;
    }[];
  };
  megastore?: {
    boughtAt: Partial<Record<ChapterTierItemName, number>>;
    // Per-item, per-chapter purchase count. Used by the `limit` enforcement
    // so a recurring item from a previous chapter doesn't stay blocked.
    purchases?: Partial<
      Record<ChapterTierItemName, { chapter: ChapterName; count: number }>
    >;
  };
  withdrawals?: {
    amount: number;
  };

  aoe: AOE;
  socialFarming: SocialFarming;
  pets?: Pets;

  saltFarm: SaltFarm;
  /** Archive Island prototype (art mode only, no API copy yet). */
  archive?: ArchiveState;
  /** Codex entries that stay complete after the item is gone. */
  codex?: CodexRegistry;
  sculptures?: Partial<
    Record<SculptureName, { level: number; upgradedAt?: number }>
  >;
}

export type AOE = Partial<
  Record<AOEItemName, Partial<Record<number, Partial<Record<number, number>>>>>
>;

export type FaceRecognitionEvent =
  | { event: "succeeded"; createdAt: number; confidence: number }
  | { event: "failed"; createdAt: number; confidence: number }
  | {
      event: "duplicate";
      createdAt: number;
      duplicates: {
        similarity: number;
        faceId: string;
        farmId: number;
      }[];
    }
  | { event: "ownerChanged"; createdAt: number };

export interface Context {
  state?: GameState;
  actions: PastAction[];
}
