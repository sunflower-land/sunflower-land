import Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type { IslandType } from "features/game/types/game";
import type { TemperateSeasonName } from "features/game/types/game";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import { queueImage, runLoader } from "../core/assets";
import { getGameboardWorldBounds } from "../core/coordinates";
import { DEPTHS } from "../core/depths";
import { EntityRenderer } from "../entities/EntityRenderer";

/**
 * The tiled ocean under everything. DOM parity (Land.tsx's gameboard div):
 * background-image tiled at 64 source px per tile, anchored at the board's
 * top-left; frozen in winter, dark from volcano islands up.
 *
 * Drawn as one Image whose frame is board-sized over a 64 px power-of-two
 * canvas tile: WebGL repeats a POT texture, so the board tiles exactly like
 * the DOM background, NEAREST-filtered (a TileSprite blurs NEAREST texels,
 * project-ii's lesson). A board-sized RenderTexture drew the same pixels
 * but held ~37 MB of colour and depth-stencil memory for them.
 */

type OceanSlice = {
  season: TemperateSeasonName;
  islandType: IslandType;
  expansionCount: number;
};

const OCEAN_TILE_SOURCE_PX = 64;

const getOceanTexture = ({ season, islandType }: OceanSlice): string => {
  if (season === "winter") return SUNNYSIDE.decorations.frozenOcean;
  if (hasRequiredIslandExpansion(islandType, "volcano")) {
    return SUNNYSIDE.decorations.darkOcean;
  }
  return SUNNYSIDE.decorations.ocean;
};

/** What the stamped surface depends on: the tile art and the board size. */
const surfaceKey = (slice: OceanSlice) =>
  `${getOceanTexture(slice)}|${slice.expansionCount}`;

/**
 * Board-sized Canvas ocean textures and how many live surfaces draw each
 * (GPU acceleration off). A size is dropped once nothing draws it, so
 * visiting farms of several sizes doesn't keep a canvas per size. Counted
 * across scenes: a held surface and its replacement can share one.
 */
const boardTextureUsers = new Map<string, number>();

export class OceanLayer extends EntityRenderer<OceanSlice> {
  readonly gatesReveal = true;

  private surface: Phaser.GameObjects.Image | undefined;
  /** The board texture this layer holds a count on [boardTextureUsers]. */
  private boardTexture: string | undefined;

  selector(state: MachineState): OceanSlice {
    return {
      season: state.context.state.season.season,
      islandType: state.context.state.island.type,
      expansionCount:
        state.context.state.inventory["Basic Land"]?.toNumber() ?? 3,
    };
  }

  // [Land.tsx] the DOM background URL stays put across basic/spring/desert
  // (and across non-winter seasons), so only a different tile or board size
  // re-stamps the ocean.
  equals = (a: OceanSlice, b: OceanSlice) => surfaceKey(a) === surfaceKey(b);

  private stampedKey: string | undefined;

  async sync(slice: OceanSlice) {
    const token = this.beginSync();
    const key = surfaceKey(slice);
    if (this.surface && key === this.stampedKey) return;
    const texture = getOceanTexture(slice);
    queueImage(this.scene, texture);
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const bounds = getGameboardWorldBounds(slice.expansionCount);

    // CSS renders the tile at 64 src px regardless of the file's size.
    const tileKey = `ocean-tile:${texture}`;
    if (!this.scene.textures.exists(tileKey)) {
      const source = this.scene.textures.get(texture).get();
      const canvas = document.createElement("canvas");
      canvas.width = OCEAN_TILE_SOURCE_PX;
      canvas.height = OCEAN_TILE_SOURCE_PX;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        source.source.image as CanvasImageSource,
        source.cutX,
        source.cutY,
        source.cutWidth,
        source.cutHeight,
        0,
        0,
        OCEAN_TILE_SOURCE_PX,
        OCEAN_TILE_SOURCE_PX,
      );
      this.scene.textures.addCanvas(tileKey, canvas);
      this.scene.textures
        .get(tileKey)
        .setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    const frameName = `${bounds.width}x${bounds.height}`;
    let imageKey = tileKey;
    let surfaceFrame: string | undefined = frameName;
    if (this.scene.game.renderer.type === Phaser.WEBGL) {
      // An oversized frame on the 64px (power-of-two) tile: WebGL repeats it.
      const tiled = this.scene.textures.get(tileKey);
      if (!tiled.has(frameName)) {
        tiled.add(frameName, 0, 0, 0, bounds.width, bounds.height);
      }
    } else {
      // Canvas 2D clips a frame to its source instead of repeating it [GPU
      // acceleration off]: pre-tile the whole gameboard once.
      imageKey = `${tileKey}:${frameName}`;
      surfaceFrame = undefined;
      if (!this.scene.textures.exists(imageKey)) {
        const tile = this.scene.textures.get(tileKey).getSourceImage();
        const canvas = document.createElement("canvas");
        canvas.width = bounds.width;
        canvas.height = bounds.height;
        const ctx = canvas.getContext("2d");
        const pattern = ctx?.createPattern(tile as CanvasImageSource, "repeat");
        if (!ctx || !pattern) return;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, bounds.width, bounds.height);
        this.scene.textures.addCanvas(imageKey, canvas);
        this.scene.textures
          .get(imageKey)
          .setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }

    this.surface?.destroy();
    this.surface = this.scene.add
      .image(bounds.x, bounds.y, imageKey, surfaceFrame)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.OCEAN);
    this.stampedKey = key;
    // Take the new board's count before dropping the old one, so a key that
    // didn't change is never released in between.
    const board = surfaceFrame === undefined ? imageKey : undefined;
    if (board) {
      boardTextureUsers.set(board, (boardTextureUsers.get(board) ?? 0) + 1);
    }
    this.releaseBoardTexture();
    this.boardTexture = board;
  }

  private releaseBoardTexture() {
    const board = this.boardTexture;
    this.boardTexture = undefined;
    if (!board) return;
    const users = (boardTextureUsers.get(board) ?? 1) - 1;
    if (users > 0) {
      boardTextureUsers.set(board, users);
      return;
    }
    boardTextureUsers.delete(board);
    // The texture manager is gone when the whole engine is torn down.
    const textures = this.scene.sys?.textures;
    if (textures?.exists(board)) textures.remove(board);
  }

  protected onDestroy() {
    this.surface?.destroy();
    this.surface = undefined;
    this.stampedKey = undefined;
    this.releaseBoardTexture();
  }
}
