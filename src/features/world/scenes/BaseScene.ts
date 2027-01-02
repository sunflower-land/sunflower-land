import { playActionSound } from "lib/utils/actionSounds";
import { noteControlSound } from "lib/utils/soundVariation";
import Phaser, { type Physics } from "phaser";
import VirtualJoystick from "phaser3-rex-plugins/plugins/virtualjoystick.js";

import { SQUARE_WIDTH } from "features/game/lib/constants";
import { BumpkinContainer } from "../containers/BumpkinContainer";
import { PetContainer } from "../containers/PetContainer";
import type { PetNFTType } from "features/game/types/pets";
import { interactableModalManager } from "../ui/InteractableModals";
import { type NPCName, NPC_WEARABLES } from "lib/npcs";
import { npcModalManager } from "../ui/NPCModals";
import { SUNNYSIDE } from "assets/sunnyside";
import goblinEmblem from "assets/icons/goblin_emblem.webp";
import bumpkinEmblem from "assets/icons/bumpkin_emblem.webp";
import sunflorianEmblem from "assets/icons/sunflorian_emblem.webp";
import nightshadeEmblem from "assets/icons/nightshade_emblem.webp";
import vipIcon from "assets/icons/vip.webp";
import basicIsland from "assets/icons/islands/basic.webp";
import springIsland from "assets/icons/islands/spring.webp";
import desertIsland from "assets/icons/islands/desert.webp";
import volcanoIsland from "assets/icons/islands/volcano.webp";
import swampIsland from "assets/icons/islands/swamp.webp";
import spookyIsland from "assets/icons/islands/spooky.webp";
import crystalIsland from "assets/icons/islands/crystal.webp";
import galaxyIsland from "assets/icons/islands/galaxy.webp";
import marbleIsland from "assets/icons/islands/marble.webp";
import { getPlayerBadgeKey } from "features/game/types/playerBadges";
import {
  cancelDeliveryNavigation,
  getDeliveryNavigation,
} from "../lib/deliveryNavigation";
import { getKeys } from "lib/object";
import type { BumpkinParts } from "lib/utils/tokenUriBuilder";
import type { EventObject } from "xstate";
import { isTouchDevice } from "../lib/device";
import { SPAWNS, type SpawnFromId } from "../lib/spawn";
import { WalkAudioController, hasSceneSound } from "../lib/AudioController";
import { createErrorLogger } from "lib/errorLogger";
import type { Coordinates } from "features/game/expansion/components/MapPlacement";
import type { Footsteps } from "assets/sound-effects/soundEffects";
import type {
  MachineInterpreter as MMOMachineInterpreter,
  SceneId,
} from "../mmoMachine";
import type {
  MicroInteraction,
  Pet,
  Player,
  PlazaRoomState,
} from "../types/Room";
import type {
  FactionName,
  GameState,
  IslandType,
  Order,
} from "features/game/types/game";
import { hasOrderRequirements } from "features/island/delivery/components/Orders";
import { translate } from "lib/i18n/translate";
import type { Room } from "colyseus.js";

import defaultTilesetConfig from "assets/map/tileset.json";

import type { MachineInterpreter } from "features/game/lib/gameMachine";
import type { MachineInterpreter as AuthMachineInterpreter } from "features/auth/lib/authMachine";
import type { PhaserNavMesh } from "phaser-navmesh";
import {
  AUDIO_MUTED_EVENT,
  getAudioMutedSetting,
} from "lib/utils/hooks/useIsAudioMuted";
import {
  AUDIO_VOLUME_EVENT,
  type AudioVolumeEventDetail,
  getVolumeSetting,
} from "lib/utils/hooks/useAudioVolume";
import { NightShaderPipeline } from "../shaders/nightShader";
import {
  PLAZA_SHADER_EVENT,
  type PlazaShader,
  PlazaShaders,
  getPlazaShaderSetting,
} from "lib/utils/hooks/usePlazaShader";
import { playerSelectionListManager } from "../ui/PlayerSelectionList";
import { playerInteractionMenuManager } from "../ui/player/PlayerInteractionMenu";

import { STREAM_REWARD_COOLDOWN } from "../ui/player/StreamReward";
import { hasVipAccess } from "features/game/lib/vipAccess";
import {
  playerModalManager,
  type PlayerModalPlayer,
} from "features/social/lib/playerModalManager";
import { rewardModalManager } from "features/social/lib/rewardModalManager";
import { waveModalManager } from "features/social/lib/waveModalManager";
import { NEW_YEAR_GIFT, NEW_YEAR_TIARA } from "../lib/newYearGift";
import { BONUSES } from "features/game/types/bonuses";
import { keepTrueScroll } from "features/farmEngine/core/trueScroll";
import {
  centredViewportOffset,
  worldScaleForViewport,
} from "../lib/worldScale";
import { nameTagText, setNameTagScale, setNameTagZoom } from "../lib/worldText";
import {
  WORLD_USER_ZOOM_EVENT,
  effectiveWorldUserZoom,
  worldUserZoomRange,
} from "../lib/worldZoom";
import { WorldZoomInput } from "../lib/worldZoomInput";
import { type RosterCollection, SceneRoster } from "../lib/sceneRoster";
import { itemChanges, stateCallbacks } from "../lib/stateCallbacks";
import { isPlazaScaleOn, movementChannelOf } from "../lib/movementRoom";
import { type Sample, decayOffset } from "../lib/snapshotInterpolation";
import {
  type Walker,
  isResting,
  newWalker,
  placeWalker,
  stepWalker,
} from "../lib/remoteWalker";
import { type Area, inAnyArea, remoteInAnyArea } from "../lib/hiddenAreas";
import type { IdleStrolls } from "../lib/idleStroll";
import { newPetFollow, type PetFollow, stepPetFollow } from "../lib/petFollow";
import { worldFramePacer } from "../lib/worldFramePacer";
import { type DetailCandidate, assignCrowdDetail } from "../lib/crowdDetail";
import { pickOutfits } from "../lib/outfitLedger";
import { outfitSheets } from "../lib/outfitSheets";

/** Game event: a world scene finished `create()` and is on screen. */
export const WORLD_SCENE_CREATED = "worldSceneCreated";

export type NPCBumpkin = {
  x: number;
  y: number;
  npc: NPCName;
  direction?: "left" | "right";
  clothing?: BumpkinParts;
  onClick?: () => void;
  hideLabel?: boolean;
};

// 3 Times per second send position to server
const SEND_PACKET_RATE = 10;
const NAME_TAG_OFFSET_PX = 12;

const WALKING_SPEED = 50;

/**
 * World px around the camera view within which other players are animated
 * and depth-sorted. Covers a Bumpkin's size, its name and a frame's travel,
 * and keeps the Streamer Hat range (75 px) on screen on a phone.
 */
const CULL_MARGIN_PX = 32;

/** How often the crowd's detail levels and outfits are re-picked. */
const CROWD_DETAIL_INTERVAL_MS = 250;
/**
 * Outfits are re-picked less often, and a loaded outfit counts this much
 * nearer, so players near the cap's edge don't swap looks (and reload
 * sheets) as the crowd walks about.
 */
const OUTFIT_PICK_INTERVAL_MS = 1000;
const OUTFIT_STICKINESS_PX = 160;
/** How long a tapped player's name stays up. */
const NAME_REVEAL_MS = 3000;
/**
 * World px a new name needs clear around it when a crowd's names are
 * thinned: walkers move between picks, so names placed edge to edge would
 * soon overlap. A name already showing stays until it is really covered.
 */
const NAME_GAP_X_PX = 4;
const NAME_GAP_Y_PX = 2;

/** Where an entry of the scene roster was last drawn, and how. */
type DrawState = {
  x: number;
  y: number;
  /** Where it has walked to on its way to its newest position. */
  walker: Walker;
  /** Correction glide after something else moved it [decayOffset]. */
  offsetX: number;
  offsetY: number;
  /** In a "Hidden" map area at its drawn position; unknown until drawn. */
  inArea?: boolean;
  /** What the drawing last showed, so a move alone costs no field checks. */
  username?: string;
  faction?: string;
  badge?: string;
  clothing?: unknown;
  clothingUpdatedAt?: number;
};

/** Reused for every player's sample each frame. */
const SAMPLE: Sample = { x: 0, y: 0, moving: false };
/** An away player's stroll [idleStroll.ts], kept apart from SAMPLE. */
const STROLL_SAMPLE: Sample = { x: 0, y: 0, moving: false };

/** Where a pet is this frame [petFollow.ts], kept apart from SAMPLE. */
const PET_SAMPLE: Sample = { x: 0, y: 0, moving: false };

/** Space between a name and the AFK tag under it, in CSS px. */
const AFK_TAG_GAP_PX = 1;
/** Space between the sleep icon and "AFK", in CSS px. */
const AFK_ICON_GAP_PX = 2;
export const AFK_SLEEPING_TEXTURE = "afk_sleeping";

type BaseSceneOptions = {
  name: SceneId;
  map: {
    tilesetUrl?: string;
    json: any;
    padding?: [number, number];
    imageKey?: string;
    defaultTilesetConfig?: any;
  };
  mmo?: { enabled: boolean; url?: string; serverId?: string; sceneId?: string };
  controls?: {
    enabled: boolean; // Default to true
  };
  audio?: { fx: { walk_key: Footsteps } };
  player?: { spawn: Coordinates };
};

export const FACTION_NAME_COLORS: Record<FactionName, string> = {
  sunflorians: "#fee761",
  bumpkins: "#528ec9",
  goblins: "#669c82",
  nightshades: "#a878ac",
};

/**
 * Art for each badge a player can show beside their name, by the key the
 * room carries [getPlayerBadgeKey]. An unknown key shows nothing.
 */
const PLAYER_BADGE_IMAGES: Record<string, string> = {
  "faction:goblins": goblinEmblem,
  "faction:bumpkins": bumpkinEmblem,
  "faction:sunflorians": sunflorianEmblem,
  "faction:nightshades": nightshadeEmblem,
  vip: vipIcon,
  "island:basic": basicIsland,
  "island:spring": springIsland,
  "island:desert": desertIsland,
  "island:volcano": volcanoIsland,
  "island:swamp": swampIsland,
  "island:spooky": spookyIsland,
  "island:crystal": crystalIsland,
  "island:galaxy": galaxyIsland,
  "island:marble": marbleIsland,
};
const playerBadgeTexture = (badge: string) => `player_badge_${badge}`;
/** Space between a badge and the name beside it, in CSS px. */
const PLAYER_BADGE_GAP_PX = 2;

type MicroInteractionAction = "wave" | "cheer";
type MicroInteractionResponse =
  | "wave_ack"
  | "wave_cancel"
  | "cheer_ack"
  | "cheer_cancel";

type MicroInteractionState = {
  senderId: number;
  receiverId: number;
  type: MicroInteractionAction | MicroInteractionResponse;
  indicator?: Phaser.GameObjects.Container;
};

type OutgoingMicroInteractionState = {
  timeout: Phaser.Time.TimerEvent;
  indicator?: Phaser.GameObjects.Container;
};

const MICRO_INTERACTION_TIMEOUT_MS = 5000;

/** Lets the NPC modal fade out before the NPC behind it celebrates. */
const NPC_DANCE_DELAY_MS = 300;

/** How close the player comes before an NPC with a delivery waves at them. */
const NPC_GREETING_DISTANCE = 80;
/**
 * How far the player goes before that NPC will wave at them again. Further
 * than the greeting distance, so pacing along its edge doesn't set them off.
 */
const NPC_GREETING_RESET_DISTANCE = 110;

type NPCCelebration = {
  giftedAt: number;
  friendship: number;
  deliveries: number;
};

/**
 * When the NPC was last gifted a flower, their friendship after it, and how
 * many deliveries the player has made to them.
 */
const getNPCCelebration = (game: GameState, npc: NPCName): NPCCelebration => ({
  giftedAt: game.npcs?.[npc]?.friendship?.giftedAt ?? 0,
  friendship: game.npcs?.[npc]?.friendship?.points ?? 0,
  deliveries: game.npcs?.[npc]?.deliveryCount ?? 0,
});

type PendingNPCCelebration = "gift" | "delivery";

const DELIVERY_ARROW_TEXTURE = "delivery_navigation_arrow";
// Distance from the player's centre to the arrow
const DELIVERY_ARROW_RADIUS = 18;
// Matches the distance at which an NPC can be clicked
const DELIVERY_ARROW_HIDE_DISTANCE = 40;
// Screen pixels per sprite pixel
const DELIVERY_ARROW_SCREEN_PIXELS = 3;
// How often the arrow checks its delivery is still open
const DELIVERY_ORDER_CHECK_MS = 500;
// How quickly the arrow turns to face the target (higher is snappier)
const DELIVERY_ARROW_TURN_SPEED = 10;
/** Joystick centre above the screen's bottom edge, in world px (was 35). */
const JOYSTICK_BOTTOM_OFFSET = 60;
/** Joystick base and thumb radii and its dead zone, in world px at zoom 1. */
const JOYSTICK_RADIUS = 15;
const JOYSTICK_THUMB_RADIUS = 7;
const JOYSTICK_FORCE_MIN = 2;

/**
 * The player's own zoom in the world [worldZoom.ts], kept across scene
 * changes for the session like the farm's sharedUserZoom. A separate value
 * from the farm's: the two surfaces' base scales differ (4 vs 2.625 CSS px
 * per art pixel). Each scene draws it clamped to what its map allows.
 */
let rememberedWorldZoom = 1;

const newDrawState = (x: number, y: number): DrawState => ({
  x,
  y,
  walker: newWalker(x, y),
  offsetX: 0,
  offsetY: 0,
  inArea: undefined,
});

const inRect = (
  x: number,
  y: number,
  rect: { left: number; top: number; right: number; bottom: number },
) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

export abstract class BaseScene extends Phaser.Scene {
  abstract sceneId: SceneId;
  eventListener?: (event: EventObject) => void;
  private lastModalOpenTime = 0;

  public joystick?: VirtualJoystick;
  private switchToScene?: SceneId;
  public isCameraFading = false;
  private options: Required<BaseSceneOptions>;

  public map: Phaser.Tilemaps.Tilemap = {} as Phaser.Tilemaps.Tilemap;

  private activeInteractionMenu?: Phaser.GameObjects.Container;
  private activeInteractionTarget?: BumpkinContainer;

  npcs: Partial<Record<NPCName, BumpkinContainer>> = {};
  private npcCelebrations: Partial<Record<NPCName, NPCCelebration>> = {};
  private pendingNPCCelebrations = new Map<NPCName, PendingNPCCelebration[]>();
  private greetedNPCs = new Set<NPCName>();

  currentPlayer: BumpkinContainer | undefined;
  isFacingLeft = false;
  movementAngle: number | undefined;
  serverPosition: { x: number; y: number } = { x: 0, y: 0 };
  packetSentAt = 0;

  playerEntities: { [sessionId: string]: BumpkinContainer } = {};

  private receivedMicroInteractions: Map<number, MicroInteractionState> =
    new Map();
  private outgoingMicroInteractions: Map<
    number,
    OutgoingMicroInteractionState
  > = new Map();

  pets: { [sessionId: string]: PetContainer } = {};

  /**
   * Other players in this scene, kept from the room's change events
   * [SceneRoster]. Created by the first base `updateOtherPlayers`; a scene
   * that overrides it (the community games) keeps the polling passes.
   */
  private roster?: SceneRoster<Player>;
  private petRoster?: SceneRoster<Pet>;
  /** The room the rosters listen to. */
  private rosterRoom?: Room<PlazaRoomState>;
  /** Stops the movement channel's moves reaching the rosters. */
  private stopMovement?: () => void;
  private drawStates = new Map<string, DrawState>();
  /** The room last told the local player's badge, and what it was told. */
  private badgeSentTo: Room<PlazaRoomState> | undefined;
  private badgeSent: string | undefined;
  private petDrawStates = new Map<string, DrawState & { follow: PetFollow }>();
  /**
   * Away players strolling on this client [idleStroll.ts]. Set by scenes
   * that have them (the Plaza).
   */
  protected idleStrolls?: IdleStrolls;
  /** Players whose new outfit waits for their current one to load. */
  private pendingClothing = new Set<string>();
  private localClothingPending = false;
  /** Players wearing the Streamer Hat. */
  private streamers = new Set<string>();
  private lastRosterFrameAt?: number;
  private lastPetFrameAt?: number;
  /** Other players (or pets) walking in view in the last frame. */
  private moversInView = 0;
  /** The "Hidden" map areas' boxes, read once from their colliders. */
  private hiddenAreas?: Area[];
  /** Crowd detail [crowdDetail.ts]: when it was last picked, and who got what. */
  private lastCrowdDetailAt?: number;
  private lastOutfitPickAt?: number;
  private crowdDetailDirty = false;
  /** Players with full detail; undefined until first picked (all shown). */
  private fullDetailPlayers?: Set<string>;
  /** The player under the mouse, and one tapped recently: names shown. */
  private hoveredPlayer?: string;
  private revealedPlayer?: { sessionId: string; until: number };

