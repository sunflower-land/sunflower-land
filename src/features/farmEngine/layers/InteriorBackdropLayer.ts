import { setClearColor } from "../core/clearColor";
import { getCaveRoomImage } from "features/cave/lib/caveImages";
import { CAVE_IMAGE_SIZE } from "features/game/expansion/placeable/lib/caveLayout";
import type Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, IslandType } from "features/game/types/game";
import type { FarmSurface } from "../core/surface";
import { nativeScale } from "../core/pixelArt";
import { HOME_BOUNDS } from "features/game/expansion/placeable/lib/collisionDetection";
import { EXTERIOR_ISLAND_BG } from "features/barn/BarnInside";
import { PET_HOUSE_IMAGES } from "features/petHouse/PetHouseInside";
import { ANIMAL_HOUSE_IMAGES } from "features/henHouse/HenHouseInside";
import {
  INTERIOR_BACKGROUNDS,
  INTERIOR_BACKGROUND_NATIVE,
  HOME_EXPANSION_BACKGROUNDS,
  HOME_EXPANSION_BACKGROUND_NATIVE,
} from "features/interior/lib/interiorBackgrounds";
import { INTERIOR_CANVAS } from "features/game/expansion/placeable/lib/interiorLayouts";
import type { HomeExpansionTier } from "features/game/types/game";
import { getCurrentBiome } from "features/island/biomes/biomes";
import { queueImage, runLoader } from "../core/assets";
import { makeClickable } from "../core/clickable";
import { WORLD_TILE } from "../core/coordinates";
import { DEPTHS } from "../core/depths";
import { EntityRenderer } from "../entities/EntityRenderer";

/**
 * The room an interior sits in [home/Home.tsx, petHouse/PetHouseInside.tsx,
 * ...]: a repeating exterior island backdrop with the room art on top.
 *
 * Every interior uses the same DOM shell — a `left-1/2 top-1/2 -translate-1/2`
 * wrapper — so the room art is always CENTRED on the world origin, with an
 * optional nudge. Placements use the normal grid, so nothing here offsets
 * them; the room just has to line up around the bounds.
 */

type Slice = {
  islandType: IslandType;
  island: GameState["island"];
  petHouseLevel: number;
  barnLevel: number;
  henHouseLevel: number;
  /** [interior/LevelOne.tsx] the active home-expansion tier, if bought. */
  expansion?: HomeExpansionTier;
  /** [Cave.tsx] how many slots are dug out; picks the room art. */
  caveTier: number;
};

/** [Home.tsx BACKGROUND_IMAGE] the room art per island tier. */
const HOME_ART: Record<IslandType, string> = {
  basic: SUNNYSIDE.land.tent_inside,
  spring: SUNNYSIDE.land.house_inside,
  desert: SUNNYSIDE.land.manor_inside,
  volcano: SUNNYSIDE.land.mansion_inside,
  swamp: SUNNYSIDE.land.mansion_inside,
  spooky: SUNNYSIDE.land.mansion_inside,
  crystal: SUNNYSIDE.land.mansion_inside,
  galaxy: SUNNYSIDE.land.mansion_inside,
  marble: SUNNYSIDE.land.mansion_inside,
};

/** [Home.tsx] the walls the placement grid is inset by, in source px. */
export const HOME_WALL_OFFSET = { x: 6, y: 16 };

/** The exterior backdrop tile is drawn at 96 source px. */
const BACKDROP_TILE = 96;

/** [Interior.tsx / Cave.tsx] the dark void around the floors and the cave. */
const DARK_VOID = 0x181425;

/** [BarnInside.tsx / HenHouseInside.tsx] room art per building level. */
const animalHouseRoom = (level: number): RoomArt => {
  const art = ANIMAL_HOUSE_IMAGES[Math.min(Math.max(level, 1), 3)];
  return { texture: art.src, width: art.width, height: art.height };
};

type RoomArt = {
  texture: string;
  /** Room size in source px. */
  width: number;
  height: number;
  /** Nudge from centre, source px. */
  offsetX?: number;
  offsetY?: number;
};

/**
 * Per-surface room art. Sizes are source px; the art is centred on the
 * origin like the DOM's translate wrapper.
 */
const ROOMS: Partial<
  Record<FarmSurface, (slice: Slice) => RoomArt | undefined>
