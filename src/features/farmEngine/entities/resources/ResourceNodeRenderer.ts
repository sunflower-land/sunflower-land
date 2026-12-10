import Phaser from "phaser";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, TemperateSeasonName } from "features/game/types/game";
import {
  getCurrentBiome,
  type LandBiomeName,
} from "features/island/biomes/biomes";
import lightningIcon from "assets/icons/lightning.png";
import { queueImage, runLoader } from "../../core/assets";
import { nativeScale } from "../../core/pixelArt";
import { makeClickable, type Affordance } from "../../core/clickable";
import type { GlowTarget } from "../../core/hoverGlow";
import type { ArtObject } from "../../core/animated";
import { gridToWorld } from "../../core/coordinates";
import { DEPTHS, rowDepth, type RowKind } from "../../core/depths";
import { registerMovableArt } from "../../core/movableArt";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import type { ResourceHoverKind } from "../../bridge/GameBridge";
import { EntityRenderer } from "../EntityRenderer";
import {
  sameBoostSources,
  selectBoostSources,
  type BoostSources,
} from "../boostSources";
import {
  applyArt,
  playSheet,
  type ArtSpec,
  type NodeBox,
  type SheetSpec,
} from "./lib";
import { burst, hitFlash, type ChipMaterial } from "../../core/juice";
import { isCanvasEvent } from "../../core/touchCompat";

/**
 * How long a re-stamped node (an instant respawn such as Tree Turnaround)
 * keeps its depleted view before the recovered art returns. The DOM held it
 * for 1.9s; players found that long enough to walk away from a tree that
 * then respawned, so it is just a brief beat here.
 */
export const RESTAMP_HOLD_MS = 100;

/**
 * Base for every resource node (trees, rocks, oil...): reconciles a
 * Record<id, node> slice into a zone (input), a main art image, optional
 * strike overlay and health bar, and a per-node anchor for the React overlay
 * (popovers / no-tool warnings via bridge.hover).
 *
 * Touch counts replicate the DOM's STALE-read semantics: the count is read
 * BEFORE incrementing, so with HITS=3 the third click fires. An outside click
 * (any pointerdown not inside a touched node's box) resets its count, like
 * the DOM's document-level listener.
 */

export type NodeSlice<N> = {
  nodes: Record<string, N>;
  island: GameState["island"];
  season: TemperateSeasonName;
  collectibles: GameState["collectibles"];
  /** The other boost-window inputs [Tree.tsx recomputes from full state]. */
  boostSources: BoostSources;
};

export type NodeObjects = {
  zone: Phaser.GameObjects.Zone;
  art?: ArtObject;
  strike?: Phaser.GameObjects.Sprite;
  bar?: ProgressBarSprite;
  /** Named extra display objects a subclass manages (overlays, icons). */
  extras: Map<string, Phaser.GameObjects.GameObject>;
  touch: number;
};

export type RenderContext = {
  box: NodeBox;
  depth: number;
  biome: LandBiomeName;
  season: TemperateSeasonName;
};

/** A display object hidden while its node is dragged. */
type MovablePart = {
  visible?: boolean;
  setVisible?: (visible: boolean) => unknown;
};

export abstract class ResourceNodeRenderer<
  N extends { x?: number; y?: number },
