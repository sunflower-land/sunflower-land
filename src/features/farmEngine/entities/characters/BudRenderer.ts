import type Phaser from "phaser";
import shadowArt from "assets/npcs/shadow.png";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";
import { getBudImage } from "lib/buds/types";
import { queueImage, runLoader } from "../../core/assets";
import {
  artTexture,
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { animatedArtFor } from "../../core/animatedArt";
import { makeClickable } from "../../core/clickable";
import { gridToWorld, WORLD_TILE } from "../../core/coordinates";
import { rowDepth } from "../../core/depths";
import { registerMovableArt } from "../../core/movableArt";
import { EntityRenderer } from "../EntityRenderer";
import { decodeAnimatedArt } from "../../core/runtimeAnimatedArt";

/** [Bud.tsx] a broken <img> stays broken; the canvas retries the CDN. */
const RETRY_DELAYS_MS = [5_000, 15_000, 60_000];

/**
 * Placed buds [island/buds/Bud.tsx + collectibles/components/Bud.tsx]. Art is
 * one CDN webp/gif per token id (traits baked in) — the DOM's <img> plays it
 * natively. Ids covered by the converted strips [scripts/
 * gif-to-spritesheet.js -> assets/animations/buds_<id>.png] loop from the
 * strip; every other id is decoded in the browser [core/
 * runtimeAnimatedArt.ts] and swaps from its still first frame to the loop. Shadow + click zone
 * render even when the CDN image is missing entirely (the DOM keeps its
 * broken-img wrapper clickable). Shadow 16 wide flush with the tile; bud 32
 * wide at (-8, -16) from the tile's top-left (Retreat type sits 1.52 lower).
 *
 * Clicks open the bud detail popover (label + buffs + marketplace details)
 * via the shared sftPopover channel.
 */

type Slice = { buds: GameState["buds"] };

type Entry = {
  shadow: Phaser.GameObjects.Image;
  art?: ArtObject;
  zone: Phaser.GameObjects.Zone;
};

export class BudRenderer extends EntityRenderer<Slice> {
  private entries = new Map<string, Entry>();
  /** Failed CDN loads per bud id, for the retry backoff. */
  private loadFailures = new Map<string, number>();
  private retryTimer?: Phaser.Time.TimerEvent;

  selector(state: MachineState): Slice {
    return { buds: state.context.state.buds };
  }

  equals = (a: Slice, b: Slice) => a.buds === b.buds;

  async sync(slice: Slice) {
    this.movingUnsubscribe ??= this.bridge.landscapingMoving.subscribe(() =>
      this.applyMovingVisibility(),
    );
    this.unregisterMovable ??= registerMovableArt(this.scene, (name, id) => {
      if (name !== "Bud") return undefined;
      const entry = this.entries.get(id);
      return entry ? [entry.shadow, entry.art] : undefined;
    });
    const token = this.beginSync();
    const placed = Object.entries(slice.buds ?? {}).filter(
      ([, bud]) =>
        !!bud.coordinates &&
        (this.scene.location === "farm"
          ? !bud.location || bud.location === "farm"
          : bud.location === this.scene.location),
    );

    queueImage(this.scene, shadowArt);
    for (const [id] of placed) {
      queueArt(this.scene, getBudImage(Number(id)));
    }
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const liveIds = new Set(placed.map(([id]) => id));
    for (const [id, entry] of this.entries) {
      if (liveIds.has(id)) continue;
      entry.shadow.destroy();
      entry.art?.destroy();
      entry.zone.destroy();
      this.entries.delete(id);
    }

    let retryIn: number | undefined;
    for (const [id, bud] of placed) {
      const world = gridToWorld(bud.coordinates!);
      const depth = rowDepth(world.y, "buds");
      const texture = getBudImage(Number(id));

      if (this.scene.textures.exists(artTexture(texture))) {
        this.loadFailures.delete(id);
        // Animate it once its frames are decoded, unless a strip covers it.
        if (!animatedArtFor(texture)) {
          void decodeAnimatedArt(texture).then((art) => {
            if (art) this.placeArt(id);
          });
        }
      } else {
        const failures = this.loadFailures.get(id) ?? 0;
        if (failures < RETRY_DELAYS_MS.length) {
          this.loadFailures.set(id, failures + 1);
          retryIn = Math.min(retryIn ?? Infinity, RETRY_DELAYS_MS[failures]);
        }
      }

      let entry = this.entries.get(id);
      if (!entry) {
        const shadow = this.scene.add.image(0, 0, shadowArt).setOrigin(0, 1);
        // 1-tile hit box like the DOM bud wrapper [Bud.tsx].
        const zone = this.scene.add
          .zone(0, 0, WORLD_TILE, WORLD_TILE)
          .setOrigin(0, 0);
        makeClickable(this.scene, zone, () => this.onBudClick(id), {
          visitClickable: true,
        });
        entry = { shadow, zone };
        this.entries.set(id, entry);
      }
      entry.shadow.setScale(16 / entry.shadow.width);
      entry.shadow.setPosition(world.x, world.y + 16);
      entry.shadow.setDepth(depth - 0.5);
      // Only the bud's own tile: the art overhangs the tile north of it, but
      // the DOM's 16x16 click box doesn't, so that tile keeps its taps.
      entry.zone.setPosition(world.x, world.y);
      entry.zone.setDepth(depth);

      this.placeArt(id);
    }

    // A missing CDN image: load it again later (the loader caches no
    // failure), backing off, instead of a shadow until the next reload.
    if (retryIn !== undefined && !this.retryTimer) {
      this.retryTimer = this.scene.time.delayedCall(retryIn, () => {
        this.retryTimer = undefined;
        void this.sync(this.bridge.select((state) => this.selector(state)));
      });
    }
  }

  /** [Bud.tsx] -translate-x-1/4 of the 32-wide art, top -16 (+1.52 Retreat). */
  private placeArt(id: string) {
    const entry = this.entries.get(id);
    const bud = this.bridge.select(
      (state) => state.context.state.buds?.[Number(id)],
    );
    if (!entry || !bud?.coordinates) return;
    const world = gridToWorld(bud.coordinates);
    const depth = rowDepth(world.y, "buds");
    const previous = entry.art;
    entry.art = resolveArtObject(
      this.scene,
      entry.art,
      getBudImage(Number(id)),
    );
    if (!entry.art) return;
    entry.art.setOrigin(0, 0);
    // The drawn frame, not the source: a sheet's source is all its frames.
    entry.art.setScale(32 / entry.art.frame.width);
    entry.art.setPosition(
      world.x - 8,
      world.y - 16 + (bud.type === "Retreat" ? 4 / 2.625 : 0),
    );
    entry.art.setDepth(depth);
    // [Bud.tsx] scaleX(-1) when flipped in landscaping.
    entry.art.setFlipX(!!bud.flipped);
    if (entry.art !== previous) this.applyMovingVisibility();
  }

  /** [MovableComponent] hide the moving bud — the drag preview is the bud. */
  private applyMovingVisibility() {
    const moving = this.bridge.landscapingMoving.get();
    for (const [id, entry] of this.entries) {
      const hidden =
        !!moving?.dragging && moving.name === "Bud" && moving.id === id;
      entry.art?.setVisible(!hidden);
      entry.shadow.setVisible(!hidden);
    }
  }

  private movingUnsubscribe?: () => void;
  private unregisterMovable?: () => void;

  /** [Bud.tsx] click -> anchored detail popover. */
  private onBudClick(id: string) {
    const bud = this.bridge.select(
      (state) => state.context.state.buds?.[Number(id)],
    );
    if (!bud?.coordinates) return;
    const world = gridToWorld(bud.coordinates);
    const box = {
      x: world.x,
      y: world.y - 16,
      width: WORLD_TILE,
      height: WORLD_TILE * 2,
    };
    this.bridge.anchors.setAnchor("sft-popover", box);
    setTimeout(
      () =>
        this.bridge.sftPopover.set({
          anchorId: "sft-popover",
          budId: Number(id),
        }),
      0,
    );
  }

  protected onDestroy() {
    this.movingUnsubscribe?.();
    this.retryTimer?.remove();
    this.unregisterMovable?.();
    this.entries.forEach((entry) => {
      entry.shadow.destroy();
      entry.art?.destroy();
      entry.zone.destroy();
    });
    this.entries.clear();
  }
}
