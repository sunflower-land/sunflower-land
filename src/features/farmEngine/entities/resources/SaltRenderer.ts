import type Phaser from "phaser";
import plusIcon from "assets/icons/plus.png";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";
import {
  getPendingSaltNodeIdsForUpgrade,
  getSaltChargeGenerationTime,
  getSaltNodeCoordinates,
  getMaxStoredSaltCharges,
  getStoredSaltCharges,
} from "features/game/types/salt";
import {
  canInstantHarvestSaltNode,
  getSaltNodeSprite,
} from "features/game/expansion/components/salt/saltNodeStage";
import { isCollectibleBuilt } from "features/game/lib/collectibleBuilt";
import { queueImage, runLoader } from "../../core/assets";
import { fitWidth, nativeScale } from "../../core/pixelArt";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { makeClickable } from "../../core/clickable";
import { gridToWorld, WORLD_TILE } from "../../core/coordinates";
import { DEPTHS } from "../../core/depths";
import { EntityRenderer } from "../EntityRenderer";
import type { Unsubscribe } from "../../bridge/subscriptions";

/**
 * [Land.tsx] salt placeholders, then salt nodes, render after the sorted
 * island elements (and the Fisherman and water traps) [DEPTHS.COASTAL_CAST].
 */
const SALT_PLACEHOLDER_DEPTH = DEPTHS.COASTAL_CAST + 20;
const SALT_NODE_DEPTH = DEPTHS.COASTAL_CAST + 30;

/**
 * The salt farm [salt/SaltNode.tsx + SaltNodePlaceholder.tsx]. Node positions
 * are DERIVED (dock offset + per-node table via getSaltNodeCoordinates), not
 * stored on the nodes, so this is a standalone renderer rather than a
 * ResourceNodeRenderer. Stage art from stored charges (regenerating every
 * ~7h), alert icon when harvestable, plus upgrade placeholders for locked
 * nodes. A minute-level tick keeps stages fresh.
 */

type Slice = {
  landscaping: boolean;
  saltNodes: GameState["saltFarm"]["nodes"];
  saltFarmLevel: number;
  basicLand: number;
};

type SaltObjects = {
  zone: Phaser.GameObjects.Zone;
  art: Phaser.GameObjects.Image;
  alert?: Phaser.GameObjects.Image;
  plus?: Phaser.GameObjects.Image;
};

const TICK_MS = 30_000;

/**
 * [SaltNode.tsx] the sprite is given width 18 but its max-width clamps it to
 * the 16px tile, top-left anchored. Draw it at native size with its centre
 * and bottom edge where that clamped image's are.
 */
function placeLikeClampedImg(
  art: Phaser.GameObjects.Image,
  tileX: number,
  tileY: number,
) {
  nativeScale(art);
  const shownW = Math.min(18, WORLD_TILE);
  const shownH = (art.height * shownW) / art.width;
  art.setPosition(
    tileX + (shownW - art.width) / 2,
    tileY + shownH - art.height,
  );
}

export class SaltRenderer extends EntityRenderer<Slice> {
  private nodes = new Map<string, SaltObjects>();
  private placeholders = new Map<string, SaltObjects>();
  private unsubscribeUi: Unsubscribe | undefined;

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      landscaping: state.matches("landscaping"),
      saltNodes: game.saltFarm.nodes,
      saltFarmLevel: game.saltFarm.level,
      basicLand: game.inventory["Basic Land"]?.toNumber() ?? 3,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.landscaping === b.landscaping &&
    a.saltNodes === b.saltNodes &&
    a.saltFarmLevel === b.saltFarmLevel &&
    a.basicLand === b.basicLand;

  anchorId(id: string) {
    return `salt-${id}`;
  }

