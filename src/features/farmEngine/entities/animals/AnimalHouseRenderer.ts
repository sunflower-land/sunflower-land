import Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import powerup from "assets/icons/level_up.png";
import sparkleSheet from "assets/animals/mutant_sparkle.png";
import type { MachineState } from "features/game/lib/gameMachine";
import type {
  Animal,
  AnimalFeedBuffName,
  GameState,
  InventoryItemName,
} from "features/game/types/game";
import {
  ANIMALS,
  ANIMAL_LEVELS,
  ANIMAL_RESOURCE_DROP,
  type AnimalLevel,
  type AnimalType,
} from "features/game/types/animals";
import type { AnimalResource } from "features/game/types/game";
import { ANIMAL_HOUSE_BOUNDS } from "features/game/expansion/placeable/lib/collisionDetection";
import { getNextLoveAvailableAt } from "features/game/events/landExpansion/loveAnimal";
import { isAnimalFeedable } from "features/game/events/landExpansion/buyAnimal";
import { isAnimalCoveredByGoldenAsset } from "features/game/events/landExpansion/feedAllAnimals";
import {
  getBoostedFoodQuantity,
  getAnimalFavoriteFood,
  getAnimalLevel,
  getAnimalShownLevel,
  canTradeInPig,
  getClaimedExperience,
  getNextClaimLevel,
  getPendingClaims,
  getResourceDropAmount,
  isMaxLevel,
  isMuddy,
  resolveAnimal,
} from "features/game/lib/animals";
import {
  getFeedBatchSize,
  REQUIRED_FOOD_QTY,
} from "features/game/events/landExpansion/feedAnimal";
import { isValidDeal } from "features/game/events/landExpansion/sellAnimal";
import { ANIMAL_REQUEST_IMAGES } from "features/game/expansion/components/animals/RequestBubble";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { ITEM_DETAILS } from "features/game/types/images";
import { getKeys } from "lib/object";
import { queueImage, queueSpritesheet, runLoader } from "../../core/assets";
import {
  artTexture,
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { nativeScale } from "../../core/pixelArt";
import { makeClickable } from "../../core/clickable";
import { PAN_DEAD_ZONE_CSS_PX } from "../../core/camera";
import { DPR } from "../../core/rendering";
import { gridToWorld, WORLD_TILE } from "../../core/coordinates";
import { DEPTHS } from "../../core/depths";
import { EntityRenderer } from "../EntityRenderer";
import { RequestBubbleSprite } from "../../components/RequestBubbleSprite";
import { yieldText } from "../../components/YieldFloat";
import type { AnimalDealState } from "../../bridge/GameBridge";
import {
  DROPS_SHOWN_MS,
  playProduceDrop,
  playTransitionText,
  SPRING_SETTLE_MS,
  springStep,
} from "./animalEffects";
import {
  AnimalInteraction,
  animalMessageAnchorId,
  animalSaleAnchorId,
  animalTradeInAnchorId,
  type AnimalBuildingKey,
  COLLECT_SOUND,
} from "./animalInteraction";
import { playSound } from "../../core/sounds";
import { translate } from "lib/i18n/translate";

/**
 * The animals inside the barn, hen house and pigpen [barn/BarnInside.tsx +
 * henHouse/HenHouseInside.tsx + pigpen/PigpenInside.tsx], interaction
 * included.
 *
 * Animals aren't placed by the player: the DOM sorts them (type, then
 * experience) and flows them across the floor bounds (the pigpen centres a
 * 3x3 grid instead), so the same layout is computed here. Their look is a pure function of the animal record (the
 * DOM's per-animal xstate machine mirrors game state plus two visual-only
 * bits — the 2s happy/sad reaction and the claim drop animation — which live
 * here as transient effects instead). Clicks route through
 * `animalInteraction.ts`, the DOM's decision tree dispatching the same game
 * events.
 */

type Slice = {
  animals: Record<string, Animal>;
  level: number;
  /** Feedable-ness and boosts read wider state. */
  collectibles: GameState["collectibles"];
  bumpkin: GameState["bumpkin"];
  inventory: GameState["inventory"];
};

type AnimalVisualState =
  | "sleeping"
  | "ready"
  | "needsLove"
  | "sick"
  | "idle"
  | "happy"
  | "sad";

/**
 * [Cow.tsx / Sheep.tsx / Pig.tsx / Chicken.tsx animalImageInfo] art per
 * state; `width` is the DOM's rendered width in world px. Cow.tsx, Sheep.tsx
 * and Pig.tsx multiply PIXEL_SCALE TWICE (the info width already carries it
 * and the style adds it again), so those animals draw ~2.6x the chicken
 * convention — that double size is the shipped look, so it's baked in here.
 */
const ANIMAL_ART: Record<
  AnimalType,
  Record<
    "ready" | "sleeping" | "sick" | "idle",
    { image: string; width: number }
  >
> = {
  Cow: {
    ready: { image: SUNNYSIDE.animals.cowReady, width: 13 * PIXEL_SCALE },
    sleeping: {
      image: SUNNYSIDE.animals.cowSleeping,
      width: 13 * PIXEL_SCALE,
    },
    sick: { image: SUNNYSIDE.animals.cowSick, width: 11 * PIXEL_SCALE },
    idle: { image: SUNNYSIDE.animals.cowIdle, width: 11 * PIXEL_SCALE },
  },
  Sheep: {
    ready: { image: SUNNYSIDE.animals.sheepReady, width: 13 * PIXEL_SCALE },
    sleeping: {
      image: SUNNYSIDE.animals.sheepSleeping,
      width: 13 * PIXEL_SCALE,
    },
    sick: { image: SUNNYSIDE.animals.sheepSick, width: 11 * PIXEL_SCALE },
    idle: { image: SUNNYSIDE.animals.sheepIdle, width: 11 * PIXEL_SCALE },
  },
  Pig: {
    ready: { image: SUNNYSIDE.animals.pigReady, width: 13 * PIXEL_SCALE },
    sleeping: {
      image: SUNNYSIDE.animals.pigSleeping,
      width: 13 * PIXEL_SCALE,
    },
    sick: { image: SUNNYSIDE.animals.pigSick, width: 11 * PIXEL_SCALE },
    idle: { image: SUNNYSIDE.animals.pigIdle, width: 11 * PIXEL_SCALE },
  },
  Chicken: {
    ready: { image: SUNNYSIDE.animals.chickenReady, width: 13 },
    sleeping: { image: SUNNYSIDE.animals.chickenAsleep, width: 13 },
    sick: { image: SUNNYSIDE.animals.chickenSick, width: 11 },
    idle: { image: SUNNYSIDE.animals.chickenIdle, width: 11 },
  },
};

type EmotionIcon = { icon: string; width: number; top: number; right: number };

/**
 * The two DOM animal layouts: Cow.tsx, Sheep.tsx and Pig.tsx share one (Pig
 * imports Cow's ANIMAL_EMOTION_ICONS and repeats its offsets), Chicken.tsx
 * has its own.
 */
type AnimalStyle = "barn" | "henHouse";
const STYLE: Record<AnimalBuildingKey, AnimalStyle> = {
  barn: "barn",
  pigpen: "barn",
  henHouse: "henHouse",
};

/**
 * [Cow.tsx ANIMAL_EMOTION_ICONS / Chicken.tsx CHICKEN_EMOTION_ICONS] the
 * badge over the animal, in world px from the animal's inner-div top-right —
 * the two components position them differently.
 */
const EMOTION_ICONS: Record<
  AnimalStyle,
  Partial<Record<AnimalVisualState, EmotionIcon>>
> = {
  barn: {
    ready: {
      icon: SUNNYSIDE.icons.expression_ready,
      width: 9,
      top: 2,
      right: -1,
    },
    sleeping: {
      icon: SUNNYSIDE.icons.sleeping,
      width: 9,
      top: 4.5,
      right: 1.1,
    },
    happy: { icon: SUNNYSIDE.icons.happy, width: 7, top: 4.5, right: 1.1 },
    sad: { icon: SUNNYSIDE.icons.sad, width: 7, top: 4.5, right: 1.1 },
  },
  henHouse: {
    ready: {
      icon: SUNNYSIDE.icons.expression_ready,
      width: 8,
      top: -2.3,
      right: 3.7,
    },
    sleeping: { icon: SUNNYSIDE.icons.sleeping, width: 9, top: -3.5, right: 2 },
    happy: { icon: SUNNYSIDE.icons.happy, width: 7, top: -1.3, right: 3.7 },
    sad: { icon: SUNNYSIDE.icons.sad, width: 7, top: -1.3, right: 3.7 },
  },
};

/** [AnimalFeedBuffBadge.tsx] */
const BUFF_ICON: Record<AnimalFeedBuffName, string> = {
  "Salt Lick": powerup,
  "Honey Treat": SUNNYSIDE.icons.lightning,
  "Truffle Seasoning": SUNNYSIDE.icons.stopwatch,
};

const CELL = 2 * WORLD_TILE; // animals sit in a 2x2-tile cell

/**
 * [Chicken.tsx] chicken badges anchor to a 19px-tall inner div centred in
 * the cell; the barn's inner div is the full cell.
 */
const INNER_TOP = { barn: 0, henHouse: (CELL - 19) / 2 } as const;
const INNER_BOTTOM = { barn: CELL, henHouse: (CELL - 19) / 2 + 19 } as const;
const SPARKLE_KEY = sparkleSheet; // spritesheets are keyed by URL

/** [ProgressBarSprite BAR] the shared 15x7 bar frame geometry. */
const BAR = {
  width: 15,
  innerWidth: 11,
  innerHeight: 2,
  marginTop: 2,
  marginLeft: 2,
};

type AnimalObjects = {
  container: Phaser.GameObjects.Container;
  art?: ArtObject;
  shadow?: Phaser.GameObjects.Image;
  zone: Phaser.GameObjects.Zone;
  emotion?: Phaser.GameObjects.Image;
  lock?: Phaser.GameObjects.Image;
  buff?: Phaser.GameObjects.Image;
  mud?: Phaser.GameObjects.Image;
  bubble?: RequestBubbleSprite;
  bubbleKey?: string;
  barFill?: Phaser.GameObjects.Rectangle;
  barFill2?: Phaser.GameObjects.Rectangle;
  levelText?: Phaser.GameObjects.Text;
  /** [LevelProgress.tsx pulse-no-fade] while the animal has levelled up. */
  levelPulse?: Phaser.Tweens.Tween;
  /** [AnimatedBar] the bar's displayed percentage and its spring. */
  barShown?: number;
  barTarget?: number;
  barTween?: Phaser.Tweens.Tween;
  /** [MutantSparkles.tsx] the two looping bursts. */
  sparkles?: Phaser.GameObjects.Sprite[];
  /** What was last synced, for bulk-claim detection [Cow.tsx lastSynced]. */
  last?: {
    visual: AnimalVisualState;
    state: Animal["state"];
    experience: number;
    claimedExperience?: number;
  };
  /** Anchor the React PendingSaleTag hangs off while marked for bulk sale. */
  saleAnchor?: string;
  /** Anchor the React trade-in Label hangs off while the Pig is pickable. */
  tradeInAnchor?: string;
};

/** [BarnInside.tsx isPendingSale] marked for a bounty in bulk sell mode. */
const isPendingSale = (sale: AnimalDealState, id: string) =>
  Object.values(sale?.pending ?? {}).includes(id);

// Match the hold and path sampling of the crop sweep.
const PET_HOLD_MS = 400;
const PET_SAMPLE_PX = 4;

type PetPress = {
  id: string;
  pointer: Phaser.Input.Pointer;
  startedAt: number;
  sweep?: {
    last: Phaser.Math.Vector2;
    visited: Set<string>;
    icon?: Phaser.GameObjects.Image;
  };
};

export class AnimalHouseRenderer extends EntityRenderer<Slice> {
  private animals = new Map<string, AnimalObjects>();
  private interaction?: AnimalInteraction;
  private petPress?: PetPress;
  /** id -> reaction shown until timestamp [animalMachine happy/sad 2s]. */
  private reactions = new Map<
    string,
    { state: "happy" | "sad"; until: number }
  >();
  /**
   * id -> the look a bulk claim holds while its drops play [Cow.tsx
   * animateBulkClaim: the machine keeps its state for 1.4s, clicks are
   * ignored and no request bubble shows].
   */
  private held = new Map<
    string,
    { visual: AnimalVisualState; until: number }
  >();
  /** Pending InfoPopover timers per animal. */
  private messageTimers = new Map<string, ReturnType<typeof setTimeout>[]>();
  /** Window timers for exact reaction/hold expiry. */
  private expiryTimers = new Set<ReturnType<typeof setTimeout>>();
  /** What the last sync drew from the clock, for the 1s re-check. */
  private timeKey?: string;
  private ticks = 0;
  private unsubscribeDeal?: () => void;
  /** The room order, recomputed only when herd membership changes. */
  private sortedIds?: { key: string; ids: string[] };

  private get buildingKey(): AnimalBuildingKey {
    const { location } = this.scene;
    return location === "barn" || location === "pigpen" ? location : "henHouse";
  }

  private get style(): AnimalStyle {
    return STYLE[this.buildingKey];
  }

  selector(state: MachineState): Slice {
    const game = state.context.state;
    const building = game[this.buildingKey];
    return {
      animals: building.animals,
      level: building.level,
      collectibles: game.collectibles,
      bumpkin: game.bumpkin,
      inventory: game.inventory,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.animals === b.animals &&
    a.level === b.level &&
    a.collectibles === b.collectibles &&
    a.bumpkin === b.bumpkin &&
    a.inventory === b.inventory;

  /**
   * [BarnInside.tsx] sort by type then experience, flow across the floor.
   * [PigpenInside.tsx] the same order in a centred 3x3 grid: nine Pigs fit
   * the level-1 room, so its floor never grows, and rows AND columns are half
   * a tile apart.
   */
  private layout(slice: Slice) {
    const pigpen = this.buildingKey === "pigpen";
    const bounds = pigpen
      ? ANIMAL_HOUSE_BOUNDS.pigpen[1]
      : ANIMAL_HOUSE_BOUNDS[this.buildingKey][Math.min(slice.level, 3)];
    const cellTiles = pigpen ? ANIMALS.Pig : ANIMALS.Cow; // all 2x2 cells
    const perRow = pigpen
      ? 3
      : Math.max(1, Math.floor(bounds.width / cellTiles.width));
    const verticalGap = 0.5;
    const horizontalGap = pigpen ? 0.5 : 0;
    // [PigpenInside.tsx offsetX] the grid is centred on the floor.
    const gridWidth = perRow * cellTiles.width + (perRow - 1) * horizontalGap;
    const offsetX = pigpen ? (bounds.width - gridWidth) / 2 : 0;

    // [BarnInside.tsx sortedAnimalIds] positions must not move while the
    // player is in the room, so the order is recomputed only when the herd's
    // MEMBERSHIP changes — never when an animal's experience does. Keyed on
    // the id list, so selling one animal and buying another cannot leave a
    // stale id behind.
    const key = getKeys(slice.animals).sort().join(",");
    if (this.sortedIds?.key !== key) {
      this.sortedIds = {
        key,
        ids: getKeys(slice.animals)
          .map((id) => slice.animals[id])
          .sort((a, b) =>
            a.type === b.type
              ? b.experience - a.experience
              : a.type.localeCompare(b.type),
          )
          .map((animal) => animal.id),
      };
    }
    // The order is fixed, the records are fresh.
    const sorted = this.sortedIds.ids
      .map((id) => slice.animals[id])
      .filter(Boolean);

    const floor = gridToWorld({ x: bounds.x, y: bounds.y });
    return sorted.map((animal, index) => {
      const row = Math.floor(index / perRow);
      const col = index % perRow;
      return {
        animal,
        x:
          floor.x +
          (offsetX + col * (cellTiles.width + horizontalGap)) * WORLD_TILE,
        y: floor.y + row * (cellTiles.height + verticalGap) * WORLD_TILE,
      };
    });
  }

  /**
   * [animalMachine] the visual state, in the machine's priority order, plus
   * the transient post-feed reaction. An asleep animal that can be petted is
   * "needsLove" whatever its `state` — a banked animal stays `ready` while it
   * sleeps and the machine's sleeping state still moves it to needsLove.
   */
  private stateOf(animal: Animal): AnimalVisualState {
    const held = this.held.get(animal.id);
    if (held && held.until > Date.now()) return held.visual;
    const reaction = this.reactions.get(animal.id);
    if (reaction && reaction.until > Date.now()) return reaction.state;

    const sleeping = animal.awakeAt > Date.now();
    const needsLove =
      getNextLoveAvailableAt(animal, animal.awakeAt) < Date.now();

    if (sleeping && needsLove) return "needsLove";
    if (animal.state === "ready" && sleeping) return "sleeping";
    if (animal.state === "ready") return "ready";
    if (sleeping) return "sleeping";
    if (animal.state === "sick") return "sick";
    return "idle";
  }

  async sync(slice: Slice) {
    const token = this.beginSync();
    Object.values(ANIMAL_ART).forEach((states) =>
      Object.values(states).forEach(({ image }) => queueArt(this.scene, image)),
    );
    queueImage(this.scene, SUNNYSIDE.animals.chickenShadow);
    Object.values(EMOTION_ICONS).forEach((table) =>
      Object.values(table).forEach(
        (icon) => icon && queueImage(this.scene, icon.icon),
      ),
    );
    Object.values(BUFF_ICON).forEach((icon) => queueImage(this.scene, icon));
    queueImage(this.scene, SUNNYSIDE.icons.lock);
    queueImage(this.scene, SUNNYSIDE.icons.heart);
    queueImage(this.scene, ITEM_DETAILS.Mud.image);
    queueImage(this.scene, SUNNYSIDE.ui.emptyBar);
    RequestBubbleSprite.queueAssets(this.scene);
    queueSpritesheet(this.scene, sparkleSheet, {
      frameWidth: 20,
      frameHeight: 19,
    });
    // Request + drop item icons for the animals present.
    const game = this.bridge.select((state) => state.context.state);
    for (const stored of Object.values(slice.animals)) {
      const animal = resolveAnimal(stored, game);
      const request = this.requestFor(animal, game);
      if (request) queueImage(this.scene, ITEM_DETAILS[request].image);
      // The levels a drop animation can show: the next click-claim's, and
      // the one a bulk claim just paid [Cow.tsx dropsLevel].
      for (const level of [
        getNextClaimLevel(animal),
        getAnimalLevel(getClaimedExperience(animal), animal.type),
      ]) {
        const drops = ANIMAL_RESOURCE_DROP[animal.type][level];
        Object.keys(drops ?? {}).forEach((item) =>
          queueImage(this.scene, ITEM_DETAILS[item as InventoryItemName].image),
        );
      }
    }
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    this.ensureInteraction();
    this.ensureSparkleAnim();

    const placed = this.layout(slice);
    const live = new Set(placed.map(({ animal }) => animal.id));
    for (const [id, objects] of this.animals) {
      if (live.has(id)) continue;
      this.destroyAnimal(objects);
      this.animals.delete(id);
    }

    const sale = this.bridge.animalDeal.get();
    for (const { animal, x, y } of placed) {
      // Stored awakeAt goes stale under live boost windows [Cow.tsx
      // resolveAnimal] — resolve before any state/time reads.
      this.syncAnimal(resolveAnimal(animal, game), x, y, game, sale);
    }
  }

  /** [Cow.tsx requestBubbleRequest] what the animal is asking for. */
  private requestFor(
    animal: Animal,
    game: GameState,
  ): InventoryItemName | undefined {
    const state = this.stateOf(animal);
    const golden = isAnimalCoveredByGoldenAsset({
      state: game,
      animalType: animal.type,
    });
    const locked = !isAnimalFeedable(this.buildingKey, game, animal.id);

    // [Cow.tsx `sick`] a sick animal asks for medicine even while asleep.
    if (state === "sick" || animal.state === "sick") return "Barn Delight";
    if (state === "needsLove" && !golden) return animal.item;
    if (state === "idle" && !locked && !this.isBusy(animal.id)) {
      return getAnimalFavoriteFood(animal.type, animal.experience);
    }
    return undefined;
  }

  private syncAnimal(
    animal: Animal,
    x: number,
    y: number,
    game: GameState,
    sale: AnimalDealState,
  ) {
    const id = animal.id;
    const deal = sale?.deal;
    // [PigpenInside.tsx `selecting`] a bounty deal or the trade-in pick.
    const tradeIn = !deal && !!sale?.tradeIn;
    const dealActive = !!deal || tradeIn;
    const locked = !isAnimalFeedable(this.buildingKey, game, id);
    const animating = this.interaction?.isAnimating(id) ?? false;

    // Bulk operations (Feed All) claim without a click — play the same drop
    // animation the DOM does [Cow.tsx lastSynced effect].
    const objects0 = this.animals.get(id);
    const prev = objects0?.last;
    if (
      prev &&
      (prev.state !== animal.state ||
        prev.experience !== animal.experience ||
        prev.claimedExperience !== animal.claimedExperience)
    ) {
      const asleep = animal.awakeAt > Date.now();
      // A banked claim leaves the animal ready (asleep until its next
      // claim), so the claimed mark moving on is what shows a claim happened.
      // A mark that was unset (an animal from before banking) is set by its
      // first feed, which is not a claim.
      const claimed =
        prev.visual === "ready" &&
        (animal.state === "idle" ||
          (animal.state === "ready" &&
            prev.claimedExperience !== undefined &&
            prev.claimedExperience !== animal.claimedExperience));
      // Bulk feeding can level an animal to ready and claim its produce in
      // the same event.
      const fedAndClaimed =
        (prev.visual === "idle" ||
          prev.visual === "happy" ||
          prev.visual === "sad") &&
        (animal.state === "idle" || animal.state === "ready") &&
        asleep;
      // A click-claim already played its drops before dispatching — the DOM
      // machine is asleep by the time this check runs, so it never replays.
      const clicked = this.interaction?.consumeClickClaim(id) ?? false;
      if ((claimed || fedAndClaimed) && !clicked && !animating) {
        // [Cow.tsx animateBulkClaim] the machine keeps its look (ready, or
        // idle for a feed that claimed) until the drops finish, then moves
        // on; clicks are ignored meanwhile.
        this.held.set(id, {
          visual: prev.visual,
          until: Date.now() + DROPS_SHOWN_MS,
        });
        this.expireAt(DROPS_SHOWN_MS);
        // The same sounds as a manual claim, on the window clock.
        playSound("produce_drop");
        this.windowTimer(500, () => playSound(COLLECT_SOUND[animal.type]));
        this.windowTimer(DROPS_SHOWN_MS, () => playSound("level_up"));
        // Already claimed: the level just paid.
        this.playDropsVisual(
          id,
          getAnimalLevel(getClaimedExperience(animal), animal.type),
        );
      }

      // [Cow.tsx lastSynced effect -> FEED] a bulk feed puts an awake
      // animal through the same 2s happy/sad reaction a click feed does.
      if (
        (prev.visual === "idle" ||
          prev.visual === "happy" ||
          prev.visual === "sad") &&
        (animal.state === "happy" || animal.state === "sad") &&
        !asleep &&
        prev.visual !== animal.state
      ) {
        this.setReaction(id, animal.state);
      }
    }

    const state = this.stateOf(animal);

    const artState =
      state === "ready"
        ? "ready"
        : state === "sick"
          ? "sick"
          : state === "sleeping" || state === "needsLove" || locked
            ? "sleeping"
            : "idle";
    // While the claim animation runs the animal still looks ready.
    const art = ANIMAL_ART[animal.type][animating ? "ready" : artState];
    if (!this.scene.textures.exists(artTexture(art.image))) return;

    let objects = objects0;
    if (!objects) {
      const container = this.scene.add.container(0, 0);
      const zone = this.scene.add.zone(0, 0, CELL, CELL).setOrigin(0, 0);
      makeClickable(this.scene, zone, () => this.onAnimalClick(id), {
        glow: () => this.animals.get(id)?.art,
      });
      zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (pointer.button !== 0 || this.petPress) return;
        this.petPress = { id, pointer, startedAt: performance.now() };
      });
      objects = { container, zone };
      this.animals.set(id, objects);
    }
    // [LevelProgress.tsx] ready -> sleeping is the level-up: "Level Up!"
    // rises over the animal, and its details modal closes [onLevelUp].
    if (prev?.visual === "ready" && state === "sleeping") {
      this.showLevelUp(objects, animal);
      this.bridge.farmModal.close(
        "animalDetails",
        (data) => (data as { id?: string } | undefined)?.id === id,
      );
    }
    objects.last = {
      visual: state,
      state: animal.state,
      experience: animal.experience,
      claimedExperience: animal.claimedExperience,
    };

    const depth = DEPTHS.ENTITY_BASE + y;
    objects.container.setPosition(x, y);
    objects.container.setDepth(depth);
    objects.zone.setPosition(x, y);
    objects.zone.setDepth(depth);

    // [Chicken.tsx] the brown roost under each chicken (chickenShadow, w13,
    // hanging off the bottom of the 19px inner div at cell top 6.5).
    if (
      this.buildingKey === "henHouse" &&
      !objects.shadow &&
      this.scene.textures.exists(SUNNYSIDE.animals.chickenShadow)
    ) {
      objects.shadow = this.scene.add
        .image(CELL / 2, INNER_BOTTOM.henHouse, SUNNYSIDE.animals.chickenShadow)
        .setOrigin(0.5, 1);
      nativeScale(objects.shadow);
      objects.container.addAt(objects.shadow, 0);
    }

    // [Cow.tsx] the animal image is centred in the 2x2 cell, drawn at the
    // DOM's hardcoded width — several states ship 2x art (ready chicken 26px
    // shown at 13, cow 25px at 11-13), so native size would double them.
    const artObject = resolveArtObject(this.scene, objects.art, art.image);
    if (!artObject) return;
    if (artObject !== objects.art) {
      objects.container.addAt(artObject, objects.shadow ? 1 : 0);
      objects.art = artObject;
    }
    artObject.setOrigin(0.5, 0.5);
    const nativeWidth = artObject.frame?.width ?? artObject.width;
    artObject.setScale(art.width / nativeWidth);
    artObject.setPosition(CELL / 2 + 0.4, CELL / 2 + 0.8);

    // Deal mode [BarnInside.tsx]: invalid animals dim to 50% and are inert.
    // An animal already marked for another bounty can't be picked again.
    const pendingSale = isPendingSale(sale, id);
    // [PigpenInside.tsx isTradeable] a Pig marked for a bulk sale can't also
    // be traded in.
    const tradeable =
      tradeIn &&
      !pendingSale &&
      canTradeInPig({ pig: animal, game, now: Date.now() });
    const validForDeal = deal
      ? !pendingSale && isValidDeal({ animal, deal, game })
      : tradeable;
    const dimmed = dealActive && !validForDeal;
    objects.container.setAlpha(dimmed ? 0.5 : 1);
    // [BarnInside.tsx `pointer-events-none`] a dimmed animal is inert: no
    // hover glow, no pointer cursor, no click.
    if (objects.zone.input) objects.zone.input.enabled = !dimmed;

    // [PigpenInside.tsx] what a tradeable Pig pays: the Label is React
    // (overlay/AnimalHouseUI.tsx), anchored to the Pig's cell like the
    // PendingSaleTag below.
    if (tradeable) {
      objects.tradeInAnchor = animalTradeInAnchorId(id);
      this.bridge.anchors.setAnchor(objects.tradeInAnchor, {
        x,
        y,
        width: CELL,
        height: CELL,
      });
    } else if (objects.tradeInAnchor) {
      this.bridge.anchors.removeAnchor(objects.tradeInAnchor);
      objects.tradeInAnchor = undefined;
    }

    // [BarnInside.tsx PendingSaleTag] the tag itself is a React Label
    // (overlay/AnimalHouseUI.tsx) anchored to the marked animal's cell.
    if (pendingSale) {
      objects.saleAnchor = animalSaleAnchorId(id);
      this.bridge.anchors.setAnchor(objects.saleAnchor, {
        x,
        y,
        width: CELL,
        height: CELL,
      });
    } else if (objects.saleAnchor) {
      this.bridge.anchors.removeAnchor(objects.saleAnchor);
      objects.saleAnchor = undefined;
    }

    // Emotion badge, offset from the inner div's top-right [Cow.tsx
    // ANIMAL_EMOTION_ICONS / Chicken.tsx CHICKEN_EMOTION_ICONS].
    const emotionState = animating ? "ready" : state;
    const emotion =
      emotionState === "idle" ||
      emotionState === "needsLove" ||
      emotionState === "sick" ||
      animal.state === "sick"
        ? undefined
        : EMOTION_ICONS[this.style][emotionState];
    if (emotion && this.scene.textures.exists(emotion.icon)) {
      if (!objects.emotion) {
        objects.emotion = this.scene.add
          .image(0, 0, emotion.icon)
          .setOrigin(0, 0);
        objects.container.add(objects.emotion);
      }
      objects.emotion.setTexture(emotion.icon);
      objects.emotion.setScale(emotion.width / objects.emotion.width);
      objects.emotion.setPosition(
        CELL - emotion.right - emotion.width,
        emotion.top + INNER_TOP[this.style],
      );
      objects.emotion.setVisible(true);
    } else {
      objects.emotion?.setVisible(false);
    }

    // Over-capacity lock [Cow.tsx / Chicken.tsx], w7 at (right 1, top 1) of
    // the inner div.
    if (locked) {
      if (!objects.lock) {
        objects.lock = this.scene.add
          .image(0, 0, SUNNYSIDE.icons.lock)
          .setOrigin(1, 0);
        objects.lock.setScale(7 / objects.lock.width);
        objects.lock.setPosition(CELL - 1, 1 + INNER_TOP[this.style]);
        objects.container.add(objects.lock);
      }
      objects.lock.setVisible(true);
    } else {
      objects.lock?.setVisible(false);
    }

    // Feed buff badge [AnimalFeedBuffBadge.tsx], w7 at the inner div's
    // bottom-right.
    const buffIcon = animal.feedBuff
      ? BUFF_ICON[animal.feedBuff.name]
      : undefined;
    if (buffIcon && this.scene.textures.exists(buffIcon)) {
      if (!objects.buff) {
        objects.buff = this.scene.add.image(0, 0, buffIcon).setOrigin(1, 1);
        objects.container.add(objects.buff);
      }
      objects.buff.setTexture(buffIcon);
      objects.buff.setScale(7 / objects.buff.width);
      objects.buff.setPosition(CELL, INNER_BOTTOM[this.style]);
      objects.buff.setVisible(true);
    } else {
      objects.buff?.setVisible(false);
    }

    // Mud badge [AnimalMudBadge.tsx], w7 at the inner div's bottom-left — its
    // own slot, so a muddy Pig can carry a treat badge at the same time.
    const mudIcon = ITEM_DETAILS.Mud.image;
    if (isMuddy(animal) && this.scene.textures.exists(mudIcon)) {
      if (!objects.mud) {
        objects.mud = this.scene.add.image(0, 0, mudIcon).setOrigin(0, 1);
        objects.mud.setScale(7 / objects.mud.width);
        objects.mud.setPosition(0, INNER_BOTTOM[this.style]);
        objects.container.add(objects.mud);
      }
      objects.mud.setVisible(true);
    } else {
      objects.mud?.setVisible(false);
    }

    // Request bubble [RequestBubble.tsx] at (left 23, top 1); quantity only
    // for a hungry animal without golden cover — the whole batch one click
    // feeds [Cow.tsx requiredFoodQty].
    // [Cow.tsx / Chicken.tsx / Pig.tsx showRequestBubble] the bubble does
    // not depend on a bounty deal or trade-in; it dims with the animal.
    const request = this.requestFor(animal, game);
    const golden = isAnimalCoveredByGoldenAsset({
      state: game,
      animalType: animal.type,
    });
    const quantity =
      request && state === "idle" && !golden
        ? getBoostedFoodQuantity({
            animalType: animal.type,
            foodQuantity: REQUIRED_FOOD_QTY[animal.type],
            game,
            animal,
            now: Date.now(),
          })
            .foodQuantity.mul(getFeedBatchSize({ state: game, animal }))
            .toNumber()
        : undefined;
    const bubbleKey = request ? `${request}#${quantity ?? ""}` : undefined;
    if (bubbleKey !== objects.bubbleKey) {
      objects.bubble?.destroy();
      objects.bubble = undefined;
      objects.bubbleKey = bubbleKey;
      if (request) {
        const domSize =
          ANIMAL_REQUEST_IMAGES[request as keyof typeof ANIMAL_REQUEST_IMAGES];
        objects.bubble = new RequestBubbleSprite(this.scene, {
          x: 0,
          y: 0,
          icon: ITEM_DETAILS[request].image,
          // The DOM renders icons at CSS px (not art px) — ~6 world px.
          iconWidth: (domSize?.width ?? 16) / PIXEL_SCALE,
          quantity,
          // [RequestBubble.tsx z-10] bubbles paint above every animal in the
          // room, so they live at scene level in a band over the entities.
          depth: DEPTHS.ENTITY_BASE + 2_000 + y,
        });
      }
    }
    // [Cow.tsx] (23, 1) against the full-cell inner div; [Chicken.tsx]
    // (20, -3.5) against a 19px-tall centred inner div -> (20, 3) in cell
    // space.
    const barn = this.style === "barn";
    objects.bubble?.setPosition(x + (barn ? 23 : 20), y + (barn ? 1 : 3));
    // The bubble sits outside the animal's container, so it dims separately.
    objects.bubble?.container.setAlpha(objects.container.alpha);

    // Mutant sparkles [MutantSparkles.tsx] when a mutant reward is waiting:
    // two 20px bursts filling the inner div, one off its top-left
    // (`-top-1 -left-2`, a 1.05s loop) and a mirrored one off its
    // bottom-right (`-bottom-1 -right-2`, 1.4s) so they don't twinkle in
    // unison. Gone with the mutant, like the unmounted DOM component.
    const mutant = animal.reward?.items?.[0]?.name;
    if (mutant && this.scene.textures.exists(SPARKLE_KEY)) {
      if (!objects.sparkles) {
        const top = INNER_TOP[this.style];
        const bottom = INNER_BOTTOM[this.style];
        const first = this.scene.add
          .sprite(-2, top - 1, SPARKLE_KEY, 0)
          .setOrigin(0, 0);
        const second = this.scene.add
          .sprite(CELL + 2, bottom + 1, SPARKLE_KEY, 0)
          .setOrigin(1, 1)
          .setFlipX(true);
        // [styles.css sparkle-burst] 7 steps per loop.
        first.play({ key: `${SPARKLE_KEY}-loop`, frameRate: 7 / 1.05 });
        second.play({ key: `${SPARKLE_KEY}-loop`, frameRate: 7 / 1.4 });
        objects.sparkles = [first, second];
        objects.container.add(objects.sparkles);
      }
    } else if (objects.sparkles) {
      objects.sparkles.forEach((sparkle) => sparkle.destroy());
      objects.sparkles = undefined;
    }

    this.syncLevelProgress(objects, animal, state);
  }

  /**
   * [LevelProgress.tsx] the XP bar + level number under the animal. An animal
   * levels up as its produce is claimed: one with a claim waiting shows the
   * level before that claim, a banked one climbs one level per claim, and the
   * bar stays full until every banked claim is paid.
   */
  private syncLevelProgress(
    objects: AnimalObjects,
    animal: Animal,
    state: AnimalVisualState,
  ) {
    const level = getAnimalLevel(animal.experience, animal.type);
    const displayLevel = getAnimalShownLevel(animal);

    const percentage = (() => {
      if (state === "ready" || getPendingClaims(animal) > 0) return 100;
      if (isMaxLevel(animal.type, level)) {
        const maxLevel = (getKeys(ANIMAL_LEVELS[animal.type]).length -
          1) as AnimalLevel;
        const maxXp = ANIMAL_LEVELS[animal.type][maxLevel];
        const prevXp =
          ANIMAL_LEVELS[animal.type][(maxLevel - 1) as AnimalLevel];
        const cycle = maxXp - prevXp;
        return (((animal.experience - maxXp) % cycle) / cycle) * 100;
      }
      const current = ANIMAL_LEVELS[animal.type][displayLevel as AnimalLevel];
      const next =
        ANIMAL_LEVELS[animal.type][(displayLevel + 1) as AnimalLevel];
      return ((animal.experience - current) / (next - current)) * 100;
    })();

    // Bar + level number [LevelProgress.tsx AnimatedBar — the same 15x7
    // frame, no time label]. DOM anchors, converted to world px: the barn
    // hangs the bar off the cell bottom (-bottom-2.5, ml-1), the hen house
    // tucks it just inside (bottom-1, ml-0.5).
    const barn = this.style === "barn";
    const barX = (CELL - BAR.width) / 2 + (barn ? 4 : 2) / PIXEL_SCALE;
    const barY = barn
      ? CELL + 10 / PIXEL_SCALE - 7
      : CELL - 4 / PIXEL_SCALE - 7;
    if (!objects.barFill) {
      // [AnimatedBar] paints the whole bar, then re-paints it semi-opaque on
      // top (frame 50%, background and fill 80%) — the doubled edges are part
      // of the shipped look.
      const makeFrame = (alpha: number) => {
        const frame = this.scene.add
          .image(barX, barY, SUNNYSIDE.ui.emptyBar)
          .setOrigin(0, 0)
          .setAlpha(alpha);
        frame.setScale(BAR.width / frame.width);
        return frame;
      };
      const makeRect = (color: number, alpha: number) =>
        this.scene.add
          .rectangle(
            barX + BAR.marginLeft,
            barY + BAR.marginTop,
            BAR.innerWidth,
            BAR.innerHeight,
            color,
          )
          .setOrigin(0, 0)
          .setAlpha(alpha);
      objects.barFill = makeRect(0x63c74d, 1);
      objects.barFill2 = makeRect(0x63c74d, 0.8);
      objects.container.add([
        makeFrame(1),
        makeRect(0x193c3e, 1),
        objects.barFill,
        makeFrame(0.5),
        makeRect(0x193c3e, 0.8),
        objects.barFill2,
      ]);
    }
    this.setBarPercentage(objects, Math.max(0, Math.min(percentage, 100)));

    // [LevelProgress.tsx] the number overlaps the bar's left cap (right: 85%,
    // centre at top 11px) in `yield-text` (Teeny 12px, outlined), green.
    if (!objects.levelText) {
      objects.levelText = yieldText(this.scene, 0, "", "#71e358").setOrigin(
        0.5,
        0.5,
      );
      objects.container.add(objects.levelText);
    }
    const levelText = objects.levelText;
    levelText.setText(`${displayLevel}`);
    // Right-aligned at 85% from the right; centred origin so the pulse
    // grows in place [pulse-no-fade transform-origin: center].
    levelText.setPosition(
      barX + BAR.width * 0.15 - levelText.width / PIXEL_SCALE / 2,
      barY + 11 / PIXEL_SCALE,
    );

    // [LevelProgress.tsx hasLeveledUp] the number pulses (1 -> 1.15 -> 1
    // every second) while the animal is ready or has a claim banked.
    const leveledUp =
      state === "ready" || (state === "sleeping" && animal.state === "ready");
    if (leveledUp && !objects.levelPulse) {
      const base = 1 / PIXEL_SCALE;
      objects.levelPulse = this.scene.tweens.add({
        targets: levelText,
        scale: base * 1.15,
        duration: 500,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    } else if (!leveledUp && objects.levelPulse) {
      objects.levelPulse.remove();
      objects.levelPulse = undefined;
      levelText.setScale(1 / PIXEL_SCALE);
    }
  }

  /**
   * [AnimatedBar] the fill springs to a new percentage, and a decrease (the
   * level wrapping round) restarts it from empty. Widths land on CSS px, the
   * DOM's own grid.
   */
  private setBarPercentage(objects: AnimalObjects, target: number) {
    const draw = (percentage: number) => {
      objects.barShown = percentage;
      const width =
        Math.round(((BAR.innerWidth * percentage) / 100) * PIXEL_SCALE) /
        PIXEL_SCALE;
      // setSize, NOT `.width` — a Shape renders from its geom/pathData, and
      // only setSize regenerates it.
      objects.barFill?.setSize(width, BAR.innerHeight);
      objects.barFill?.setVisible(width > 0);
      objects.barFill2?.setSize(width, BAR.innerHeight);
      objects.barFill2?.setVisible(width > 0);
    };

    if (objects.barTarget === undefined) {
      objects.barTarget = target;
      draw(target);
      return;
    }
    if (objects.barTarget === target) return;

    const from = target < objects.barTarget ? 0 : (objects.barShown ?? 0);
    objects.barTarget = target;
    objects.barTween?.remove();
    objects.barTween = this.scene.tweens.addCounter({
      from: 0,
      to: SPRING_SETTLE_MS,
      duration: SPRING_SETTLE_MS,
      onUpdate: (counter) => {
        if (!objects.container.active) return;
        const step = springStep((counter.getValue() ?? 0) / 1000);
        draw(from + (target - from) * step);
      },
      onComplete: () => {
        if (objects.container.active) draw(target);
        objects.barTween = undefined;
      },
    });
  }

  /** [LevelProgress.tsx] "Level Up!" (or "Max Level!") for 600ms. */
  private showLevelUp(objects: AnimalObjects, animal: Animal) {
    const shown = getAnimalShownLevel(animal);
    playTransitionText(this.scene, {
      // `-top-1 left-1/2 -translate-x-1/2 ml-2` against the cell.
      x: objects.container.x + CELL / 2 + 2,
      y: objects.container.y - 1,
      text: translate(
        isMaxLevel(animal.type, shown) ? "levelUpMax" : "levelUp",
      ),
      color: "#71e358",
      depth: objects.container.depth + 2_100,
      shownMs: 600,
    });
  }

  /**
   * Clicks [BarnInside.tsx animal wrapper onClick]: bounty selection while a
   * deal or the quick-sell panel is live, else the tree. React decides what a
   * reported click does (confirm, mark, unmark) from `clickedId`.
   */
  private onAnimalClick(id: string) {
    const sale = this.bridge.animalDeal.get();
    if (!sale) {
      // [Cow.tsx `if (showDrops) return`] a bulk claim's drops are playing.
      if (this.isHeld(id)) return;
      void this.interaction?.onClick(id);
      return;
    }

    const pendingSale = isPendingSale(sale, id);
    // [PigpenInside.tsx tradeInMode] picking a Pig to trade in: only a
    // tradeable one reacts, and React opens its confirmation.
    if (!sale.deal && sale.tradeIn) {
      const game = this.bridge.select((state) => state.context.state);
      const stored = game[this.buildingKey].animals[id];
      if (
        !stored ||
        pendingSale ||
        !canTradeInPig({
          pig: resolveAnimal(stored, game),
          game,
          now: Date.now(),
        })
      ) {
        return;
      }
      this.bridge.animalDeal.set({ ...sale, clickedId: id });
      return;
    }
    // Bulk mode: clicking a marked animal removes its mark.
    if (!sale.deal && pendingSale) {
      this.bridge.animalDeal.set({ ...sale, clickedId: id });
      return;
    }
    if (sale.deal) {
      const game = this.bridge.select((state) => state.context.state);
      const animal = game[this.buildingKey].animals[id];
      if (
        !animal ||
        pendingSale ||
        !isValidDeal({ animal, deal: sale.deal, game })
      ) {
        return;
      }
      this.bridge.animalDeal.set({ ...sale, clickedId: id });
    }
    // The sell panel with no bounty picked: animals are disabled [Cow.tsx
    // `disabled`].
  }

  private canPetWithPointer() {
    return (
      this.scene.input.enabled &&
      !this.scene.landscapingActive &&
      !this.scene.visitingActive &&
      !this.bridge.animalDeal.get()
    );
  }

  private petAnimal(id: string) {
    if (!this.animals.get(id)?.zone.input?.enabled || this.isHeld(id))
      return false;
    try {
      return this.interaction?.tryPet(id) ?? false;
    } catch (error) {
      this.endPetPress();
      // oxlint-disable-next-line no-console -- Keep Phaser input running if a game action fails.
      console.error("[farmEngine] petting gesture failed", error);
      return false;
    }
  }

  private updatePetPress() {
    const press = this.petPress;
    if (!press) return;
    const { pointer } = press;
    if (
      !pointer.isDown ||
      (!pointer.wasTouch && !pointer.leftButtonDown()) ||
      !this.canPetWithPointer()
    ) {
      this.endPetPress();
      return;
    }
    if (press.sweep) return;

    if (
      this.scene.farmCamera.isPanning ||
      pointer.getDistance() > PAN_DEAD_ZONE_CSS_PX * DPR
    ) {
      this.endPetPress();
      return;
    }
    if (performance.now() - press.startedAt < PET_HOLD_MS) return;
    if (!this.petAnimal(press.id)) {
      this.endPetPress();
      return;
    }
    this.scene.farmCamera.pressClaimed = true;
    this.bridge.hover.set(null);
    const point = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const texture = SUNNYSIDE.icons.heart;
    const icon = this.scene.textures.exists(texture)
      ? this.scene.add
          .image(point.x, point.y, texture)
          .setOrigin(0.5, 1)
          .setDepth(DEPTHS.ALWAYS_ON_TOP + 1)
      : undefined;
    icon?.setPosition(
      Math.round(point.x),
      Math.round(point.y - (pointer.wasTouch ? 18 : 8)),
    );
    press.sweep = { last: point, visited: new Set([press.id]), icon };
  }

  private readonly onPetMove = (pointer: Phaser.Input.Pointer) => {
    this.updatePetPress();
    const press = this.petPress;
    const sweep = press?.sweep;
    if (!sweep || press.pointer !== pointer) return;

    const point = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const dx = point.x - sweep.last.x;
    const dy = point.y - sweep.last.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / PET_SAMPLE_PX));
    for (let step = 1; step <= steps && this.petPress === press; step += 1) {
      const x = sweep.last.x + (dx * step) / steps;
      const y = sweep.last.y + (dy * step) / steps;
      for (const [id, { zone }] of this.animals) {
        if (
          x >= zone.x &&
          x < zone.x + zone.width &&
          y >= zone.y &&
          y < zone.y + zone.height
        ) {
          if (!sweep.visited.has(id)) {
            sweep.visited.add(id);
            this.petAnimal(id);
          }
          break;
        }
      }
    }
    sweep.last = point;
    sweep.icon?.setPosition(
      Math.round(point.x),
      Math.round(point.y - (pointer.wasTouch ? 18 : 8)),
    );
  };

  private readonly onPetDown = (pointer: Phaser.Input.Pointer) => {
    if (this.petPress && this.petPress.pointer !== pointer) this.endPetPress();
  };

  private readonly onPetUp = (pointer: Phaser.Input.Pointer) => {
    if (this.petPress?.pointer === pointer) this.endPetPress();
  };

  private readonly onPetMouseUp = (event: MouseEvent) => {
    // HUD elements can swallow mouseup. Releases on the canvas go through
    // Phaser so the gesture still owns the press during the click checks.
    const pointer = this.petPress?.pointer;
    if (
      pointer &&
      !pointer.wasTouch &&
      event.button === 0 &&
      event.target !== this.scene.game.canvas
    ) {
      this.endPetPress();
    }
  };

  private readonly onPetGameOut = () => {
    // Touch can leave the canvas over an overlay while still pressed.
    // Keep an active sweep and its camera claim through re-entry.
    if (!this.petPress?.sweep) this.endPetPress();
  };

  private readonly endPetPress = () => {
    const sweep = this.petPress?.sweep;
    this.petPress = undefined;
    if (!sweep) return;
    sweep.icon?.destroy();
    this.scene.farmCamera.pressClaimed = false;
  };

  private ensureInteraction() {
    if (this.interaction) return;
    const { input } = this.scene;
    input.on(Phaser.Input.Events.POINTER_DOWN, this.onPetDown);
    input.on(Phaser.Input.Events.POINTER_MOVE, this.onPetMove);
    input.on(Phaser.Input.Events.POINTER_UP, this.onPetUp);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPetUp);
    input.on(Phaser.Input.Events.GAME_OUT, this.onPetGameOut);
    window.addEventListener("mouseup", this.onPetMouseUp, true);
    this.interaction = new AnimalInteraction(this.bridge, this.buildingKey, {
      showReaction: (id, reaction) => {
        this.setReaction(id, reaction);
        this.resync();
      },
      showXP: (id, amount, color) => {
        const objects = this.animals.get(id);
        if (!objects) return;
        // [Cow.tsx feed XP <Transition>] `-top-1 left-1/2`, shown 700ms.
        playTransitionText(this.scene, {
          x: objects.container.x + CELL / 2,
          y: objects.container.y - 1,
          text: `+${amount}`,
          color,
          depth: objects.container.depth + 2_100,
          shownMs: 700,
        });
      },
      showMessage: (id, message) => this.showMessage(id, message),
      clearMessage: (id) => this.clearMessage(id),
      playDrops: (id, level) => this.playDropsVisual(id, level),
      openDetails: (id) =>
        this.bridge.farmModal.open("animalDetails", {
          building: this.buildingKey,
          id,
        }),
      openLocked: (id) =>
        this.bridge.farmModal.open("animalLocked", {
          building: this.buildingKey,
          id,
        }),
      openMutant: (id, mutant, onContinue) =>
        this.bridge.farmModal.open("mutantAnimal", { mutant, onContinue }),
    });
    // Only what the room draws from the deal: the dim, the marks and the
    // trade-in picks — not React's clickedId/selectedId bookkeeping.
    let drawn = this.dealKey(this.bridge.animalDeal.get());
    this.unsubscribeDeal = this.bridge.animalDeal.subscribe((sale) => {
      const next = this.dealKey(sale);
      if (next === drawn) return;
      drawn = next;
      this.resync();
    });
  }

  private dealKey(sale: AnimalDealState) {
    if (!sale) return "";
    return JSON.stringify([
      sale.deal?.id ?? null,
      !!sale.tradeIn,
      !!sale.sellPanel,
      sale.pending ?? null,
    ]);
  }

  private isHeld(id: string) {
    const held = this.held.get(id);
    return !!held && held.until > Date.now();
  }

  /** A claim animation (click or bulk) is running on this animal. */
  private isBusy(id: string) {
    return (this.interaction?.isAnimating(id) ?? false) || this.isHeld(id);
  }

  /** [animalMachine happy/sad] the 2s reaction, ending on the dot. */
  private setReaction(id: string, state: "happy" | "sad") {
    this.reactions.set(id, { state, until: Date.now() + 2000 });
    this.expireAt(2000);
  }

  /** Re-derive the room the moment a reaction or hold runs out. */
  private expireAt(ms: number) {
    this.windowTimer(ms + 1, () => this.resync());
  }

  private windowTimer(ms: number, run: () => void) {
    const timer = setTimeout(() => {
      this.expiryTimers.delete(timer);
      if (!this.destroyed) run();
    }, ms);
    this.expiryTimers.add(timer);
  }

  /**
   * [Cow.tsx / Chicken.tsx InfoPopover] the 1s notice over the animal. React
   * draws the popover itself (overlay/AnimalHouseUI.tsx) off this cell's
   * anchor; it fades out over 200ms. A newer notice replaces the older one.
   */
  private showMessage(id: string, message: string) {
    const objects = this.animals.get(id);
    if (!objects) return;
    this.cancelMessageTimers(id);
    this.bridge.anchors.setAnchor(animalMessageAnchorId(id), {
      x: objects.container.x,
      y: objects.container.y,
      width: CELL,
      height: CELL,
    });
    this.setMessage(id, { message, show: true });
    this.messageTimers.set(id, [setTimeout(() => this.clearMessage(id), 1000)]);
  }

  private clearMessage(id: string) {
    const current = this.bridge.animalMessages.get()[id];
    this.cancelMessageTimers(id);
    if (!current) return;
    this.setMessage(id, { ...current, show: false });
    this.messageTimers.set(id, [setTimeout(() => this.removeMessage(id), 200)]);
  }

  private removeMessage(id: string) {
    this.cancelMessageTimers(id);
    this.messageTimers.delete(id);
    this.setMessage(id, undefined);
    this.bridge.anchors.removeAnchor(animalMessageAnchorId(id));
  }

  private cancelMessageTimers(id: string) {
    this.messageTimers.get(id)?.forEach((timer) => clearTimeout(timer));
  }

  private setMessage(
    id: string,
    entry: { message: string; show: boolean } | undefined,
  ) {
    const next = { ...this.bridge.animalMessages.get() };
    if (entry) next[id] = entry;
    else delete next[id];
    this.bridge.animalMessages.set(next);
  }

  /**
   * [ProduceDrops.tsx] each of `level`'s drop items bounces out, staggered
   * by 400ms, for the 1.4s the claim takes.
   */
  private playDropsVisual(id: string, level: AnimalLevel) {
    const objects = this.animals.get(id);
    const game = this.bridge.select((state) => state.context.state);
    const animal = game[this.buildingKey].animals[id];
    if (!objects || !animal) return;

    const drops = ANIMAL_RESOURCE_DROP[animal.type][level] ?? {};
    // [Cow.tsx `bottom-0 left-4 top-4`] the row is centred in the box from
    // 4px down the cell to its bottom; [Chicken.tsx `bottom-0 left-1/2`] it
    // sits on the bottom of the 19px inner div, its left edge on the centre
    // (the animation's transform replaces the -translate-x-1/2).
    const { x, y } = objects.container;
    const box =
      this.style === "barn"
        ? { left: x + 4, bottom: y + CELL, centreY: y + (CELL + 4) / 2 }
        : {
            left: x + CELL / 2,
            bottom: y + INNER_BOTTOM.henHouse,
            centreY: y + INNER_BOTTOM.henHouse - 16 / PIXEL_SCALE / 2,
          };

    Object.entries(drops).forEach(([item, amount], index) => {
      const { amount: boosted } = getResourceDropAmount({
        game,
        animalType: animal.type,
        baseAmount: amount.toNumber(),
        resource: item as AnimalResource,
        multiplier: animal.multiplier ?? 0,
        animal,
      });
      playProduceDrop(this.scene, {
        box,
        amount: boosted,
        icon: ITEM_DETAILS[item as InventoryItemName]?.image,
        index,
        depth: objects.container.depth + 5,
      });
    });

    this.resync();
  }

  private ensureSparkleAnim() {
    if (this.scene.anims.exists(`${SPARKLE_KEY}-loop`)) return;
    if (!this.scene.textures.exists(SPARKLE_KEY)) return;
    // [styles.css sparkle-burst] 7 frames over 1s, looping.
    this.scene.anims.create({
      key: `${SPARKLE_KEY}-loop`,
      frames: this.scene.anims.generateFrameNumbers(SPARKLE_KEY, {
        start: 0,
        end: 6,
      }),
      frameRate: 7,
      repeat: -1,
    });
  }

  private resync() {
    void this.sync(this.bridge.select((state) => this.selector(state)));
  }

  /**
   * What the room draws from the clock (wake times, love windows, the
   * transient reactions and holds) — the once-a-second pass re-syncs only
   * when this moves. Boost-windowed numbers (feed quantities) also follow
   * the clock, so a full re-sync still runs every minute
   * [Cow.tsx PRE_ACTION_TICK_MS].
   */
  private clockKey() {
    const game = this.bridge.select((state) => state.context.state);
    return getKeys(game[this.buildingKey].animals)
      .map((id) => {
        const animal = resolveAnimal(game[this.buildingKey].animals[id], game);
        return `${id}:${this.stateOf(animal)}:${this.isBusy(id)}`;
      })
      .join("|");
  }

  /** States are time-gated (awakeAt, love window), so re-check each second. */
  update(_time: number, delta: number) {
    this.updatePetPress();
    if (!this.secondElapsed(delta)) return;
    // Drop expired reactions so the derived state takes back over.
    const now = Date.now();
    for (const [id, reaction] of this.reactions) {
      if (reaction.until <= now) this.reactions.delete(id);
    }
    for (const [id, held] of this.held) {
      if (held.until <= now) this.held.delete(id);
    }
    this.ticks += 1;
    const key = this.clockKey();
    // A trade-in pick reads the clock too [canTradeInPig].
    const tradeIn = !!this.bridge.animalDeal.get()?.tradeIn;
    if (key === this.timeKey && !tradeIn && this.ticks % 60 !== 0) return;
    this.timeKey = key;
    this.resync();
  }

  private destroyAnimal(objects: AnimalObjects) {
    objects.levelPulse?.remove();
    objects.bubble?.destroy();
    objects.levelPulse?.remove();
    objects.barTween?.remove();
    if (objects.saleAnchor)
      this.bridge.anchors.removeAnchor(objects.saleAnchor);
    if (objects.tradeInAnchor)
      this.bridge.anchors.removeAnchor(objects.tradeInAnchor);
    objects.container.destroy(); // children go with it
    objects.zone.destroy();
  }

  protected onDestroy() {
    this.endPetPress();
    window.removeEventListener("mouseup", this.onPetMouseUp, true);
    const { input } = this.scene;
    input?.off(Phaser.Input.Events.POINTER_DOWN, this.onPetDown);
    input?.off(Phaser.Input.Events.POINTER_MOVE, this.onPetMove);
    input?.off(Phaser.Input.Events.POINTER_UP, this.onPetUp);
    input?.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPetUp);
    input?.off(Phaser.Input.Events.GAME_OUT, this.onPetGameOut);
    this.animals.forEach((objects) => this.destroyAnimal(objects));
    this.animals.clear();
    this.unsubscribeDeal?.();
    this.expiryTimers.forEach((timer) => clearTimeout(timer));
    this.expiryTimers.clear();
    for (const id of this.messageTimers.keys()) {
      this.cancelMessageTimers(id);
      this.bridge.anchors.removeAnchor(animalMessageAnchorId(id));
    }
    this.messageTimers.clear();
    this.bridge.animalMessages.set({});
  }
}
