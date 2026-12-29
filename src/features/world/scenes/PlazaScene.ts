import { playActionSound } from "lib/utils/actionSounds";
import seasonal_plaza from "assets/map/seasonal_plaza.json";
import seasonal_tileset from "assets/map/seasonal_tileset.json";
import type { SceneId } from "../mmoMachine";
import { AFK_SLEEPING_TEXTURE, BaseScene, type NPCBumpkin } from "./BaseScene";
import { Label } from "../containers/Label";
import { interactableModalManager } from "../ui/InteractableModals";

import { PlaceableContainer } from "../containers/PlaceableContainer";
import type { NPCName } from "lib/npcs";
import type { FactionName } from "features/game/types/game";
import { translate } from "lib/i18n/translate";
import { capitalize } from "lib/utils/capitalize";
import { getBumpkinHoliday } from "lib/utils/getSeasonWeek";
import { DogContainer } from "../containers/DogContainer";
import type { PetContainer } from "../containers/PetContainer";
import {
  getCurrentChapter,
  type ChapterName,
} from "features/game/types/chapters";
import { CONFIG } from "lib/config";
import { SQUARE_WIDTH } from "features/game/lib/constants";
import { getShowcasedDesigns } from "features/game/actions/getShowcasedDesigns";
import { hasUnseenDesigns } from "features/social/lib/seenDesigns";
import type { ShowcasedDesign } from "features/game/types/social";
import { BumpkinContainer } from "../containers/BumpkinContainer";
import { getAnimationUrl } from "../lib/animations";
import { tokenUriBuilder } from "lib/utils/tokenUriBuilder";
import type { Bud, Player, PlazaRoomState } from "../types/Room";
import { type RosterCollection, SceneRoster } from "../lib/sceneRoster";
import { itemChanges, stateCallbacks } from "../lib/stateCallbacks";
import type { Room } from "colyseus.js";
import { getDailyBudBoxType } from "features/game/lib/budBox";
import { hasChapterCropWeekAccess } from "features/game/types/chapterCropWeek";
import { getKeys } from "lib/object";
import { npcModalManager } from "../ui/NPCModals";
import { NPC_DELIVERY_LEVELS } from "features/island/delivery/lib/delivery";
import { getFirstDeliveryOrder } from "features/island/delivery/lib/onboarding";
import {
  getDeliveryNavigation,
  startDeliveryNavigation,
} from "../lib/deliveryNavigation";
import { getPlazaNPCLabel, mayorGuideManager } from "../ui/npcs/mayorGuide";
import { WORLD_USER_ZOOM_EVENT } from "../lib/worldZoom";
import {
  MAYOR_POST,
  NPC_TALK_DISTANCE,
  TOUR_FOLLOW_GAP,
  createPlazaGrid,
  getNPCBodyRect,
  getPathLength,
  getPlazaRoute,
  getPlazaTour,
  getPointAlongPath,
  type PlazaPoint,
  type PlazaRect,
} from "../lib/plazaGuide";
import { getWeatherEvents } from "features/game/lib/weatherItemCover";
import { SUNNYSIDE } from "assets/sunnyside";
import { IdleStrolls } from "../lib/idleStroll";
import { PLAZA_STATUE_SPAWN_AREA } from "../lib/spawn";
import { remoteInAnyArea } from "../lib/hiddenAreas";
import { getStarterWeatherItem } from "features/game/lib/weatherStarterItem";
import { isNewYearGiftOn } from "../lib/newYearGift";
import { hasSceneSound } from "../lib/AudioController";

const CHAPTER_BANNERS: Record<ChapterName, string | undefined> = {
  "Solar Flare": undefined,
  "Dawn Breaker": undefined,
  "Witches' Eve": undefined,
  "Catch the Kraken": undefined,
  "Spring Blossom": undefined,
  "Clash of Factions": undefined,
  "Pharaoh's Treasure": undefined,
  "Bull Run": undefined,
  "Winds of Change": undefined,
  "Great Bloom": undefined,
  "Better Together": "world/better_together_banner.webp",
  "Paw Prints": "world/paw_prints_banner.webp",
  "Crabs and Traps": "world/crap_chapter_banner.webp",
  "Salt Awakening": "world/salt_awakening_banner.webp",
  "Ascension Age": "world/ascension_banner.webp",
  "Cave Dwellers": "world/cave_dwellers_banner.webp",
};

// Tiled Layer names that get enabled during a chapter
const CHAPTER_LAYERS: Record<ChapterName, string | undefined> = {
  "Solar Flare": undefined,
  "Dawn Breaker": undefined,
  "Witches' Eve": undefined,
  "Catch the Kraken": undefined,
  "Spring Blossom": undefined,
  "Clash of Factions": undefined,
  "Pharaoh's Treasure": undefined,

  "Bull Run": undefined,
  "Winds of Change": undefined,
  "Great Bloom": undefined,
  "Better Together": "Better Together Decoration Base",
  "Paw Prints": "Paw Prints",
  "Crabs and Traps": "Crabs and Traps",
  "Salt Awakening": "Salt Awakening",
  "Ascension Age": "Ascension",
  "Cave Dwellers": "Cave Dwellers",
};

export type FactionNPC = {
  npc: NPCName;
  x: number;
  y: number;
  direction?: "left" | "right";
  faction: Omit<FactionName, "nightshades">;
};

/**
 * Standing spots inside the fenced field below the Design Showcase board,
 * one per showcased designer. The field is the collision block at
 * x 524-644, y 364-416 on the plaza map.
 */
const SHOWCASE_FIELD_SPOTS: {
  x: number;
  y: number;
  direction: "left" | "right";
}[] = [
  { x: 540, y: 392, direction: "right" },
  { x: 584, y: 402, direction: "left" },
  { x: 628, y: 392, direction: "left" },
];

/**
 * Gardeners sit above every map layer (buildings, decorations, the board's
 * base) but below the board's unread icon (1000000000).
 */
const SHOWCASE_GARDENER_DEPTH = 100000000;

/** How fast the Mayor walks on a tour, in px per second. */
const MAYOR_TOUR_SPEED = 45;
/** How fast the player follows him - quicker, so they catch up. */
const PLAYER_TOUR_SPEED = 55;
/** The Mayor stops to wait when the player is further away than this... */
const TOUR_MAX_LEAD = 60;
/** ...and sets off again once they are back within this. */
const TOUR_RESUME_LEAD = 44;
/** How long the Mayor stays with the player once they arrive. */
const TOUR_LINGER_MS = 3000;