  colliders?: Phaser.GameObjects.Group;
  triggerColliders?: Phaser.GameObjects.Group;
  hiddenColliders?: Phaser.GameObjects.Group;

  walkAudioController?: WalkAudioController;

  cursorKeys:
    | {
        up: Phaser.Input.Keyboard.Key;
        down: Phaser.Input.Keyboard.Key;
        left: Phaser.Input.Keyboard.Key;
        right: Phaser.Input.Keyboard.Key;
        w?: Phaser.Input.Keyboard.Key;
        s?: Phaser.Input.Keyboard.Key;
        a?: Phaser.Input.Keyboard.Key;
        d?: Phaser.Input.Keyboard.Key;
      }
    | undefined;

  // Advanced server timing - not used
  elapsedTime = 0;
  fixedTimeStep = 1000 / 60;

  currentTick = 0;

  private deliveryArrow?: Phaser.GameObjects.Image;
  // The arrow's current direction, eased towards the target each frame
  private deliveryArrowAngle?: number;
  // When the arrow last checked its delivery is still open
  private deliveryOrderCheckedAt?: number;

  /**
   * CSS px per art pixel: 4, or 3 on narrow screens [worldScale.ts]. Follows
   * the viewport on resize.
   */
  worldScale = this.pickWorldScale(window.innerWidth);

  /** The scale for a viewport this many CSS px wide. Scenes may override. */
  protected pickWorldScale(cssWidth: number): number {
    return worldScaleForViewport(cssWidth);
  }

  /**
   * Buffer px per CSS px: the canvas is drawn at device resolution and shown
   * at `scale.zoom = 1 / DPR` [farmEngine/core/gameConfig.ts]. 1 in a game
   * still drawn at CSS size.
   */
  get renderScale(): number {
    return 1 / (this.game?.scale?.zoom || 1);
  }

  /** The camera zoom at the player's zoom 1: buffer px per art pixel. */
  get baseZoom(): number {
    return this.renderScale * this.worldScale;
  }

  /** The camera zoom: buffer px per art pixel, with the player's zoom. */
  get zoom(): number {
    return this.baseZoom * this.userZoom;
  }

  /**
   * The player's own zoom [worldZoom.ts]: 1 is the default view, down to
   * 0.5 to see more. Scenes whose game depends on a fixed view (the
   * giveaway games) turn it off.
   */
  protected userZoomEnabled = true;
  private userZoom = 1;

  /** The player's zoom, for things held at their CSS size [WORLD_USER_ZOOM_EVENT]. */
  get playerZoom(): number {
    return this.userZoom;
  }
  private zoomInput?: WorldZoomInput;
  /** The canvas size the camera was last fitted to, in buffer px. */
  private fittedCanvas = { width: 0, height: 0 };
  /** Where a camera that doesn't follow the player stays [pinCamera]. */
  private pinnedCentre?: { x: number; y: number };

  /** Hold the camera still on a point, kept there through canvas resizes. */
  protected pinCamera(x: number, y: number) {
    const camera = this.cameras.main;
    camera.stopFollow();
    camera.centerOn(x, y);
    this.pinnedCentre = { x, y };
  }

  /** Runs after the camera is refitted to a resized canvas. */
  protected onCanvasRefit() {
    // For scenes laid out from the canvas size
  }

  /** How far this viewport may zoom out on this scene's map. */
  private userZoomRange() {
    if (!this.userZoomEnabled) return { min: 1, max: 1 };
    const cssPerBuffer = 1 / this.renderScale;
    return worldUserZoomRange({
      cssWidth: this.scale.width * cssPerBuffer,
      cssHeight: this.scale.height * cssPerBuffer,
      worldScale: this.worldScale,
      mapWidth: this.map.width * SQUARE_WIDTH,
      mapHeight: this.map.height * SQUARE_WIDTH,
    });
  }

  /** Draw at a new player zoom, clamped to this scene's range. */
  private setUserZoom(zoom: number) {
    const next = effectiveWorldUserZoom(
      zoom,
      this.userZoomRange(),
      this.userZoomEnabled,
    );
    if (next === this.userZoom) return;
    this.userZoom = next;
    rememberedWorldZoom = next;
    this.fitCamera();
    this.rescaleWorldText();
    this.layoutJoystick();
  }

  layers: Record<string, Phaser.Tilemaps.TilemapLayer> = {};

  onCollision: Record<
    string,
    Phaser.Types.Physics.Arcade.ArcadePhysicsCallback
  > = {};
  otherDiggers: Map<string, { x: number; y: number }> = new Map();
  /**
   * navMesh can be used to find paths between two points. The map will need to have
   * a layer of "walkable rectangles" that the player can walk on.
   * ref: https://github.com/mikewesthad/navmesh
   */
  navMesh: PhaserNavMesh | undefined;

  constructor(options: BaseSceneOptions) {
    if (!options.name) {
      throw new Error("Missing name in config");
    }

    const defaultedOptions: Required<BaseSceneOptions> = {
      ...options,
      name: options.name,
      audio: options.audio ?? { fx: { walk_key: "wood_footstep" } },
      controls: options.controls ?? { enabled: true },
      mmo: options.mmo ?? { enabled: true },
      player: options.player ?? { spawn: { x: 0, y: 0 } },
    };

    super(defaultedOptions.name);

    this.options = defaultedOptions;
  }

  private onAudioMuted = (event: CustomEvent) => {
    this.sound.mute = event.detail;
  };

  private onAudioVolume = (event: CustomEvent<AudioVolumeEventDetail>) => {
    if (event.detail.setting === "effects") {
      this.sound.volume = event.detail.value;
    }
  };

  /**
   * Changes the shader when the event is triggered.
   * @param event The event.
   */
  private onSetPlazaShader = (event: CustomEvent) => {
    if (!this.cameras.main) return;

    const plazaShader = event.detail as PlazaShader;

    // reset shader if no shader is selected
    if (plazaShader === "none" && this.cameras.main.hasPostPipeline) {
      this.cameras.main.resetPostPipeline();
      return;
    }

    const existingPipelines = this.cameras.main.postPipelines;
    const existingSamePipelines = existingPipelines.filter(
      (pipeline) => pipeline.name === plazaShader,
    );
    const existingOtherPipelines = existingPipelines.filter(
      (pipeline) => pipeline.name !== plazaShader,
    );

    // add the shader if it doesn't exist
    if (existingSamePipelines.length === 0) {
      this.cameras.main.setPostPipeline(plazaShader);
    }

    // remove other shaders
    if (existingOtherPipelines.length > 0) {
      existingOtherPipelines.forEach((pipeline) =>
        this.cameras.main.removePostPipeline(pipeline),
      );
    }
  };

  /**
   * Initializes the shaders and listeners.
   */
  private initializeShaders = () => {
    const rendererPipelines = (
      this.renderer as Phaser.Renderer.WebGL.WebGLRenderer
    ).pipelines;

    // define all shaders here
    const shaderActions: Record<PlazaShader, () => void> = {
      none: () => undefined,
      night: () =>
        rendererPipelines?.addPostPipeline("night", NightShaderPipeline),
      // add other shaders here
    };

    // add all shaders to pipeline
    const plazaShaders = Object.keys(PlazaShaders) as PlazaShader[];
    plazaShaders.forEach((shader) => {
      shaderActions[shader]?.();
    });

    // add event listener for settings
    window.addEventListener(PLAZA_SHADER_EVENT as any, this.onSetPlazaShader);
    this.onSetPlazaShader({ detail: getPlazaShaderSetting() } as CustomEvent);
  };

  /**
   * Updates the shaders.
   */
  updateShaders = () => {
    // get pipeline
    const nightShaderPipeline = this.cameras.main.getPostPipeline(
      "night",
    ) as NightShaderPipeline;
    if (!nightShaderPipeline || !this.currentPlayer) return;

    // calculate the player's position relative to the camera
    const mapWidth = this.map.widthInPixels;
    const mapHeight = this.map.heightInPixels;
    const screenWidth = this.cameras.main.worldView.width;
    const screenHeight = this.cameras.main.worldView.height;
    const worldViewX = this.cameras.main.worldView.x;
    const worldViewY = this.cameras.main.worldView.y;
    const offsetX = Math.max(0, (screenWidth - mapWidth) / 2);
    const offsetY = Math.max(0, (screenHeight - mapHeight) / 2);

    const relativeX =
      (this.currentPlayer.x - worldViewX + offsetX) / screenWidth;
    const relativeY =
      (this.currentPlayer.y - worldViewY + offsetY) / screenHeight;

    // set light sources
    nightShaderPipeline.lightSources = [{ x: relativeX, y: relativeY }];
    // The light covers the same patch of world at any zoom.
    nightShaderPipeline.lightScale = this.userZoom;
  };

  preload() {
    this.load.image(DELIVERY_ARROW_TEXTURE, SUNNYSIDE.icons.arrow_up);
    Object.entries(PLAYER_BADGE_IMAGES).forEach(([badge, url]) => {
      const key = playerBadgeTexture(badge);
      if (!this.textures.exists(key)) this.load.image(key, url);
    });
    this.load.spritesheet("love_aura", "world/love_aura.png", {
      frameWidth: 20,
      frameHeight: 19,
    });

    if (this.options.map?.json) {
      const json = {
        ...this.options.map.json,
        tilesets:
          this.options.map.defaultTilesetConfig ??
          defaultTilesetConfig.tilesets,
      };
      this.load.tilemapTiledJSON(this.options.name, json);
    }
  }

  create() {
    const errorLogger = createErrorLogger("phaser_base_scene", Number(this.id));

    // Phaser fires CREATE only once the whole create() chain has returned,
    // subclass setup and the nav mesh included, so the scene is on screen
    // (Phaser.tsx listens, for analytics). A throw anywhere stops it.
    this.events.once(Phaser.Scenes.Events.CREATE, () =>
      this.game.events.emit(WORLD_SCENE_CREATED),
    );

    try {
      this.initialiseMap();
      this.initialiseSounds();

      this.initializeShaders();

      // set audio mute state and volume, and listen for changes
      this.sound.mute = getAudioMutedSetting();
      this.sound.volume = getVolumeSetting("effects");
      window.addEventListener(AUDIO_MUTED_EVENT as any, this.onAudioMuted);
      window.addEventListener(AUDIO_VOLUME_EVENT as any, this.onAudioVolume);
      const removeAudioListeners = () => {
        window.removeEventListener(AUDIO_MUTED_EVENT as any, this.onAudioMuted);
        window.removeEventListener(
          AUDIO_VOLUME_EVENT as any,
          this.onAudioVolume,
        );
      };
      // Leaving the World destroys the game without a "shutdown" event
      this.events.once("shutdown", removeAudioListeners);
      this.events.once("destroy", removeAudioListeners);

      if (this.options.mmo.enabled) {
        this.initialiseMMO();
      }

      if (this.options.controls.enabled) {
        this.initialiseControls();
      }

      // Boot-time override stashed by Phaser.tsx when the world component
      // was mounted via `navigate(..., { state: { previousSceneId } })`.
      // Used once for the very first scene load (the route-change effect in
      // Phaser.tsx handles subsequent navigations).
      const initialPreviousSceneId = this.registry.get(
        "initialPreviousSceneId",
      ) as SpawnFromId | undefined;
      if (initialPreviousSceneId) {
        this.registry.remove("initialPreviousSceneId");
      }

      const from: SpawnFromId | undefined =
        initialPreviousSceneId ??
        this.mmoService?.getSnapshot().context.previousSceneId ??
        undefined;

      let spawn = this.options.player.spawn;

      const spawns = SPAWNS(this.gameState.bumpkin?.experience);
      if (spawns[this.sceneId]) {
        spawn =
          (from && spawns[this.sceneId][from]) ?? spawns[this.sceneId].default;
      }

      this.createPlayer({
        x: spawn.x ?? 0,
        y: spawn.y ?? 0,
        // gameService
        farmId: Number(this.id),
        faction: this.gameState.faction?.name,
        badge: getPlayerBadgeKey({ game: this.gameState, now: Date.now() }),
        username: this.username,
        isCurrentPlayer: true,
        // gameService
        clothing: {
          ...(this.gameState.bumpkin?.equipped as BumpkinParts),
          updatedAt: 0,
        },
        experience: this.gameState.bumpkin?.experience ?? 0,
        totalDeliveries: this.gameState.delivery.fulfilledCount ?? 0,
        dailyStreak: this.gameState.dailyRewards?.streaks ?? 0,
        isVip: hasVipAccess({ game: this.gameState, now: Date.now() }),
        createdAt: this.gameState.createdAt,
        islandType: this.gameState.island.type,
      });

      this.initialiseCamera();

      // Navigation only lives inside the target's scene: leaving it (to
      // another scene or back to the farm) ends it.
      // After physics has moved the player this frame, so the arrow
      // doesn't trail a frame behind while walking
      this.events.on("postupdate", this.updateDeliveryArrow, this);
      // Badges in their own pass: scenes that replace update() or
      // updatePlayer() (the beach's dig area, the giveaway games) still get them
      this.events.on("postupdate", this.updatePlayerBadges, this);
      this.events.once("shutdown", () =>
        this.events.off("postupdate", this.updatePlayerBadges, this),
      );

      const endNavigationInThisScene = () => {
        this.events.off("postupdate", this.updateDeliveryArrow, this);
        const navigation = getDeliveryNavigation();
        if (navigation && this.npcs[navigation.npc]) {
          cancelDeliveryNavigation();
        }
        this.deliveryArrow = undefined;
        this.deliveryArrowAngle = undefined;
        this.deliveryOrderCheckedAt = undefined;
      };
      this.events.once("shutdown", endNavigationInThisScene);
      this.events.once("destroy", endNavigationInThisScene);

      // When game state updates (e.g. after completing a delivery), refresh NPC delivery icons
      this.game.events.on("gameStateUpdated", this.refreshDeliveryIcons, this);
      this.game.events.on("gameStateUpdated", this.celebrateNPCs, this);
      const stopListeningToNPCModal = npcModalManager.onClose(
        this.playPendingNPCCelebrations,
      );
      this.events.once("shutdown", () => {
        this.game.events.off("gameStateUpdated", this.refreshDeliveryIcons);
        this.game.events.off("gameStateUpdated", this.celebrateNPCs, this);
        stopListeningToNPCModal();
        this.pendingNPCCelebrations.clear();
        this.npcCelebrations = {};
        this.greetedNPCs.clear();
      });

      // The rosters and their drawings go with the scene; the next visit
      // builds them again from the room.
      this.hiddenAreas = undefined;
      this.events.once("shutdown", this.onRosterShutdown, this);
      this.events.once("destroy", this.onRosterShutdown, this);

      // Full frame rate while anything in view moves [worldFramePacer.ts].
      const stopPacing = worldFramePacer(this.game)?.addActivitySource(() =>
        this.isMovingInView(),
      );
      if (stopPacing) {
        this.events.once("shutdown", stopPacing);
        this.events.once("destroy", stopPacing);
      }

      // handles player modal
      // get all player under the pointer click
      this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        // ignore click if the joystick is active
        if (this.joystick?.pointer) return;
        // A second finger makes the press a pinch, not a click.
        if (this.zoomInput?.isPinching) return;

        const clickedObjects = this.input.hitTestPointer(pointer);

        // If an interaction menu is open and the click happened outside of it,
        // close the menu.
        if (this.activeInteractionMenu) {
          const menu = this.activeInteractionMenu;
          const clickInsideMenu = clickedObjects.some((obj) => {
            let current = obj as Phaser.GameObjects.GameObject | null;

            // Traverse up the parentContainer chain so any descendant of the
            // menu (not just direct children) is treated as "inside" the menu.
            while (current) {
              if (current === menu) return true;

              const withParent = current as Phaser.GameObjects.GameObject & {
                parentContainer?: Phaser.GameObjects.Container | null;
              };

              current =
                (withParent.parentContainer as Phaser.GameObjects.GameObject | null) ??
                null;
            }

            return false;
          });

          if (!clickInsideMenu) {
            menu.destroy();
            this.activeInteractionMenu = undefined;
            this.activeInteractionTarget = undefined;
          }
        }

        playerInteractionMenuManager.close();

        // Other players under the pointer: the crowd [playersAt], and any
        // drawn with their own hit area (the community games).
        const crowdHits = this.playersAt(pointer);
        const clickedBumpkins = [
          ...crowdHits,
          ...clickedObjects.filter((clickedObject) => {
            if (!(clickedObject instanceof BumpkinContainer)) return false;
            if (crowdHits.includes(clickedObject)) return false;

            return (
              (clickedObject.farmId !== this.id ||
                (clickedObject.farmId === this.id &&
                  this.gameState.bumpkin.equipped.shirt === "Gift Giver")) &&
              clickedObject.farmId !== undefined
            );
          }),
        ] as BumpkinContainer[];
        this.revealName(crowdHits, pointer);

        if (clickedBumpkins.length === 0) return;

        const players = clickedBumpkins.map((clickedBumpkin) => {
          const {
            farmId,
            clothing,
            totalDeliveries,
            dailyStreak,
            isVip,
            createdAt,
            faction,
            islandType,
            experience,
            username,
          } = clickedBumpkin;
          return {
            farmId: farmId as number,
            clothing,
            experience: experience as number,
            username: username as string,
            faction,
            totalDeliveries: totalDeliveries as number,
            dailyStreak: dailyStreak as number,
            isVip: isVip as boolean,
            createdAt: createdAt as number,
            islandType: islandType as IslandType,
          };
        });

        if (clickedBumpkins.length === 1) {
          const distance = Phaser.Math.Distance.BetweenPoints(
            this.currentPlayer as BumpkinContainer,
            clickedBumpkins[0],
          );

          if (distance > 50) {
            this.currentPlayer?.speak(translate("base.far.away"));
            playActionSound("refuse");
            return;
          }

          const player = players[0];
          const target = clickedBumpkins[0];
          const existing = target.getByName("interactionMenu") as
            | Phaser.GameObjects.Container
            | undefined;

          if (!existing) {
            this.showInteractionMenu(player, target);
          }

          return;
        }

        // Check distance for all clicked bumpkins
        const closestBumpkin = clickedBumpkins.reduce((closest, current) => {
          const closestDistance = Phaser.Math.Distance.BetweenPoints(
            this.currentPlayer as BumpkinContainer,
            closest,
          );
          const currentDistance = Phaser.Math.Distance.BetweenPoints(
            this.currentPlayer as BumpkinContainer,
            current,
          );
          return currentDistance < closestDistance ? current : closest;
        });

        const closestDistance = Phaser.Math.Distance.BetweenPoints(
          this.currentPlayer as BumpkinContainer,
          closestBumpkin,
        );

        if (closestDistance > 50) {
          this.currentPlayer?.speak(translate("base.far.away"));
          playActionSound("refuse");
          return;
        }

        playerSelectionListManager.open(players);
      });

