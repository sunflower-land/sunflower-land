import type Phaser from "phaser";
import beehiveArt from "assets/sfts/beehive.webp";
import honeyDrop from "assets/sfts/honey_drop.webp";
import beeIcon from "assets/icons/bee.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import type { GameState } from "features/game/types/game";
import { RESOURCE_DIMENSIONS } from "features/game/types/resources";
import { GRID_WIDTH_PX, PIXEL_SCALE } from "features/game/lib/constants";
import { DEFAULT_HONEY_PRODUCTION_TIME } from "features/game/lib/updateBeehives";
import {
  getActiveFlower,
  getCurrentHoneyProduced,
} from "features/game/lib/beehiveProduction";
import { queueImage } from "../../core/assets";
import { fitWidth, nativeScale } from "../../core/pixelArt";
import { DEPTHS } from "../../core/depths";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import { playActionSound } from "lib/utils/actionSounds";
import {
  ResourceNodeRenderer,
  type NodeObjects,
  type NodeSlice,
  type RenderContext,
} from "./ResourceNodeRenderer";

/**
 * Beehives [resources/beehive/Beehive.tsx + beehiveMachine.ts]. The DOM's
 * per-hive xstate machine reduces to a per-second tick here: recompute
 * honeyProduced, flip the honey-drop indicator when full, and fly a bee to a
 * newly-attached flower and back (the react-spring flight as a tween chain
 * with the DOM's exact geometry and durations).
 *
 * Clicks: nothing while empty; the honey-level modal while filling; harvest
 * when full (with the swarm modal when a swarm pops).
 */

type HiveNode = GameState["beehives"][string];

const BEE_SPEED_PX_PER_S = 200 / 3.5; // Bee.tsx getFlightDuration

/** [styles.css .animate-exit-hive / .animate-enter-hive] 1.5s each. */
const HIVE_BEE_MS = 1500;
const FLOWER_BED_TILES = RESOURCE_DIMENSIONS["Flower Bed"].width;

export class BeehiveRenderer extends ResourceNodeRenderer<HiveNode> {
  protected readonly rowKind = "beehives" as const;
  protected readonly rendererKey = "beehive";
  protected readonly tileDims = { width: 1, height: 1 };
  protected readonly hoverKind = "beehive" as const;

  private bars = new Map<string, ProgressBarSprite>();
  /**
   * [beehiveMachine context.attachedFlower] the flower the hive's machine
   * last took on. A bee flies only when this is empty and a flower is active
   * (hasNewActiveFlower), on load as well as on the per-second BUZZ.
   */
  private attachedFlowers = new Map<
    string,
    { id: string; attachedUntil: number } | undefined
  >();
  /** [Beehive.tsx compareHive] the hive as last synced, to spot UPDATE_HIVE. */
  private hiveJson = new Map<string, string>();
  private flyingBees = new Map<string, Phaser.GameObjects.Image>();
  /**
   * [Beehive.tsx showProducingBee] undefined until the hive first produces;
   * true once the bee has come out (exit-hive), false once it went back in.
   */
  private producingBeeOut = new Map<string, boolean>();
  private producingBees = new Map<string, Phaser.GameObjects.Image>();

  private selectedFrom?: GameState["beehives"];
  private selected: Record<string, HiveNode> = {};

  protected selectNodes(game: GameState) {
    // Memoised on the beehives branch: a fresh object per transition made
    // the slice compare unequal on every event [Beehive.tsx re-renders only
    // when its own hive changes].
    if (game.beehives === this.selectedFrom) return this.selected;
    this.selectedFrom = game.beehives;
    // The DOM early-returns hives without coordinates.
    this.selected = Object.fromEntries(
      Object.entries(game.beehives).filter(
        ([, hive]) => hive.x !== undefined && hive.y !== undefined,
      ),
    );
    return this.selected;
  }

  protected collectAssets(_slice: NodeSlice<HiveNode>) {
    [beehiveArt, honeyDrop, beeIcon, SUNNYSIDE.ui.emptyBar].forEach((url) =>
      queueImage(this.scene, url),
    );
  }

