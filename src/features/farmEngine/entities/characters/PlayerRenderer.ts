import type Phaser from "phaser";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, IslandType } from "features/game/types/game";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { playerModalManager } from "features/social/lib/playerModalManager";
import { openModals } from "components/ui/openModals";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { queueImage, runLoader } from "../../core/assets";
import { floatBob } from "../../core/juice";
import { registerMovableArt } from "../../core/movableArt";
import { BUILDINGS_DIMENSIONS } from "features/game/types/buildings";
import { HOME_EXTRA_OFFSETS } from "../buildings/BuildingRenderer";
import {
  gridRectToWorld,
  gridToWorld,
  WORLD_TILE,
} from "../../core/coordinates";
import { DEPTHS } from "../../core/depths";
import { makeClickable } from "../../core/clickable";
import { nativeScale } from "../../core/pixelArt";
import { fadeOpacity, pulsate } from "../../core/juice";
import { EntityRenderer } from "../EntityRenderer";
import { MANUALLY_PLACED_LIFT, NPCSprite } from "../npc/NPCSprite";
import {
  HOME_BUMPKIN_WANDER_ID,
  holdFarmHandStill,
  homeBumpkinIsAway,
  releaseFarmHand,
} from "./wander/drawnTiles";
import { FarmHandWander } from "./wander/FarmHandWander";
import {
  movesPlacement,
  tileInFrontOf,
  walkGridBuilder,
  walkGridKey,
  type WalkGrid,
} from "./wander/walkGrid";

/**
 * The player's placed bumpkin [island/bumpkin/PlacedBumpkin.tsx +
 * PlayerNPC.tsx] and farm hands [island/farmhand/FarmHand.tsx]. Both are
 * idle-composited bumpkins via NPCSprite (the animation service's 96×64 idle
 * sheet), 1×1 tile boxes, skipped when location === "home".
 *
 * Clicks: the bumpkin opens the BumpkinModal (feed tab); a farm hand opens
 * its equip modal — both via the farmModal bridge.
 *
 * Visiting [MapPlacement pointer-events-none]: placed characters and the
 * unplaced farm hands let clicks fall through; the unplaced bumpkin in the
 * home row (inside the visit-clickable home building) opens the host's
 * PlayerModal [PlayerNPC.tsx handleClick].
 *
 * DEFERRED: aura back/front layers (20×19 8-frame 14fps sheets); the DOM's
 * 0.78 src px bumpkin-vs-farmhand vertical delta (both use NPCSprite's
 * anchor).
 */

/** Per-frame budget for scanning the farm for walkable tiles. */
const GRID_BUILD_MS = 4;
/** The arrival wave's length, plus a beat, before farm hands wander off. */
const ARRIVAL_WAVE_MS = 2000;
const EMPTY_GRID: WalkGrid = {
  walkable: new Set(),
  paths: new Set(),
  jobs: new Map(),
  npcs: [],
};

/** The parts of a bumpkin or farm hand this renderer draws. */
type Figure = {
  equipped: GameState["bumpkin"]["equipped"];
  coordinates?: GameState["bumpkin"]["coordinates"];
  flipped?: boolean;
  location?: string;
};

/**
 * Only what is drawn: a cook, a craft or an XP gain hands out a new bumpkin
 * and buildings object without changing any of this, and used to re-run
 * sync (stringifying every character's parts) on each of them.
 */
type Slice = {
  bumpkin: Figure;
  farmHands: Record<string, Figure>;
  /** The home building the unplaced row stands in front of. */
  home?: {
    name: keyof typeof HOME_EXTRA_OFFSETS;
    id: string;
    x: number;
    y: number;
  };
  islandType: IslandType;
  /** [PlayerNPC.tsx _showHelper] first Rhubarb Tart / Pumpkin Soup nudge. */
  showBumpkinHelper: boolean;
  /** [HomeBumpkins.tsx / PlacedBumpkin.tsx] landscaping swaps the extras. */
  landscaping: boolean;
};

const figureOf = (figure: Figure): Figure => ({
  equipped: figure.equipped,
  coordinates: figure.coordinates,
  flipped: figure.flipped,
  location: figure.location,
});

const sameFigure = (a: Figure, b: Figure) =>
  a.equipped === b.equipped &&
  a.coordinates === b.coordinates &&
  a.flipped === b.flipped &&
  a.location === b.location;

/**
 * [PlacedBumpkin.tsx] the main bumpkin renders through PlayerNPC inside a
 * `top: -24px` wrapper that the farm hands don't have; after the surrounding
 * flow compensates, the net effect measured against the DOM is the bumpkin
 * sitting 2 CSS px (0.76 source px) LOWER than a farm hand on the same row.
 */
const BUMPKIN_Y_NUDGE = 2 / PIXEL_SCALE;

/**
 * [PlacedBumpkin.tsx] PlayerNPC renders NPCPlaceable WITHOUT
 * isManuallyPlaced inside the `top: -24px` wrapper, so its auras sit at the
 * default tops (2 / 4.8) below that wrapper's top — not the placed farm
 * hand's negated ones. Relative to the bumpkin's box (the tile plus
 * BUMPKIN_Y_NUDGE).
 */