> extends EntityRenderer<NodeSlice<N>> {
  /** Anchor prefix + registry label. */
  protected abstract readonly rendererKey: string;
  /** Same-row tie-break: this kind's place in Land.tsx's element list. */
  protected abstract readonly rowKind: RowKind;
  /** Placement box, tiles. */
  protected abstract readonly tileDims: { width: number; height: number };
  /** Hover kind for the React overlay (null = no hover popovers). */
  protected abstract readonly hoverKind: ResourceHoverKind | null;
  /**
   * A click that depletes the node is followed by a hover on the next mouse
   * move [Tree.tsx -> DepletedTree.tsx]: on for nodes the DOM swapped to a
   * Depleted* component, off where a click plants (fruit patch, flower bed).
   */
  protected readonly rehoverAfterAct: boolean = false;

  protected abstract selectNodes(game: GameState): Record<string, N>;
  /** Queue every texture/sheet the slice needs (before the loader runs). */
  protected abstract collectAssets(slice: NodeSlice<N>): void;
  /** (Re)build a node's visuals for its current state. */
  protected abstract renderNode(
    id: string,
    node: N,
    objects: NodeObjects,
    ctx: RenderContext,
  ): void;
  /** Click on a node (after the shared plumbing). */
  protected abstract onNodeClick(id: string): void;

  /**
   * A node left the surface: removal effects (the ascension-crystal mining
   * ghost) and per-node cleanup. `deleted` is false when it was only lifted
   * into the chest (landscaping), which must not play gameplay effects.
   */
  protected onNodeRemoved(
    _id: string,
    _node: N | undefined,
    _box: NodeBox | undefined,
    _deleted: boolean,
  ) {
    // default: nothing
  }

  /**
   * The DOM puts the click handler on the whole art, not just the placement
   * box [FlowerBed.tsx]: the zone grows to cover the drawn art.
   */
  protected clickOnArt = false;

  /**
   * The DOM's click (and hover) target is the art <img> alone, not the
   * placement box [RecoveredOilReserve.tsx / DepletedOilReserve.tsx]: the
   * zone shrinks to the drawn art.
   */
  protected clickOnlyArt = false;

  /** Stays clickable while visiting [clickable.ts visitClickable]. */
  protected visitClickable = false;

  /** Stays clickable in landscaping [clickable.ts landscapingClickable]. */
  protected landscapingClickable = false;

  protected nodes = new Map<string, NodeObjects>();
  protected prevNodes: Record<string, N> = {};
  private outsideClickHandler:
    | ((pointer: Phaser.Input.Pointer) => void)
    | undefined;

  anchorId(id: string) {
    return `${this.rendererKey}-${id}`;
  }

  selector(state: MachineState): NodeSlice<N> {
    const game = state.context.state;
    return {
      nodes: this.selectNodes(game),
      island: game.island,
      season: game.season.season,
      collectibles: game.collectibles,
      boostSources: selectBoostSources(game),
    };
  }

  equals = (a: NodeSlice<N>, b: NodeSlice<N>) =>
    a.nodes === b.nodes &&
    a.island === b.island &&
    a.season === b.season &&
    a.collectibles === b.collectibles &&
    sameBoostSources(a.boostSources, b.boostSources);

  mount() {
    super.mount();
    // DOM parity: a click outside a struck node resets its touch count.
    this.outsideClickHandler = (pointer: Phaser.Input.Pointer) => {
      for (const [id, objects] of this.nodes) {
        if (objects.touch === 0) continue;
        const box = this.boxOf(id);
        if (!box) continue;
        const inside =
          pointer.worldX >= box.x &&
          pointer.worldX <= box.x + box.width &&
          pointer.worldY >= box.y &&
          pointer.worldY <= box.y + box.height;
        if (!inside) this.resetTouch(id);
      }
    };
    this.scene.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      this.outsideClickHandler,
    );
    // [Tree.tsx document capture listener] a click on the HUD, a modal or any
    // other DOM above or beside the canvas is outside every node too.
    this.domOutsideClickHandler = (event: Event) => {
      if (isCanvasEvent(event, this.scene.game.canvas)) return;
      for (const [id, objects] of this.nodes) {
        if (objects.touch > 0) this.resetTouch(id);
      }
    };
    document.addEventListener("click", this.domOutsideClickHandler, true);
  }

  private domOutsideClickHandler: ((event: Event) => void) | undefined;

  private movingUnsubscribe?: () => void;
  private unregisterMovable?: () => void;

  async sync(slice: NodeSlice<N>) {
    this.movingUnsubscribe ??= this.bridge.landscapingMoving.subscribe(() =>
      this.applyMovingVisibility(),
    );
    this.unregisterMovable ??= registerMovableArt(this.scene, (name, id) => {
      if (name !== this.moveNameOf(id)) return undefined;
      const objects = this.nodes.get(id);
      if (!objects) return undefined;
      return [objects.art, objects.strike, ...objects.extras.values()];
    });
    const token = this.beginSync();
    this.collectAssets(slice);
    // The boost flash's icon [scheduleBoostFlash]; it was never queued, so
    // the flash silently skipped.
    queueImage(this.scene, lightningIcon);
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    // Only PLACED nodes render [Land.tsx maps entries with coordinates];
    // chest-stored ones have no x/y and were drawing at the origin.
    const placed = Object.fromEntries(
      Object.entries(slice.nodes).filter(
        ([, node]) =>
          (node as { x?: number }).x !== undefined &&
          (node as { y?: number }).y !== undefined,
      ),
    ) as NodeSlice<N>["nodes"];

    // Removals (run the hook with the node's last-known data + box).
    for (const [id, objects] of this.nodes) {
      if (placed[id]) continue;
      const prev = this.prevNodes[id];
      const box = prev ? this.boxFor(prev) : undefined;
      this.destroyNode(id, objects);
      this.onNodeRemoved(id, prev, box, !slice.nodes[id]);
    }

    const biome = getCurrentBiome(slice.island);
    for (const [id, node] of Object.entries(placed)) {
      const objects = this.ensureNode(id);
      const box = this.boxFor(node);
      const depth = this.depthFor(node);
      objects.zone.setPosition(box.x, box.y);
      objects.zone.setSize(box.width, box.height);
      objects.zone.setDepth(depth);
      // Zone.setSize already resizes the hit area. Calling setInteractive()
      // again would also force input back on, undoing the visit pass-through
      // [core/clickable.ts VISITING_CHANGED].
      if (!objects.zone.input) objects.zone.setInteractive();
      this.bridge.anchors.setAnchor(this.anchorId(id), box);
      this.renderNode(id, node, objects, {
        box,
        depth,
        biome,
        season: slice.season,
      });
      if (this.clickOnlyArt && objects.art?.visible) {
        const art = objects.art.getBounds();
        objects.zone.setPosition(art.x, art.y);
        objects.zone.setSize(art.width, art.height);
      } else if (this.clickOnArt && objects.art?.visible) {
        const art = objects.art.getBounds();
        const left = Math.min(box.x, art.x);
        const top = Math.min(box.y, art.y);
        objects.zone.setPosition(left, top);
        objects.zone.setSize(
          Math.max(box.x + box.width, art.right) - left,
          Math.max(box.y + box.height, art.bottom) - top,
        );
      }
    }

    this.prevNodes = placed;
    // Objects (re)created mid-drag must stay hidden.
    this.applyMovingVisibility();
  }

  /**
   * [Land.tsx -> MapPlacement] the node's box, shifted by its saved pixel
   * offset (oX/oY, written by saved layouts).
   */
  protected boxFor(node: N): NodeBox {
    const { oX, oY } = node as { oX?: number; oY?: number };
    const world = gridToWorld({ x: node.x ?? 0, y: node.y ?? 0, oX, oY });
    return {
      x: world.x,
      y: world.y,
      width: this.tileDims.width * 16,
      height: this.tileDims.height * 16,
    };
  }

  /** Depth from the integer row: the DOM sorts by y, not by the offset. */
  protected depthFor(node: N) {
    return rowDepth(gridToWorld({ x: 0, y: node.y ?? 0 }).y, this.rowKind);
  }

  protected boxOf(id: string): NodeBox | undefined {
    const node = this.prevNodes[id];
    return node ? this.boxFor(node) : undefined;
  }

  private ensureNode(id: string): NodeObjects {
    let objects = this.nodes.get(id);
    if (objects) return objects;

    const zone = this.scene.add.zone(0, 0, 16, 16).setOrigin(0, 0);
    makeClickable(this.scene, zone, () => this.onNodeClick(id), {
      onHoverChange: (hovered) => {
        if (!this.hoverKind) return;
        this.bridge.hover.set(
          hovered ? { type: "resource", kind: this.hoverKind, id } : null,
        );
      },
      // The node's primary art object.
      glow: () => this.glowTarget(id),
      visitClickable: this.visitClickable,
      landscapingClickable: this.landscapingClickable,
      affordance: () => this.affordance(id),
      rehoverAfterAct: this.rehoverAfterAct,
    });
    objects = { zone, extras: new Map(), touch: 0 };
    this.nodes.set(id, objects);
    return objects;
  }

  /**
   * A click that can't act (no tool, or the node is still recovering) shows
   * the same popover hovering does [RecoveredTree.tsx "Craft axe" /
   * DepletedTree.tsx timer], so the player sees why nothing happened. A
   * click that changes nothing keeps the hover (clickable.ts), and a touch
   * tap raises it until the next tap elsewhere; this makes sure it is up.
   */
  protected showIdleClickPopover(id: string) {
    const kind = this.hoverKind;
    if (!kind) return;
    this.bridge.hover.set({ type: "resource", kind, id });
  }

  /**
   * The hover cursor and glow for a node's current state [Recovered*.tsx
   * cursor-pointer, cursor-not-allowed with no tool; Depleted*.tsx none].
   */
  protected affordance(_id: string): Affordance {
    return "pointer";
  }

  /** Art lit by the hover glow; subclasses with their own art maps override. */
  protected glowTarget(id: string): GlowTarget | undefined {
    return this.nodes.get(id)?.art;
  }

  protected setArt(objects: NodeObjects, ctx: RenderContext, spec: ArtSpec) {
    objects.art = applyArt(this.scene, objects.art, ctx.box, spec, ctx.depth);
    objects.art.setVisible(true);
  }

  /**
   * DOM stale-read touch: returns true when this click should FIRE the
   * collect (i.e. the pre-increment count already reached hits-1... the DOM
   * pattern reads the old value, so with threshold 2 the 3rd click fires).
   */
  protected bumpTouch(id: string, threshold = 2): boolean {
    const objects = this.nodes.get(id);
    if (!objects) return false;
    const stale = objects.touch;
    objects.touch += 1;
    this.restartStrike.add(id);
    return stale >= threshold;
  }

  /**
   * Ids whose strike sheet restarts on their next render. The DOM replays
   * the sheet only when touchCount changes [RecoveredStone.tsx goToAndPlay],
   * so a sync for anything else must leave a playing sheet alone.
   */
  private restartStrike = new Set<string>();

  /** The strike sheet over a struck node; restarts only after a strike. */
  protected playStrike(
    id: string,
    objects: NodeObjects,
    box: NodeBox,
    spec: SheetSpec,
    depth: number,
  ) {
    const restart = this.restartStrike.delete(id) || !objects.strike;
    objects.strike = playSheet(
      this.scene,
      objects.strike,
      box,
      spec,
      depth,
      restart,
    );
  }

  /**
   * Re-render one node in place, from its last synced data (renderers
   * compare it with prevNodes, so a not-yet-synced change must wait for its
   * sync).
   */
  protected rerender(id: string) {
    const objects = this.nodes.get(id);
    const node = this.prevNodes[id];
    if (!objects || !node) return;
    const slice = this.bridge.select((state) => this.selector(state));
    const box = this.boxFor(node);
    this.renderNode(id, node, objects, {
      box,
      depth: this.depthFor(node),
      biome: getCurrentBiome(slice.island),
      season: slice.season,
    });
  }

  private recentHolds = new Map<string, Phaser.Time.TimerEvent>();

  /**
   * [Tree.tsx isRecentlyChopped / Gold.tsx + Crimstone.tsx isRecentlyMined]
   * true for RESTAMP_HOLD_MS after the node's timestamp changed: the
   * depleted view shows and strikes are ignored.
   */
  protected isRecentlyRestamped(id: string) {
    return this.recentHolds.has(id);
  }

  /**
   * [Tree.tsx / Gold.tsx / Crimstone.tsx] a node's recovery timestamp
   * changed (a chop, or a boost re-stamping it): hold the depleted view for
   * RESTAMP_HOLD_MS (each change restarts it), then show the recovered node
   * and, if it is ready, flash the lightning icon. The DOM's Transition is
   * not gated on the animations setting.
   */
  protected holdThenFlash(id: string, isReady: () => boolean) {
    this.recentHolds.get(id)?.remove();
    const timer = this.scene.time.delayedCall(RESTAMP_HOLD_MS, () => {
      this.recentHolds.delete(id);
      if (!this.nodes.has(id)) return;
      this.rerender(id);
      if (isReady()) this.flashLightning(id);
    });
    this.recentHolds.set(id, timer);
  }

  /** The lightning icon at the node's top-right [Tree.tsx Transition]. */
  private flashLightning(id: string) {
    const box = this.boxOf(id);
    if (!box) return;
    if (!this.scene.textures.exists(lightningIcon)) return;
    // [Tree.tsx] the lightning png at -top-2 right-0 (8 CSS px up), rising
    // from translate-y-4 (16 CSS px) as it fades in over 200ms; shown for
    // 500ms, then a 100ms fade. Native size, per the pixel-art rule.
    const top = box.y - 8 / PIXEL_SCALE;
    const icon = this.scene.add
      .image(box.x + box.width, top + 16 / PIXEL_SCALE, lightningIcon)
      .setOrigin(1, 0)
      .setDepth(DEPTHS.ENTITY_BASE + box.y + box.height + 3)
      .setAlpha(0);
    nativeScale(icon);
    this.scene.tweens.add({
      targets: icon,
      alpha: 1,
      y: top,
      duration: 200,
      onComplete: () => {
        this.scene.time.delayedCall(300, () => {
          this.scene.tweens.add({
            targets: icon,
            alpha: 0,
            duration: 100,
            onComplete: () => icon.destroy(),
          });
        });
      },
    });
  }

  /**
   * Feedback for a tool landing on a node: the art flashes and a few chips
   * of the node's material fly off. "break" is the final blow — more chips,
   * thrown wider. "harvest" is a tap's chips without the flash: picking
   * fruit is not a tool landing, and players found the flash on every
   * harvest dizzying. Cosmetic only; honours the animations preference.
   */
  protected impact(
    id: string,
    material: ChipMaterial,
    strength: "tap" | "break" | "harvest" = "tap",
  ) {
    if (!this.bridge.ui.get().showAnimations) return;
    const box = this.boxOf(id);
    if (!box) return;
    const art = this.glowTarget(id);
    if (art && strength === "tap") hitFlash(this.scene, art);
    const heavy = strength === "break";
    burst(this.scene, {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      material,
      depth: DEPTHS.ENTITY_BASE + box.y + box.height + 4,
      count: heavy ? 10 : 5,
      spread: heavy ? 14 : 8,
      lift: heavy ? 12 : 8,
      durationMs: heavy ? 460 : 340,
    });
  }

  /**
   * [resourceNodeAnimations.css resource-node-shake] 0.82s x-wobble played
   * when a replenishing node is harvested (fruit trees).
   */
  protected shakeNode(id: string) {
    if (!this.bridge.ui.get().showAnimations) return;
    const objects = this.nodes.get(id);
    const art = objects?.art;
    if (!art) return;
    const baseX = art.x;
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 820,
      onUpdate: (tween) => {
        if (!art.active) return;
        const progress = tween.getValue() ?? 0;
        const amp = progress < 0.15 || progress > 0.85 ? 0.5 : 1.2;
        art.setX(baseX + Math.sin(progress * Math.PI * 8) * amp);
      },
      onComplete: () => {
        if (art.active) art.setX(baseX);
      },
    });
  }

  protected resetTouch(id: string) {
    const objects = this.nodes.get(id);
    if (!objects) return;
    objects.touch = 0;
    objects.strike?.destroy();
    objects.strike = undefined;
    objects.bar?.destroy();
    objects.bar = undefined;
    // Restore the untouched look.
    this.rerender(id);
  }

  /** DOM health bar: centred, 2 source px above the box floor overhang. */
  protected showHealthBar(objects: NodeObjects, box: NodeBox) {
    objects.bar ??= new ProgressBarSprite(this.scene, {
      x: box.x + box.width / 2 - 8,
      y: box.y + box.height - 2,
      type: "health",
      formatLength: "short",
      depth: DEPTHS.ENTITY_BASE + box.y + 1,
    });
    objects.bar.set(100 - (objects.touch / 3) * 100, 0);
  }

  protected game(): GameState {
    return this.bridge.select((state) => state.context.state);
  }

  private destroyNode(id: string, objects: NodeObjects) {
    this.recentHolds.get(id)?.remove();
    this.recentHolds.delete(id);
    this.restartStrike.delete(id);
    objects.zone.destroy();
    objects.art?.destroy();
    objects.strike?.destroy();
    objects.bar?.destroy();
    objects.extras.forEach((extra) => extra.destroy());
    this.bridge.anchors.removeAnchor(this.anchorId(id));
    this.nodes.delete(id);
  }

  /** Placement name per rendererKey [LandscapingController placements()]. */
  private static MOVE_NAMES: Record<string, string> = {
    tree: "Tree",
    stone: "Stone Rock",
    iron: "Iron Rock",
    gold: "Gold Rock",
    crimstone: "Crimstone Rock",
    sunstone: "Sunstone Rock",
    oil: "Oil Reserve",
    lavaPit: "Lava Pit",
    beehive: "Beehive",
    fruitPatch: "Fruit Patch",
    flowerBed: "Flower Bed",
    ascensionCrystal: "Ascension Crystal",
  };

  /**
   * [MovableComponent] the landscaping drag preview IS the item — hide the
   * original while it is the selection so it doesn't sit duplicated at its
   * old position (same treatment as buildings/collectibles).
   */
  /**
   * The landscaping name of a node: its own tier name when it has one
   * ("Fused Stone Rock", "Ancient Tree"), as LandscapingController sends.
   */
  private moveNameOf(id: string): string | undefined {
    const node = this.prevNodes[id] as { name?: string } | undefined;
    return node?.name ?? ResourceNodeRenderer.MOVE_NAMES[this.rendererKey];
  }

  /**
   * Parts hidden because their node is being dragged, with the visibility
   * each had before. Only these are restored when the drag ends: forcing
   * every part visible would revive the ones a renderer hides on purpose
   * (a harvested hive's honey drop, a shaking tree's static art).
   */
  private draggedParts = new Map<MovablePart, boolean>();

  protected applyMovingVisibility() {
    const moving = this.bridge.landscapingMoving.get();
    for (const [id, objects] of this.nodes) {
      const hidden =
        !!moving?.dragging &&
        moving.id === id &&
        moving.name === this.moveNameOf(id);
      const parts = [
        objects.art,
        objects.strike,
        objects.bar,
        ...objects.extras.values(),
        ...this.movingObjects(id),
      ] as (MovablePart | undefined)[];
      for (const part of parts) {
        if (!part?.setVisible) continue;
        if (hidden) {
          if (!this.draggedParts.has(part)) {
            this.draggedParts.set(part, part.visible ?? true);
          }
          part.setVisible(false);
        } else if (this.draggedParts.has(part)) {
          part.setVisible(this.draggedParts.get(part) ?? true);
          this.draggedParts.delete(part);
        }
      }
    }
    // Parts of a node destroyed mid-drag are never restored: forget them.
    if (!moving?.dragging) this.draggedParts.clear();
  }

  /**
   * Per-node display objects a subclass keeps outside NodeObjects (bars,
   * bees), hidden with the node while it is dragged.
   */
  protected movingObjects(
    _id: string,
  ): { setVisible(visible: boolean): unknown }[] {
    return [];
  }

  protected onDestroy() {
    this.recentHolds.forEach((timer) => timer.remove());
    this.recentHolds.clear();
    this.movingUnsubscribe?.();
    this.unregisterMovable?.();
    if (this.outsideClickHandler) {
      this.scene.input.off(
        Phaser.Input.Events.POINTER_DOWN,
        this.outsideClickHandler,
      );
      this.outsideClickHandler = undefined;
    }
    if (this.domOutsideClickHandler) {
      document.removeEventListener("click", this.domOutsideClickHandler, true);
      this.domOutsideClickHandler = undefined;
    }
    for (const [id, objects] of this.nodes) {
      objects.zone.destroy();
      objects.art?.destroy();
      objects.strike?.destroy();
      objects.bar?.destroy();
      objects.extras.forEach((extra) => extra.destroy());
      this.bridge.anchors.removeAnchor(this.anchorId(id));
    }
    this.nodes.clear();
  }
}