type MayorTour =
  | {
      state: "leading";
      mayorPath: PlazaPoint[];
      mayorLength: number;
      mayorWalked: number;
      playerPath: PlazaPoint[];
      playerLength: number;
      playerWalked: number;
      /** How far the player walks to reach the start of the Mayor's route. */
      leadIn: number;
      /** Stopped for a player who has fallen behind. */
      mayorWaiting: boolean;
      npc: NPCName;
    }
  | { state: "arrived" }
  | { state: "returning"; path: PlazaPoint[]; length: number; walked: number };

export const PLAZA_BUMPKINS: NPCBumpkin[] = [
  {
    x: 165,
    y: 143,
    npc: "chase",
    direction: "right",
    hideLabel: true,
  },

  {
    x: 207,
    y: 379,
    npc: "peggy",
  },
  {
    x: 640,
    y: 227,
    direction: "left",
    npc: "hammerin harry",
  },

  {
    x: 815,
    y: 213,
    npc: "poppy",
    direction: "left",
  },
  {
    x: 321,
    y: 259,
    npc: "stella",
  },

  {
    x: 367,
    y: 120,
    npc: "blacksmith",
  },
  {
    x: 755,
    y: 390,
    npc: "grimbly",
  },
  {
    x: 810,
    y: 380,
    npc: "grimtooth",
    direction: "left",
  },

  {
    x: 534,
    y: 88,
    npc: "betty",
    direction: "left",
  },

  ...(Date.now() < new Date("2024-11-01T00:00:00").getTime()
    ? [
        {
          x: 214,
          y: 295,
          npc: "hank" as NPCName,
        },
      ]
    : []),
  {
    ...MAYOR_POST,
    npc: "mayor",
    direction: "left",
  },
  {
    x: 728,
    y: 274,
    npc: "bailey",
    direction: "left",
  },
  {
    x: 672,
    y: 384,
    npc: "eins",
    direction: "left",
  },
];

/** In the plaza while the New Year gift is on [newYearGift.ts]. */
const NEW_YEAR_PETE: NPCBumpkin = {
  x: 832,
  y: 140,
  npc: "new year pete",
  direction: "left",
  hideLabel: true,
};

const budImageDomain = CONFIG.NETWORK === "mainnet" ? "buds" : "testnet-buds";

export class PlazaScene extends BaseScene {
  private budRoster?: SceneRoster<Bud>;
  private budRoom?: Room<PlazaRoomState>;
  sceneId: SceneId = "plaza";

  placeables: {
    [sessionId: string]: PlaceableContainer;
  } = {};

  dogs: {
    [sessionId: string]: DogContainer;
  } = {};

  pets: {
    [sessionId: string]: PetContainer;
  } = {};

  public arrows: Phaser.GameObjects.Sprite | undefined;

  /** The Mayor walking the player over to an NPC, if he is. */
  private mayorTour?: MayorTour;
  private mayorTourTimer?: Phaser.Time.TimerEvent;
  /** Solid things this scene adds that aren't on the map's Collision layer */
  private tourObstacles: Phaser.GameObjects.Sprite[] = [];

  constructor() {
    super({
      name: "plaza",
      map: {
        json: seasonal_plaza,
        imageKey: "seasonal-tileset",
        defaultTilesetConfig: seasonal_tileset,
      },
      audio: { fx: { walk_key: "dirt_footstep" } },
    });
  }

  private isBudBoxRewardAvailable(now = Date.now()) {
    const todayBud = getDailyBudBoxType(now);
    const hasTodayBud = Object.values(this.gameState.buds ?? {}).some(
      (bud) => bud.type === todayBud,
    );
    const openedAt = this.gameState.pumpkinPlaza.budBox?.openedAt ?? 0;
    const hasOpenedToday =
      !!openedAt &&
      new Date(now).toISOString().substring(0, 10) ===
        new Date(openedAt).toISOString().substring(0, 10);

    return hasTodayBud && !hasOpenedToday;
  }

  preload() {
    this.load.image("page", "world/page.png");
    this.load.image("arrows_to_move", "world/arrows_to_move.png");

    this.load.image("shop_icon", "world/shop_disc.png");
    this.load.image("trade_icon", "world/trade_icon.png");
    this.load.image("showcase_board", "world/showcase_board.png");
    this.load.image("speaker", "world/speaker.webp");
    this.load.image("balloon", `world/heart_air_balloon.webp`);

    this.load.spritesheet("plaza_bud", "world/plaza_bud.png", {
      frameWidth: 15,
      frameHeight: 18,
    });

    this.load.spritesheet("plaza_bud_2", "world/plaza_bud_2.png", {
      frameWidth: 15,
      frameHeight: 18,
    });

    this.load.spritesheet("plaza_bud_3", "world/plaza_bud_3.png", {
      frameWidth: 15,
      frameHeight: 18,
    });

    this.load.spritesheet("turtle_bud", "world/turtle.png", {
      frameWidth: 15,
      frameHeight: 17,
    });

    this.load.spritesheet("snow_horn_bud", "world/snow_horn_bud.png", {
      frameWidth: 15,
      frameHeight: 14,
    });

    this.load.spritesheet("snow_bud", "world/snow_mushroom.png", {
      frameWidth: 15,
      frameHeight: 15,
    });

    this.load.spritesheet("fat_chicken", "world/fat_chicken.png", {
      frameWidth: 17,
      frameHeight: 21,
    });

    this.load.image("chest", "world/rare_chest.png");
    this.load.image("weather_shop", "world/weather_shop.webp");
    this.load.image("pet_shop", "world/pet_shop.webp");

    this.load.image("basic_chest", "world/basic_chest.png");
    this.load.image("luxury_chest", "world/luxury_chest.png");
    this.load.image("locked_disc", "world/locked_disc.png");
    this.load.image("key_disc", "world/key_disc.png");
    this.load.image("luxury_key_disc", "world/luxury_key_disc.png");

    // Stella Megastore items
    this.load.image("magma_stone", "world/magma_stone.webp");
    this.load.image("pet_specialist_hat", "world/pet_specialist_hat.webp");

    // Auction Items
    this.load.image("prizes_chest", "world/prizes_chest.png");
    this.load.image("pet_nft_egg", "world/pet_nft_egg.png");
    this.load.image("pet_bed", "world/pet_bed.webp");
    this.load.image("paw_prints_rug", "world/paw_prints_rug.webp");
    this.load.image("moon_fox_statue", "world/moon_fox_statue.webp");
    this.load.image("squirrel_onesie_npc", "world/squirrel_onesie_npc.webp");

    this.load.image("ronin_banner", "world/ronin_banner.webp");

    // Shown beside "AFK" under an away player's name
    this.load.image(AFK_SLEEPING_TEXTURE, SUNNYSIDE.icons.sleeping);

    this.load.image("yakkamon", "world/yakkamon.png");

    const chapter = getCurrentChapter(Date.now());
    // chapter = "Paw Prints"; // Testing only
    this.load.image("chapter_banner", CHAPTER_BANNERS[chapter as ChapterName]);

    this.load.spritesheet("glint", "world/glint.png", {
      frameWidth: 7,
      frameHeight: 7,
    });

    this.load.spritesheet("dog_1", "world/yellow_dog.webp", {
      frameWidth: 21,
      frameHeight: 22,
    });

    this.load.spritesheet("dog_2", "world/brown_dog.webp", {
      frameWidth: 20,
      frameHeight: 22,
    });

    this.load.spritesheet(
      "sleeping_dragon",
      "world/sleeping_dragon_teaser.webp",
      {
        frameWidth: 34,
        frameHeight: 33,
      },
    );

    super.preload();

    // Ambience SFX
    if (!this.sound.get("nature_1") && hasSceneSound(this, "nature_1")) {
      const nature1 = this.sound.add("nature_1");
      nature1.play({ loop: true, volume: 0.02 });
    }

    // Shut down the sound when the scene changes
    this.events.once("shutdown", () => {
      this.sound.getAllPlaying().forEach((sound) => {
        sound.destroy();
      });
    });
  }