const PLACED_BUMPKIN_AURA_TOPS = {
  back: -24 / PIXEL_SCALE + 2 - BUMPKIN_Y_NUDGE,
  front: -24 / PIXEL_SCALE + 4.8 - BUMPKIN_Y_NUDGE,
};

/** [HomeBumpkins.tsx] unplaced-slot capacity per island. */
const BACKYARD_CAPACITY: Record<IslandType, number> = {
  basic: 2,
  spring: 2,
  desert: 3,
  volcano: 4,
  swamp: 4,
  spooky: 4,
  crystal: 4,
  galaxy: 4,
  marble: 4,
};

/**
 * The click box of an NPC, relative to its 1x1 grid box, in world px. It is
 * the DOM's own clickable element [NPC.tsx NPCPlaceable]: 16 wide and 32
 * tall (`width * 2`), or 16 tall when `isManuallyPlaced`. The whole box
 * clicks, transparent corners included, exactly like the div.
 *
 * An unplaced bumpkin or farm hand in the home row renders a 16x32 box.
 *
 * Exported because landscaping hit-tests these NPCs itself
 * [LandscapingController.hitTest] — normal click zones are inert in edit mode
 * — and the two must describe the same box.
 */
export const NPC_FIGURE = { above: 0, below: 16 } as const;

/**
 * A PLACED farm hand [FarmHand.tsx], and any placed NPC in landscaping
 * [MoveableComponent > NPCPlaceable isManuallyPlaced]: the 16x16 tile.
 */
export const PLACED_NPC_FIGURE = { above: 0, below: 0 } as const;

/**
 * [PlacedBumpkin.tsx] the placed bumpkin renders PlayerNPC (no
 * isManuallyPlaced, so a 16x32 box) inside a `top: -24px` wrapper.
 */
const PLACED_BUMPKIN_BOX = { above: 24 / PIXEL_SCALE, below: 16 } as const;

/**
 * [HomeBumpkins.tsx] an unplaced bumpkin or farm hand standing in front of
 * the house. In landscaping a tap on it starts placing it; the landscaping
 * controller reads this off the zone under the pointer.
 */
export type HomeRowSelect =
  | { name: "Bumpkin" }
  | { name: "FarmHand"; id: string };
export const HOME_ROW_SELECT_KEY = "landscapingSelect";

/**
 * How long the farm stays clear of modals before the bumpkin and farm hands
 * wave the player in.
 */
const GREETING_DELAY_MS = 1500;

/** The player is on their farm with no machine-level modal up. */
const _isPlaying = (state: MachineState) =>
  state.matches("playing") || state.matches("autosaving");

type Entry = {
  sprite: NPCSprite;
  /** Settles once the sprite's sheets have loaded and it is on screen. */
  ready: Promise<void>;
  helper?: Phaser.GameObjects.Image;
  helperTween?: Phaser.Tweens.Tween;
  /** [HomeBumpkins.tsx] the floating click icon over a row NPC in landscaping. */
  placeIcon?: Phaser.GameObjects.Image;
  /** Which landscaping placement this entry belongs to [movableArt]. */
  moveKey: string;
  /**
   * The DOM's clickable surface is the 16-wide NPC box (the sheet frame is
   * 96px wide and mostly transparent — sprite-level clicks would swallow
   * neighbours' clicks), so the click zone is separate.
   */
  zone: Phaser.GameObjects.Zone;
  /** Recreate when this changes (position/equipment/flip). */
  signature: string;
  /** The outfit the sprite was built for. */
  partsKey: string;
  /** Where it was drawn: its tile, or its slot in the home row. */
  world: { x: number; y: number };
};

export class PlayerRenderer extends EntityRenderer<Slice> {
  private entries = new Map<string, Entry>();
  private lastSlice: Slice | undefined;
  /**
   * [PlacedBumpkin.tsx] heart over the PLACED bumpkin for 3s after
   * recipes.collected (by the house it is drawn by BuildingRenderer).
   */
  private heart?: Phaser.GameObjects.Image;
  private heartTween?: Phaser.Tweens.Tween;
  /** Pending hide; defined exactly while the heart is due to be shown. */
  private heartHide?: Phaser.Time.TimerEvent;
  private unsubscribeEvents: (() => void) | undefined;
  /** Drives the placed farm hands around the farm (farm surface only). */
  private wander?: FarmHandWander;
  /** Whether the walkable grid needs building before farm hands move. */
  private gridStale = true;
  /** Whether the main Bumpkin wanders, so the walk grid opens its tile. */
  private bumpkinWanders = false;
  /** Stops the running walkable-grid scan; set while it runs. */
  private gridBuild?: () => void;
  private unsubscribeUi: (() => void) | undefined;
  private unsubscribeGridKey: (() => void) | undefined;
  private unsubscribeMoves: (() => void) | undefined;
  /** Farm hands stay put until the arrival wave is over. */
  private holdWander = false;
  private releaseWander?: Phaser.Time.TimerEvent;