  protected renderNode(
    id: string,
    node: HiveNode,
    objects: NodeObjects,
    ctx: RenderContext,
  ) {
    this.setArt(objects, ctx, {
      texture: beehiveArt,
      width: 16,
      bottom: 0,
      left: 0,
    });

    // Honey-drop ready indicator (top 0, right 2), scale-toggled.
    let drop = objects.extras.get("drop") as
      | Phaser.GameObjects.Image
      | undefined;
    if (!drop) {
      drop = this.scene.add.image(0, 0, honeyDrop).setOrigin(0, 0);
      objects.extras.set("drop", drop);
    }
    drop.setDepth(ctx.depth + 1);
    nativeScale(drop, 7);
    drop.setPosition(ctx.box.x + ctx.box.width - 2 - 7, ctx.box.y);

    // [beehiveMachine] first sight is prepareHive (flies when a flower is
    // active and the hive isn't full); a changed hive is UPDATE_HIVE, which
    // takes on the active flower without a flight.
    const json = JSON.stringify(node);
    const previous = this.hiveJson.get(id);
    this.hiveJson.set(id, json);
    if (previous === undefined) {
      this.attachedFlowers.delete(id);
      this.refreshHive(id, node, ctx, "prepare");
    } else if (previous !== json) {
      const active = getActiveFlower(node, Date.now());
      this.attachedFlowers.set(
        id,
        active && { id: active.id, attachedUntil: active.attachedUntil },
      );
      this.refreshHive(id, node, ctx, "update");
    } else {
      this.refreshHive(id, node, ctx, "update");
    }
  }

  /** Per-second state: honey fill, ready indicator, new-flower bee flight. */
  private refreshHive(
    id: string,
    node: HiveNode,
    ctx: RenderContext,
    phase: "prepare" | "update" | "buzz",
  ) {
    const objects = this.nodes.get(id);
    if (!objects) return;
    const now = Date.now();
    const honeyProduced = getCurrentHoneyProduced(node, now);
    const honeyReady = honeyProduced >= DEFAULT_HONEY_PRODUCTION_TIME;

    const drop = objects.extras.get("drop") as
      | Phaser.GameObjects.Image
      | undefined;
    drop?.setVisible(honeyReady);

    // Quantity bar [Beehive.tsx: wrapper top 13.2, width 15], full hives
    // included. It hangs over the top of the tile below. Its wrapper has no
    // z, so the solid copy stacks with the hive (after its drop and bee) and
    // the next row's art covers it; only the faint z-30 copy rises over that
    // row [ProgressBar.tsx Bar], so a post standing there shows through.
    // [Beehive.tsx showQuantityBar] hidden in landscaping and while the bee
    // is out flying.
    const landscaping = !!(this.scene as { landscapingActive?: boolean })
      .landscapingActive;
    const showBar =
      this.bridge.ui.get().showTimers &&
      !landscaping &&
      !this.flyingBees.has(id) &&
      honeyProduced > 0;
    const bar = this.bars.get(id);
    if (showBar) {
      const barX = ctx.box.x;
      const barY = ctx.box.y + 13.2;
      const sprite =
        bar ??
        new ProgressBarSprite(this.scene, {
          x: barX,
          y: barY,
          type: "quantity",
          formatLength: "short",
          depth: ctx.depth + 3,
        });
      sprite.setPosition(barX, barY);
      sprite.set((honeyProduced / DEFAULT_HONEY_PRODUCTION_TIME) * 100, 0);
      this.bars.set(id, sprite);
    } else if (bar) {
      bar.destroy();
      this.bars.delete(id);
    }

    // [beehiveMachine prepareHive / BUZZ] a full hive sits in honeyReady and
    // ignores BUZZ; otherwise an expired flower is dropped first
    // (isFlowerReady), and a hive holding none flies to the active one
    // (hasNewActiveFlower) [Bee.tsx].
    const active = getActiveFlower(node, now);
    if (phase !== "update" && !honeyReady) {
      const attached = this.attachedFlowers.get(id);
      if (phase === "buzz" && attached && attached.attachedUntil < now) {
        this.attachedFlowers.set(id, undefined);
      } else if (!attached && active) {
        this.attachedFlowers.set(id, {
          id: active.id,
          attachedUntil: active.attachedUntil,
        });
        this.flyBee(id, node, ctx, active.id);
      }
    }

    this.syncProducingBee(id, ctx, !!active, honeyReady);
  }