  updateColyseus(faction: string) {
    this.mmoService?.getSnapshot().context.server?.send(0, {
      faction,
    });
  }

  private refreshWeatherStarterAlert = () => {
    const game = this.gameState;
    const waiting = !!getStarterWeatherItem({
      game,
      events: getWeatherEvents(game),
      now: Date.now(),
    });

    this.npcs.bailey?.setAlertVisible(waiting);
  };

  private clickNewYearPete() {
    const pete = this.npcs[NEW_YEAR_PETE.npc];
    if (!pete) return;

    if (!this.checkDistanceToSprite(pete, NPC_TALK_DISTANCE)) {
      pete.speak(translate("base.far.away"));
      playActionSound("refuse");
      return;
    }

    // After this click: the scene closes any menu that a click lands outside of
    this.time.delayedCall(0, () => this.showNPCWaveMenu(pete));
  }

  async create() {
    super.create();

    // Players left standing at the statue do the rounds of the delivery NPCs
    // while they are away
    this.idleStrolls = new IdleStrolls({
      grid: () => this.createTourGrid(),
      homeArea: PLAZA_STATUE_SPAWN_AREA,
      npcs: () =>
        getKeys(this.npcs)
          .filter((npc) => npc in NPC_DELIVERY_LEVELS)
          .map((npc) => this.npcs[npc] as BumpkinContainer),
      canStrollTo: ({ x, y }) => !remoteInAnyArea(x, y, this.getHiddenAreas()),
    });

    this.placeables = {};
    this.dogs = {};
    this.pets = {};
    this.events.once("shutdown", this.detachBuds, this);
    this.events.once("destroy", this.detachBuds, this);

    const weatherShop = this.add.sprite(728, 250, "weather_shop");
    weatherShop.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(weatherShop, 75)) {
        interactableModalManager.open("weather_shop");
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });

    const petShop = this.add.sprite(164, 136, "pet_shop");
    petShop.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(petShop, 75)) {
        interactableModalManager.open("pet_shop");
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });

    const prizesChest = this.add.sprite(560, 245, "prizes_chest");
    prizesChest.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(prizesChest, 100)) {
        interactableModalManager.open("chapter_raffles");
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });

    this.addDesignShowcaseBoard();
    this.addChapterCropWeekBoard();

    this.addYakkamon();

    const prizesLabel = new Label(this, "PRIZES", "gold");
    prizesLabel.setPosition(560, 230);
    prizesLabel.setDepth(10000000);
    this.add.existing(prizesLabel);

    let bumpkins = PLAZA_BUMPKINS;
    const now = Date.now();
    const { holiday } = getBumpkinHoliday({ now });
    const isHoliday = holiday === new Date(now).toISOString().split("T")[0];

    if (!isHoliday) {
      bumpkins = [
        ...bumpkins,
        {
          x: 371,
          y: 420,
          npc: "pumpkin' pete",
        },
        {
          x: 795,
          y: 118,
          npc: "bert",
          direction: "left",
        },
        {
          x: 631,
          y: 98,
          npc: "timmy",
        },
        {
          x: 307,
          y: 72,
          npc: "raven",
          direction: "left",
        },

        {
          x: 480,
          y: 140,
          npc: "cornwell",
        },
        {
          x: 90,
          y: 70,
          npc: "tywin",
        },
      ];
    } else {
      bumpkins = [
        ...bumpkins,
        {
          x: 555,
          y: 252,
          npc: "pumpkin' pete",
          hideLabel: true,
        },
        {
          x: 575,
          y: 252,
          npc: "tywin",
          direction: "left",
          hideLabel: true,
        },
        {
          x: 640,
          y: 250,
          npc: "cornwell",
          direction: "left",
          hideLabel: true,
        },

        {
          x: 620,
          y: 245,
          npc: "bert",
          hideLabel: true,
        },
        {
          x: 584,
          y: 230,
          npc: "timmy",
          hideLabel: true,
        },
        {
          x: 307,
          y: 72,
          npc: "raven",
          direction: "left",
        },
      ];
    }

    if (isNewYearGiftOn(now)) {
      bumpkins = [
        ...bumpkins,
        { ...NEW_YEAR_PETE, onClick: () => this.clickNewYearPete() },
      ];
    }

    this.initialiseNPCs(
      bumpkins.map((bumpkin) =>
        bumpkin.npc === "mayor"
          ? { ...bumpkin, onClick: () => this.clickMayor() }
          : bumpkin,
      ),
    );

    // New players are guided to their first delivery however they got here,
    // unless they already picked a delivery to travel to
    const firstDelivery = getFirstDeliveryOrder(this.gameState);
    if (firstDelivery && !getDeliveryNavigation()) {
      startDeliveryNavigation({
        orderId: firstDelivery.id,
        npc: firstDelivery.from,
      });
    }

    const stopGuiding = mayorGuideManager.listen(
      getKeys(this.npcs)
        .filter((npc) => npc !== "mayor" && npc !== NEW_YEAR_PETE.npc)
        .sort((a, b) => getPlazaNPCLabel(a).localeCompare(getPlazaNPCLabel(b))),
      (npc) => this.startMayorTour(npc),
    );
    const stopMayorTours = () => {
      stopGuiding();
      this.mayorTourTimer?.remove();
      this.mayorTourTimer = undefined;
      this.mayorTour = undefined;
      this.tourObstacles = [];
    };
    // Leaving the World destroys the game without a "shutdown" event, and the
    // Mayor's offer to guide must not outlive the scene
    this.events.once("shutdown", stopMayorTours);
    this.events.once("destroy", stopMayorTours);

    // A "!" over Bailey while the player's free weather item waits there.
    // Rechecked on every save and every minute, as threats start and end.
    this.refreshWeatherStarterAlert();
    this.game.events.on(
      "gameStateUpdated",
      this.refreshWeatherStarterAlert,
      this,
    );
    const weatherStarterTimer = this.time.addEvent({
      delay: 60 * 1000,
      loop: true,
      callback: this.refreshWeatherStarterAlert,
    });
    const stopWeatherStarterAlert = () => {
      this.game.events.off(
        "gameStateUpdated",
        this.refreshWeatherStarterAlert,
        this,
      );
      weatherStarterTimer.remove();
    };
    this.events.once("shutdown", stopWeatherStarterAlert);
    this.events.once("destroy", stopWeatherStarterAlert);

    if (!this.joystick && !localStorage.getItem("mmo_introduction.read")) {
      this.arrows = this.add
        .sprite(
          (this.currentPlayer?.x ?? 0) + 2,
          (this.currentPlayer?.y ?? 0) - 4,
          "arrows_to_move",
        )
        .setDepth(1000000000000);
      // Held at its CSS size around the player, so it stays clear of the
      // name tag when zoomed out [BaseScene.playerZoom].
      const fitArrows = (zoom: number) => this.arrows?.setScale(1 / zoom);
      fitArrows(this.playerZoom);
      this.events.on(WORLD_USER_ZOOM_EVENT, fitArrows);
      this.events.once("shutdown", () =>
        this.events.off(WORLD_USER_ZOOM_EVENT, fitArrows),
      );
    }

    if (this.gameState.inventory["Treasure Key"]) {
      this.add.sprite(106, 140, "key_disc").setDepth(1000000000);
    } else {
      this.add.sprite(106, 140, "locked_disc").setDepth(1000000000);
    }

    // Sprites
    const basicChest = this.add.sprite(106, 160, "basic_chest");
    this.physics.world.enable(basicChest);
    this.colliders?.add(basicChest);
    this.tourObstacles.push(basicChest);
    this.triggerColliders?.add(basicChest);
    (basicChest.body as Phaser.Physics.Arcade.Body)
      .setSize(17, 20)
      .setOffset(0, 0)
      .setImmovable(true)
      .setCollideWorldBounds(true);
    basicChest.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(basicChest, 75)) {
        interactableModalManager.open("basic_chest");
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });

    const luxuryChest = this.add.sprite(825, 70, "luxury_chest");
    this.physics.world.enable(luxuryChest);
    this.colliders?.add(luxuryChest);
    this.tourObstacles.push(luxuryChest);
    this.triggerColliders?.add(luxuryChest);
    (luxuryChest.body as Phaser.Physics.Arcade.Body)
      .setSize(17, 20)
      .setOffset(0, 0)
      .setImmovable(true)
      .setCollideWorldBounds(true);
    luxuryChest.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(luxuryChest, 75)) {
        interactableModalManager.open("luxury_chest");
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });

    this.add.sprite(321.5, 230, "shop_icon");

    const dragon = this.add
      .sprite(142, 16, "sleeping_dragon")
      .setDepth(10000000);
    this.anims.create({
      key: "sleeping_dragon_animation",
      frames: this.anims.generateFrameNumbers("sleeping_dragon", {
        start: 0,
        end: 1,
      }),
      repeat: -1,
      frameRate: 1,
    });
    dragon.play("sleeping_dragon_animation", true);

    const balloon = this.add.sprite(510, 228, "balloon");

    balloon.setDepth(272);

    const balloonLabel = new Label(this, "FLY", "brown");
    balloonLabel.setPosition(510, 208);
    balloonLabel.setDepth(10000000);
    this.add.existing(balloonLabel);

    // On clikc open
    balloon.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      interactableModalManager.open("air_balloon");
    });

    if (this.gameState.inventory["Luxury Key"]) {
      this.add.sprite(825, 50, "luxury_key_disc").setDepth(1000000000);
    } else {
      this.add.sprite(825, 50, "locked_disc").setDepth(1000000000);
    }

    const clubHouseLabel = new Label(this, "CLUBHOUSE", "brown", "gift_icon");
    clubHouseLabel.setPosition(152, 262);
    clubHouseLabel.setDepth(10000000);
    this.add.existing(clubHouseLabel);

    // Plaza Bud
    const fatChicken = this.add.sprite(106, 352, "fat_chicken");
    this.anims.create({
      key: "fat_chicken_animation",
      frames: this.anims.generateFrameNumbers("fat_chicken", {
        start: 0,
        end: 8,
      }),
      repeat: -1,
      frameRate: 10,
    });
    fatChicken.play("fat_chicken_animation", true);
    fatChicken.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(fatChicken, 75)) {
        interactableModalManager.open("fat_chicken");
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });

    // Plaza Bud
    const bud = this.add.sprite(525, 436, "plaza_bud");
    this.anims.create({
      key: "plaza_bud_animation",
      frames: this.anims.generateFrameNumbers("plaza_bud", {
        start: 0,
        end: 8,
      }),
      repeat: -1,
      frameRate: 10,
    });
    bud
      .play("plaza_bud_animation", true)
      .setInteractive({ cursor: "pointer" })
      .on("pointerdown", () => {
        if (this.checkDistanceToSprite(bud, 75)) {
          interactableModalManager.open("bud");
        } else {
          this.currentPlayer?.speak(translate("base.iam.far.away"));
          playActionSound("refuse");
        }
      });

    const season = this.gameState.season.season;

    // List of all seasonal elements
    const seasonElements = [
      "Water",
      "Ground",
      "Flowers & Grass",
      "Paths",
      "Paths Layer 2",
      "Decoration Base",
      "Decoration Base 2",
      "Decoration Base 3",
      "Decorations Layer 2",
      "Decorations Layer 3",
      "Building Base",
      "Building Base Decorations",
      "Building Layer 2",
      "Building Layer 3",
      "Building Layer 4",
      "Club House Roof",
      "Club House Base",
    ];
    const seasons = ["Spring", "Summer", "Autumn", "Winter"];

    const topElements = [
      "Decorations Layer 2",
      "Decorations Layer 3",
      "Building Layer 2",
      "Building Layer 3",
      "Building Layer 4",
      "Club House Roof",
    ];

    const topElementsSet = new Set(topElements);

    // Filter all seasonal layers that are not used for the active season
    seasons
      .filter((seasonName) => seasonName !== capitalize(season)) // Skip the active season
      .forEach((seasonName) => {
        seasonElements.forEach((element) => {
          const layerName = `${element}/${seasonName} ${element}`;
          const layer = this.layers[layerName];

          if (!layer) return; // Skip undefined layers

          layer.setVisible(false); // Hide inactive season layer

          // Set depth for elements that should be drawn on top
          if (topElementsSet.has(element)) {
            const activeLayerName = `${element}/${capitalize(season)} ${element}`;
            this.layers[activeLayerName]?.setDepth(1000000);
          }
        });
      });

    // Enable/disable chapter-specific layers
    const chapter = getCurrentChapter(Date.now());

    // Testing only
    // chapter = "Paw Prints";

    const activeChapterLayerName = CHAPTER_LAYERS[chapter];

    // Hide all known chapter layers first
    Object.values(CHAPTER_LAYERS).forEach((name) => {
      if (!name) return;
      this.layers[name]?.setVisible(false);
    });

    // Show only the active chapter layer (if present in the map)
    if (activeChapterLayerName) {
      this.layers[activeChapterLayerName]?.setVisible(true);
    }

    // Banner
    this.add.image(400, 225, "chapter_banner").setDepth(225);
    // .setInteractive({ cursor: "pointer" })
    // .on("pointerdown", () => {
    //   interactableModalManager.open(banner);
    // });
    this.add.image(464, 225, "chapter_banner").setDepth(225);

    this.add.image(480, 386, "chapter_banner").setDepth(386);

    this.add.sprite(385, 386, "chapter_banner").setDepth(386);

    // Ronin Banner
    this.add.sprite(400, 150, "ronin_banner").setDepth(150);
    this.add.sprite(330, 355, "ronin_banner").setDepth(355);
    this.add.sprite(672, 270, "ronin_banner").setDepth(270);
    this.add.sprite(41, 287, "ronin_banner").setDepth(287);
    this.add.sprite(106, 110, "ronin_banner").setDepth(120);

    const bud3 = this.add.sprite(176, 290, "plaza_bud_3");
    this.anims.create({
      key: "plaza_bud_animation_3",
      frames: this.anims.generateFrameNumbers("plaza_bud_3", {
        start: 0,
        end: 8,
      }),
      repeat: -1,
      frameRate: 10,
    });
    bud3
      .play("plaza_bud_animation_3", true)
      .setInteractive({ cursor: "pointer" })
      .on("pointerdown", () => {
        if (this.checkDistanceToSprite(bud3, 75)) {
          interactableModalManager.open("bud");
        } else {
          this.currentPlayer?.speak(translate("base.iam.far.away"));
          playActionSound("refuse");
        }
      });

    const turtle = this.add.sprite(119, 293, "turtle_bud");
    turtle.setScale(-1, 1);
    this.anims.create({
      key: "turtle_bud_anim",
      frames: this.anims.generateFrameNumbers("turtle_bud", {
        start: 0,
        end: 8,
      }),
      repeat: -1,
      frameRate: 10,
    });
    turtle
      .play("turtle_bud_anim", true)
      .setInteractive({ cursor: "pointer" })
      .on("pointerdown", () => {
        if (this.checkDistanceToSprite(turtle, 75)) {
          interactableModalManager.open(
            this.isBudBoxRewardAvailable() ? "bud_box_guide" : "bud",
          );
        } else {
          this.currentPlayer?.speak(translate("base.iam.far.away"));
          playActionSound("refuse");
        }
      });

    const snowHornBud = this.add.sprite(128, 235, "snow_horn_bud");
    snowHornBud.setScale(-1, 1);
    this.anims.create({
      key: "snow_horn_bud_anim",
      frames: this.anims.generateFrameNumbers("snow_horn_bud", {
        start: 0,
        end: 8,
      }),
      repeat: -1,
      frameRate: 10,
    });
    snowHornBud.setVisible(false).play("snow_horn_bud_anim", true);

    const chest = this.add
      .sprite(152, 230, "chest")
      .setVisible(false)
      .setInteractive({ cursor: "pointer" })
      .on("pointerdown", () => {
        if (this.checkDistanceToSprite(chest, 75)) {
          interactableModalManager.open("clubhouse_reward");
        } else {
          this.currentPlayer?.speak(translate("base.iam.far.away"));
          playActionSound("refuse");
        }
      });

    const refreshBudBoxIndicator = () => {
      clubHouseLabel.setIconVisible(this.isBudBoxRewardAvailable());
    };

    refreshBudBoxIndicator();
    this.game.events.on("gameStateUpdated", refreshBudBoxIndicator);
    this.events.once("shutdown", () => {
      this.game.events.off("gameStateUpdated", refreshBudBoxIndicator);
    });

    if (this.textures.exists("sparkle")) {
      const sparkle = this.add.sprite(567, 191, "sparkle");
      sparkle.setDepth(1000000);

      this.anims.create({
        key: `sparkel_anim`,
        frames: this.anims.generateFrameNumbers("sparkle", {
          start: 0,
          end: 6,
        }),
        repeat: -1,
        frameRate: 6,
      });

      const sparkle2 = this.add.sprite(589, 205.5, "sparkle");
      sparkle2.setDepth(1000000);

      const sparkle3 = this.add.sprite(599, 181, "sparkle");
      sparkle3.setDepth(1000000);

      const sparkle4 = this.add.sprite(612, 204, "sparkle");
      sparkle4.setDepth(1000000);

      const sparkle5 = this.add.sprite(634, 191, "sparkle");
      sparkle5.setDepth(1000000);

      sparkle.play(`sparkel_anim`, true);
      sparkle2.play(`sparkel_anim`, true);
      sparkle3.play(`sparkel_anim`, true);
      sparkle4.play(`sparkel_anim`, true);
      sparkle5.play(`sparkel_anim`, true);
    }

    // After Paw Prints, items are added on the tiled map itself
    // TODO - delete this code once Crabs and Traps is released
    if (chapter === "Paw Prints") {
      const nft1 = this.add.image(567, 181, "moon_fox_statue");
      nft1.setDepth(191);

      const nft2 = this.add.image(589, 200, "pet_nft_egg");
      nft2.setDepth(205);

      const nft3 = this.add.image(601, 196, "paw_prints_rug");
      nft3.setDepth(181);

      const nft4 = this.add.image(612, 200, "squirrel_onesie_npc");
      nft4.setDepth(205);

      const nft5 = this.add.image(635, 193, "pet_bed");
      nft5.setDepth(181);

      this.add.image(248, 244, "magma_stone");

      this.add.image(288.5, 247, "pet_specialist_hat");
    }

    const door = this.colliders
      ?.getChildren()
      .find((object) => object.data?.list?.id === "clubhouse_door");

    // TODO
    const canAccess = Object.keys(this.gameState.buds ?? {}).length > 0;

    if (door && canAccess) {
      this.physics.world.disable(door);
    }

    // Opening and closing clubhouse door
    this.onCollision["clubhouse_door"] = async (obj1, obj2) => {
      if (!canAccess) {
        interactableModalManager.open("guild_house");
        return;
      }

      const wasOpen = chest.visible;
      const isOpen = (obj1 as any).y > (obj2 as any).y;

      const roofBase = `${"Club House Base"}/${capitalize(season)} ${"Club House Base"}`;
      const roofLayer = `${"Club House Roof"}/${capitalize(season)} ${"Club House Roof"}`;

      this.layers[roofLayer].setVisible(isOpen);
      this.layers[roofBase].setVisible(isOpen);
      this.layers["Club House Door"].setVisible(isOpen);
      clubHouseLabel.setVisible(isOpen);

      snowHornBud.setVisible(!isOpen);
      chest.setVisible(!isOpen);
      refreshBudBoxIndicator();

      if (wasOpen === isOpen) {
        playActionSound("door");
        this.mmoService?.getSnapshot().context.server?.send(0, {
          action: "open_clubhouse",
        });
      }

      return;
    };

    const server = this.mmoService?.getSnapshot().context.server;
    if (!server) return;

    const stopActions = stateCallbacks(server)(server.state).actions.onAdd(
      async (action) => {
        if (
          action.event === "open_clubhouse" &&
          !!this.layers["Club House Door"].visible
        ) {
          this.layers["Club House Door"].setVisible(false);

          await new Promise((res) => setTimeout(res, 1000));

          this.layers["Club House Door"].setVisible(true);
        }
      },
    );
    // The room outlives the scene: stop listening when it shuts down.
    this.events.once("shutdown", stopActions);
    this.events.once("destroy", stopActions);
  }

  /**
   * Yakkamon opens the pre-registration modal where players claim their sign up
   * code. Placed on square (12, 18) of the Tiled map - the map is 16px per tile,
   * and Phaser sprites are centre-anchored, hence the + 8 on each axis. The extra
   * offsets nudge them off the tile centre to sit nicely against the scenery.
   */
  addYakkamon() {
    const x = 12 * SQUARE_WIDTH + SQUARE_WIDTH / 2 + 10;
    const y = 18 * SQUARE_WIDTH + SQUARE_WIDTH / 2 - 42;

    const yakkamon = this.add.sprite(x, y, "yakkamon").setDepth(y);

    const label = new Label(this, "YAKKAMON", "gold");
    label.setPosition(x, y - 21);
    label.setDepth(10000000);
    this.add.existing(label);

    yakkamon.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(yakkamon, 75)) {
        interactableModalManager.open("yakkamon");
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });
  }

  /**
   * Chapter Crop Week cooking leaderboard noticeboard. It stands in the free
   * nook just right of the spawn statue (tiles 30-32 x 15-18 of
   * `seasonal_plaza.json`, outside the 7x7 spawn block centred on the statue)
   * and opens the top-100 event-recipe cooks modal. Only players with event
   * access see it: admin testers ahead of the start date, everyone during the
   * week, nobody after it ends.
   */
  addChapterCropWeekBoard() {
    if (!hasChapterCropWeekAccess(this.gameState)) return;

    const board = this.add.sprite(504, 288, "showcase_board").setDepth(1000000);

    // Only the base of the board blocks movement, so players can walk behind it
    this.physics.world.enable(board);
    this.colliders?.add(board);
    this.tourObstacles.push(board);
    (board.body as Phaser.Physics.Arcade.Body)
      .setSize(40, 8)
      .setOffset(0, 22)
      .setImmovable(true)
      .setCollideWorldBounds(true);

    board.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (!this.checkDistanceToSprite(board, 75)) {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
        return;
      }

      interactableModalManager.open("chapter_crop_week_leaderboard");
    });

    const label = new Label(this, "TOP COOKS", "gold");
    label.setPosition(504, 267);
    label.setDepth(10000000);
    this.add.existing(label);
  }

  /**
   * Noticeboard that opens the Farm Design Showcase. It sits at a high depth so
   * players walk behind it, and gets an unread icon while the showcase holds a
   * design this player has not opened yet.
   */
  addDesignShowcaseBoard() {
    const board = this.add.sprite(560, 339, "showcase_board").setDepth(1000000);

    // Only the base of the board blocks movement, so players can walk behind it
    this.physics.world.enable(board);
    this.colliders?.add(board);
    this.tourObstacles.push(board);
    (board.body as Phaser.Physics.Arcade.Body)
      .setSize(40, 8)
      .setOffset(0, 22)
      .setImmovable(true)
      .setCollideWorldBounds(true);

    let unreadIcon: Phaser.GameObjects.Image | undefined;

    board.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (!this.checkDistanceToSprite(board, 75)) {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
        return;
      }

      // The modal marks everything it loads as seen
      unreadIcon?.destroy();
      unreadIcon = undefined;

      interactableModalManager.open("design_showcase");
    });

    const token = this.authService.getSnapshot().context.user.rawToken ?? "";

    getShowcasedDesigns({ token })
      .then((designs) => {
        if (!board.active) return;

        if (hasUnseenDesigns(designs)) {
          unreadIcon = this.add.image(560, 321, "speaker").setDepth(1000000000);
        }

        this.addShowcaseGardeners(designs, () => {
          unreadIcon?.destroy();
          unreadIcon = undefined;
        });
      })
      .catch(() => undefined);
  }

  /**
   * Spawns the three most recently showcased designers as bumpkins watering
   * the fenced field below the Design Showcase board. Clicking one opens the
   * showcase, just like the board itself.
   */
  addShowcaseGardeners(designs: ShowcasedDesign[], onOpen: () => void) {
    const latest = [...designs]
      .sort((a, b) => b.showcasedAt - a.showcasedAt)
      .slice(0, SHOWCASE_FIELD_SPOTS.length);

    latest.forEach((design, i) => {
      const { x, y, direction } = SHOWCASE_FIELD_SPOTS[i];
      const clothing = { ...design.bumpkin, updatedAt: 0 };

      const gardener: BumpkinContainer = new BumpkinContainer({
        scene: this,
        x,
        y,
        clothing,
        direction,
        npc: true,
        onClick: () => {
          const distance = Phaser.Math.Distance.BetweenPoints(
            gardener,
            this.currentPlayer as BumpkinContainer,
          );

          if (distance > 75) {
            this.currentPlayer?.speak(translate("base.iam.far.away"));
            playActionSound("refuse");
            return;
          }

          onOpen();
          interactableModalManager.open("design_showcase");
        },
      });
      gardener.setDepth(SHOWCASE_GARDENER_DEPTH);

      this.keepWatering(gardener, clothing);
    });
  }

  /**
   * Loads the outfit's watering spritesheet (BumpkinContainer only bakes
   * idle/walking/dig/drilling into its own sheets) and keeps the loop playing.
   * Re-asserted every frame because BumpkinContainer swaps to its own idle
   * animation once its base sheet finishes loading.
   */
  private keepWatering(
    container: BumpkinContainer,
    clothing: Player["clothing"],
  ) {
    const outfitKey = tokenUriBuilder(clothing);
    const sheetKey = `watering-${outfitKey}`;
    const animKey = `watering-anim-${outfitKey}`;

    if (!this.anims.exists(animKey) && !this.textures.exists(sheetKey)) {
      this.load.spritesheet(sheetKey, getAnimationUrl(clothing, ["watering"]), {
        frameWidth: 96,
        frameHeight: 64,
      });
      this.load.once(`filecomplete-spritesheet-${sheetKey}`, () => {
        if (this.anims.exists(animKey) || !this.textures.exists(sheetKey)) {
          return;
        }

        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers(sheetKey),
          frameRate: 10,
          repeat: -1,
        });
      });
      this.load.start();
    }

    const reassert = () => {
      if (!container.active) {
        this.events.off("update", reassert);
        return;
      }

      const sprite = container.sprite;
      if (!sprite?.active || !this.anims.exists(animKey)) return;

      if (sprite.anims.getName() !== animKey || !sprite.anims.isPlaying) {
        sprite.play(animKey, true);
      }
    };
    this.events.on("update", reassert);
  }

  /**
   * Buds placed in this scene, from the room's change events instead of a
   * pass over every bud in the room each frame [SceneRoster].
   */
  syncPlaceables() {
    const server = this.mmoServer;
    if (!server?.state.buds) return;

    if (!this.budRoster || this.budRoom !== server) {
      // A new room (server change) lists its own buds: clear the last one's
      Object.values(this.placeables).forEach((placeable) =>
        placeable.destroy(),
      );
      this.placeables = {};
      this.detachBuds();
      this.budRoom = server;
      const $ = stateCallbacks(server);
      this.budRoster = new SceneRoster<Bud>({
        collection: $(server.state).buds as RosterCollection<Bud>,
        changes: itemChanges($),
        sceneId: this.scene.key,
        now: () => performance.now(),
      });
    }

    const roster = this.budRoster;
    const { added, removed } = roster.drain();

    removed.forEach((sessionId) => {
      this.placeables[sessionId]?.disappear();
      delete this.placeables[sessionId];
    });

    added.forEach(({ key: sessionId, item: bud }) => {
      this.placeables[sessionId]?.disappear();
      this.placeables[sessionId] = new PlaceableContainer({
        sprite: `https://${budImageDomain}.sunflower-land.com/sheets/idle/${bud.id}.webp`,
        x: bud.x,
        y: bud.y,
        scene: this,
      });
    });

    // Destroyed by something else: place it again next frame.
    roster.entries.forEach((_entry, sessionId) => {
      if (this.placeables[sessionId]?.active === false) {
        delete this.placeables[sessionId];
        roster.readd(sessionId);
      }
    });
  }

  private detachBuds() {
    this.budRoster?.dispose();
    this.budRoster = undefined;
    this.budRoom = undefined;
  }

  public addDog(id: 1 | 2, x: number, y: number, onPatted: () => void) {
    const dogContainer = new DogContainer(this, x, y, id, onPatted);
    this.dogs[id] = dogContainer;
  }

  /** A dog was walking last frame [isMovingInView]. */
  private dogsWalking = false;

  public updateDogs() {
    const server = this.mmoServer;
    if (!server) return;

    this.dogsWalking = false;
    server.state.dogs?.forEach((dog) => {
      const dogContainer = this.dogs[dog.id];
      if (!dogContainer) {
        this.addDog(dog.id, dog.x, dog.y, () => {
          server.send("pat_dog", {
            action: "pat_dog",
            id: dog.id,
          });
        });
        return;
      }

      if (dogContainer) {
        const distance = Math.sqrt(
          (dogContainer.x - dog.x) ** 2 + (dogContainer.y - dog.y) ** 2,
        );
        if (distance > 2) {
          if (dog.x > dogContainer.x) {
            dogContainer.faceRight();
          } else if (dog.x < dogContainer.x) {
            dogContainer.faceLeft();
          }

          dogContainer.walk();
          this.dogsWalking = true;
        } else {
          dogContainer.idle();
        }

        dogContainer.x = Phaser.Math.Linear(dogContainer.x, dog.x, 0.05);
        dogContainer.y = Phaser.Math.Linear(dogContainer.y, dog.y, 0.05);

        dogContainer.setDepth(dogContainer.y);
      }
    });
  }

  /** The dogs glide a share of the way each frame, and the Mayor walks his tours: keep the full rate. */
  protected isMovingInView() {
    const tour = this.mayorTour?.state;
    return (
      super.isMovingInView() ||
      this.dogsWalking ||
      tour === "leading" ||
      tour === "returning"
    );
  }

  protected isShowingMovementHint() {
    return !!this.arrows?.visible;
  }

  public update() {
    super.update();
    this.syncPlaceables();

    if (this.movementAngle && this.arrows) {
      this.arrows.setVisible(false);
    }

    this.updateDogs();
    this.updateMayorTour();
  }

  /** The Mayor's own click: his panel as usual, unless he is out on a tour. */
  private clickMayor() {
    const mayor = this.npcs.mayor;
    if (!mayor || !this.currentPlayer) return;

    if (this.mayorTour) {
      mayor.speak(
        translate(
          this.mayorTour.state === "leading"
            ? "mayor.guide.followMe"
            : "mayor.guide.backSoon",
        ),
      );
      return;
    }

    const distance = Phaser.Math.Distance.BetweenPoints(
      mayor,
      this.currentPlayer,
    );
    if (distance > NPC_TALK_DISTANCE) {
      mayor.speak(translate("base.far.away"));
      playActionSound("refuse");
      return;
    }

    npcModalManager.open("mayor");
  }

  /**
   * The plaza's walkable grid as it stands: the map's collisions, plus every
   * NPC but the Mayor (who steps through people while he walks).
   */
  private createTourGrid() {
    const collisions = (this.map.getObjectLayer("Collision")?.objects ??
      []) as PlazaRect[];

    const npcs = getKeys(this.npcs)
      .filter((npc) => npc !== "mayor")
      .map((npc) => this.npcs[npc] as BumpkinContainer)
      .map(({ x, y }) => getNPCBodyRect({ x, y }));

    // The chests and noticeboard bases, where their bodies are
    const obstacles = this.tourObstacles
      .map((sprite) => sprite.body as Phaser.Physics.Arcade.Body | null)
      .filter((body) => !!body?.enable)
      .map((body) => {
        const { x, y, width, height } = body as Phaser.Physics.Arcade.Body;
        return { x, y, width, height };
      });

    return createPlazaGrid({
      width: this.map.width,
      height: this.map.height,
      collisions,
      extra: [...npcs, ...obstacles],
    });
  }

  /** The Mayor sets off for an NPC, and the player's Bumpkin follows him. */
  private startMayorTour(npc: NPCName) {
    const mayor = this.npcs.mayor;
    const target = this.npcs[npc];
    const player = this.currentPlayer;
    if (!mayor || !target || !player || this.mayorTour) return;

    const tour = getPlazaTour({
      grid: this.createTourGrid(),
      mayor: { x: mayor.x, y: mayor.y },
      player: { x: player.x, y: player.y },
      npc: { x: target.x, y: target.y },
    });

    if (!tour) {
      mayor.speak(translate("mayor.guide.noWay"));
      return;
    }

    // He walks through people on the way, rather than shoving the player
    (mayor.body as Phaser.Physics.Arcade.Body).enable = false;
    mayor.speak(translate("mayor.guide.followMe"));

    this.mayorTour = {
      state: "leading",
      mayorPath: tour.mayor,
      mayorLength: getPathLength(tour.mayor),
      mayorWalked: 0,
      playerPath: tour.player,
      playerLength: getPathLength(tour.player),
      playerWalked: 0,
      leadIn: tour.leadIn,
      mayorWaiting: false,
      npc,
    };
  }

  /**
   * Puts a Bumpkin `walked` along a path, facing the way it is going, with
   * its legs moving only while it is.
   */
  private walkAlong(
    bumpkin: BumpkinContainer,
    path: PlazaPoint[],
    walked: number,
    moving: boolean,
  ) {
    const { x, y } = getPointAlongPath(path, walked);

    if (x > bumpkin.x + 0.05) bumpkin.faceRight();
    else if (x < bumpkin.x - 0.05) bumpkin.faceLeft();

    bumpkin.setPosition(x, y);

    if (moving && !bumpkin.isWalkingScripted) bumpkin.startScriptedWalk();
    if (!moving && bumpkin.isWalkingScripted) bumpkin.endScriptedWalk();
  }

  private updateMayorTour() {
    const tour = this.mayorTour;
    const mayor = this.npcs.mayor;
    const player = this.currentPlayer;
    if (!tour || !mayor || !player) return;

    // Frames can stall (a hidden tab); don't jump a whole leg at once
    const seconds = Math.min(this.game.loop.delta, 100) / 1000;

    if (tour.state === "leading") {
      // The player took the controls back - they're on their own now
      if (this.movementAngle !== undefined) {
        player.endScriptedWalk();
        this.sendMayorHome();
        return;
      }

      // The player walks the Mayor's own route, so the spacing goes by how
      // far apart they are along it: the player never gets closer than the
      // gap, and he stops for them when they fall behind.
      const behind = () => tour.leadIn + tour.mayorWalked - tour.playerWalked;

      if (tour.mayorWaiting) {
        tour.mayorWaiting = behind() > TOUR_RESUME_LEAD;
      } else {
        tour.mayorWaiting = behind() > TOUR_MAX_LEAD;
      }

      const mayorMoves =
        !tour.mayorWaiting && tour.mayorWalked < tour.mayorLength;

      if (mayorMoves) {
        tour.mayorWalked = Math.min(
          tour.mayorLength,
          tour.mayorWalked + MAYOR_TOUR_SPEED * seconds,
        );
      }
      this.walkAlong(mayor, tour.mayorPath, tour.mayorWalked, mayorMoves);

      // Only as far as keeps the gap - so a player at the gap walks at the
      // Mayor's pace instead of stopping and starting. Their walk ends a gap
      // short of his, so they stop a step behind him.
      const mayorArrived = tour.mayorWalked >= tour.mayorLength;
      const step = Math.max(
        0,
        Math.min(
          PLAYER_TOUR_SPEED * seconds,
          tour.playerLength - tour.playerWalked,
          mayorArrived ? Infinity : behind() - TOUR_FOLLOW_GAP,
        ),
      );
      const playerMoves = step > 0.01;
      tour.playerWalked += step;

      this.walkAlong(player, tour.playerPath, tour.playerWalked, playerMoves);
      mayor.setDepth(Math.floor(mayor.y));

      if (
        tour.mayorWalked >= tour.mayorLength &&
        tour.playerWalked >= tour.playerLength
      ) {
        this.arriveWithMayor(tour.npc);
      }

      return;
    }

    if (tour.state === "returning") {
      tour.walked = Math.min(
        tour.length,
        tour.walked + MAYOR_TOUR_SPEED * seconds,
      );
      this.walkAlong(mayor, tour.path, tour.walked, true);
      mayor.setDepth(Math.floor(mayor.y));

      if (tour.walked >= tour.length) this.finishMayorTour();
    }
  }

  /** Both face the NPC, the Mayor says so, and soon heads back to his post. */
  private arriveWithMayor(npc: NPCName) {
    const mayor = this.npcs.mayor;
    const target = this.npcs[npc];
    const player = this.currentPlayer;
    if (!mayor || !player) return;

    mayor.endScriptedWalk();
    player.endScriptedWalk();

    if (target) {
      if (target.x < player.x) player.faceLeft();
      else if (target.x > player.x) player.faceRight();
      if (target.x < mayor.x) mayor.faceLeft();
      else if (target.x > mayor.x) mayor.faceRight();
    }

    mayor.speak(translate("mayor.guide.hereWeAre"));

    this.mayorTour = { state: "arrived" };
    this.mayorTourTimer = this.time.delayedCall(TOUR_LINGER_MS, () => {
      this.mayorTourTimer = undefined;
      this.sendMayorHome();
    });
  }

  /** The Mayor walks back to his post on his own. */
  private sendMayorHome() {
    const mayor = this.npcs.mayor;
    if (!mayor) return;

    const path = getPlazaRoute({
      grid: this.createTourGrid(),
      from: { x: mayor.x, y: mayor.y },
      to: MAYOR_POST,
    });

    if (!path) {
      this.finishMayorTour();
      return;
    }

    this.mayorTour = {
      state: "returning",
      path,
      length: getPathLength(path),
      walked: 0,
    };
  }

  /** Back at his post, solid again and facing Pete. */
  private finishMayorTour() {
    const mayor = this.npcs.mayor;
    this.mayorTour = undefined;
    if (!mayor) return;

    mayor.endScriptedWalk();
    mayor.setPosition(MAYOR_POST.x, MAYOR_POST.y);
    mayor.setDepth(MAYOR_POST.y);
    mayor.faceLeft();
    (mayor.body as Phaser.Physics.Arcade.Body).enable = true;
  }
}