  mount() {
    // Before the first sync, so the sprites it builds warm their wave sheet.
    this.armGreeting();
    super.mount();
    this.unsubscribeEvents = this.bridge.onGameEvent((event) => {
      if (event.type !== "recipes.collected") return;
      this.heartHide?.remove();
      this.heartHide = this.scene.time.delayedCall(3000, () => {
        this.heartHide = undefined;
        this.syncHeart();
      });
      this.syncHeart();
    });
    this.unsubscribeUi = this.bridge.ui.subscribe(() => {
      if (this.lastSlice) this.applyWanderRunning(this.lastSlice);
    });
  }

  /**
   * Arriving on your own farm (first load, or back from anywhere else): once
   * the surface has dissolved in and every modal that greets the player has
   * been closed, the farm stays quiet for GREETING_DELAY_MS and then the
   * bumpkin and farm hands all wave. A modal opening during the wait starts
   * it over. Once per arrival: each one mounts a new scene.
   */
  private armGreeting() {
    if (this.scene.location !== "farm") return;
    if (this.bridge.select((state) => state.context.visitorId !== undefined)) {
      return;
    }
    this.holdWander = true;
    let settled = false;
    let timer: Phaser.Time.TimerEvent | undefined;
    const stop = () => {
      timer?.remove();
      timer = undefined;
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      this.stopGreeting = undefined;
    };
    const check = () => {
      if (!settled || !this.stopGreeting) return;
      const clear =
        this.bridge.select(_isPlaying) &&
        openModals.get() === 0 &&
        !this.bridge.modalOpen.get();
      if (!clear) {
        timer?.remove();
        timer = undefined;
        return;
      }
      timer ??= this.scene.time.delayedCall(GREETING_DELAY_MS, () => {
        stop();
        this.entries.forEach((entry) => {
          void entry.ready.then(() => entry.sprite.wave());
        });
        this.releaseWander = this.scene.time.delayedCall(
          ARRIVAL_WAVE_MS,
          () => {
            this.releaseWander = undefined;
            this.holdWander = false;
            if (this.lastSlice) this.applyWanderRunning(this.lastSlice);
          },
        );
      });
    };
    const unsubscribes = [
      this.bridge.subscribe(_isPlaying, check),
      this.bridge.modalOpen.subscribe(check),
      openModals.subscribe(check),
    ];
    this.stopGreeting = stop;
    void this.scene.settled.then(() => {
      settled = true;
      check();
    });
  }

  /** Defined while the arrival wave is still to come. */
  private stopGreeting: (() => void) | undefined;

  /**
   * Draw, move or drop the collect heart: width 10, top -8, left 3 of the
   * DOM's `top: -24px` wrapper around the placed bumpkin; not shown while
   * landscaping (the DOM renders the moveable branch, which has no heart).
   * It follows the bumpkin every frame, so it stays over a wandering bumpkin.
   */
  private syncHeart() {
    const due =
      !!this.heartHide &&
      !this.bridge.select((state) => state.matches("landscaping")) &&
      this.scene.textures.exists(SUNNYSIDE.icons.heart);
    // While it's due, check every frame: it follows a walking Bumpkin, and
    // the one from the house row can walk off or come home meanwhile.
    if (due !== this.followingHeart) {
      this.followingHeart = due;
      if (due) this.scene.events.on("update", this.followHeart);
      else this.scene.events.off("update", this.followHeart);
    }
    const target = due ? this.heartTarget() : undefined;
    if (!target) {
      // [PlacedBumpkin.tsx] opacity 0 with transition-opacity: fade out.
      // The float stops now: a heart shown again during the fade starts a
      // float of its own on the same offset.
      const heart = this.heart;
      this.heartTween?.remove();
      this.heart = undefined;
      this.heartTween = undefined;
      // Still due (landscaping can bring it home too): the house takes it
      // over, so it goes at once rather than fade out beside the house's.
      if (heart && this.heartHide) heart.destroy();
      else if (heart) fadeOpacity(this.scene, heart, 0, () => heart.destroy());
      return;
    }
    if (!this.heart) {
      this.heart = this.scene.add
        .image(0, 0, SUNNYSIDE.icons.heart)
        .setOrigin(0, 0)
        .setAlpha(0);
      fadeOpacity(this.scene, this.heart, 1);
      this.heartFloat.dy = 0;
      // [animate-float] 0 -> 6 CSS px -> 0 over 3s, ease-in-out.
      if (this.bridge.ui.get().showAnimations) {
        this.heartTween = this.scene.tweens.add({
          targets: this.heartFloat,
          dy: 6 / PIXEL_SCALE,
          duration: 1500,
          ease: "Sine.easeInOut",
          yoyo: true,
          repeat: -1,
        });
      }
    }
    const origin = target.entry.sprite.origin();
    const tileY = origin.y - target.nudge;
    const x = origin.x + 3 + nativeScale(this.heart, 10);
    const y = tileY - 24 / PIXEL_SCALE - 8;
    // Just in front of the bumpkin's row, as before the zone was trimmed.
    this.heart.setDepth(DEPTHS.ENTITY_BASE + tileY - 14);
    this.heart.setPosition(x, y + this.heartFloat.dy);
  }

