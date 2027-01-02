import { EMPTY_RECORD } from "../../bridge/subscriptions";
import { isPlacementSurface } from "../../core/surface";
import windsOfChangeSpring from "assets/decorations/banners/winds-of-change_spring.webp";
import windsOfChangeSummer from "assets/decorations/banners/winds-of-change_summer.webp";
import windsOfChangeAutumn from "assets/decorations/banners/winds-of-change_autumn.webp";
import windsOfChangeWinter from "assets/decorations/banners/winds-of-change_winter.webp";
import { getCropsToHarvest } from "features/game/events/landExpansion/bulkHarvest";
import Phaser from "phaser";
import shadowArt from "assets/npcs/shadow.png";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, PlacedItem } from "features/game/types/game";
import type { CollectibleName } from "features/game/types/craftables";
import type { FarmSurface } from "../../core/surface";
import { COLLECTIBLES_DIMENSIONS } from "features/game/types/craftables";
import { DECORATION_TEMPLATES } from "features/game/types/decorations";
import { ITEM_DETAILS } from "features/game/types/images";
import {
  getGameGrid,
  type GameGrid,
} from "features/game/expansion/placeable/lib/makeGrid";
import { getSortedCollectiblePositions } from "features/game/expansion/lib/utils";
import {
  FURNITURE_OBJECTS,
  NON_COLLIDING_OBJECTS,
} from "features/game/expansion/placeable/lib/collisionDetection";
import { getFenceImage } from "features/island/collectibles/components/Fence";
import { getGoldenFenceImage } from "features/island/collectibles/components/GoldenFence";
import { getStoneFenceImage } from "features/island/collectibles/components/StoneFence";
import { getGoldenStoneFenceImage } from "features/island/collectibles/components/GoldenStoneFence";
import {
  getTileImage,
  TILE_NAMES,
} from "features/island/collectibles/components/Tiles";
import type { TileName } from "features/game/types/decorations";
import { isHelpComplete, REQUIRED_CHEERS } from "features/game/types/monuments";
import {
  _hasCheeredToday,
  isVillageProject,
  PROJECT_IMAGES,
} from "features/island/collectibles/components/Project";
import helpIcon from "assets/icons/help.webp";
import type { MonumentName } from "features/game/types/monuments";
import { queueImage, runLoader } from "../../core/assets";
import {
  artTexture,
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { applyPaint } from "../../core/paint";
import { floatBob, pulsate, readyShake, type Pulse } from "../../core/juice";
import { makeClickable } from "../../core/clickable";
import { isSoundPlaying, playSound } from "../../core/sounds";
import { playActionSound } from "lib/utils/actionSounds";
import type { SftPopoverRequest } from "../../bridge/GameBridge";
import { fitWidth, grayscaleTexture, nativeScale } from "../../core/pixelArt";
import {
  gridRectToWorld,
  WORLD_TILE,
  type WorldRect,
} from "../../core/coordinates";
import { registerMovableArt } from "../../core/movableArt";
import { DEPTHS, rowDepth } from "../../core/depths";
import { DPR } from "../../core/rendering";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import {
  EXPIRING_COLLECTIBLES,
  isExpiringCollectible,
} from "./expiringCollectibles";
import {
  BUSH_VARIANTS,
  SALT_SCULPTURE_VARIANTS,
} from "features/island/lib/alternateArt";
import { getCurrentBiome } from "features/island/biomes/biomes";
import { canShake } from "features/island/collectibles/components/ManekiNeko";
import { getBeanStates } from "features/island/collectibles/components/Bean";
import type { WeatherShopItem } from "features/game/types/calendar";
import wickerManFire from "assets/sfts/wicker_man_fire.png";
import bombardClick from "assets/sfts/tomato_bombard_click.png";
import bombardIdle from "assets/sfts/tomato_bombard_idle.png";
import golemSheet from "assets/sfts/rock_golem.png";
import goldEgg from "assets/sfts/gold_egg.png";
import goldenCockerel from "assets/animals/chickens/golden_cockerel.webp";
import manekiNekoGif from "assets/sfts/maneki_neko.gif";
import shadow16 from "assets/npcs/shadow16px.png";
import candlesOff from "assets/decorations/candles.png";
import candlesOn from "assets/decorations/candles_on.webp";
import { canMine } from "features/game/lib/resourceNodes";
import {
  BED_FARMHAND_COUNT,
  getPlacedBedNames,
} from "features/game/types/beds";
import type { BedName } from "features/game/types/game";
import {
  BED_WIDTH,
  BED_HEIGHT,
} from "features/island/collectibles/components/Bed";
import {
  EXPIRY_COOLDOWNS,
  getCollectibleExpiry,
} from "features/game/lib/collectibleBuilt";
import { getChestItems } from "features/island/hud/components/inventory/utils/inventory";
import { EntityRenderer } from "../EntityRenderer";
import squirrelMonkeySheet from "assets/sfts/squirrel_monkey_sheet.png";
import { ensureSheetAnim, type SheetSpec } from "../resources/lib";
import { queueSpritesheet } from "../../core/assets";
import { applyColorFilter, clearColorFilter } from "../../core/colorFilter";
import {
  READONLY_COLLECTIBLE_SPECS,
  STATIC_COLLECTIBLES,
  TEMPLATE_COLLECTIBLES,
  type StaticCollectibleSpec,
} from "./staticCollectibles";
import { isCommonPetName } from "../characters/PetRenderer";
import {
  getLureTier,
  isWeatherItemName,
  type WeatherItemName,
} from "features/game/types/weatherItems";
import { getWeatherItemStatus } from "features/island/collectibles/components/WeatherItem";
import { hasFeatureAccess, hasTimeBasedFeatureAccess } from "lib/flags";
import { FLOWERS } from "features/game/types/flowers";

/**
 * Placed collectibles [island/collectibles/Collectible.tsx + the 369
 * components + CollectibleCollection.tsx inline entries]. The ~535 static
 * pieces come from the generated STATIC_COLLECTIBLES table; template pieces
 * (TemplateCollectible + DECORATION_TEMPLATES) draw ITEM_DETAILS art at
 * natural width, bottom-centred; fences/tiles autotile via the DOM's exported
 * helpers over the same GameGrid; flowers use PlaceableFlower's width rule.
 *
 * In-progress (readyAt > now) = 50% alpha + centred bar + speed-up modal —
 * the same contract as buildings.
 *
 * DEFERRED: the ~25 stateful collectibles' behaviours (totem/hourglass expiry
 * art + renew, Genie Lamp/Maneki Neko/Festive Tree reveals, monuments/projects,
 * beds, salt sculpture levels, Bush/banner season variants) — they render
 * their table/template art; SFT detail click popovers; landscaping mode;
 * animated gifs (first frame); the 4 spritesheet components (static frame).
 */

type Slice = {
  collectibles: GameState["collectibles"];
  crops: GameState["crops"];
  island: GameState["island"];
  season: GameState["season"]["season"];
  sculptures: GameState["sculptures"];
  villageProjects: GameState["socialFarming"]["villageProjects"];
  someStonesMined: boolean;
  /**
   * [Monument.tsx / Project.tsx useSelector(_hasCheeredToday)] the visiting
   * help disc reads machine context, not just game state, so the context
   * fields it depends on are part of the slice.
   */
  visiting: boolean;
  hasHelpedPlayerToday: boolean;
  visitorSocialFarming: GameState["socialFarming"] | undefined;
  hasCheers: boolean;
  /**
   * [Sign.tsx] the Town Sign's names (username, nft and farm id). A string,
   * empty without a sign, so only a change it shows re-syncs.
   */
  signNames: string;
  /** [Collectible.tsx LandscapingCollectible] READONLY art while editing. */
  landscaping: boolean;
};

const FENCES: Partial<
  Record<CollectibleName, (grid: GameGrid, x: number, y: number) => string>
> = {
  Fence: getFenceImage,
  "Golden Fence": getGoldenFenceImage,
  "Stone Fence": getStoneFenceImage,
  "Golden Stone Fence": getGoldenStoneFenceImage,
};

/**
 * A fence or floor tile's placed art with nothing next to it to join, for
 * previews (the paint brush) that must match the real piece's size.
 */
export const standaloneTileArt = (name: string): string | undefined => {
  const fence = FENCES[name as CollectibleName];
  if (fence) {
    return fence({ 0: { 0: name as CollectibleName } }, 0, 0);
  }
  if (TILE_NAMES.has(name)) return getTileImage(name as TileName, {}, 0, 0);
  return undefined;
};

/** [PlaceableFlower.tsx getFlowerPixelWidth] */
const flowerPixelWidth = (name: string): number => {
  if (name.includes("Carnation")) return 7;
  if (name.includes("Pansy")) return 9;
  if (name.includes("Cosmos")) return 10;
  if (name.includes("Lavender") || name.includes("Clover")) return 11;
  if (name.includes("Balloon Flower") || name.includes("Daffodil")) return 13;
  if (name.includes("Lotus") || name.includes("Edelweiss")) return 18;
  if (name.includes("Gladiolus")) return 19;
  return 10;
};

const isPlaceableFlower = (name: string) =>
  /Carnation|Pansy|Cosmos|Lavender|Clover|Balloon Flower|Daffodil|Lotus|Edelweiss|Gladiolus/.test(
    name,
  ) && !STATIC_COLLECTIBLES[name as CollectibleName];

const TEMPLATE_SET = new Set<string>([
  ...TEMPLATE_COLLECTIBLES,
  ...Object.keys(DECORATION_TEMPLATES),
]);

/**
 * Always-looping spritesheet collectibles [SquirrelMonkey.tsx]. The other
 * three sheet components (Wicker Man, Tomato Bombard, Rock Golem) are
 * click/state-triggered — deferred.
 */
const SHEET_COLLECTIBLES: Partial<
  Record<
    CollectibleName,
    {
      sheet: SheetSpec;
      width: number;
      bottom: number;
      left: number;
      shadow?: { width: number; bottom: number; left: number };
    }
  >
> = {
  "Squirrel Monkey": {
    sheet: {
      url: squirrelMonkeySheet,
      frameWidth: 26,
      frameHeight: 32,
      fps: 12,
      steps: 9,
    },
    width: 26,
    bottom: 0,
    left: 4,
    shadow: { width: 15, bottom: 5, left: 7 },
  },
};

/** [WindsOfChangeBanner.tsx] one banner per season. */
const WINDS_OF_CHANGE_BANNERS: Record<GameState["season"]["season"], string> = {
  spring: windsOfChangeSpring,
  summer: windsOfChangeSummer,
  autumn: windsOfChangeAutumn,
  winter: windsOfChangeWinter,
};

type NodeObjects = {
  name: CollectibleName;
  box: WorldRect;
  /** Position in the surface's DOM list [Home.tsx / Interior.tsx order]. */
  order: number;
  /** Drawn with its READONLY landscaping art [renderReadonlyNode]. */
  readonly?: boolean;
  /** Art-only right now: no hand cursor [applyCursor]. */
  inert?: boolean;
  zone: Phaser.GameObjects.Zone;
  art?: ArtObject;
  sheet?: Phaser.GameObjects.Sprite;
  shadow?: Phaser.GameObjects.Image;
  bar?: ProgressBarSprite;
  /** [Monument.tsx:243-257] the cheer bar, its own object beside `bar`. */
  cheerBar?: ProgressBarSprite;
  /** [Collectible.tsx:138-150] the construction bar. */
  buildBar?: ProgressBarSprite;
  /** Drawn at opacity 50 last pass (so finishing restores it once). */
  wasConstructing?: boolean;
  /** Expiring boosts: status icon + its tween, and the grayscale flag. */
  expiryIcon?: Phaser.GameObjects.Image;
  expiryIconTween?: Phaser.Tweens.Tween;
  /** Where expiryIcon was placed, for icons that must follow a move. */
  expiryIconAt?: string;
  grayscaled?: boolean;
  /** [Sign.tsx] the Town Sign's painted display name. */
  signText?: Phaser.GameObjects.Text;
  /** [Project.tsx] "!" over a village project to start or collect. */
  projectAlert?: Phaser.GameObjects.Image;
  /** [ObsidianShrine.tsx] "!" while crops are ready to bulk-harvest. */
  shrineAlert?: Phaser.GameObjects.Image;
  /** [Monument.tsx / Project.tsx] visiting help disc + its icon. */
  helpDisc?: Phaser.GameObjects.Image[];
  /** [animate-pulsate] while the visitor has Cheers to give. */
  helpDiscTween?: Phaser.Tweens.Tween;
};

/**
 * Collectible depth bands [depthFor]. The farm's ground bands sit above the
 * water decor (WATER_DECOR) and below every entity. The interior tiers
 * bracket the ENTITY_BASE + row band the buds, pets and bumpkins use: rugs
 * under them, furniture and the rest over them, as the DOM's z tiers do.
 */
const COLLECTIBLE_DEPTHS = {
  FLOOR_TILE: DEPTHS.WATER_DECOR + 100,
  RUG: DEPTHS.WATER_DECOR + 500,
  INTERIOR_RUG: DEPTHS.ENTITY_BASE - 2_500,
  INTERIOR_FURNITURE: DEPTHS.ENTITY_BASE + 1_500,
  INTERIOR_OTHER: DEPTHS.ENTITY_BASE + 2_500,
} as const;
const EMPTY_GRID: GameGrid = getGameGrid({
  cropPositions: [],
  collectiblePositions: [],
});

/** Keeps a row (|world y| < ~1000) inside its band's +-100. */
const ROW_STEP = 0.1;
/** Keeps a DOM-order index inside its band. */
const ORDER_STEP = 0.01;

/**
 * A collectible's paint order, the way its surface's DOM stacks it.
 *
 * Farm [Land.tsx islandElements sort]: non-colliding floor tiles first,
 * then the other non-colliding items (rugs...) by row, then everything
 * else by row. Fences and letter tiles collide, so they sit in the normal
 * row order. All of it paints over the water decor [Land.tsx draws Water
 * before the sorted elements].
 *
 * Home / interiors [Home.tsx, Interior.tsx, LevelOne.tsx MapPlacement z]:
 * three z tiers, rugs 0, furniture 1, everything else 2, each in the
 * surface's DOM order (Home keeps key order; the interiors sort by row).
 * Buds, pets and placed bumpkins have no z (auto), so they paint with tier
 * 0 and under tiers 1 and 2; their renderers use ENTITY_BASE + row, which
 * the bands below bracket.
 */
export const collectibleDepth = ({
  name,
  box,
  order,
  location,
  landscaping,
}: {
  name: CollectibleName;
  box: WorldRect;
  order: number;
  location: FarmSurface;
  /** Edit mode: every placement is its own stacking context. */
  landscaping: boolean;
}): number => {
  // [TomatoBombard.tsx] its sheets carry zIndex 99999999 inside a placement
  // that sets no z, so they paint (and click) over every row and over the
  // mushrooms' z=99999, on every surface. Row breaks ties between two.
  // While landscaping, react-draggable's transform on every placement
  // [MovableComponent] scopes that z to the cannon's own placement, so it
  // stacks in its row like any other collectible.
  if (name === "Tomato Bombard" && !landscaping) {
    return DEPTHS.ALWAYS_ON_TOP + 1 + box.y * ROW_STEP * ORDER_STEP;
  }
  const nonColliding = NON_COLLIDING_OBJECTS.includes(name);
  if (location === "farm") {
    if (nonColliding && name.includes("Tile")) {
      return COLLECTIBLE_DEPTHS.FLOOR_TILE + order * ORDER_STEP;
    }
    if (nonColliding) return COLLECTIBLE_DEPTHS.RUG + box.y * ROW_STEP;
    return rowDepth(box.y, "collectibles"); // DOM sorts by placement row
  }
  const tier = FURNITURE_OBJECTS.includes(name)
    ? COLLECTIBLE_DEPTHS.INTERIOR_FURNITURE
    : nonColliding
      ? COLLECTIBLE_DEPTHS.INTERIOR_RUG
      : COLLECTIBLE_DEPTHS.INTERIOR_OTHER;
  // Home keeps the collectibles' key order; the interiors sort by row
  // (higher y first, a stable sort, so key order breaks ties).
  const withinTier =
    location === "home"
      ? order * ORDER_STEP
      : box.y * ROW_STEP + order * ORDER_STEP * ORDER_STEP;
  return tier + withinTier;
};

/**
 * Click-triggered one-shot sheets [WickerMan.tsx / TomatoBombard.tsx]: an
 * idle frame (or idle loop) that plays a burst animation when clicked.
 */
const CLICK_SHEETS: Partial<
  Record<
    CollectibleName,
    {
      url: string;
      frameWidth: number;
      frameHeight: number;
      frames: { start: number; end: number };
      fps: number;
      width: number;
      left: number;
      bottom: number;
      idle?: {
        url: string;
        frameWidth: number;
        frameHeight: number;
        frames: { start: number; end: number };
        fps: number;
        width: number;
        left: number;
      };
    }
  >
> = {
  "Wicker Man": {
    url: wickerManFire,
    frameWidth: 48,
    frameHeight: 58,
    frames: { start: 0, end: 31 },
    fps: 12,
    width: 48,
    left: -14,
    bottom: 0,
  },
  "Tomato Bombard": {
    url: bombardClick,
    frameWidth: 84,
    frameHeight: 87,
    frames: { start: 0, end: 31 },
    fps: 12,
    width: 84,
    left: -26,
    bottom: 0,
    idle: {
      url: bombardIdle,
      frameWidth: 32,
      frameHeight: 32,
      frames: { start: 0, end: 25 },
      fps: 7,
      width: 32,
      left: 0,
    },
  },
};

/**
 * Collectibles whose DOM component is plain art: no SFTDetailPopover, no
 * onClick, so no hand cursor [PlaceableFlower.tsx, Bed.tsx (only its unlock
 * icon clicks), Lunalist.tsx, the faction eggs and goblets].
 */
const INERT_COLLECTIBLES = new Set<string>([
  "Lunalist",
  "Goblin Mischief Egg",
  "Bumpkin Charm Egg",
  "Nightshade Veil Egg",
  "Opal Sunflorian Goblet",
  "Sapphire Bumpkin Goblet",
]);

/** Components whose art carries `hover:img-highlight` in the DOM. */
const HOVER_GLOW = new Set<string>([
  "Genie Lamp",
  "Magic Bean",
  "Fountain",
  "Salt Sculpture",
  "Maneki Neko",
  "Festive Tree",
  "Observatory",
  "Nyon Statue",
  "Wardrobe",
  "Rock Golem",
  "Tomato Bombard",
  "Wicker Man",
  "Obsidian Shrine",
  "Golden Shrine",
  "Community Bin",
]);

const isInertCollectible = (name: CollectibleName) =>
  INERT_COLLECTIBLES.has(name) || name in FLOWERS || name in BED_FARMHAND_COUNT;

/** [WeatherProtection.tsx] one-shot weather shields; `used` greys them out. */
const WEATHER_PROTECTION: WeatherShopItem[] = [
  "Tornado Pinwheel",
  "Mangrove",
  "Thermal Stone",
  "Protective Pesticide",
];

/** [Sign.tsx] `.font-pixel` font size. */
const SIGN_FONT_CSS_PX = 22;

/** Placement box width in source px. */
const box16 = (name: CollectibleName) =>
  COLLECTIBLES_DIMENSIONS[name].width * WORLD_TILE;

/** The collectibles map for a placement surface [Home.tsx / Interior.tsx]. */
export const collectiblesAt = (
  game: GameState,
  location: FarmSurface,
): GameState["collectibles"] => {
  switch (location) {
    case "home":
      return game.home.collectibles;
    case "interior":
      return game.interior.ground.collectibles;
    case "level_one":
      return game.interior.level_one?.collectibles ?? EMPTY_RECORD;
    case "petHouse":
      // [PetHouseInside.tsx] pets are the pet house's "collectibles".
      return (game.petHouse?.pets ?? EMPTY_RECORD) as GameState["collectibles"];
    default:
      return game.collectibles;
  }
};

const CROP_POSITION_KEYS = new WeakMap<GameState["crops"], string>();

/** The plot positions as one string, built once per crops object. */
const cropPositionsKey = (crops: GameState["crops"]) => {
  let key = CROP_POSITION_KEYS.get(crops);
  if (key === undefined) {
    key = "";
    for (const id in crops) key += `${id}:${crops[id].x},${crops[id].y};`;
    CROP_POSITION_KEYS.set(crops, key);
  }
  return key;
};

/**
 * Collectibles read crops only for the autotile grid [buildGrid], which
 * depends on plot POSITIONS. Every plant and harvest hands out a new crops
 * object with the same positions, and comparing by identity ran a full sync
 * of every collectible on each of them.
 */
const sameCropPositions = (a: GameState["crops"], b: GameState["crops"]) =>
  a === b || cropPositionsKey(a) === cropPositionsKey(b);

export class CollectibleRenderer extends EntityRenderer<Slice> {
  private movingUnsubscribe?: () => void;
  private binUnsubscribe?: () => void;
  private unregisterMovable?: () => void;
  /** The pass in flight is drawing landscaping mode [renderNode]. */
  private landscaping = false;
  private nodes = new Map<string, NodeObjects>();

  /**
   * What the once-a-second pass actually has to touch, and what it needs to
   * draw them. A farm carries hundreds of placed collectibles, but only a
   * handful of them have anything that changes with the clock — the old tick
   * re-rendered EVERY node (rebuilding the autotile grid first) whenever any
   * one of them was in progress or expiring, which measured at 5-8ms on a
   * 164-collectible farm with nothing in progress at all.
   *
   * The placement index and grid are captured by sync(), which is the only
   * thing that can change either: the grid is derived purely from crop and
   * collectible POSITIONS, so a clock tick can never invalidate it.
   */
  private timed = new Set<string>();
  private placementIndex = new Map<
    string,
    { name: CollectibleName; item: PlacedItem }
  >();
  private lastGrid: GameGrid | undefined;
  private lastSlice: Slice | undefined;

  /**
   * One-entry memo for getChestItems, which walks the ENTIRE inventory (750+
   * entries on a mature farm) to build the chest listing — 0.34ms a call —
   * while renderExpiringNode wants a single lookup out of it. Calling it once
   * per expiring collectible per tick was 4ms a second on its own, on a farm
   * with a dozen pet shrines. The machine replaces game state wholesale on
   * every transition, so keying on its identity is exact, not approximate.
   */
  private chestCache:
    | { game: GameState; items: ReturnType<typeof getChestItems> }
    | undefined;

  selector(state: MachineState): Slice {
    const game = state.context.state;
    const collectibles = collectiblesAt(game, this.scene.location);
    return {
      collectibles,
      crops: game.crops,
      island: game.island,
      season: game.season.season,
      sculptures: game.sculptures,
      villageProjects: game.socialFarming.villageProjects,
      // [RockGolem.tsx] closes its eyes while any stone is mined. A
      // primitive, so a stone change only re-syncs when the answer flips.
      someStonesMined:
        !!collectibles["Rock Golem"]?.length &&
        Object.values(game.stones).some(
          (stone) => !canMine(stone, stone.name ?? "Stone Rock", game),
        ),
      visiting: state.context.visitorId !== undefined,
      hasHelpedPlayerToday: !!state.context.hasHelpedPlayerToday,
      visitorSocialFarming: state.context.visitorState?.socialFarming,
      hasCheers: !!state.context.visitorState?.inventory["Cheer"]?.gt(0),
      signNames: collectibles["Town Sign"]?.length
        ? `${game.username ?? ""}|${state.context.nftId ?? ""}|${state.context.farmId}`
        : "",
      landscaping: state.matches("landscaping"),
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.collectibles === b.collectibles &&
    sameCropPositions(a.crops, b.crops) &&
    a.island === b.island &&
    a.season === b.season &&
    a.sculptures === b.sculptures &&
    a.villageProjects === b.villageProjects &&
    a.someStonesMined === b.someStonesMined &&
    a.visiting === b.visiting &&
    a.hasHelpedPlayerToday === b.hasHelpedPlayerToday &&
    a.visitorSocialFarming === b.visitorSocialFarming &&
    a.hasCheers === b.hasCheers &&
    a.signNames === b.signNames &&
    a.landscaping === b.landscaping;

  private placements(slice: Slice) {
    const out: { name: CollectibleName; item: PlacedItem }[] = [];
    for (const [name, items] of Object.entries(slice.collectibles)) {
      if (name === "Dirt Path") continue; // painted by DirtLayer
      if (name === "Egg Basket") continue; // [CollectibleCollection.tsx] null
      if (isCommonPetName(name)) continue; // PetRenderer owns placed pets
      (items ?? []).forEach((item) => {
        if (item.coordinates) {
          out.push({ name: name as CollectibleName, item });
        }
      });
    }
    return out;
  }

  /** getChestItems for this game state, computed at most once per transition. */
  private chestItems(game: GameState) {
    if (this.chestCache?.game !== game) {
      this.chestCache = { game, items: getChestItems(game) };
    }
    return this.chestCache.items;
  }

  private buildGrid(slice: Slice): GameGrid {
    // [Home.tsx / Interior.tsx / LevelOne.tsx] indoor surfaces build an EMPTY
    // grid, so their fences and tiles never join up (and farm crops never
    // leak into them).
    if (this.scene.location !== "farm") return EMPTY_GRID;
    return getGameGrid({
      cropPositions: Object.values(slice.crops).filter(
        (plot) => plot.x !== undefined && plot.y !== undefined,
      ) as { x: number; y: number }[],
      collectiblePositions: getSortedCollectiblePositions(slice.collectibles),
    });
  }

  /** The DOM's art for one collectible right now (autotiles need the grid). */
  private artFor(
    name: CollectibleName,
    item: PlacedItem,
    grid: GameGrid,
    slice: Slice,
    now: number,
  ): { texture: string; spec?: StaticCollectibleSpec; tile?: boolean } | null {
    // [CommunityBin.tsx BinImage] the basic composter, 20 wide, centred,
    // bottom 0; a visitor sees it closed once they have dropped or it's full.
    if (name === "Community Bin") {
      const closed =
        this.isVisiting() && !!this.bridge.communityBin.get()?.closed;
      return {
        texture: closed
          ? SUNNYSIDE.building.basicComposting
          : SUNNYSIDE.building.basicComposter,
        spec: { width: 20, left: 6, bottom: 0 },
      };
    }
    // [Candles.tsx] lit (animated) on 31 October, local time; 11 wide,
    // centred, bottom 0.
    if (name === "Candles") {
      const today = new Date(now);
      const halloween = today.getDate() === 31 && today.getMonth() === 9;
      return {
        texture: halloween ? candlesOn : candlesOff,
        spec: { width: 11, centered: true },
      };
    }
    // Season/level-dependent art [Bush.tsx / SaltSculpture.tsx].
    if (name === "Bush") {
      const biome = getCurrentBiome(slice.island);
      const desert = slice.island.type === "desert";
      return {
        texture: BUSH_VARIANTS[biome][slice.season],
        spec: {
          width: desert ? 20 : 28,
          left: desert ? 6 : 2,
          bottom: 0,
        },
      };
    }
    if (name === "Winds of Change Banner") {
      // [WindsOfChangeBanner.tsx] the season's banner, 16 wide at top -1.
      // It had no entry, so it fell back to the item image and sat out of
      // line with the other banners.
      return {
        texture: WINDS_OF_CHANGE_BANNERS[slice.season],
        spec: { width: 16, top: -1, left: 0 },
      };
    }
    if (name in REQUIRED_CHEERS) {
      const project = name as MonumentName;
      const cheers = slice.villageProjects[project]?.cheers ?? 0;
      const required = REQUIRED_CHEERS[project];
      const pct = Math.round((cheers / required) * 100);
      const images = PROJECT_IMAGES[project];
      const texture =
        cheers >= required
          ? images.ready
          : pct >= 20
            ? images.halfway
            : images.empty;
      const spec = STATIC_COLLECTIBLES[name];
      return { texture, spec };
    }
    if (name in BED_FARMHAND_COUNT) {
      const bed = name as BedName;
      const width = BED_WIDTH[bed];
      const isTwoWide = bed === "Double Bed" || bed === "Pearl Bed";
      // [Bed.tsx] art top -height/2 from the box top -> bottom offset.
      return {
        texture: ITEM_DETAILS[name].image,
        spec: {
          width,
          left: isTwoWide ? 4 : -((width - 16) / 2),
          bottom: 16 - BED_HEIGHT[bed] / 2,
        },
      };
    }
    // [Bean.tsx] planted, then growing from half time, then ready.
    if (name === "Magic Bean") {
      const { isReady, timeLeft, plantSeconds } = getBeanStates(
        name,
        item.createdAt ?? 0,
      );
      return {
        texture: isReady
          ? SUNNYSIDE.crops.magicBeanready
          : timeLeft <= plantSeconds / 2
            ? SUNNYSIDE.crops.magicBeangrowing
            : SUNNYSIDE.crops.magicBeanplanted,
        spec: { width: 30, left: 1, bottom: 2 },
      };
    }
    if ((name as string) === "Festive Tree") {
      return {
        texture: ITEM_DETAILS[name as CollectibleName]?.image,
        spec: { width: 30, left: 1, bottom: 2 },
      };
    }
    // [GoldEgg.tsx] the egg until readyAt, then the hatched Golden Cockerel:
    // 24px, centred, bottom 0 (animated strip).
    if (name === "Gold Egg") {
      return (item.readyAt ?? 0) <= now
        ? {
            texture: goldenCockerel,
            spec: { width: 24, left: (box16(name) - 24) / 2, bottom: 0 },
          }
        : { texture: goldEgg, spec: { width: 10, left: 3, bottom: 2 } };
    }
    // [ManekiNeko.tsx] the waving gif at 16px, bottom 2, over the 16px shadow.
    if (name === "Maneki Neko") {
      return {
        texture: manekiNekoGif,
        spec: {
          width: 16,
          bottom: 2,
          shadow: { art: shadow16, width: 16, bottom: 0, left: 0 },
        },
      };
    }
    if (name === "Salt Sculpture") {
      const level = slice.sculptures?.["Salt Sculpture"]?.level ?? 1;
      return {
        texture: SALT_SCULPTURE_VARIANTS[level],
        spec: { width: 47, left: 0.5, bottom: 0 },
      };
    }
    const fence = FENCES[name];
    if (fence) {
      return {
        texture: fence(grid, item.coordinates!.x, item.coordinates!.y),
        tile: true,
      };
    }
    if (TILE_NAMES.has(name)) {
      return {
        texture: getTileImage(
          name as TileName,
          grid,
          item.coordinates!.x,
          item.coordinates!.y,
        ),
        tile: true,
      };
    }
    const spec = STATIC_COLLECTIBLES[name];
    if (spec) {
      return { texture: spec.art ?? ITEM_DETAILS[name].image, spec };
    }
    // Templates, flowers, and (for now) the stateful specials fall back to
    // ITEM_DETAILS art.
    return {
      texture: ITEM_DETAILS[name]?.image ?? SUNNYSIDE.icons.expression_confused,
    };
  }

  async sync(slice: Slice) {
    this.movingUnsubscribe ??= this.bridge.landscapingMoving.subscribe(() =>
      this.applyMovingVisibility(),
    );
    this.binUnsubscribe ??= this.bridge.communityBin.subscribe(() =>
      this.rerender((name) => name === "Community Bin"),
    );
    this.unregisterMovable ??= registerMovableArt(this.scene, (name, id) => {
      const objects = this.nodes.get(`${name}#${id}`);
      if (!objects) return undefined;
      return [
        objects.shadow,
        objects.art,
        objects.sheet,
        objects.expiryIcon,
        objects.projectAlert,
        objects.shrineAlert,
      ];
    });
    const token = this.beginSync();
    const grid = this.buildGrid(slice);
    const placements = this.placements(slice);

    queueImage(this.scene, shadowArt);
    queueImage(this.scene, SUNNYSIDE.ui.emptyBar);
    queueImage(this.scene, SUNNYSIDE.icons.disc);
    queueImage(this.scene, helpIcon);
    for (const { name, item } of placements) {
      const sheet = SHEET_COLLECTIBLES[name];
      if (sheet) {
        queueSpritesheet(this.scene, sheet.sheet.url, {
          frameWidth: sheet.sheet.frameWidth,
          frameHeight: sheet.sheet.frameHeight,
        });
        continue;
      }
      const clickSheet = CLICK_SHEETS[name];
      if (clickSheet) {
        queueSpritesheet(this.scene, clickSheet.url, {
          frameWidth: clickSheet.frameWidth,
          frameHeight: clickSheet.frameHeight,
        });
        if (clickSheet.idle) {
          queueSpritesheet(this.scene, clickSheet.idle.url, {
            frameWidth: clickSheet.idle.frameWidth,
            frameHeight: clickSheet.idle.frameHeight,
          });
        }
        continue;
      }
      if (name === "Rock Golem") {
        queueSpritesheet(this.scene, golemSheet, {
          frameWidth: 34,
          frameHeight: 42,
        });
        continue;
      }
      const expiring = EXPIRING_COLLECTIBLES[name];
      if (expiring) {
        [
          expiring.images.full,
          expiring.images.half,
          expiring.images.done,
          expiring.activeIcon?.src,
          SUNNYSIDE.icons.dig_icon,
          SUNNYSIDE.icons.expression_alerted,
          SUNNYSIDE.icons.click_icon,
        ]
          .filter((url): url is string => !!url)
          .forEach((url) => queueImage(this.scene, url));
        continue;
      }
      if (name === "Gold Egg") queueArt(this.scene, goldenCockerel);
      if (name === "Community Bin") {
        queueImage(this.scene, SUNNYSIDE.building.basicComposter);
        queueImage(this.scene, SUNNYSIDE.building.basicComposting);
      }
      if (name === "Maneki Neko") queueImage(this.scene, shadow16);
      if (name === "Magic Bean") {
        [
          SUNNYSIDE.crops.magicBeanplanted,
          SUNNYSIDE.crops.magicBeangrowing,
          SUNNYSIDE.crops.magicBeanready,
        ].forEach((url) => queueImage(this.scene, url));
      }
      const art = this.artFor(name, item, grid, slice, Date.now());
      if (art) queueArt(this.scene, art.texture);
      if (art?.spec?.shadow?.art) queueImage(this.scene, art.spec.shadow.art);
    }
    if (slice.landscaping) {
      for (const { name } of placements) {
        const readonlySpec = READONLY_COLLECTIBLE_SPECS[name];
        if (readonlySpec) {
          queueImage(this.scene, readonlySpec.art ?? ITEM_DETAILS[name].image);
        }
      }
    }
    // The "!" and click helpers that beds, projects, Maneki Neko and the
    // Magic Bean draw: plain img icons in the DOM, always available.
    queueImage(this.scene, SUNNYSIDE.icons.expression_alerted);
    queueImage(this.scene, SUNNYSIDE.icons.click_icon);
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const liveKeys = new Set(
      placements.map(({ name, item }) => `${name}#${item.id}`),
    );
    for (const [key, objects] of this.nodes) {
      if (liveKeys.has(key)) continue;
      this.destroyNode(objects);
      this.nodes.delete(key);
    }

    this.lastGrid = grid;
    this.lastSlice = slice;
    // Before any depth below: collectibleDepth depends on edit mode.
    this.landscaping = slice.landscaping;
    this.timed.clear();
    this.placementIndex.clear();

    const now = Date.now();
    for (const [order, { name, item }] of placements.entries()) {
      const key = `${name}#${item.id}`;
      this.placementIndex.set(key, { name, item });
      if (this.isTimeSensitive(name, item, now)) this.timed.add(key);
      const dimensions = COLLECTIBLES_DIMENSIONS[name];
      const box = gridRectToWorld(item.coordinates!, dimensions);

      let objects = this.nodes.get(key);
      if (!objects) {
        const zone = this.scene.add
          .zone(0, 0, box.width, box.height)
          .setOrigin(0, 0);
        makeClickable(
          this.scene,
          zone,
          () => this.onCollectibleClick(name, item.id),
          {
            // [Land.tsx:547] collectibles keep clicks while visiting.
            visitClickable: true,
            onHoverChange: (hovered) =>
              this.onCollectibleHover(name, item.id, hovered),
            glow: () => this.glowTarget(name, item.id),
            affordance: () =>
              this.nodes.get(key)?.inert ? "default" : "pointer",
          },
        );
        objects = { name, box, zone, order };
        this.nodes.set(key, objects);
        this.openConstructingIfJustPlaced(name, item, now);
      }
      objects.box = box;
      objects.order = order;
      objects.zone.setPosition(box.x, box.y);
      objects.zone.setSize(box.width, box.height);
      objects.zone.setDepth(this.depthFor(objects));
      this.applyCursor(objects, name, item, now);

      this.renderNode(objects, name, item, grid, slice, now);
      this.fitZoneToArt(objects);
    }
    // Objects (re)created mid-drag must stay hidden.
    this.applyMovingVisibility();
  }

  /** [collectibleDepth] for one of this renderer's nodes. */
  private depthFor(objects: NodeObjects): number {
    return collectibleDepth({
      name: objects.name,
      box: objects.box,
      order: objects.order,
      location: this.scene.location,
      landscaping: this.landscaping,
    });
  }

  /**
   * [Collectible.tsx / each component's img onClick] the drawn art is a
   * click target as well as the placement box, so art that overhangs its
   * box (a scarecrow's head, a tall tree) clicks too.
   */
  private fitZoneToArt(objects: NodeObjects) {
    const art = objects.sheet ?? objects.art;
    const { box, zone } = objects;
    if (!art?.visible) return;
    const bounds = art.getBounds();
    // [GenieLamp.tsx] only the lamp img clicks, not its 2x1 cell.
    if (objects.name === "Genie Lamp") {
      zone.setPosition(bounds.x, bounds.y);
      zone.setSize(bounds.width, bounds.height);
      return;
    }
    const left = Math.min(box.x, bounds.x);
    const top = Math.min(box.y, bounds.y);
    const right = Math.max(box.x + box.width, bounds.right);
    const bottom = Math.max(box.y + box.height, bounds.bottom);
    zone.setPosition(left, top);
    zone.setSize(right - left, bottom - top);
  }

  private renderNode(
    objects: NodeObjects,
    name: CollectibleName,
    item: PlacedItem,
    grid: GameGrid,
    slice: Slice,
    now: number,
  ) {
    this.renderNodeArt(objects, name, item, grid, slice, now);
    // A painted collectible draws a recoloured copy of whatever art it has.
    [objects.art, objects.sheet].forEach((object) => {
      if (object?.active) applyPaint(this.scene, object, item.paint);
    });
  }

  private renderNodeArt(
    objects: NodeObjects,
    name: CollectibleName,
    item: PlacedItem,
    grid: GameGrid,
    slice: Slice,
    now: number,
  ) {
    const { box } = objects;
    this.landscaping = slice.landscaping;

    // [Collectible.tsx LandscapingCollectible] while landscaping a few
    // collectibles swap their live component for a plain image. Switching
    // either way drops whatever the other mode drew, so neither inherits
    // the other's objects (a sheet, a shadow, a "!").
    const readonlySpec = slice.landscaping
      ? READONLY_COLLECTIBLE_SPECS[name]
      : undefined;
    if (!!objects.readonly !== !!readonlySpec) {
      this.clearNodeVisuals(objects);
      objects.readonly = !!readonlySpec;
    }
    if (readonlySpec) {
      this.renderReadonlyNode(objects, name, item, readonlySpec);
      return;
    }

    // [Collectible.tsx:122-150] whatever the art, a collectible under
    // construction draws at opacity 50 with its progress bar.
    const sheetCfg = SHEET_COLLECTIBLES[name];
    if (sheetCfg) {
      this.renderSheetNode(objects, item, sheetCfg, now);
      this.syncConstructing(objects, item, now);
      return;
    }

    const expiring = EXPIRING_COLLECTIBLES[name];
    if (expiring) {
      this.renderExpiringNode(objects, name, item, expiring, now);
      this.syncConstructing(objects, item, now);
      return;
    }

    const clickSheet = CLICK_SHEETS[name];
    if (clickSheet) {
      this.renderClickSheetNode(objects, name, item, clickSheet);
      this.syncConstructing(objects, item, now);
      return;
    }

    // [RockGolem.tsx] state-driven: standing idle loop until any stone is
    // mined, then the closing animation.
    if (name === "Rock Golem") {
      this.renderRockGolem(objects, item);
      this.syncConstructing(objects, item, now);
      return;
    }

    const art = this.artFor(name, item, grid, slice, now);
    // Animated art loads under its strip's key, not the original GIF URL.
    if (!art || !this.scene.textures.exists(artTexture(art.texture))) return;

    const depth = this.depthFor(objects);

    // The click zone follows the art's band so a ground tile under an
    // entity (e.g. the plaza tile beneath a Town Sign) never steals the
    // click — the DOM gets this for free from element z-order.
    objects.zone.setDepth(depth);

    // Animated GIF art (fountain, beavers, moles, Kuebiko...) plays its
    // converted strip; everything else stays a plain Image.
    const resolved = resolveArtObject(this.scene, objects.art, art.texture);
    if (!resolved) return;
    objects.art = resolved;
    const image = resolved;
    image.setDepth(depth);

    if (name === "Town Sign") this.refreshSignText(objects, item, depth);

    const spec = art.spec;
    objects.shadow?.destroy();
    objects.shadow = undefined;

    if (art.tile) {
      // Full 16x16 tile [Fence.tsx / Tiles.tsx]. Tiles must tessellate, so
      // this one genuinely is a fit-to-tile draw, not a display width. The
      // quarter-pixel overdraw hides the hairline seams that appear between
      // adjacent tiles at fractional user zooms (each quad's edges round to
      // device pixels independently); NEAREST sampling just repeats the
      // border pixel, so the stretch is invisible.
      // Floor tiles are a pixel taller than wide (a 1px lip, 16x17); the
      // DOM [Tiles.tsx] draws them 16 wide from the box top and lets the lip
      // hang below, so they keep their aspect. Fences [Fence.tsx] fill the
      // 16x16 square.
      const tileW = WORLD_TILE + 0.25;
      image.setOrigin(0, 0);
      image.setDisplaySize(
        tileW,
        TILE_NAMES.has(name)
          ? (tileW * image.frame.height) / image.frame.width
          : tileW,
      );
      image.setPosition(box.x, box.y);
    } else if (spec) {
      const width = spec.width;
      image.setOrigin(0, 1);
      // [React is the reference] the DOM draws the art at its display width
      // even where the asset is wider or narrower (Wagon
      // 39 -> 28); native pixels drew those visibly bigger than /play.
      fitWidth(image, width);
      let x: number;
      if (spec.centeredIn !== undefined) {
        x = box.x + (spec.left ?? 0) + (spec.centeredIn - width) / 2;
      } else if (spec.centered) {
        // [e.g. RoyalThrone.tsx] left-1/2 -translate-x-1/2 in the box.
        x = box.x + (box.width - width) / 2;
      } else if (spec.right !== undefined) {
        x = box.x + box.width - spec.right - width;
      } else {
        x = box.x + (spec.left ?? 0);
      }
      // Bottom-anchored art; a spec with `top` (the DOM positioned it from
      // the box top) puts its top edge there instead.
      const y =
        spec.top !== undefined
          ? box.y + spec.top + image.displayHeight
          : box.y + box.height - (spec.bottom ?? 0);
      image.setPosition(x, y);

      if (spec.shadow) {
        const shadow = this.scene.add
          .image(0, 0, spec.shadow.art ?? shadowArt)
          .setOrigin(0, 1)
          .setDepth(depth - 0.5);
        const shadowShift = nativeScale(shadow, spec.shadow.width);
        const sx =
          spec.shadow.right !== undefined
            ? box.x + box.width - spec.shadow.right - spec.shadow.width
            : box.x + (spec.shadow.left ?? 0);
        shadow.setPosition(
          sx + shadowShift,
          box.y + box.height - (spec.shadow.bottom ?? 0),
        );
        objects.shadow = shadow;
      }
    } else if (isPlaceableFlower(name)) {
      // [PlaceableFlower.tsx] centred in the tile, bottom 2.
      const width = flowerPixelWidth(name);
      image.setOrigin(0, 1);
      const flowerShift = nativeScale(image, width);
      image.setPosition(
        box.x + (16 - width) / 2 + flowerShift,
        box.y + box.height - 2,
      );
    } else {
      // Template fallback [TemplateCollectible.tsx]: natural width, centred.
      // The drawn frame, not the source image: an animated strip's source
      // is the padded sheet [core/assets.ts].
      const natural = image.frame.width;
      image.setOrigin(0, 1);
      image.setScale(1);
      image.setPosition(
        box.x + box.width / 2 - natural / 2,
        box.y + box.height,
      );
      // Keep template art in the DOM's band even for TEMPLATE_SET misses.
      void TEMPLATE_SET;
    }

    image.setFlipX(!!item.flipped);

    // [GenieLamp.tsx] saturate-50 once rubbed.
    if (name === "Genie Lamp") {
      const rubbed = ((item as { rubbedCount?: number }).rubbedCount ?? 0) > 0;
      if (rubbed && !objects.grayscaled) {
        applyColorFilter(image, "saturate50");
        objects.grayscaled = true;
      } else if (!rubbed && objects.grayscaled) {
        clearColorFilter(image);
        objects.grayscaled = false;
      }
    }

    // [WeatherProtection.tsx] a spent shield greys out and raises the "!"
    // that opens its renewal modal (only before the Weather feature, which
    // makes them decorations). [WeatherItem.tsx] a weather item used on an
    // event that has ended does the same.
    if (
      WEATHER_PROTECTION.includes(name as WeatherShopItem) ||
      isWeatherItemName(name)
    ) {
      const spent = this.isWeatherSpent(name, item, now);
      if (spent && !objects.grayscaled) {
        applyColorFilter(image, "grayscale");
        objects.grayscaled = true;
      } else if (!spent && objects.grayscaled) {
        clearColorFilter(image);
        objects.grayscaled = false;
      }
      const wanted = spent ? SUNNYSIDE.icons.expression_alerted : undefined;
      // The "!" is a child of the item, so it follows a move.
      const iconX = box.x + (box.width - 4) / 2;
      const iconY = box.y - 12;
      if (
        objects.expiryIcon &&
        (objects.expiryIcon.texture.key !== wanted ||
          objects.expiryIconAt !== `${iconX},${iconY}`)
      ) {
        objects.expiryIcon.destroy();
        objects.expiryIcon = undefined;
      }
      if (wanted && !objects.expiryIcon && this.scene.textures.exists(wanted)) {
        objects.expiryIcon = this.scene.add
          .image(iconX, iconY, wanted)
          .setOrigin(0, 0)
          .setDepth(depth + 1);
        objects.expiryIconAt = `${iconX},${iconY}`;
        nativeScale(objects.expiryIcon, 4);
        // [WeatherProtection.tsx / WeatherItem.tsx] `ready` with animations on.
        this.shakeAlert(objects.expiryIcon);
      }
    }

    // The Golden Shrine is the Obsidian Shrine too: the same "!" while crops
    // are ready for its bulk harvest, centred above the art. Only its owner
    // can open the shrine, so a visitor sees none.
    if (name === "Golden Shrine") {
      const game = this.bridge.select((state) => state.context.state);
      this.syncShrineAlert(
        objects,
        !slice.landscaping &&
          !this.isVisiting() &&
          Object.keys(getCropsToHarvest(game, now).readyCrops).length > 0,
        box.x + box.width / 2 - 2,
        image.y - image.displayHeight - 8,
        depth,
      );
    }

    // [Bed.tsx] pulsating unlock icon when this bed can host a new farmhand.
    if (name in BED_FARMHAND_COUNT) {
      const game = this.bridge.select((state) => state.context.state);
      // [Bed.tsx] `canSleepHere && !isLandscaping`.
      const wanted =
        !slice.landscaping && this.canSleepHere(name as BedName, game)
          ? SUNNYSIDE.icons.click_icon
          : undefined;
      if (objects.expiryIcon?.texture.key !== wanted) {
        objects.expiryIconTween?.remove();
        objects.expiryIconTween = undefined;
        objects.expiryIcon?.destroy();
        objects.expiryIcon = undefined;
      }
      const isTwoWide = name === "Double Bed" || name === "Pearl Bed";
      // [Bed.tsx] 14 wide at left 8 (16 on two-wide beds), bottom 0 of the
      // box; the whole box mirrors when the bed is flipped. Native pixels
      // centred on that slot [core/pixelArt.ts], pulsing about its centre.
      const iconLeft = isTwoWide ? 16 : 8;
      const slotLeft = item.flipped ? box.width - iconLeft - 14 : iconLeft;
      const placeIcon = (icon: Phaser.GameObjects.Image) =>
        icon
          .setPosition(
            box.x + slotLeft + 7,
            box.y + box.height - icon.frame.height / 2,
          )
          .setFlipX(!!item.flipped)
          .setDepth(depth + 2);
      // [Bed.tsx] the icon is a child of the bed, so it follows a move.
      if (objects.expiryIcon) placeIcon(objects.expiryIcon);
      (objects.expiryIconTween as Pulse | undefined)?.reapply?.();
      if (wanted && !objects.expiryIcon && this.scene.textures.exists(wanted)) {
        const icon = this.scene.add.image(0, 0, wanted).setOrigin(0.5, 0.5);
        icon.setScale(1);
        placeIcon(icon);
        // [Collectible.tsx InProgressCollectible] the bed sits in a
        // pointer-events-none wrapper while constructing: its click opens
        // the constructing panel instead.
        makeClickable(
          this.scene,
          icon,
          () => {
            const current = this.placementIndex.get(`${name}#${item.id}`);
            if ((current?.item.readyAt ?? 0) > Date.now()) {
              this.onCollectibleClick(name, item.id);
              return;
            }
            this.bridge.farmModal.open("bedFarmhand", { name });
          },
          // [Bed.tsx] the unlock icon highlights on hover.
          { glow: () => icon },
        );
        // [Bed.tsx:187] animate-pulsate, ungated.
        objects.expiryIconTween = pulsate(this.scene, icon);
        objects.expiryIcon = icon;
      }
    }

    // [Wardrobe.tsx:28-37] the pulsating click hint until the wardrobe is
    // first opened: width 18, bottom 0, right -8. Own farm only.
    if (name === "Wardrobe") {
      let opened = true;
      try {
        opened = !!localStorage.getItem("hasOpenedNewWardrobe");
      } catch {
        // storage unavailable — no hint
      }
      const visiting = this.bridge.select(
        (state) => state.context.visitorId !== undefined,
      );
      const wanted =
        !opened && !visiting ? SUNNYSIDE.icons.click_icon : undefined;
      if (objects.expiryIcon && !wanted) {
        objects.expiryIcon.destroy();
        objects.expiryIcon = undefined;
      }
      const x = box.x + box.width + 8 - 18;
      if (wanted && !objects.expiryIcon && this.scene.textures.exists(wanted)) {
        const icon = this.scene.add.image(0, 0, wanted).setOrigin(0, 1);
        nativeScale(icon, 18);
        icon.setPosition(x, box.y + box.height);
        makeClickable(this.scene, icon, () =>
          this.onCollectibleClick(name, item.id),
        );
        objects.expiryIconTween = pulsate(this.scene, icon);
        objects.expiryIcon = icon;
      }
      objects.expiryIcon
        ?.setPosition(x, box.y + box.height)
        .setDepth(depth + 2);
      (objects.expiryIconTween as Pulse | undefined)?.reapply?.();
    }

    // [Bean.tsx] "!" over a ready bean (width 4, left 14, bottom 26).
    if (name === "Magic Bean") {
      const ready = getBeanStates(name, item.createdAt ?? 0).isReady;
      const wanted = ready ? SUNNYSIDE.icons.expression_alerted : undefined;
      if (objects.expiryIcon?.texture.key !== wanted) {
        objects.expiryIcon?.destroy();
        objects.expiryIcon = undefined;
      }
      if (wanted && !objects.expiryIcon && this.scene.textures.exists(wanted)) {
        objects.expiryIcon = this.scene.add
          .image(box.x + 14, box.y + box.height - 26, wanted)
          .setOrigin(0, 1)
          .setDepth(depth + 1);
        nativeScale(objects.expiryIcon, 4);
        // [Bean.tsx] animate-float with animations on.
        this.floatAlert(objects.expiryIcon);
      }
    }

    // [ManekiNeko.tsx:66-80,130] "!" while the daily shake is available.
    // The cooldown is global: one shaken today hides every cat's "!".
    if (name === "Maneki Neko") {
      const game = this.bridge.select((state) => state.context.state);
      const shakeable = [
        ...(game.collectibles["Maneki Neko"] ?? []),
        ...(game.home.collectibles["Maneki Neko"] ?? []),
        ...(game.interior?.ground.collectibles["Maneki Neko"] ?? []),
        ...(game.interior?.level_one?.collectibles["Maneki Neko"] ?? []),
      ].every((maneki) =>
        canShake((maneki as { shakenAt?: number }).shakenAt || 0),
      );
      const wanted = shakeable ? SUNNYSIDE.icons.expression_alerted : undefined;
      if (objects.expiryIcon?.texture.key !== wanted) {
        objects.expiryIcon?.destroy();
        objects.expiryIcon = undefined;
      }
      if (wanted && !objects.expiryIcon && this.scene.textures.exists(wanted)) {
        objects.expiryIcon = this.scene.add
          .image(box.x + (box.width - 4) / 2, box.y - 10, wanted)
          .setOrigin(0, 0)
          .setDepth(depth + 1);
        nativeScale(objects.expiryIcon, 4);
        // [ManekiNeko.tsx] `ready` with animations on.
        this.shakeAlert(objects.expiryIcon);
      }
    }

    // [Monument.tsx / Project.tsx] cheer progress bar while the project is
    // incomplete. A village project that is placed but not started has no
    // bar; it and a finished one carry a "!" instead.
    if (name in REQUIRED_CHEERS) {
      const project = name as MonumentName;
      const cheers = slice.villageProjects[project]?.cheers ?? 0;
      const required = REQUIRED_CHEERS[project];
      const villageProject = isVillageProject(name);
      const inactive = villageProject && !slice.villageProjects[project];
      this.syncProjectAlert(
        objects,
        villageProject && (inactive || cheers >= required),
        name.endsWith("Pot"),
        depth,
      );
      const machine = this.bridge.select((state) => state);
      this.syncHelpDisc(
        objects,
        item,
        slice.visiting &&
          !_hasCheeredToday(project)(machine) &&
          cheers < required &&
          !inactive,
        slice.hasCheers,
        depth,
      );
      // [Monument.tsx] a monument's bar goes once it is complete; [Project.tsx]
      // a started village project keeps its bar (at 100%) until collected.
      if (!inactive && (villageProject || cheers < required)) {
        // [Project.tsx / Monument.tsx] a 20px wrapper at bottom-2 left-1/2;
        // the bar's className replaces its own `absolute`, so it is a block
        // (20px less its ml-1) pulled back by half of that width, and its top
        // edge sits on the wrapper's bottom-2 line.
        const marginLeft = 4 / PIXEL_SCALE;
        const barX = box.x + box.width / 2 + marginLeft - (20 - marginLeft) / 2;
        const barY = box.y + box.height - 8 / PIXEL_SCALE;
        objects.cheerBar ??= new ProgressBarSprite(this.scene, {
          x: barX,
          y: barY,
          formatLength: "full",
          type: "quantity",
          depth: depth + 2,
        });
        objects.cheerBar.setPosition(barX, barY);
        objects.cheerBar.set(Math.round((cheers / required) * 100), 0);
      } else if (objects.cheerBar) {
        objects.cheerBar.destroy();
        objects.cheerBar = undefined;
      }
    }

    // [styles.css `.flipped img`] icons drawn as imgs mirror in place too.
    objects.expiryIcon?.setFlipX(!!item.flipped);

    // [CommunityBin.tsx VisitorBin] today's drops, a 15x7 bar at top -2,
    // left 8.5 of the bin's box, once the visitor's copy of the bin loads.
    if (name === "Community Bin") {
      const view = this.isVisiting() ? this.bridge.communityBin.get() : null;
      if (view) {
        const barX = box.x + 8.5;
        const barY = box.y - 2;
        objects.bar ??= new ProgressBarSprite(this.scene, {
          x: barX,
          y: barY,
          formatLength: "full",
          type: "progress",
          depth: depth + 2,
        });
        objects.bar.setPosition(barX, barY);
        objects.bar.set(view.percentage, 0);
      } else if (objects.bar) {
        objects.bar.destroy();
        objects.bar = undefined;
      }
    }

    image.setAlpha(1);
    this.syncConstructing(objects, item, now);
  }

  /**
   * In-progress [Collectible.tsx InProgressCollectible]: the art (and what
   * rides on it) at opacity 50, plus the build bar while timers show.
   */
  private syncConstructing(
    objects: NodeObjects,
    item: PlacedItem,
    now: number,
  ) {
    const { box } = objects;
    // Not while landscaping, which renders the placed component at full
    // opacity [Collectible.tsx LandscapingCollectible].
    const constructing = !this.landscaping && (item.readyAt ?? 0) > now;
    const art = objects.sheet ?? objects.art;
    if (constructing) {
      art?.setAlpha(0.5);
      objects.shadow?.setAlpha(0.5);
      objects.expiryIcon?.setAlpha(0.5);
    } else if (objects.wasConstructing) {
      art?.setAlpha(1);
      objects.shadow?.setAlpha(1);
      objects.expiryIcon?.setAlpha(1);
    }
    objects.wasConstructing = constructing;
    if (constructing && this.bridge.ui.get().showTimers) {
      const total = ((item.readyAt ?? 0) - (item.createdAt ?? 0)) / 1000;
      const left = ((item.readyAt ?? 0) - now) / 1000;
      const barX = box.x + box.width / 2 - 8;
      const barY = box.y + box.height - 7;
      objects.buildBar ??= new ProgressBarSprite(this.scene, {
        x: barX,
        y: barY,
        formatLength: "short",
        depth: objects.zone.depth + 2,
      });
      objects.buildBar.setPosition(barX, barY);
      objects.buildBar.set(total > 0 ? (1 - left / total) * 100 : 0, 0);
    } else if (objects.buildBar) {
      objects.buildBar.destroy();
      objects.buildBar = undefined;
    }
  }

  /**
   * Expiring boost [TimeWarpTotem.tsx / SuperTotem.tsx / Hourglass.tsx]:
   * staged art, expiry countdown bar (buff -> error), pulsing fast-forward
   * while active, dig icon (burn) or "!" (renew waiting in chest) once
   * expired, grayscale on the expired art.
   */
  private renderExpiringNode(
    objects: NodeObjects,
    name: CollectibleName,
    item: PlacedItem,
    cfg: NonNullable<(typeof EXPIRING_COLLECTIBLES)[CollectibleName]>,
    now: number,
  ) {
    if (!isExpiringCollectible(name)) return;
    const { box } = objects;
    const depth = this.depthFor(objects);
    const game = this.bridge.select((state) => state.context.state);

    // Extensions bank extra time on the placement [getCollectibleExpiry].
    const expiresAt = getCollectibleExpiry({ name, collectible: item });
    const duration = EXPIRY_COOLDOWNS[name] + (item.extendedMs ?? 0);
    // [Hourglass.tsx / SuperTotem.tsx useCountdown] whole seconds, rounded up.
    const secondsToExpire = Math.ceil((expiresAt - now) / 1000);
    const hasExpired = secondsToExpire <= 0;
    const hasReplacement = !!this.chestItems(game)[name]?.gt(0);

    const texture = hasExpired
      ? (cfg.images.done ?? cfg.images.full)
      : secondsToExpire < duration / 2000 && cfg.images.half
        ? cfg.images.half
        : cfg.images.full;
    if (!this.scene.textures.exists(texture)) return;

    if (!objects.art) {
      objects.art = this.scene.add.image(0, 0, texture);
    }
    const image = objects.art;
    // DOM: filter grayscale(100%) on the expired art, baked once.
    const grayKey = hasExpired
      ? grayscaleTexture(this.scene, texture)
      : undefined;
    image.setTexture(grayKey ?? texture);
    image.setDepth(depth);
    image.setOrigin(0, 1);
    nativeScale(image, cfg.width);
    const x =
      cfg.left !== undefined
        ? box.x + cfg.left
        : box.x + (box.width - cfg.width) / 2;
    // [styles.css `.flipped img`] a flipped collectible mirrors each of its
    // images in place; nothing moves.
    const mirrored = !!item.flipped;
    image.setFlipX(mirrored);
    image.setPosition(x, box.y + box.height - cfg.bottom);
    image.setAlpha(1);

    // The filter pipeline only when the texture couldn't be baked.
    if (hasExpired && !objects.grayscaled) {
      if (!grayKey) applyColorFilter(image, "grayscale");
      objects.grayscaled = true;
      // the countdown bar flips buff -> error at the same moment
      objects.bar?.destroy();
      objects.bar = undefined;
    } else if (!hasExpired && objects.grayscaled) {
      clearColorFilter(image);
      objects.grayscaled = false;
      objects.bar?.destroy();
      objects.bar = undefined;
    }

    if (cfg.shadow) {
      if (!objects.shadow) {
        objects.shadow = this.scene.add.image(0, 0, shadowArt).setOrigin(0, 1);
      }
      objects.shadow.setDepth(depth - 0.5);
      nativeScale(objects.shadow, 12);
      // [Hourglass.tsx] 12px centred, bottom -1.6.
      objects.shadow.setPosition(
        box.x + (box.width - 12) / 2,
        box.y + box.height + 1.6,
      );
    }

    // Status icon: fast-forward (active totems), dig (expired, burnable) or
    // "!" (expired, renewable). Rebuilt when the wanted icon changes.
    const wanted = hasExpired
      ? cfg.renewFlow === "petShrine" || hasReplacement
        ? SUNNYSIDE.icons.expression_alerted
        : SUNNYSIDE.icons.dig_icon
      : cfg.activeIcon?.src;
    if (wanted !== SUNNYSIDE.icons.expression_alerted) {
      this.dropStaleIconTween(objects);
    }
    if (objects.expiryIcon?.texture.key !== wanted) {
      objects.expiryIconTween?.remove();
      objects.expiryIconTween = undefined;
      objects.expiryIcon?.destroy();
      objects.expiryIcon = undefined;
    }
    if (wanted && !objects.expiryIcon && this.scene.textures.exists(wanted)) {
      const icon = this.scene.add
        .image(0, 0, wanted)
        .setOrigin(0, 0)
        .setDepth(depth + 1);
      if (!hasExpired && cfg.activeIcon) {
        nativeScale(icon, cfg.activeIcon.width);
        icon.setPosition(
          box.x + cfg.activeIcon.left,
          box.y + cfg.activeIcon.top,
        );
        // [TimeWarpTotem.tsx:173] animate-pulse, ungated: opacity
        // 1 -> 0.5 -> 1 over 2s.
        objects.expiryIconTween = this.scene.tweens.add({
          targets: icon,
          alpha: 0.5,
          duration: 1000,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      } else if (wanted === SUNNYSIDE.icons.dig_icon) {
        // dig icon: 18px, right -8, top -8 of the box
        nativeScale(icon, 18);
        icon.setPosition(box.x + box.width + 8 - 18, box.y - 8);
        // [TimeWarpTotem.tsx:91] animate-pulsate, ungated.
        objects.expiryIconTween = pulsate(this.scene, icon);
      } else {
        // "!" centred above; shrines sit it at top -20 [PetShrine.tsx],
        // with the `ready` shake when animations are on.
        fitWidth(icon, 4);
        icon.setPosition(
          box.x + (box.width - 4) / 2,
          box.y + (cfg.alertTop ?? -12),
        );
        this.shakeAlert(icon);
      }
      objects.expiryIcon = icon;
    }
    // [styles.css `.flipped img`] the status icons are imgs too.
    objects.expiryIcon?.setFlipX(mirrored);

    // Expiry countdown bar: bottom-left for totems/hourglasses, centred
    // (bottom -3) for shrines, which also show it while active. The shrine's
    // wrapper has no height (the bar inside is absolute), so the bar's TOP
    // edge sits 3px below the box.
    const showBar =
      this.bridge.ui.get().showTimers &&
      (cfg.activeBar || hasExpired || !cfg.renewFlow);
    if (showBar) {
      const percentage = Math.min(
        100,
        Math.max(0, 100 - (secondsToExpire / (duration / 1000)) * 100),
      );
      const barX = cfg.activeBar ? box.x + box.width / 2 - 7.5 : box.x;
      // [Hourglass.tsx] an hourglass's bar wrapper has no height either, so
      // its bar hangs from the box's bottom edge.
      const barY = cfg.activeBar
        ? box.y + box.height + 3
        : name.endsWith("Hourglass")
          ? box.y + box.height
          : box.y + box.height - 7;
      const type = hasExpired
        ? "error"
        : cfg.renewFlow === "petShrine"
          ? "progress"
          : "buff";
      objects.bar ??= new ProgressBarSprite(this.scene, {
        x: barX,
        y: barY,
        formatLength: "medium",
        type,
        depth: depth + 2,
      });
      objects.bar.setPosition(barX, barY);
      objects.bar.set(percentage, Math.max(0, secondsToExpire));
    } else if (objects.bar) {
      objects.bar.destroy();
      objects.bar = undefined;
    }

    // [ObsidianShrine.tsx] "!" at left-4 -top-12 (16 / 48 CSS px) while any
    // plot is ready for the shrine's bulk harvest. Re-checked on the 1s pass
    // (expiring nodes are time-sensitive): crops ripening change no state.
    // It bobs [animate-float].
    // Only the active shrine: the expired one draws just its own centred
    // "!" [ObsidianShrine.tsx returns before this alert when expired].
    this.syncShrineAlert(
      objects,
      name === "Obsidian Shrine" &&
        !hasExpired &&
        Object.keys(getCropsToHarvest(game, now).readyCrops).length > 0,
      box.x + 16 / PIXEL_SCALE,
      box.y - 48 / PIXEL_SCALE,
      depth,
    );
  }

  /**
   * [ObsidianShrine.tsx] the floating "!" over a shrine whose bulk harvest has
   * crops waiting. The Golden Shrine grants the same harvest, so it shares it.
   */
  private syncShrineAlert(
    objects: NodeObjects,
    wanted: boolean,
    x: number,
    y: number,
    depth: number,
  ) {
    const texture = SUNNYSIDE.icons.expression_alerted;
    if (!wanted || !this.scene.textures.exists(texture)) {
      objects.shrineAlert?.destroy();
      objects.shrineAlert = undefined;
      return;
    }
    if (objects.shrineAlert) return;
    const alert = this.scene.add
      .image(x, y, texture)
      .setOrigin(0, 0)
      .setDepth(depth + 3);
    fitWidth(alert, 4);
    // [ObsidianShrine.tsx] animate-float, whatever the setting.
    this.floatAlert(alert, true);
    objects.shrineAlert = alert;
  }

  /** [WickerMan.tsx / TomatoBombard.tsx] idle until clicked, then a burst. */
  private renderClickSheetNode(
    objects: NodeObjects,
    name: CollectibleName,
    item: PlacedItem,
    cfg: NonNullable<(typeof CLICK_SHEETS)[CollectibleName]>,
  ) {
    const { box } = objects;
    if (!this.scene.textures.exists(cfg.url)) return;
    const depth = this.depthFor(objects);

    if (!objects.sheet) {
      const burstKey = `${cfg.url}-burst`;
      if (!this.scene.anims.exists(burstKey)) {
        this.scene.anims.create({
          key: burstKey,
          frames: this.scene.anims.generateFrameNumbers(cfg.url, cfg.frames),
          frameRate: cfg.fps,
        });
      }
      const idle = cfg.idle;
      if (idle && !this.scene.anims.exists(`${idle.url}-idle`)) {
        this.scene.anims.create({
          key: `${idle.url}-idle`,
          frames: this.scene.anims.generateFrameNumbers(idle.url, idle.frames),
          frameRate: idle.fps,
          repeat: -1,
        });
      }
      const sprite = this.scene.add
        .sprite(0, 0, idle?.url ?? cfg.url, 0)
        .setOrigin(0, 1);
      objects.sheet = sprite;
    }
    const sprite = objects.sheet;
    const playingBurst =
      sprite.anims.isPlaying && sprite.texture.key === cfg.url;
    if (!playingBurst) {
      const idle = cfg.idle;
      if (idle) {
        if (sprite.texture.key !== idle.url) sprite.setTexture(idle.url, 0);
        sprite.setScale(idle.width / idle.frameWidth);
        sprite.setPosition(box.x + idle.left, box.y + box.height - cfg.bottom);
      } else {
        if (sprite.texture.key !== cfg.url) sprite.setTexture(cfg.url, 0);
        sprite.setScale(cfg.width / cfg.frameWidth);
        sprite.setPosition(box.x + cfg.left, box.y + box.height - cfg.bottom);
      }
    }
    sprite.setDepth(depth);
    // [SpriteAnimator] a sheet is a background-image div, which the DOM's
    // `.flipped img` rule never mirrors.
    sprite.setFlipX(false);
  }

  /** Play the click burst for a CLICK_SHEETS collectible. */
  private playClickSheet(name: CollectibleName, id: string) {
    const cfg = CLICK_SHEETS[name];
    const objects = this.nodes.get(`${name}#${id}`);
    const sprite = objects?.sheet;
    if (!cfg || !sprite || !this.scene.textures.exists(cfg.url)) return;
    if (sprite.anims.isPlaying && sprite.texture.key === cfg.url) return;
    const { box } = objects!;
    sprite.setTexture(cfg.url, 0);
    sprite.setScale(cfg.width / cfg.frameWidth);
    sprite.setPosition(box.x + cfg.left, box.y + box.height - cfg.bottom);
    sprite.play(`${cfg.url}-burst`);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (!sprite.active) return;
      const slice = this.bridge.select((state) => this.selector(state));
      const item = (slice.collectibles[name] ?? []).find(
        (placed) => placed.id === id,
      );
      if (item && objects) this.renderClickSheetNode(objects, name, item, cfg);
      // [TomatoBombard.tsx] the idle sheet has autoplay={false}: after the
      // burst it is back on its still first frame, never looping.
    });
  }

  /**
   * [RockGolem.tsx] standing loop or closing one-shot. SpriteAnimator's
   * startAt is 1-based and it stops before showing endAt, so `endAt={8}`
   * plays frames 0-7 and `startAt={8} endAt={23}` plays 7-22.
   */
  private renderRockGolem(objects: NodeObjects, item: PlacedItem) {
    const { box } = objects;
    if (!this.scene.textures.exists(golemSheet)) return;
    const depth = this.depthFor(objects);
    const game = this.bridge.select((state) => state.context.state);
    const someStonesMined = Object.values(game.stones).some(
      (stone) => !canMine(stone, stone.name ?? "Stone Rock", game),
    );

    for (const [key, frames, fps, repeat] of [
      ["golem-standing", { start: 0, end: 7 }, 6, -1],
      ["golem-closing", { start: 7, end: 22 }, 10, 0],
    ] as const) {
      if (!this.scene.anims.exists(key)) {
        this.scene.anims.create({
          key,
          frames: this.scene.anims.generateFrameNumbers(golemSheet, frames),
          frameRate: fps,
          repeat,
        });
      }
    }

    if (!objects.sheet) {
      objects.sheet = this.scene.add
        .sprite(0, 0, golemSheet, 0)
        .setOrigin(0, 1);
    }
    const sprite = objects.sheet;
    sprite.setScale(34 / 34);
    // right 0 of the box
    sprite.setPosition(box.x + box.width - 34, box.y + box.height);
    sprite.setDepth(depth);
    // [SpriteAnimator] a sheet is a background-image div, which the DOM's
    // `.flipped img` rule never mirrors.
    sprite.setFlipX(false);
    const wanted = someStonesMined ? "golem-closing" : "golem-standing";
    if (sprite.anims.currentAnim?.key !== wanted) {
      sprite.play(wanted);
    }
  }

  /** Looping sheet collectible [SquirrelMonkey.tsx]. */
  private renderSheetNode(
    objects: NodeObjects,
    item: PlacedItem,
    cfg: NonNullable<(typeof SHEET_COLLECTIBLES)[CollectibleName]>,
    now: number,
  ) {
    const { box } = objects;
    if (!this.scene.textures.exists(cfg.sheet.url)) return;
    const depth = this.depthFor(objects); // DOM sorts by placement row

    const shadow = cfg.shadow;
    if (shadow) {
      if (!objects.shadow) {
        objects.shadow = this.scene.add.image(0, 0, shadowArt).setOrigin(0, 1);
        nativeScale(objects.shadow, shadow.width);
      }
      // [SquirrelMonkey.tsx] the shadow is a child of the collectible, so it
      // follows a move.
      objects.shadow
        .setPosition(box.x + shadow.left, box.y + box.height - shadow.bottom)
        .setDepth(depth - 0.5);
    }

    if (!objects.sheet) {
      const animKey = ensureSheetAnim(this.scene, cfg.sheet);
      objects.sheet = this.scene.add
        .sprite(0, 0, cfg.sheet.url)
        .setOrigin(0, 1);
      objects.sheet.play({ key: animKey, repeat: -1 });
    }
    const sprite = objects.sheet;
    sprite.setScale(cfg.width / cfg.sheet.frameWidth);
    sprite.setPosition(box.x + cfg.left, box.y + box.height - cfg.bottom);
    sprite.setDepth(depth);
    // [SpriteAnimator] a sheet is a background-image div, which the DOM's
    // `.flipped img` rule never mirrors.
    sprite.setFlipX(false);
    // [Collectible.tsx] landscaping skips InProgressCollectible.
    sprite.setAlpha(!this.landscaping && (item.readyAt ?? 0) > now ? 0.5 : 1);
  }

  /**
   * Does this node have anything that a clock tick can change? Construction
   * finishing, an expiring boost's countdown/staged art, and Maneki Neko's
   * daily shake window are the only three; everything else redraws identically
   * every second, so the tick must not touch it.
   */
  private isTimeSensitive(
    name: CollectibleName,
    item: PlacedItem,
    now: number,
  ): boolean {
    if (EXPIRING_COLLECTIBLES[name]) return true;
    if (name === "Maneki Neko") return true;
    // The Golden Shrine's "!" follows crops ripening, which changes no state.
    if (name === "Golden Shrine") return true;
    // [WeatherItem.tsx] live status: events start and end on the clock.
    if (isWeatherItemName(name)) return true;
    // [Bean.tsx useUiRefresher] growth stages follow the clock.
    if (name === "Magic Bean") {
      return !getBeanStates(name, item.createdAt ?? 0).isReady;
    }
    return (item.readyAt ?? 0) > now;
  }

  update(_time: number, delta: number) {
    if (!this.secondElapsed(delta)) return;
    if (this.timed.size === 0) return;
    const slice = this.lastSlice;
    const grid = this.lastGrid;
    if (!slice || !grid) return;

    const now = Date.now();
    for (const key of this.timed) {
      const placement = this.placementIndex.get(key);
      const objects = this.nodes.get(key);
      if (!placement || !objects) {
        this.timed.delete(key);
        continue;
      }
      const { name, item } = placement;
      this.renderNode(objects, name, item, grid, slice, now);
      this.applyCursor(objects, name, item, now);
      // A build that has just finished got its final pass above (full alpha,
      // bar destroyed) and has nothing left to animate.
      if (!this.isTimeSensitive(name, item, now)) this.timed.delete(key);
    }
  }

  /** [Monument.tsx / Project.tsx] the visiting help disc's click. */
  private onHelpDiscClick(name: CollectibleName, id: string) {
    const machine = this.bridge.select((state) => state);
    if (machine.context.visitorId === undefined) return;
    const item = collectiblesAt(machine.context.state, this.scene.location)[
      name
    ]?.find((placed) => placed.id === id);
    if (!item || !(name in REQUIRED_CHEERS)) return;
    this.helpProject(name);
  }

  /** [Monument.tsx / Project.tsx handleHelpProject] */
  private helpProject(name: CollectibleName) {
    const machine = this.bridge.select((state) => state);
    const project =
      machine.context.state.socialFarming?.villageProjects?.[
        name as keyof typeof REQUIRED_CHEERS
      ];
    // [Project.tsx] a village project not started yet takes no help.
    if (isVillageProject(name) && !project) return;
    if (project?.helpedAt) return; // already helped
    this.bridge.dispatch({
      type: "project.helped",
      project: name,
      totalHelpedToday: machine.context.totalHelpedToday ?? 0,
      // oxlint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    playActionSound("confirm");
    if (
      isHelpComplete({
        game: this.bridge.select((state) => state.context.state),
      })
    ) {
      this.bridge.farmModal.open("farmHelped");
    }
  }

  /**
   * [Collectible.tsx InProgressCollectible] a collectible that mounts within
   * a second of being placed opens its constructing panel. The DOM mounts it
   * once the game is back out of landscaping, so wait for that transition
   * [BuildingRenderer.openConstructingIfJustPlaced].
   */
  private openConstructingIfJustPlaced(
    name: CollectibleName,
    item: PlacedItem,
    arrivedAt: number,
  ) {
    if (
      (item.readyAt ?? 0) <= Date.now() ||
      arrivedAt - (item.createdAt ?? 0) >= 1000
    ) {
      return;
    }
    this.scene.time.delayedCall(300, () => {
      const machine = this.bridge.select((state) => state);
      if (machine.matches("landscaping") || machine.context.visitorId) return;
      const placed = collectiblesAt(machine.context.state, this.scene.location)[
        name
      ]?.find((collectible) => collectible.id === item.id);
      if (!placed || (placed.readyAt ?? 0) <= Date.now()) return;
      this.bridge.farmModal.open("collectibleConstructing", {
        name,
        id: item.id,
      });
    });
  }

  /** In-progress click opens the speed-up modal; behaviours deferred. */
  private onCollectibleClick(name: CollectibleName, id: string) {
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const item = collectiblesAt(game, this.scene.location)[name]?.find(
      (placed) => placed.id === id,
    );
    if (!item) return;

    // [Land.tsx enableOnVisitClick] collectibles keep their clicks on a
    // visit; the components below that check useVisiting differ.
    const visiting = machine.context.visitorId !== undefined;

    // [CommunityBin.tsx] the owner's bin opens its modal; a visitor's opens
    // the drop / buddy-request dialog once their copy of the bin has loaded.
    if (name === "Community Bin") {
      if ((item.readyAt ?? 0) > Date.now()) {
        if (!visiting) {
          this.bridge.farmModal.open("collectibleConstructing", { name, id });
        }
        return;
      }
      if (!this.isBinInteractive()) return;
      if (!visiting) {
        this.bridge.farmModal.open("communityBin");
      } else if (this.bridge.communityBin.get()) {
        this.bridge.farmModal.open("communityBinVisitor");
      }
      return;
    }

    // [WeatherItem.tsx] used: renew (details on hover); an unused Lure below
    // the top tier: upgrade; otherwise the details with the item's status.
    if (isWeatherItemName(name) && (item.readyAt ?? 0) <= Date.now()) {
      const status = getWeatherItemStatus({ game, name, id, now: Date.now() });
      const location = isPlacementSurface(this.scene.location)
        ? this.scene.location
        : "farm";
      if (status === "used" && !visiting) {
        this.bridge.farmModal.open("renewWeatherItem", { name, id, location });
        return;
      }
      if (this.opensLureUpgrade(name, status, visiting, game)) {
        this.bridge.farmModal.open("upgradeLure", { id, location });
        return;
      }
      this.openSftPopover(name, id, {
        weather: { status, canRenew: false },
      });
      return;
    }

    if (visiting && name in REQUIRED_CHEERS) {
      // [Project.tsx onClick] a visitor's click on a village project helps
      // it (unless it is not started).
      if (isVillageProject(name)) {
        this.helpProject(name);
        return;
      }
      // [Monument.tsx] a visitor's click on the monument itself only opens
      // the cheers popover (hidden once complete); the disc is what helps.
      const project = name as MonumentName;
      const cheers = game.socialFarming.villageProjects[project]?.cheers ?? 0;
      const required = REQUIRED_CHEERS[project];
      if (cheers >= required) return;
      this.openSftPopover(name, id, {
        cheersProgress: `${cheers}/${required}`,
      });
      return;
    }

    if ((item.readyAt ?? 0) > Date.now()) {
      this.bridge.farmModal.open("collectibleConstructing", { name, id });
      return;
    }
    if (this.isInert(name, item, Date.now())) return;

    // Reveal collectibles [GenieLamp.tsx / ManekiNeko.tsx / FestiveTree.tsx].
    if (name === "Genie Lamp") {
      this.bridge.farmModal.open("genieLamp", { id });
      return;
    }
    if (name === "Maneki Neko") {
      // Global 24h cooldown across every placement surface.
      const all = [
        ...(game.collectibles["Maneki Neko"] ?? []),
        ...(game.home.collectibles["Maneki Neko"] ?? []),
        ...(game.interior?.ground.collectibles["Maneki Neko"] ?? []),
        ...(game.interior?.level_one?.collectibles["Maneki Neko"] ?? []),
      ];
      const hasShakenRecently = all.some(
        (placed) => !canShake((placed as { shakenAt?: number }).shakenAt || 0),
      );
      // [ManekiNeko.tsx] every click opens the popover with the cooldown;
      // opening it also shakes when the daily shake is available.
      this.openSftPopover(name, id, { variant: "manekiNeko" });
      if (hasShakenRecently) return;
      this.bridge.dispatch({
        type: "REVEAL",
        event: { type: "maneki.shook", id, createdAt: new Date() },
        // oxlint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);
      playActionSound("chest_open");
      this.bridge.farmModal.open("manekiNekoReveal");
      return;
    }
    // [Bean.tsx harvest] a ready bean reveals its reward; a growing one
    // shows its popover with the time left.
    if (name === "Magic Bean") {
      const { isReady, timeLeft } = getBeanStates(name, item.createdAt ?? 0);
      if (!isReady) {
        this.openSftPopover(name, id, {
          readyAt: Date.now() + timeLeft * 1000,
        });
        return;
      }
      this.bridge.dispatch({
        type: "REVEAL",
        event: {
          type: "bean.harvested",
          id,
          name,
          createdAt: new Date(),
        },
        // oxlint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);
      playActionSound("chest_open");
      this.bridge.farmModal.open("magicBeanReveal", { id });
      return;
    }
    if ((name as string) === "Festive Tree") {
      this.onFestiveTreeClick(game, item, id);
      return;
    }

    // [Wardrobe.tsx] click acknowledges the "new wardrobe" hint and opens
    // the wearables panel.
    if (name === "Wardrobe") {
      try {
        localStorage.setItem("hasOpenedNewWardrobe", "true");
      } catch {
        // storage unavailable — the hint just stays
      }
      const hint = this.nodes.get(`${name}#${id}`);
      hint?.expiryIcon?.destroy();
      if (hint) hint.expiryIcon = undefined;
      this.bridge.farmModal.open("wardrobe");
      return;
    }

    // [SaltSculpture.tsx] click opens the level/upgrade modal.
    if (name === "Salt Sculpture") {
      this.bridge.farmModal.open("saltSculpture");
      return;
    }

    // Expired boost [TimeWarpTotem.tsx handleRemove / RenewCollectible]:
    // renew when a replacement waits in the chest, otherwise burn.
    if (isExpiringCollectible(name)) {
      const cfg = EXPIRING_COLLECTIBLES[name]!;
      const expiresAt = getCollectibleExpiry({ name, collectible: item });
      const hasExpired = expiresAt <= Date.now();
      // [TimeWarpTotem.tsx etc] every renew/remove event carries the
      // surface the item stands on.
      const location = isPlacementSurface(this.scene.location)
        ? this.scene.location
        : "farm";
      // [TimeWarpTotem.tsx / Hourglass.tsx / PetShrine.tsx etc] an expired
      // boost takes no click on a visit.
      if (hasExpired && visiting) return;
      if (!hasExpired) {
        // [ObsidianShrine.tsx] the active shrine opens the bulk-actions
        // modal (owner only); other active boosts open their detail modal
        // [TimeWarpTotem.tsx / Hourglass.tsx / PetShrine.tsx].
        if (name === "Obsidian Shrine") {
          if (visiting) return;
          this.bridge.farmModal.open("obsidianShrine", {
            id,
            createdAt: item.createdAt ?? 0,
            location,
          });
          return;
        }
        // The detail modal, where the booster can also be extended
        // [TemporaryCollectibleModal].
        this.bridge.farmModal.open("temporaryCollectible", {
          name,
          id,
          location,
        });
        return;
      }
      if (cfg.renewFlow === "petShrine") {
        this.bridge.farmModal.open("renewPetShrine", { name, id, location });
        return;
      }
      if (this.chestItems(game)[name]?.gt(0)) {
        this.bridge.farmModal.open("renewCollectible", {
          name,
          id,
          location,
        });
      } else {
        this.bridge.dispatch({
          type: "collectible.burned",
          name,
          location,
          id,
        });
        playActionSound("pickup_item");
      }
      return;
    }

    // [WickerMan.tsx / TomatoBombard.tsx] click plays the burst + popover.
    if (CLICK_SHEETS[name]) {
      // [WickerMan.tsx burn] the fire crackles while the burst plays.
      if (name === "Wicker Man" && !isSoundPlaying("burning")) {
        playSound("burning");
      }
      this.playClickSheet(name, id);
      // [WickerMan.tsx] its panel anchors "left" (centred), not "left start".
      this.openSftPopover(
        name,
        id,
        name === "Wicker Man" ? { align: "center" } : {},
      );
      return;
    }

    // [WeatherProtection.tsx] a spent shield opens its renewal modal.
    if (WEATHER_PROTECTION.includes(name as WeatherShopItem)) {
      if (this.isWeatherSpent(name, item, Date.now())) {
        // [WeatherProtection.tsx] a visitor can't renew it.
        if (visiting) return;
        this.bridge.farmModal.open("renewWeather", {
          name,
          id,
          location: isPlacementSurface(this.scene.location)
            ? this.scene.location
            : "farm",
        });
        return;
      }
      this.openSftPopover(name, id);
      return;
    }

    // [Monument.tsx] own-farm monuments: completion modal when done,
    // popover with cheer progress otherwise.
    // [Project.tsx] village projects always open their details panel: the
    // start prompt, progress, or collect/complete.
    if (isVillageProject(name)) {
      this.bridge.farmModal.open("villageProject", { project: name });
      return;
    }

    if (name in REQUIRED_CHEERS) {
      const project = name as MonumentName;
      const cheers = game.socialFarming.villageProjects[project]?.cheers ?? 0;
      const required = REQUIRED_CHEERS[project];
      if (cheers >= required) {
        this.bridge.farmModal.open("projectComplete", { project });
      } else {
        this.openSftPopover(name, id, {
          cheersProgress: `${cheers}/${required}`,
        });
      }
      return;
    }

    // The Golden Shrine opens the Obsidian Shrine's bulk actions for its
    // owner; a visitor gets the usual popover.
    if (name === "Golden Shrine" && !visiting) {
      this.bridge.farmModal.open("goldenShrine");
      return;
    }

    // [NyonStatue.tsx / Observatory.tsx] their own modals, no popover.
    if (name === "Nyon Statue") {
      this.bridge.farmModal.open("nyonStatue");
      return;
    }
    if (name === "Observatory") {
      this.bridge.farmModal.open("observatory");
      return;
    }

    // [Bed.tsx] the bed art has no click of its own: only its unlock icon
    // (wired separately) does anything.
    if (name in BED_FARMHAND_COUNT) return;

    // [Fountain.tsx] the fountain splashes, then the usual popover.
    if (name === "Fountain" && !isSoundPlaying("fountain")) {
      playSound("fountain");
    }

    // Default: the SFT detail popover [SFTDetailPopover.tsx].
    this.openSftPopover(name, id);
  }

  /** [hover:img-highlight] the art that lights up, when the DOM's does. */
  /**
   * Holding paint, a tap on one of your collectibles paints it instead of
   * opening it. False when the tap should do what it normally does.
   */
  private glowTarget(name: CollectibleName, id: string) {
    if (!HOVER_GLOW.has(name)) return undefined;
    const placement = this.placementIndex.get(`${name}#${id}`);
    if (placement && this.isInert(name, placement.item, Date.now())) {
      return undefined;
    }
    // [ObsidianShrine.tsx] no highlight (or click) on a visit.
    if (name === "Obsidian Shrine" && this.isVisiting()) return undefined;
    const objects = this.nodes.get(`${name}#${id}`);
    return objects?.sheet ?? objects?.art;
  }

  private isVisiting() {
    return this.bridge.select((state) => state.context.visitorId !== undefined);
  }

  /**
   * [CommunityBin.tsx] the bin only clicks for players with Buddies, on a
   * farm whose owner has them, when it stands on the land.
   */
  private isBinInteractive() {
    const machine = this.bridge.select((state) => state);
    return (
      this.scene.location === "farm" &&
      hasFeatureAccess(
        machine.context.visitorState ?? machine.context.state,
        "BUDDIES",
      ) &&
      hasFeatureAccess(machine.context.state, "BUDDIES")
    );
  }

  /** Greyed out with a "!" [WeatherProtection.tsx / WeatherItem.tsx]. */
  private isWeatherSpent(
    name: CollectibleName,
    item: PlacedItem,
    now: number,
  ): boolean {
    const game = this.bridge.select((state) => state.context.state);
    if (isWeatherItemName(name)) {
      return getWeatherItemStatus({ game, name, id: item.id, now }) === "used";
    }
    return (
      !!(item as { used?: boolean }).used &&
      !hasTimeBasedFeatureAccess({ featureName: "WEATHER", game, now })
    );
  }

  /** [WeatherItem.tsx] an unused Lure below the top tier upgrades on click. */
  private opensLureUpgrade(
    name: WeatherItemName,
    status: "ready" | "active" | "used",
    visiting: boolean,
    game: GameState,
  ) {
    return (
      status !== "used" &&
      name === "Wildflower Lure" &&
      !visiting &&
      getLureTier(game) < 4
    );
  }

  /**
   * Hover details [WeatherItem.tsx]: a used item (it renews on click) and an
   * upgradeable Lure show their status on hover instead of on click.
   */
  private onCollectibleHover(name: CollectibleName, id: string, on: boolean) {
    if (!isWeatherItemName(name)) return;
    const popover = this.bridge.sftPopover.get();
    if (!on) {
      if (popover?.hover && popover.name === name) {
        this.bridge.sftPopover.set(null);
      }
      return;
    }
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const visiting = machine.context.visitorId !== undefined;
    const status = getWeatherItemStatus({ game, name, id, now: Date.now() });
    const upgrade = this.opensLureUpgrade(name, status, visiting, game);
    if (!(status === "used" && !visiting) && !upgrade) return;
    const objects = this.nodes.get(`${name}#${id}`);
    if (!objects) return;
    this.bridge.anchors.setAnchor("sft-popover", objects.box);
    this.bridge.sftPopover.set({
      anchorId: "sft-popover",
      name,
      hover: true,
      weather: { status, canRenew: status === "used" },
    });
  }

  /** Re-render the nodes a store outside the game state drives. */
  private rerender(match: (name: CollectibleName) => boolean) {
    const slice = this.lastSlice;
    const grid = this.lastGrid;
    if (!slice || !grid) return;
    const now = Date.now();
    for (const [key, objects] of this.nodes) {
      const placement = this.placementIndex.get(key);
      if (!placement || !match(placement.name)) continue;
      this.renderNode(
        objects,
        placement.name,
        placement.item,
        grid,
        slice,
        now,
      );
      this.applyCursor(objects, placement.name, placement.item, now);
      this.fitZoneToArt(objects);
    }
  }

  /**
   * Art-only components have no click, popover or hand cursor; an
   * in-progress one still opens its speed-up [Collectible.tsx].
   */
  private applyCursor(
    objects: NodeObjects,
    name: CollectibleName,
    item: PlacedItem,
    now: number,
  ) {
    // makeClickable owns `input.cursor` and ignores writes to it, so the
    // cursor comes from this flag through the zone's `affordance`.
    objects.inert = this.isInert(name, item, now);
  }

  /** No click or cursor: plain-art components, once built. */
  private isInert(name: CollectibleName, item: PlacedItem, now: number) {
    if ((item.readyAt ?? 0) > now) return false;
    // [CommunityBin.tsx BinImage] a cursor only when it has an onClick.
    if (name === "Community Bin") {
      return (
        !this.isBinInteractive() ||
        (this.isVisiting() && !this.bridge.communityBin.get())
      );
    }
    return isInertCollectible(name);
  }

  /** [Bed.tsx] can this bed unlock the next farmhand? */
  private canSleepHere(name: BedName, game: GameState): boolean {
    const bumpkinCount = Object.keys(game.farmHands.bumpkins).length + 1;
    const uniqueBeds = getPlacedBedNames({
      collectibles: game.collectibles,
      home: { collectibles: game.home.collectibles },
      interior: {
        ground: { collectibles: game.interior.ground.collectibles },
        level_one: game.interior.level_one
          ? { collectibles: game.interior.level_one.collectibles }
          : undefined,
      },
    });
    const beds = (Object.keys(BED_FARMHAND_COUNT) as BedName[])
      .filter((bedName) => uniqueBeds.has(bedName))
      .sort(
        (a, b) => (BED_FARMHAND_COUNT[b] ?? 0) - (BED_FARMHAND_COUNT[a] ?? 0),
      );
    const availableBeds = beds.length - bumpkinCount;
    return beds.indexOf(name) < availableBeds;
  }

  /** The animations setting, read live by the alert loops. */
  private animationsOn = () => this.bridge.ui.get().showAnimations;

  /**
   * [styles.css .ready] the 4s ready-shake on a "!" (gated on the animations
   * setting unless `always`, as the DOM's class is).
   */
  private shakeAlert(icon: Phaser.GameObjects.Image, always = false) {
    readyShake(this.scene, icon, 4000, always ? () => true : this.animationsOn);
  }

  /** [tailwind animate-float] the slow bob on an alert. */
  private floatAlert(icon: Phaser.GameObjects.Image, always = false) {
    floatBob(this.scene, icon, {
      isOn: always ? () => true : this.animationsOn,
    });
  }

  /**
   * An icon whose tween was created under the other animations setting is
   * rebuilt (destroyed here, recreated by its creator).
   */
  private dropStaleIconTween(objects: NodeObjects) {
    if (!objects.expiryIcon) return;
    const animated = this.bridge.ui.get().showAnimations;
    if (!!objects.expiryIconTween === animated) return;
    objects.expiryIconTween?.remove();
    objects.expiryIconTween = undefined;
    objects.expiryIcon.destroy();
    objects.expiryIcon = undefined;
  }

  /** Register the shared anchor at the clicked node's box, then open. */
  private openSftPopover(
    name: CollectibleName,
    id: string,
    extra: Omit<NonNullable<SftPopoverRequest>, "anchorId" | "name"> = {},
  ) {
    const objects = this.nodes.get(`${name}#${id}`);
    if (!objects) return;
    this.bridge.anchors.setAnchor("sft-popover", objects.box);
    // Deferred past this click's event burst — the popover's outside-click
    // closer is a document pointerdown listener (same gotcha as quick-select).
    setTimeout(
      () =>
        this.bridge.sftPopover.set({
          anchorId: "sft-popover",
          name,
          ...extra,
        }),
      0,
    );
  }

  /**
   * [FestiveTree.tsx shake] Dec 20 - Jan 5 window; one gift per festive
   * season (which straddles the year boundary).
   */
  private onFestiveTreeClick(game: GameState, item: PlacedItem, id: string) {
    const now = new Date();
    const month = now.getUTCMonth();
    const day = now.getUTCDate();
    const currentYear = now.getUTCFullYear();
    const isFestivePeriod =
      (month === 11 && day >= 20) || (month === 0 && day <= 5);

    const shakenAt = (item as { shakenAt?: number }).shakenAt;
    if (shakenAt) {
      const shakenDate = new Date(shakenAt);
      const shakenMonth = shakenDate.getUTCMonth();
      const shakenDay = shakenDate.getUTCDate();
      const shakenYear = shakenDate.getUTCFullYear();
      let sameSeason = false;
      if (month === 11) {
        sameSeason =
          (shakenMonth === 11 && shakenYear === currentYear) ||
          (shakenMonth === 0 &&
            shakenDay <= 5 &&
            shakenYear === currentYear + 1);
      } else if (month === 0) {
        sameSeason =
          (shakenMonth === 11 &&
            shakenDay >= 20 &&
            shakenYear === currentYear - 1) ||
          (shakenMonth === 0 && shakenYear === currentYear);
      }
      if (sameSeason) {
        this.bridge.farmModal.open("festiveTreeGifted");
        return;
      }
    }

    // [FestiveTree.tsx] the click is also the popover button; outside the
    // festive window it just shows the popover.
    if (!isFestivePeriod) {
      this.openSftPopover("Festive Tree" as CollectibleName, id);
      return;
    }
    this.bridge.dispatch({
      type: "REVEAL",
      event: { type: "festiveTree.shook", id, createdAt: new Date() },
      // oxlint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    playActionSound("chest_open");
    this.bridge.farmModal.open("festiveTreeReveal");
  }

  /**
   * [collectibles/components/Sign.tsx] the Town Sign paints the username
   * (falling back to the bumpkin NFT id, then the farm id) onto the board.
   */
  private refreshSignText(
    objects: NodeObjects,
    item: PlacedItem,
    depth: number,
  ) {
    const { box } = objects;
    const context = this.bridge.select((state) => state.context);
    const { username } = context.state;
    const nftId = (context as { nftId?: number }).nftId;
    const farmId = (context as { farmId?: number }).farmId ?? 0;
    // [Land.tsx:549-554] the index counts placed signs only.
    const index = this.bridge
      .select((state) => state.context.state.collectibles["Town Sign"] ?? [])
      .filter((placed) => placed.coordinates)
      .findIndex((placed) => placed.id === item.id);
    const names = [
      ...(username ? [username] : []),
      ...(nftId ? [`#${nftId}`] : []),
      `#${farmId}`,
    ];
    let displayName = names[Math.min(Math.max(index, 0), names.length - 1)];
    if (displayName === `#${farmId}` && String(farmId).length > 6) {
      // [shortAddress(displayName, 4, 3)]
      displayName = `${displayName.slice(0, 4)}...${displayName.slice(-3)}`;
    }

    if (!objects.signText) {
      objects.signText = this.scene.add
        // [Sign.tsx] `text-xxs font-pixel`: Secondary at 22 CSS px (font-pixel
        // overrides text-xxs's 20px) on a 12px line; the text object works in
        // CSS px and is scaled down to source px.
        .text(0, 0, "", {
          fontFamily: "Secondary",
          fontSize: `${SIGN_FONT_CSS_PX}px`,
          color: "#ead4aa",
          resolution: DPR * PIXEL_SCALE,
        })
        .setOrigin(0.5, 0)
        .setScale(1 / PIXEL_SCALE);
      objects.signText.setShadow(1, 1, "#723e39", 0);
      if (typeof document !== "undefined" && document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          if (objects.signText?.active) objects.signText.updateText();
        });
      }
    }
    objects.signText.setText(displayName);
    // [Sign.tsx] 34px board at left -1, bottom 0. The text's 12px line box
    // starts 2px + mt-2 (8px) below the board's top, and the glyphs centre
    // on that line (CSS half-leading), so they overflow it evenly.
    const boardHeight = objects.art?.displayHeight ?? 20;
    const lineTopCss = 2 + 8 + (12 - objects.signText.height) / 2;
    objects.signText.setPosition(
      box.x - 1 + 17,
      box.y + box.height - boardHeight + lineTopCss / PIXEL_SCALE,
    );
    objects.signText.setDepth(depth + 1);
  }

  /**
   * [Project.tsx] the "!" 4px wide, centred over the box at -top-4 with the
   * cooking pots' own margins, with the `.ready` shake.
   */
  private syncProjectAlert(
    objects: NodeObjects,
    wanted: boolean,
    cookingPot: boolean,
    depth: number,
  ) {
    const texture = SUNNYSIDE.icons.expression_alerted;
    if (!wanted || !this.scene.textures.exists(texture)) {
      objects.projectAlert?.destroy();
      objects.projectAlert = undefined;
      return;
    }
    if (objects.projectAlert) return;
    const { box } = objects;
    // -top-4 is 16 CSS px; margins are in source px.
    const top = -16 / PIXEL_SCALE + (cookingPot ? 2 : -2);
    const left = box.width / 2 - 2 + (cookingPot ? -2 : -4);
    const alert = this.scene.add
      .image(box.x + left, box.y + top, texture)
      .setOrigin(0, 0)
      .setDepth(depth + 3);
    fitWidth(alert, 4);
    // [Project.tsx] the `ready` class, whatever the setting.
    this.shakeAlert(alert, true);
    objects.projectAlert = alert;
  }

  /**
   * [Monument.tsx / Project.tsx] visiting: a -top-4 -right-4 (16 CSS px)
   * wrapper holding a 20px disc with `mr-2` (8 CSS px), so the disc's right
   * edge sits 8 CSS px inside the wrapper's; the 15px help icon is inset
   * (right 2, top 2). `animate-pulsate` (scale 1 -> 1.1 -> 1 over 1s, about
   * the wrapper's centre) while the visitor has Cheers. Clicking it helps.
   */
  private syncHelpDisc(
    objects: NodeObjects,
    item: PlacedItem,
    wanted: boolean,
    pulsate: boolean,
    depth: number,
  ) {
    if (
      !wanted ||
      !this.scene.textures.exists(SUNNYSIDE.icons.disc) ||
      !this.scene.textures.exists(helpIcon)
    ) {
      this.destroyHelpDisc(objects);
      return;
    }
    const animate = pulsate && this.bridge.ui.get().showAnimations;
    if (objects.helpDisc) {
      if (!!objects.helpDiscTween === animate) return;
      this.destroyHelpDisc(objects);
    }
    const { box } = objects;
    const offset = 16 / PIXEL_SCALE;
    const marginRight = 8 / PIXEL_SCALE;
    const discX = box.x + box.width + offset - marginRight - 20;
    const discY = box.y - offset;
    const onClick = () => this.onHelpDiscClick(objects.name, item.id);
    const disc = this.scene.add
      .image(discX, discY, SUNNYSIDE.icons.disc)
      .setOrigin(0, 0)
      .setDepth(depth + 3);
    disc.x += nativeScale(disc, 20);
    const icon = this.scene.add
      .image(discX + 3, discY + 2, helpIcon)
      .setOrigin(0, 0)
      .setDepth(depth + 3.1);
    icon.x += nativeScale(icon, 15);
    // [pointer-events-auto] the disc stays clickable on a visit.
    makeClickable(this.scene, disc, onClick, {
      visitClickable: true,
      glow: () => disc,
    });
    makeClickable(this.scene, icon, onClick, {
      visitClickable: true,
      glow: () => disc,
    });
    objects.helpDisc = [disc, icon];
    if (animate) {
      // Both images scale about the wrapper's centre (the disc's centre),
      // like the DOM transform on their shared parent.
      const cx = disc.x + disc.displayWidth / 2;
      const cy = disc.y + disc.displayHeight / 2;
      const base = [disc, icon].map((image) => ({
        image,
        x: image.x,
        y: image.y,
        scale: image.scale,
      }));
      const state = { s: 1 };
      objects.helpDiscTween = this.scene.tweens.add({
        targets: state,
        s: 1.1,
        duration: 500,
        ease: "Sine.easeInOut",
        yoyo: true,
        repeat: -1,
        onUpdate: () => {
          for (const entry of base) {
            entry.image.setScale(entry.scale * state.s);
            entry.image.setPosition(
              cx + (entry.x - cx) * state.s,
              cy + (entry.y - cy) * state.s,
            );
          }
        },
      });
    }
  }

  private destroyHelpDisc(objects: NodeObjects) {
    objects.helpDiscTween?.remove();
    objects.helpDiscTween = undefined;
    objects.helpDisc?.forEach((image) => image.destroy());
    objects.helpDisc = undefined;
  }

  /** Everything a node draws, except its click zone. */
  private clearNodeVisuals(objects: NodeObjects) {
    objects.signText?.destroy();
    objects.signText = undefined;
    objects.projectAlert?.destroy();
    objects.projectAlert = undefined;
    objects.helpDisc?.forEach((image) => image.destroy());
    objects.helpDisc = undefined;
    objects.shrineAlert?.destroy();
    objects.shrineAlert = undefined;
    objects.expiryIconTween?.remove();
    objects.expiryIconTween = undefined;
    objects.expiryIcon?.destroy();
    objects.expiryIcon = undefined;
    objects.art?.destroy();
    objects.art = undefined;
    objects.sheet?.destroy();
    objects.sheet = undefined;
    objects.shadow?.destroy();
    objects.shadow = undefined;
    objects.bar?.destroy();
    objects.bar = undefined;
    objects.grayscaled = false;
  }

  /**
   * [CollectibleCollection.tsx READONLY_COLLECTIBLES] the landscaping image:
   * native pixels centred on the DOM's width, placed by its offsets.
   */
  private renderReadonlyNode(
    objects: NodeObjects,
    name: CollectibleName,
    item: PlacedItem,
    spec: StaticCollectibleSpec,
  ) {
    const texture = spec.art ?? ITEM_DETAILS[name]?.image;
    if (!texture || !this.scene.textures.exists(texture)) return;
    const { box } = objects;
    const depth = this.depthFor(objects);
    objects.zone.setDepth(depth);
    objects.art ??= this.scene.add.image(0, 0, texture);
    const image = objects.art;
    if (image.texture.key !== texture) image.setTexture(texture);
    image.setOrigin(0, 1).setDepth(depth).setAlpha(1);
    const shift = nativeScale(image, spec.width);
    const x =
      spec.right !== undefined
        ? box.x + box.width - spec.right - spec.width
        : box.x + (spec.left ?? 0);
    const y =
      spec.top !== undefined
        ? box.y + spec.top + image.displayHeight
        : box.y + box.height - (spec.bottom ?? 0);
    image.setPosition(x, y);
    image.setFlipX(!!item.flipped);
  }

  private destroyNode(objects: NodeObjects) {
    objects.signText?.destroy();
    objects.projectAlert?.destroy();
    this.destroyHelpDisc(objects);
    objects.shrineAlert?.destroy();
    objects.expiryIconTween?.remove();
    objects.expiryIcon?.destroy();
    objects.zone.destroy();
    objects.art?.destroy();
    objects.sheet?.destroy();
    objects.shadow?.destroy();
    objects.bar?.destroy();
    objects.cheerBar?.destroy();
    objects.buildBar?.destroy();
  }

  /**
   * [MovableComponent] while an item is the landscaping selection, its
   * drag preview IS the item — hide the original so only one is on screen
   * (BuildingRenderer does the same for buildings).
   */
  private applyMovingVisibility() {
    const moving = this.bridge.landscapingMoving.get();
    for (const [key, objects] of this.nodes) {
      const id = key.split("#")[1];
      const hidden =
        !!moving?.dragging && moving.id === id && moving.name === objects.name;
      objects.art?.setVisible(!hidden);
      objects.sheet?.setVisible(!hidden);
      objects.shadow?.setVisible(!hidden);
      objects.bar?.setVisible(!hidden);
      objects.cheerBar?.setVisible(!hidden);
      objects.buildBar?.setVisible(!hidden);
      objects.expiryIcon?.setVisible(!hidden);
      objects.signText?.setVisible(!hidden);
      // [MovableComponent] every indicator is part of the dragged item.
      objects.projectAlert?.setVisible(!hidden);
      objects.shrineAlert?.setVisible(!hidden);
      objects.helpDisc?.forEach((disc) => disc.setVisible(!hidden));
    }
  }

  protected onDestroy() {
    this.movingUnsubscribe?.();
    this.unregisterMovable?.();
    this.nodes.forEach((objects) => this.destroyNode(objects));
    this.nodes.clear();
    this.timed.clear();
    this.placementIndex.clear();
    // Don't hold a game-state slice (or anything derived from it) past teardown.
    this.lastGrid = undefined;
    this.lastSlice = undefined;
    this.chestCache = undefined;
  }
}