      // A pointer over another player shows their name (and the hand cursor).
      const onPointerMove = (pointer: Phaser.Input.Pointer) =>
        this.hoverPlayers(pointer);
      this.input.on("pointermove", onPointerMove);
      this.events.once("shutdown", () => {
        this.input.off("pointermove", onPointerMove);
        if (this.hoveredPlayer) this.input.setDefaultCursor("");
        this.hoveredPlayer = undefined;
      });

      // this.physics.world.fixedStep = false; // activates sync
      // this.physics.world.fixedStep = true; // deactivates sync (default)
    } catch (error) {
      errorLogger(error as Error);
    }

    this.setUpNavMesh();
  }

  public setUpNavMesh = () => {
    const meshLayer = this.map.getObjectLayer("NavMesh");
    if (!meshLayer) return;

    this.navMesh = this.navMeshPlugin.buildMeshFromTiled(
      "NavMesh",
      meshLayer,
      16,
    );
  };

  private openPlayerProfile(player: PlayerModalPlayer) {
    if (
      player.clothing?.hat === "Streamer Hat" ||
      player.clothing?.shirt === "Gift Giver"
    ) {
      rewardModalManager.open(player);
      return;
    }

    playerModalManager.open(player);
  }

  private createRoundIconButton(x: number, y: number, icon: string) {
    const container = this.add.container(x, y);
    const buttonImage = this.add.image(0, 0, "round_button");
    const iconImage = this.add.image(0, 0, icon);
    iconImage.setDisplaySize(6, 6);
    container.add(buttonImage);
    container.add(iconImage);
    buttonImage.setDisplaySize(14, 14);
    buttonImage.setInteractive();
    buttonImage.on("pointerdown", () => {
      playActionSound("press");
      buttonImage.setTexture("round_button_pressed");
    });
    buttonImage.on("pointerup", () => {
      buttonImage.setTexture("round_button");
    });
    // Dragged off before letting go
    buttonImage.on("pointerout", () => {
      buttonImage.setTexture("round_button");
    });

    return { container, buttonImage, iconImage };
  }

  // micro interactions code

  private canCheerBumpkin(receiverId: number) {
    const today = new Date().toISOString().split("T")[0];

    if (this.gameState.socialFarming.cheersGiven.date !== today) return true;

    return !this.gameState.socialFarming.cheersGiven.farms.includes(receiverId);
  }

  private updateInteractionTargetProximity() {
    if (!this.currentPlayer) return;

    // If we no longer have a valid menu/target, clear any stale references
    if (!this.activeInteractionMenu || !this.activeInteractionTarget) {
      this.activeInteractionMenu = undefined;
      this.activeInteractionTarget = undefined;
      return;
    }

    // If either the menu or the target bumpkin has been destroyed/despawned,
    // clear the state and avoid accessing a destroyed entity.
    if (
      !this.activeInteractionMenu.active ||
      !this.activeInteractionTarget.active
    ) {
      this.activeInteractionMenu = undefined;
      this.activeInteractionTarget = undefined;
      return;
    }

    const distance = Phaser.Math.Distance.BetweenPoints(
      this.currentPlayer as BumpkinContainer,
      this.activeInteractionTarget,
    );

    if (distance > 50) {
      this.activeInteractionMenu.destroy();
      this.activeInteractionTarget = undefined;
      this.activeInteractionMenu = undefined;
      return;
    }
  }

  private showInteractionMenu(
    player: PlayerModalPlayer,
    target: BumpkinContainer,
  ) {
    // Destroy any existing menu anywhere
    if (this.activeInteractionMenu && this.activeInteractionMenu.active) {
      this.activeInteractionMenu.destroy();
      this.activeInteractionTarget = undefined;
      this.activeInteractionMenu = undefined;
    }

    // If there is already a pending micro interaction from this target player
    // *towards* the current player, don't allow opening an interaction menu on
    // them. This keeps the flow focused on responding to the existing request.
    const currentFarmId = this.currentPlayer?.farmId;
    const targetFarmId = target.farmId;
    if (currentFarmId && targetFarmId) {
      const pendingForUs = this.receivedMicroInteractions.get(currentFarmId);
      if (pendingForUs && pendingForUs.senderId === targetFarmId) {
        return;
      }
    }

    // 2. Container positioned above the head, in *local* coordinates
    const menu = this.add.container(0, -20);
    menu.setName("interactionMenu");
    playActionSound("press");
    this.activeInteractionMenu = menu;
    this.activeInteractionTarget = target;

    const canCheer = target.farmId && this.canCheerBumpkin(target.farmId);

    const totalButtons = canCheer ? 3 : 2;
    const spacing = totalButtons === 3 ? 14 : 16; // distance between buttons (horizontal)
    const verticalSpacing = totalButtons === 3 ? 5 : 0;

    // Compute positions so:
    // - With 3 buttons: [-spacing, 0, +spacing]
    // - With 2 buttons: [-spacing/2, +spacing/2]
    let detailsX: number;
    let waveX: number;
    let cheerX: number | null = null;

    if (totalButtons === 3) {
      detailsX = -spacing;
      waveX = 0;
      cheerX = spacing;
    } else {
      detailsX = -spacing / 2;
      waveX = spacing / 2;
    }

    // Left button - "details"
    const { container: detailsBtnContainer, buttonImage: detailsBtn } =
      this.createRoundIconButton(detailsX, verticalSpacing, "player_small");
    detailsBtn.on("pointerup", () => {
      detailsBtn.setTexture("round_button");
      // However long the press was held, the panel it opens stays silent
      noteControlSound();
      this.openPlayerProfile(player);
      const existing = target.getByName("interactionMenu") as
        | Phaser.GameObjects.Container
        | undefined;
      existing?.destroy();
    });

    // middle/right button - "wave"
    const { container: waveBtnContainer, buttonImage: waveBtn } =
      this.createRoundIconButton(waveX, 0, "hand_wave");

    waveBtn.on("pointerup", () => {
      this.requestMicroInteraction(target, "wave");
      const existing = target.getByName("interactionMenu") as
        | Phaser.GameObjects.Container
        | undefined;
      existing?.destroy();
    });

    // right button - "cheer"
    let cheerBtnContainer: Phaser.GameObjects.Container | undefined;
    if (canCheer) {
      const { container, buttonImage: cheerBtn } = this.createRoundIconButton(
        cheerX ?? spacing,
        verticalSpacing,
        "cheer",
      );
      cheerBtnContainer = container;

      cheerBtn.on("pointerup", () => {
        this.requestMicroInteraction(target, "cheer");
        const existing = target.getByName("interactionMenu") as
          | Phaser.GameObjects.Container
          | undefined;
        existing?.destroy();
      });
    }

    const menuButtons = [detailsBtnContainer, waveBtnContainer];
    if (cheerBtnContainer) {
      menuButtons.push(cheerBtnContainer);
    }

    menu.add(menuButtons);

    menu.y = 4; // roughly where their body is
    menu.alpha = 0;
    menu.scale = 0.6;

    target.add(menu);
    target.bringToTop(menu);

    // Tween up above the head
    this.tweens.add({
      targets: menu,
      y: -18, // final position above the head
      alpha: 1,
      scale: 1,
      duration: 220,
      ease: "Back.Out",
    });
  }
  protected requestMicroInteraction(
    target: BumpkinContainer,
    interaction: "wave" | "cheer",
  ) {
    const senderFarmId = this.currentPlayer?.farmId;
    const receiverFarmId = target.farmId;

    // Must have two valid and different farm ids
    if (!senderFarmId || !receiverFarmId) return;
    if (senderFarmId === receiverFarmId) {
      return;
    }

    // Only allow a single pending hello for a given receiver at a time
    if (this.receivedMicroInteractions.has(receiverFarmId)) {
      // Don't spam
      return;
    }

    if (this.outgoingMicroInteractions.has(receiverFarmId)) {
      // Don't spam
      return;
    }

    // Send micro interaction request to the server (sender -> receiver)
    this.sendMicroInteraction(interaction, senderFarmId, receiverFarmId);

    // Show a local, non-clickable indicator above the receiver so the sender
    // knows their interaction is pending.
    const outgoingIndicator = this.createOutgoingMicroInteractionIndicator(
      target,
      interaction,
    );

    // Auto cancel the event after 5 seconds if no acknowledgement is received
    const timeout = this.time.addEvent({
      delay: MICRO_INTERACTION_TIMEOUT_MS,
      callback: () => {
        if (!this.outgoingMicroInteractions.has(receiverFarmId)) {
          return;
        }

        this.sendMicroInteraction(
          `${interaction}_cancel`,
          senderFarmId,
          receiverFarmId,
        );
        this.clearOutgoingMicroInteractionRequest(receiverFarmId);
      },
    });

    this.outgoingMicroInteractions.set(receiverFarmId, {
      timeout,
      indicator: outgoingIndicator,
    });
    return;
  }

  private sendMicroInteraction(
    type:
      | "wave"
      | "wave_ack"
      | "wave_cancel"
      | "cheer"
      | "cheer_ack"
      | "cheer_cancel",
    senderId: number,
    receiverId: number,
  ) {
    this.mmoServer?.send(0, {
      microInteraction: {
        type,
        senderId,
        receiverId,
        sentAt: Date.now(),
        sceneId: this.options.name,
      },
    });
  }

  // Renders a local, non-clickable indicator above the receiver bumpkin
  // so the initiator can see that their micro interaction is pending.
  private createOutgoingMicroInteractionIndicator(
    target: BumpkinContainer,
    type: MicroInteractionAction,
  ) {
    const existingIndicator = target.getByName(
      "outgoingMicroInteractionIndicator",
    ) as Phaser.GameObjects.Container | undefined;
    existingIndicator?.destroy();

    const icon = type === "wave" ? "hand_wave" : "cheer";

    const indicator = this.add.container(0, -20);
    indicator.setName("outgoingMicroInteractionIndicator");

    const iconImage = this.add.image(0, 0, icon);
    iconImage.setDisplaySize(8, 8);
    indicator.add(iconImage);

    indicator.y = 4; // roughly where their body is
    indicator.alpha = 0.8;
    indicator.scale = 1;

    target.add(indicator);
    target.bringToTop(indicator);

    // Tween up above the head
    this.tweens.add({
      targets: indicator,
      y: -16, // final position above the head
      duration: 220,
      ease: "Back.Out",
    });

    this.tweens.add({
      targets: indicator,
      scale: 1.1,
      duration: 500,
      ease: "Linear",
      repeat: -1,
      yoyo: true,
    });

    return indicator;
  }

  // Renders a lightweight clickable indicator above the receiver bumpkin.
  private createMicroInteractionIndicator(
    target: BumpkinContainer,
    type: MicroInteractionAction,
    senderId: number,
    receiverId: number,
  ) {
    // Destroy any existing menu on this target
    const existingIndicator = target.getByName("microInteractionIndicator") as
      | Phaser.GameObjects.Container
      | undefined;
    existingIndicator?.destroy();

    const icon = type === "wave" ? "hand_wave" : "cheer";

    const indicator = this.add.container(0, -20);
    indicator.setName("microInteractionIndicator");

    const { container: indicatorBtnContainer, buttonImage: indicatorBtn } =
      this.createRoundIconButton(0, 0, icon);

    indicatorBtn.on("pointerup", () => {
      this.sendMicroInteraction(`${type}_ack`, senderId, receiverId);
      indicator.destroy();
    });

    indicator.add(indicatorBtnContainer);

    indicator.y = 4; // roughly where their body is
    indicator.alpha = 0;
    indicator.scale = 0.6;

    target.add(indicator);
    target.bringToTop(indicator);

    // Tween up above the head
    this.tweens.add({
      targets: indicator,
      y: -16, // final position above the head
      alpha: 1,
      scale: 1,
      duration: 220,
      ease: "Back.Out",
    });

    this.tweens.add({
      targets: indicator,
      scale: 0.9,
      delay: 220,
      duration: 500,
      ease: "Linear",
      repeat: -1,
      yoyo: true,
    });

    return { indicator };
  }

  // Handle the action coming from the server
  private handleMicroInteractionAction(action: MicroInteraction) {
    if (action.sceneId && action.sceneId !== this.options.name) return;
    if (action.sentAt && action.sentAt < Date.now() - 5000) return;

    const { receiverId, senderId } = action;

    const target = this.findBumpkinByFarmId(senderId);
    if (!target) return;

    const type = action.type.includes("ack")
      ? "acknowledged"
      : action.type.includes("cancel")
        ? "cancelled"
        : "action";

    switch (type) {
      case "action": {
        const isReceiver = this.currentPlayer?.farmId === receiverId;

        if (isReceiver) {
          // If we are the receiver and currently have an interaction menu open
          // (e.g. we were inspecting or initiating something ourselves), close it
          // so we can clearly see and respond to the incoming request.
          if (this.activeInteractionMenu) {
            this.activeInteractionMenu.destroy();
            this.activeInteractionMenu = undefined;
            this.activeInteractionTarget = undefined;
          }

          // Clear any stale pending interaction for this receiver before showing
          // the new one, so we always surface the latest request.
          const existing = this.receivedMicroInteractions.get(receiverId);
          if (existing?.indicator) {
            this.destroyMicroInteractionIndicator(existing.indicator);
          }
          if (existing) {
            this.receivedMicroInteractions.delete(receiverId);
          }

          const { indicator } = this.createMicroInteractionIndicator(
            target,
            action.type as MicroInteractionAction,
            senderId,
            receiverId,
          );

          this.receivedMicroInteractions.set(receiverId, {
            senderId,
            receiverId,
            type: action.type,
            indicator,
          });
        }

        break;
      }
      case "acknowledged": {
        if (this.currentPlayer?.farmId === senderId) {
          // Stop the initiator's local timeout
          this.clearOutgoingMicroInteractionRequest(receiverId);
        }

        if (this.currentPlayer?.farmId === receiverId) {
          const pending = this.receivedMicroInteractions.get(receiverId);
          // Only clear if this ack corresponds to the current pending sender.
          // Otherwise this is a stale ack from an older interaction.
          if (pending && pending.senderId === senderId) {
            this.receivedMicroInteractions.delete(receiverId);
            this.destroyMicroInteractionIndicator(pending.indicator);
          }
        }

        // Trigger interaction between the two bumpkins
        this.triggerInteraction(
          senderId,
          receiverId,
          action.type as MicroInteractionResponse,
        );
        break;
      }
      case "cancelled": {
        if (this.currentPlayer?.farmId !== receiverId) return;
        // Cancel sent from the sender after their timeout
        const pending = this.receivedMicroInteractions.get(receiverId);
        // Only cancel if the current pending request is from the cancelling sender.
        // This prevents a late cancel from wiping a newer pending request.
        if (!pending || pending.senderId !== senderId) return;

        this.cancelMicroInteraction(receiverId, "timeout");
        break;
      }
      default:
        break;
    }
  }

  private cancelMicroInteraction(
    receiverFarmId: number,
    reason: "timeout" | "despawn" | "initiatorLeft",
  ) {
    const interaction = this.receivedMicroInteractions.get(receiverFarmId);
    if (!interaction) return;

    this.receivedMicroInteractions.delete(receiverFarmId);
    this.destroyMicroInteractionIndicator(interaction.indicator);

    const sender = this.findBumpkinByFarmId(interaction.senderId);

    if (reason === "timeout") {
      sender?.speak(translate("microInteraction.maybe.later"));
    }
  }

  private destroyMicroInteractionIndicator(
    indicator?: Phaser.GameObjects.Container,
  ) {
    if (!indicator || !indicator.active) return;

    indicator.removeAll(true);
    indicator.destroy();
  }

  private triggerInteraction(
    senderId: number,
    receiverId: number,
    interaction: MicroInteractionResponse,
  ) {
    const sender = this.findBumpkinByFarmId(senderId);
    const receiver = this.findBumpkinByFarmId(receiverId);

    if (!sender || !receiver) return;

    this.faceReceiverTowardSender(receiver, sender);
    this.faceSenderTowardReceiver(sender, receiver);

    this.interact(sender, interaction);
    this.interact(receiver, interaction);

    if (
      this.currentPlayer &&
      (this.currentPlayer.farmId === senderId ||
        this.currentPlayer.farmId === receiverId)
    ) {
      switch (interaction) {
        case "wave_ack": {
          sender.speak(translate("microInteraction.great.to.see.you"));
          playActionSound("cheer");
          receiver.speak(translate("microInteraction.hey.there"));

          // Determine the other participant for wave tracking
          const currentFarmId = this.currentPlayer?.farmId;
          const otherFarmId =
            currentFarmId === senderId ? receiverId : senderId;

          let shouldShowSocialPointReaction = false;

          if (currentFarmId && otherFarmId) {
            // Mirror the bumpkinWave logic to determine whether this wave
            // will actually award a social point for the current player.
            const socialFarming = this.gameState.socialFarming;
            const today = new Date().toISOString().split("T")[0];

            const waves = socialFarming.waves;
            const isToday = waves?.date === today;
            const farmsToday = isToday ? (waves?.farms ?? []) : [];

            const hasAlreadyWavedThisPlayerToday =
              farmsToday.includes(otherFarmId);
            const hasReachedDailyWaveLimit = farmsToday.length >= 20;

            shouldShowSocialPointReaction =
              !hasAlreadyWavedThisPlayerToday && !hasReachedDailyWaveLimit;

            // Award social points via the game machine (subject to daily limits)
            this.gameService?.send({
              type: "bumpkin.wave",
              otherFarmId,
            });
          }

          // Visual feedback for a successful social interaction:
          // only show the Social Point reaction if this wave is expected
          // to actually grant a point to the current player.
          if (shouldShowSocialPointReaction) {
            setTimeout(() => {
              this.mmoServer?.send(0, {
                reaction: {
                  reaction: "Social Point",
                  quantity: 1,
                },
              });
              // Wait for the speech bubble to be gone
            }, 5000);
          }

          // Show tiara claim prompt to the sender when waving at a tiara-wearing player
          if (currentFarmId === senderId) this.offerTiara(sender, receiver);

          break;
        }
        case "cheer_ack":
          sender.speak(translate("microInteraction.here.s.a.cheer.for.you"));
          playActionSound("cheer");
          setTimeout(() => {
            receiver.speak(translate("microInteraction.thanks"));
          }, 1000);
          if (this.currentPlayer?.farmId === receiverId) {
            setTimeout(() => {
              this.mmoServer?.send(0, {
                reaction: {
                  reaction: "Social Point",
                  quantity: 3,
                },
              });
              // Wait for the speech bubble to be gone
            }, 5000);
          }
          if (this.currentPlayer?.farmId === senderId) {
            this.gameService?.send({
              type: "farm.cheered",
              effect: {
                type: "farm.cheered",
                cheeredFarmId: receiverId,
              },
            });
            setTimeout(() => {
              this.mmoServer?.send(0, {
                reaction: {
                  reaction: "Social Point",
                  quantity: 3,
                },
              });
              // Wait for the speech bubble to be gone
            }, 6000);
          }
          break;
      }
    }
  }

  private faceReceiverTowardSender(
    receiver: BumpkinContainer,
    sender: BumpkinContainer,
  ) {
    if (!receiver || !sender) return;

    if (sender.x > receiver.x) {
      receiver.faceRight();
    } else if (sender.x < receiver.x) {
      receiver.faceLeft();
    }
  }

  private faceSenderTowardReceiver(
    sender: BumpkinContainer,
    receiver: BumpkinContainer,
  ) {
    if (!sender || !receiver) return;

    if (receiver.x > sender.x) {
      sender.faceRight();
    } else if (receiver.x < sender.x) {
      sender.faceLeft();
    }
  }

  /**
   * Once the player's wave is over, offer them the New Year tiara if whoever
   * they waved at is wearing one.
   */
  private offerTiara(sender: BumpkinContainer, receiver: BumpkinContainer) {
    const { expiresAt } = BONUSES[NEW_YEAR_GIFT];
    const isEventActive = !!expiresAt && expiresAt > Date.now();
    if (!isEventActive || receiver.clothing?.hat !== NEW_YEAR_TIARA) return;

    const canOffer = () =>
      !this.getLatestWardrobe()?.[NEW_YEAR_TIARA] &&
      !this.getLatestPreviousWardrobe()?.[NEW_YEAR_TIARA] &&
      !waveModalManager.isOpen;
    if (!canOffer()) return;

    let offered = false;
    const openTiaraModal = () => {
      // Double-check ownership and modal state at open time
      if (offered || !canOffer()) return;
      offered = true;
      waveModalManager.open({ wavedAtClothing: receiver.clothing });
    };

    // Prefer to wait until the current wave animation completes
    const { sprite } = sender;
    const waveEnds = Phaser.Animations.Events.ANIMATION_COMPLETE;
    sprite?.once(waveEnds, openTiaraModal);
    // Safety net in case the event does not fire (e.g. missing animation).
    // A later animation must not open it either.
    this.time.delayedCall(1200, () => {
      sprite?.off(waveEnds, openTiaraModal);
      openTiaraModal();
    });
  }

  /**
   * The wave button over an NPC who can be waved at like another player. They
   * always wave back, and it stays between the two: other players don't see it
   * and it earns no Social Points.
   */
  protected showNPCWaveMenu(npc: BumpkinContainer) {
    if (npc.getByName("interactionMenu")) return;

    this.activeInteractionMenu?.destroy();
    const menu = this.add.container(0, 4);
    menu.setName("interactionMenu");
    this.activeInteractionMenu = menu;
    this.activeInteractionTarget = npc;

    const { container, buttonImage } = this.createRoundIconButton(
      0,
      0,
      "hand_wave",
    );
    buttonImage.on("pointerup", () => {
      menu.destroy();
      this.waveAtNPC(npc);
    });
    menu.add(container);
    menu.setAlpha(0).setScale(0.6);
    npc.add(menu);
    npc.bringToTop(menu);

    this.tweens.add({
      targets: menu,
      y: -18,
      alpha: 1,
      scale: 1,
      duration: 220,
      ease: "Back.Out",
    });
  }

  private waveAtNPC(npc: BumpkinContainer) {
    const player = this.currentPlayer;
    if (!player) return;

    this.faceReceiverTowardSender(npc, player);
    this.faceSenderTowardReceiver(player, npc);
    player.wave();
    npc.wave();
    player.speak(translate("microInteraction.great.to.see.you"));
    npc.speak(translate("microInteraction.hey.there"));
    playActionSound("cheer");

    this.offerTiara(player, npc);
  }

  private interact(
    entity: BumpkinContainer,
    interaction: MicroInteractionResponse,
  ) {
    switch (interaction) {
      case "wave_ack":
        entity.wave();
        break;
      case "cheer_ack":
        entity.cheer();
        break;
      default:
        return;
    }
  }

  private findBumpkinByFarmId(farmId?: number) {
    if (!farmId) return undefined;

    if (this.currentPlayer?.farmId === farmId) {
      return this.currentPlayer;
    }

    return Object.values(this.playerEntities).find(
      (entity) => entity.farmId === farmId,
    );
  }

  private cleanupMicroInteractionsForFarm(farmId?: number) {
    if (!farmId) return;

    // If this farm had a pending request *towards* us (they were the initiator),
    // clear the indicator so we don't keep showing an interaction from a player
    // that has already left the scene.
    const pendingFromDepartingFarm = Array.from(
      this.receivedMicroInteractions.values(),
    ).find((interaction) => interaction.senderId === farmId);

    if (pendingFromDepartingFarm) {
      this.cancelMicroInteraction(
        pendingFromDepartingFarm.receiverId,
        "initiatorLeft",
      );
    }

    this.clearOutgoingMicroInteractionRequest(farmId);
  }

  private clearOutgoingMicroInteractionRequest(receiverFarmId?: number) {
    if (!receiverFarmId) return;

    const state = this.outgoingMicroInteractions.get(receiverFarmId);
    if (!state) return;

    state.timeout.remove();
    if (state.indicator) {
      this.destroyMicroInteractionIndicator(state.indicator);
    }

    this.outgoingMicroInteractions.delete(receiverFarmId);
  }

  private roof: Phaser.Tilemaps.TilemapLayer | null = null;

  public initialiseMap() {
    this.map = this.make.tilemap({ key: this.options.name });

    const tilesetKey = this.options.map?.tilesetUrl ?? "Sunnyside V3";
    const imageKey = this.options.map?.imageKey ?? "tileset";

    const tileset = this.map.addTilesetImage(
      tilesetKey,
      imageKey,
      16,
      16,
      1,
      2,
    ) as Phaser.Tilemaps.Tileset;

    // Set up collider layers
    this.colliders = this.add.group();

    if (this.map.getObjectLayer("Collision")) {
      const collisionPolygons = this.map.createFromObjects("Collision", {
        scene: this,
      });
      collisionPolygons.forEach((polygon) => {
        this.colliders?.add(polygon);
        this.physics.world.enable(polygon);
        (polygon.body as Physics.Arcade.Body).setImmovable(true);
      });
    }

    // Setup interactable layers
    if (this.map.getObjectLayer("Interactable")) {
      const interactablesPolygons = this.map.createFromObjects(
        "Interactable",
        {},
      );
      interactablesPolygons.forEach((polygon) => {
        polygon
          .setInteractive({ cursor: "pointer" })
          .on("pointerdown", (p: Phaser.Input.Pointer) => {
            if (p.downElement.nodeName === "CANVAS") {
              const id = polygon.data.list.id;

              const distance = Phaser.Math.Distance.BetweenPoints(
                this.currentPlayer as BumpkinContainer,
                polygon as Phaser.GameObjects.Polygon,
              );

              if (distance > 50) {
                this.currentPlayer?.speak(translate("base.iam.far.away"));
                playActionSound("refuse");
                return;
              }

              interactableModalManager.open(id);
            }
          });
      });
    }

    this.triggerColliders = this.add.group();

    if (this.map.getObjectLayer("Trigger")) {
      const triggerPolygons = this.map.createFromObjects("Trigger", {
        scene: this,
      });

      triggerPolygons.forEach((polygon) => {
        this.triggerColliders?.add(polygon);
        this.physics.world.enable(polygon);
        (polygon.body as Physics.Arcade.Body).setImmovable(true);
      });
    }

    this.hiddenColliders = this.add.group();

    if (this.map.getObjectLayer("Hidden")) {
      const hiddenPolygons = this.map.createFromObjects("Hidden", {
        scene: this,
      });

      hiddenPolygons.forEach((polygon) => {
        this.hiddenColliders?.add(polygon);
        this.physics.world.enable(polygon);
        (polygon.body as Physics.Arcade.Body).setImmovable(true);
      });
    }

    // Debugging purposes - display colliders in pink
    this.physics.world.drawDebug = false;

    // Set up the Z layers to draw in correct order
    const TOP_LAYERS = [
      "Decorations Layer 1",
      "Decorations Foreground",
      "Decorations Layer 2",
      "Decorations Layer 3",
      "Decorations Layer 4",
      "Building Layer 2",
      "Building Layer 3",
      "Building Layer 4",
      "Club House Roof",
      "Building Layer 4",
      "Building Decorations 2",
      // Love Island - sparkle that sits over Decorations Layer 2
      "Animations/Animations 3",
    ];
    this.map.layers.forEach((layerData, idx) => {
      if (layerData.name === "Crows") return;

      // Placed at the layer's Tiled offset (0, 0 unless one is set)
      const layer = this.map.createLayer(
        layerData.name,
        [tileset],
        layerData.x,
        layerData.y,
      );
      if (TOP_LAYERS.includes(layerData.name)) {
        layer?.setDepth(1000000);
      }

      this.layers[layerData.name] = layer as Phaser.Tilemaps.TilemapLayer;
    });

    this.initialiseAnimatedTiles(tileset);

    this.physics.world.setBounds(
      0,
      0,
      this.map.width * SQUARE_WIDTH,
      this.map.height * SQUARE_WIDTH,
    );
  }

  /**
   * Plays tile animations made in Tiled's tile animation editor. Phaser
   * parses them into `tileset.tileData` but never runs them, so every placed
   * tile that has one gets its index swapped through the frames here.
   */
  private initialiseAnimatedTiles(tileset: Phaser.Tilemaps.Tileset) {
    const tileData = tileset.tileData as Record<
      string,
      { animation?: { tileid: number; duration: number }[] } | undefined
    >;

    const animations = Object.entries(tileData ?? {}).flatMap(([id, data]) => {
      const frames = (data?.animation ?? [])
        .filter((frame) => frame.duration > 0)
        .map((frame) => ({
          index: tileset.firstgid + frame.tileid,
          duration: frame.duration,
        }));
      if (!frames.length) return [];

      return [
        {
          index: tileset.firstgid + Number(id),
          frames,
          total: frames.reduce((sum, frame) => sum + frame.duration, 0),
          tiles: [] as Phaser.Tilemaps.Tile[],
          current: -1,
        },
      ];
    });
    if (!animations.length) return;

    const byIndex = new Map(
      animations.map((animation) => [animation.index, animation]),
    );
    Object.values(this.layers).forEach((layer) =>
      layer?.forEachTile((tile) => byIndex.get(tile.index)?.tiles.push(tile)),
    );

    const placed = animations.filter((animation) => animation.tiles.length);
    if (!placed.length) return;

    const onUpdate = (time: number) => {
      placed.forEach((animation) => {
        let elapsed = time % animation.total;
        const frame =
          animation.frames.find((candidate) => {
            elapsed -= candidate.duration;
            return elapsed < 0;
          }) ?? animation.frames[0];

        if (frame.index === animation.current) return;
        animation.current = frame.index;
        animation.tiles.forEach((tile) => (tile.index = frame.index));
      });
    };

    this.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.UPDATE, onUpdate),
    );
  }

  public initialiseCamera() {
    const camera = this.cameras.main;

    camera.setBounds(
      0,
      0,
      this.map.width * SQUARE_WIDTH,
      this.map.height * SQUARE_WIDTH,
    );

    // A restarted scene keeps its instance: re-read the viewport. The local
    // name tag was made at the last visit's scale, so re-font it if it moved.
    const worldScale = this.pickWorldScale(this.cssViewportWidth());
    const refont = worldScale !== this.worldScale;
    this.worldScale = worldScale;
    this.userZoom = effectiveWorldUserZoom(
      rememberedWorldZoom,
      this.userZoomRange(),
      this.userZoomEnabled,
    );
    this.fitCamera();
    this.rescaleWorldText({ refont });
    // The joystick (made with the controls) was placed before the zoom was.
    this.layoutJoystick();
    if (this.userZoomEnabled) this.attachZoomInput();
    // Draw the followed camera on the device pixel grid, without losing its
    // true position between frames.
    keepTrueScroll(camera);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.onCanvasResize, this);
    const stopResizeWatch = () =>
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onCanvasResize, this);
    this.events.once("shutdown", stopResizeWatch);
    this.events.once("destroy", stopResizeWatch);

    camera.fadeIn(500);

    camera.on(
      "camerafadeincomplete",
      () => {
        this.isCameraFading = false;
      },
      this,
    );
  }

  /** The canvas's width in CSS px. */
  private cssViewportWidth() {
    return this.scale.width / this.renderScale;
  }

  /** Wheel and pinch zoom [worldZoomInput.ts], for this visit. */
  private attachZoomInput() {
    this.zoomInput?.destroy();
    const zoomInput = new WorldZoomInput({
      scene: this,
      range: () => this.userZoomRange(),
      getZoom: () => this.userZoom,
      setZoom: (zoom) => this.setUserZoom(zoom),
      joystick: () => this.joystick,
      onPinchStart: () => this.closeInteractionMenus(),
    });
    zoomInput.attach();
    this.zoomInput = zoomInput;
    const stop = () => {
      zoomInput.destroy();
      if (this.zoomInput === zoomInput) this.zoomInput = undefined;
    };
    this.events.once("shutdown", stop);
    this.events.once("destroy", stop);
  }

  /** Close the player interaction menus a press may have opened. */
  private closeInteractionMenus() {
    if (this.activeInteractionMenu) {
      this.activeInteractionMenu.destroy();
      this.activeInteractionMenu = undefined;
      this.activeInteractionTarget = undefined;
    }
    playerInteractionMenuManager.close();
  }

  /** Zoom the camera and centre a map smaller than the canvas. */
  private fitCamera() {
    const camera = this.cameras.main;
    const zoom = this.zoom;
    camera.setZoom(zoom);

    const { width, height } = this.scale;
    this.fittedCanvas = { width, height };
    const offset = centredViewportOffset({
      canvasWidth: width,
      canvasHeight: height,
      worldWidth: this.map.width * SQUARE_WIDTH,
      worldHeight: this.map.height * SQUARE_WIDTH,
      zoom,
    });
    camera.setViewport(offset.x, offset.y, width, height);
  }

  /** The canvas followed the window [watchCanvasSize]. */
  private onCanvasResize() {
    if (!this.cameras?.main) return;

    const resized =
      this.scale.width !== this.fittedCanvas.width ||
      this.scale.height !== this.fittedCanvas.height;
    // [farm camera.ts, ZoomProvider] a real resize or rotation drops the
    // player's zoom back to 1, as on the farm. A wheel or pinch still in
    // progress would undo that, even when the zoom drawn is already 1.
    if (resized) this.zoomInput?.cancelZoom();
    if (resized && this.userZoom !== 1) {
      this.userZoom = 1;
      rememberedWorldZoom = 1;
    }

    const worldScale = this.pickWorldScale(this.cssViewportWidth());
    if (worldScale !== this.worldScale) {
      this.worldScale = worldScale;
      this.rescaleWorldText({ refont: true });
    } else {
      this.rescaleWorldText();
    }

    this.fitCamera();
    if (this.pinnedCentre) {
      this.cameras.main.centerOn(this.pinnedCentre.x, this.pinnedCentre.y);
    }
    this.layoutJoystick();
    this.onCanvasRefit();
  }

  /**
   * Keep names and the delivery arrow at their CSS size after a re-scale or
   * a zoom. Only a world scale change (`refont`) re-rasterises names; a zoom
   * just re-scales them [setNameTagZoom].
   */
  private rescaleWorldText({ refont = false }: { refont?: boolean } = {}) {
    const entities = [
      ...Object.values(this.playerEntities),
      ...(this.currentPlayer ? [this.currentPlayer] : []),
    ];
    entities.forEach((entity) => {
      const nameTag = entity.getByName("nameTag") as
        | Phaser.GameObjects.Text
        | undefined;
      if (!nameTag) return;
      if (refont) setNameTagScale(nameTag, this.worldScale);
      this.fitNameTag(nameTag);
    });

    this.deliveryArrow?.setScale(this.deliveryArrowScale());
    // Speech bubbles and scene hints hold their CSS size too.
    this.events.emit(WORLD_USER_ZOOM_EVENT, this.userZoom);
  }

  private fitNameTag(nameTag: Phaser.GameObjects.Text) {
    setNameTagZoom(nameTag, {
      worldScale: this.worldScale,
      userZoom: this.userZoom,
      centreY: NAME_TAG_OFFSET_PX,
    });
  }

  /** Each arrow pixel is DELIVERY_ARROW_SCREEN_PIXELS CSS px at any zoom. */
  private deliveryArrowScale() {
    return DELIVERY_ARROW_SCREEN_PIXELS / (this.worldScale * this.userZoom);
  }

  public initialiseMMO() {
    if (this.options.mmo.url && this.options.mmo.serverId) {
      this.mmoService?.send({
        type: "CONNECT",
        url: this.options.mmo.url,
        serverId: this.options.mmo.serverId,
      });
    }

    const initialiseReactions = (server: Room<PlazaRoomState>) => {
      const $ = stateCallbacks(server);
      const state = $(server.state);
      const removeMessageListener = state.messages.onAdd((message) => {
        // Old message
        if (message.sentAt < Date.now() - 5000) {
          return;
        }

        if (message.sceneId !== this.options.name) {
          return;
        }

        if (!this.scene?.isActive()) {
          return;
        }

        if (this.playerEntities[message.sessionId]) {
          this.playerEntities[message.sessionId].speak(message.text);
        } else if (message.sessionId === server.sessionId) {
          this.currentPlayer?.speak(message.text);
        }
      });

      const removeReactionListener = state.reactions.onAdd((reaction) => {
        // Old message
        if (reaction.sentAt < Date.now() - 5000) {
          return;
        }

        if (reaction.sceneId !== this.options.name) {
          return;
        }

        if (!this.scene?.isActive()) {
          return;
        }

        // In a crowd, only players drawn in full detail show reactions.
        const reacting = this.playerEntities[reaction.sessionId];
        if (reacting && !reacting.hasFullDetail) return;

        if (this.playerEntities[reaction.sessionId]) {
          this.playerEntities[reaction.sessionId].react(
            reaction.reaction,
            reaction.quantity,
          );
        } else if (reaction.sessionId === server.sessionId) {
          this.currentPlayer?.react(reaction.reaction, reaction.quantity);
        }
      });

      // Not every room has them (the party games room)
      const removeActionListener = server.state.microInteractions
        ? state.microInteractions.onAdd((action) => {
            this.handleMicroInteractionAction(action as MicroInteraction);
          })
        : undefined;

      // Once: a server change runs this again, and each run cleans up its
      // own listeners.
      this.events.once("shutdown", () => {
        removeMessageListener();
        removeReactionListener();
        removeActionListener?.();

        this.input.off("pointerdown"); // clean up pointerdown event listener
      });
    };

    const server = this.mmoServer;
    if (server) initialiseReactions(server);

    // If the underlying server changes, we need to re-initialise the reactions
    const onServerChange = (
      _parent: Phaser.Data.DataManager,
      server: Room<PlazaRoomState> | undefined,
    ) => {
      if (!server) return;
      initialiseReactions(server);
      // A new room starts this player at the spawn: send where they really are
      this.serverPosition = { x: 0, y: 0 };
    };
    this.registry.events.on("changedata-mmoServer", onServerChange);
    // The registry outlives the scene: without this every visit to the
    // scene added another listener.
    const stopServerWatch = () =>
      this.registry.events.off("changedata-mmoServer", onServerChange);
    this.events.once("shutdown", stopServerWatch);
    this.events.once("destroy", stopServerWatch);
  }

  public initialiseSounds() {
    const { walk_key } = this.options.audio.fx;
    // A footstep sound that didn't load leaves the scene silent, not broken.
    if (!hasSceneSound(this, walk_key)) return;
    this.walkAudioController = new WalkAudioController(
      this.sound.add(walk_key),
    );
  }

  /**
   * Where the joystick sits, in the camera's (scroll-free) space. The
   * camera zooms about its middle, so a point y here is drawn at
   * (y - centerY) * zoom + centerY on screen.
   */
  private joystickPosition() {
    const { centerX, centerY, height } = this.cameras.main;
    return {
      x: centerX,
      // Clear of the HUD's bottom-left widgets (the Town Hall countdown),
      // which reach the middle of a phone screen and sit above the canvas.
      // The offset is in world px at zoom 1, so it stays put on screen as
      // the player zooms.
      y:
        centerY +
        height / this.zoom / 2 -
        JOYSTICK_BOTTOM_OFFSET / this.userZoom,
    };
  }

  public initialiseJoystick() {
    if (this.joystick) return;

    const { x, y } = this.joystickPosition();
    this.joystick = new VirtualJoystick(this, {
      x,
      y,
      radius: JOYSTICK_RADIUS,
      base: this.add
        .circle(0, 0, JOYSTICK_RADIUS, 0x000000, 0.2)
        .setDepth(1000000000),
      thumb: this.add
        .circle(0, 0, JOYSTICK_THUMB_RADIUS, 0xffffff, 0.2)
        .setDepth(1000000000),
      forceMin: JOYSTICK_FORCE_MIN,
    });
    this.layoutJoystick();
  }

  /**
   * Keep the joystick the same size and place on screen at any zoom: it is
   * drawn through the zoomed camera, so it is counter-scaled by the
   * player's zoom (its hit circle scales with its base).
   */
  private layoutJoystick() {
    const joystick = this.joystick as
      | (VirtualJoystick & {
          setRadius?: (radius: number) => void;
          touchCursor?: { setDistanceThreshold(distance: number): void };
        })
      | undefined;
    if (!joystick) return;
    const { x, y } = this.joystickPosition();
    joystick.setPosition(x, y);
    const scale = 1 / this.userZoom;
    (joystick.base as Phaser.GameObjects.Arc).setScale(scale);
    (joystick.thumb as Phaser.GameObjects.Arc).setScale(scale);
    joystick.setRadius?.(JOYSTICK_RADIUS * scale);
    joystick.touchCursor?.setDistanceThreshold(JOYSTICK_FORCE_MIN * scale);
  }

  public initialiseControls() {
    // Scenes are restarted on the same instance and the joystick's display
    // objects are destroyed with the scene, so drop the stale reference.
    this.events.once("shutdown", () => {
      this.joystick = undefined;
    });

    if (isTouchDevice()) {
      this.initialiseJoystick();
    } else {
      // Some touch-only devices report a fine pointer and a desktop user
      // agent. The joystick is their only way to move, so create it the first
      // time a touch actually happens.
      const onPointerDown = (pointer: Phaser.Input.Pointer) => {
        if (!pointer.wasTouch) return;

        this.initialiseJoystick();
        this.input.off("pointerdown", onPointerDown);
      };
      this.input.on("pointerdown", onPointerDown);
    }

    // Initialise Keyboard
    this.cursorKeys = this.input.keyboard?.createCursorKeys();
    if (this.cursorKeys) {
      const mmoLocalSettings = JSON.parse(
        localStorage.getItem("mmo_settings") ?? "{}",
      );
      const layout = mmoLocalSettings.layout ?? "QWERTY";

      // add WASD keys
      this.cursorKeys.w = this.input.keyboard?.addKey(
        layout === "QWERTY" ? "W" : "Z",
        false,
      );
      this.cursorKeys.a = this.input.keyboard?.addKey(
        layout === "QWERTY" ? "A" : "Q",
        false,
      );
      this.cursorKeys.s = this.input.keyboard?.addKey("S", false);
      this.cursorKeys.d = this.input.keyboard?.addKey("D", false);

      this.input.keyboard?.removeCapture("SPACE");
    }

    this.input.setTopOnly(true);
  }

  // LEGACY: Used in community islands
  public get mmoService() {
    return this.registry.get("mmoService") as MMOMachineInterpreter | undefined;
  }

  public get mmoServer() {
    return this.registry.get("mmoServer") as Room<PlazaRoomState>;
  }

  public get gameState() {
    return this.registry.get("gameState") as GameState;
  }

  public get id() {
    return this.registry.get("id") as number;
  }

  public get gameService() {
    return this.registry.get("gameService") as MachineInterpreter;
  }

  public get authService() {
    return this.registry.get("authService") as AuthMachineInterpreter;
  }

  private getLatestWardrobe() {
    const snapshot = this.gameService?.getSnapshot();
    return snapshot?.context.state.wardrobe ?? this.gameState.wardrobe;
  }

  private getLatestPreviousWardrobe() {
    const snapshot = this.gameService?.getSnapshot();
    return (
      snapshot?.context.state.previousWardrobe ??
      this.gameState.previousWardrobe
    );
  }

  public get username() {
    return this.gameState.username;
  }

  public get selectedItem() {
    return this.registry.get("selectedItem");
  }

  public get shortcutItem() {
    return this.registry.get("shortcutItem");
  }

  createPlayer({
    x,
    y,
    farmId,
    username,
    faction,
    badge,
    isCurrentPlayer,
    clothing,
    npc,
    experience,
    totalDeliveries,
    dailyStreak,
    isVip,
    createdAt,
    islandType,
    managed = false,
  }: {
    isCurrentPlayer: boolean;
    x: number;
    y: number;
    farmId: number;
    username?: string;
    faction?: FactionName;
    /** The badge beside the name [getPlayerBadgeKey]. */
    badge?: string;
    clothing: Player["clothing"];
    npc?: NPCName;
    experience?: number;
    totalDeliveries?: number;
    dailyStreak?: number;
    isVip?: boolean;
    createdAt?: number;
    islandType?: IslandType;
    /** Another player in this scene's crowd [BumpkinContainer.managed]. */
    managed?: boolean;
  }): BumpkinContainer {
    const defaultClick = () => {
      const distance = Phaser.Math.Distance.BetweenPoints(
        entity,
        this.currentPlayer as BumpkinContainer,
      );

      if (!npc) return;

      if (distance > 50) {
        entity.speak(translate("base.far.away"));
        playActionSound("refuse");
        return;
      }

      npcModalManager.open(npc);
    };

    const entity = new BumpkinContainer({
      scene: this,
      x,
      y,
      clothing,
      name: npc,
      username,
      experience,
      farmId,
      faction,
      // Other players in the scene's crowd are picked by the pointer
      // handler [playersAt]; everyone else keeps their own hit area.
      onClick: !isCurrentPlayer && (npc || !managed) ? defaultClick : undefined,
      totalDeliveries,
      dailyStreak,
      isVip,
      createdAt,
      islandType,
      // Only the local player collides. Hidden areas test other players'
      // positions directly [hiddenAreas.ts].
      physics: isCurrentPlayer,
      managed,
      npc: !!npc && !isCurrentPlayer,
    });

    if (!npc) {
      const color = faction
        ? FACTION_NAME_COLORS[faction as FactionName]
        : "#fff";

      const nameTag = this.createPlayerText({
        x: 0,
        y: 0,
        text: username ?? "",
        color,
      });
      nameTag.name = "nameTag";
      // Sized and placed for the player's zoom.
      this.fitNameTag(nameTag);
      entity.add(nameTag);
      entity.badge = badge;
      this.setPlayerBadge(entity, badge);
    }

    // Is current player
    if (isCurrentPlayer) {
      this.currentPlayer = entity;

      // (this.currentPlayer.body as Phaser.Physics.Arcade.Body).width = 10;
      (this.currentPlayer.body as Phaser.Physics.Arcade.Body)
        .setOffset(3, 10)
        .setSize(10, 8)
        .setCollideWorldBounds(true);

      (this.currentPlayer.body as Phaser.Physics.Arcade.Body).setAllowRotation(
        false,
      );

      // Follow player with camera
      this.cameras.main.startFollow(this.currentPlayer);
      this.pinnedCentre = undefined;

      // Callback to fire on collisions
      this.physics.add.collider(
        this.currentPlayer,
        this.colliders as Phaser.GameObjects.Group,
        // Read custom Tiled Properties
        async (obj1, obj2) => {
          const id = (obj2 as any).data?.list?.id;

          // See if scene has registered any callbacks to perform
          const cb = this.onCollision[id];
          if (cb) {
            cb(obj1, obj2);
          }

          // Change scenes
          const warpTo = (obj2 as any).data?.list?.warp;
          if (warpTo && !this.isCameraFading) {
            this.changeScene(warpTo);
            playActionSound("portal");
          }

          const interactable = (obj2 as any).data?.list?.open;
          if (interactable) {
            interactableModalManager.open(interactable);
          }
        },
      );

      this.physics.add.overlap(
        this.currentPlayer,
        this.triggerColliders as Phaser.GameObjects.Group,
        (obj1, obj2) => {
          // You can access custom properties of the trigger object here
          const id = (obj2 as any).data?.list?.id;

          // See if scene has registered any callbacks to perform
          const cb = this.onCollision[id];
          if (cb) {
            cb(obj1, obj2);
          }
        },
      );
    }

    return entity;
  }

  createPlayerText({
    x,
    y,
    text,
    color,
  }: {
    x: number;
    y: number;
    text: string;
    color?: string;
  }) {
    // Crisp at device resolution in the player's UI font. No physics body:
    // nothing collides with a name.
    const textObject = nameTagText(this, x, y + NAME_TAG_OFFSET_PX, text, {
      color: color ?? "#ffffff",
      worldScale: this.worldScale,
    });

    textObject.setOrigin(0.5);

    return textObject;
  }

  destroyPlayer(sessionId: string) {
    const entity = this.playerEntities[sessionId];
    if (entity) {
      // If the interaction menu is currently open for this entity, close it and
      // clear the tracked target to avoid orphaned UI or stale references.
      if (this.activeInteractionTarget === entity) {
        if (this.activeInteractionMenu?.active) {
          this.activeInteractionMenu.destroy();
        }
        this.activeInteractionMenu = undefined;
        this.activeInteractionTarget = undefined;
      }

      this.cleanupMicroInteractionsForFarm(entity.farmId);

      // Dispatch player leave event
      const event = new CustomEvent("player_leave", {
        detail: { playerId: entity.farmId },
      });
      window.dispatchEvent(event);

      entity.disappear();
      delete this.playerEntities[sessionId];
    }
  }

  update(): void {
    this.currentTick++;

    this.switchScene();
    this.updatePlayer();
    this.updateOtherPlayers();
    this.greetNearbyNPCs();
    this.updateShaders();
    // With the roster, names and colours follow change events instead.
    if (!this.roster) {
      this.updateUsernames();
      this.updateFactions();
    }
    this.updatePets();
  }

  /**
   * Once a frame, after the scene's own update: the local player's badge
   * (re-read so a lapsed VIP drops it, and sent to the room), other players'
   * badges in scenes without the roster, then every badge placed beside its
   * name.
   */
  private updatePlayerBadges() {
    if (this.currentPlayer) {
      const badge = getPlayerBadgeKey({
        game: this.gameState,
        now: Date.now(),
      });
      if (this.currentPlayer.badge !== badge) {
        this.currentPlayer.badge = badge;
        this.setPlayerBadge(this.currentPlayer, badge);
      }
      // Tell each room (a reconnect is a new one) once it is there to hear
      if (
        this.mmoServer &&
        (this.badgeSentTo !== this.mmoServer || this.badgeSent !== badge)
      ) {
        this.mmoServer.send(0, { badge: badge ?? "" });
        this.badgeSentTo = this.mmoServer;
        this.badgeSent = badge;
      }
    }

    if (!this.roster) this.updateBadges();
    this.syncPlayerBadges();
    this.syncAfkTags();
  }

  /**
   * An away, strolling player shows "AFK" and the sleep icon under their
   * name while they are hovered or tapped [idleStroll.ts].
   */
  private syncAfkTags() {
    const strolls = this.idleStrolls;
    if (!strolls) return;

    const now = performance.now();
    for (const sessionId in this.playerEntities) {
      const entity = this.playerEntities[sessionId];
      const existing = entity.getByName("afkTag") as
        | Phaser.GameObjects.Container
        | undefined;
      const nameTag = entity.getByName("nameTag") as
        | Phaser.GameObjects.Text
        | undefined;
      const picked =
        this.hoveredPlayer === sessionId ||
        (this.revealedPlayer?.sessionId === sessionId &&
          this.revealedPlayer.until > now);
      const show = !!nameTag?.visible && picked && strolls.isAway(sessionId);

      if (!show) {
        if (existing?.visible) existing.setVisible(false);
        continue;
      }

      const tag = existing ?? this.createAfkTag(entity);
      if (!tag.visible) tag.setVisible(true);
      this.placeAfkTag(tag, nameTag as Phaser.GameObjects.Text);
    }
  }

  private createAfkTag(entity: BumpkinContainer) {
    const tag = this.add.container(0, 0);
    tag.name = "afkTag";

    const text = this.createPlayerText({
      x: 0,
      y: 0,
      text: translate("world.afk"),
    });
    text.name = "afkText";
    this.fitNameTag(text);
    tag.add(text);

    if (this.textures.exists(AFK_SLEEPING_TEXTURE)) {
      const icon = this.add.image(0, 0, AFK_SLEEPING_TEXTURE);
      icon.name = "afkIcon";
      icon.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      tag.add(icon);
    }

    entity.add(tag);
    return tag;
  }

  /** Under the name, the icon and "AFK" centred together, at the name's size. */
  private placeAfkTag(
    tag: Phaser.GameObjects.Container,
    nameTag: Phaser.GameObjects.Text,
  ) {
    const text = tag.getByName("afkText") as Phaser.GameObjects.Text;
    const icon = tag.getByName("afkIcon") as
      | Phaser.GameObjects.Image
      | undefined;

    const scale = nameTag.scaleX;
    if (text.scaleX !== scale) this.fitNameTag(text);
    if (icon && icon.scaleX !== scale) icon.setScale(scale);

    const gap = AFK_ICON_GAP_PX * scale;
    const iconWidth = icon ? icon.displayWidth + gap : 0;
    const textX = iconWidth / 2;
    if (text.x !== textX) text.setX(textX);
    if (icon) {
      const iconX = textX - text.displayWidth / 2 - gap - icon.displayWidth / 2;
      if (icon.x !== iconX) icon.setX(iconX);
      if (icon.y !== text.y) icon.setY(text.y);
    }

    const height = Math.max(text.displayHeight, icon?.displayHeight ?? 0);
    const y =
      nameTag.y -
      text.y +
      nameTag.displayHeight / 2 +
      AFK_TAG_GAP_PX * scale +
      height / 2;
    if (tag.y !== y) tag.setY(y);
  }

  /**
   * Show the badge a player picked beside their name, or take it away when
   * they have none. Placed each frame [syncPlayerBadge].
   */
  setPlayerBadge(entity: BumpkinContainer, badge?: string) {
    const existing = entity.getByName("playerBadge") as
      | Phaser.GameObjects.Image
      | undefined;
    const key =
      badge && PLAYER_BADGE_IMAGES[badge]
        ? playerBadgeTexture(badge)
        : undefined;

    if (!key || !this.textures.exists(key)) {
      existing?.destroy();
      this.syncPlayerBadge(entity);
      return;
    }

    if (existing) {
      if (existing.texture.key !== key) existing.setTexture(key);
    } else {
      const image = this.add.image(0, 0, key);
      image.name = "playerBadge";
      image.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      entity.add(image);
    }

    this.syncPlayerBadge(entity);
  }

  private syncPlayerBadges() {
    if (this.currentPlayer) this.syncPlayerBadge(this.currentPlayer);
    for (const sessionId in this.playerEntities) {
      this.syncPlayerBadge(this.playerEntities[sessionId]);
    }
  }

  /**
   * Keep a badge beside its name: the same CSS size under any zoom (one
   * texel per CSS px, like the name's own texels), shown only while the
   * name is, and the pair centred over the Bumpkin.
   */
  private syncPlayerBadge(entity: BumpkinContainer) {
    const nameTag = entity.getByName("nameTag") as
      | Phaser.GameObjects.Text
      | undefined;
    if (!nameTag) return;

    const badge = entity.getByName("playerBadge") as
      | Phaser.GameObjects.Image
      | undefined;

    if (!badge) {
      if (nameTag.x !== 0) nameTag.setX(0);
      return;
    }

    const scale = nameTag.scaleX;
    if (badge.scaleX !== scale) badge.setScale(scale);
    if (badge.visible !== nameTag.visible) badge.setVisible(nameTag.visible);

    const gap = PLAYER_BADGE_GAP_PX * scale;
    const badgeWidth = badge.displayWidth;
    const nameX = (badgeWidth + gap) / 2;
    const badgeX = nameX - nameTag.displayWidth / 2 - gap - badgeWidth / 2;
    if (nameTag.x !== nameX) nameTag.setX(nameX);
    if (badge.x !== badgeX) badge.setX(badgeX);
    if (badge.y !== nameTag.y) badge.setY(nameTag.y);
  }

  /**
   * A small arrow circling the player that points at the NPC of the delivery
   * they chose to travel to. Hidden when the player is next to the NPC.
   */
  /**
   * Whether an on-screen movement hint (like the Plaza's "Keyboard to move"
   * arrows) is around the player. The delivery arrow stays hidden until it
   * goes, so the two aren't confused.
   */
  protected isShowingMovementHint(): boolean {
    return false;
  }

  private updateDeliveryArrow(time: number, delta: number) {
    const navigation = getDeliveryNavigation();
    const target = navigation ? this.npcs[navigation.npc] : undefined;

    if (!navigation || !target || !this.currentPlayer) {
      this.deliveryArrow?.setVisible(false);
      return;
    }

    // The delivery was completed or skipped. Timed by the clock rather than
    // currentTick, which stops while the player digs on the Beach.
    if (
      this.deliveryOrderCheckedAt === undefined ||
      time - this.deliveryOrderCheckedAt >= DELIVERY_ORDER_CHECK_MS
    ) {
      this.deliveryOrderCheckedAt = time;
      const orders =
        this.gameService?.getSnapshot().context.state.delivery.orders ?? [];
      const order = orders.find((o) => o.id === navigation.orderId);
      if (!order || order.completedAt) {
        cancelDeliveryNavigation();
        this.deliveryArrow?.setVisible(false);
        return;
      }
    }

    if (this.isShowingMovementHint()) {
      this.deliveryArrow?.setVisible(false);
      return;
    }

    if (!this.deliveryArrow) {
      if (!this.textures.exists(DELIVERY_ARROW_TEXTURE)) return;
      this.deliveryArrow = this.add
        .image(0, 0, DELIVERY_ARROW_TEXTURE)
        // Each sprite pixel is drawn as exactly 3 CSS pixels at any world
        // scale (4x desktop, 3x mobile), so the pixel art stays small and even
        .setScale(this.deliveryArrowScale())
        .setAlpha(0.85)
        .setDepth(1000000000);
    }

    const dx = target.x - this.currentPlayer.x;
    const dy = target.y - this.currentPlayer.y;

    if (Math.hypot(dx, dy) < DELIVERY_ARROW_HIDE_DISTANCE) {
      this.deliveryArrow.setVisible(false);
      return;
    }

    // Ease towards the target's direction instead of jumping, so the arrow
    // turns smoothly as the player walks past things
    const targetAngle = Math.atan2(dy, dx);
    if (this.deliveryArrowAngle === undefined) {
      this.deliveryArrowAngle = targetAngle;
    } else {
      const difference = Phaser.Math.Angle.Wrap(
        targetAngle - this.deliveryArrowAngle,
      );
      const ease = 1 - Math.exp(-DELIVERY_ARROW_TURN_SPEED * (delta / 1000));
      this.deliveryArrowAngle = Phaser.Math.Angle.Wrap(
        this.deliveryArrowAngle + difference * ease,
      );
    }
    const angle = this.deliveryArrowAngle;
    // The same CSS distance from the player at any zoom, like its size, so
    // it clears the Bumpkin and its name when zoomed out.
    const radius = DELIVERY_ARROW_RADIUS / this.userZoom;

    this.deliveryArrow
      .setVisible(true)
      .setPosition(
        this.currentPlayer.x + Math.cos(angle) * radius,
        this.currentPlayer.y + Math.sin(angle) * radius,
      )
      // The sprite points up
      .setRotation(angle + Math.PI / 2);
  }

  keysToAngle(
    left: boolean,
    right: boolean,
    up: boolean,
    down: boolean,
  ): number | undefined {
    // calculate the x and y components based on key states
    const x = (right ? 1 : 0) - (left ? 1 : 0);
    const y = (down ? 1 : 0) - (up ? 1 : 0);

    if (x === 0 && y === 0) {
      return undefined;
    }

    return (Math.atan2(y, x) * 180) / Math.PI;
  }

  get walkingSpeed() {
    if (this.isCameraFading) return 0;

    return WALKING_SPEED;
  }

  updatePlayer() {
    if (!this.currentPlayer?.body) {
      return;
    }

    // Update faction
    const faction = this.gameState.faction?.name;

    if (this.currentPlayer.faction !== faction) {
      this.currentPlayer.faction = faction;
      this.mmoServer?.send(0, { faction });
      this.checkAndUpdateNameColor(
        this.currentPlayer,
        faction ? FACTION_NAME_COLORS[faction] : "white",
      );
    }

    // joystick is active if force is greater than zero
    this.movementAngle = this.joystick?.force
      ? this.joystick?.angle
      : undefined;

    // use keyboard control if joystick is not active
    if (this.movementAngle === undefined) {
      if (document.activeElement?.tagName === "INPUT") return;

      const left =
        (this.cursorKeys?.left.isDown || this.cursorKeys?.a?.isDown) ?? false;
      const right =
        (this.cursorKeys?.right.isDown || this.cursorKeys?.d?.isDown) ?? false;
      const up =
        (this.cursorKeys?.up.isDown || this.cursorKeys?.w?.isDown) ?? false;
      const down =
        (this.cursorKeys?.down.isDown || this.cursorKeys?.s?.isDown) ?? false;

      this.movementAngle = this.keysToAngle(left, right, up, down);
    }

    const isMoving =
      this.movementAngle !== undefined && this.walkingSpeed !== 0;
    const isInteracting = this.currentPlayer?.isInteracting();

    // change player direction if angle is changed from left to right or vise versa
    if (
      this.movementAngle !== undefined &&
      Math.abs(this.movementAngle) !== 90 &&
      isMoving &&
      !isInteracting
    ) {
      this.isFacingLeft = Math.abs(this.movementAngle) > 90;
      this.isFacingLeft
        ? this.currentPlayer.faceLeft()
        : this.currentPlayer.faceRight();
    }

    // set player velocity
    const currentPlayerBody = this.currentPlayer
      .body as Phaser.Physics.Arcade.Body;
    if (isInteracting) {
      currentPlayerBody.setVelocity(0, 0);
    } else if (this.movementAngle !== undefined) {
      currentPlayerBody.setVelocity(
        this.walkingSpeed * Math.cos((this.movementAngle * Math.PI) / 180),
        this.walkingSpeed * Math.sin((this.movementAngle * Math.PI) / 180),
      );
    } else {
      currentPlayerBody.setVelocity(0, 0);
    }

    this.sendPositionToServer();
    this.updateInteractionTargetProximity();

    // Unset when the footstep sound didn't load.
    this.walkAudioController?.handleWalkSound(isMoving && !isInteracting);

    if (!isInteracting) {
      if (isMoving) {
        this.currentPlayer.walk();
      } else {
        this.currentPlayer.idle();
      }
    }

    this.currentPlayer.setDepth(Math.floor(this.currentPlayer.y));

    // this.cameras.main.setScroll(this.currentPlayer.x, this.currentPlayer.y);
  }

  /**
   * Where another player last was according to the room: the newest
   * position the roster holds (the state's or the movement channel's),
   * else the state's.
   */
  protected latestPlayerPosition(sessionId: string) {
    const snapshots = this.roster?.entries.get(sessionId)?.snapshots;
    const last = snapshots?.[snapshots.length - 1];
    if (last) return { x: last.x, y: last.y };
    const player = this.mmoServer?.state?.players?.get(sessionId);
    return player ? { x: player.x, y: player.y } : undefined;
  }

  sendPositionToServer() {
    if (!this.currentPlayer) {
      return;
    }

    // sync player position to server
    if (
      // Hasn't sent to server recently
      Date.now() - this.packetSentAt > 1000 / SEND_PACKET_RATE &&
      // Position has changed
      (this.serverPosition.x !== this.currentPlayer.x ||
        this.serverPosition.y !== this.currentPlayer.y)
    ) {
      this.serverPosition = {
        x: this.currentPlayer.x,
        y: this.currentPlayer.y,
      };

      this.packetSentAt = Date.now();

      const server = this.mmoServer;
      if (server) {
        // With the movement channel, the local pet follows these moves
        const channel = movementChannelOf(server);
        if (channel?.active) {
          channel.moveLocal(
            server.sessionId,
            this.serverPosition.x,
            this.serverPosition.y,
          );
        }

        // PLAZA_SCALE rooms keep whole-pixel positions: whole numbers are
        // also a smaller message than fractions.
        server.send(
          0,
          isPlazaScaleOn()
            ? {
                x: Math.round(this.serverPosition.x),
                y: Math.round(this.serverPosition.y),
              }
            : this.serverPosition,
        );
      }
    }
  }

  /** Polling pass for scenes without the roster (the community games). */
  updateUsernames() {
    const server = this.mmoServer;
    if (!server) return;

    server.state.players.forEach((player, sessionId) => {
      if (this.playerEntities[sessionId]) {
        const nameTag = this.playerEntities[sessionId].getByName("nameTag") as
          | Phaser.GameObjects.Text
          | undefined;

        if (nameTag && player.username && nameTag.text !== player.username) {
          nameTag.setText(player.username);
        }
      } else if (sessionId === server.sessionId) {
        const nameTag = this.currentPlayer?.getByName("nameTag") as
          | Phaser.GameObjects.Text
          | undefined;

        if (nameTag && player.username && nameTag.text !== player.username) {
          nameTag.setText(player.username);
        }
      }
    });
  }

  checkAndUpdateNameColor(entity: BumpkinContainer, color: string) {
    const nameTag = entity.getByName("nameTag") as
      | Phaser.GameObjects.Text
      | undefined;

    if (nameTag && nameTag.style.color !== color) {
      nameTag.setColor(color);
    }
  }

  /** Polling pass for scenes without the roster (the community games). */
  updateFactions() {
    const server = this.mmoServer;
    if (!server) return;

    server.state.players.forEach((player, sessionId) => {
      if (!player.faction) return;

      if (this.playerEntities[sessionId]) {
        const faction = player.faction;
        const color = faction
          ? FACTION_NAME_COLORS[faction as FactionName]
          : "#fff";

        this.checkAndUpdateNameColor(this.playerEntities[sessionId], color);
      }
    });
  }

  /** Polling pass for scenes without the roster (the community games). */
  private updateBadges() {
    const server = this.mmoServer;
    if (!server) return;

    server.state.players.forEach((player, sessionId) => {
      const entity = this.playerEntities[sessionId];
      const badge = player.badge || undefined;
      if (entity && entity.badge !== badge) {
        entity.badge = badge;
        this.setPlayerBadge(entity, badge);
      }
    });
  }

  public addPet(
    sessionId: string,
    petId: number,
    petType: string,
    x: number,
    y: number,
  ) {
    const petContainer = new PetContainer(
      this,
      x,
      y,
      petId,
      petType as PetNFTType,
    );
    this.pets[sessionId] = petContainer;
  }

  public updatePets() {
    const server = this.mmoServer;
    if (!server) return;

    if (!this.roster) {
      this.pollPets(server);
      return;
    }

    const roster = this.attachPetRoster(server);
    if (!roster) return;

    const { added, removed } = roster.drain();
    removed.forEach((sessionId) => this.removePet(sessionId));
    added.forEach(({ key, item, snapshots }) => {
      this.removePet(key);
      const start = snapshots[snapshots.length - 1] ?? item;
      this.addPet(key, item.id, item.type, start.x, start.y);
      const drawState = newDrawState(start.x, start.y);
      this.petDrawStates.set(key, {
        ...drawState,
        follow: newPetFollow(drawState.walker),
      });
    });

    const now = performance.now();
    // Time since this pass last ran: the pacer may skip frames.
    const dtMs = now - (this.lastPetFrameAt ?? now);
    this.lastPetFrameAt = now;
    const view = this.cullView();

    roster.entries.forEach((entry, sessionId) => {
      const petContainer = this.pets[sessionId];
      const state = this.petDrawStates.get(sessionId);
      if (!petContainer || !state) return;
      if (!petContainer.active) {
        roster.readd(sessionId);
        return;
      }

      // A pet follows its owner as they are drawn here, so it always walks
      // towards them. Until they are drawn, it is where the room says.
      const ownerEntity =
        sessionId === server.sessionId
          ? this.currentPlayer
          : this.playerEntities[sessionId];
      const sample = ownerEntity?.active
        ? stepPetFollow(
            state.follow,
            ownerEntity,
            dtMs,
            WALKING_SPEED,
            PET_SAMPLE,
          )
        : this.sampleEntry(entry.snapshots, petContainer, state, dtMs);
      this.placeFromSample(petContainer, state, sample, dtMs);
      const { x, y } = state;

      // A pet is part of its owner's full detail [updateCrowdDetail].
      const inView =
        inRect(x, y, view) &&
        (sessionId === server.sessionId ||
          !this.fullDetailPlayers ||
          this.fullDetailPlayers.has(sessionId));
      if (petContainer.visible !== inView) petContainer.setVisible(inView);
      if (!inView) return;

      if (sample.facing === "right") petContainer.faceRight();
      else if (sample.facing === "left") petContainer.faceLeft();

      if (sample.moving) {
        this.moversInView++;
        petContainer.walk();
      } else {
        petContainer.idle();
      }

      // Render the pet behind its owner
      const ownerDepth = Math.floor(ownerEntity?.y ?? petContainer.y);
      const depth = Math.max(0, ownerDepth - 2);
      if (petContainer.depth !== depth) petContainer.setDepth(depth);
    });
  }

  private removePet(sessionId: string) {
    this.pets[sessionId]?.destroy();
    delete this.pets[sessionId];
    this.petDrawStates.delete(sessionId);
  }

  /** Polling pass for scenes without the roster (the community games). */
  private pollPets(server: Room<PlazaRoomState>) {
    Object.keys(this.pets).forEach((sessionId) => {
      const petsMap = server.state.pets;
      if (!petsMap) return;

      const hasLeft =
        !petsMap.get(sessionId) ||
        petsMap.get(sessionId)?.sceneId !== this.scene.key;

      const isInactive = !this.pets[sessionId]?.active;

      if (hasLeft || isInactive) {
        this.pets[sessionId]?.destroy();
        delete this.pets[sessionId];
      }
    });

    server.state.pets?.forEach((pet, sessionId) => {
      if (pet.sceneId !== this.scene.key) return;

      const petContainer = this.pets[sessionId];
      if (!petContainer) {
        this.addPet(sessionId, pet.id, pet.type, pet.x, pet.y);
        return;
      }

      const distance = Phaser.Math.Distance.BetweenPoints(petContainer, pet);

      if (distance > 1) {
        if ((pet.x || 0) > petContainer.x) {
          petContainer.faceRight();
        } else if ((pet.x || 0) < petContainer.x) {
          petContainer.faceLeft();
        }
        petContainer.walk();
      } else {
        petContainer.idle();
      }

      petContainer.x = Phaser.Math.Linear(petContainer.x, pet.x, 0.04);
      petContainer.y = Phaser.Math.Linear(petContainer.y, pet.y, 0.04);
      // Render the pet behind its owner
      const ownerEntity = this.playerEntities[sessionId];
      const ownerPlayer = server.state.players.get(sessionId);
      const ownerDepth = ownerEntity
        ? Math.floor(ownerEntity.y)
        : ownerPlayer
          ? Math.floor(ownerPlayer.y ?? petContainer.y)
          : petContainer.y;
      petContainer.setDepth(Math.max(0, ownerDepth - 2));
    });
  }

  /**
   * Start listening to a room: the players' roster, rebuilt (with every
   * drawing) when the room changes.
   */
  private attachRoster(server: Room<PlazaRoomState>) {
    if (this.roster && this.rosterRoom === server) return this.roster;

    this.detachRosters();
    this.rosterRoom = server;

    // PLAZA_SCALE rooms send positions on the movement channel
    const channel = movementChannelOf(server);
    const $ = stateCallbacks(server);
    this.roster = new SceneRoster<Player>({
      collection: $(server.state).players as RosterCollection<Player>,
      changes: itemChanges($),
      sceneId: this.scene.key,
      localKey: server.sessionId,
      now: () => performance.now(),
      nested: (player) => player.clothing,
      external: channel
        ? () => (channel.active ? channel : undefined)
        : undefined,
      // Learn pids before the channel goes live, so players already here
      // move once frames start
      track: channel
        ? (sessionId, player) => channel.register(sessionId, player)
        : undefined,
      forget: channel ? (sessionId) => channel.forget(sessionId) : undefined,
    });
    this.stopMovement = channel?.subscribe({
      player: (sessionId, x, y) => this.roster?.move(sessionId, x, y),
      pet: (sessionId, x, y) => this.petRoster?.move(sessionId, x, y),
    });

    return this.roster;
  }

  private attachPetRoster(server: Room<PlazaRoomState>) {
    if (this.petRoster) return this.petRoster;
    if (!server.state.pets) return undefined;

    // Every pet in the scene, the local player's own included. With the
    // movement channel, pets follow their owners' moves on this client.
    const channel = movementChannelOf(server);
    const petPositions = channel && {
      positionOf: (sessionId: string) => channel.petPositionOf(sessionId),
    };
    const $ = stateCallbacks(server);
    this.petRoster = new SceneRoster<Pet>({
      collection: $(server.state).pets as RosterCollection<Pet>,
      changes: itemChanges($),
      sceneId: this.scene.key,
      now: () => performance.now(),
      external: petPositions
        ? () => (channel.active ? petPositions : undefined)
        : undefined,
    });

    return this.petRoster;
  }

  /** The scene's drawings are going: drop them without "left" events. */
  private onRosterShutdown() {
    this.detachRosters({ quietly: true });
  }

  /**
   * Stop listening to the room and take down what the rosters drew. On a
   * room change the players leave as usual; at shutdown, quietly.
   */
  private detachRosters({ quietly = false }: { quietly?: boolean } = {}) {
    this.stopMovement?.();
    this.stopMovement = undefined;
    this.roster?.dispose();
    this.petRoster?.dispose();
    this.roster = undefined;
    this.petRoster = undefined;
    this.rosterRoom = undefined;
    this.lastRosterFrameAt = undefined;
    this.lastPetFrameAt = undefined;

    Object.keys(this.playerEntities).forEach((sessionId) => {
      if (!quietly) {
        this.destroyPlayer(sessionId);
        return;
      }
      const entity = this.playerEntities[sessionId];
      if (entity?.active) entity.destroy();
      delete this.playerEntities[sessionId];
    });
    Object.keys(this.pets).forEach((sessionId) => this.removePet(sessionId));
    this.drawStates.clear();
    this.petDrawStates.clear();
    this.idleStrolls?.clear();
    this.pendingClothing.clear();
    this.localClothingPending = false;
    this.streamers.clear();
    this.moversInView = 0;
    this.fullDetailPlayers = undefined;
    this.lastCrowdDetailAt = undefined;
    this.lastOutfitPickAt = undefined;
    this.hoveredPlayer = undefined;
    this.revealedPlayer = undefined;
  }

  /** Create, remove and update players from the room's change events. */
  private applyRosterChanges(
    roster: SceneRoster<Player>,
    server: Room<PlazaRoomState>,
  ) {
    const { added, removed, changed, localChanged } = roster.drain();

    removed.forEach((sessionId) => {
      this.destroyPlayer(sessionId);
      this.drawStates.delete(sessionId);
      this.idleStrolls?.forget(sessionId);
      this.pendingClothing.delete(sessionId);
      this.streamers.delete(sessionId);
    });

    added.forEach(({ key: sessionId, item: player, snapshots }) => {
      // Re-added after its drawing was lost
      if (this.playerEntities[sessionId]) this.destroyPlayer(sessionId);

      // Where the roster starts them: the state's x/y, or the movement
      // channel's latest position when positions come from there.
      const start = snapshots[snapshots.length - 1] ?? player;
      this.playerEntities[sessionId] = this.createPlayer({
        x: start.x,
        y: start.y,
        farmId: player.farmId,
        username: player.username,
        faction: player.faction,
        badge: player.badge || undefined,
        clothing: player.clothing,
        isCurrentPlayer: false,
        npc: player.npc,
        experience: player.experience,
        managed: true,
      });
      this.crowdDetailDirty = true;
      this.drawStates.set(sessionId, {
        ...newDrawState(start.x, start.y),
        username: player.username,
        faction: player.faction,
        badge: player.badge,
        clothing: player.clothing,
        clothingUpdatedAt: player.clothing?.updatedAt,
      });
      this.trackStreamer(sessionId, player);
    });

    // Mostly moves: only fields that differ from what was drawn are applied.
    changed.forEach(({ key: sessionId, item: player }) => {
      const entity = this.playerEntities[sessionId];
      const state = this.drawStates.get(sessionId);
      if (!entity || !state) return;

      if (
        player.clothing !== state.clothing ||
        player.clothing?.updatedAt !== state.clothingUpdatedAt
      ) {
        state.clothing = player.clothing;
        state.clothingUpdatedAt = player.clothing?.updatedAt;
        this.updateRemoteClothing(sessionId, entity, player);
        this.trackStreamer(sessionId, player);
      }

      if (player.username !== state.username) {
        state.username = player.username;
        const nameTag = entity.getByName("nameTag") as
          | Phaser.GameObjects.Text
          | undefined;
        if (nameTag && player.username && nameTag.text !== player.username) {
          nameTag.setText(player.username);
        }
      }

      if (player.faction !== state.faction) {
        state.faction = player.faction;
        if (player.faction) {
          this.checkAndUpdateNameColor(
            entity,
            FACTION_NAME_COLORS[player.faction as FactionName],
          );
        }
      }

      if (player.badge !== state.badge) {
        state.badge = player.badge;
        entity.badge = player.badge || undefined;
        this.setPlayerBadge(entity, entity.badge);
      }
    });

    // An outfit that changed while the previous one was still loading.
    this.pendingClothing.forEach((sessionId) => {
      const entity = this.playerEntities[sessionId];
      const player = roster.entries.get(sessionId)?.item;
      if (!entity || !player) this.pendingClothing.delete(sessionId);
      else this.updateRemoteClothing(sessionId, entity, player);
    });

    if (localChanged || this.localClothingPending) {
      this.applyLocalChanges(server);
    }
  }

  private updateRemoteClothing(
    sessionId: string,
    entity: BumpkinContainer,
    player: Player,
  ) {
    if (!entity.isReady) {
      this.pendingClothing.add(sessionId);
      return;
    }
    this.pendingClothing.delete(sessionId);
    entity.changeClothing(player.clothing);
  }

  /** The room's copy of the local player: outfit and name. */
  private applyLocalChanges(server: Room<PlazaRoomState>) {
    const player = server.state.players.get(server.sessionId);
    const entity = this.currentPlayer;
    if (!player || !entity) return;

    this.localClothingPending = !entity.isReady;
    if (entity.isReady) entity.changeClothing(player.clothing);

    const nameTag = entity.getByName("nameTag") as
      | Phaser.GameObjects.Text
      | undefined;
    if (nameTag && player.username && nameTag.text !== player.username) {
      nameTag.setText(player.username);
    }
  }

  private trackStreamer(sessionId: string, player: Player) {
    if (player.clothing?.hat === "Streamer Hat") this.streamers.add(sessionId);
    else this.streamers.delete(sessionId);
  }

  /**
   * The camera's view, grown by CULL_MARGIN_PX. Names keep their CSS size
   * as the player zooms out, so they cover more world px: the margin grows
   * with them.
   */
  private cullView() {
    const view = this.cameras.main.worldView;
    const margin = CULL_MARGIN_PX / this.userZoom;
    return {
      left: view.x - margin,
      top: view.y - margin,
      right: view.right + margin,
      bottom: view.bottom + margin,
    };
  }

  /**
   * Where a drawing is this frame: walked on this client towards its newest
   * known position [remoteWalker]. Most of a crowd stands still: once a
   * drawing rests on that position, the sample is that position.
   */
  private sampleEntry(
    snapshots: { t: number; x: number; y: number }[],
    object: Phaser.GameObjects.Container,
    state: DrawState,
    dtMs: number,
  ): Sample {
    const last = snapshots[snapshots.length - 1];
    if (
      !last ||
      (state.offsetX === 0 &&
        state.offsetY === 0 &&
        object.x === last.x &&
        object.y === last.y &&
        isResting(state.walker, last))
    ) {
      SAMPLE.x = state.walker.x;
      SAMPLE.y = state.walker.y;
      SAMPLE.moving = false;
      SAMPLE.facing = undefined;
      return SAMPLE;
    }
    // A lone snapshot is where they are (just listed, or the movement
    // channel's first word on them): nothing to walk from.
    return stepWalker(
      state.walker,
      last,
      dtMs,
      WALKING_SPEED,
      SAMPLE,
      snapshots.length === 1,
    );
  }

  /**
   * Move a drawing to its walked position. If something else moved
   * it since the last frame (a scene placing it, a tween), it glides from
   * there instead of jumping [decayOffset].
   */
  private placeFromSample(
    object: Phaser.GameObjects.Container,
    state: DrawState,
    sample: { x: number; y: number },
    dtMs: number,
  ) {
    if (object.x !== state.x || object.y !== state.y) {
      state.offsetX = object.x - sample.x;
      state.offsetY = object.y - sample.y;
    }
    state.offsetX = decayOffset(state.offsetX, dtMs);
    state.offsetY = decayOffset(state.offsetY, dtMs);

    const x = sample.x + state.offsetX;
    const y = sample.y + state.offsetY;
    if (x !== object.x || y !== object.y) object.setPosition(x, y);
    state.x = x;
    state.y = y;
  }

  /** Boxes of the map's "Hidden" areas, from their colliders. */
  protected getHiddenAreas(): Area[] {
    if (this.hiddenAreas) return this.hiddenAreas;

    this.hiddenAreas = (this.hiddenColliders?.getChildren() ?? []).flatMap(
      (collider) => {
        const body = collider.body as Phaser.Physics.Arcade.Body | null;
        if (!body?.enable) return [];
        return [
          {
            left: body.left,
            top: body.top,
            right: body.right,
            bottom: body.bottom,
          },
        ];
      },
    );

    return this.hiddenAreas;
  }

  /** Whether the local player stands in a "Hidden" area (the club house). */
  private isLocalPlayerInHiddenArea(areas: Area[]) {
    const body = this.currentPlayer?.body as
      | Phaser.Physics.Arcade.Body
      | undefined;
    if (!body || areas.length === 0) return false;

    return inAnyArea(
      {
        left: body.left,
        top: body.top,
        right: body.right,
        bottom: body.bottom,
      },
      areas,
    );
  }

  /**
   * The one per-frame pass over the players in this scene: everyone is
   * moved to their walked position; only those in view (plus a
   * margin) are animated, depth-sorted and drawn.
   */
  private renderRoster(
    roster: SceneRoster<Player>,
    server: Room<PlazaRoomState>,
  ) {
    const now = performance.now();
    // Time since this pass last ran: the pacer may skip frames.
    const dtMs = now - (this.lastRosterFrameAt ?? now);
    this.lastRosterFrameAt = now;
    const view = this.cullView();
    const areas = this.getHiddenAreas();
    const localInArea = this.isLocalPlayerInHiddenArea(areas);

    roster.entries.forEach((entry, sessionId) => {
      const entity = this.playerEntities[sessionId];
      const state = this.drawStates.get(sessionId);
      if (!entity || !state) return;

      // Destroyed by something else: draw them again next frame.
      if (!entity.active) {
        roster.readd(sessionId);
        return;
      }

      // The Beach parks other diggers itself. Their walker keeps up with
      // their real position meanwhile, so they stay where the Beach puts
      // them back when they leave the dig site.
      if (this.otherDiggers.has(sessionId)) {
        const latest = entry.snapshots[entry.snapshots.length - 1];
        if (latest) placeWalker(state.walker, latest.x, latest.y);
        state.offsetX = 0;
        state.offsetY = 0;
        state.x = entity.x;
        state.y = entity.y;
        return;
      }

      // Away players stroll [idleStroll.ts]; the walker follows the
      // drawing so it walks on from there when the stroll ends.
      const latest = entry.snapshots[entry.snapshots.length - 1];
      const strolled =
        latest &&
        this.idleStrolls?.step(
          sessionId,
          latest,
          state.walker,
          dtMs,
          WALKING_SPEED,
          STROLL_SAMPLE,
        );
      if (strolled) placeWalker(state.walker, strolled.x, strolled.y);
      const sample =
        strolled ?? this.sampleEntry(entry.snapshots, entity, state, dtMs);
      const previousX = state.x;
      const previousY = state.y;
      this.placeFromSample(entity, state, sample, dtMs);
      const { x, y } = state;

      if (x !== previousX || y !== previousY || state.inArea === undefined) {
        state.inArea = areas.length > 0 && remoteInAnyArea(x, y, areas);
      }

      const inView = inRect(x, y, view);
      // Hide if in club house
      const visible = inView && !(state.inArea && !localInArea);
      if (entity.visible !== visible) entity.setVisible(visible);
      entity.setCulled(!inView);
      if (!inView) return;

      if (!entity.isInteracting()) {
        if (sample.facing === "right") entity.faceRight();
        else if (sample.facing === "left") entity.faceLeft();

        if (sample.moving) entity.walk();
        else entity.idle();
      }
      if (sample.moving) this.moversInView++;

      // Setting a depth queues a sort of the whole display list.
      const depth = Math.floor(y);
      if (entity.depth !== depth) entity.setDepth(depth);
    });

    this.checkStreamers(server);
  }

  /** A Streamer Hat close by opens the stream reward. */
  private checkStreamers(server: Room<PlazaRoomState>) {
    this.streamers.forEach((sessionId) => {
      const entity = this.playerEntities[sessionId];
      const player = server.state.players.get(sessionId);
      if (!entity?.active || !player) return;

      const distance = Phaser.Math.Distance.BetweenPoints(
        this.currentPlayer as BumpkinContainer,
        entity,
      );
      const now = Date.now();
      const streamerHatLastClaimedAt =
        this.gameService.getSnapshot().context.state.pumpkinPlaza.streamerHat
          ?.openedAt ?? 0;

      if (
        now - this.lastModalOpenTime > STREAM_REWARD_COOLDOWN &&
        !rewardModalManager.isOpen &&
        distance < 75
      ) {
        rewardModalManager.open({
          farmId: player.farmId,
          clothing: player.clothing,
          experience: player.experience,
          username: player.username,
          faction: player.faction,
        });
        this.lastModalOpenTime = streamerHatLastClaimedAt;
      }
    });
  }

  /**
   * Anything in view that needs every frame: the local player walking, a
   * fade, or other players and pets walking [worldFramePacer.ts].
   */
  protected isMovingInView(): boolean {
    return (
      this.movementAngle !== undefined ||
      this.isCameraFading ||
      this.moversInView > 0
    );
  }

  switchScene() {
    if (this.switchToScene) {
      const warpTo = this.switchToScene;
      this.switchToScene = undefined;

      let spawn = this.options.player.spawn;
      const spawns = SPAWNS(this.gameState.bumpkin?.experience);
      if (spawns[warpTo]) {
        spawn = spawns[warpTo][this.sceneId] ?? spawns[warpTo].default;
      }
      // This will cause a loop
      // this.registry.get("navigate")(`/world/${warpTo}`);

      // this.mmoService?.getSnapshot().context.server?.send(0, { sceneId: warpTo });
      this.mmoService?.send({
        type: "SWITCH_SCENE",
        sceneId: warpTo,
        playerCoordinates: {
          x: spawn.x,
          y: spawn.y,
        },
      });
    }
  }
  updateOtherPlayers() {
    const server = this.mmoServer;
    if (!server) return;

    this.moversInView = 0;
    const roster = this.attachRoster(server);
    this.applyRosterChanges(roster, server);
    this.renderRoster(roster, server);
    this.updateCrowdDetail(roster);
  }

  /**
   * Re-pick, a few times a second, who in the crowd gets full detail (name,
   * aura, pet, reactions) and whose outfits are loaded [crowdDetail.ts,
   * outfitLedger.ts]. Nearest first; people the player is dealing with
   * come before everyone.
   */
  private updateCrowdDetail(roster: SceneRoster<Player>) {
    const me = this.currentPlayer;
    if (!me) return;

    const now = performance.now();
    if (
      !this.crowdDetailDirty &&
      this.lastCrowdDetailAt !== undefined &&
      now - this.lastCrowdDetailAt < CROWD_DETAIL_INTERVAL_MS
    ) {
      return;
    }
    this.lastCrowdDetailAt = now;
    this.crowdDetailDirty = false;

    const sheets = outfitSheets(this.game);
    const { budget } = sheets;
    const outfits: { key: string; distance: number }[] = [];
    const candidates: DetailCandidate[] = [];
    const priority = this.priorityPlayers(now);

    roster.entries.forEach((_entry, sessionId) => {
      const entity = this.playerEntities[sessionId];
      if (!entity?.active) return;

      const distance = Phaser.Math.Distance.Between(
        entity.x,
        entity.y,
        me.x,
        me.y,
      );
      outfits.push({ key: entity.outfitKey, distance });

      if (!entity.visible) return;
      const nameTag = entity.getByName("nameTag") as
        | Phaser.GameObjects.Text
        | undefined;
      // A badge widens the tag: badge, gap and name centred together
      // [syncPlayerBadge]
      const badge = entity.getByName("playerBadge") as
        | Phaser.GameObjects.Image
        | undefined;
      const nameWidth = nameTag?.displayWidth ?? 0;
      const width = badge
        ? nameWidth + badge.displayWidth + PLAYER_BADGE_GAP_PX * badge.scaleX
        : nameWidth;
      const height = Math.max(
        nameTag?.displayHeight ?? 0,
        badge?.displayHeight ?? 0,
      );
      candidates.push({
        id: sessionId,
        distance,
        priority: priority.has(sessionId),
        named: !!nameTag?.visible,
        name: {
          x: entity.x - width / 2,
          y: entity.y + (nameTag?.y ?? NAME_TAG_OFFSET_PX) - height / 2,
          width,
          height,
        },
      });
    });

    const pickOutfitsNow =
      this.lastOutfitPickAt === undefined ||
      now - this.lastOutfitPickAt >= OUTFIT_PICK_INTERVAL_MS;
    if (pickOutfitsNow) this.lastOutfitPickAt = now;
    const allowed = pickOutfitsNow
      ? pickOutfits(outfits, {
          cap: budget.outfits,
          isLoaded: (key) => sheets.isLoaded(key),
          stickiness: OUTFIT_STICKINESS_PX,
        })
      : undefined;
    const { full, names } = assignCrowdDetail(candidates, budget, {
      x: NAME_GAP_X_PX,
      y: NAME_GAP_Y_PX,
    });
    this.fullDetailPlayers = full;

    roster.entries.forEach((_entry, sessionId) => {
      const entity = this.playerEntities[sessionId];
      if (!entity?.active) return;

      if (allowed) entity.setOutfitAllowed(allowed.has(entity.outfitKey));
      // Off screen players keep what they had until they are back in view.
      if (!entity.visible) return;

      entity.setDetail(full.has(sessionId));
      const nameTag = entity.getByName("nameTag") as
        | Phaser.GameObjects.Text
        | undefined;
      const showName = names.has(sessionId) || priority.has(sessionId);
      if (nameTag && nameTag.visible !== showName) {
        nameTag.setVisible(showName);
      }
    });
  }

  /** Hovered, tapped or interacting with the local player. */
  private priorityPlayers(now: number) {
    const priority = new Set<string>();
    if (this.hoveredPlayer) priority.add(this.hoveredPlayer);
    if (this.revealedPlayer && this.revealedPlayer.until > now) {
      priority.add(this.revealedPlayer.sessionId);
    }

    const farms = new Set<number>();
    if (this.activeInteractionTarget?.farmId) {
      farms.add(this.activeInteractionTarget.farmId);
    }
    this.receivedMicroInteractions.forEach((interaction) =>
      farms.add(interaction.senderId),
    );
    this.outgoingMicroInteractions.forEach((_interaction, receiverId) =>
      farms.add(receiverId),
    );
    if (farms.size > 0) {
      Object.entries(this.playerEntities).forEach(([sessionId, entity]) => {
        if (entity.farmId !== undefined && farms.has(entity.farmId)) {
          priority.add(sessionId);
        }
      });
    }

    return priority;
  }

  /**
   * Other players whose hit box (their 16 x 16 square, as their
   * interactive area was) holds the pointer. Hidden and culled players
   * can't be picked.
   */
  private playersAt(pointer: Phaser.Input.Pointer): BumpkinContainer[] {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const hits: BumpkinContainer[] = [];

    Object.values(this.playerEntities).forEach((entity) => {
      if (!entity.active || !entity.visible || entity.farmId === undefined) {
        return;
      }
      const halfWidth = entity.width / 2;
      const halfHeight = entity.height / 2;
      if (
        Math.abs(point.x - entity.x) <= halfWidth &&
        Math.abs(point.y - entity.y) <= halfHeight
      ) {
        hits.push(entity);
      }
    });

    return hits;
  }

  /** The player nearest the pointer among `hits`. */
  private nearestToPointer(
    hits: BumpkinContainer[],
    pointer: Phaser.Input.Pointer,
  ) {
    const point = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    let nearest: BumpkinContainer | undefined;
    let nearestDistance = Infinity;
    hits.forEach((entity) => {
      const distance = Phaser.Math.Distance.Between(
        entity.x,
        entity.y,
        point.x,
        point.y,
      );
      if (distance < nearestDistance) {
        nearest = entity;
        nearestDistance = distance;
      }
    });
    return nearest;
  }

  private sessionIdOf(entity: BumpkinContainer | undefined) {
    if (!entity) return undefined;
    return Object.keys(this.playerEntities).find(
      (sessionId) => this.playerEntities[sessionId] === entity,
    );
  }

  /** A tap on other players shows the nearest one's name for a while. */
  private revealName(hits: BumpkinContainer[], pointer: Phaser.Input.Pointer) {
    const sessionId = this.sessionIdOf(this.nearestToPointer(hits, pointer));
    if (!sessionId) return;

    this.revealedPlayer = {
      sessionId,
      until: performance.now() + NAME_REVEAL_MS,
    };
    this.crowdDetailDirty = true;
  }

  /** The mouse over another player: hand cursor and their name. */
  private hoverPlayers(pointer: Phaser.Input.Pointer) {
    if (pointer.wasTouch) return;

    const hits = this.playersAt(pointer);
    const sessionId = this.sessionIdOf(this.nearestToPointer(hits, pointer));
    if (sessionId === this.hoveredPlayer) return;

    if (!!sessionId !== !!this.hoveredPlayer) {
      this.input.setDefaultCursor(sessionId ? "pointer" : "");
    }
    this.hoveredPlayer = sessionId;
    this.crowdDetailDirty = true;
  }

  checkDistanceToSprite(
    sprite: Phaser.Types.Math.Vector2Like,
    maxDistance: number,
  ) {
    const distance = Phaser.Math.Distance.BetweenPoints(
      sprite,
      this.currentPlayer as BumpkinContainer,
    );

    if (distance > maxDistance) return false;
    return true;
  }

  initialiseNPCs(npcs: NPCBumpkin[]) {
    const now = Date.now();
    const gameState = this.gameState;
    const orders = gameState.delivery?.orders ?? [];
    npcs.forEach((bumpkin) => {
      const order = orders.find(
        (o: Order) =>
          o.from === bumpkin.npc && now >= o.readyAt && !o.completedAt,
      );
      const showDeliveryIcon =
        !!order && hasOrderRequirements({ order, state: gameState });

      const defaultClick = () => {
        const distance = Phaser.Math.Distance.BetweenPoints(
          container,
          this.currentPlayer as BumpkinContainer,
        );

        if (distance > 50) {
          container.speak(translate("base.far.away"));
          playActionSound("refuse");
          return;
        }
        npcModalManager.open(bumpkin.npc);
      };

      const container = new BumpkinContainer({
        scene: this,
        x: bumpkin.x,
        y: bumpkin.y,
        clothing: {
          ...(bumpkin.clothing ?? NPC_WEARABLES[bumpkin.npc]),
          updatedAt: 0,
        },
        onClick: bumpkin.onClick ?? defaultClick,
        name: bumpkin.hideLabel ? undefined : bumpkin.npc,
        direction: bumpkin.direction ?? "right",
        showDeliveryIcon,
        npc: true,
      });

      container.setDepth(bumpkin.y);
      (container.body as Phaser.Physics.Arcade.Body)
        .setSize(16, 20)
        .setOffset(0, 0)
        .setImmovable(true)
        .setCollideWorldBounds(true);

      this.physics.world.enable(container);
      this.colliders?.add(container);
      this.triggerColliders?.add(container);
      this.npcs[bumpkin.npc] = container;
      this.npcCelebrations[bumpkin.npc] = getNPCCelebration(
        gameState,
        bumpkin.npc,
      );
    });
  }

  /**
   * An NPC in this scene dances when the player gifts them a flower, and
   * hops with a heart when the player delivers to them.
   */
  private celebrateNPCs = () => {
    const gameState = this.gameState;
    if (!gameState) return;

    getKeys(this.npcCelebrations).forEach((npc) => {
      const previous = this.npcCelebrations[npc];
      const current = getNPCCelebration(gameState, npc);
      this.npcCelebrations[npc] = current;

      if (!previous) return;

      // A delivery also raises friendship, but only a gift moves `giftedAt`
      const gifted =
        current.giftedAt > previous.giftedAt &&
        current.friendship > previous.friendship;

      const celebration: PendingNPCCelebration | undefined = gifted
        ? "gift"
        : current.deliveries > previous.deliveries
          ? "delivery"
          : undefined;
      if (!celebration) return;

      // A gift and a delivery made in one visit both play, in that order
      const pending = this.pendingNPCCelebrations.get(npc) ?? [];
      if (!pending.includes(celebration)) {
        this.pendingNPCCelebrations.set(npc, [...pending, celebration]);
      }
    });

    // The NPC is hidden behind their modal - wait until it closes
    if (!npcModalManager.isOpen) {
      this.playPendingNPCCelebrations();
    }
  };

  private playPendingNPCCelebrations = () => {
    if (this.pendingNPCCelebrations.size === 0) return;

    const celebrations = [...this.pendingNPCCelebrations];
    this.pendingNPCCelebrations.clear();

    this.time.delayedCall(NPC_DANCE_DELAY_MS, () => {
      celebrations.forEach(([npc, pending]) => {
        const playNext = ([celebration, ...rest]: PendingNPCCelebration[]) => {
          const container = this.npcs[npc];
          if (!celebration || !container?.active) return;

          const next = () => playNext(rest);
          if (celebration === "gift") container.dance(next);
          else container.receive(next);
        };

        playNext(pending);
      });
    });
  };

  /**
   * An NPC the player can deliver to waves each time the player comes near.
   */
  private greetNearbyNPCs() {
    const player = this.currentPlayer;
    if (!player) return;

    getKeys(this.npcs).forEach((npc) => {
      const container = this.npcs[npc];
      if (!container?.active) return;

      const distance = Phaser.Math.Distance.BetweenPoints(container, player);

      if (this.greetedNPCs.has(npc)) {
        // The player has walked off - wave again when they come back
        if (distance > NPC_GREETING_RESET_DISTANCE) {
          this.greetedNPCs.delete(npc);
        }
        return;
      }

      if (!container.hasDelivery || distance > NPC_GREETING_DISTANCE) return;

      // Not ready to wave yet (still loading) - try again on a later tick
      if (container.greet(player)) this.greetedNPCs.add(npc);
    });
  }

  private refreshDeliveryIcons = () => {
    for (const [npcName, container] of Object.entries(this.npcs)) {
      if (npcName && container) {
        container.updateDeliveryIconVisibility(npcName as NPCName);
      }
    }
  };

  teleportModerator(x: number, y: number, sceneId: SceneId) {
    if (sceneId === this.sceneId) {
      this.currentPlayer?.setPosition(x, y);
    } else {
      this.switchToScene = sceneId;
    }
  }

  /**
   * Changes the scene to the desired scene.
   * @param {SceneId} scene The desired scene.
   */
  protected changeScene = (scene: SceneId) => {
    this.isCameraFading = true;

    this.currentPlayer?.stopSpeaking();
    this.cameras.main.fadeOut(500);

    this.cameras.main.on(
      "camerafadeoutcomplete",
      () => {
        this.switchToScene = scene;
      },
      this,
    );
  };
}
