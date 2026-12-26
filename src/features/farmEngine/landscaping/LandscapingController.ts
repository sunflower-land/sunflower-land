import { burst, settle } from "../core/juice";
import { playActionSound } from "lib/utils/actionSounds";
import { SUNNYSIDE } from "assets/sunnyside";
import { getAOEExtent } from "features/game/expansion/placeable/lib/collisionDetection";
import Phaser from "phaser";
import { isMobile } from "mobile-device-detect";
import type { MachineState } from "features/game/lib/gameMachine";
import type { Coordinates } from "features/game/expansion/components/MapPlacement";
import { detectCollision } from "features/game/expansion/placeable/lib/collisionDetection";
import {
  isPaintable,
  paintCellsBetween,
  paintMaterial,
  paintSource,
} from "features/game/expansion/placeable/lib/paintPlacement";
import {
  getClientToGridOverride,
  setClientToGridOverride,
  type ClientToGrid,
} from "features/game/expansion/lib/gridPointer";
import { removePlaceable } from "features/island/collectibles/lib/placing";
import {
  getMoveAction,
  getRemoveAction,
  RESOURCE_MOVE_EVENTS,
} from "features/island/collectibles/MovableComponent";
import type { GameState } from "features/game/types/game";
import type { LandscapingPlaceable } from "features/game/expansion/placeable/landscapingMachine";
import {
  BUILDINGS_DIMENSIONS,
  type BuildingName,
} from "features/game/types/buildings";
import {
  ANIMAL_DIMENSIONS,
  COLLECTIBLES_DIMENSIONS,
  type CollectibleName,
} from "features/game/types/craftables";
import { RESOURCE_DIMENSIONS } from "features/game/types/resources";
import { ITEM_DETAILS } from "features/game/types/images";
import { getCurrentBiome } from "features/island/biomes/biomes";
import { getBudImage } from "lib/buds/types";
import { getPetImage } from "features/island/pets/lib/petShared";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { GameBridge } from "../bridge/GameBridge";
import type { Unsubscribe } from "../bridge/subscriptions";
import { queueImage, runLoader } from "../core/assets";
import { artTexture, queueArt } from "../core/animated";
import { readonlyResourceArt } from "./readonlyResourceArt";
import { getLandImage } from "features/game/expansion/components/LandBase";
import {
  collectibleDepth,
  collectiblesAt,
  standaloneTileArt,
} from "../entities/collectibles/CollectibleRenderer";
import { getDirtImage } from "features/game/expansion/components/DirtRenderer";
import { PLACED_NPC_FIGURE } from "../entities/characters/PlayerRenderer";
import { SelectionControls } from "./SelectionControls";
import type { PlaceableLocation } from "features/game/types/collectibles";
import { isPlacementSurface } from "../core/surface";
import { paintBrush } from "features/game/expansion/placeable/lib/paintBrush";
import type { PaintName } from "features/game/types/paint";
import { isPetCollectible } from "features/game/events/landExpansion/placeCollectible";
import {
  getGameboardWorldBounds,
  gridRectToWorld,
  WORLD_TILE,
  type WorldRect,
} from "../core/coordinates";
import { DEPTHS } from "../core/depths";
import { markPhotoUi } from "features/photoMode/lib/photoUi";
import { applyHoverGlow } from "../core/hoverGlow";
import { DPR } from "../core/rendering";
import { PAN_DEAD_ZONE_CSS_PX } from "../core/camera";
import type { FarmScene } from "../scenes/FarmScene";
import {
  HOME_ROW_SELECT_KEY,
  type HomeRowSelect,
} from "../entities/characters/PlayerRenderer";
import {
  displayedArtWidth,
  displayedWaterWellLevel,
  landscapingBuildingArt,
  type BuildingArtContext,
} from "../entities/buildings/buildingArt";
import {
  READONLY_COLLECTIBLE_SPECS,
  STATIC_COLLECTIBLES,
} from "../entities/collectibles/staticCollectibles";
import { DragSnapshot, movableArtObjects } from "../core/movableArt";
import { setProgressBarsConfined } from "../components/ProgressBarSprite";
import { NPCSprite } from "../entities/npc/NPCSprite";
import {
  HOME_BOUNDS,
  PET_HOUSE_BOUNDS,
} from "features/game/expansion/placeable/lib/collisionDetection";
import { INTERIOR_CANVAS } from "features/game/expansion/placeable/lib/interiorLayouts";
import {
  HOME_WALL_OFFSET,
  interiorRoomRect,
} from "../layers/InteriorBackdropLayer";
import { isCanvasEvent } from "../core/touchCompat";
import { HoldToMove, type HoldTarget } from "./HoldToMove";
import {
  farmHandDrawnTile,
  HOME_BUMPKIN_WANDER_ID,
  holdFarmHandStill,
  releaseFarmHand,
  wanderIdOf,
} from "../entities/characters/wander/drawnTiles";

/**
 * Landscaping (edit) mode [Land.tsx landscaping branches + Placeable.tsx +
 * MovableComponent.tsx]. Drives the UNCHANGED landscapingMachine: this
 * controller renders the placement ghost (and the DOM's placing dim), the
 * grid, the AOE guides and the selection, converts pointer/keyboard input
 * to grid coordinates, and sends the machine the exact events the DOM sends
 * (UPDATE/DRAG/DROP/MOVE/BLUR/FLIP/REMOVE — confirm/cancel stay with the
 * React PlaceableController in LandscapingHud).
 */

const GRID_LINE_DEFAULT = 0xffffff;
const GRID_LINE_DEFAULT_ALPHA = 0.17;
const GRID_LINE_REMOVAL = 0xdc2626;
const GRID_LINE_REMOVAL_ALPHA = 0.55;
/** Tailwind's transition-opacity: 150ms, cubic-bezier(0.4, 0, 0.2, 1). */
const CHROME_FADE_MS = 150;
const CHROME_FADE_EASE = "Sine.easeInOut";

/** [Placeable.tsx] bg-green-background/80 / bg-red-background/80. */
const GHOST_OK = 0x63c74d;
const GHOST_BAD = 0xe43b44;
const GHOST_ALPHA = 0.8;
/** [MovableComponent] bg-green-300 bg-opacity-50 / bg-red-500 bg-opacity-75. */
const SELECT_OK = 0x86efac;
const SELECT_OK_ALPHA = 0.5;
const SELECT_BAD = 0xef4444;
const SELECT_BAD_ALPHA = 0.75;

/**
 * [Placeable.tsx] placing a new item dims the whole board (bg-black
 * opacity-40 at z-99) with the ghost above it at z-100 — above the clouds
 * too, which sit lower in the DOM's stacking.
 */
const PLACING_DIM_DEPTH = DEPTHS.STATIC_CLOUDS + 1000;
const GHOST_TINT_DEPTH = PLACING_DIM_DEPTH + 1;
const GHOST_ART_DEPTH = PLACING_DIM_DEPTH + 2;

/** The ghost's anchor, for its React chrome [LandscapingUI GhostChrome]. */
export const GHOST_ANCHOR = "landscaping-ghost";

/**
 * [MovableComponent] the selection tint is the item's own bottom layer, so
 * the art draws over it. At rest it sits just under the item (entities are
 * ENTITY_BASE + box top); mid-drag the preview art carries it on top.
 */
const selectionTintDepth = (boxY: number) => DEPTHS.ENTITY_BASE + boxY - 0.01;

/**
 * [bg-blue-300 bg-opacity-50] the AOE guide box. tailwind.config.js
 * overrides blue-300 to #0099da (not Tailwind's default pale blue).
 */
const AOE_FILL = 0x0099da;
const AOE_FILL_ALPHA = 0.5;

/** [PlacedBumpkin.tsx] the main bumpkin sits 2 CSS px lower than a hand. */
const BUMPKIN_Y_NUDGE = 2 / PIXEL_SCALE;
/** [LandPetNFT.tsx] the pet NFT frame, centred in its 2x2 box. */
const PET_NFT_FRAME = 44;
/** [MovableComponent onStop] the move commit's debounce. */
const MOVE_DEBOUNCE_MS = 500;

type LandscapingSnapshot = {
  active: boolean;
  removalMode: boolean;
  placeableName?: string;
  placeableId?: string;
  coordinates: Coordinates;
  collisionDetected: boolean;
  origin?: Coordinates;
  moving?: { id: string; name: string };
  placing: boolean;
};

/** One movable placed thing [MovableComponent wrappers]. */
type Placement = {
  name: LandscapingPlaceable;
  id: string;
  coordinates: { x: number; y: number; oX?: number; oY?: number };
  dims: { width: number; height: number };
  /** Collectibles only: the surface's DOM order [collectibleDepth]. */
  order?: number;
  /** Collectibles only: mirrored [Collectible.tsx .flipped]. */
  flipped?: boolean;
};

/** Art for the placement ghost, placed in its tile box like the DOM. */
type ArtSpec = {
  texture: string;
  /** The DOM's display width (native art is centred on it). */
  width: number;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  /** Centred vertically in the box. */
  centerY?: boolean;
  /** Scaled to `width` instead of drawn at native size (NFT art). */
  fit?: boolean;
};

type NpcSpec = {
  npc: GameState["bumpkin"]["equipped"];
  flipped: boolean;
  /** World px below the box top the NPC is drawn from. */
  nudgeY: number;
};

type AoeItem =
  | "Basic Scarecrow"
  | "Scary Mike"
  | "Laurie the Chuckle Crow"
  | "Queen Cornelia"
  | "Emerald Turtle"
  | "Sir Goldensnout"
  | "Tin Turtle";

const AOE_ITEMS: AoeItem[] = [
  "Basic Scarecrow",
  "Scary Mike",
  "Laurie the Chuckle Crow",
  "Queen Cornelia",
  "Emerald Turtle",
  "Sir Goldensnout",
  "Tin Turtle",
];

/** Moves `object` to straight after `base` in a display list. */
const placeAfter = (
  list: Phaser.GameObjects.GameObject[],
  object: Phaser.GameObjects.GameObject,
  base: Phaser.GameObjects.GameObject,
) => {
  const from = list.indexOf(object);
  if (from < 0 || list.indexOf(base) < 0) return;
  list.splice(from, 1);
  list.splice(list.indexOf(base) + 1, 0, object);
};

const isAoeItem = (name: string): name is AoeItem =>
  (AOE_ITEMS as string[]).includes(name);

/** A pulsing AOE guide [CollectibleCollection.tsx READONLY_COLLECTIBLES]. */
type AoeOverlay = {
  rect: Phaser.GameObjects.Rectangle;
  icon?: Phaser.GameObjects.Image;
  tweens: Phaser.Tweens.Tween[];
  /** The placement whose art the box stacks just above [anchorAoe]. */
  owner?: { name: string; id: string };
  /** The owner's depth (or the lifted selection / ghost depth). */
  depth: number;
};

const SELECTION_ANCHOR = "landscaping-selected";
const OVERLAP_ANCHOR = "landscaping-overlap";

const placeableDimensions = (name: string) => {
  if (name === "Bud" || name === "FarmHand" || name === "Bumpkin") {
    return { width: 1, height: 1 };
  }
  if (name === "Pet") return { width: 2, height: 2 };
  return (
    {
      ...BUILDINGS_DIMENSIONS,
      ...COLLECTIBLES_DIMENSIONS,
      ...ANIMAL_DIMENSIONS,
      ...RESOURCE_DIMENSIONS,
    }[name as BuildingName] ?? { width: 1, height: 1 }
  );
};

/**
 * [MovableComponent isPixelPerfectAllowedFor] collectibles except dirt paths
 * and fences, buildings, buds, pets and the bumpkins. Resources never.
 */
const isPixelPerfectAllowedFor = (name: string) =>
  (name in COLLECTIBLES_DIMENSIONS &&
    name !== "Dirt Path" &&
    name !== "Fence" &&
    name !== "Stone Fence" &&
    name !== "Golden Fence" &&
    name !== "Golden Stone Fence") ||
  name in BUILDINGS_DIMENSIONS ||
  name === "Bud" ||
  name === "Pet" ||
  name === "FarmHand" ||
  name === "Bumpkin";

/** [MovableComponent isFlippable] */
const isFlippable = (name: string) =>
  name in COLLECTIBLES_DIMENSIONS ||
  name === "FarmHand" ||
  name === "Bumpkin" ||
  name === "Bud" ||
  name === "Pet";

/** [MovableComponent] these two warn about what removal destroys. */
const hasRemoveWarning = (name: string) =>
  name === "Kuebiko" || name === "Hungry Caterpillar";

export class LandscapingController {
  private subscriptions: Unsubscribe[] = [];
  /** The landscaping child we listen to; replaced on every entry. */
  private child: { machine: unknown; unsubscribe: () => void } | undefined;
  private refreshQueued = false;
  /** Live clock for the remove gate of shrines [useNow live]. */
  private controlsTimer: Phaser.Time.TimerEvent | undefined;

  private grid: Phaser.GameObjects.Graphics | undefined;
  private aoeOverlays = new Map<string, AoeOverlay>();
  /** Something joined the scene since the boxes were last anchored. */
  private aoeAnchorsDirty = false;
  /** Red tints over items the server refused in the last save. */
  private conflictOverlays: Phaser.GameObjects.Rectangle[] = [];
  private drawnConflicts: unknown;

  /** [Placeable.tsx] the extra dim while a new item is being placed. */
  private placingDim: Phaser.GameObjects.Rectangle | undefined;
  /**
   * [Placeable.tsx pixelPerfect state] the toggle lives on the placing
   * surface, not the ghost: it carries over to the next item.
   */
  private ghostPixelPerfect = false;
  /** The quick-panel grid converter this controller installed, if any. */
  private gridConverter?: ClientToGrid;
  /** [Placeable.tsx hintResetToken] the origin whose "Drag me" was dismissed. */
  private hintDismissedFor: string | undefined;

  private ghost:
    | {
        tint: Phaser.GameObjects.Rectangle;
        art?: Phaser.GameObjects.Image;
        artOffset?: ArtSpec;
        npc?: NPCSprite;
        npcNudgeY?: number;
        name: string;
        id?: string;
        dragging: boolean;
        /** The pointer driving the drag; other fingers are ignored. */
        dragPointer?: Phaser.Input.Pointer;
        /** Pointer offset from the ghost's box origin [react-draggable]. */
        grab?: { x: number; y: number };
        /** Last cell a pointer drag sent, so repeat moves skip the UPDATE. */
        dragKey?: string;
        /** The paint hint goes after the first stroke [paintPlacement]. */
        paintHintDismissed?: boolean;
        /** The brush is over a piece it would erase: a cross marks it. */
        eraseMark?: Phaser.GameObjects.Image;
        /**
         * The cell the brush just painted or erased. The brush shows nothing
         * there (no cross, no preview) until it moves to another cell, so
         * the result reads as done rather than as the next action.
         */
        settledCell?: string;
      }
    | undefined;
  /** Bumped per createGhost; a load that finishes after a newer one bails. */
  private ghostToken = 0;