  /**
   * Who the heart is over: a placed Bumpkin, or the one from the house row
   * while it's out on the farm (at its slot the house shows the heart), and
   * how far its sprite is drawn below its tile's top.
   */
  private heartTarget() {
    const placed = this.entries.get("bumpkin");
    if (placed) return { entry: placed, nudge: BUMPKIN_Y_NUDGE };
    const home = homeBumpkinIsAway(this.scene)
      ? this.entries.get(HOME_BUMPKIN_WANDER_ID)
      : undefined;
    return home && { entry: home, nudge: -MANUALLY_PLACED_LIFT };
  }

  /** Whether the home Bumpkin is held at its slot for a house drag. */
  private homeHeldForMove = false;
  /** Whether `followHeart` runs every frame. */
  private followingHeart = false;
  /** The heart's float, as an offset, so it can follow a moving bumpkin. */
  private heartFloat = { dy: 0 };
  private followHeart = () => this.syncHeart();

  selector(state: MachineState): Slice {
    const game = state.context.state;
    const homeName = (
      Object.keys(HOME_EXTRA_OFFSETS) as (keyof typeof HOME_EXTRA_OFFSETS)[]
    ).find((name) =>
      (game.buildings[name] ?? []).some((item) => item.coordinates),
    );
    const homeItem = homeName
      ? (game.buildings[homeName] ?? []).find((item) => item.coordinates)
      : undefined;
    const farmHands: Record<string, Figure> = {};
    for (const [id, hand] of Object.entries(game.farmHands.bumpkins ?? {})) {
      farmHands[id] = figureOf(hand);
    }
    return {
      bumpkin: figureOf(game.bumpkin),
      farmHands,
      home:
        homeName && homeItem?.coordinates
          ? {
              name: homeName,
              id: homeItem.id,
              x: homeItem.coordinates.x,
              y: homeItem.coordinates.y,
            }
          : undefined,
      islandType: game.island.type,
      landscaping: state.matches("landscaping"),
      showBumpkinHelper:
        (game.bumpkin?.experience === 0 &&
          !!game.inventory["Rhubarb Tart"]?.gte(1)) ||
        (!meetsLevelRequirement(
          getAscensionLevel({
            experience: game.bumpkin?.experience ?? 0,
            ascensionLevel: game.island.ascensionLevel ?? 0,
          }),
          { ascension: 0, level: 4 },
        ) &&
          !!game.inventory["Pumpkin Soup"]?.gte(1)),
    };
  }

  equals = (a: Slice, b: Slice) => {
    if (
      !sameFigure(a.bumpkin, b.bumpkin) ||
      a.islandType !== b.islandType ||
      a.showBumpkinHelper !== b.showBumpkinHelper ||
      a.landscaping !== b.landscaping ||
      a.home?.name !== b.home?.name ||
      a.home?.id !== b.home?.id ||
      a.home?.x !== b.home?.x ||
      a.home?.y !== b.home?.y
    ) {
      return false;
    }
    const aIds = Object.keys(a.farmHands);
    const bIds = Object.keys(b.farmHands);
    return (
      aIds.length === bIds.length &&
      aIds.every(
        (id) =>
          !!b.farmHands[id] && sameFigure(a.farmHands[id], b.farmHands[id]),
      )
    );
  };