> = {
  home: (slice) => {
    const bounds = HOME_BOUNDS[slice.islandType];
    return {
      texture: HOME_ART[slice.islandType],
      // [Home.tsx] grid plus the wall the art carries.
      width: bounds.width * WORLD_TILE + 12,
      height: bounds.height * WORLD_TILE + 32,
    };
  },
  barn: (slice) => animalHouseRoom(slice.barnLevel),
  // [PigpenInside.tsx] nine Pigs fit the level-1 room, so upgrades never
  // resize it.
  pigpen: () => animalHouseRoom(1),
  // [Cave.tsx] the art team's render of the room at this tier, 66x55 tiles.
  cave: (slice) => ({
    texture: getCaveRoomImage(slice.caveTier),
    width: CAVE_IMAGE_SIZE.width * WORLD_TILE,
    height: CAVE_IMAGE_SIZE.height * WORLD_TILE,
  }),
  henHouse: (slice) => animalHouseRoom(slice.henHouseLevel),
  interior: (slice) => ({
    // [Interior.tsx] 380x320 art, bottom-left anchored on the 384x384 canvas.
    texture: INTERIOR_BACKGROUNDS[slice.islandType],
    width: INTERIOR_BACKGROUND_NATIVE.width,
    height: INTERIOR_BACKGROUND_NATIVE.height,
    offsetX:
      INTERIOR_BACKGROUND_NATIVE.width / 2 -
      (INTERIOR_CANVAS.width * WORLD_TILE) / 2,
    offsetY:
      (INTERIOR_CANVAS.height * WORLD_TILE) / 2 -
      INTERIOR_BACKGROUND_NATIVE.height / 2,
  }),
  level_one: (slice) =>
    slice.expansion
      ? {
          // [LevelOne.tsx] per-tier 384x320 art, same anchoring.
          texture: HOME_EXPANSION_BACKGROUNDS[slice.expansion],
          width: HOME_EXPANSION_BACKGROUND_NATIVE.width,
          height: HOME_EXPANSION_BACKGROUND_NATIVE.height,
          offsetX:
            HOME_EXPANSION_BACKGROUND_NATIVE.width / 2 -
            (INTERIOR_CANVAS.width * WORLD_TILE) / 2,
          offsetY:
            (INTERIOR_CANVAS.height * WORLD_TILE) / 2 -
            HOME_EXPANSION_BACKGROUND_NATIVE.height / 2,
        }
      : undefined,
  greenhouse: () => ({
    // [GreenhouseInside.tsx] fixed 176x192 room.
    texture: SUNNYSIDE.land.greenhouse_inside,
    width: 176,
    height: 192,
  }),
  petHouse: (slice) => {
    const level = Math.min(Math.max(slice.petHouseLevel, 1), 3);
    const art = PET_HOUSE_IMAGES[level];
    // [PetHouseInside.tsx] the room img carries a half-tile left nudge.
    return {
      texture: art.src,
      width: art.width,
      height: art.height,
      offsetX: WORLD_TILE / 2,
    };
  },
};

/**
 * The room's world rect for a surface — overlay chrome anchors to this so it
 * sits above/below the room exactly like the DOM's siblings do.
 */
export function interiorRoomRect(
  location: FarmSurface,
  islandType: IslandType,
  petHouseLevel: number,
  expansion?: HomeExpansionTier,
  caveTier = 1,
):
  | {
      x: number;
      y: number;
      width: number;
      height: number;
      /** The art's own nudge, already in `x` [PetHouseInside.tsx]. */
      offsetX?: number;
    }
  | undefined {
  const room = ROOMS[location]?.({
    islandType,
    island: { type: islandType } as GameState["island"],
    petHouseLevel,
    barnLevel: petHouseLevel,
    henHouseLevel: petHouseLevel,
    expansion,
    caveTier,
  });
  if (!room) return undefined;
  return {
    x: -room.width / 2 + (room.offsetX ?? 0),
    y: -room.height / 2 + (room.offsetY ?? 0),
    width: room.width,
    height: room.height,
    offsetX: room.offsetX,
  };
}

export class InteriorBackdropLayer extends EntityRenderer<Slice> {
  readonly gatesReveal = true;

  /** The repeating exterior backdrop, and the texture it repeats. */
  private backdrop: Phaser.GameObjects.TileSprite | undefined;
  private backdropKey: string | undefined;
  /** The room art (and the home's painting), and what they were built for. */
  private roomObjects: Phaser.GameObjects.GameObject[] = [];
  private roomKey: string | undefined;
  private roomImage: Phaser.GameObjects.Image | undefined;
  private unsubscribeDeal: (() => void) | undefined;

  mount() {
    super.mount();
    this.unsubscribeDeal = this.bridge.animalDeal.subscribe(() =>
      this.applyDim(),
    );
  }

  /**
   * [BarnInside / HenHouseInside / PigpenInside.tsx] the room fades to 50%
   * while the player picks an animal for a bounty or a trade-in, so the
   * animals that qualify stand out.
   */
  private applyDim() {
    if (!this.roomImage?.active) return;
    const { location } = this.scene;
    const animalHouse =
      location === "barn" || location === "henHouse" || location === "pigpen";
    const sale = this.bridge.animalDeal.get();
    const picking = animalHouse && !!(sale?.deal || sale?.tradeIn);
    this.roomImage.setAlpha(picking ? 0.5 : 1);
  }

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      islandType: game.island.type,
      island: game.island,
      petHouseLevel: game.petHouse?.level ?? 1,
      barnLevel: game.barn.level,
      henHouseLevel: game.henHouse.level,
      expansion: game.interior.expansion,
      caveTier: game.cave?.tier ?? 1,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.islandType === b.islandType &&
    a.island === b.island &&
    a.petHouseLevel === b.petHouseLevel &&
    a.barnLevel === b.barnLevel &&
    a.henHouseLevel === b.henHouseLevel &&
    a.expansion === b.expansion &&
    a.caveTier === b.caveTier;