  /**
   * A brush stroke with a paintable item [paintPlacement]: a tap or drag
   * anywhere on the board paints every free cell it crosses, or, when it
   * starts on a cell that already holds the item, erases instead. Nothing
   * happens until the pointer leaves its first cell or lifts, so a second
   * finger arriving first turns the press into a pinch with nothing painted
   * (and one arriving later stops the stroke where it is).
   */
  private stroke:
    | {
        pointer: Phaser.Input.Pointer;
        start: Coordinates;
        mode?: "paint" | "erase";
        last?: Coordinates;
      }
    | undefined;

  /**
   * A press with a colour picked in the Paint tab: every collectible the
   * pointer passes over is painted once, until it lifts.
   */
  private paintStroke:
    | {
        pointer: Phaser.Input.Pointer;
        painted: Set<string>;
        last: { x: number; y: number };
      }
    | undefined;

  /** The wandering figure hold-to-move is holding still, if any. */
  private heldWanderId: string | undefined;
  private selection:
    | {
        placement: Placement;
        tint: Phaser.GameObjects.Rectangle;
        /** A copy of the live item, shown while it is moved or nudged. */
        snapshot?: DragSnapshot;
        /** [MovableComponent] pixel-perfect nudge mode ("p"), +-8 src px. */
        pixelPerfect: boolean;
        pixelDelta: { x: number; y: number };
        dragging: boolean;
        dragPointer?: Phaser.Input.Pointer;
        /** True once the pointer has actually moved a tile. */
        dragActive?: boolean;
        dragStart: { worldX: number; worldY: number };
        /** Last move a pointer drag applied, so repeat moves skip it. */
        dragKey?: string;
        target: { x: number; y: number };
        colliding: boolean;
        /** Pending keyboard move commit [MovableComponent onStop debounce]. */
        commitTimer?: Phaser.Time.TimerEvent;
        /**
         * Picked up by a hold outside landscaping [HoldToMove]: one drag, no
         * control row, no landscaping machine events, gone on release.
         */
        solo?: boolean;
      }
    | undefined;

  /**
   * Game state minus the selected placement, for its collision checks.
   * Built once per (game state, placement) instead of deep-cloning the
   * whole state on every pointer move.
   */
  private collisionState:
    | { game: GameState; id: string; name: string; state: GameState }
    | undefined;

  /** Placements per game state + surface [placements()]. */
  private placementCache:
    | { game: GameState; location: PlaceableLocation; list: Placement[] }
    | undefined;

  /** In-world flip / pixel-perfect / remove discs + nudge arrows. */
  private selectionControls: SelectionControls | undefined;

  /**
   * A touch press that may become a tap [MovableComponent on mobile: the
   * select / picker / BLUR happen on the tap's compat mousedown, after
   * release, and never for a pan or a pinch].
   */
  private pendingTap:
    | { pointer: Phaser.Input.Pointer; multi: boolean }
    | undefined;
  /** [HomeBumpkins.tsx onClick] a press on a home-row NPC, acted on release. */
  private pendingHomeRow:
    | { pointer: Phaser.Input.Pointer; select: HomeRowSelect }
    | undefined;
  /** A press that opened the overlap picker holds the camera still. */
  private overlapPress = false;
  private overlapTimer: ReturnType<typeof setTimeout> | undefined;

  private last: LandscapingSnapshot = {
    active: false,
    removalMode: false,
    coordinates: { x: 0, y: 0 },
    collisionDetected: true,
    placing: false,
  };

  private detachInput: (() => void) | undefined;
  private holdToMove: HoldToMove | undefined;

  constructor(
    private readonly scene: FarmScene,
    private readonly bridge: GameBridge,
  ) {}

  mount() {
    this.selectionControls = new SelectionControls(
      this.scene,
      this.selectionControlHandlers(),
    );
    SelectionControls.queueAssets(this.scene);
    queueImage(this.scene, SUNNYSIDE.icons.lightning);
    queueImage(this.scene, SUNNYSIDE.icons.cancel);
    AOE_ITEMS.forEach((name) =>
      queueImage(this.scene, ITEM_DETAILS[name].image),
    );
    void runLoader(this.scene);

    // Driven by the machines, not a poll [P3-065]: the parent's transitions
    // (entering/leaving, game state) and the landscaping child's own
    // context, which changes without the parent's snapshot changing. The
    // DOM does the equivalent with useSelector over both.
    this.subscriptions.push(
      this.bridge.subscribe(
        (state: MachineState) => state,
        () => {
          this.watchChild();
          this.scheduleRefresh();
        },
      ),
      this.bridge.overlapMenu.subscribe((request) => {
        // [P4-082] the picker's anchor goes with it.
        if (!request) this.bridge.anchors.removeAnchor(OVERLAP_ANCHOR);
      }),
    );
    this.watchChild();
    this.watchAoeAnchors();
    this.attachInput();
    this.holdToMove = new HoldToMove(this.scene, {
      targetAt: (pointer) => this.holdTargetAt(pointer),
    });
    this.refresh();
  }

  /**
   * The item a press outside landscaping may pick up [HoldToMove]: on the
   * player's own farm or home, with nothing else in charge of the press.
   */
  private holdTargetAt(pointer: Phaser.Input.Pointer): HoldTarget | undefined {
    if (this.last.active || this.selection || this.ghost) return undefined;
    if (this.scene.visitingActive) return undefined;
    if (!isPlacementSurface(this.scene.location)) return undefined;
    const placement = this.hitTest(pointer.worldX, pointer.worldY, {
      drawn: true,
    });
    // Crop plots are moved in landscaping: a hold on a plot is the plot
    // sweep's (drag to harvest or plant in bulk).
    if (!placement || placement.name === "Crop Plot") return undefined;
    return {
      // gridRectToWorld already shifts it by its saved pixel offset.
      bounds: gridRectToWorld(placement.coordinates, placement.dims),
      lift: (held) => {
        const wanderId = wanderIdOf(placement);
        if (wanderId === undefined) {
          this.liftSolo(placement, held);
          return;
        }
        // A wandering Bumpkin or farm hand may have walked on during the
        // hold, or gone home: lift its saved placement from where it stands
        // now, not from where the press caught it.
        const saved = this.placements().find(
          (item) => item.name === placement.name && item.id === placement.id,
        );
        if (!saved) return;
        // Away from home it's drawn with no pixel offset, so it's lifted
        // and dropped with none.
        const tile = holdFarmHandStill(this.scene, wanderId);
        this.liftSolo(
          tile
            ? {
                ...saved,
                coordinates: {
                  ...saved.coordinates,
                  oX: undefined,
                  oY: undefined,
                  ...tile,
                },
              }
            : saved,
          held,
        );
        // It stands still while it's selected [clearSelection lets go].
        if (!tile) return;
        if (this.selection?.solo) this.heldWanderId = wanderId;
        else releaseFarmHand(this.scene, wanderId);
      },
    };
  }

  /** The hold filled: pick the item up and let the press drag it. */
  private liftSolo(placement: Placement, pointer: Phaser.Input.Pointer) {
    if (this.last.active || this.selection || !pointer.isDown) return;
    this.select(placement, { solo: true });
    // The release is the drop, not a tap on the item [core/clickable.ts].
    this.scene.farmCamera.pressClaimed = true;
    this.bridge.hover.set(null);
    this.armSelectionDrag(pointer);
    this.showPreview();
  }

  /** Follow the current landscaping child machine (a new one per entry). */
  private watchChild() {
    const child = this.bridge.landscaping.get();
    if (this.child?.machine === child) return;
    this.child?.unsubscribe();
    this.child = undefined;
    if (!child) return;
    const subscription = child.subscribe(() => this.scheduleRefresh());
    this.child = {
      machine: child,
      unsubscribe: () => subscription.unsubscribe(),
    };
    this.scheduleRefresh();
  }

  /**
   * Refresh after the transition that triggered it has finished: a
   * machine's listeners run inside its send, and several of the refresh's
   * own steps send events back.
   */
  private scheduleRefresh() {
    if (this.refreshQueued) return;
    this.refreshQueued = true;
    queueMicrotask(() => {
      this.refreshQueued = false;
      if (!this.selectionControls) return; // destroyed
      this.refresh();
    });
  }

  private snapshot(): LandscapingSnapshot {
    const machine = this.bridge.select((state: MachineState) => state);
    const active = machine.matches("landscaping");
    const child = this.bridge.landscaping.get();
    const childState = child?.getSnapshot();
    const context = childState?.context;
    return {
      active,
      removalMode: !!context?.removalMode,
      placeableName: context?.placeable?.name,
      placeableId: context?.placeable?.id,
      coordinates: context?.coordinates ?? { x: 0, y: 0 },
      collisionDetected: context?.collisionDetected ?? true,
      origin: context?.origin,
      moving: context?.moving,
      placing: !!childState?.matches({ editing: "placing" }),
    };
  }

  private refresh() {
    const snapshot = this.snapshot();
    const previous = this.last;
    this.last = snapshot;

    // Drive the flag from the snapshot on EVERY pass, not just on the edge.
    // It gates every makeClickable handler, so if it ever desynchronises from
    // the machine (a throw mid-refresh used to be enough) the whole farm goes
    // click-dead while still panning, with no way back. Cheap, and self-heals.
    this.scene.landscapingActive = snapshot.active;
    setProgressBarsConfined(this.scene, snapshot.active);
    if (!snapshot.active && !previous.active) return;
    this.syncConflictOverlays(snapshot.active);

    if (snapshot.active !== previous.active) {
      if (snapshot.active) {
        this.showChrome();
        // Camera-based grid conversion for the React quick panel.
        this.gridConverter = (clientX, clientY) => {
          const world = this.worldFromClient(clientX, clientY);
          // [LandscapingQuickPanel.tsx] round the offset from the land
          // centre: the nearest grid intersection becomes the item's
          // top-left corner.
          return {
            gridX: Math.round(world.worldX / WORLD_TILE),
            gridY: Math.round(-world.worldY / WORLD_TILE),
          };
        };
        setClientToGridOverride(this.gridConverter);
      } else {
        this.releaseGridConverter();
        this.hideChrome();
      }
    }
    if (
      snapshot.active &&
      snapshot.removalMode !== previous.removalMode &&
      this.grid
    ) {
      this.drawGrid(snapshot.removalMode);
    }

    // Selection lifecycle [MovableComponent]: clear visuals when the
    // machine's moving item changes or landscaping exits — committing any
    // pixel nudge first, as the deselect effect does.
    if (
      this.selection &&
      (!snapshot.active ||
        snapshot.moving?.id !== this.selection.placement.id ||
        snapshot.moving?.name !== this.selection.placement.name)
    ) {
      // Once landscaping has exited there is nothing to commit to (the DOM
      // unmounts the item before its deselect effect could run).
      this.clearSelection({ commit: snapshot.active });
    }

    // [MovableComponent] whatever the machine starts moving is the selected
    // item. The engine's own clicks select as they send MOVE; this picks up
    // a MOVE sent from the DOM (the overlap menu's row pick).
    if (
      snapshot.active &&
      !this.selection &&
      snapshot.moving &&
      (snapshot.moving.id !== previous.moving?.id ||
        snapshot.moving.name !== previous.moving?.name)
    ) {
      const { id, name } = snapshot.moving;
      const placement = this.placements().find(
        (candidate) => candidate.id === id && candidate.name === name,
      );
      if (placement) this.select(placement);
    }

    this.rebaseSelection();
    // The in-world control row reads live state (flip flag, nudge headroom).
    this.syncSelectionControls();
    this.syncAoeOverlays();

    // Ghost lifecycle.
    if (!snapshot.active || !snapshot.placeableName) {
      this.destroyGhost();
      return;
    }
    if (
      !this.ghost ||
      this.ghost.name !== snapshot.placeableName ||
      previous.placeableId !== snapshot.placeableId
    ) {
      void this.createGhost(snapshot);
      return;
    }
    this.positionGhost(snapshot);
  }

  /**
   * [P2-144] the selected item moved or vanished under us (a saved layout
   * applied, an undo): follow it, or let it go, instead of keeping a tint
   * and a key handler on its old cell.
   */
  private rebaseSelection() {
    const selection = this.selection;
    if (!selection || selection.dragging || selection.commitTimer) return;
    const live = this.placements().find(
      (candidate) =>
        candidate.id === selection.placement.id &&
        candidate.name === selection.placement.name,
    );
    if (!live) {
      this.clearSelection({ commit: false });
      this.bridge.landscaping.send({ type: "BLUR" });
      return;
    }
    const saved = selection.placement.coordinates;
    const now = live.coordinates;
    if (
      saved.x === now.x &&
      saved.y === now.y &&
      (saved.oX ?? 0) === (now.oX ?? 0) &&
      (saved.oY ?? 0) === (now.oY ?? 0)
    ) {
      return;
    }
    selection.placement = live;
    // [MovableComponent useLayoutEffect] new saved coordinates zero the
    // in-session nudge.
    selection.pixelDelta = { x: 0, y: 0 };
    this.hidePreview();
    this.setTarget(now.x, now.y);
    this.publishControls();
  }

  // ----- mode chrome -------------------------------------------------------