  sync(slice: Slice) {
    this.movingUnsubscribe ??= this.bridge.landscapingMoving.subscribe(() =>
      this.applyMovingVisibility(),
    );
    this.unregisterMovable ??= registerMovableArt(this.scene, (name, id) => {
      const key = `${name}#${id}`;
      const objects: (Phaser.GameObjects.GameObject | undefined)[] = [];
      for (const entry of this.entries.values()) {
        if (entry.moveKey !== key || this.outOnFarm(entry)) continue;
        objects.push(
          ...entry.sprite.displayObjects(),
          entry.helper,
          entry.placeIcon,
        );
      }
      return objects;
    });
    const wanted = new Map<
      string,
      {
        parts: GameState["bumpkin"]["equipped"];
        /** [movableArt] the landscaping placement it moves with. */
        moveKey: string;
        /** [HomeBumpkins.tsx] the click icon over it while landscaping. */
        placeIcon?: boolean;
        world: { x: number; y: number };
        flipped: boolean;
        helper?: boolean;
        onClick: () => void;
        /** [HomeBumpkins.tsx] what a landscaping tap starts placing. */
        landscapingSelect?: HomeRowSelect;
        /** [NPC.tsx isManuallyPlaced] placed on the farm by the player. */
        manuallyPlaced?: boolean;
        /** [MapPlacement enableOnVisitClick] clickable while visiting. */
        visitClickable?: boolean;
      }
    >();
    this.lastSlice = slice;

    // [PlayerNPC.tsx showHelper] the click helper always renders in the DOM.
    // When its texture isn't loaded yet, load it and re-sync — the helper's
    // presence is part of the signature, so the entry is rebuilt with it.
    if (
      slice.showBumpkinHelper &&
      !this.scene.textures.exists(SUNNYSIDE.icons.click_icon)
    ) {
      queueImage(this.scene, SUNNYSIDE.icons.click_icon);
      void runLoader(this.scene).then(() => {
        if (this.destroyed || this.lastSlice !== slice) return;
        if (!this.scene.textures.exists(SUNNYSIDE.icons.click_icon)) return;
        void this.sync(slice);
      });
    }

    const bumpkin = slice.bumpkin;
    const onThisSurface = (location?: string) =>
      // [Land.tsx] the farm draws only characters placed ON the farm — one
      // standing on an interior floor belongs to that surface.
      this.scene.location === "farm"
        ? (location ?? "farm") === "farm"
        : location === this.scene.location;

    if (bumpkin?.coordinates && onThisSurface(bumpkin.location)) {
      const bumpkinWorld = gridToWorld(bumpkin.coordinates);
      wanted.set("bumpkin", {
        parts: bumpkin.equipped,
        moveKey: "Bumpkin#main",
        world: { x: bumpkinWorld.x, y: bumpkinWorld.y + BUMPKIN_Y_NUDGE },
        flipped: !!bumpkin.flipped,
        // [PlacedBumpkin.tsx] the landscaping branch draws the bare NPC.
        helper: slice.showBumpkinHelper && !slice.landscaping,
        onClick: () => this.onBumpkinClick(),
        manuallyPlaced: true,
      });
    }
    for (const [id, hand] of Object.entries(slice.farmHands)) {
      if (!hand.coordinates || !onThisSurface(hand.location)) continue;
      wanted.set(`hand#${id}`, {
        parts: hand.equipped,
        moveKey: `FarmHand#${id}`,
        world: gridToWorld(hand.coordinates),
        flipped: !!hand.flipped,
        onClick: () => this.bridge.farmModal.open("farmHandEquip", { id }),
        manuallyPlaced: true,
      });
    }

    // [HomeBumpkins.tsx] the unplaced bumpkin + farm hands lined up in front
    // of the home building (16px slots + mr-1 gap; capacity-capped per
    // island). The DOM row is a zero-height div `bottomUp` above the box
    // bottom and the NPC boxes hang BELOW it, so that line is their TOP.
    const home = this.scene.location !== "farm" ? undefined : slice.home;
    if (home) {
      const homeName = home.name;
      const homeKey = `${homeName}#${home.id}`;
      const box = gridRectToWorld(
        { x: home.x, y: home.y },
        BUILDINGS_DIMENSIONS[homeName],
      );
      const offsets = HOME_EXTRA_OFFSETS[homeName];
      const rowTop = box.y + box.height - offsets.row.bottomUp;
      let slotX = box.x + offsets.row.left;
      const advance = () => {
        const x = slotX;
        slotX += 16 + 1.5; // GRID_WIDTH_PX slot + mr-1
        return x;
      };

      if (bumpkin && !bumpkin.coordinates) {
        wanted.set(HOME_BUMPKIN_WANDER_ID, {
          parts: bumpkin.equipped,
          moveKey: homeKey,
          placeIcon: slice.landscaping,
          world: { x: advance(), y: rowTop },
          flipped: false,
          // [HomeBumpkins.tsx] the row renders PlayerNPC, helper included.
          helper: slice.showBumpkinHelper,
          // [HomeBumpkins.tsx PlayerNPC handleClick] the feed modal at home,
          // the host's PlayerModal on a visit (the home building is
          // visit-clickable and this row sits inside it).
          onClick: () => this.onBumpkinClick(),
          landscapingSelect: { name: "Bumpkin" },
          visitClickable: true,
        });
      }
      Object.entries(slice.farmHands)
        .filter(([, hand]) => !hand.coordinates)
        .slice(0, BACKYARD_CAPACITY[slice.islandType])
        .forEach(([id, hand]) => {
          wanted.set(`home-hand#${id}`, {
            parts: hand.equipped,
            moveKey: homeKey,
            placeIcon: slice.landscaping,
            world: { x: advance(), y: rowTop },
            flipped: false,
            onClick: () => this.bridge.farmModal.open("farmHandEquip", { id }),
            landscapingSelect: { name: "FarmHand", id },
          });
        });
    }

    for (const [key, entry] of this.entries) {
      if (wanted.has(key)) continue;
      this.destroyEntry(entry);
      this.entries.delete(key);
    }

    for (const [key, config] of wanted) {
      const world = config.world;
      const helperReady =
        !!config.helper &&
        this.scene.textures.exists(SUNNYSIDE.icons.click_icon);
      const looks = `${JSON.stringify(config.parts)}|${config.flipped}|${!!config.helper}|${helperReady}|${JSON.stringify(config.landscapingSelect)}|${!!config.manuallyPlaced}|${!!config.visitClickable}|${config.moveKey}`;
      const signature = `${looks}|${world.x},${world.y}`;
      const existing = this.entries.get(key);
      // The house moved while the Bumpkin from its row is out walking: it
      // walks on, and comes home to its new slot [FarmHandWander.track].
      if (
        existing &&
        key === HOME_BUMPKIN_WANDER_ID &&
        existing.signature ===
          `${looks}|${existing.world.x},${existing.world.y}` &&
        homeBumpkinIsAway(this.scene)
      ) {
        existing.world = world;
        existing.signature = signature;
        this.syncPlaceIcon(existing, world, !!config.placeIcon);
        continue;
      }
      // [NPC.tsx] the DOM keeps the old outfit's <img> until the new one has
      // loaded; destroying it first left the NPC missing while the animation
      // service composed the new sheet.
      let outgoing: NPCSprite | undefined;
      if (existing) {
        if (existing.signature === signature) {
          this.syncPlaceIcon(existing, world, !!config.placeIcon);
          continue;
        }
        if (existing.partsKey !== JSON.stringify(config.parts)) {
          outgoing = existing.sprite;
          // It may be out wandering: wait on its placed tile, standing,
          // where the new outfit and its click zone will appear.
          outgoing.setPosition(world.x, world.y);
          outgoing.setBaseDepth(DEPTHS.ENTITY_BASE + world.y);
          outgoing.setFlip(config.flipped);
          void outgoing.play("idle");
        } else {
          existing.sprite.destroy();
        }
        existing.zone.destroy();
        existing.helperTween?.remove();
        existing.helper?.destroy();
        existing.placeIcon?.destroy();
        this.entries.delete(key);
      }
      const sprite = new NPCSprite(this.scene, {
        parts: config.parts,
        x: world.x,
        y: world.y,
        flipX: config.flipped,
        depth: DEPTHS.ENTITY_BASE + world.y,
        manuallyPlaced: config.manuallyPlaced,
        auraTops: key === "bumpkin" ? PLACED_BUMPKIN_AURA_TOPS : undefined,
      });
      const ready = sprite
        .create()
        .finally(() => outgoing?.destroy())
        // Fetched ahead so everyone starts waving on the same frame.
        .then(() => (this.stopGreeting ? sprite.preloadWave() : undefined))
        .catch(() => undefined);
      // The DOM's clickable box (see NPC_FIGURE), from the tile's top.
      const tileY = key === "bumpkin" ? world.y - BUMPKIN_Y_NUDGE : world.y;
      const figure =
        key === "bumpkin"
          ? PLACED_BUMPKIN_BOX
          : config.manuallyPlaced
            ? PLACED_NPC_FIGURE
            : NPC_FIGURE;
      const zone = this.scene.add
        .zone(
          world.x,
          tileY - figure.above,
          WORLD_TILE,
          figure.above + WORLD_TILE + figure.below,
        )
        .setOrigin(0, 0)
        .setDepth(DEPTHS.ENTITY_BASE + world.y);
      makeClickable(this.scene, zone, config.onClick, {
        glow: () => sprite.body(),
        visitClickable: config.visitClickable,
      });
      if (config.landscapingSelect) {
        zone.setData(HOME_ROW_SELECT_KEY, config.landscapingSelect);
      }
      const entry: Entry = {
        sprite,
        ready,
        zone,
        signature,
        partsKey: JSON.stringify(config.parts),
        moveKey: config.moveKey,
        world,
      };
      // [PlayerNPC.tsx showHelper] pulsating click icon (18px, right -8,
      // top 20 of the NPC box).
      if (config.helper) {
        if (helperReady) {
          // [PlacedBumpkin.tsx] PlayerNPC sits in a `top: -24px` wrapper.
          const helperTop = config.manuallyPlaced
            ? world.y - BUMPKIN_Y_NUDGE - 24 / PIXEL_SCALE
            : world.y;
          // [animate-pulsate] scales about the icon's centre, so the icon
          // is placed by its centre: 18 wide, right -8, top 20.
          const helper = this.scene.add
            .image(0, 0, SUNNYSIDE.icons.click_icon)
            .setOrigin(0.5, 0.5)
            .setDepth(DEPTHS.ENTITY_BASE + world.y + 2);
          helper.setScale(18 / helper.width);
          helper.setPosition(
            world.x + 16 + 8 - 18 + 9,
            helperTop + 20 + helper.displayHeight / 2,
          );
          makeClickable(this.scene, helper, config.onClick, {
            glow: () => sprite.body(),
            visitClickable: config.visitClickable,
          });
          // [PlayerNPC.tsx:80] animate-pulsate, ungated.
          entry.helperTween = pulsate(this.scene, helper);
          entry.helper = helper;
        }
      }
      this.syncPlaceIcon(entry, world, !!config.placeIcon);
      this.entries.set(key, entry);
    }
    this.applyMovingVisibility();
    this.syncWander(slice);

    // Follow the bumpkin if it moved (or was lifted) mid-heart.
    queueImage(this.scene, SUNNYSIDE.icons.heart);
    if (this.heartHide) this.syncHeart();
  }

