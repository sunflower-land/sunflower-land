import type Phaser from "phaser";
import shadow from "assets/npcs/shadow.png";
import tornadoIcon from "assets/icons/tornado.webp";
import tsunamiIcon from "assets/icons/tsunami.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type {
  BuildingProduct,
  CropMachineBuilding,
  GameState,
  PlacedItem,
  TemperateSeasonName,
} from "features/game/types/game";
import type { BuildingName } from "features/game/types/buildings";
import { BUILDINGS_DIMENSIONS } from "features/game/types/buildings";
import { ITEM_DETAILS } from "features/game/types/images";
import { getCurrentBiome } from "features/island/biomes/biomes";
import { isBuildingDestroyed } from "features/island/buildings/components/building/Building";
import { COMPOSTER_IMAGES } from "features/island/buildings/components/building/composters/ComposterModal";
import { SMOOTHIE_SHACK_DESK_VARIANTS } from "features/island/lib/alternateArt";
import {
  getBuildingBumpkinLevelRequired,
  isBuildingEnabled,
} from "features/game/expansion/lib/buildingRequirements";
import {
  getAscensionLevel,
  meetsLevelRequirement,
  type AscensionLevel,
} from "features/game/lib/level";
import { getHomeRoute } from "features/island/buildings/lib/getHomeRoute";
import { getHelpRequired, isHelpComplete } from "features/game/types/monuments";
import { isGreenhouseReady } from "features/game/events/landExpansion/greenhouseReadiness";
import { PIXEL_SCALE } from "features/game/lib/constants";
import mailboxImg from "assets/decorations/mailbox.png";
import { calculateFPS } from "features/island/buildings/components/building/cropMachine/lib/calculateFps";
import newsIcon from "assets/icons/chapter_icon_2.webp";
import {
  getDiscordNewsLatestAt,
  getDiscordNewsReadAt,
} from "features/farming/mail/actions/discordNews";
import {
  findGrowingCropPackIndex,
  isCropPackReady,
} from "features/island/buildings/components/building/cropMachine/lib/cropMachine";
import { getResolvedCropMachineQueue } from "features/island/buildings/components/building/cropMachine/lib/cropMachineView";
import {
  computeReadyAt,
  getCookingBoostWindows,
  getCraftingBoostWindows,
  getCropMachineBoostWindows,
  workAccruedAt,
} from "features/game/lib/boostWindows";
import {
  getCookingOil,
  resolveCookingQueueTimings,
} from "features/game/lib/cookingReadiness";
import { resolveCraftingQueueTimings } from "features/game/lib/craftingReadiness";
import { MAX_POTS } from "features/game/events/landExpansion/plantGreenhouse";
import { getTutorialNudge } from "features/island/lib/tutorialNudge";
import { hasCollectedFirstTart } from "features/island/buildings/components/building/firePit/lib/onboarding";
import { getKeys } from "lib/object";
import { isCavePatchCleared } from "features/game/types/caveRecipes";
import { hasIdleCaveMachine } from "features/game/lib/cave";
import { hasUnseenCaveMerchantOffers } from "features/game/types/caveMerchant";
import {
  parseCaveMerchantSeen,
  readCaveMerchantSeen,
} from "features/cave/lib/merchantOffers";
import type { CropMachineQueueItem } from "features/game/types/game";
import { isAnimalReadyForLove } from "features/game/events/landExpansion/loveAnimal";
import { getAnimalReadyAt } from "features/game/lib/animals";
import { isPetNapping, type PetName } from "features/game/types/pets";
import { getOverCapacityAnimalIds } from "features/game/events/landExpansion/buyAnimal";
import { isAnimalCoveredByGoldenAsset } from "features/game/events/landExpansion/feedAllAnimals";
import { queueImage, queueSpritesheet, runLoader } from "../../core/assets";
import { NPCSprite } from "../npc/NPCSprite";
import {
  NPC_GREETED_EVENT,
  type NpcGreeting,
} from "../characters/wander/events";
import { NPC_WEARABLES } from "lib/npcs";
import craftingBoxAnimation from "assets/buildings/crafting_box_animation.webp";
import {
  artTexture,
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { makeClickable } from "../../core/clickable";
import {
  fitWidth,
  layeredTexture,
  nativeScale,
  outlinedTexture,
} from "../../core/pixelArt";
import {
  fadeOpacity,
  floatBob,
  pulsate,
  readyShake,
  type OverlayMotion,
  type Pulse,
} from "../../core/juice";
import { gridRectToWorld, type WorldRect } from "../../core/coordinates";
import { registerMovableArt } from "../../core/movableArt";
import { DEPTHS, rowDepth } from "../../core/depths";
import { playSound } from "../../core/sounds";
import { playActionSound } from "lib/utils/actionSounds";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import { EntityRenderer } from "../EntityRenderer";
import { homeBumpkinIsAway } from "../characters/wander/drawnTiles";
import {
  BUILDING_BASE_ART,
  GREENHOUSE_SEASON_OVERLAY,
  GREENHOUSE_SUMMER_ART,
  GREENHOUSE_WINDOWS,
  READONLY_BUILDING_ART,
  COOKING_LAYOUT,
  composterBase,
  displayedArtWidth,
  displayedWaterWellLevel,
  isCookingBuilding,
  type BuildingArtContext,
  type CookingBuilding,
} from "./buildingArt";

/**
 * Placed buildings [island/buildings/components/building/*]. One renderer for
 * every building type: base art from the data table in buildingArt.ts, state
 * indicators (constructing bar, cooking NPC swap + item icon, ready alerts,
 * composter/crafting-box progress, destroyed badge) refreshed on a 1s tick,
 * and the DOM's exact click routing (collect / modal via bridge / navigate).
 *
 * DEFERRED: NPC/smoke gifs render their first frame (animated gif art needs
 * spritesheets); crop-machine stage sheets (idle art always); hen-house/barn
 * hungry/sick/love alert row; tent bumpkin; house DailyReward/HomeBumpkins/
 * LetterBox extras; visiting help discs; hover level tooltip.
 */

type Slice = {
  buildings: GameState["buildings"];
  island: GameState["island"];
  season: TemperateSeasonName;
  henHouseLevel: number;
  barnLevel: number;
  pigpenLevel: number;
  waterWell: GameState["waterWell"];
  petHouseLevel: number;
  agingShedLevel: number;
  agingShedRacks: GameState["agingShed"]["racks"];
  calendar: GameState["calendar"];
  craftingBoxQueue: GameState["craftingBox"]["queue"];
  greenhousePots: GameState["greenhouse"]["pots"];
  bumpkinLevel: AscensionLevel;
  /** [Building.tsx] built buildings render READONLY while landscaping. */
  landscaping: boolean;
};

type BuildingObjects = {
  name: BuildingName;
  id: string;
  index: number;
  box: WorldRect;
  zone: Phaser.GameObjects.Zone;
  base?: ArtObject;
  /** Under construction at the last refresh. */
  constructing?: boolean;
  extras: Map<string, ArtObject>;
  bar?: ProgressBarSprite;
  alertTween?: Phaser.Tweens.Tween;
  /** Pulse on the tutorial click pointer [FirePit.tsx / WorkBench.tsx]. */
  helperTween?: Pulse;
  /** [PetHouse.tsx] the napping zZ's pulse; stops with its icon. */
  sleepPulse?: Pulse;
  /** Crop Machine growth-stage loop sheet. */
  stageSheet?: Phaser.GameObjects.Sprite;
  /**
   * The letterbox's click target [LetterBox.tsx]: the DOM's 16px hit div,
   * grown up over the news icon while it shows (the icon is a child of the
   * div, so it clicks too). A Zone, not art, so it lives outside `extras`.
   */
  letterZone?: Phaser.GameObjects.Zone;
  /** Unread-news icon, kept alive across ticks so its hop can run. */
  mailAlert?: ArtObject;
  /** Toggles the icon 1px between its rest y and the row above. */
  mailAlertHop?: Phaser.Time.TimerEvent;
  mailAlertRestY?: number;
};

const READY_ALERT = "readyAlert";
/** [styles.css] img-highlight / img-highlight-heavy rims, in source px. */
const HIGHLIGHT = 1 / PIXEL_SCALE;
const HIGHLIGHT_HEAVY = 2 / PIXEL_SCALE;
/**
 * Building placements are z-auto in the DOM [MapPlacement.tsx], so a z-indexed
 * child (ReadyRecipes z-30, the Crop Machine crops z-10) joins the ROOT
 * stacking context and paints over every unindexed entity on the farm. These
 * bands sit above the entity band (ENTITY_BASE ± ~1000) and below
 * ALWAYS_ON_TOP; the building's row depth is added so later rows still win.
 */
const READY_ROW_DEPTH = DEPTHS.ALWAYS_ON_TOP - 2_000;
const Z10_DEPTH = DEPTHS.ALWAYS_ON_TOP - 3_000;
const TUTORIAL_HELPER = "tutorialHelper";

/** [cropMachine/components/*.tsx] each stage sheet's single SpriteAnimator fps. */
const CROP_MACHINE_FPS = {
  planting: calculateFPS(new Array(16).fill(80), 1.28)[0],
  growing: calculateFPS(
    [320, 80, 160, 160, 80, 800, 80, 160, 160, 80, 800, 80, 160, 160, 80, 480],
    3.84,
  )[0],
  harvesting: calculateFPS(
    [1004, 80, 80, 80, 1004, 80, 80, 80, 1004, 80, 80, 80, 960],
    4.8,
  )[0],
};

/**
 * Per-home-building wrapper offsets for the daily chest / bumpkin row /
 * mailbox [TownCenter.tsx / House.tsx / Manor.tsx / Mansion.tsx]. Values are
 * the wrapper div offsets in src px; letter is either from the top-left or
 * (right, bottomUp) anchored.
 */
export const HOME_EXTRA_OFFSETS: Record<
  "Town Center" | "House" | "Manor" | "Mansion",
  {
    daily: { x: number; y: number };
    row: { left: number; bottomUp: number };
    letter: { x: number; y: number } | { right: number; bottomUp: number };
  }
> = {
  "Town Center": {
    daily: { x: 16, y: 14 },
    row: { left: 4, bottomUp: 26.5 },
    letter: { x: 4, y: 0 },
  },
  House: {
    daily: { x: -5, y: -8 },
    row: { left: 0, bottomUp: 26.5 },
    // MEASURED like the Mansion's below: the derived {right:14, bottomUp:20}
    // sat the mailbox on the house front. The img lands at (53, 41) from the
    // house art's top-left, 16px right of and below the derived spot.
    letter: { right: -2, bottomUp: 4 },
  },
  Manor: {
    daily: { x: -5, y: -13 },
    row: { left: 0, bottomUp: 26.5 },
    // MEASURED: the img lands at (69, 48) from the manor art's top-left.
    letter: { right: -2, bottomUp: 4 },
  },
  Mansion: {
    daily: { x: 0, y: 0 },
    row: { left: 0, bottomUp: 28 },
    // MEASURED from the live DOM (#letterbox img vs the grid box): the CSS
    // bottom/right resolve against a wider context than the box, so the
    // derived {right:13, bottomUp:20} sat the mailbox on the roof. The img
    // lands at (87, 60) box-relative; the formula adds 4/x and 16-div-size,
    // hence these odd-looking anchors.
    letter: { right: -3, bottomUp: 4 },
  },
};

/**
 * getHelpRequired walks the whole farm; the 1s tick asks per building. The
 * answer only changes with the state object, so it is cached per state.
 */
const helpRequiredCache = new WeakMap<
  GameState,
  ReturnType<typeof getHelpRequired>
>();
const helpRequired = (game: GameState) => {
  let help = helpRequiredCache.get(game);
  if (!help) {
    help = getHelpRequired({ game });
    helpRequiredCache.set(game, help);
  }
  return help;
};

export class BuildingRenderer extends EntityRenderer<Slice> {
  private nodes = new Map<string, BuildingObjects>();
  /** Composed-bumpkin building NPCs (fish market's Neville). */
  private npcSprites = new Map<string, NPCSprite>();
  /**
   * [House.tsx] the heart after recipes.collected: shown for 3000ms on a
   * timer (not the 1s tick), fading with transition-opacity.
   */
  private heart?: Phaser.GameObjects.Image;
  private heartFloat?: OverlayMotion;
  private heartHide?: Phaser.Time.TimerEvent;
  private followHouseHeart = () => this.syncHouseHeart();
  /** Where the home building wants the heart, set by refreshHomeExtras. */
  private heartAnchor?: { x: number; y: number; depth: number };
  /** Extra keys re-added by the pass in flight; the rest are swept after it. */
  private claimedExtras = new Set<string>();
  /** Parsed cave-merchant "seen" record, re-parsed only when it changes. */
  private caveSeen?: {
    raw: string;
    parsed: ReturnType<typeof parseCaveMerchantSeen>;
  };
  /**
   * The building pass in flight [refreshBuilding]: whether it is built
   * (BuildingPlaced's `isBuilt`), and the opacity of everything it draws —
   * 0.5 while constructing, as the DOM dims the whole BuildingPlaced.
   */
  private pass = { built: true, alpha: 1 };
  private unsubscribeEvents: (() => void) | undefined;

  /**
   * Extras whose inputs sit outside the slice [WorkBench.tsx / FirePit.tsx
   * tutorial nudge, PetHouse.tsx help disc, DailyReward.tsx chest]: the DOM
   * re-renders on them at once. Re-checked on the frame after any event
   * (never inside the tap) instead of waiting for the 1s tick.
   */
  private extrasDirty = false;
  private extrasKey: unknown[] | undefined;

  private readExtrasKey(): unknown[] {
    const game = this.game();
    return [
      getTutorialNudge(game),
      game.pets,
      game.dailyRewards,
      this.bridge.select((state) => state.context.visitorId),
    ];
  }

  mount() {
    super.mount();
    this.scene.events.on(NPC_GREETED_EVENT, this.onNpcGreeted);
    this.unsubscribeEvents = this.bridge.onGameEvent((event) => {
      this.extrasDirty = true;
      if (event.type === "recipes.collected") {
        this.heartHide?.remove();
        // Checked every frame while it's due: the Bumpkin from in front of
        // the house can walk off or come home meanwhile.
        this.scene.events.off("update", this.followHouseHeart);
        this.scene.events.on("update", this.followHouseHeart);
        this.heartHide = this.scene.time.delayedCall(3000, () => {
          this.heartHide = undefined;
          this.scene.events.off("update", this.followHouseHeart);
          this.syncHouseHeart();
        });
        this.syncHouseHeart();
      }
      // [WaterWell.tsx] starting an upgrade auto-opens the constructing panel.
      if (
        event.type === "building.upgraded" &&
        (event as { buildingType?: string }).buildingType === "Water Well"
      ) {
        this.bridge.farmModal.open("waterWell");
      }
    });
  }

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      buildings: game.buildings,
      island: game.island,
      season: game.season.season,
      henHouseLevel: game.henHouse.level,
      barnLevel: game.barn.level,
      pigpenLevel: game.pigpen.level,
      waterWell: game.waterWell,
      petHouseLevel: game.petHouse.level ?? 1,
      agingShedLevel: game.agingShed.level,
      // [AgingShed.tsx] the ready alert reads the racks: a rack change must
      // re-sync at once, not wait for the next 1s pass.
      agingShedRacks: game.agingShed.racks,
      calendar: game.calendar,
      craftingBoxQueue: game.craftingBox.queue,
      greenhousePots: game.greenhouse.pots,
      bumpkinLevel: getAscensionLevel({
        experience: game.bumpkin?.experience ?? 0,
        ascensionLevel: game.island.ascensionLevel ?? 0,
      }),
      landscaping: state.matches("landscaping"),
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.buildings === b.buildings &&
    a.island === b.island &&
    a.season === b.season &&
    a.henHouseLevel === b.henHouseLevel &&
    a.barnLevel === b.barnLevel &&
    a.pigpenLevel === b.pigpenLevel &&
    a.waterWell === b.waterWell &&
    a.petHouseLevel === b.petHouseLevel &&
    a.agingShedLevel === b.agingShedLevel &&
    a.agingShedRacks === b.agingShedRacks &&
    a.calendar === b.calendar &&
    a.craftingBoxQueue === b.craftingBoxQueue &&
    a.greenhousePots === b.greenhousePots &&
    // A fresh object every select: compare what the level gates read.
    a.bumpkinLevel.ascension === b.bumpkinLevel.ascension &&
    a.bumpkinLevel.level === b.bumpkinLevel.level &&
    a.landscaping === b.landscaping;

  private artContext(slice: Slice, now: number): BuildingArtContext {
    return {
      biome: getCurrentBiome(slice.island),
      season: slice.season,
      henHouseLevel: slice.henHouseLevel,
      barnLevel: slice.barnLevel,
      pigpenLevel: slice.pigpenLevel,
      waterWellLevel: displayedWaterWellLevel(slice.waterWell, now),
      petHouseLevel: slice.petHouseLevel,
      agingShedLevel: slice.agingShedLevel,
    };
  }

  private placements(slice: Slice) {
    const out: { name: BuildingName; item: PlacedItem; index: number }[] = [];
    for (const [name, items] of Object.entries(slice.buildings)) {
      (items ?? []).forEach((item, index) => {
        if (item.coordinates) {
          out.push({ name: name as BuildingName, item, index });
        }
      });
    }
    return out;
  }

  private movingUnsubscribe?: () => void;
  private unregisterMovable?: () => void;

  async sync(slice: Slice) {
    this.movingUnsubscribe ??= this.bridge.landscapingMoving.subscribe(() =>
      this.applyMovingVisibility(),
    );
    this.unregisterMovable ??= registerMovableArt(this.scene, (name, id) => {
      const objects = this.nodes.get(`${name}#${id}`);
      if (!objects) return undefined;
      return [
        objects.base,
        objects.stageSheet,
        objects.mailAlert,
        ...objects.extras.values(),
        ...(this.npcSprites.get(`${name}-neville`)?.displayObjects() ?? []),
      ];
    });
    const token = this.beginSync();
    // Also when this state arrived: a new building's art may take a while to
    // load, and "just placed" is judged against the arrival, not the load.
    const now = Date.now();
    const ctx = this.artContext(slice, now);
    const placements = this.placements(slice);

    // Queue every texture the current state can need; product icons are
    // queued here so ready-transitions on the 1s tick already have them.
    [
      shadow,
      tornadoIcon,
      tsunamiIcon,
      SUNNYSIDE.icons.expression_alerted,
      SUNNYSIDE.icons.expression_stress,
      SUNNYSIDE.icons.expression_chat,
      SUNNYSIDE.icons.heart,
      SUNNYSIDE.icons.click_icon,
      SUNNYSIDE.icons.sleeping,
      SUNNYSIDE.icons.disc,
      SUNNYSIDE.icons.drag,
      SUNNYSIDE.npcs.betty,
      SUNNYSIDE.npcs.blacksmith_npc,
      SUNNYSIDE.decorations.treasure_chest,
      SUNNYSIDE.decorations.treasure_chest_opened,
      mailboxImg,
      newsIcon,
      SUNNYSIDE.icons.stopwatch,
      SUNNYSIDE.ui.emptyBar,
      SUNNYSIDE.building.smoke,
      SUNNYSIDE.building.shadowCropMachine,
      SUNNYSIDE.building.harvestedCropsImage,
      SMOOTHIE_SHACK_DESK_VARIANTS[slice.season],
      SUNNYSIDE.npcs.fishMarket_npc_doing,
    ].forEach((url) => queueArt(this.scene, url));
    // [CraftingBox.tsx] the box animates while anything is crafting.
    if (placements.some(({ name }) => name === "Crafting Box")) {
      queueArt(this.scene, craftingBoxAnimation);
    }
    // Crop Machine growth-stage sheets (80x70).
    [
      SUNNYSIDE.building.plantingCropMachine,
      SUNNYSIDE.building.sproutingCropMachine,
      SUNNYSIDE.building.maturingCropMachine,
      SUNNYSIDE.building.harvestingCropMachine,
    ].forEach((url) =>
      queueSpritesheet(this.scene, url, { frameWidth: 80, frameHeight: 70 }),
    );
    // Ready-pack crop icons shown on the Crop Machine [CropMachine.tsx].
    for (const { item } of placements) {
      const queue = (item as { queue?: CropMachineQueueItem[] }).queue ?? [];
      for (const pack of queue) {
        const icon = ITEM_DETAILS[pack.crop]?.image;
        if (icon) queueArt(this.scene, icon);
      }
    }

    for (const { name, item } of placements) {
      const art = BUILDING_BASE_ART[name]?.(ctx);
      if (art) queueArt(this.scene, art.texture);
      // [WaterWell.tsx] an upgrade finishing swaps to the new level's art on
      // the tick, so that art is loaded up front.
      if (name === "Water Well") {
        const upgraded = BUILDING_BASE_ART[name]?.({
          ...ctx,
          waterWellLevel: slice.waterWell.level,
        });
        if (upgraded) queueArt(this.scene, upgraded.texture);
      }
      const readonlyArt = slice.landscaping
        ? READONLY_BUILDING_ART[name]?.(ctx)
        : undefined;
      if (readonlyArt) queueArt(this.scene, readonlyArt.texture);
      if (isCookingBuilding(name)) {
        const layout = COOKING_LAYOUT[name];
        queueArt(this.scene, layout.npcIdle.texture);
        queueArt(this.scene, layout.npcDoing.texture);
      }
      if (name === "Greenhouse") {
        queueArt(this.scene, GREENHOUSE_SUMMER_ART);
        Object.values(GREENHOUSE_WINDOWS).forEach(({ lit, empty }) => {
          queueArt(this.scene, lit);
          queueArt(this.scene, empty);
        });
        const overlay = GREENHOUSE_SEASON_OVERLAY[ctx.season];
        if (overlay) queueArt(this.scene, overlay);
      }
      if (name in COMPOSTER_IMAGES) {
        const images = COMPOSTER_IMAGES[name as keyof typeof COMPOSTER_IMAGES];
        [images.idle, images.composting, images.ready].forEach((url) =>
          queueArt(this.scene, url),
        );
      }
      [...(item.crafting ?? []), ...(item.processing ?? [])].forEach(
        (product) => queueImage(this.scene, ITEM_DETAILS[product.name].image),
      );
    }
    Object.values(slice.greenhousePots ?? {}).forEach((pot) => {
      if (pot.plant) queueImage(this.scene, ITEM_DETAILS[pot.plant.name].image);
    });

    await runLoader(this.scene);
    if (this.isStale(token)) return;

    // Reconcile.
    const liveKeys = new Set(
      placements.map(({ name, item }) => `${name}#${item.id}`),
    );
    for (const [key, objects] of this.nodes) {
      if (liveKeys.has(key)) continue;
      this.destroyNode(objects);
      this.nodes.delete(key);
    }

    for (const { name, item, index } of placements) {
      const key = `${name}#${item.id}`;
      const dimensions = BUILDINGS_DIMENSIONS[name];
      const box = gridRectToWorld(item.coordinates!, dimensions);

      let objects = this.nodes.get(key);
      if (!objects) {
        const zone = this.scene.add
          .zone(0, 0, box.width, box.height)
          .setOrigin(0, 0);
        makeClickable(
          this.scene,
          zone,
          () => this.onBuildingClick(name, item.id, index),
          {
            // [Land.tsx:596] only the home set stays clickable on a visit,
            // and the Terrarium, which a visitor can look into.
            visitClickable: [
              "Town Center",
              "Tent",
              "House",
              "Manor",
              "Mansion",
              "Pet House",
              "Terrarium",
            ].includes(name),
            // [Tent.tsx] a built Tent is nonInteractible: no highlight.
            glow: () => {
              const node = this.nodes.get(key);
              if (name === "Tent" && !node?.constructing) return undefined;
              return node?.base;
            },
            onHoverChange: (hovered) => this.onBuildingHover(key, hovered),
          },
        );
        objects = {
          name,
          id: item.id,
          index,
          box,
          zone,
          extras: new Map(),
        };
        this.nodes.set(key, objects);
        this.openConstructingIfJustPlaced(name, item, now);
      }
      objects.box = box;
      objects.index = index;
      objects.zone.setPosition(box.x, box.y);
      objects.zone.setSize(box.width, box.height);
      // Input hit-testing follows depth too — without this a tall building's
      // zone would swallow clicks meant for entities in rows below it.
      objects.zone.setDepth(rowDepth(box.y, "buildings"));

      this.refreshBuilding(objects, slice, Date.now());
    }

    // Extras are reused across passes now, so anything created during a drag
    // has to be re-hidden here rather than relying on the next moving event.
    this.applyMovingVisibility();
  }

  /**
   * [useCraftingQueue.ts inProgress] a craft whose readyAt, derived from the
   * boost windows, is still ahead.
   */
  private craftingInProgress(slice: Slice, now: number) {
    const queue = slice.craftingBoxQueue ?? [];
    if (queue.length === 0) return false;
    const windows = getCraftingBoostWindows(this.game());
    const timings = resolveCraftingQueueTimings({ queue, windows });
    return timings.some((timing) => timing.readyAt > now);
  }

  /** Full visual state pass for one building — also the 1s tick body. */
  private refreshBuilding(
    objects: BuildingObjects,
    slice: Slice,
    now: number,
    ctx: BuildingArtContext = this.artContext(slice, now),
  ) {
    const { name, box } = objects;
    const item = this.itemOf(slice, name, objects.id);
    if (!item) return;

    // [Building.tsx MoveableBuilding] while landscaping, a BUILT building
    // skips BuildingComponent (no weather-destroyed badge) and renders its
    // READONLY component: a plain image for the buildings that have one,
    // the live component for the rest. One still being built keeps
    // BuildingComponent.
    const landscapingBuilt = slice.landscaping && (item.readyAt ?? 0) <= now;
    const readonlyArt = landscapingBuilt
      ? READONLY_BUILDING_ART[name]?.(ctx)
      : undefined;
    const destroyedBy = landscapingBuilt
      ? undefined
      : isBuildingDestroyed({
          name,
          id: objects.id,
          game: this.bridge.select((state) => state.context.state),
          now,
        });
    // [Building.tsx BuildingComponent] a weather-destroyed building renders
    // as DestroyedBuilding (live art + badge) even while it is being built.
    const constructing = !destroyedBy && (item.readyAt ?? 0) > now;
    objects.constructing = constructing;

    // ----- base art
    let art = readonlyArt ?? BUILDING_BASE_ART[name]?.(ctx);
    if (!readonlyArt && name in COMPOSTER_IMAGES) {
      art = composterBase(
        name as keyof typeof COMPOSTER_IMAGES,
        this.composterState(item, now),
      );
    }
    // [CraftingBox.tsx] the crafting animation while a craft is in progress.
    if (
      art &&
      name === "Crafting Box" &&
      this.craftingInProgress(slice, now) &&
      this.scene.textures.exists(artTexture(craftingBoxAnimation))
    ) {
      art = { ...art, texture: craftingBoxAnimation };
    }
    // A built greenhouse shows each pot's state in its window. Still being
    // built, destroyed or in landscaping, it keeps the plain seasonal art.
    if (
      art &&
      name === "Greenhouse" &&
      !constructing &&
      !destroyedBy &&
      !landscapingBuilt
    ) {
      const composite = this.greenhouseTexture(slice, now);
      if (composite) art = { ...art, texture: composite };
    }
    if (!art || !this.scene.textures.exists(artTexture(art.texture))) return;

    // [Land.tsx:1193-1237] the DOM sorts by the PLACEMENT row (grid y of the
    // origin cell), not the box bottom — entities in rows below a tall
    // building paint (and click) over it.
    const depth = rowDepth(box.y, "buildings");
    // Animated art (the crafting box at work) plays as a looping sprite.
    const base = resolveArtObject(this.scene, objects.base, art.texture);
    if (!base) return;
    objects.base = base.setOrigin(0, 1);
    // The width the DOM displays the art at — after the img max-width clamp,
    // not the raw style width. Drawn at that width like the DOM, not at the
    // asset's native size: the Barn's 72-81px art shows 64 wide in /play.
    fitWidth(objects.base, displayedArtWidth(art, box.width));
    objects.base.setPosition(
      box.x + art.left,
      art.top !== undefined
        ? box.y + art.top + objects.base.displayHeight
        : box.y + box.height - art.bottom,
    );
    objects.base.setDepth(depth);

    // Constructing: the whole BuildingPlaced at 50% (NPCs, shadows, desks
    // and all) + centred progress bar [Building.tsx InProgressBuilding].
    // Neither DestroyedBuilding nor InProgressBuilding passes `isBuilt`, and
    // nor does landscaping's MoveableBuilding [Building.tsx], so a built
    // building drawn by its live component there shows no `isBuilt` alerts.
    this.pass = {
      built: !constructing && !destroyedBy && !landscapingBuilt,
      alpha: constructing ? 0.5 : 1,
    };
    objects.base.setAlpha(this.pass.alpha);

    // Per-state extras are RECLAIMED, not rebuilt. Destroying the whole map
    // each pass churned ~58 display objects a second across 22 buildings, and
    // because the cooking NPCs and smoke live in here as animated sprites,
    // every one of them restarted its loop at frame 0 once a second. addExtra
    // now hands back the object already under that key; anything the pass
    // doesn't re-add is swept below.
    this.claimedExtras.clear();
    objects.alertTween?.remove();
    objects.alertTween = undefined;

    const showTimers = this.bridge.ui.get().showTimers;
    // [Building.tsx] the DOM renders the building's own component in every
    // state — destroyed (live art + badge), constructing (dimmed, not
    // built) and built — so its extras are drawn in all three. The READONLY
    // landscaping image is all there is: no NPCs, alerts or timers.
    let barConfig: {
      x: number;
      y: number;
      pct: number;
      seconds: number;
    } | null = readonlyArt
      ? null
      : this.refreshStateExtras(objects, slice, item, now, depth);
    if (readonlyArt) this.clearStateObjects(objects);

    if (constructing) {
      barConfig = null;
      if (showTimers) {
        const total = ((item.readyAt ?? 0) - (item.createdAt ?? 0)) / 1000;
        const left = ((item.readyAt ?? 0) - now) / 1000;
        barConfig = {
          x: box.x + box.width / 2 - 8,
          y: box.y + box.height - 7,
          pct: total > 0 ? (1 - left / total) * 100 : 0,
          seconds: 0,
        };
      }
    } else if (destroyedBy && !readonlyArt) {
      // [Building.tsx DestroyedBuilding] the badge at top -4, right 0,
      // width 12.
      const icon = destroyedBy === "tornado" ? tornadoIcon : tsunamiIcon;
      this.addExtra(objects, "destroyed", icon, {
        x: box.x + box.width - 12,
        y: box.y - 4,
        width: 12,
        depth: depth + 2,
      });
    }

    if (barConfig) {
      objects.bar ??= new ProgressBarSprite(this.scene, {
        x: barConfig.x,
        y: barConfig.y,
        formatLength: "short",
        depth: depth + 2,
      });
      objects.bar.setPosition(barConfig.x, barConfig.y);
      objects.bar.set(barConfig.pct, barConfig.seconds);
    } else if (objects.bar) {
      objects.bar.destroy();
      objects.bar = undefined;
    }

    this.sweepExtras(objects);
    if (objects.helperTween && !objects.extras.has(TUTORIAL_HELPER)) {
      objects.helperTween.remove();
      objects.helperTween = undefined;
    }
    this.fitZone(objects);
  }

  /**
   * The click target is the DOM's clickable element, not always the grid
   * box: the Water Well's wrapper is nonInteractible and its 25px img is
   * the target, art above the box included [WaterWell.tsx:70-80]; an animal
   * house's alert icons sit inside its clickable div and overflow above the
   * roof [BuildingImageWrapper.tsx:103-121, HenHouse.tsx:114].
   */
  private fitZone(objects: BuildingObjects) {
    const { box, zone, name } = objects;
    let left = box.x;
    let top = box.y;
    let right = box.x + box.width;
    let bottom = box.y + box.height;
    if (name === "Water Well" && objects.base) {
      const art = objects.base.getBounds();
      ({ left, top, right, bottom } = art);
    } else if (name === "Hen House" || name === "Barn" || name === "Pigpen") {
      objects.extras.forEach((art, key) => {
        if (!key.startsWith("animal-alert-")) return;
        const bounds = art.getBounds();
        left = Math.min(left, bounds.left);
        top = Math.min(top, bounds.top);
        right = Math.max(right, bounds.right);
      });
    }
    zone.setPosition(left, top);
    zone.setSize(right - left, bottom - top);
  }

  /**
   * Per-building indicators. Returns the progress-bar placement if this
   * building shows one. `this.pass.built` is BuildingPlaced's `isBuilt`.
   */
  private refreshStateExtras(
    objects: BuildingObjects,
    slice: Slice,
    item: PlacedItem,
    now: number,
    depth: number,
  ): { x: number; y: number; pct: number; seconds: number } | null {
    const { name, box } = objects;
    const showTimers = this.bridge.ui.get().showTimers;

    if (isCookingBuilding(name)) {
      this.refreshCooking(objects, slice, item, now, depth);
      return null;
    }

    if (name === "Hen House" || name === "Barn" || name === "Pigpen") {
      this.refreshAnimalAlerts(objects, name, now, depth);
      return null;
    }

    // [Market.tsx] Betty and her shadow in front of the stall.
    if (name === "Market") {
      this.addExtra(objects, "shadow", shadow, {
        ...this.anchored(box, { bottom: 6, right: 9 }, 15),
        width: 15,
        depth: depth + 1,
      });
      this.addExtra(objects, "npc", SUNNYSIDE.npcs.betty, {
        ...this.anchored(box, { bottom: 8, right: 8 }, 16),
        width: 16,
        depth: depth + 2,
        flip: true,
      });
      return null;
    }

    // [WorkBench.tsx] the blacksmith and his shadow, plus the tutorial
    // pointer while a workbench step is the farm's active nudge.
    if (name === "Workbench") {
      this.addExtra(objects, "shadow", shadow, {
        ...this.anchored(box, { bottom: 14, right: 11 }, 15),
        width: 15,
        depth: depth + 1,
      });
      this.addExtra(objects, "npc", SUNNYSIDE.npcs.blacksmith_npc, {
        ...this.anchored(box, { bottom: 16, right: 12 }, 14),
        width: 14,
        depth: depth + 2,
      });
      const nudge = getTutorialNudge(this.game());
      // [WorkBench.tsx showHelper] `isBuilt && ...`.
      if (
        this.pass.built &&
        (nudge === "workbench-axes" ||
          nudge === "workbench-scarecrow" ||
          nudge === "workbench-well")
      ) {
        this.addTutorialHelper(objects, depth);
      }
      return null;
    }

    // [CaveBuilding.tsx] ready alert: a patch to collect, an idle machine, or
    // merchant offers the player has not looked at yet (own farm only).
    if (name === "Cave") {
      const machine = this.bridge.select((state) => state);
      const cave = machine.context.state.cave;
      const hasReadyPatch =
        !!cave &&
        getKeys(cave.machines).some((id) => {
          const batch = cave.machines[id].batch;
          return !!batch && batch.readyAt <= now && !isCavePatchCleared(batch);
        });
      const hasUnseenOffers =
        machine.context.visitorId === undefined &&
        hasUnseenCaveMerchantOffers(
          cave,
          now,
          this.caveMerchantSeen(machine.context.farmId),
        );
      // [CaveBuilding.tsx] `ready={isBuilt && ...}`.
      if (
        this.pass.built &&
        (hasReadyPatch || hasIdleCaveMachine(cave) || hasUnseenOffers)
      ) {
        this.addReadyAlert(objects, depth);
      }
      return null;
    }

    if (name in HOME_EXTRA_OFFSETS) {
      const machine = this.bridge.select((state) => state);
      if (
        machine.context.visitorId !== undefined &&
        helpRequired(machine.context.state).tasks.home.count > 0
      ) {
        this.addVisitHelpDisc(objects, depth);
      }
      this.refreshHomeExtras(
        objects,
        name as keyof typeof HOME_EXTRA_OFFSETS,
        now,
        depth,
      );
      return null;
    }

    if (name === "Fish Market") {
      const processing = (item.processing ?? []).find((p) => p.readyAt > now);
      const ready = (item.processing ?? []).filter((p) => p.readyAt <= now);
      // NPC [FishMarket.tsx]: the neville_doing sheet while processing,
      // otherwise the composed idle bumpkin at (left -4, top 11).
      if (!processing) {
        const key = `${objects.name}-neville`;
        const existing = this.npcSprites.get(key);
        if (!existing) {
          const sprite = new NPCSprite(this.scene, {
            parts: NPC_WEARABLES.neville,
            x: box.x - 4,
            y: box.y + 11,
            depth: depth + 1,
          });
          void sprite.create();
          sprite.setAlpha(this.pass.alpha);
          this.npcSprites.set(key, sprite);
        } else {
          existing.setAlpha(this.pass.alpha);
          // The sprite is cached across refreshes, so it has to be told when
          // its building moves (landscaping) or it stays at the old spot.
          existing.setPosition(box.x - 4, box.y + 11);
          existing.setBaseDepth(depth + 1);
        }
      } else {
        const key = `${objects.name}-neville`;
        this.npcSprites.get(key)?.destroy();
        this.npcSprites.delete(key);
      }
      if (processing) {
        this.addExtra(objects, "npc", SUNNYSIDE.npcs.fishMarket_npc_doing, {
          x: box.x - 4,
          y: box.y + 17,
          width: 20,
          depth: depth + 1,
          topAnchored: true,
        });
        const icon = ITEM_DETAILS[processing.name].image;
        if (this.scene.textures.exists(icon)) {
          // [FishMarket.tsx] a w-[36px] h-5 box at left-0 bottom-2; the icon
          // sits on its bottom edge at scale 0.8 (about its centre), and its
          // width is capped by the box (img max-width: 100%). Drawn native
          // size on that centre, its BOTTOM is the line — it was hanging
          // below it, in the ready-dishes row.
          const native = this.scene.textures.get(icon).get().width;
          const domWidth = Math.min(native, 36 / PIXEL_SCALE);
          this.addExtra(objects, "processingIcon", icon, {
            x: box.x + domWidth / 2 - native / 2,
            y: box.y + box.height - 8 / PIXEL_SCALE,
            width: native,
            depth: depth + 2,
            bottomAnchored: true,
          });
        }
      }
      this.addReadyRow(
        objects,
        ready.map((p) => p.name),
        40,
        depth,
      );
      if (ready.length > 0) this.addReadyAlert(objects, depth);
      return null;
    }

    if (name in COMPOSTER_IMAGES) {
      const producing = (
        item as { producing?: { startedAt: number; readyAt: number } }
      ).producing;
      const boost = (item as { boost?: unknown }).boost;
      // [Composter.tsx useCountdown] whole seconds, rounded up.
      const secondsLeft = producing
        ? Math.max(Math.ceil((producing.readyAt - now) / 1000), 0)
        : 0;
      const composting = secondsLeft > 0;
      const ready = !!producing?.readyAt && secondsLeft <= 0;
      const { width } = COMPOSTER_IMAGES[name as keyof typeof COMPOSTER_IMAGES];
      if (ready) this.addReadyAlert(objects, depth);
      // [Composter.tsx] the stopwatch shows whenever a boost is set (it is
      // only cleared on collect), at right -4 of the art-width div that
      // sits at the box's left edge.
      if (boost) {
        this.addExtra(objects, "boost", SUNNYSIDE.icons.stopwatch, {
          x: box.x + width + 4 - 10,
          y: box.y + box.height - 22 - 10,
          width: 10,
          depth: depth + 2,
        });
      }
      if (showTimers && composting && producing) {
        const total = Math.max(
          (producing.readyAt - producing.startedAt) / 1000,
          1,
        );
        // [Composter.tsx] a zero-height flex row at bottom 24px, centring
        // the bar's 14px-wide root; the bar hangs from that line (its top is
        // on it). It was drawn a whole bar-height (7px) higher.
        return {
          x: box.x + (32 - width) / 2 + width / 2 - 7,
          y: box.y + box.height - 24 / PIXEL_SCALE,
          pct: Math.min(((total - secondsLeft) / total) * 100, 100),
          seconds: secondsLeft,
        };
      }
      return null;
    }

    if (name === "Crafting Box") {
      // [useCraftingQueue.ts] each craft's stored readyAt is only a cache of
      // the boost windows; ready / in-progress key off the derived value.
      const rawQueue = slice.craftingBoxQueue ?? [];
      // [useCraftingQueue.ts] nothing queued: no alert, no bar.
      if (rawQueue.length === 0) return null;
      const windows = getCraftingBoostWindows(this.game());
      const timings = resolveCraftingQueueTimings({ queue: rawQueue, windows });
      const queue = rawQueue.map((craft, index) =>
        timings[index].readyAt === craft.readyAt
          ? craft
          : { ...craft, readyAt: timings[index].readyAt },
      );
      const inProgressIndex = queue.findIndex((i) => i.readyAt > now);
      const ready = queue.filter((i) => i.readyAt <= now);
      if (ready.length > 0) {
        // [CraftingBox.tsx] alert at -top-8 (≈12 src px), always shaking.
        this.addReadyAlert(objects, depth, 12);
      }
      if (showTimers && inProgressIndex >= 0) {
        // [CraftingBox.tsx CraftingTimer + useNodeTimer] a windowed craft
        // (baseDurationMs set) fills by WORK done and reads the boosted
        // countdown; a legacy one counts down to its readyAt for both.
        const job = queue[inProgressIndex];
        const startedAt = timings[inProgressIndex]?.startedAt;
        const timerStartedAt = startedAt ?? job.readyAt;
        const { baseDurationMs } = job;
        const readyAt =
          baseDurationMs !== undefined
            ? computeReadyAt({
                startedAt: timerStartedAt,
                baseDurationMs,
                windows,
              })
            : job.readyAt;
        const countdownSeconds = Math.max((readyAt - now) / 1000, 0);
        const workLeftSeconds =
          baseDurationMs !== undefined
            ? Math.max(
                (baseDurationMs -
                  workAccruedAt({
                    startedAt: timerStartedAt,
                    at: now,
                    windows,
                  })) /
                  1000,
                0,
              )
            : countdownSeconds;
        const total =
          baseDurationMs === undefined
            ? Math.max((job.readyAt - (startedAt ?? job.readyAt)) / 1000, 1)
            : Math.max(baseDurationMs / 1000, 1);
        // [CraftingBox.tsx] a zero-height row at bottom 0: the bar hangs
        // from it, its top on the box's bottom edge (as for the composter).
        return {
          x: box.x + 0.5 + 23 - 7.5,
          y: box.y + box.height,
          pct: Math.min(((total - workLeftSeconds) / total) * 100, 100),
          seconds: countdownSeconds,
        };
      }
      return null;
    }

    if (name === "Greenhouse") {
      const pots = Object.values(slice.greenhousePots ?? {});
      const hasActive = pots.some((pot) => pot.plant);
      const game = this.game();
      if (hasActive) {
        this.addExtra(objects, "smoke", SUNNYSIDE.building.smoke, {
          x: box.x + 26 - 50 / PIXEL_SCALE,
          // The DOM's `bottom` is the smoke's bottom edge.
          y: box.y + box.height - (46 + 30 / PIXEL_SCALE),
          width: 20,
          bottomAnchored: true,
          depth: depth + 1,
        });
      }
      const readyPlants = pots.filter(
        (pot) => pot.plant && isGreenhouseReady(now, pot, game),
      );
      // [Greenhouse.tsx] a full-width flex row at top 14, centred both ways,
      // of w-8 slots (32 CSS px), each icon scaled to the slot's width.
      this.addIconRow(
        objects,
        "ready",
        readyPlants
          .slice(0, MAX_POTS)
          .map((pot) => ITEM_DETAILS[pot.plant!.name].image),
        { top: box.y + 14, margin: 0, depth: depth + 2 },
      );
      return null;
    }

    if (name === "Crop Machine") {
      this.refreshCropMachine(objects, item, now, depth);
      return null;
    }

    // [PetHouse.tsx:121-134] zZ over the house while a pet inside is napping
    // (own farm only): width 10, top -8, left 1, animate-pulsate.
    if (name === "Pet House") {
      const machine = this.bridge.select((state) => state);
      if (
        machine.context.visitorId !== undefined &&
        helpRequired(machine.context.state).tasks.petHouse.count > 0
      ) {
        this.addVisitHelpDisc(objects, depth);
      }
      if (
        machine.context.visitorId === undefined &&
        this.hasNappingPetInHouse(machine.context.state, now)
      ) {
        const previous = objects.extras.get("sleeping");
        const zz = this.addExtra(
          objects,
          "sleeping",
          SUNNYSIDE.icons.sleeping,
          {
            x: box.x + 1,
            y: box.y - 8,
            width: 10,
            topAnchored: true,
            depth: depth + 2,
          },
        );
        if (zz && zz !== previous) objects.sleepPulse = pulsate(this.scene, zz);
        else objects.sleepPulse?.reapply();
      }
      return null;
    }

    if (name === "Aging Shed") {
      const racks = this.game().agingShed.racks;
      const jobs = [
        ...(racks.aging ?? []),
        ...(racks.fermentation ?? []),
        ...(racks.spice ?? []),
      ];
      if (jobs.some((job) => job.readyAt <= now)) {
        this.addReadyAlert(objects, depth);
      }
      return null;
    }

    return null;
  }

  /**
   * [CropMachine.tsx] shadow, growth-stage sheets over the idle machine,
   * the harvested-crops overlay and the ready-crop icon row.
   */
  private refreshCropMachine(
    objects: BuildingObjects,
    item: PlacedItem,
    now: number,
    depth: number,
  ) {
    const { box } = objects;
    this.addExtra(objects, "shadow", SUNNYSIDE.building.shadowCropMachine, {
      // `bottom-0 right-1` inside the 80-wide machine div.
      x: box.x + box.width - 80 - 4 / PIXEL_SCALE,
      y: box.y + box.height,
      width: 80,
      bottomAnchored: true,
      depth: depth - 1,
    });

    // [CropMachine.tsx useCropMachineView] on a windowed machine the stored
    // pack timings are caches; the DERIVED ones drive the stage, the ready
    // icons and the harvest overlay. A legacy machine's queue passes through.
    const queue = getResolvedCropMachineQueue(
      item as CropMachineBuilding,
      getCropMachineBoostWindows(this.game()),
    );

    // Growth-stage sheet over the machine [Planting/Sprouting/Maturing/
    // Harvesting]. [cropMachine.ts getGrowingCropPackStage] a windowed pack's
    // stages are thirds of its real start->readyAt interval, a legacy pack's
    // thirds of totalGrowTime; harvesting is the last 5s either way.
    const growingIndex = findGrowingCropPackIndex(queue, now);
    const growing =
      growingIndex !== undefined ? queue[growingIndex] : undefined;
    if (growing?.startTime) {
      const stageDuration =
        growing.baseDurationMs !== undefined && growing.readyAt !== undefined
          ? (growing.readyAt - growing.startTime) / 3
          : growing.totalGrowTime / 3;
      const stage1 = growing.startTime + stageDuration;
      const stage2 = stage1 + stageDuration;
      const harvestAt = growing.startTime + stageDuration * 3 - 5000;
      // [cropMachine.ts needsOilToFinishPack -> "paused"] a pack that ran out
      // of oil freezes: the machine stops ticking, so its stage stays the one
      // it had when the oil ran out, and the sheet stops animating.
      const paused =
        !growing.readyAt && !!growing.growsUntil && growing.growsUntil <= now;
      const stageAt = paused ? (growing.growsUntil as number) : now;
      const stage =
        stageAt < stage1
          ? "planting"
          : stageAt < stage2
            ? "sprouting"
            : stageAt < harvestAt
              ? "maturing"
              : "harvesting";
      // [Planting/Sprouting/Maturing/Harvesting.tsx] each plays at its
      // calculateFPS(...)[0] rate (SpriteAnimator takes one fps).
      const sheets: Record<
        string,
        { url: string; steps: number; fps: number }
      > = {
        planting: {
          url: SUNNYSIDE.building.plantingCropMachine,
          steps: 16,
          fps: CROP_MACHINE_FPS.planting,
        },
        sprouting: {
          url: SUNNYSIDE.building.sproutingCropMachine,
          steps: 16,
          fps: CROP_MACHINE_FPS.growing,
        },
        maturing: {
          url: SUNNYSIDE.building.maturingCropMachine,
          steps: 16,
          fps: CROP_MACHINE_FPS.growing,
        },
        harvesting: {
          url: SUNNYSIDE.building.harvestingCropMachine,
          steps: 13,
          fps: CROP_MACHINE_FPS.harvesting,
        },
      };
      const sheet = sheets[stage];
      if (this.scene.textures.exists(sheet.url)) {
        const animKey = `${sheet.url}-loop`;
        if (!this.scene.anims.exists(animKey)) {
          this.scene.anims.create({
            key: animKey,
            frames: this.scene.anims.generateFrameNumbers(sheet.url, {
              start: 0,
              end: sheet.steps - 1,
            }),
            frameRate: sheet.fps,
            repeat: -1,
          });
        }
        if (
          !objects.stageSheet ||
          objects.stageSheet.anims.currentAnim?.key !== animKey
        ) {
          objects.stageSheet?.destroy();
          objects.stageSheet = this.scene.add
            .sprite(box.x, box.y + box.height, sheet.url)
            .setOrigin(0, 1);
          objects.stageSheet.setScale(80 / 80);
          objects.stageSheet.play(animKey);
        }
        objects.stageSheet.setPosition(box.x, box.y + box.height);
        objects.stageSheet.setDepth(depth + 1);
        objects.stageSheet.setAlpha(this.pass.alpha);
        // [<Planting paused />] the out-of-oil pack's sheet stops animating.
        if (paused) objects.stageSheet.anims.pause();
        else objects.stageSheet.anims.resume();
      }
    } else {
      objects.stageSheet?.destroy();
      objects.stageSheet = undefined;
    }

    // Harvested crops overlay + ready-crop icon row.
    const readyCrops = queue.filter((pack) => isCropPackReady(pack, now));
    if (readyCrops.length > 0) {
      this.addExtra(
        objects,
        "harvested",
        SUNNYSIDE.building.harvestedCropsImage,
        {
          x: box.x,
          y: box.y + box.height - 3,
          width: 15,
          bottomAnchored: true,
          depth: depth + 2,
        },
      );
      // [CropMachine.tsx] a wrapping, centred flex row at top 16 of w-8 m-0.5
      // slots, z-10 (so it paints over neighbouring entities too).
      this.addIconRow(
        objects,
        "ready-crop",
        readyCrops.map((pack) => ITEM_DETAILS[pack.crop]?.image),
        { top: box.y + 16, margin: 2 / PIXEL_SCALE, depth: Z10_DEPTH + depth },
      );
    }
  }

  /** The five Recipes-flow buildings [FirePit/Kitchen/Bakery/Deli/SmoothieShack]. */
  private refreshCooking(
    objects: BuildingObjects,
    slice: Slice,
    item: PlacedItem,
    now: number,
    depth: number,
  ) {
    const name = objects.name as CookingBuilding;
    const { box } = objects;
    const layout = COOKING_LAYOUT[name];
    const crafting = this.resolvedCrafting(item, name);
    const cooking = crafting.find((product) => product.readyAt > now);
    const ready = crafting.filter((product) => product.readyAt <= now);

    objects.base?.setAlpha((cooking ? 0.8 : 1) * this.pass.alpha);

    if (layout.shadow) {
      this.addExtra(objects, "shadow", shadow, {
        ...this.anchored(box, layout.shadow, 15),
        width: layout.shadow.width,
        depth: depth + 1,
      });
    }

    const npc = cooking ? layout.npcDoing : layout.npcIdle;
    this.addExtra(objects, "npc", npc.texture, {
      ...this.anchored(box, npc, npc.width),
      width: npc.width,
      depth: depth + 2,
      flip: npc.flip,
    });

    // Desk drawn over the NPC [SmoothieShack.tsx].
    if (name === "Smoothie Shack") {
      const desk = SMOOTHIE_SHACK_DESK_VARIANTS[slice.season];
      if (this.scene.textures.exists(desk)) {
        this.addExtra(objects, "desk", desk, {
          x: box.x + box.width - 12 - 24,
          y: box.y + (slice.season === "summer" ? 2 : 0),
          width: 24,
          topAnchored: true,
          depth: depth + 3,
          // [SmoothieShack.tsx] the desk dims with the shack while cooking.
          alpha: cooking ? 0.8 : 1,
        });
      }
    }

    if (cooking && layout.smoke) {
      this.addExtra(objects, "smoke", SUNNYSIDE.building.smoke, {
        x: box.x + layout.smoke.left,
        y: box.y + box.height - layout.smoke.bottom,
        width: layout.smoke.width,
        bottomAnchored: true,
        depth: depth + 1,
      });
    }

    if (cooking) {
      const icon = ITEM_DETAILS[cooking.name].image;
      if (this.scene.textures.exists(icon)) {
        const w = this.scene.textures.get(icon).get().width;
        let x: number;
        if (layout.icon.anchor === "left") {
          x = box.x + Math.floor(layout.icon.base - w / 2);
        } else if (layout.icon.formula === "half") {
          x = box.x + box.width - Math.floor(layout.icon.base - w / 2) - w;
        } else {
          x = box.x + box.width - Math.floor((layout.icon.base - w) / 2) - w;
        }
        this.addExtra(objects, "cookingIcon", icon, {
          x,
          y: box.y + box.height - layout.icon.bottom,
          width: w,
          bottomAnchored: true,
          depth: depth + 4,
        });
      }
    }

    this.addReadyRow(
      objects,
      ready.map((product) => product.name),
      layout.readyLeftOffsetCss,
      depth,
    );
    if (ready.length > 0) this.addReadyAlert(objects, depth);

    // [FirePit.tsx showHelper] one nudge at a time across the whole farm.
    if (
      name === "Fire Pit" &&
      !cooking &&
      getTutorialNudge(this.game()) === "firepit-cook"
    ) {
      this.addTutorialHelper(objects, depth);
    }
  }

  /**
   * [useCookingState.ts] a cooking building's queue with each recipe's ready
   * time DERIVED from the live cooking boost windows (and the oil in the
   * tank) rather than read off its stored `readyAt`, which is only a cache.
   */
  private resolvedCrafting(
    item: PlacedItem,
    name: CookingBuilding,
  ): BuildingProduct[] {
    const crafting = item.crafting ?? [];
    const timings = resolveCookingQueueTimings({
      crafting,
      windows: getCookingBoostWindows(this.game()),
      oil: getCookingOil({ building: item, buildingName: name }),
    });
    return crafting.map((recipe, index) =>
      timings[index].readyAt === recipe.readyAt
        ? recipe
        : { ...recipe, readyAt: timings[index].readyAt },
    );
  }

  /**
   * [FirePit.tsx / WorkBench.tsx] tutorial pointer: click_icon, width 18,
   * right -8, top 20, pulsating — same tween as the crop tutorial icon
   * [CropRenderer.syncTutorialIcon]. Clicks on it reach the building, as the
   * DOM's icon sits inside the building's click wrapper.
   */
  private addTutorialHelper(objects: BuildingObjects, depth: number) {
    const { box } = objects;
    const previous = objects.extras.get(TUTORIAL_HELPER);
    const icon = this.addExtra(
      objects,
      TUTORIAL_HELPER,
      SUNNYSIDE.icons.click_icon,
      {
        x: box.x + box.width + 8 - 18,
        y: box.y + 20,
        width: 18,
        depth: depth + 5,
        onClick: () =>
          this.onBuildingClick(objects.name, objects.id, objects.index),
      },
    );
    if (!icon) return;
    if (icon !== previous) {
      objects.helperTween?.remove();
      objects.helperTween = undefined;
    }
    // [FirePit.tsx:179 / WorkBench.tsx:81] animate-pulsate, ungated. addExtra
    // re-applies the rest scale every pass; put the running pulse back.
    if (objects.helperTween) objects.helperTween.reapply();
    else objects.helperTween = pulsate(this.scene, icon);
  }

  /** [ReadyRecipes.tsx] floating item icons hanging below the box. */
  private addReadyRow(
    objects: BuildingObjects,
    names: string[],
    leftOffsetCss: number,
    depth: number,
  ) {
    const { box } = objects;
    names.forEach((itemName, index) => {
      const icon = ITEM_DETAILS[itemName as keyof typeof ITEM_DETAILS]?.image;
      if (!icon || !this.scene.textures.exists(icon)) return;
      const w = this.scene.textures.get(icon).get().width;
      this.addExtra(objects, `readyRow-${index}`, icon, {
        x: box.x + (w / 2) * index + leftOffsetCss / PIXEL_SCALE,
        y: box.y + box.height + 3.8,
        width: w,
        bottomAnchored: true,
        // z-30 in the DOM, and building placements are z-auto, so the row
        // paints over every neighbouring building, not just its own.
        depth: READY_ROW_DEPTH + depth + index * 0.01,
        outline: HIGHLIGHT,
      });
    });
  }

  /**
   * [Greenhouse.tsx / CropMachine.tsx] a centred, wrapping flex row of `w-8`
   * icons (32 CSS px slots plus `margin` on every side) starting at `top`,
   * each line centred vertically on its tallest icon. Icons draw at native
   * size [core/pixelArt.ts], centred where the DOM displays them, with the
   * img-highlight-heavy rim.
   */
  private addIconRow(
    objects: BuildingObjects,
    keyPrefix: string,
    urls: (string | undefined)[],
    options: { top: number; margin: number; depth: number },
  ) {
    const { box } = objects;
    const display = 32 / PIXEL_SCALE;
    const slot = display + options.margin * 2;
    const perLine = Math.max(1, Math.floor(box.width / slot));
    const icons = urls.flatMap((url) => {
      if (!url || !this.scene.textures.exists(url)) return [];
      const frame = this.scene.textures.get(url).get();
      return [{ url, width: frame.width, height: frame.height }];
    });
    let lineTop = options.top;
    for (let start = 0; start < icons.length; start += perLine) {
      const line = icons.slice(start, start + perLine);
      const lineHeight =
        Math.max(...line.map((icon) => (display * icon.height) / icon.width)) +
        options.margin * 2;
      const lineLeft = box.x + (box.width - line.length * slot) / 2;
      line.forEach((icon, column) => {
        const index = start + column;
        // [w-8] every icon is drawn 32 CSS px wide, whatever its native size:
        // at native size a 16px crop sat beside a 12px one (player report).
        const height = (display * icon.height) / icon.width;
        this.addExtra(objects, `${keyPrefix}-${index}`, icon.url, {
          x: lineLeft + column * slot + options.margin,
          y: lineTop + lineHeight / 2 - height / 2,
          width: display,
          fit: true,
          depth: options.depth + index * 0.01,
          outline: HIGHLIGHT_HEAVY,
        });
      });
      lineTop += lineHeight;
    }
  }

  private caveMerchantSeen(farmId: number) {
    const raw = readCaveMerchantSeen(farmId);
    if (this.caveSeen?.raw !== raw) {
      this.caveSeen = { raw, parsed: parseCaveMerchantSeen(raw) };
    }
    return this.caveSeen.parsed;
  }

  /**
   * [TownCenter.tsx / House.tsx / Manor.tsx / Mansion.tsx] home-building
   * extras: the daily-reward chest (click -> global DAILY_REWARD modal),
   * the mailbox (click -> letterBox farm modal, news alert from the discord
   * cache) and the transient collect heart. The HomeBumpkins row renders in
   * PlayerRenderer (it owns NPCSprite lifecycles).
   */
  private refreshHomeExtras(
    objects: BuildingObjects,
    name: keyof typeof HOME_EXTRA_OFFSETS,
    now: number,
    depth: number,
  ) {
    const { box } = objects;
    const offsets = HOME_EXTRA_OFFSETS[name];
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const visiting = machine.context.visitorId !== undefined;
    // The chest wrapper is z-20 in the DOM, so it beats the HomeBumpkins row
    // and every row below the building.
    const topDepth = DEPTHS.ENTITY_BASE + box.y + box.height;

    // Daily-reward chest [DailyReward.tsx]: level 6+, own farm only.
    const hasChestLevel = meetsLevelRequirement(
      getAscensionLevel({
        experience: game.bumpkin?.experience ?? 0,
        ascensionLevel: game.island.ascensionLevel ?? 0,
      }),
      { ascension: 0, level: 6 },
    );
    if (!visiting && hasChestLevel) {
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const collected =
        (game.dailyRewards?.chest?.collectedAt ?? 0) > today.getTime();
      // Inner div: left 1.5 tiles, top 1 tile; chest fills its 16px div.
      const chestX = box.x + offsets.daily.x + 24;
      const chestY = box.y + offsets.daily.y + 16;
      this.addExtra(
        objects,
        "daily-chest",
        collected
          ? SUNNYSIDE.decorations.treasure_chest_opened
          : SUNNYSIDE.decorations.treasure_chest,
        {
          x: chestX,
          y: chestY + 16,
          width: 16,
          depth: topDepth + 2,
          bottomAnchored: true,
          onClick: () => this.bridge.openModal("DAILY_REWARD"),
        },
      );
      if (!collected) {
        // [DailyReward.tsx] animate-float when animations are on.
        this.addExtra(
          objects,
          "daily-alert",
          SUNNYSIDE.icons.expression_alerted,
          {
            x: chestX + 6,
            y: chestY - 14,
            width: 4,
            depth: topDepth + 3,
            motion: "float",
          },
        );
      }
    }

    // Mailbox [LetterBox.tsx]: 16px hit div, art 8px at (+4, 0).
    const mailX =
      "right" in offsets.letter
        ? box.x + box.width - offsets.letter.right - 16
        : box.x + offsets.letter.x;
    const mailY =
      "bottomUp" in offsets.letter
        ? box.y + box.height - offsets.letter.bottomUp - 16
        : box.y + offsets.letter.y;
    // [LetterBox.tsx] the mailbox img and its hit div set no z, so they paint
    // (and click) with the home building's own placement row: fences, crops
    // and collectibles in the rows below cover them.
    const mailDepth = depth + 1;
    this.addExtra(objects, "mailbox", mailboxImg, {
      x: mailX + 4,
      y: mailY,
      width: 8,
      depth: mailDepth,
    });

    let hasNews = false;
    try {
      const latest = getDiscordNewsLatestAt();
      const read = getDiscordNewsReadAt();
      hasNews = !visiting && !!latest && (!read || latest > read);
    } catch {
      // storage unavailable — no alert
    }

    // The news icon lives outside the extras map, which is wiped every 1s
    // tick, so it can keep an animation running across ticks.
    //
    // [LetterBox.tsx] pulses it with a CSS scale(1 -> 1.1) over 1s when
    // animations are on. Ported literally that jitters: scaling a 13px
    // sprite at our fractional zoom resamples it every frame, and a smooth
    // glide steps unevenly between screen pixels. So it moves in whole source
    // pixels only — a 1px hop on the same 1s cycle, never scaled.
    if (hasNews) {
      const alertY = mailY - 13;
      const alert = (objects.mailAlert ??= (() => {
        const image = resolveArtObject(this.scene, undefined, newsIcon);
        image?.setOrigin(0, 0);
        if (image) nativeScale(image, 13);
        return image;
      })());
      if (alert) {
        const alertX =
          mailX + 1.8 + (13 - (alert.frame?.width ?? alert.width)) / 2;
        alert.setDepth(topDepth + 1.5).setVisible(true);
        const animate = this.bridge.ui.get().showAnimations;
        if (
          alert.x !== alertX ||
          objects.mailAlertRestY !== alertY ||
          !!objects.mailAlertHop !== animate
        ) {
          objects.mailAlertHop?.remove();
          objects.mailAlertRestY = alertY;
          alert.setPosition(alertX, alertY);
          objects.mailAlertHop = animate
            ? this.scene.time.addEvent({
                delay: 500,
                loop: true,
                callback: () =>
                  alert.setY(alert.y === alertY ? alertY - 1 : alertY),
              })
            : undefined;
        }
      }
    } else {
      objects.mailAlertHop?.remove();
      objects.mailAlertHop = undefined;
      objects.mailAlert?.destroy();
      objects.mailAlert = undefined;
    }

    // [LetterBox.tsx] the 16px hit div; the news icon (13px, 13px above it)
    // is its child and clicks too. No wider: the chest sits beside it.
    const iconTop = hasNews ? 13 : 0;
    objects.letterZone ??= this.scene.add.zone(0, 0, 16, 16).setOrigin(0, 0);
    objects.letterZone
      .setPosition(mailX, mailY - iconTop)
      .setSize(16, 16 + iconTop)
      .setDepth(mailDepth);
    if (!objects.letterZone.input) {
      makeClickable(
        this.scene,
        objects.letterZone,
        () => this.bridge.farmModal.open("letterBox"),
        {
          // [TownCenter.tsx / House.tsx] the DOM mailbox opens on a visit too.
          visitClickable: true,
          glow: () => objects.extras.get("mailbox"),
        },
      );
    }

    this.heartAnchor = { x: box.x + 8, y: box.y + 10, depth: topDepth + 3 };
    if (this.heart || this.heartHide) this.syncHouseHeart();
  }

  /**
   * Collect heart [House.tsx], for 3s after recipes.collected — only while
   * the Bumpkin stands by the house; a Bumpkin placed on the farm gets the
   * heart above it instead [PlacedBumpkin.tsx -> PlayerRenderer]. Fades in
   * and out over 150ms and floats with animations on [animate-float].
   */
  private syncHouseHeart() {
    const anchor = this.heartAnchor;
    const placed = this.bridge.select(
      (state) => !!state.context.state.bumpkin.coordinates,
    );
    const show =
      !!this.heartHide &&
      !!anchor &&
      !placed &&
      // Out on the farm, it has the heart over it [PlayerRenderer].
      !homeBumpkinIsAway(this.scene) &&
      this.scene.textures.exists(SUNNYSIDE.icons.heart);
    if (!show || !anchor) {
      const heart = this.heart;
      const float = this.heartFloat;
      this.heart = undefined;
      this.heartFloat = undefined;
      // Still due, the Bumpkin out walking takes it over: it goes at once
      // rather than fade out beside the one over the Bumpkin.
      if (heart && this.heartHide && homeBumpkinIsAway(this.scene)) {
        float?.remove();
        heart.destroy();
      } else if (heart) {
        fadeOpacity(this.scene, heart, 0, () => {
          float?.remove();
          heart.destroy();
        });
      }
      return;
    }
    if (!this.heart) {
      this.heart = this.scene.add
        .image(0, 0, SUNNYSIDE.icons.heart)
        .setOrigin(0, 0)
        .setAlpha(0);
      nativeScale(this.heart, 10);
      fadeOpacity(this.scene, this.heart, 1);
    }
    this.heart.setDepth(anchor.depth);
    if (this.heart.x === anchor.x && this.heart.getData("restY") === anchor.y) {
      return;
    }
    this.heartFloat?.remove();
    this.heartFloat = undefined;
    this.heart.setPosition(anchor.x, anchor.y).setData("restY", anchor.y);
    // [House.tsx] animate-float, following the animations setting live.
    this.heartFloat = floatBob(this.scene, this.heart, {
      isOn: () => this.bridge.ui.get().showAnimations,
    });
  }

  /**
   * [HenHouse.tsx / Barn.tsx / Pigpen.tsx] hungry / sick / needs-love icon row, centred
   * above the building (-top-2, gap-2). Reads live state each 1s tick so
   * time-gated flags (awakeAt, love window) flip on schedule. Each icon
   * has the `ready` shake with animations on.
   */
  private refreshAnimalAlerts(
    objects: BuildingObjects,
    name: "Hen House" | "Barn" | "Pigpen",
    now: number,
    depth: number,
  ) {
    const { box } = objects;
    const game = this.bridge.select((state) => state.context.state);
    const buildingKey =
      name === "Hen House" ? "henHouse" : name === "Barn" ? "barn" : "pigpen";
    const animals = Object.values(game[buildingKey].animals);
    const lockedIds = getOverCapacityAnimalIds(buildingKey, game);

    const icons: { key: string; src: string; width: number }[] = [];
    if (
      animals.some(
        // [_hasHungryAnimals] the DERIVED ready time, not the stored awakeAt.
        (animal) =>
          getAnimalReadyAt(animal, game) < now && !lockedIds.has(animal.id),
      )
    ) {
      icons.push({
        key: "hungry",
        src: SUNNYSIDE.icons.expression_alerted,
        width: 4,
      });
    }
    if (animals.some((animal) => animal.state === "sick")) {
      icons.push({
        key: "sick",
        src: SUNNYSIDE.icons.expression_stress,
        width: 7,
      });
    }
    if (
      animals.some(
        (animal) =>
          !isAnimalCoveredByGoldenAsset({
            state: game,
            animalType: animal.type,
          }) &&
          isAnimalReadyForLove(animal, now, getAnimalReadyAt(animal, game)),
      )
    ) {
      icons.push({
        key: "love",
        src: SUNNYSIDE.icons.expression_chat,
        width: 8,
      });
    }

    // Row centred at box top: gap-2 = 8 CSS px ≈ 3 src px. `-top-2` puts the
    // row's TOP 8 CSS px above the box; icons are centred on its height.
    const GAP = 3;
    const rowTop = box.y - 8 / PIXEL_SCALE;
    const heightOf = (src: string) =>
      this.scene.textures.exists(src)
        ? this.scene.textures.get(src).get().height
        : 0;
    const rowHeight = Math.max(0, ...icons.map((icon) => heightOf(icon.src)));
    const totalWidth =
      icons.reduce((sum, icon) => sum + icon.width, 0) +
      GAP * Math.max(0, icons.length - 1);
    let x = box.x + (box.width - totalWidth) / 2;
    for (const icon of icons) {
      this.addExtra(objects, `animal-alert-${icon.key}`, icon.src, {
        x,
        y: rowTop + (rowHeight - heightOf(icon.src)) / 2,
        width: icon.width,
        depth: depth + 2,
        topAnchored: true,
        motion: "shake",
      });
      x += icon.width + GAP;
    }
  }

  /** [BuildingImageWrapper] alert at top -12 (or -12.19 for CraftingBox). */
  private addReadyAlert(
    objects: BuildingObjects,
    depth: number,
    topOffset = 12,
  ) {
    const { box } = objects;
    const alert = this.addExtra(
      objects,
      READY_ALERT,
      SUNNYSIDE.icons.expression_alerted,
      {
        x: box.x + box.width / 2 - 2,
        y: box.y - topOffset,
        width: 4,
        topAnchored: true,
        depth: depth + 5,
        // [BuildingImageWrapper] `ready` with animations on, in whole pixels.
        motion: "shake",
      },
    );
    void alert;
  }

  /**
   * [PetHouse.tsx / House.tsx / Manor.tsx / Mansion.tsx / TownCenter.tsx]
   * the visiting help disc: a 20px disc 8px above the building's top-left
   * with the 14px drag icon inset (right 3, top 2). Clicking it is a click
   * on the building, which helps.
   */
  private addVisitHelpDisc(objects: BuildingObjects, depth: number) {
    const { box } = objects;
    const onClick = () =>
      this.onBuildingClick(objects.name, objects.id, objects.index);
    this.addExtra(objects, "help-disc", SUNNYSIDE.icons.disc, {
      x: box.x,
      y: box.y - 8,
      width: 20,
      depth: depth + 3,
      onClick,
      visitClickable: true,
    });
    this.addExtra(objects, "help-drag", SUNNYSIDE.icons.drag, {
      x: box.x + 3,
      y: box.y - 8 + 2,
      width: 14,
      depth: depth + 3.1,
      onClick,
      visitClickable: true,
    });
  }

  /**
   * The greenhouse's art with each pot's window over the summer art, then
   * the season's overlay, baked into one texture [layeredTexture]: dark
   * while a pot is empty, lit while it grows, plain once it is ready. Pots
   * are only recorded once planted, so they are walked by id.
   */
  private greenhouseTexture(slice: Slice, now: number): string | undefined {
    const game = this.game();
    const pots = slice.greenhousePots ?? {};
    const layers = [GREENHOUSE_SUMMER_ART];
    for (let id = 1; id <= MAX_POTS; id++) {
      const pot = pots[id];
      if (!pot?.plant) layers.push(GREENHOUSE_WINDOWS[id].empty);
      else if (!isGreenhouseReady(now, pot, game)) {
        layers.push(GREENHOUSE_WINDOWS[id].lit);
      }
    }
    const seasonOverlay = GREENHOUSE_SEASON_OVERLAY[slice.season];
    if (seasonOverlay) layers.push(seasonOverlay);
    return layeredTexture(this.scene, layers);
  }

  private addExtra(
    objects: BuildingObjects,
    key: string,
    texture: string,
    options: {
      x: number;
      y: number;
      width: number;
      depth: number;
      topAnchored?: boolean;
      bottomAnchored?: boolean;
      flip?: boolean;
      /** White img-highlight rim, in source px [core/pixelArt.outlinedTexture]. */
      outline?: number;
      /**
       * Scale the art to exactly `width` (an <img> with a fixed CSS width,
       * like the `w-8` ready icons) instead of drawing it at native size.
       */
      fit?: boolean;
      /** The extra's own opacity, before the pass's [pass.alpha]. */
      alpha?: number;
      /**
       * Bound ONCE, when the object is first created. Extras survive across
       * passes now, so a caller wiring its own makeClickable on the returned
       * object would stack a fresh handler every second.
       */
      onClick?: () => void;
      /** [pointer-events-auto] still clickable on a visit (help discs). */
      visitClickable?: boolean;
      /**
       * A looping motion bound when the object is created, gated live on the
       * animations setting [styles.css .ready shake / animate-float].
       */
      motion?: "shake" | "float";
    },
  ): ArtObject | undefined {
    // Animated art (cooking NPCs, smoke) plays its converted strip.
    // resolveArtObject reuses the object we already have under this key —
    // keeping a running animation running — and only builds a new one when the
    // art changes kind (Image <-> Sprite).
    const previous = objects.extras.get(key);
    const image = resolveArtObject(this.scene, previous, texture);
    if (!image) return undefined;
    image.setOrigin(0, options.bottomAnchored ? 1 : 0);
    image.setDepth(options.depth);
    // Explicitly cleared, not just set: a reused object keeps the last pass's
    // flip otherwise.
    image.setFlipX(!!options.flip);
    image.setAlpha((options.alpha ?? 1) * this.pass.alpha);
    // Native pixels, re-centred on the spot the DOM's width put it — or, for
    // `fit`, scaled to exactly that width.
    const shift = nativeScale(image, options.width);
    const native = image.frame?.width ?? image.width;
    const fit = options.fit && native ? options.width / native : 1;
    if (fit !== 1) image.setScale(fit);
    let x = options.x + (fit !== 1 ? 0 : shift);
    let y = options.y;
    // Swap in the baked outlined texture, padded by the rim on every side, so
    // the art itself keeps the footprint computed above. A fitted icon bakes
    // its rim at the inverse scale so it stays the same on screen.
    const outlined =
      options.outline && !("anims" in image)
        ? outlinedTexture(this.scene, texture, options.outline / fit)
        : undefined;
    if (outlined) {
      image.setTexture(outlined.key).setScale(outlined.scale * fit);
      const pad = outlined.pad * fit;
      x -= pad;
      y += options.bottomAnchored ? pad : -pad;
    }
    // Only move it when its rest spot changed: rewriting the same spot every
    // pass snapped a bobbing or shaking icon back mid-motion.
    const restAt = `${x},${y}`;
    if (image !== previous || image.getData("restAt") !== restAt) {
      image.setPosition(x, y);
      image.setData("restAt", restAt);
    }
    if (options.onClick && image !== previous) {
      // [DailyReward.tsx] hover:img-highlight on the chest.
      makeClickable(this.scene, image, options.onClick, {
        glow: () => image,
        visitClickable: options.visitClickable,
      });
    }
    if (options.motion && image !== previous) {
      const isOn = () => this.bridge.ui.get().showAnimations;
      if (options.motion === "shake") {
        readyShake(this.scene, image, 4000, isOn);
      } else {
        floatBob(this.scene, image, { isOn });
      }
    }
    objects.extras.set(key, image);
    this.claimedExtras.add(key);
    return image;
  }

  /** Destroy the extras this pass did not re-add. */
  /**
   * Drop the per-state objects that live outside `extras` (the Crop Machine
   * stage sheet, the mailbox news icon and its zone, Neville). The extras
   * themselves go in the sweep, since nothing re-claims them.
   */
  private clearStateObjects(objects: BuildingObjects) {
    objects.stageSheet?.destroy();
    objects.stageSheet = undefined;
    objects.mailAlertHop?.remove();
    objects.mailAlertHop = undefined;
    objects.mailAlert?.destroy();
    objects.mailAlert = undefined;
    objects.mailAlertRestY = undefined;
    objects.letterZone?.destroy();
    objects.letterZone = undefined;
    const npcKey = `${objects.name}-neville`;
    this.npcSprites.get(npcKey)?.destroy();
    this.npcSprites.delete(npcKey);
  }

  private sweepExtras(objects: BuildingObjects) {
    for (const [key, image] of objects.extras) {
      if (this.claimedExtras.has(key)) continue;
      image.destroy();
      objects.extras.delete(key);
    }
  }

  /** DOM offsets: left/right/top/bottom measured inside the box. */
  private anchored(
    box: WorldRect,
    anchor: { left?: number; right?: number; top?: number; bottom?: number },
    width: number,
  ): { x: number; y: number; topAnchored?: boolean; bottomAnchored?: boolean } {
    const x =
      anchor.right !== undefined
        ? box.x + box.width - anchor.right - width
        : box.x + (anchor.left ?? 0);
    if (anchor.bottom !== undefined) {
      return { x, y: box.y + box.height - anchor.bottom, bottomAnchored: true };
    }
    return { x, y: box.y + (anchor.top ?? 0), topAnchored: true };
  }

  /** [PetHouse.tsx useNappingPetInPetHouse] */
  private hasNappingPetInHouse(game: GameState, now: number) {
    const commonPets = game.pets?.common ?? {};
    const placedCommon = Object.entries(game.petHouse?.pets ?? {}).some(
      ([name, items]) =>
        items?.some((item) => item.coordinates) &&
        isPetNapping(commonPets[name as PetName], now),
    );
    if (placedCommon) return true;
    return Object.values(game.pets?.nfts ?? {}).some(
      (pet) => pet.location === "petHouse" && isPetNapping(pet, now),
    );
  }

  private composterState(
    item: PlacedItem,
    now: number,
  ): "idle" | "composting" | "ready" {
    const producing = (
      item as { producing?: { startedAt: number; readyAt: number } }
    ).producing;
    if (!producing?.readyAt) return "idle";
    const secondsLeft = (producing.readyAt - now) / 1000;
    if (secondsLeft > 0) return "composting";
    return "ready";
  }

  private itemOf(slice: Slice, name: BuildingName, id: string) {
    return slice.buildings[name]?.find((building) => building.id === id);
  }

  private game() {
    return this.bridge.select((state) => state.context.state);
  }

  update(_time: number, delta: number) {
    const elapsed = this.secondElapsed(delta);
    let extrasChanged = false;
    if (this.extrasDirty || elapsed) {
      this.extrasDirty = false;
      const key = this.readExtrasKey();
      extrasChanged =
        !!this.extrasKey &&
        key.some((value, index) => value !== this.extrasKey?.[index]);
      this.extrasKey = key;
    }
    if (!elapsed && !extrasChanged) return;
    const slice = this.bridge.select((state) => this.selector(state));
    const now = Date.now();
    // One art context and help count per tick, not per building.
    const ctx = this.artContext(slice, now);
    for (const objects of this.nodes.values()) {
      this.refreshBuilding(objects, slice, now, ctx);
    }
    this.applyMovingVisibility();
  }

  /**
   * [Building.tsx InProgressBuilding] a building that mounts within a second
   * of being placed opens its Constructing panel. The DOM only mounts it once
   * the game is back out of landscaping, so wait for that transition.
   */
  private openConstructingIfJustPlaced(
    name: BuildingName,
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
      const placed = machine.context.state.buildings[name]?.find(
        (building) => building.id === item.id,
      );
      if (!placed || (placed.readyAt ?? 0) <= Date.now()) return;
      this.bridge.farmModal.open("buildingConstructing", {
        name,
        id: item.id,
      });
    });
  }

  /** [SFTDetailPopover.tsx] the name/buff popover beside the building. */
  private openSftPopover(name: BuildingName, id: string) {
    const objects = this.nodes.get(`${name}#${id}`);
    if (!objects) return;
    // [Toolshed.tsx / Warehouse.tsx] the popover opens where the building
    // is; the camera stays put, as for every other building.
    this.bridge.anchors.setAnchor("sft-popover", objects.box);
    // Deferred past this click's event burst: the popover's outside-click
    // closer is a document pointerdown listener.
    setTimeout(
      () => this.bridge.sftPopover.set({ anchorId: "sft-popover", name }),
      0,
    );
  }

  /** [Building.tsx + each component's handleClick] */
  private onBuildingClick(name: BuildingName, id: string, index: number) {
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const item = game.buildings[name]?.find((building) => building.id === id);
    if (!item) return;
    const now = Date.now();

    // [Building.tsx BuildingComponent] destroyed wins over constructing.
    const destroyedBy = isBuildingDestroyed({
      name,
      id,
      game,
      now: Date.now(),
    });
    if (destroyedBy) {
      this.bridge.farmModal.open("buildingDestroyed", {
        name,
        event: destroyedBy,
      });
      return;
    }

    const isInProgress = (item.readyAt ?? 0) > now;
    // A visitor only looks into a finished Terrarium: the Constructing panel
    // is the owner's.
    if (
      name === "Terrarium" &&
      isInProgress &&
      machine.context.visitorId !== undefined
    ) {
      return;
    }

    // [Building.tsx InProgressBuilding] every building under construction
    // opens the Constructing panel, Toolshed/Warehouse/Tent included.
    if (isInProgress) {
      this.bridge.farmModal.open("buildingConstructing", { name, id });
      return;
    }

    // Visiting [PetHouse.tsx:67-82 / Manor.tsx etc]: once built and intact
    // (the checks above come first, as the DOM's wrappers do), the home set
    // navigates into the visited interior; Pet House helps all pets first
    // when needed. A built Tent is non-interactive [Tent.tsx:46-66].
    if (machine.context.visitorId !== undefined) {
      if (name === "Tent") return;
      const farmId = machine.context.farmId;
      if (name === "Pet House") {
        if (helpRequired(game).tasks.petHouse.count > 0) {
          this.bridge.dispatch({
            type: "pet.helpAllPetsInHouse",
            totalHelpedToday: machine.context.totalHelpedToday ?? 0,
            // oxlint-disable-next-line @typescript-eslint/no-explicit-any
          } as any);
          playActionSound("pet");
          if (isHelpComplete({ game: this.game() })) {
            this.bridge.farmModal.open("farmHelped");
          }
          return;
        }
        this.bridge.navigateTo(`/visit/${farmId}/pet-house`);
        return;
      }
      if (name === "Terrarium") {
        this.bridge.farmModal.open("terrarium");
        return;
      }
      this.bridge.navigateTo(getHomeRoute({ game, isVisiting: true, farmId }));
      return;
    }

    // [Toolshed.tsx / Warehouse.tsx] the built art sits in an SFT popover.
    if (name === "Toolshed" || name === "Warehouse") {
      this.openSftPopover(name, id);
      return;
    }
    // Level gate [BuildingImageWrapper]. A built Tent is non-interactive in
    // the DOM; skip its click entirely.
    if (name === "Tent") return;

    const level = getAscensionLevel({
      experience: game.bumpkin?.experience ?? 0,
      ascensionLevel: game.island.ascensionLevel ?? 0,
    });
    if (name !== "Water Well" && !isBuildingEnabled(level, name)) {
      this.bridge.farmModal.open("buildingLevelLocked", { name });
      return;
    }

    if (isCookingBuilding(name)) {
      // [useCookingState.ts] derived ready times, same as the art above.
      const crafting = this.resolvedCrafting(item, name);
      const cooking = crafting.find((product) => product.readyAt > now);
      const ready = crafting.filter((product) => product.readyAt <= now);
      if (!cooking && ready.length > 0) {
        const after = this.bridge.dispatch({
          type: "recipes.collected",
          building: name,
          buildingId: id,
        });
        playActionSound("cook_collect");
        // [FirePit.tsx handleCollect] tutorial: first tart in hand, Bruce
        // tells the player to eat it.
        if (
          name === "Fire Pit" &&
          hasCollectedFirstTart(game, after.context.state)
        ) {
          this.bridge.openModal("FIREPIT_EAT");
        }
        return;
      }
      playSound("bakery");
      this.bridge.farmModal.open("cooking", { building: name, buildingId: id });
      return;
    }

    switch (name) {
      case "Market":
        playSound("shop");
        this.bridge.farmModal.open("market");
        return;
      case "Workbench":
        playSound("shop");
        this.bridge.farmModal.open("workbench");
        return;
      case "Water Well":
        this.bridge.farmModal.open("waterWell");
        return;
      case "Compost Bin":
      case "Turbo Composter":
      case "Premium Composter":
        this.bridge.farmModal.open("composter", { name });
        return;
      case "Crafting Box":
        this.bridge.dispatch({ type: "SAVE" });
        this.bridge.farmModal.open("craftingBox");
        return;
      case "Fish Market": {
        const processing = (item.processing ?? []).find(
          (product) => product.readyAt > now,
        );
        const ready = (item.processing ?? []).filter(
          (product) => product.readyAt <= now,
        );
        if (!processing && ready.length > 0) {
          this.bridge.dispatch({
            type: "processedResource.collected",
            buildingId: id,
            buildingName: "Fish Market",
          });
          playActionSound("craft_collect");
          return;
        }
        this.bridge.farmModal.open("fishMarket", { buildingId: id });
        return;
      }
      case "Aging Shed":
        this.bridge.farmModal.open("agingShed");
        return;
      case "Terrarium":
        this.bridge.farmModal.open("terrarium");
        return;
      case "Crop Machine":
        this.bridge.farmModal.open("cropMachine", { buildingId: id });
        return;
      case "Hen House":
        playSound("barn");
        this.bridge.navigateTo("/hen-house");
        return;
      case "Barn":
        playSound("barn");
        this.bridge.navigateTo("/barn");
        return;
      case "Pigpen":
        // [Pigpen.tsx] no pen-gate clip, so it shares the Barn door.
        playSound("barn");
        this.bridge.navigateTo("/pigpen");
        return;
      case "Cave":
        this.bridge.navigateTo("/cave");
        return;
      case "Greenhouse":
        this.bridge.navigateTo("/greenhouse");
        return;
      case "Pet House":
        this.bridge.navigateTo("/pet-house");
        return;
      case "Town Center":
      case "House":
      case "Manor":
      case "Mansion":
        this.bridge.navigateTo(
          getHomeRoute({
            game,
            isVisiting: false,
            farmId: machine.context.farmId,
          }),
        );
        return;
      default:
        return;
    }
  }

  /**
   * While landscaping drags a building, the controller draws a preview at the
   * cursor — hide the original (and its NPC) so only one is on screen.
   */
  private applyMovingVisibility() {
    const moving = this.bridge.landscapingMoving.get();
    for (const objects of this.nodes.values()) {
      const hidden =
        !!moving?.dragging &&
        moving.id === objects.id &&
        moving.name === objects.name;
      objects.base?.setVisible(!hidden);
      objects.stageSheet?.setVisible(!hidden);
      objects.extras.forEach((extra) => extra.setVisible(!hidden));
      objects.bar?.setVisible(!hidden);
      objects.mailAlert?.setVisible(!hidden);
      objects.letterZone?.setActive(!hidden);
      const npc = this.npcSprites.get(`${objects.name}-neville`);
      if (npc && objects.name === moving?.name) npc.setVisible(!hidden);
      else npc?.setVisible(true);
    }
  }

  /**
   * [BuildingImageWrapper handleHover] "Bumpkin level N required." over a
   * building the Bumpkin is too low to use; React draws it off the anchor.
   */
  private onBuildingHover(key: string, hovered: boolean) {
    const anchorId = `building-locked-${key}`;
    const objects = this.nodes.get(key);
    if (!hovered || !objects) {
      const current = this.bridge.hover.get();
      if (current?.type === "buildingLocked" && current.anchorId === anchorId) {
        this.bridge.hover.set(null);
      }
      this.bridge.anchors.removeAnchor(anchorId);
      return;
    }
    const required = getBuildingBumpkinLevelRequired(objects.name);
    const game = this.bridge.select((state) => state.context.state);
    const level = getAscensionLevel({
      experience: game.bumpkin.experience ?? 0,
      ascensionLevel: game.island.ascensionLevel ?? 0,
    });
    // Infinity-level buildings aren't level-gated.
    if (required.level === Infinity || meetsLevelRequirement(level, required)) {
      return;
    }
    this.bridge.anchors.setAnchor(anchorId, objects.box);
    this.bridge.hover.set({
      type: "buildingLocked",
      name: objects.name,
      anchorId,
    });
  }

  private destroyNode(objects: BuildingObjects) {
    // [FishMarket.tsx] Neville is a child of the building; he goes with it.
    const npcKey = `${objects.name}-neville`;
    this.npcSprites.get(npcKey)?.destroy();
    this.npcSprites.delete(npcKey);
    objects.stageSheet?.destroy();
    objects.zone.destroy();
    objects.base?.destroy();
    objects.extras.forEach((image) => image.destroy());
    objects.extras.clear();
    objects.bar?.destroy();
    objects.alertTween?.remove();
    objects.helperTween?.remove();
    objects.letterZone?.destroy();
    objects.mailAlertHop?.remove();
    objects.mailAlert?.destroy();
  }

  /**
   * A wandering farm hand waved at a building's NPC. Only Neville is a
   * composed bumpkin with a wave; the other building NPCs are drawn art
   * with no wave frames, so they don't answer.
   */
  private onNpcGreeted = ({ building }: NpcGreeting) => {
    if (building !== "Fish Market") return;
    void this.npcSprites.get(`${building}-neville`)?.wave();
  };

  protected onDestroy() {
    this.scene.events.off(NPC_GREETED_EVENT, this.onNpcGreeted);
    this.movingUnsubscribe?.();
    this.unregisterMovable?.();
    this.npcSprites.forEach((sprite) => sprite.destroy());
    this.npcSprites.clear();
    this.unsubscribeEvents?.();
    this.unsubscribeEvents = undefined;
    this.heartHide?.remove();
    this.scene.events.off("update", this.followHouseHeart);
    this.heartFloat?.remove();
    this.heart?.destroy();
    this.nodes.forEach((objects) => this.destroyNode(objects));
    this.nodes.clear();
  }
}