  private showChrome() {
    // [Land.tsx] the grid is the board's background image, under every
    // entity.
    this.grid = markPhotoUi(
      this.scene.add.graphics().setDepth(DEPTHS.ENTITY_BASE - 2999),
    );
    this.drawGrid(this.last.removalMode);
    // [LandscapingGrid.tsx transition-opacity] the grid fades in.
    this.grid.setAlpha(0);
    this.scene.tweens.add({
      targets: this.grid,
      alpha: 1,
      duration: CHROME_FADE_MS,
      ease: CHROME_FADE_EASE,
    });
    // [Land.tsx] the black `-z-10` overlay sits under the ocean div's own
    // background (that div is positioned without a z-index, so it is no
    // stacking context): the farm itself never dims. Only placing does
    // [Placeable.tsx bg-overlay, createGhost].
    this.controlsTimer = this.scene.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => this.syncSelectionControls(),
    });
  }

  /**
   * Something was just set down: a low puff of dust along its base, so a
   * drop reads as landing rather than teleporting [core/juice.ts].
   */
  private thud(
    coordinates: { x: number; y: number },
    dims: { width: number; height: number },
  ) {
    if (!this.bridge.ui.get().showAnimations) return;
    const box = gridRectToWorld(coordinates, dims);
    burst(this.scene, {
      x: box.x + box.width / 2,
      y: box.y + box.height - 1,
      material: "soil",
      depth: DEPTHS.ALWAYS_ON_TOP + 95,
      count: Math.min(12, 5 + dims.width * 2),
      spread: box.width / 2 + 4,
      lift: 5,
      durationMs: 360,
    });
  }

  /**
   * [MovableComponent isConflicting] items the server refused in the last
   * landscaping save stay tinted red until the player edits again.
   */
  private syncConflictOverlays(active: boolean) {
    const conflicts = active
      ? this.bridge.select((state) => state.context.arrangementConflicts)
      : undefined;
    // The machine replaces the array when it changes; nothing to do otherwise.
    if (conflicts === this.drawnConflicts) return;
    this.drawnConflicts = conflicts;
    this.conflictOverlays.forEach((overlay) => overlay.destroy());
    this.conflictOverlays = [];
    if (!conflicts?.length) return;

    const placements = this.placements();
    for (const conflict of conflicts) {
      const placement = placements.find(
        (candidate) =>
          candidate.id === conflict.id && candidate.name === conflict.name,
      );
      if (!placement) continue;
      const box = gridRectToWorld(placement.coordinates, placement.dims);
      this.conflictOverlays.push(
        markPhotoUi(
          this.scene.add
            .rectangle(
              box.x,
              box.y,
              box.width,
              box.height,
              SELECT_BAD,
              SELECT_BAD_ALPHA,
            )
            .setOrigin(0, 0)
            .setDepth(selectionTintDepth(box.y)),
        ),
      );
    }
  }

  // ----- AOE guides --------------------------------------------------------

  /**
   * [CollectibleCollection.tsx READONLY_COLLECTIBLES] the pulsing blue AOE
   * box each AOE collectible draws while landscaping — the scarecrows from
   * the same getAOEExtent the gameplay gate uses, the turtles, Sir
   * Goldensnout and Queen Cornelia from their fixed footprints. It is part
   * of the item, so it follows a drag and goes when the item does, and the
   * placement ghost of one carries it too [Placeable.tsx].
   */
  private syncAoeOverlays() {
    const wanted = new Map<
      string,
      {
        name: AoeItem;
        box: WorldRect;
        flipped: boolean;
        depth: number;
        /** The placement whose art the box stacks just above. */
        owner?: { name: string; id: string };
      }
    >();
    if (this.last.active) {
      const game = this.game();
      const collectibles = collectiblesAt(game, this.location);
      for (const name of AOE_ITEMS) {
        for (const item of collectibles[name as CollectibleName] ?? []) {
          if (!item.coordinates) continue;
          const dims = placeableDimensions(name);
          const selected =
            this.selection?.placement.id === item.id &&
            this.selection.placement.name === name;
          const target = selected ? this.selection!.target : item.coordinates;
          const delta = selected ? this.selection!.pixelDelta : { x: 0, y: 0 };
          const base = gridRectToWorld(target, dims);
          // MapPlacement shifts the whole item (AOE included) by oX/oY.
          const box = {
            ...base,
            x: base.x + (item.coordinates.oX ?? 0) + delta.x,
            y: base.y - (item.coordinates.oY ?? 0) - delta.y,
          };
          wanted.set(`${name}#${item.id}`, {
            name,
            box,
            flipped: !!item.flipped,
            // [P4-086] the box is z-50 inside the item's own stacking
            // context: over the item's art, under every item that paints
            // after it — including later items on the same row. So it takes
            // the item's depth and sits right after its art in the display
            // list (anchorAoe). A selected item is lifted over everything
            // [MovableComponent zIndex 10000].
            depth: selected
              ? DEPTHS.ALWAYS_ON_TOP + 100
              : collectibleDepth({
                  name: name as CollectibleName,
                  box: base,
                  order: 0,
                  location: this.location,
                  landscaping: true,
                }),
            owner: selected ? undefined : { name, id: item.id },
          });
        }
      }
    }
    if (this.ghost && isAoeItem(this.ghost.name)) {
      const { coordinates } = this.last;
      const dims = placeableDimensions(this.ghost.name);
      wanted.set("ghost", {
        name: this.ghost.name,
        box: gridRectToWorld(coordinates, dims),
        flipped: false,
        depth: DEPTHS.ALWAYS_ON_TOP + 104,
      });
    }

    for (const [key, overlay] of this.aoeOverlays) {
      if (wanted.has(key)) continue;
      this.destroyAoe(overlay);
      this.aoeOverlays.delete(key);
    }
    const skills = this.game().bumpkin?.skills ?? {};
    for (const [key, spec] of wanted) {
      const area = this.aoeArea(spec.name, spec.box, skills, spec.flipped);
      let overlay = this.aoeOverlays.get(key);
      if (!overlay) {
        overlay = this.createAoe();
        this.aoeOverlays.set(key, overlay);
      }
      if (
        overlay.rect.width !== area.width ||
        overlay.rect.height !== area.height
      ) {
        overlay.rect.setSize(area.width, area.height);
      }
      overlay.rect.setPosition(area.x, area.y);
      overlay.owner = spec.owner;
      overlay.depth = spec.depth;
      this.stackAoe(overlay);
      if (
        !overlay.icon &&
        this.scene.textures.exists(SUNNYSIDE.icons.lightning)
      ) {
        const icon = this.scene.add
          .image(0, 0, SUNNYSIDE.icons.lightning)
          .setOrigin(0.5, 0.5);
        icon.setScale(10 / icon.width);
        icon.setData("restScale", icon.scaleX);
        overlay.icon = icon;
        this.pulseAoeIcon(overlay);
      }
      if (overlay.icon) {
        // Centred on the DOM's 10px-wide img (the pulse scales about it).
        const restHeight =
          overlay.icon.height * (overlay.icon.getData("restScale") as number);
        overlay.icon.setPosition(area.iconX + 5, area.iconY + restHeight / 2);
        this.stackAoe(overlay);
      }
    }
  }

  /** Box (and its icon) at the owner's depth, right after the owner's art. */
  private stackAoe(overlay: AoeOverlay) {
    overlay.rect.setDepth(overlay.depth);
    const anchored = overlay.owner && this.anchorAoe(overlay, overlay.owner);
    // No art found at the item's depth: just over the item's row instead.
    if (overlay.owner && !anchored)
      overlay.rect.setDepth(overlay.depth + 0.0005);
    if (overlay.icon) {
      overlay.icon.setDepth(overlay.rect.depth);
      placeAfter(this.scene.children.list, overlay.icon, overlay.rect);
    }
  }

  /**
   * An owner's art made after its box was anchored (a READONLY landscaping
   * image whose texture loads late, art rebuilt on a mode switch) joins the
   * display list at the end, after the box, so the box would paint under
   * it. Re-anchor every box before a frame renders whenever anything was
   * added to the scene.
   */
  private watchAoeAnchors() {
    const events = this.scene.events;
    const onAdded = () => {
      this.aoeAnchorsDirty = true;
    };
    const onPreRender = () => {
      if (!this.aoeAnchorsDirty) return;
      this.aoeAnchorsDirty = false;
      this.aoeOverlays.forEach((overlay) => {
        if (overlay.owner) this.stackAoe(overlay);
      });
    };
    events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
    events.on(Phaser.Scenes.Events.PRE_RENDER, onPreRender);
    this.subscriptions.push(() => {
      events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
      events.off(Phaser.Scenes.Events.PRE_RENDER, onPreRender);
    });
  }

  /**
   * Puts the box right after the owner's art at the owner's depth, so the
   * stable depth sort keeps it over the owner and under same-row items
   * drawn after it (the DOM's sibling order). False if no art is found.
   */
  private anchorAoe(overlay: AoeOverlay, owner: { name: string; id: string }) {
    const list = this.scene.children;
    const depth = overlay.rect.depth;
    let anchor: Phaser.GameObjects.GameObject | undefined;
    let anchorIndex = -1;
    for (const object of movableArtObjects(this.scene, owner.name, owner.id)) {
      const candidate = object as Phaser.GameObjects.GameObject &
        Partial<Phaser.GameObjects.Components.Depth>;
      if (candidate.depth !== depth) continue;
      const index = list.getIndex(candidate);
      if (index > anchorIndex) {
        anchor = candidate;
        anchorIndex = index;
      }
    }
    if (!anchor) return false;
    placeAfter(list.list, overlay.rect, anchor);
    return true;
  }

  private createAoe(): AoeOverlay {
    const rect = this.scene.add
      .rectangle(0, 0, 16, 16, AOE_FILL, AOE_FILL_ALPHA)
      .setOrigin(0, 0);
    markPhotoUi(rect);
    // [animate-pulse] opacity 1 -> .5 -> 1 over 2s, cubic-bezier(.4,0,.6,1).
    const pulse = this.scene.tweens.add({
      targets: rect,
      alpha: 0.5,
      duration: 1000,
      ease: "Sine.easeInOut",
      yoyo: true,
      repeat: -1,
    });
    return { rect, tweens: [pulse], depth: 0 };
  }

  /** The lightning icon: opacity-50 under the box's pulse, animate-pulsate. */
  private pulseAoeIcon(overlay: AoeOverlay) {
    const icon = overlay.icon;
    if (!icon) return;
    const rest = icon.getData("restScale") as number;
    icon.setAlpha(0.5);
    overlay.tweens.push(
      this.scene.tweens.add({
        targets: icon,
        alpha: 0.25,
        duration: 1000,
        ease: "Sine.easeInOut",
        yoyo: true,
        repeat: -1,
      }),
      this.scene.tweens.add({
        targets: icon,
        scale: rest * 1.1,
        duration: 500,
        ease: "Sine.easeInOut",
        yoyo: true,
        repeat: -1,
      }),
    );
  }

  private destroyAoe(overlay: AoeOverlay) {
    overlay.tweens.forEach((tween) => tween.remove());
    overlay.rect.destroy();
    overlay.icon?.destroy();
  }

  /**
   * Height the DOM draws an AOE item's image at a given width (the wrapper
   * that positions the box takes it), from the loaded texture.
   */
  private displayedHeight(name: AoeItem, width: number, fallback: number) {
    const url = ITEM_DETAILS[name].image;
    if (!this.scene.textures.exists(url)) return fallback;
    const frame = this.scene.textures.getFrame(url);
    return (frame.height * width) / frame.width;
  }

  /**
   * The AOE box (world px) and its icon's top-left, from each item's
   * READONLY wrapper geometry. A flipped item mirrors its whole box.
   */
  private aoeArea(
    name: AoeItem,
    box: WorldRect,
    skills: GameState["bumpkin"]["skills"],
    flipped: boolean,
  ) {
    let x: number;
    let y: number;
    let width: number;
    let height: number;
    let iconLeft: number | undefined;
    let iconTop: number | undefined;
    if (
      name === "Basic Scarecrow" ||
      name === "Scary Mike" ||
      name === "Laurie the Chuckle Crow"
    ) {
      // [ScarecrowAOEOverlay] wrapper `absolute bottom-0` (22 wide at right
      // -3, Laurie 25 at right -5); box at left -13 - (xLeft-1)*16, top
      // `top` below the wrapper's top edge.
      const wrapperWidth = name === "Laurie the Chuckle Crow" ? 25 : 22;
      const wrapperRight = name === "Laurie the Chuckle Crow" ? -5 : -3;
      const top =
        name === "Basic Scarecrow" ? 31 : name === "Scary Mike" ? 29 : 27;
      const wrapperLeft = box.width - wrapperRight - wrapperWidth;
      const wrapperTop =
        box.height - this.displayedHeight(name, wrapperWidth, top - 16);
      const extent = getAOEExtent(name, skills);
      width = (extent.xLeft + extent.xRight + 1) * WORLD_TILE;
      height = extent.depth * WORLD_TILE;
      x = wrapperLeft - 13 - (extent.xLeft - 1) * WORLD_TILE;
      y = wrapperTop + top;
    } else if (name === "Queen Cornelia") {
      // 16-wide wrapper at bottom 0; box 3x4 tiles at left -16, top -16.
      const wrapperTop = box.height - this.displayedHeight(name, 16, 32);
      width = 3 * WORLD_TILE;
      height = 4 * WORLD_TILE;
      x = -16;
      y = wrapperTop - 16;
      iconLeft = 19;
      iconTop = 24;
    } else {
      // Turtles and Sir Goldensnout: a wrapper at left -3 / top -5 (Tin
      // Turtle -4) and the box at left -13 / top -11 (-12) inside it.
      x = -16;
      y = -16;
      const tiles = name === "Sir Goldensnout" ? 4 : 3;
      width = tiles * WORLD_TILE;
      height = tiles * WORLD_TILE;
      iconLeft = name === "Sir Goldensnout" ? 27 : 19;
      iconTop = name === "Sir Goldensnout" ? 24 : 17;
    }
    if (flipped) x = box.width - x - width;
    const iconX = iconLeft ?? (width - 10) / 2;
    const iconY = iconTop ?? (height - 10) / 2;
    return {
      x: box.x + x,
      y: box.y + y,
      width,
      height,
      iconX: box.x + x + (flipped ? width - iconX - 10 : iconX),
      iconY: box.y + y + iconY,
    };
  }

  /**
   * Where the landscaping grid is drawn: the farm's gameboard, or the
   * interior's placeable area [Home.tsx walls inset, PetHouseInside.tsx
   * bounds, LandscapingGrid.tsx inset-0 over the interior canvas].
   */
  private gridRect(): { x: number; y: number; width: number; height: number } {
    const game = this.bridge.select((state) => state.context.state);
    switch (this.location) {
      case "home": {
        const bounds = HOME_BOUNDS[game.island.type];
        const room = interiorRoomRect("home", game.island.type, 1);
        if (!room) break;
        // [Home.tsx] the DOM gives the grid bounds.height tiles of width and
        // bounds.width of height.
        return {
          x: room.x + HOME_WALL_OFFSET.x,
          y: room.y + HOME_WALL_OFFSET.y,
          width: bounds.height * WORLD_TILE,
          height: bounds.width * WORLD_TILE,
        };
      }
      case "petHouse": {
        const bounds = PET_HOUSE_BOUNDS[game.petHouse?.level ?? 1];
        if (!bounds) break;
        return {
          x: bounds.x * WORLD_TILE,
          y: -(bounds.y + bounds.height) * WORLD_TILE,
          width: bounds.width * WORLD_TILE,
          height: bounds.height * WORLD_TILE,
        };
      }
      case "interior":
      case "level_one": {
        const width = INTERIOR_CANVAS.width * WORLD_TILE;
        const height = INTERIOR_CANVAS.height * WORLD_TILE;
        return { x: -width / 2, y: -height / 2, width, height };
      }
    }
    // [Land.tsx] the farm grid div is w-full h-full of the land image's
    // wrapper, so it covers the land image only (not the ocean around it).
    const expansions = game.inventory["Basic Land"]?.toNumber() ?? 3;
    const land = getLandImage(game.island, expansions, game.season.season);
    if (this.scene.textures.exists(land)) {
      const { width, height } = this.scene.textures.getFrame(land);
      return { x: -width / 2, y: -height / 2, width, height };
    }
    return getGameboardWorldBounds(expansions);
  }

  private drawGrid(removal: boolean) {
    if (!this.grid) return;
    const bounds = this.gridRect();
    // [LandscapingGrid.tsx] the CSS gradient draws each cell's left and top
    // line, clipped to the grid's box, so there is no closing right/bottom
    // line. The farm pins a line to the centre (MapPlacement's 0,0)
    // [Land.tsx backgroundPosition], so its lines sit on multiples of 16.
    const farm = this.location === "farm";
    const startX = farm
      ? Math.ceil(bounds.x / WORLD_TILE) * WORLD_TILE
      : bounds.x;
    const startY = farm
      ? Math.ceil(bounds.y / WORLD_TILE) * WORLD_TILE
      : bounds.y;
    const right = bounds.x + bounds.width;
    const bottom = bounds.y + bounds.height;
    this.grid.clear();
    this.grid.lineStyle(
      1 / 2.625,
      removal ? GRID_LINE_REMOVAL : GRID_LINE_DEFAULT,
      removal ? GRID_LINE_REMOVAL_ALPHA : GRID_LINE_DEFAULT_ALPHA,
    );
    // Lines on tile boundaries (tile edges land on multiples of 16).
    for (let x = startX; x < right; x += WORLD_TILE) {
      this.grid.lineBetween(x, bounds.y, x, bottom);
    }
    for (let y = startY; y < bottom; y += WORLD_TILE) {
      this.grid.lineBetween(bounds.x, y, right, y);
    }
  }

  private hideChrome() {
    this.controlsTimer?.remove();
    this.controlsTimer = undefined;
    this.aoeOverlays.forEach((overlay) => this.destroyAoe(overlay));
    this.aoeOverlays.clear();
    this.conflictOverlays.forEach((overlay) => overlay.destroy());
    this.conflictOverlays = [];
    this.drawnConflicts = undefined;
    // [transition-opacity] the grid fades out before it goes.
    const grid = this.grid;
    this.grid = undefined;
    if (grid) {
      this.scene.tweens.killTweensOf(grid);
      this.scene.tweens.add({
        targets: grid,
        alpha: 0,
        duration: CHROME_FADE_MS,
        ease: CHROME_FADE_EASE,
        onComplete: () => grid.destroy(),
      });
    }
    this.closeOverlapMenu();
    this.destroyGhost();
  }

  /** [P4-083] the picker dies with landscaping, as the DOM's did. */
  private closeOverlapMenu() {
    if (this.overlapTimer !== undefined) clearTimeout(this.overlapTimer);
    this.overlapTimer = undefined;
    if (this.bridge.overlapMenu.get()) this.bridge.overlapMenu.set(null);
    this.bridge.anchors.removeAnchor(OVERLAP_ANCHOR);
  }

  // ----- ghost -------------------------------------------------------------

  private game(): GameState {
    return this.bridge.select((state) => state.context.state);
  }

  /**
   * [Placeable.tsx PLACEABLES] what the ghost of a new placement shows: the
   * READONLY art of resources, buildings and collectibles, the biome's dirt
   * path, and the real bud, pet, farm hand or bumpkin.
   */
  private ghostArt(name: string, id?: string): ArtSpec | NpcSpec | null {
    const game = this.game();

    if (name === "Bumpkin") {
      return {
        npc: game.bumpkin.equipped,
        flipped: !!game.bumpkin.flipped,
        nudgeY: BUMPKIN_Y_NUDGE,
      };
    }
    if (name === "FarmHand") {
      const hand = id ? game.farmHands.bumpkins?.[id] : undefined;
      if (!hand) return null;
      return { npc: hand.equipped, flipped: !!hand.flipped, nudgeY: 0 };
    }
    if (name === "Bud" && id !== undefined) {
      const bud = game.buds?.[Number(id)];
      // [Bud.tsx] 32 wide at -translate-x-1/4, top -16 (+1.52 Retreat).
      return {
        texture: getBudImage(Number(id)),
        width: 32,
        left: -8,
        top: -16 + (bud?.type === "Retreat" ? 4 / PIXEL_SCALE : 0),
        fit: true,
      };
    }
    if (name === "Pet" && id !== undefined) {
      // [LandPetNFT.tsx] the 44px pet centred in its 2x2 box, bottom -8 CSS px.
      return {
        texture: getPetImage("happy", Number(id)),
        width: PET_NFT_FRAME,
        left: (2 * WORLD_TILE - PET_NFT_FRAME) / 2,
        bottom: -8 / PIXEL_SCALE,
        fit: true,
      };
    }
    // Brush pieces preview as the piece itself, one tile from the box top
    // like the renderers draw them [DirtLayer, CollectibleRenderer tile
    // art], not the larger shop icon or the 22px path sprite.
    const pieceArt =
      name === "Dirt Path"
        ? getDirtImage(
            { 0: { 0: "Dirt Path" } },
            0,
            0,
            getCurrentBiome(game.island),
          )
        : standaloneTileArt(name);
    if (pieceArt) {
      return {
        texture: pieceArt,
        width: WORLD_TILE,
        left: 0,
        top: 0,
        fit: true,
      };
    }

    // Resources use the DOM's READONLY art + offsets [Resource.tsx].
    const resourceArt = readonlyResourceArt(name, game, game.season.season);
    if (resourceArt) return resourceArt;
    if (name in BUILDINGS_DIMENSIONS) {
      const ctx: BuildingArtContext = {
        biome: getCurrentBiome(game.island),
        season: game.season.season,
        henHouseLevel: game.henHouse.level,
        barnLevel: game.barn.level,
        pigpenLevel: game.pigpen.level,
        // [WaterWell.tsx:32] mid-upgrade it still shows the old level.
        waterWellLevel: displayedWaterWellLevel(game.waterWell, Date.now()),
        petHouseLevel: game.petHouse.level ?? 1,
        agingShedLevel: game.agingShed.level,
      };
      const art = landscapingBuildingArt(name as BuildingName, ctx);
      if (art) {
        // Same placement as BuildingRenderer: centred on the width the DOM
        // displays (after its max-width clamp), with the art's own offsets.
        return {
          texture: art.texture,
          width: displayedArtWidth(
            art,
            placeableDimensions(name).width * WORLD_TILE,
          ),
          left: art.left,
          ...(art.top !== undefined
            ? { top: art.top }
            : { bottom: art.bottom }),
        };
      }
    }
    const staticSpec =
      READONLY_COLLECTIBLE_SPECS[name as CollectibleName] ??
      STATIC_COLLECTIBLES[name as CollectibleName];
    if (staticSpec) {
      // Carry the FULL spec so the preview sits exactly where the renderer
      // will draw the real item. `centeredIn` / `centered` fold into `left`.
      const left =
        staticSpec.centeredIn !== undefined
          ? (staticSpec.left ?? 0) +
            (staticSpec.centeredIn - staticSpec.width) / 2
          : staticSpec.centered
            ? (placeableDimensions(name).width * WORLD_TILE -
                staticSpec.width) /
              2
            : staticSpec.left;
      return {
        texture: staticSpec.art ?? ITEM_DETAILS[name as CollectibleName].image,
        width: staticSpec.width,
        left,
        right: staticSpec.right,
        top: staticSpec.top,
        bottom: staticSpec.bottom,
      };
    }
    const details = ITEM_DETAILS[name as CollectibleName];
    if (details?.image) {
      const dims = placeableDimensions(name);
      return { texture: details.image, width: dims.width * WORLD_TILE };
    }
    return null;
  }

  private async createGhost(snapshot: LandscapingSnapshot) {
    this.destroyGhost();
    const token = ++this.ghostToken;
    const name = snapshot.placeableName!;
    const id = snapshot.placeableId;
    const dims = placeableDimensions(name);

    const tint = this.scene.add
      .rectangle(
        0,
        0,
        dims.width * WORLD_TILE,
        dims.height * WORLD_TILE,
        GHOST_OK,
        GHOST_ALPHA,
      )
      .setOrigin(0, 0)
      .setDepth(GHOST_TINT_DEPTH);
    markPhotoUi(tint);

    this.ghost = {
      tint,
      name,
      id,
      dragging: false,
    };
    this.showPlacingDim();

    // Seed the ghost at once [Placeable.tsx getInitialCoordinates + detect],
    // independent of any art: at the machine's origin when it has one
    // (multi-place), otherwise at the camera-centre cell, and re-check
    // collision either way, since an origin can be left over from an
    // earlier session. A quick-panel drag is already streaming its UPDATEs.
    const child = this.bridge.landscaping.get();
    const draggingAlready = !!child
      ?.getSnapshot()
      ?.matches({ editing: "dragging" });
    if (!draggingAlready) {
      if (snapshot.origin) {
        this.sendUpdate(snapshot.origin.x, snapshot.origin.y);
      } else {
        const camera = this.scene.cameras.main;
        const midX = camera.scrollX + camera.width / 2;
        const midY = camera.scrollY + camera.height / 2;
        this.sendUpdate(
          Math.round(midX / WORLD_TILE),
          Math.round(-midY / WORLD_TILE),
        );
      }
    }
    this.positionGhost(this.last);
    this.syncAoeOverlays();

    const art = this.ghostArt(name, id);
    if (!art) return;
    if ("npc" in art) {
      const npc = new NPCSprite(this.scene, {
        parts: art.npc,
        x: 0,
        y: art.nudgeY,
        flipX: art.flipped,
        depth: GHOST_ART_DEPTH,
        manuallyPlaced: true,
      });
      this.ghost.npc = npc;
      this.ghost.npcNudgeY = art.nudgeY;
      this.positionGhost(this.last);
      await npc.create();
      if (token !== this.ghostToken) return;
      this.positionGhost(this.last);
      return;
    }

    queueArt(this.scene, art.texture);
    await runLoader(this.scene);
    // Animated art loads as a strip — the ghost is a still preview, so it
    // shows frame 0 (a spritesheet's base texture is the whole strip).
    const ghostTexture = artTexture(art.texture);
    // A newer ghost (or none) took over while the loader ran.
    if (
      token !== this.ghostToken ||
      !this.ghost ||
      !this.scene.textures.exists(ghostTexture)
    ) {
      return;
    }
    const image = this.scene.add
      .image(0, 0, ghostTexture, 0)
      .setOrigin(0, 1)
      .setDepth(GHOST_ART_DEPTH);
    // Native pixels, exactly like the renderer will draw it — a scaled
    // preview lands "a pixel off" the moment the real art appears. NFT art
    // is the exception: its renderers scale it to the DOM width too.
    if (art.fit) image.setScale(art.width / image.frame.width);
    else image.setScale(1);
    // [Placeable.tsx img-highlight] the ghost wears the white rim.
    applyHoverGlow(this.scene, image);
    this.ghost.art = image;
    this.ghost.artOffset = art;
    this.positionGhost(this.last);
  }

  private positionGhost(snapshot: LandscapingSnapshot) {
    if (!this.ghost) return;
    const { coordinates, collisionDetected } = snapshot;
    const dims = placeableDimensions(this.ghost.name);
    const worldX = coordinates.x * WORLD_TILE;
    const worldY = -coordinates.y * WORLD_TILE;

    // A brush over a piece it would erase shows that piece with a cross on
    // it, instead of the art it would paint. No wash: red means "can't
    // place here", which erasing is not.
    // Not mid paint stroke, where it would flash on every piece just laid.
    const erasing =
      this.isPaintGhost() &&
      this.stroke?.mode !== "paint" &&
      !!this.paintedAt({ x: coordinates.x, y: coordinates.y });
    // On the cell it just changed the brush steps aside: the placed piece
    // (or the bare ground) shows as it is, with no cross or preview on it.
    const cell = `${coordinates.x},${coordinates.y}`;
    if (this.ghost.settledCell !== cell) this.ghost.settledCell = undefined;
    const settled = this.ghost.settledCell === cell;
    this.ghost.tint.setPosition(worldX, worldY);
    this.ghost.tint.setFillStyle(
      collisionDetected ? GHOST_BAD : GHOST_OK,
      GHOST_ALPHA,
    );
    this.ghost.tint.setVisible(!erasing && !settled);
    this.ghost.art?.setVisible(!erasing && !settled);
    this.syncEraseMark(erasing && !settled, worldX, worldY);
    this.bridge.anchors.setAnchor(GHOST_ANCHOR, {
      x: worldX,
      y: worldY,
      width: dims.width * WORLD_TILE,
      height: dims.height * WORLD_TILE,
    });
    this.publishGhostChrome();
    if (this.ghost.art) {
      this.positionArt(
        this.ghost.art,
        {
          x: worldX,
          y: worldY,
          width: dims.width * WORLD_TILE,
          height: dims.height * WORLD_TILE,
        },
        this.ghost.artOffset,
      );
    }
    this.ghost.npc?.setPosition(worldX, worldY + (this.ghost.npcNudgeY ?? 0));
    if (isAoeItem(this.ghost.name)) this.syncAoeOverlays();
  }

  /** The erase cross, centred on the brush's cell while it would erase. */
  private syncEraseMark(erasing: boolean, worldX: number, worldY: number) {
    const ghost = this.ghost;
    if (!ghost) return;
    if (!erasing) {
      ghost.eraseMark?.setVisible(false);
      return;
    }
    if (!ghost.eraseMark) {
      if (!this.scene.textures.exists(SUNNYSIDE.icons.cancel)) return;
      ghost.eraseMark = this.scene.add
        .image(0, 0, SUNNYSIDE.icons.cancel)
        .setOrigin(0.5, 0.5)
        .setDepth(GHOST_ART_DEPTH + 1)
        .setVisible(false);
    }
    const mark = ghost.eraseMark;
    const x = Math.round(worldX + WORLD_TILE / 2);
    const y = Math.round(worldY + WORLD_TILE / 2);
    const cell = `${x}|${y}`;
    // Refreshes re-position the ghost on the same cell: leave the mark (and
    // any drop still running) alone unless it actually moved.
    if (mark.visible && mark.getData("cell") === cell) return;
    mark.setData("cell", cell).setVisible(true).setPosition(x, y);
    // Drops onto each new piece, so a stroke reads as crossing them off.
    if (this.bridge.ui.get().showAnimations) settle(this.scene, mark);
  }

  /**
   * Place bottom-left-anchored art inside a tile box using the DOM's
   * left/right/top/bottom offsets [Resource.tsx READONLY components].
   */
  private positionArt(
    image: Phaser.GameObjects.Image,
    box: { x: number; y: number; width: number; height: number },
    offset?: ArtSpec,
  ) {
    const artWidth = image.displayWidth;
    const artHeight = image.displayHeight;
    const intended = offset?.width ?? artWidth;
    // Same maths as the renderer: offsets position the INTENDED footprint,
    // the native art re-centres inside it.
    const shift = (intended - artWidth) / 2;
    const x =
      offset?.right !== undefined
        ? box.x + box.width - offset.right - intended + shift
        : box.x + (offset?.left ?? 0) + shift;
    // `top` measures the art's TOP down from the box top; the sprite is
    // bottom-anchored, so convert through its height.
    const bottomEdge = offset?.centerY
      ? box.y + (box.height + artHeight) / 2
      : offset?.top !== undefined
        ? box.y + offset.top + artHeight
        : box.y + box.height - (offset?.bottom ?? 0);
    image.setPosition(x, bottomEdge);
  }

  // ----- input -------------------------------------------------------------

  /** Client (CSS px) to world px, through the canvas's own rect. */
  private worldFromClient(clientX: number, clientY: number) {
    const canvas = this.scene.game.canvas;
    const rect = canvas.getBoundingClientRect();
    const camera = this.scene.cameras.main;
    return {
      worldX:
        camera.worldView.x +
        ((clientX - rect.left) * (canvas.width / rect.width)) / camera.zoom,
      worldY:
        camera.worldView.y +
        ((clientY - rect.top) * (canvas.height / rect.height)) / camera.zoom,
    };
  }

  /** The pointer currently dragging something, if any. */
  private get dragPointer(): Phaser.Input.Pointer | undefined {
    if (this.selection?.dragging) return this.selection.dragPointer;
    if (this.ghost?.dragging) return this.ghost.dragPointer;
    return undefined;
  }

  private attachInput() {
    const input = this.scene.input;

    const onPointerDown = (pointer: Phaser.Input.Pointer) => {
      // [react-draggable] only the primary button drags, selects or places.
      if (pointer.button !== 0) return;
      // [react-draggable] a drag follows one touch: a second finger neither
      // moves the item nor starts anything [P2-143]. It does make any tap
      // in progress a pinch.
      // A second finger makes the press a pinch: the stroke stops where it
      // is, keeping what it already changed.
      if (this.stroke && this.stroke.pointer !== pointer) {
        this.endStroke({ apply: false });
        return;
      }
      if (this.paintStroke) {
        if (this.paintStroke.pointer !== pointer) this.endPaintStroke();
        return;
      }
      const dragging = this.dragPointer;
      if (dragging && dragging !== pointer) return;
      if (this.pendingTap && this.pendingTap.pointer !== pointer) {
        this.pendingTap.multi = true;
        return;
      }
      if (!this.last.active) return;
      // [MovableComponent closeCurrentOverlapMenu] any press on the map
      // closes an open picker (one on its item reopens it below).
      if (this.bridge.overlapMenu.get()) this.closeOverlapMenu();
      if (this.armHomeRow(pointer)) return;
      if (!this.ghost && paintBrush.get() && !this.last.removalMode) {
        this.startPaintStroke(pointer);
        return;
      }
      if (!this.ghost) {
        this.onEditPointerDown(pointer);
        return;
      }
      if (this.isPaintGhost()) {
        this.startStroke(pointer);
        return;
      }
      const dims = placeableDimensions(this.ghost.name);
      const { coordinates } = this.last;
      const worldX = coordinates.x * WORLD_TILE;
      const worldY = -coordinates.y * WORLD_TILE;
      const inside =
        pointer.worldX >= worldX - WORLD_TILE &&
        pointer.worldX <= worldX + (dims.width + 1) * WORLD_TILE &&
        pointer.worldY >= worldY - WORLD_TILE &&
        pointer.worldY <= worldY + (dims.height + 1) * WORLD_TILE;
      if (!inside) return;
      this.ghost.dragging = true;
      this.ghost.dragPointer = pointer;
      this.ghost.dragKey = undefined;
      // [react-draggable] the ghost keeps the offset it was grabbed at.
      this.ghost.grab = {
        x: pointer.worldX - worldX,
        y: pointer.worldY - worldY,
      };
      this.scene.farmCamera.panSuspended = true;
      this.scene.input.setDefaultCursor("grabbing");
      this.bridge.landscaping.send({ type: "DRAG" });
    };

    const onPointerUp = (pointer: Phaser.Input.Pointer) => {
      if (this.overlapPress) {
        this.overlapPress = false;
        this.scene.farmCamera.panSuspended = false;
      }
      this.releaseHomeRow(pointer);
      this.releaseTap(pointer);
      if (this.paintStroke?.pointer === pointer) {
        this.paintAlong(pointer.worldX, pointer.worldY);
        this.endPaintStroke();
      }
      // A cancelled touch (the browser took the gesture) is not a tap.
      if (this.stroke?.pointer === pointer) {
        this.endStroke({ apply: !pointer.wasCanceled });
      }
      this.endDrag(pointer);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!this.last.active) return;
      if (!this.ghost && this.selection) {
        this.onSelectionKey(event);
        return;
      }
      if (!this.ghost) return;
      const target = document.activeElement;
      if (target && target.tagName === "INPUT") return;

      if (event.key === "p") {
        this.ghostPixelPerfect = !this.ghostPixelPerfect;
        this.publishGhostChrome();
        return;
      }
      const step = this.ghostPixelPerfect ? 1 / 16 : 1;
      let dx = 0;
      let dy = 0;
      if (event.key === "ArrowUp" || event.key === "w") dy = step;
      else if (event.key === "ArrowDown" || event.key === "s") dy = -step;
      else if (event.key === "ArrowLeft" || event.key === "a") dx = -step;
      else if (event.key === "ArrowRight" || event.key === "d") dx = step;
      else return;
      event.preventDefault();
      const { coordinates } = this.last;
      this.sendUpdate(coordinates.x + dx, coordinates.y + dy);
      this.dismissHint();
    };

    // [MovableComponent handleClickOutside] ANY mousedown outside the
    // selected item deselects it — the HUD and the chest included, not just
    // the map. Presses on the canvas go through the scene's own handlers.
    // The overlap picker's rows stop the event, as the DOM's do.
    const onDocumentMouseDown = (event: MouseEvent) => {
      if (!this.selection || !this.last.active) return;
      if (isCanvasEvent(event, this.scene.game.canvas)) return;
      this.blurSelection();
    };

    // The HUD stops mousedown from reaching the page [HudContainer], so the
    // tick never blurred the selection and a pending pixel nudge was lost
    // when saving closed landscaping (player report). Any press off the
    // canvas lands what the selection holds first, keeping it selected; a
    // capture listener sees the press before any HUD handler runs.
    const onDocumentPress = (event: PointerEvent) => {
      if (!this.selection || !this.last.active) return;
      if (isCanvasEvent(event, this.scene.game.canvas)) return;
      this.commitPending();
    };

    input.on(Phaser.Input.Events.POINTER_DOWN, onPointerDown);
    input.on(Phaser.Input.Events.POINTER_UP, onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDocumentMouseDown);
    document.addEventListener("pointerdown", onDocumentPress, true);

    // Phaser only sees pointer events that reach the CANVAS. Window-level
    // listeners keep the drag honest wherever the pointer is — over the
    // selection chrome, or released outside the canvas. Only the primary
    // pointer (the first finger) drives a drag [P2-143].
    const onWindowMove = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (this.paintStroke) {
        const world = this.worldFromClient(event.clientX, event.clientY);
        this.paintAlong(world.worldX, world.worldY);
        return;
      }
      if (this.stroke || this.isPaintGhost()) {
        this.onBrushMove(event);
        return;
      }
      if (!this.selection?.dragging && !this.ghost?.dragging) return;
      const world = this.worldFromClient(event.clientX, event.clientY);
      if (this.selection?.dragging) {
        this.onSelectionDrag(world.worldX, world.worldY);
        return;
      }
      if (this.ghost?.dragging) {
        const grab = this.ghost.grab ?? { x: 0, y: 0 };
        // Grid y is flipped: the box TOP is world -y*16.
        const rawX = (world.worldX - grab.x) / WORLD_TILE;
        const rawY = -(world.worldY - grab.y) / WORLD_TILE;
        this.dismissHint();
        if (this.ghostPixelPerfect) {
          this.dragGhostTo(
            Math.round(rawX * 16) / 16,
            Math.round(rawY * 16) / 16,
          );
        } else {
          this.dragGhostTo(Math.round(rawX), Math.round(rawY));
        }
      }
    };
    const onWindowUp = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (this.paintStroke) {
        // The release point can be past the last move event.
        const world = this.worldFromClient(event.clientX, event.clientY);
        this.paintAlong(world.worldX, world.worldY);
        this.endPaintStroke();
        return;
      }
      if (this.stroke) {
        this.endStroke({ apply: true });
        return;
      }
      if (!this.selection?.dragging && !this.ghost?.dragging) return;
      this.endDrag(this.dragPointer);
    };
    const onWindowCancel = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (this.paintStroke) {
        this.endPaintStroke();
        return;
      }
      if (this.stroke) {
        this.endStroke({ apply: false });
        return;
      }
      // The browser took the touch (an app switch, a system gesture): end
      // the drag where it is, or the original stays hidden behind its copy.
      if (this.selection?.dragging || this.ghost?.dragging) {
        this.endDrag(this.dragPointer);
      }
    };
    window.addEventListener("pointermove", onWindowMove);
    window.addEventListener("pointerup", onWindowUp);
    window.addEventListener("pointercancel", onWindowCancel);

    this.detachInput = () => {
      input.off(Phaser.Input.Events.POINTER_DOWN, onPointerDown);
      window.removeEventListener("pointermove", onWindowMove);
      window.removeEventListener("pointerup", onWindowUp);
      window.removeEventListener("pointercancel", onWindowCancel);
      input.off(Phaser.Input.Events.POINTER_UP, onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDocumentMouseDown);
      document.removeEventListener("pointerdown", onDocumentPress, true);
    };
  }

  /** Finish a selection or ghost drag (the release of its own pointer). */
  private endDrag(pointer: Phaser.Input.Pointer | undefined) {
    const dragging = this.dragPointer;
    if (pointer && dragging && pointer !== dragging) return;
    if (this.selection?.dragging) {
      this.scene.input.setDefaultCursor("default");
      this.onSelectionDrop();
      return;
    }
    if (!this.ghost?.dragging) return;
    this.ghost.dragging = false;
    this.ghost.dragPointer = undefined;
    this.scene.farmCamera.panSuspended = false;
    this.scene.input.setDefaultCursor("default");
    // [Placeable.tsx onStop] a release only drops the ghost. Placing is the
    // confirm bar's job [PlaceableController]: it runs the Gnome confirm,
    // the expansion tutorial, multi-place and the purchase.
    this.bridge.landscaping.send({ type: "DROP" });
  }

  /** A press on empty canvas that was not panned or pinched is a tap. */
  private isTap(pointer: Phaser.Input.Pointer, multi: boolean) {
    if (multi) return false;
    const travelled = Phaser.Math.Distance.Between(
      pointer.downX,
      pointer.downY,
      pointer.upX,
      pointer.upY,
    );
    return travelled < PAN_DEAD_ZONE_CSS_PX * DPR;
  }

  /** The surface being edited — the farm island or a home interior. */
  private get location(): PlaceableLocation {
    // Landscaping is only reachable on placement surfaces; the greenhouse and
    // animal houses have fixed furniture and never enter this controller.
    return isPlacementSurface(this.scene.location)
      ? this.scene.location
      : "farm";
  }

  /** Does a placement's `location` belong to the surface being edited? */
  private onThisSurface(location?: string): boolean {
    return this.location === "farm"
      ? !location || location === "farm"
      : location === this.location;
  }

  /** [Placeable.tsx detect()] collision check + UPDATE, exactly the DOM's. */
  private sendUpdate(x: number, y: number) {
    const name = this.ghost?.name;
    if (!name || !this.ghost) return;
    this.ghost.dragKey = undefined;
    const dims = placeableDimensions(name);
    const collisionDetected = detectCollision({
      state: this.game(),
      position: { x, y, width: dims.width, height: dims.height },
      location: this.location,
      name: name as CollectibleName,
    });
    this.bridge.landscaping.send({
      type: "UPDATE",
      coordinates: { x, y },
      collisionDetected,
    });
    // Keep the local snapshot current so each nudge builds on the last, and
    // move the ghost art in the same frame.
    this.last = { ...this.last, coordinates: { x, y }, collisionDetected };
    this.positionGhost(this.last);
  }

  /**
   * A pointer drag of the ghost. Most moves stay inside the same cell, so
   * only send an UPDATE when the cell changes. Any other UPDATE (seed,
   * keyboard) clears the key, so the next drag move always sends.
   */
  private dragGhostTo(x: number, y: number) {
    if (!this.ghost) return;
    const key = `${this.ghost.name}|${x}|${y}`;
    if (
      this.ghost.dragKey === key &&
      this.last.coordinates.x === x &&
      this.last.coordinates.y === y
    )
      return;
    this.sendUpdate(x, y);
    this.ghost.dragKey = key;
  }

  /**
   * Paths, fences and coloured tiles are a brush on the farm: tap or drag
   * over cells to paint them, or over ones already painted to erase.
   */
  private isPaintGhost() {
    return (
      !!this.ghost && isPaintable(this.ghost.name) && this.location === "farm"
    );
  }

  /** A Paint-tab press: paint what it lands on, then whatever it drags over. */
  private startPaintStroke(pointer: Phaser.Input.Pointer) {
    this.clearSelection();
    this.paintStroke = {
      pointer,
      painted: new Set(),
      last: { x: pointer.worldX, y: pointer.worldY },
    };
    this.scene.farmCamera.panSuspended = true;
    this.paintAt(pointer.worldX, pointer.worldY);
  }

  private endPaintStroke() {
    if (!this.paintStroke) return;
    this.paintStroke = undefined;
    this.scene.farmCamera.panSuspended = false;
  }

  /**
   * Move events arrive far apart on a quick drag, so walk the segment from
   * the last point in small steps: nothing the stroke crosses is skipped.
   */
  private paintAlong(worldX: number, worldY: number) {
    const stroke = this.paintStroke;
    if (!stroke) return;
    const { x, y } = stroke.last;
    const steps = Math.max(
      1,
      Math.ceil(Phaser.Math.Distance.Between(x, y, worldX, worldY) / 4),
    );
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.paintAt(x + (worldX - x) * t, y + (worldY - y) * t);
    }
    stroke.last = { x: worldX, y: worldY };
  }

  /** Paint the frontmost collectible under a world point, once per stroke. */
  private paintAt(worldX: number, worldY: number) {
    const stroke = this.paintStroke;
    const colour = paintBrush.get();
    if (!stroke || !colour) return;
    const hit = this.hitTest(worldX, worldY);
    // Only collectibles carry a paint order: buildings, buds, pets and
    // bumpkins are left alone.
    if (!hit || hit.order === undefined) return;
    const key = `${hit.name}#${hit.id}`;
    if (stroke.painted.has(key)) return;
    stroke.painted.add(key);
    const name = hit.name as CollectibleName;
    if (isPetCollectible(name)) return;
    const record = this.collectibleOf(hit);
    if (!record || record.paint === colour) return;
    // Painting saves straight away, so it needs the item on the saved farm:
    // something placed in this session can be painted once it's saved.
    if (!this.isSaved(hit)) return;
    if (colour === "eraser") {
      if (!record.paint) return;
      this.bridge.dispatch({
        type: "collectible.paintRemoved",
        name,
        id: hit.id,
        location: this.location,
      });
      playActionSound("pickup_item");
      return;
    }
    const paint: PaintName = `${colour} Paint`;
    if (!this.game().inventory[paint]?.gte(1)) return;
    this.bridge.dispatch({
      type: "collectible.painted",
      name,
      id: hit.id,
      location: this.location,
      paint,
    });
    playActionSound("paint");
  }

  /** The grid cell under a world point (y is flipped: a box top is -y*16). */
  private cellAt(worldX: number, worldY: number): Coordinates {
    return {
      x: Math.floor(worldX / WORLD_TILE),
      y: -Math.floor(worldY / WORLD_TILE),
    };
  }

  private startStroke(pointer: Phaser.Input.Pointer) {
    const start = this.cellAt(pointer.worldX, pointer.worldY);
    this.stroke = { pointer, start };
    this.scene.farmCamera.panSuspended = true;
    this.sendUpdate(start.x, start.y);
  }

  /** The brush follows the pointer; a held stroke paints as it goes. */
  private onBrushMove(event: PointerEvent) {
    if (!this.stroke && !isCanvasEvent(event, this.scene.game.canvas)) return;
    const world = this.worldFromClient(event.clientX, event.clientY);
    const cell = this.cellAt(world.worldX, world.worldY);
    const stroke = this.stroke;
    if (!stroke) {
      // Hovering (a mouse): the ghost shows where a click would paint.
      const { x, y } = this.last.coordinates;
      if (event.pointerType === "mouse" && (x !== cell.x || y !== cell.y)) {
        this.sendUpdate(cell.x, cell.y);
      }
      return;
    }
    if (!stroke.mode) {
      if (cell.x === stroke.start.x && cell.y === stroke.start.y) return;
      this.beginStroke(stroke);
    }
    const from = stroke.last ?? stroke.start;
    for (const next of paintCellsBetween(from, cell)) this.brush(next);
    stroke.last = cell;
  }

  /** The stroke's first cell decides whether it paints or erases. */
  private beginStroke(stroke: NonNullable<typeof this.stroke>) {
    stroke.mode = this.paintedAt(stroke.start) ? "erase" : "paint";
    stroke.last = stroke.start;
    if (this.ghost && !this.ghost.paintHintDismissed) {
      this.ghost.paintHintDismissed = true;
      this.publishGhostChrome();
    }
    this.brush(stroke.start);
  }

  private endStroke({ apply }: { apply: boolean }) {
    const stroke = this.stroke;
    if (!stroke) return;
    // A tap paints (or erases) the one cell it landed on.
    if (apply && !stroke.mode) this.beginStroke(stroke);
    this.stroke = undefined;
    this.scene.farmCamera.panSuspended = false;
    // The last cell stays settled: no cross until the brush moves away.
    this.positionGhost(this.last);
  }

  /** This item, already placed on `cell`. */
  private paintedAt(cell: Coordinates): Placement | undefined {
    const name = this.ghost?.name;
    return this.placements().find(
      (placement) =>
        placement.name === name &&
        placement.coordinates.x === cell.x &&
        placement.coordinates.y === cell.y,
    );
  }

  /** Paint or erase one cell, as the current stroke says. */
  private brush(cell: Coordinates) {
    const stroke = this.stroke;
    const child = this.bridge.landscaping.get();
    const machine = child?.getSnapshot();
    if (!stroke?.mode || !child || !machine?.matches({ editing: "placing" })) {
      return;
    }
    const { placeable, requirements, maximum } = machine.context;
    if (!placeable) return;
    this.sendUpdate(cell.x, cell.y);

    if (stroke.mode === "erase") {
      const placed = this.paintedAt(cell);
      if (!placed) return;
      const action = getRemoveAction(
        placed.name,
        Date.now(),
        this.collectibleOf(placed),
        this.location,
      );
      if (!action) return;
      child.send({
        type: "REMOVE",
        event: action,
        id: placed.id,
        name: placed.name,
        location: this.location,
      });
      this.brushBurst(cell, placed.name, 10);
      this.settle(cell);
      this.sendUpdate(cell.x, cell.y);
      return;
    }

    if (this.last.collisionDetected) return;
    const source = paintSource({
      state: this.game(),
      placeable,
      requirements,
      maximum,
    });
    if (!source) return;
    // Always keep the brush: running out just stops painting, so erasing
    // can hand pieces back to paint with. The player leaves with the bar.
    child.send({
      type: "PLACE",
      location: this.location,
      nextOrigin: cell,
      nextWillCollide: true,
      paint: true,
      fromChest: source === "chest",
    });
    this.last = { ...this.last, coordinates: cell, collisionDetected: true };
    this.settle(cell);
    this.positionGhost(this.last);
    this.brushBurst(cell, placeable.name, 6);
  }

  /** The brush steps aside on a cell it just changed [settledCell]. */
  private settle(cell: Coordinates) {
    if (this.ghost) this.ghost.settledCell = `${cell.x},${cell.y}`;
  }

  /** Chips in the item's own colours, thrown from the cell it changed. */
  private brushBurst(cell: Coordinates, name: string, count: number) {
    if (!this.bridge.ui.get().showAnimations) return;
    const box = gridRectToWorld(cell, { width: 1, height: 1 });
    burst(this.scene, {
      x: box.x + box.width / 2,
      y: box.y + box.height - 2,
      material: paintMaterial(name),
      depth: GHOST_ART_DEPTH + 1,
      count,
      spread: 7,
      lift: count > 6 ? 10 : 6,
      durationMs: 320,
    });
  }

  // ----- existing-item select/move/remove [MovableComponent] ---------------

  /**
   * All movable placements with their footprints, from game state. Built
   * once per game state and surface: presses, overlaps and the selection
   * all read it.
   */
  private placements(): Placement[] {
    const game = this.game();
    const location = this.location;
    const cached = this.placementCache;
    if (cached && cached.game === game && cached.location === location) {
      return cached.list;
    }
    const out: Placement[] = [];
    const push = (
      name: LandscapingPlaceable,
      id: string,
      coordinates:
        | { x: number; y: number; oX?: number; oY?: number }
        | undefined,
      dims: { width: number; height: number },
      extra?: { order?: number; flipped?: boolean },
    ) => {
      if (coordinates) out.push({ name, id, coordinates, dims, ...extra });
    };

    // Buildings only stand on the farm island [Home.tsx renders only the
    // home's own collectibles, buds, pets and bumpkins].
    for (const [name, items] of Object.entries(
      location === "farm" ? game.buildings : {},
    )) {
      (items ?? []).forEach((item) =>
        push(
          name as LandscapingPlaceable,
          item.id,
          item.coordinates,
          BUILDINGS_DIMENSIONS[name as BuildingName],
        ),
      );
    }
    let order = 0;
    for (const [name, items] of Object.entries(
      collectiblesAt(game, location),
    )) {
      (items ?? []).forEach((item) => {
        if (!item.coordinates) return;
        push(
          name as LandscapingPlaceable,
          item.id,
          item.coordinates,
          name === "Dirt Path"
            ? { width: 1, height: 1 }
            : COLLECTIBLES_DIMENSIONS[name as CollectibleName],
          { order: order++, flipped: !!item.flipped },
        );
      });
    }
    // Resources only exist on the farm island; interiors are collectibles,
    // buds, pets and bumpkins only.
    const resourceMaps: [
      string,
      Record<
        string,
        { x?: number; y?: number; oX?: number; oY?: number; name?: string }
      >,
    ][] = [
      ["Tree", game.trees],
      ["Stone Rock", game.stones],
      ["Iron Rock", game.iron],
      ["Gold Rock", game.gold],
      ["Crimstone Rock", game.crimstones],
      ["Sunstone Rock", game.sunstones],
      ["Oil Reserve", game.oilReserves],
      ["Lava Pit", game.lavaPits ?? {}],
      ["Beehive", game.beehives],
      ["Fruit Patch", game.fruitPatches],
      ["Crop Plot", game.crops],
      ["Flower Bed", game.flowers.flowerBeds],
      ["Ascension Crystal", game.ascensionCrystals ?? {}],
    ];
    for (const [fallbackName, map] of location === "farm" ? resourceMaps : []) {
      for (const [id, node] of Object.entries(map ?? {})) {
        if (node?.x === undefined || node?.y === undefined) continue;
        const name = (node.name ?? fallbackName) as LandscapingPlaceable;
        // [Land.tsx -> MapPlacement] the click target carries the node's
        // saved pixel offset.
        const { oX, oY } = node as { oX?: number; oY?: number };
        push(
          name,
          id,
          { x: node.x, y: node.y, oX: node.oX, oY: node.oY },
          RESOURCE_DIMENSIONS[
            (name in RESOURCE_DIMENSIONS
              ? name
              : fallbackName) as keyof typeof RESOURCE_DIMENSIONS
          ],
        );
      }
    }
    for (const [id, bud] of Object.entries(game.buds ?? {})) {
      if (this.onThisSurface(bud.location)) {
        push("Bud", id, bud.coordinates, { width: 1, height: 1 });
      }
    }
    for (const [id, pet] of Object.entries(game.pets?.nfts ?? {})) {
      if (this.onThisSurface(pet.location)) {
        push("Pet", id, pet.coordinates, { width: 2, height: 2 });
      }
    }
    for (const [id, hand] of Object.entries(game.farmHands.bumpkins ?? {})) {
      if (this.onThisSurface(hand.location)) {
        push("FarmHand", id, hand.coordinates, { width: 1, height: 1 });
      }
    }
    if (
      game.bumpkin?.coordinates &&
      this.onThisSurface(game.bumpkin.location)
    ) {
      push("Bumpkin", "main", game.bumpkin.coordinates, {
        width: 1,
        height: 1,
      });
    }
    this.placementCache = { game, location, list: out };
    return out;
  }

  /** Where a placement paints, so the frontmost one takes the press. */
  private paintDepth(placement: Placement): number {
    const box = gridRectToWorld(placement.coordinates, placement.dims);
    if (placement.order !== undefined) {
      return collectibleDepth({
        name: placement.name as CollectibleName,
        box,
        order: placement.order,
        location: this.location,
        landscaping: this.last.active,
      });
    }
    return DEPTHS.ENTITY_BASE + box.y;
  }

  /**
   * The frontmost placement under a point. `drawn`: test wandering farm
   * hands where they're standing rather than at their saved tile, and hand
   * back the placement starting from there, so a hold-to-move lift, its
   * dragged copy and its drop all line up with what's under the finger.
   */
  private hitTest(
    worldX: number,
    worldY: number,
    { drawn = false } = {},
  ): Placement | undefined {
    let best: { placement: Placement; depth: number } | undefined;
    for (const saved of this.placements()) {
      // Exactly where it's drawn, part-way between tiles mid-step: the hit
      // box follows the figure, the placement takes the nearest tile, with
      // no pixel offset (it's drawn without one away from home).
      const wanderId = drawn ? wanderIdOf(saved) : undefined;
      const drawnAt =
        wanderId !== undefined
          ? farmHandDrawnTile(this.scene, wanderId)
          : undefined;
      const placement: Placement = drawnAt
        ? {
            ...saved,
            coordinates: {
              ...saved.coordinates,
              x: Math.round(drawnAt.x),
              y: Math.round(drawnAt.y),
              oX: undefined,
              oY: undefined,
            },
          }
        : saved;
      const box = gridRectToWorld(
        drawnAt ?? { x: placement.coordinates.x, y: placement.coordinates.y },
        placement.dims,
      );
      // Placed bumpkins' hats rise above their tile [PLACED_NPC_FIGURE], so
      // the hit box reaches up to cover the figure as drawn.
      const npc = placement.name === "Bumpkin" || placement.name === "FarmHand";
      const above = npc ? PLACED_NPC_FIGURE.above : 0;
      const below = npc ? PLACED_NPC_FIGURE.below : 0;
      // MapPlacement shifts an item by its saved pixel offset; a drawn
      // position already has it.
      const x = box.x + (drawnAt ? 0 : (placement.coordinates.oX ?? 0));
      const y = box.y - (drawnAt ? 0 : (placement.coordinates.oY ?? 0));
      if (
        worldX < x ||
        worldX >= x + box.width ||
        worldY < y - above ||
        worldY >= y + box.height + below
      ) {
        continue;
      }
      // [P2-103] frontmost wins, as the DOM's stacking decides: the paint
      // order, so a chair on a rug beats the rug. A wandering figure is
      // painted by where it's drawn, part-way between tiles too.
      const depth = drawnAt
        ? DEPTHS.ENTITY_BASE + box.y
        : this.paintDepth(placement);
      if (!best || depth >= best.depth) best = { placement, depth };
    }
    // The Bumpkin from the row in front of the house has no placement to
    // lift, so a press on it while it's out walking lifts nothing, not
    // the path it stands on.
    const homeBumpkin = drawn
      ? farmHandDrawnTile(this.scene, HOME_BUMPKIN_WANDER_ID)
      : undefined;
    if (homeBumpkin) {
      const box = gridRectToWorld(homeBumpkin, { width: 1, height: 1 });
      const covers =
        worldX >= box.x &&
        worldX < box.x + box.width &&
        worldY >= box.y - PLACED_NPC_FIGURE.above &&
        worldY < box.y + box.height + PLACED_NPC_FIGURE.below;
      if (covers && (!best || DEPTHS.ENTITY_BASE + box.y >= best.depth)) {
        return undefined;
      }
    }
    return best?.placement;
  }

  /**
   * [HomeBumpkins.tsx onClick] a press on an unplaced bumpkin or farm hand
   * in front of the house starts placing it on release, instead of falling
   * through to the house behind it.
   */
  private armHomeRow(pointer: Phaser.Input.Pointer): boolean {
    const select = this.scene.input
      .hitTestPointer(pointer)
      .map(
        (object) =>
          object.getData?.(HOME_ROW_SELECT_KEY) as HomeRowSelect | undefined,
      )
      .find(Boolean);
    if (!select) return false;
    this.pendingHomeRow = { pointer, select };
    return true;
  }

  private releaseHomeRow(pointer: Phaser.Input.Pointer) {
    const pending = this.pendingHomeRow;
    if (!pending || pending.pointer !== pointer) return;
    this.pendingHomeRow = undefined;
    if (!this.isTap(pointer, false) || this.scene.farmCamera.isPanning) return;
    const select = pending.select;
    this.bridge.landscaping.send({
      type: "SELECT",
      placeable: select,
      action: select.name === "Bumpkin" ? "bumpkin.placed" : "farmHand.placed",
      requirements: { coins: 0, ingredients: {} },
      // oxlint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    playActionSound("pickup_item");
  }

  private releaseTap(pointer: Phaser.Input.Pointer) {
    const pending = this.pendingTap;
    if (!pending || pending.pointer !== pointer) return;
    this.pendingTap = undefined;
    if (!this.isTap(pointer, pending.multi)) return;
    if (!this.last.active || this.ghost || this.last.removalMode) return;
    this.resolvePress(pointer.worldX, pointer.worldY, undefined);
  }

  /** editing.idle press: removal shovel, drag-start on selection, or MOVE. */
  private onEditPointerDown(pointer: Phaser.Input.Pointer) {
    // A press that landed on the in-world control row already did its job.
    // Phaser emits GAMEOBJECT_DOWN before POINTER_DOWN, so the flag is set by
    // now; without this, pressing a disc would fall through to the hit test,
    // miss, and BLUR the selection the disc belongs to.
    if (this.selectionControls?.pressed) return;

    if (this.last.removalMode) {
      // [MovableComponent removal mode] one press removes (touch included:
      // Draggable is off, so its mousedown hook fires on touchstart).
      const hit = this.hitTest(pointer.worldX, pointer.worldY);
      if (hit) this.removePlacement(hit);
      return;
    }

    // Pressing inside the current selection starts a drag, except in
    // pixel-perfect mode [MovableComponent: Draggable disabled].
    if (
      this.selection &&
      this.insideSelection(pointer.worldX, pointer.worldY)
    ) {
      if (!this.selection.pixelPerfect) this.armSelectionDrag(pointer);
      return;
    }

    // [MovableComponent on mobile] an unselected item can't be dragged, and
    // what a touch does (select, picker, deselect) happens on the tap's
    // release — a pan or a pinch does none of it [P2-142].
    if (pointer.wasTouch) {
      this.pendingTap = { pointer, multi: false };
      return;
    }
    this.resolvePress(pointer.worldX, pointer.worldY, pointer);
  }

  private insideSelection(worldX: number, worldY: number) {
    if (!this.selection) return false;
    const { placement } = this.selection;
    const box = gridRectToWorld(this.selection.target, placement.dims);
    const x =
      box.x + (placement.coordinates.oX ?? 0) + this.selection.pixelDelta.x;
    const y =
      box.y - (placement.coordinates.oY ?? 0) - this.selection.pixelDelta.y;
    return (
      worldX >= x &&
      worldX < x + box.width &&
      worldY >= y &&
      worldY < y + box.height
    );
  }

  /**
   * A select-or-deselect press [MovableComponent onMouseDown +
   * handleClickOutside]. `dragPointer` arms the drag the same press starts
   * (mouse); a touch tap only selects.
   */
  private resolvePress(
    worldX: number,
    worldY: number,
    dragPointer: Phaser.Input.Pointer | undefined,
  ) {
    const hit = this.hitTest(worldX, worldY);
    const selected = this.selection?.placement;
    if (
      selected &&
      (!hit || hit.id !== selected.id || hit.name !== selected.name)
    ) {
      this.blurSelection();
    }
    if (!hit) return;
    if (
      this.selection?.placement.id === hit.id &&
      this.selection.placement.name === hit.name
    ) {
      return;
    }

    // [MovableComponent getOverlappingCollectibles] several collectibles on
    // the clicked item's origin tile -> picker.
    const overlaps = this.overlapCandidates(hit);
    if (overlaps.length > 1) {
      const box = gridRectToWorld(hit.coordinates, hit.dims);
      this.bridge.anchors.setAnchor(OVERLAP_ANCHOR, box);
      // [data-prevent-drag-scroll] the press doesn't pan the map.
      if (dragPointer) {
        this.overlapPress = true;
        this.scene.farmCamera.panSuspended = true;
      }
      // Deferred past this pointerdown (outside-click closer gotcha).
      if (this.overlapTimer !== undefined) clearTimeout(this.overlapTimer);
      this.overlapTimer = setTimeout(() => {
        this.overlapTimer = undefined;
        if (!this.last.active) return;
        this.bridge.overlapMenu.set({
          anchorId: OVERLAP_ANCHOR,
          choices: overlaps.map((placement) => ({
            id: placement.id,
            name: placement.name,
          })),
          worldWidth: box.width,
        });
      }, 0);
      return;
    }

    this.bridge.landscaping.send({ type: "MOVE", name: hit.name, id: hit.id });
    playActionSound("pickup_item");
    this.select(hit);
    // The DOM starts the drag in the same mousedown that selects — arm it so
    // the first gesture moves the item instead of only selecting it. Not on
    // a touch screen [MovableComponent: Draggable disabled until selected on
    // mobile]: the finger that selects keeps panning the farm, and dragging
    // starts with the next press on the selection.
    if (dragPointer && !dragPointer.wasTouch) {
      this.armSelectionDrag(dragPointer);
    }
  }

  /**
   * [MovableComponent getOverlappingCollectibles] the surface's collectibles
   * on the clicked item's origin tile, in key order, with the clicked item
   * put first when it is not one of them.
   */
  private overlapCandidates(hit: Placement): Placement[] {
    const results = this.placements().filter(
      (placement) =>
        placement.order !== undefined &&
        placement.coordinates.x === hit.coordinates.x &&
        placement.coordinates.y === hit.coordinates.y,
    );
    if (!results.some((placement) => placement.id === hit.id)) {
      results.unshift(hit);
    }
    return results;
  }

  private armSelectionDrag(pointer: Phaser.Input.Pointer) {
    if (!this.selection) return;
    this.flushPendingCommit();
    this.selection.dragging = true;
    this.selection.dragPointer = pointer;
    this.selection.dragKey = undefined;
    this.selection.dragStart = {
      worldX: pointer.worldX,
      worldY: pointer.worldY,
    };
    this.scene.farmCamera.panSuspended = true;
    this.scene.input.setDefaultCursor("grabbing");
  }

  /** [MovableComponent] REMOVE, behind the warning for two of them. */
  private removePlacement(placement: Placement) {
    const action = getRemoveAction(
      placement.name,
      Date.now(),
      this.collectibleOf(placement),
      this.location,
    );
    // Restricted items (the home buildings, locked limited items) do nothing.
    if (!action) return;
    if (hasRemoveWarning(placement.name)) {
      this.bridge.farmModal.open("removeWarning", {
        name: placement.name,
        id: placement.id,
        action,
        location: this.location,
      });
      return;
    }
    this.bridge.landscaping.send({
      type: "REMOVE",
      event: action,
      id: placement.id,
      name: placement.name as CollectibleName,
      location: this.location,
    });
    playActionSound("pickup_item");
  }

  /**
   * Whether the saved farm has this collectible placed (with coordinates: a
   * chest copy keeps its id after removal, but the reducers need it placed).
   */
  private isSaved(placement: Placement) {
    const saved =
      this.bridge.select((state) => state.context.baseState) ?? this.game();
    return !!collectiblesAt(saved, this.location)[
      placement.name as CollectibleName
    ]?.some((item) => item.id === placement.id && !!item.coordinates);
  }

  private collectibleOf(placement: Placement) {
    return collectiblesAt(this.game(), this.location)[
      placement.name as CollectibleName
    ]?.find((item) => item.id === placement.id);
  }

  private select(placement: Placement, { solo = false } = {}) {
    this.clearSelection();
    // The item's box carries its saved pixel offset; the tint stays on the
    // integer collision tile [MovableComponent translates it back].
    const box = gridRectToWorld(placement.coordinates, placement.dims);
    const tileBox = gridRectToWorld(
      { x: placement.coordinates.x, y: placement.coordinates.y },
      placement.dims,
    );
    const tint = this.scene.add
      .rectangle(
        tileBox.x,
        tileBox.y,
        tileBox.width,
        tileBox.height,
        SELECT_OK,
        SELECT_OK_ALPHA,
      )
      .setOrigin(0, 0)
      .setDepth(selectionTintDepth(box.y));
    markPhotoUi(tint);
    this.selection = {
      placement,
      tint,
      pixelPerfect: false,
      pixelDelta: { x: 0, y: 0 },
      dragging: false,
      dragStart: { worldX: 0, worldY: 0 },
      target: { x: placement.coordinates.x, y: placement.coordinates.y },
      colliding: false,
      solo,
    };
    if (!solo) this.bridge.anchors.setAnchor(SELECTION_ANCHOR, box);
    this.bridge.landscapingMoving.set({
      id: placement.id,
      name: placement.name,
      dragging: false,
    });
    // A fresh selection must never inherit the previous one's armed remove.
    this.selectionControls?.reset();
    this.publishControls();
    this.syncSelectionControls();
    this.syncAoeOverlays();
  }

  /** The selection's current flipped flag, live from state. */
  private isFlipped(placement: Placement): boolean {
    const game = this.game();
    if (placement.name === "Bumpkin") return !!game.bumpkin?.flipped;
    if (placement.name === "FarmHand") {
      return !!game.farmHands.bumpkins?.[placement.id]?.flipped;
    }
    if (placement.name === "Bud") {
      return !!game.buds?.[Number(placement.id)]?.flipped;
    }
    if (placement.name === "Pet") {
      return !!game.pets?.nfts?.[Number(placement.id)]?.flipped;
    }
    return !!this.collectibleOf(placement)?.flipped;
  }

  /**
   * Feed the in-world control row [SelectionControls] — the drag / flip /
   * pixel-perfect / remove discs, the nudge arrows and the reset disc. They
   * hang off the selection box in world space, so they're Phaser; this is
   * the only place that decides which of them apply.
   */
  private syncSelectionControls() {
    if (!this.selection || this.selection.solo) {
      this.selectionControls?.hide();
      return;
    }
    const { placement, pixelDelta, target } = this.selection;
    const box = gridRectToWorld(target, placement.dims);
    const savedOX = placement.coordinates.oX ?? 0;
    const savedOY = placement.coordinates.oY ?? 0;
    // The disc row hangs off the item as placed (its saved offset); the
    // nudge arrows and the reset disc ride the live nudge too.
    const placed = { ...box, x: box.x + savedOX, y: box.y - savedOY };

    this.selectionControls?.sync({
      box: placed,
      nudgeBox: {
        ...placed,
        x: placed.x + pixelDelta.x,
        y: placed.y - pixelDelta.y,
      },
      dragging: !!this.selection.dragActive,
      // [MovableComponent] no flip or remove disc on mobile.
      hasFlip: !isMobile && isFlippable(placement.name),
      isFlipped: this.isFlipped(placement),
      hasPixelPerfect: isPixelPerfectAllowedFor(placement.name),
      canRemove:
        !isMobile &&
        !!getRemoveAction(
          placement.name,
          Date.now(),
          this.collectibleOf(placement),
          this.location,
        ),
      removeWarns: hasRemoveWarning(placement.name),
      controls: this.bridge.landscapingControls.get(),
    });
  }

  /** [MovableComponent] the disc row's actions. */
  private selectionControlHandlers() {
    return {
      onFlip: () => {
        if (!this.selection) return;
        // Land a pending nudge first: it shows the original again, so the
        // next copy isn't cut from a hidden (empty) original.
        this.commitPending();
        // The drag copy carries the old mirror; the next drag retakes it.
        this.selection.snapshot?.destroy();
        this.selection.snapshot = undefined;
        this.bridge.landscaping.send({
          type: "FLIP",
          id: this.selection.placement.id,
          name: this.selection.placement.name as CollectibleName,
          location: this.location,
        });
      },
      onTogglePixelPerfect: () => this.togglePixelPerfect(),
      onRemove: () => {
        if (!this.selection) return;
        this.removePlacement(this.selection.placement);
      },
      onDragPress: (pointer: Phaser.Input.Pointer) => {
        if (!this.selection || this.selection.pixelPerfect) return;
        this.armSelectionDrag(pointer);
      },
    };
  }

  /**
   * Point the selection at a cell [MovableComponent onDrag]: collision,
   * tint, the moving copy, anchor and controls. The tint stays on the
   * integer tile [MovableComponent tint translate]; the copy carries the
   * saved and in-session pixel offsets.
   */
  private setTarget(x: number, y: number) {
    if (!this.selection) return;
    const { placement } = this.selection;
    this.selection.dragKey = undefined;
    const atHome =
      x === placement.coordinates.x && y === placement.coordinates.y;
    // A pixel nudge keeps the integer tile, which the DOM never re-checks.
    const colliding = atHome
      ? false
      : detectCollision({
          state: this.stateWithout(placement),
          position: { x, y, ...placement.dims },
          location: this.location,
          name: placement.name as CollectibleName,
        });
    this.selection.target = { x, y };
    this.selection.colliding = colliding;
    const box = gridRectToWorld({ x, y }, placement.dims);
    // [MovableComponent] the tint marks the cell: the pixel nudge moves the
    // copy only.
    this.selection.tint.setPosition(box.x, box.y);
    this.selection.tint.setDepth(
      this.selection.dragActive
        ? DEPTHS.ALWAYS_ON_TOP + 102
        : selectionTintDepth(box.y),
    );
    this.selection.tint.setFillStyle(
      colliding ? SELECT_BAD : SELECT_OK,
      colliding ? SELECT_BAD_ALPHA : SELECT_OK_ALPHA,
    );
    const { x: dx, y: dy } = this.selection.pixelDelta;
    this.selection.snapshot?.moveTo(box.x + dx, box.y - dy);
    if (!this.selection.solo) {
      this.bridge.anchors.setAnchor(SELECTION_ANCHOR, box);
    }
    this.publishControls();
    this.syncSelectionControls();
    this.syncAoeOverlays();
  }

  /** [MovableComponent] the game state the selection's collisions run on. */
  private stateWithout(placement: Placement): GameState {
    const game = this.game();
    const cached = this.collisionState;
    if (
      cached &&
      cached.game === game &&
      cached.id === placement.id &&
      cached.name === placement.name
    )
      return cached.state;
    const state = removePlaceable({
      state: game,
      id: placement.id,
      name: placement.name,
    });
    this.collisionState = {
      game,
      id: placement.id,
      name: placement.name,
      state,
    };
    return state;
  }

  private onSelectionDrag(worldX: number, worldY: number) {
    if (!this.selection) return;
    const dx = Math.round(
      (worldX - this.selection.dragStart.worldX) / WORLD_TILE,
    );
    const dy = -Math.round(
      (worldY - this.selection.dragStart.worldY) / WORLD_TILE,
    );
    if (dx !== 0 || dy !== 0) this.showPreview();
    // Most pointer moves stay inside the same cell: skip re-applying a move
    // that changes nothing. Any other setTarget clears the key.
    const { placement, pixelDelta, dragActive } = this.selection;
    const key = `${dx}|${dy}|${pixelDelta.x}|${pixelDelta.y}|${dragActive}`;
    if (this.selection.dragKey === key) return;
    this.setTarget(placement.coordinates.x + dx, placement.coordinates.y + dy);
    this.selection.dragKey = key;
  }

  /**
   * The moving copy takes over from the original: on the first real move of
   * a drag, a key move, or a pixel nudge. Snapshotted from what the
   * renderers drew [movableArt] BEFORE they are told to hide it.
   */
  private showPreview() {
    const selection = this.selection;
    if (!selection) return;
    if (!selection.snapshot) {
      const { placement } = selection;
      // The integer tile, like every moveTo below: the art's own saved
      // offset then rides along in the copy. (The offset box here put the
      // copy back on the tile at the first nudge or drag — player report.)
      const box = gridRectToWorld(
        { x: placement.coordinates.x, y: placement.coordinates.y },
        placement.dims,
      );
      selection.snapshot = new DragSnapshot(
        this.scene,
        movableArtObjects(this.scene, placement.name, placement.id),
        box,
        DEPTHS.ALWAYS_ON_TOP + 103,
      );
      const target = gridRectToWorld(selection.target, placement.dims);
      selection.snapshot.moveTo(
        target.x + selection.pixelDelta.x,
        target.y - selection.pixelDelta.y,
      );
    }
    selection.snapshot.setVisible(true);
    if (selection.dragActive) return;
    selection.dragActive = true;
    selection.tint.setDepth(DEPTHS.ALWAYS_ON_TOP + 102);
    this.bridge.landscapingMoving.set({
      id: selection.placement.id,
      name: selection.placement.name,
      dragging: true,
    });
  }

  /** The original is back in charge (dropped, snapped back or reset). */
  private hidePreview() {
    const selection = this.selection;
    if (!selection) return;
    selection.snapshot?.destroy();
    selection.snapshot = undefined;
    if (!selection.dragActive) return;
    selection.dragActive = false;
    selection.tint.setDepth(selectionTintDepth(selection.tint.y));
    this.bridge.landscapingMoving.set({
      id: selection.placement.id,
      name: selection.placement.name,
      dragging: false,
    });
  }

  /** [MovableComponent onStop] a pointer release ends the drag. */
  private onSelectionDrop() {
    if (!this.selection) return;
    this.scene.farmCamera.panSuspended = false;
    this.selection.dragging = false;
    this.selection.dragPointer = undefined;
    if (this.selection.solo) {
      // Moved, or snapped back if it collides: either way the item is down.
      this.commitMove({ thud: true });
      this.clearSelection();
      return;
    }
    const moved = this.commitMove({ thud: true });
    // A successful drag-move is DONE — deselect so the item just sits
    // placed. (A plain click still selects for flip/remove/nudge.)
    if (moved && !this.selection.pixelPerfect) {
      this.clearSelection();
      this.bridge.landscaping.send({ type: "BLUR" });
    }
  }

  /**
   * Dispatch the move to the selection's target, or snap back when it
   * collides [MovableComponent onStop]. Returns whether a move was sent.
   */
  private commitMove({ thud }: { thud: boolean }): boolean {
    const selection = this.selection;
    if (!selection) return false;
    selection.commitTimer?.remove();
    selection.commitTimer = undefined;
    const { placement, target, colliding, pixelDelta } = selection;
    const moved =
      target.x !== placement.coordinates.x ||
      target.y !== placement.coordinates.y;
    if (!moved) {
      // Back on its own tile: only a pending nudge keeps the copy up.
      if (pixelDelta.x === 0 && pixelDelta.y === 0) this.hidePreview();
      return false;
    }
    if (colliding) {
      this.setTarget(placement.coordinates.x, placement.coordinates.y);
      if (pixelDelta.x === 0 && pixelDelta.y === 0) this.hidePreview();
      if (thud) playActionSound("refuse");
      return false;
    }
    if (thud) {
      this.thud(target, placement.dims);
      playActionSound("place_item");
    }
    this.dispatchMove(target, pixelDelta);
    this.hidePreview();
    return true;
  }

  /** The move event for the selection [MovableComponent getMoveAction]. */
  private dispatchMove(
    target: { x: number; y: number },
    pixelDelta: { x: number; y: number },
  ) {
    const selection = this.selection;
    if (!selection) return;
    const { placement } = selection;
    const isResource = placement.name in RESOURCE_MOVE_EVENTS;
    const isNFT = placement.name === "Bud" || placement.name === "Pet";
    const oX = (placement.coordinates.oX ?? 0) + pixelDelta.x;
    const oY = (placement.coordinates.oY ?? 0) + pixelDelta.y;
    this.bridge.dispatch({
      type: getMoveAction(placement.name, this.location),
      ...(isResource
        ? {}
        : isNFT
          ? { nft: placement.name }
          : placement.name === "FarmHand" || placement.name === "Bumpkin"
            ? {}
            : { name: placement.name }),
      coordinates: isResource
        ? { x: target.x, y: target.y }
        : { x: target.x, y: target.y, oX, oY },
      ...(placement.name === "Bumpkin" ? {} : { id: placement.id }),
      ...(isResource ? {} : { location: this.location }),
      // oxlint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    // Track the new saved position locally so further moves chain.
    placement.coordinates = {
      ...placement.coordinates,
      x: target.x,
      y: target.y,
      ...(isResource ? {} : { oX, oY }),
    };
    selection.pixelDelta = { x: 0, y: 0 };
    selection.target = { x: target.x, y: target.y };
    this.publishControls();
  }

  /**
   * Land a queued key move and any pixel nudge now, keeping the selection
   * (and pixel-perfect mode) as they are.
   */
  private commitPending() {
    const selection = this.selection;
    if (!selection) return;
    this.flushPendingCommit();
    const { pixelDelta, placement } = selection;
    if (pixelDelta.x === 0 && pixelDelta.y === 0) return;
    this.dispatchMove(
      { x: placement.coordinates.x, y: placement.coordinates.y },
      pixelDelta,
    );
    // The copy was cut at the old offset; the original redraws at the new.
    this.hidePreview();
    this.setTarget(placement.coordinates.x, placement.coordinates.y);
  }

  /** A queued keyboard move commits now (before a drag or a deselect). */
  private flushPendingCommit() {
    if (!this.selection?.commitTimer) return;
    this.commitMove({ thud: false });
  }

  /**
   * [MovableComponent handleClickOutside] BLUR, committing what the
   * selection was holding first.
   */
  private blurSelection() {
    if (!this.selection) return;
    this.clearSelection();
    this.bridge.landscaping.send({ type: "BLUR" });
  }

  private onSelectionKey(event: KeyboardEvent) {
    // [MovableComponent] keys do nothing while something is being placed.
    if (this.last.placing) return;
    // Deliberately kept: no moving the farm while typing in an input.
    const target = document.activeElement;
    if (target && target.tagName === "INPUT") return;
    if (!this.selection || this.selection.dragging) return;

    let dx = 0;
    let dy = 0;
    if (event.key === "ArrowUp" || event.key === "w") dy = 1;
    else if (event.key === "ArrowDown" || event.key === "s") dy = -1;
    else if (event.key === "ArrowLeft" || event.key === "a") dx = -1;
    else if (event.key === "ArrowRight" || event.key === "d") dx = 1;
    else return;
    event.preventDefault();

    if (this.selection.pixelPerfect) {
      this.nudgePixel(dx, dy);
      return;
    }

    // [MovableComponent keyboard] each key moves the item a tile; the move
    // commits 500ms after the last key (debounced onStop), and the item
    // stays selected.
    const { target: current } = this.selection;
    this.showPreview();
    this.setTarget(current.x + dx, current.y + dy);
    this.selection.commitTimer?.remove();
    this.selection.commitTimer = this.scene.time.delayedCall(
      MOVE_DEBOUNCE_MS,
      () => {
        if (!this.selection) return;
        this.selection.commitTimer = undefined;
        this.commitMove({ thud: false });
      },
    );
  }

  /**
   * One source pixel, clamped to the DOM's +/-8 total [MovableComponent
   * movePixel]. Visual only: the offset is committed once, on deselect.
   */
  private nudgePixel(dx: number, dy: number) {
    if (!this.selection) return;
    const { placement, pixelDelta } = this.selection;
    const savedOX = placement.coordinates.oX ?? 0;
    const savedOY = placement.coordinates.oY ?? 0;
    pixelDelta.x = Phaser.Math.Clamp(
      pixelDelta.x + dx,
      -8 - savedOX,
      8 - savedOX,
    );
    pixelDelta.y = Phaser.Math.Clamp(
      pixelDelta.y + dy,
      -8 - savedOY,
      8 - savedOY,
    );
    if (pixelDelta.x !== 0 || pixelDelta.y !== 0) this.showPreview();
    else this.hidePreview();
    this.setTarget(this.selection.target.x, this.selection.target.y);
  }

  /** [MovableComponent resetPixelOffset] back onto the grid. */
  private resetPixelOffset() {
    const selection = this.selection;
    if (!selection) return;
    const { placement } = selection;
    selection.pixelDelta = { x: 0, y: 0 };
    this.hidePreview();
    const savedOX = placement.coordinates.oX ?? 0;
    const savedOY = placement.coordinates.oY ?? 0;
    if (savedOX !== 0 || savedOY !== 0) {
      // Clears the saved offset: the delta that cancels it.
      this.dispatchMove(
        { x: placement.coordinates.x, y: placement.coordinates.y },
        { x: -savedOX, y: -savedOY },
      );
    }
    this.setTarget(placement.coordinates.x, placement.coordinates.y);
  }

  private togglePixelPerfect() {
    if (!this.selection) return;
    if (!isPixelPerfectAllowedFor(this.selection.placement.name)) return;
    // Leaving pixel-perfect lands the nudges made in it.
    if (this.selection.pixelPerfect) this.commitPending();
    this.selection.pixelPerfect = !this.selection.pixelPerfect;
    this.publishControls();
    this.syncSelectionControls();
  }

  /** Hand the controls a live view of the pixel-perfect state. */
  private publishControls() {
    if (!this.selection || this.selection.solo) {
      this.bridge.landscapingControls.set(null);
      return;
    }
    const { placement, pixelDelta, pixelPerfect } = this.selection;
    const savedOX = placement.coordinates.oX ?? 0;
    const savedOY = placement.coordinates.oY ?? 0;
    this.bridge.landscapingControls.set({
      pixelPerfect,
      togglePixelPerfect: () => this.togglePixelPerfect(),
      nudge: (dx, dy) => this.nudgePixel(dx, dy),
      canNudge: {
        // Game y is inverted: visually up is +y.
        up: pixelDelta.y + savedOY < 8,
        down: pixelDelta.y + savedOY > -8,
        left: pixelDelta.x + savedOX > -8,
        right: pixelDelta.x + savedOX < 8,
      },
      hasOffset:
        savedOX !== 0 ||
        savedOY !== 0 ||
        pixelDelta.x !== 0 ||
        pixelDelta.y !== 0,
      reset: () => this.resetPixelOffset(),
    });
  }

  /**
   * Drop the selection. By default what it was holding is committed first
   * [MovableComponent deselect effect]: a pending key move and the pixel
   * nudge (one move event with the final oX/oY).
   */
  private clearSelection({ commit = true } = {}) {
    const selection = this.selection;
    if (!selection) return;
    if (commit) {
      this.flushPendingCommit();
      const { pixelDelta, placement } = selection;
      if (pixelDelta.x !== 0 || pixelDelta.y !== 0) {
        this.dispatchMove(
          { x: placement.coordinates.x, y: placement.coordinates.y },
          pixelDelta,
        );
      }
    }
    selection.commitTimer?.remove();
    if (selection.dragging) {
      this.scene.farmCamera.panSuspended = false;
      this.scene.input.setDefaultCursor("default");
    }
    if (selection.solo) this.scene.farmCamera.pressClaimed = false;
    if (this.heldWanderId !== undefined) {
      releaseFarmHand(
        this.scene,
        this.heldWanderId,
        selection.placement.coordinates,
      );
      this.heldWanderId = undefined;
    }
    selection.tint.destroy();
    selection.snapshot?.destroy();
    this.selection = undefined;
    this.collisionState = undefined;
    this.selectionControls?.hide();
    this.bridge.landscapingMoving.set(null);
    this.bridge.landscapingControls.set(null);
    this.bridge.anchors.removeAnchor(SELECTION_ANCHOR);
    this.syncAoeOverlays();
  }

  private destroyGhost() {
    // A newer createGhost (or none) owns the art from here.
    this.ghostToken++;
    if (this.stroke) this.endStroke({ apply: false });
    if (!this.ghost) return;
    if (this.ghost.dragging) {
      this.scene.farmCamera.panSuspended = false;
      // [P3-036] a ghost cancelled mid-drag (Escape) leaves no grab cursor.
      this.scene.input.setDefaultCursor("default");
    }
    this.ghost.tint.destroy();
    this.ghost.art?.destroy();
    this.ghost.eraseMark?.destroy();
    this.ghost.npc?.destroy();
    this.ghost = undefined;
    const overlay = this.aoeOverlays.get("ghost");
    if (overlay) {
      this.destroyAoe(overlay);
      this.aoeOverlays.delete("ghost");
    }
    this.placingDim?.destroy();
    this.placingDim = undefined;
    this.bridge.anchors.removeAnchor(GHOST_ANCHOR);
    this.bridge.ghostChrome.set(null);
  }

  /** [Placeable.tsx bg-overlay] the placing dim over the whole board. */
  private showPlacingDim() {
    if (this.placingDim) return;
    const bounds = getGameboardWorldBounds(
      this.bridge.select(
        (state) => state.context.state.inventory["Basic Land"]?.toNumber() ?? 3,
      ),
    );
    this.placingDim = this.scene.add
      .rectangle(
        bounds.x - 1000,
        bounds.y - 1000,
        bounds.width + 2000,
        bounds.height + 2000,
        0x000000,
        0.4,
      )
      .setOrigin(0, 0)
      .setDepth(PLACING_DIM_DEPTH);
    markPhotoUi(this.placingDim);
  }

  private originKey() {
    const origin = this.last.origin;
    return origin ? `${origin.x}|${origin.y}` : "none";
  }

  /** [Placeable.tsx hideHint] a drag or key move dismisses "Drag me". */
  private dismissHint() {
    const key = this.originKey();
    if (this.hintDismissedFor === key) return;
    this.hintDismissedFor = key;
    this.publishGhostChrome();
  }

  private publishGhostChrome() {
    if (!this.ghost) {
      this.bridge.ghostChrome.set(null);
      return;
    }
    const paint = this.isPaintGhost();
    // Every painted cell moves the machine's origin, so a painting ghost
    // keeps its own hint flag instead of the per-origin one.
    const hint = paint
      ? !this.ghost.paintHintDismissed
      : this.hintDismissedFor !== this.originKey();
    const width = placeableDimensions(this.ghost.name).width * WORLD_TILE;
    const current = this.bridge.ghostChrome.get();
    if (
      current?.hint === hint &&
      current.paint === paint &&
      current.pixelPerfect === this.ghostPixelPerfect &&
      current.width === width
    )
      return;
    this.bridge.ghostChrome.set({
      hint,
      paint,
      pixelPerfect: this.ghostPixelPerfect,
      width,
    });
  }

  /**
   * Clear the quick panel's grid converter, but only this controller's: on a
   * floor hop the new floor installs its own before the held old floor is
   * disposed, and the old one must not take it away.
   */
  private releaseGridConverter() {
    if (
      this.gridConverter &&
      getClientToGridOverride() === this.gridConverter
    ) {
      setClientToGridOverride(undefined);
    }
    this.gridConverter = undefined;
  }

  destroy() {
    this.releaseGridConverter();
    this.detachInput?.();
    this.detachInput = undefined;
    this.holdToMove?.destroy();
    this.holdToMove = undefined;
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
    this.subscriptions = [];
    this.child?.unsubscribe();
    this.child = undefined;
    this.clearSelection({ commit: false });
    this.selectionControls?.destroy();
    this.selectionControls = undefined;
    this.hideChrome();
    setProgressBarsConfined(this.scene, false);
    this.placementCache = undefined;
  }
}