  /**
   * [PlayerNPC.tsx handleClick] on your own farm the bumpkin opens the feed
   * modal; while visiting it opens the visited player's social profile
   * through the global playerModalManager.
   */
  private onBumpkinClick() {
    const machine = this.bridge.select((state) => state);
    if (machine.context.visitorId === undefined) {
      this.bridge.farmModal.open("bumpkinPlayer");
      return;
    }
    const game = machine.context.state;
    playerModalManager.open({
      farmId: machine.context.farmId,
      username: game.username ?? "",
      clothing: game.bumpkin?.equipped,
      experience: game.bumpkin?.experience ?? 0,
      ascensionLevel: game.island.ascensionLevel ?? 0,
      faction: game.faction?.name,
    });
  }

  /**
   * [HomeBumpkins.tsx] while landscaping, each unplaced NPC in front of the
   * house carries a floating click icon: 10 wide at top -6, left 4 of its
   * 16px slot, animate-float. Clicks on it reach the slot, which starts
   * placing that NPC [LandscapingController.onHomeRowPointerDown].
   */
  private syncPlaceIcon(
    entry: Entry,
    world: { x: number; y: number },
    show: boolean,
  ) {
    if (!show) {
      entry.placeIcon?.destroy();
      entry.placeIcon = undefined;
      return;
    }
    if (entry.placeIcon) return;
    queueImage(this.scene, SUNNYSIDE.icons.click_icon);
    if (!this.scene.textures.exists(SUNNYSIDE.icons.click_icon)) {
      void runLoader(this.scene).then(() => {
        if (this.destroyed || entry.placeIcon || !entry.zone.active) return;
        if (!this.bridge.select((state) => state.matches("landscaping"))) {
          return;
        }
        this.syncPlaceIcon(entry, world, true);
        this.applyMovingVisibility();
      });
      return;
    }
    // Native size (18x19) instead of the DOM's 10-wide squash, so it keeps
    // the DOM icon's centre column and its BOTTOM edge (top -6 + 10's
    // scaled height): it still sits clear above the NPC's head.
    const icon = this.scene.add
      .image(world.x + 4, world.y - 6, SUNNYSIDE.icons.click_icon)
      .setOrigin(0, 0)
      // z-10 inside the slot: over the NPC.
      .setDepth(DEPTHS.ENTITY_BASE + world.y + 3);
    icon.x += nativeScale(icon, 10);
    icon.y += Math.round((10 * icon.height) / icon.width) - icon.height;
    // [animate-float] runs whatever the animations setting, like the DOM.
    floatBob(this.scene, icon);
    entry.placeIcon = icon;
  }