  /**
   * [Beehive.tsx] the bee that sits on the hive while a flower feeds it: it
   * comes out when production starts (exit-hive) and goes back in when it
   * stops (enter-hive). Hidden while full, while the flight bee is out, and
   * in landscaping. The CSS grows/shrinks it; here it appears and disappears
   * at those points instead (no scale tweens on art) and moves in whole px.
   */
  private syncProducingBee(
    id: string,
    ctx: RenderContext,
    producing: boolean,
    honeyReady: boolean,
  ) {
    const out = this.producingBeeOut.get(id);
    let play: "exit" | "enter" | undefined;
    if (producing && out !== true) {
      this.producingBeeOut.set(id, true);
      play = "exit";
    } else if (!producing && out === true) {
      this.producingBeeOut.set(id, false);
      play = "enter";
    }

    const landscaping = !!(this.scene as { landscapingActive?: boolean })
      .landscapingActive;
    const visible =
      this.producingBeeOut.get(id) !== undefined &&
      !honeyReady &&
      !landscaping &&
      !this.flyingBees.has(id);
    let bee = this.producingBees.get(id);
    if (!visible) {
      bee?.destroy();
      this.producingBees.delete(id);
      return;
    }
    // left-1/2 -translate-x-1/2, top of the hive tile.
    const restX = ctx.box.x + ctx.box.width / 2;
    const restY = ctx.box.y;
    if (!bee) {
      bee = this.scene.add.image(restX, restY, beeIcon).setOrigin(0.5, 0);
      fitWidth(bee, 7);
      this.producingBees.set(id, bee);
      // A bee that went in before this hive was drawn stays inside.
      if (!play) {
        bee.setVisible(this.producingBeeOut.get(id) === true);
      }
    }
    bee.setX(restX);
    bee.setDepth(ctx.depth + 2);
    if (play) this.playHiveBee(bee, restY, play);
  }

  /** Whole-pixel version of the exit-hive / enter-hive keyframes. */
  private playHiveBee(
    bee: Phaser.GameObjects.Image,
    restY: number,
    kind: "exit" | "enter",
  ) {
    this.scene.tweens.killTweensOf(bee);
    if (!this.bridge.ui.get().showAnimations) {
      bee.setY(restY).setVisible(kind === "exit");
      return;
    }
    const at = (fraction: number, fn: () => void) =>
      this.scene.time.delayedCall(fraction * HIVE_BEE_MS, () => {
        if (bee.active) fn();
      });
    if (kind === "exit") {
      // Hidden until 60%, out at -8 CSS px by 90%, then down to the hive top.
      const lift = Math.round(8 / PIXEL_SCALE);
      bee.setVisible(false).setY(restY - lift);
      at(0.6, () => bee.setVisible(true));
      for (let step = 1; step <= lift; step++) {
        at(0.9 + (0.1 * step) / lift, () => bee.setY(restY - lift + step));
      }
      return;
    }
    // Up 9 CSS px over the first 60%, then gone as it shrinks into the hive.
    const lift = Math.round(9 / PIXEL_SCALE);
    bee.setVisible(true).setY(restY);
    for (let step = 1; step <= lift; step++) {
      at((0.6 * step) / lift, () => bee.setY(restY - step));
    }
    at(0.75, () => bee.setVisible(false));
  }

  /**
   * The react-spring bee flight [Bee.tsx]: grow in at the hive, fly to the
   * flower (linear, react-spring's easing for a fixed duration), hover 1s,
   * turn, fly back, then shrink into the hive towards its bottom edge. The
   * img's `bee-flight` bob (6 CSS px over 750ms) rides on top throughout.
   */
  private flyBee(
    id: string,
    node: HiveNode,
    ctx: RenderContext,
    flowerId: string,
  ) {
    this.flyingBees.get(id)?.destroy();

    const game = this.game();
    const flower = game.flowers.flowerBeds[flowerId];
    if (!flower || flower.x === undefined || flower.y === undefined) return;
    if (node.x === undefined || node.y === undefined) return;

    // CSS-px maths from Bee.tsx, converted to world px (/ PIXEL_SCALE). The
    // flight time is measured without the 20px flower-height offset.
    const beeWidthCss = PIXEL_SCALE * 7;
    const xOffsetCss = (GRID_WIDTH_PX * FLOWER_BED_TILES) / 2 - beeWidthCss / 2;
    const dxCss = (flower.x - node.x) * GRID_WIDTH_PX + xOffsetCss;
    const dyFlowerCss = (node.y - flower.y) * GRID_WIDTH_PX;
    const dyCss = dyFlowerCss - 20;
    const distanceCss = Math.sqrt(dxCss * dxCss + dyFlowerCss * dyFlowerCss);
    const flightMs = (distanceCss / BEE_SPEED_PX_PER_S) * 1000;
    // [Bee.tsx getBeeDirection] a flower to the right (or straight above or
    // below) faces the bee left on the way out.
    const direction = flower.x >= node.x ? -1 : 1;

    // The 7px bee's centre at the hive [translate(13px, -13px)].
    const half = 3.5;
    const homeX = ctx.box.x + 13 / PIXEL_SCALE + half;
    const homeY = ctx.box.y - 13 / PIXEL_SCALE + half;
    const flowerX = ctx.box.x + dxCss / PIXEL_SCALE + half;
    const flowerY = ctx.box.y + dyCss / PIXEL_SCALE + half;

    const bee = this.scene.add
      .image(homeX, homeY, beeIcon)
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTHS.BEES)
      .setFlipX(direction === -1)
      .setScale(0);
    this.flyingBees.set(id, bee);
    const beeScale = 7 / bee.width;

