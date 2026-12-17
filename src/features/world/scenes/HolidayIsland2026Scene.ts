import mapJSON from "assets/map/holiday_island_2026.json";
import type { SceneId } from "../mmoMachine";
import { BaseScene, type NPCBumpkin } from "./BaseScene";
import { interactableModalManager } from "../ui/InteractableModals";
import { translate } from "lib/i18n/translate";
import { playActionSound } from "lib/utils/actionSounds";
import { Label } from "../containers/Label";

const ASSETS = "world/holiday_island_2026_assets";

/** Blizzard overlay: 20 frames of 320x200 at 70ms, tiled over the whole map */
const BLIZZARD = {
  key: "blizzard",
  frameWidth: 320,
  frameHeight: 200,
  frames: 20,
  frameRate: 1000 / 70,
  /** Above the decorations layer and the interaction icons */
  depth: 2000000,
  alpha: 0.7,
};
const BUMPKINS: NPCBumpkin[] = [
  // Either side of the portal, facing it: Jim just below the lamp on its
  // left, Joe below-left of the fireworks on its right
  { npc: "Frosty Jim", x: 270, y: 318 },
  { npc: "Nutcracker Joe", x: 515, y: 344, direction: "left" },
  // Hidden behind the Christmas tree (drawn over him), gives the event gift
  { npc: "santa", x: 392, y: 140, hideLabel: true },
];

const TILESET_KEY = "holiday_island_2026_tileset";
const TILESET_COLUMNS = 108;

type AnimatedProp = {
  key: string;
  file: string;
  frameWidth: number;
  frameHeight: number;
  frames: number;
  frameRate: number;
  /** Top-left corner on the map, in pixels */
  x: number;
  y: number;
  flipX?: boolean;
  /** Blocks the player (props standing on a walkable path) */
  solid?: boolean;
  /** Height of the solid body when it differs from the frame */
  bodyHeight?: number;
  /** Map y the prop sorts at, when that isn't the bottom of its frame */
  sortY?: number;
};

const PROPS: AnimatedProp[] = [
  {
    key: "christmas_tree",
    file: "christmas_tree.png",
    frameWidth: 121,
    frameHeight: 201,
    frames: 12,
    frameRate: 7,
    x: 333,
    y: 117,
    // Players can stand just below the penguins at the tree's base, which end
    // above the frame's bottom, and should draw in front of them
    sortY: 295,
  },
  {
    key: "portal_entrance",
    file: "portal_entrance.png",
    frameWidth: 48,
    frameHeight: 32,
    frames: 32,
    frameRate: 7,
    x: 370,
    y: 312,
    solid: true,
    // Reaches below the art so the player's head never slips under it
    bodyHeight: 42,
  },
  {
    key: "ice_fishing",
    file: "ice_fishing.png",
    frameWidth: 34,
    frameHeight: 48,
    frames: 9,
    frameRate: 7,
    x: 489,
    y: 537,
  },
  {
    key: "walrus",
    file: "walrus.png",
    frameWidth: 32,
    frameHeight: 18,
    frames: 8,
    frameRate: 7,
    x: 294,
    y: 565,
  },
  {
    key: "reindeer_1",
    file: "reindeer_1.png",
    frameWidth: 23,
    frameHeight: 23,
    frames: 18,
    frameRate: 1000 / 180,
    x: 589,
    y: 148,
    flipX: true,
  },
  {
    key: "reindeer_2",
    file: "reindeer_2.png",
    frameWidth: 23,
    frameHeight: 23,
    frames: 15,
    frameRate: 1000 / 180,
    x: 610,
    y: 96,
  },
  {
    key: "reindeer_3",
    file: "reindeer_3.png",
    frameWidth: 23,
    frameHeight: 25,
    frames: 18,
    frameRate: 1000 / 180,
    x: 628,
    y: 127,
  },
  {
    key: "goblin_santa",
    file: "goblin_santa.png",
    frameWidth: 18,
    frameHeight: 19,
    frames: 9,
    frameRate: 10,
    x: 406,
    y: 468,
    flipX: true,
    solid: true,
  },
  {
    key: "shop_npc",
    file: "shop_npc.png",
    frameWidth: 32,
    frameHeight: 38,
    frames: 9,
    frameRate: 7,
    x: 155,
    y: 375,
  },
];

export class HolidayIsland2026Scene extends BaseScene {
  sceneId: SceneId = "holiday_island_2026";