  /**
   * The Bumpkin from the row in front of the house, out walking the farm:
   * moving the house leaves it be, as it isn't standing in front of it.
   */
  private outOnFarm(entry: Entry) {
    return (
      entry === this.entries.get(HOME_BUMPKIN_WANDER_ID) &&
      homeBumpkinIsAway(this.scene)
    );
  }

  /**
   * [MovableComponent] while a bumpkin or farm hand (or the house the row
   * stands in front of) is dragged, the controller moves a copy of it
   * [movableArt] — hide the original.
   */
  private applyMovingVisibility() {
    const moving = this.bridge.landscapingMoving.get();
    const movingKey = moving?.dragging ? `${moving.name}#${moving.id}` : "";
    // The house is dragged with the Bumpkin at its slot, so the dragged copy
    // shows it there: it stays put until the drag ends, rather than walk off
    // hidden.
    const home = this.entries.get(HOME_BUMPKIN_WANDER_ID);
    const holdHome =
      !!home && home.moveKey === movingKey && !this.outOnFarm(home);
    if (holdHome && !this.homeHeldForMove) {
      // Not wandering, it can't be held: tried again when it starts.
      this.homeHeldForMove =
        holdFarmHandStill(this.scene, HOME_BUMPKIN_WANDER_ID) !== undefined;
    } else if (!holdHome && this.homeHeldForMove) {
      this.homeHeldForMove = false;
      releaseFarmHand(this.scene, HOME_BUMPKIN_WANDER_ID);
    }
    for (const entry of this.entries.values()) {
      const hidden = entry.moveKey === movingKey && !this.outOnFarm(entry);
      entry.sprite.setVisible(!hidden);
      entry.helper?.setVisible(!hidden);
      entry.placeIcon?.setVisible(!hidden);
    }
  }