  /**
   * [Cave.tsx] the cave sits in a dark void, not on the island. The house
   * floors (interior, level_one) were dark in the classic farm too
   * [Interior.tsx], but here they get the island backdrop like the barn and
   * the other rooms.
   */
  private get darkVoid() {
    return this.scene.location === "cave";
  }

  async sync(slice: Slice) {
    const token = this.beginSync();
    const room = ROOMS[this.scene.location]?.(slice);
    const darkVoid = this.darkVoid;
    // Only what this surface draws is loaded: no island backdrop in the
    // void, no painting outside the house.
    const backdrop = darkVoid
      ? undefined
      : EXTERIOR_ISLAND_BG[getCurrentBiome(slice.island)];
    const home = this.scene.location === "home";

    if (room) queueImage(this.scene, room.texture);
    if (backdrop) queueImage(this.scene, backdrop);
    if (home) queueImage(this.scene, SUNNYSIDE.decorations.painting);
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    if (darkVoid) {
      // The camera clears to the void colour itself, so the void costs no
      // object and no extra full-screen fill. Set here, at the moment the
      // void used to appear, so a hop shows the same colours as before.
      setClearColor(this.scene, DARK_VOID);
    }

    // Rebuilt only when what it shows changes (the biome), not on every
    // change to the slice.
    const backdropKey =
      backdrop && this.scene.textures.exists(backdrop) ? backdrop : undefined;
    if (backdropKey !== this.backdropKey) {
      this.backdrop?.destroy();
      this.backdrop = undefined;
      this.backdropKey = backdropKey;
      if (backdropKey) {
        // [Home.tsx bg repeat, 96px tiles] one repeating sprite, comfortably
        // larger than any room. [BarnInside.tsx `backgroundPosition:
        // center`] the pattern is centred on the room, so a tile (not a
        // seam) sits on the origin: half a tile off.
        const span = 60 * WORLD_TILE;
        const phase = BACKDROP_TILE / 2;
        const frame = this.scene.textures.getFrame(backdropKey);
        this.backdrop = this.scene.add
          .tileSprite(
            -span - phase,
            -span - phase,
            span * 2,
            span * 2,
            backdropKey,
          )
          .setOrigin(0, 0)
          .setTileScale(
            BACKDROP_TILE / frame.width,
            BACKDROP_TILE / frame.height,
          )
          .setDepth(DEPTHS.OCEAN);
      }
    }

    const roomKey =
      room && this.scene.textures.exists(room.texture)
        ? JSON.stringify([room, home])
        : undefined;
    if (roomKey === this.roomKey) return;
    this.clearRoom();
    this.roomKey = roomKey;
    if (!room || !roomKey) return;

    const image = this.scene.add
      .image(
        -room.width / 2 + (room.offsetX ?? 0),
        -room.height / 2 + (room.offsetY ?? 0),
        room.texture,
      )
      .setOrigin(0, 0)
      .setDepth(DEPTHS.LAND_BASE);
    image.setDisplaySize(room.width, room.height);
    this.roomObjects.push(image);
    this.roomImage = image;
    this.applyDim();

    // [Home.tsx] the clickable painting on the wall, 11px at (30, 4).
    if (home) {
      const painting = SUNNYSIDE.decorations.painting;
      if (this.scene.textures.exists(painting)) {
        const art = this.scene.add
          .image(image.x + 30, image.y + 4, painting)
          .setOrigin(0, 0)
          .setDepth(DEPTHS.LAND_BASE + 1);
        nativeScale(art, 11);
        // [Home.tsx] a plain <img> with its own onClick: it stays live in
        // landscaping and on a visit, and glows on hover.
        makeClickable(
          this.scene,
          art,
          () => this.bridge.farmModal.open("bumpkinPainting"),
          {
            glow: () => art,
            landscapingClickable: true,
            visitClickable: true,
          },
        );
        this.roomObjects.push(art);
      }
    }
  }

  private clearRoom() {
    this.roomObjects.forEach((object) => object.destroy());
    this.roomObjects = [];
    this.roomImage = undefined;
    this.roomKey = undefined;
  }

  protected onDestroy() {
    this.unsubscribeDeal?.();
    this.unsubscribeDeal = undefined;
    this.clearRoom();
    this.backdrop?.destroy();
    this.backdrop = undefined;
    this.backdropKey = undefined;
  }
}