  constructor() {
    super({
      name: "holiday_island_2026",
      map: {
        json: mapJSON,
        imageKey: TILESET_KEY,
        defaultTilesetConfig: [
          {
            columns: TILESET_COLUMNS,
            firstgid: 1,
            image: "holiday_island_2026_tileset.png",
            imageheight: 720,
            imagewidth: 1944,
            margin: 1,
            name: "Sunnyside V3",
            spacing: 2,
            tilecount: 4320,
            tileheight: 16,
            tilewidth: 16,
          },
        ],
      },
    });
  }

  preload() {
    super.preload();

    PROPS.forEach(({ key, file, frameWidth, frameHeight }) => {
      this.load.spritesheet(key, `${ASSETS}/${file}`, {
        frameWidth,
        frameHeight,
      });
    });

    this.load.image("board_icon", "world/question_disc.png");
    this.load.image("shop_icon", "world/shop_disc.png");

    this.load.spritesheet(BLIZZARD.key, `${ASSETS}/blizzard.png`, {
      frameWidth: BLIZZARD.frameWidth,
      frameHeight: BLIZZARD.frameHeight,
    });
  }

  async create() {
    this.map = this.make.tilemap({ key: "holiday_island_2026" });
    super.create();

    const sprites = Object.fromEntries(
      PROPS.map((prop) => [prop.key, this.addAnimatedProp(prop)]),
    );

    const noticeboard = sprites.goblin_santa;
    this.addInteraction(noticeboard, 75, () =>
      interactableModalManager.open("event_noticeboard"),
    );
    this.add
      .image(noticeboard.x + 9, noticeboard.y - 8, "board_icon")
      .setDepth(1000000);

    const shop = sprites.shop_npc;
    this.addInteraction(shop, 120, () =>
      interactableModalManager.open("event_store"),
    );
    this.add.image(shop.x + 16, shop.y - 8, "shop_icon").setDepth(1000000);

    const portal = sprites.portal_entrance;
    this.addInteraction(portal, 100, () =>
      interactableModalManager.open("christmas_2026"),
    );
    const portalLabel = new Label(this, "PLAY");
    this.add.existing(portalLabel);
    portalLabel.setPosition(portal.x + 24, portal.y - 6);
    portalLabel.setDepth(1000000);

    this.initialiseNPCs(BUMPKINS);
    // Jim and Joe stand by tiles of the decorations layer (depth 1000000),
    // which would cover them and their name tags
    this.npcs["Frosty Jim"]?.setDepth(1000001);
    this.npcs["Nutcracker Joe"]?.setDepth(1000001);

    this.addBlizzard();
  }

  /** The island's blizzard, drawn over everything */
  private addBlizzard() {
    const { key, frameWidth, frameHeight, frames, frameRate, depth, alpha } =
      BLIZZARD;

    this.anims.create({
      key: `${key}_animation`,
      frames: this.anims.generateFrameNumbers(key, {
        start: 0,
        end: frames - 1,
      }),
      repeat: -1,
      frameRate,
    });

    for (let x = 0; x < this.map.widthInPixels; x += frameWidth) {
      for (let y = 0; y < this.map.heightInPixels; y += frameHeight) {
        this.add
          .sprite(x, y, key)
          .setOrigin(0, 0)
          .setDepth(depth)
          .setAlpha(alpha)
          .play(`${key}_animation`);
      }
    }
  }

  private addAnimatedProp({
    key,
    frameWidth,
    frameHeight,
    frames,
    frameRate,
    x,
    y,
    flipX,
    solid,
    bodyHeight,
    sortY,
  }: AnimatedProp) {
    const sprite = this.add
      .sprite(x, y, key)
      .setOrigin(0, 0)
      .setFlipX(!!flipX)
      .setDepth(sortY ?? y + frameHeight);

    this.anims.create({
      key: `${key}_animation`,
      frames: this.anims.generateFrameNumbers(key, {
        start: 0,
        end: frames - 1,
      }),
      repeat: -1,
      frameRate,
    });
    sprite.play(`${key}_animation`, true);

    if (!solid) return sprite;

    this.physics.world.enable(sprite);
    this.colliders?.add(sprite);
    (sprite.body as Phaser.Physics.Arcade.Body)
      .setSize(frameWidth, bodyHeight ?? frameHeight)
      .setOffset(0, 0)
      .setImmovable(true);

    return sprite;
  }

  private addInteraction(
    sprite: Phaser.GameObjects.Sprite,
    maxDistance: number,
    onOpen: () => void,
  ) {
    sprite.setInteractive({ cursor: "pointer" }).on("pointerdown", () => {
      if (this.checkDistanceToSprite(sprite, maxDistance)) {
        onOpen();
      } else {
        this.currentPlayer?.speak(translate("base.iam.far.away"));
        playActionSound("refuse");
      }
    });
  }
}