  /**
   * The Bumpkin and placed farm hands wander the farm while you play. Only
   * `bumpkin`, `home-bumpkin` and `hand#` entries on this surface are handed over;
   * everything snaps back for landscaping or with animations off. While the
   * click helper points a new player at the Bumpkin, it stays put.
   */
  private syncWander(slice: Slice) {
    if (this.scene.location !== "farm") return;
    this.wander ??= new FarmHandWander(this.scene);
    const wander = this.wander;
    // Mushrooms, airdrops and new land change the walkable tiles outside
    // landscaping too.
    this.unsubscribeGridKey ??= this.bridge.subscribe(
      (state) => walkGridKey(state.context.state),
      () => {
        if (this.lastSlice?.landscaping) return;
        this.buildGrid(wander);
      },
    );
    // Hold-to-move moves things outside landscaping too.
    this.unsubscribeMoves ??= this.bridge.onGameEvent((event) => {
      if (!movesPlacement(event.type) || this.lastSlice?.landscaping) return;
      this.buildGrid(wander);
    });

    // Tracked by placement key [wanderIdOf], as hold-to-move looks them up.
    const placed = new Set<string>();
    const bumpkin = this.entries.get("bumpkin");
    const bumpkinWanders =
      !!bumpkin && !!slice.bumpkin.coordinates && !slice.showBumpkinHelper;
    if (bumpkinWanders !== this.bumpkinWanders) {
      this.bumpkinWanders = bumpkinWanders;
      this.gridStale = true;
    }
    if (bumpkin && bumpkinWanders && slice.bumpkin.coordinates) {
      placed.add(bumpkin.moveKey);
      wander.track(bumpkin.moveKey, {
        sprite: bumpkin.sprite,
        zone: bumpkin.zone,
        ready: bumpkin.ready,
        home: slice.bumpkin.coordinates,
        flipped: !!slice.bumpkin.flipped,
        spriteDy: BUMPKIN_Y_NUDGE,
        // A farm hand's zone while it's out walking.
        awayZone: {
          dy: -PLACED_NPC_FIGURE.above,
          height:
            PLACED_NPC_FIGURE.above + WORLD_TILE + PLACED_NPC_FIGURE.below,
        },
      });
    }
    // The Bumpkin in the row in front of the house steps down onto the tile
    // below it and wanders from there.
    const homeBumpkin = this.entries.get(HOME_BUMPKIN_WANDER_ID);
    if (homeBumpkin && slice.home && !slice.showBumpkinHelper) {
      placed.add(HOME_BUMPKIN_WANDER_ID);
      // A row figure is drawn lower than one on a tile: lift it to match
      // the farm hands while it's out, and keep its slot as its rest spot.
      wander.track(HOME_BUMPKIN_WANDER_ID, {
        sprite: homeBumpkin.sprite,
        zone: homeBumpkin.zone,
        ready: homeBumpkin.ready,
        home: tileInFrontOf(
          slice.home,
          BUILDINGS_DIMENSIONS[slice.home.name],
          homeBumpkin.world.x,
        ),
        rest: {
          x: homeBumpkin.world.x,
          y: homeBumpkin.world.y + MANUALLY_PLACED_LIFT,
        },
        flipped: false,
        spriteDy: -MANUALLY_PLACED_LIFT,
        awayZone: {
          dy: -PLACED_NPC_FIGURE.above,
          height:
            PLACED_NPC_FIGURE.above + WORLD_TILE + PLACED_NPC_FIGURE.below,
        },
      });
    }
    for (const [id, hand] of Object.entries(slice.farmHands)) {
      const entry = this.entries.get(`hand#${id}`);
      if (!entry || !hand.coordinates) continue;
      placed.add(entry.moveKey);
      wander.track(entry.moveKey, {
        sprite: entry.sprite,
        zone: entry.zone,
        ready: entry.ready,
        home: hand.coordinates,
        flipped: !!hand.flipped,
      });
    }
    wander.trackedIds().forEach((id) => {
      if (!placed.has(id)) wander.untrack(id);
    });

    // Landscaping moves things freely, so rebuild once it's over.
    if (slice.landscaping) {
      this.gridStale = true;
      this.gridBuild?.();
    } else if (this.gridStale) {
      this.gridStale = false;
      this.buildGrid(wander);
    }
    this.applyWanderRunning(slice);
  }

  /**
   * A big farm takes tens of ms to scan, so the scan runs GRID_BUILD_MS per
   * frame. Until it's done farm hands have nowhere to walk, so they stand
   * about or do tasks.
   */
  private buildGrid(wander: FarmHandWander) {
    this.gridBuild?.();
    wander.setGrid(EMPTY_GRID);
    const builder = walkGridBuilder(
      this.bridge.select((state) => state.context.state),
      { bumpkinWanders: this.bumpkinWanders },
    );
    const step = () => {
      const until = performance.now() + GRID_BUILD_MS;
      let result = builder.next();
      while (!result.done && performance.now() < until) {
        result = builder.next();
      }
      if (!result.done) return;
      stop();
      wander.setGrid(result.value);
    };
    const stop = () => {
      this.scene.events.off("update", step);
      if (this.gridBuild === stop) this.gridBuild = undefined;
    };
    this.scene.events.on("update", step);
    this.gridBuild = stop;
  }

  private applyWanderRunning(slice: Slice) {
    if (!this.wander) return;
    const { showAnimations, wanderingFarmHands } = this.bridge.ui.get();
    if (
      slice.landscaping ||
      this.holdWander ||
      !showAnimations ||
      !wanderingFarmHands
    ) {
      this.wander.stop();
    } else {
      this.wander.start();
      // A house drag under way holds the Bumpkin at its slot before it can
      // set off.
      this.applyMovingVisibility();
    }
  }

  private destroyEntry(entry: Entry) {
    entry.sprite.destroy();
    entry.zone.destroy();
    entry.helperTween?.remove();
    entry.helper?.destroy();
    entry.placeIcon?.destroy();
  }

  private movingUnsubscribe?: () => void;
  private unregisterMovable?: () => void;

  protected onDestroy() {
    this.lastSlice = undefined;
    this.movingUnsubscribe?.();
    this.unregisterMovable?.();
    this.unsubscribeEvents?.();
    this.unsubscribeEvents = undefined;
    this.unsubscribeUi?.();
    this.unsubscribeUi = undefined;
    this.gridBuild?.();
    this.unsubscribeGridKey?.();
    this.unsubscribeGridKey = undefined;
    this.unsubscribeMoves?.();
    this.unsubscribeMoves = undefined;
    this.releaseWander?.remove();
    this.releaseWander = undefined;
    this.wander?.destroy();
    this.wander = undefined;
    this.stopGreeting?.();
    this.heartHide?.remove();
    this.heartHide = undefined;
    this.scene.events.off("update", this.followHeart);
    this.followingHeart = false;
    this.heartTween?.remove();
    this.heart?.destroy();
    this.heart = undefined;
    this.entries.forEach((entry) => this.destroyEntry(entry));
    this.entries.clear();
  }
}