  async sync(slice: Slice) {
    const token = this.beginSync();
    // [Land.tsx:1302-1334] the DOM unmounts this during landscaping.
    if (slice.landscaping) {
      this.clear();
      return;
    }
    // Queue every stage sprite (small set) + icons.
    for (let charges = 0; charges <= 5; charges++) {
      queueImage(this.scene, getSaltNodeSprite(charges));
    }
    queueImage(this.scene, SUNNYSIDE.icons.expression_alerted);
    queueImage(this.scene, plusIcon);
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const game = this.game();
    const now = Date.now();
    const { chargeGenerationTimeMs } = getSaltChargeGenerationTime({
      gameState: game,
    });
    const maxCharges = getMaxStoredSaltCharges(
      (game as { sculptures?: Record<string, { level?: number }> })
        .sculptures?.["Salt Sculpture"]?.level ?? 0,
    );

    // Active nodes.
    const liveIds = new Set(Object.keys(slice.saltNodes));
    for (const [id, objects] of this.nodes) {
      if (liveIds.has(id)) continue;
      this.destroyObjects(objects);
      this.bridge.anchors.removeAnchor(this.anchorId(id));
      this.nodes.delete(id);
    }
    for (const [id, node] of Object.entries(slice.saltNodes)) {
      const coordinates = getSaltNodeCoordinates(slice.basicLand, id);
      const world = gridToWorld(coordinates);
      const charges = getStoredSaltCharges(node, now, {
        chargeIntervalMs: chargeGenerationTimeMs,
        maxCharges,
      });

      let objects = this.nodes.get(id);
      if (!objects) {
        const art = this.scene.add
          .image(0, 0, getSaltNodeSprite(charges))
          .setOrigin(0, 0);
        const zone = this.scene.add
          .zone(0, 0, WORLD_TILE, WORLD_TILE)
          .setOrigin(0, 0);
        makeClickable(this.scene, zone, () => this.onNodeClick(id), {
          glow: () => this.nodes.get(id)?.art,
          onHoverChange: (hovered) =>
            this.bridge.hover.set(
              hovered ? { type: "resource", kind: "salt", id } : null,
            ),
        });
        objects = { zone, art };
        this.nodes.set(id, objects);
      }

      objects.zone.setPosition(world.x, world.y);
      objects.zone.setDepth(SALT_NODE_DEPTH);
      objects.art.setTexture(getSaltNodeSprite(charges));
      placeLikeClampedImg(objects.art, world.x, world.y);
      objects.art.setDepth(SALT_NODE_DEPTH);

      objects.alert?.destroy();
      objects.alert = undefined;
      if (charges > 0) {
        // [SaltNode.tsx] `-top-2` (8 CSS px) puts the icon's TOP above the
        // tile.
        const alert = this.scene.add
          .image(
            world.x + WORLD_TILE / 2,
            world.y - 8 / PIXEL_SCALE,
            SUNNYSIDE.icons.expression_alerted,
          )
          .setOrigin(0.5, 0)
          .setDepth(SALT_NODE_DEPTH + 1);
        fitWidth(alert, 4);
        objects.alert = alert;
      }

      this.bridge.anchors.setAnchor(this.anchorId(id), {
        x: world.x,
        y: world.y,
        width: WORLD_TILE,
        height: WORLD_TILE,
      });
    }

    // Upgrade placeholders for locked nodes.
    const pendingIds = getPendingSaltNodeIdsForUpgrade({
      level: slice.saltFarmLevel,
      nodes: slice.saltNodes,
    } as GameState["saltFarm"]);
    const pendingSet = new Set(pendingIds);
    for (const [id, objects] of this.placeholders) {
      if (pendingSet.has(id)) continue;
      this.destroyObjects(objects);
      this.placeholders.delete(id);
    }
    for (const id of pendingIds) {
      const world = gridToWorld(getSaltNodeCoordinates(slice.basicLand, id));
      let objects = this.placeholders.get(id);
      if (!objects) {
        const art = this.scene.add
          .image(0, 0, getSaltNodeSprite(0))
          .setOrigin(0, 0);
        const plus = this.scene.add.image(0, 0, plusIcon).setOrigin(0, 0);
        const zone = this.scene.add
          .zone(0, 0, WORLD_TILE, WORLD_TILE)
          .setOrigin(0, 0);
        makeClickable(
          this.scene,
          zone,
          () => this.bridge.farmModal.open("upgradeSaltFarm"),
          { glow: () => this.placeholders.get(id)?.art },
        );
        objects = { zone, art, plus };
        this.placeholders.set(id, objects);
      }
      objects.zone.setPosition(world.x, world.y);
      objects.zone.setDepth(SALT_PLACEHOLDER_DEPTH);
      // [SaltNodePlaceholder.tsx] the same clamped 18px image as a node, so
      // nothing jumps when a placeholder becomes one.
      placeLikeClampedImg(objects.art, world.x, world.y);
      objects.art.setDepth(SALT_PLACEHOLDER_DEPTH);
      if (objects.plus) {
        // 8 wide at top 2, centred by the flex row.
        const plusShift = nativeScale(objects.plus, 8);
        objects.plus.setPosition(
          world.x + (WORLD_TILE - 8) / 2 + plusShift,
          world.y + 2,
        );
        objects.plus.setDepth(SALT_PLACEHOLDER_DEPTH + 1);
      }
    }
  }

  /** [SaltNode.tsx onClick] */
  private onNodeClick(id: string) {
    const game = this.game();
    const node = game.saltFarm.nodes[id];
    if (!node) return;

    const now = Date.now();
    const { chargeGenerationTimeMs } = getSaltChargeGenerationTime({
      gameState: game,
    });
    const maxCharges = getMaxStoredSaltCharges(
      (game as { sculptures?: Record<string, { level?: number }> })
        .sculptures?.["Salt Sculpture"]?.level ?? 0,
    );
    const storedCharges = getStoredSaltCharges(node, now, {
      chargeIntervalMs: chargeGenerationTimeMs,
      maxCharges,
    });
    const rakeFree = isCollectibleBuilt({ name: "Ascended Idol", game });
    const availableRakes = Math.floor(
      game.inventory["Salt Rake"]?.toNumber() ?? 0,
    );

    if (
      canInstantHarvestSaltNode({
        visiting: false,
        storedCharges,
        availableRakes,
        rakeFree,
      })
    ) {
      this.bridge.dispatch("salt.harvested", { id });
      if (!rakeFree) this.bridge.selectItem("Salt Rake");
    }
  }

  /** Charges regenerate over hours — a coarse tick keeps stages honest. */
  update(_time: number, delta: number) {
    if (!this.secondElapsed(delta, TICK_MS)) return;
    void this.sync(this.bridge.select((state) => this.selector(state)));
  }

  private game(): GameState {
    return this.bridge.select((state) => state.context.state);
  }

  private destroyObjects(objects: SaltObjects) {
    objects.zone.destroy();
    objects.art.destroy();
    objects.alert?.destroy();
    objects.plus?.destroy();
  }

  private clear() {
    for (const [id, objects] of this.nodes) {
      this.destroyObjects(objects);
      this.bridge.anchors.removeAnchor(this.anchorId(id));
    }
    this.nodes.clear();
    this.placeholders.forEach((objects) => this.destroyObjects(objects));
    this.placeholders.clear();
  }

  protected onDestroy() {
    this.unsubscribeUi?.();
    this.clear();
  }
}