    // The path the spring moves; the bob is added when it is applied.
    const path = { x: homeX, y: homeY, scale: 0 };
    const bobPx = 6 / PIXEL_SCALE;
    const startedAt = this.scene.time.now;
    const apply = () => {
      if (!bee.active) return;
      const t = ((this.scene.time.now - startedAt) % 750) / 750;
      const bob = (bobPx * (1 - Math.cos(2 * Math.PI * t))) / 2;
      bee.setPosition(path.x, path.y + bob).setScale(path.scale);
    };

    this.scene.tweens.chain({
      targets: path,
      tweens: [
        { scale: beeScale, duration: 500, onUpdate: apply },
        {
          x: flowerX,
          y: flowerY,
          duration: flightMs,
          ease: "Linear",
          onUpdate: apply,
        },
        // Hover at the flower.
        { scale: beeScale, duration: 1000, onUpdate: apply },
        {
          x: homeX,
          y: homeY,
          duration: flightMs,
          ease: "Linear",
          onStart: () => bee.setFlipX(direction === 1),
          onUpdate: apply,
        },
        // [translate(13px, -1px) scale(0), origin centre bottom] shrinks
        // into the hive towards its bottom edge.
        {
          y: homeY + 12 / PIXEL_SCALE + half,
          scale: 0,
          duration: 500,
          onStart: () => {
            bee.setOrigin(0.5, 1);
            path.y += half;
          },
          onUpdate: apply,
          onComplete: () => {
            bee.destroy();
            this.flyingBees.delete(id);
            // [Beehive.tsx handleBeeAnimationEnd] the hive bee comes out.
            this.producingBeeOut.delete(id);
          },
        },
      ],
    });
  }

  update(_time: number, delta: number) {
    if (!this.secondElapsed(delta)) return;

    const slice = this.bridge.select((state) => this.selector(state));
    for (const [id, node] of Object.entries(slice.nodes)) {
      const box = this.boxFor(node);
      this.refreshHive(
        id,
        node,
        {
          box,
          depth: this.depthFor(node),
          biome: "Basic Biome",
          season: slice.season,
        },
        "buzz",
      );
    }
  }

  protected onNodeRemoved(id: string) {
    this.hiveJson.delete(id);
    this.attachedFlowers.delete(id);
    this.bars.get(id)?.destroy();
    this.bars.delete(id);
    this.flyingBees.get(id)?.destroy();
    this.flyingBees.delete(id);
    this.producingBees.get(id)?.destroy();
    this.producingBees.delete(id);
    this.producingBeeOut.delete(id);
  }

  /** [Beehive.tsx handleHiveClick + handleHarvestHoney] */
  protected onNodeClick(id: string) {
    const game = this.game();
    const node = game.beehives[id];
    if (!node) return;

    const honeyProduced = getCurrentHoneyProduced(node, Date.now());
    if (!honeyProduced) return;

    if (honeyProduced >= DEFAULT_HONEY_PRODUCTION_TIME) {
      const hadSwarm = node.swarm;
      const newState = this.bridge.dispatch({ type: "beehive.harvested", id });
      playActionSound("honey");
      const updated = newState.context.state.beehives[id];
      if (hadSwarm && updated?.swarm === false) {
        this.bridge.farmModal.open("beehiveSwarm");
      }
      return;
    }

    this.bridge.farmModal.open("beehiveLevel", id);
  }

  /** [MovableComponent] the bar and bees move with the dragged hive. */
  protected movingObjects(id: string) {
    return [
      this.bars.get(id),
      this.producingBees.get(id),
      this.flyingBees.get(id),
    ].filter((object) => object !== undefined);
  }

  protected onDestroy() {
    this.bars.forEach((bar) => bar.destroy());
    this.bars.clear();
    this.flyingBees.forEach((bee) => bee.destroy());
    this.flyingBees.clear();
    this.producingBees.forEach((bee) => bee.destroy());
    this.producingBees.clear();
    this.producingBeeOut.clear();
    this.attachedFlowers.clear();
    this.hiveJson.clear();
    super.onDestroy();
  }
}
